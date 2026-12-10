import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { AuditSyncAlertBanner } from '../../components/shared/AuditSyncAlertBanner';
import { LogTimestampGrid } from '../../components/shared/LogTimestampPair';
import {
  CAMERA_SIGHTLINE_BREAK_MS,
  clearCameraLatchForCode,
  evaluateCameraScanGate,
  type CameraPresenceLatchState,
} from '../../components/shared/scannerCameraLatch';
import { ScannerModal } from '../../components/shared/ScannerModal';
import { ReadOnlyTag, StatusBadge } from '../../components/shared/StatusBadge';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { LoginPage } from '../../features/auth/LoginPage';
import { blurActiveFormControl, POST_SPLASH_SHIELD_MS } from '../../features/auth/quietBootLock';
import { TopNavHeader } from '../../features/auth/TopNavHeader';
import { MinStockAlertPanel } from '../../features/dashboard/MinStockAlertPanel';
import { SjReturDesktopTable } from '../../features/gudang-kain/FabricReturDesktopTables';
import { SjReturMobileList } from '../../features/gudang-kain/FabricReturMobileCards';
import { FabricScanInPanel } from '../../features/gudang-kain/FabricScanInPanel';
import { deriveSjReturStageInfo } from '../../features/gudang-kain/fabricUiHelpers';
import { PayrollGradeBAndRejectBanner } from '../../features/payroll-borongan/PayrollGradeBAndRejectBanner';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { computeMinStockAlerts } from '../../store/inventoryActions';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...parts: string[]): string; resolve(...parts: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

async function resolveRoot(): Promise<{ fs: NodeFs; path: NodePath; rootDir: string }> {
  const [fs, path, url] = await Promise.all([
    importNode<NodeFs>('node:fs'),
    importNode<NodePath>('node:path'),
    importNode<NodeUrl>('node:url'),
  ]);
  return { fs, path, rootDir: path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..') };
}

function createFakeStorage(entries: Array<[string, string]> = []) {
  const map = new Map<string, string>(entries);
  return {
    get length() { return map.size; },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => map.clear(),
  };
}

describe('R17 Regression Guards — Findings #16 (Camera Latch), #17 (Mobile Layout & Nav), #18 (Quiet-Boot Login)', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('1. #16 Continuous-Sightline Presence Latch holds same QR indefinitely, re-arms on distinct QR or >=2.2s clean gap, and keeps manual/HID instant', () => {
    expect(CAMERA_SIGHTLINE_BREAK_MS).toBe(2200);

    // First camera detection of ALR-R-001031 at t=0ms processes once
    let latch: CameraPresenceLatchState | null = null;
    const first = evaluateCameraScanGate(latch, 'alr-r-001031', 'camera', 0);
    expect(first.shouldProcess).toBe(true);
    expect(first.normalizedCode).toBe('ALR-R-001031');
    latch = first.nextLatch;

    // Continuous sightline frames at 650ms intervals for 15+ seconds stay suppressed (green "Dipilih" never flips!)
    for (let t = 650; t <= 15_600; t += 650) {
      const held = evaluateCameraScanGate(latch, 'ALR-R-001031', 'camera', t);
      expect(held.shouldProcess, `continuous hold at t=${t}ms must be suppressed`).toBe(false);
      expect(held.nextLatch?.lastSeenAtMs).toBe(t);
      latch = held.nextLatch;
    }

    // Re-Arm Path A: distinct QR symbol scanned first, then returning to ALR-R-001031 even 800ms later processes immediately
    const other = evaluateCameraScanGate(latch, 'ALR-R-001032', 'camera', 16_250);
    expect(other.shouldProcess).toBe(true);
    expect(other.normalizedCode).toBe('ALR-R-001032');
    latch = other.nextLatch;

    const backToFirst = evaluateCameraScanGate(latch, 'ALR-R-001031', 'camera', 17_050);
    expect(backToFirst.shouldProcess).toBe(true);
    expect(backToFirst.normalizedCode).toBe('ALR-R-001031');
    latch = backToFirst.nextLatch;

    // Holding on duplicate warning frame 650ms later also stays suppressed (no machine-gun error tones!)
    const dupHeld = evaluateCameraScanGate(latch, 'ALR-R-001031', 'camera', 17_700);
    expect(dupHeld.shouldProcess).toBe(false);
    latch = dupHeld.nextLatch;

    // Re-Arm Path B: clean sightline break >= 2200ms re-arms the same QR as a deliberate second scan
    const afterBreak = evaluateCameraScanGate(latch, 'ALR-R-001031', 'camera', 17_700 + 2200);
    expect(afterBreak.shouldProcess).toBe(true);
    latch = afterBreak.nextLatch;

    // Manual, HID barcode gun, and list click bypass the 2.2s camera latch (0ms instant duplicate check)
    for (const src of ['manual', 'hid', 'list'] as const) {
      const instant = evaluateCameraScanGate(latch, 'ALR-R-001031', src, 19_910);
      expect(instant.shouldProcess, `source=${src} must process instantly`).toBe(true);
    }

    // Removing a staged chip clears its latch immediately so it can be re-scanned without waiting 2.2s
    const cleared = clearCameraLatchForCode(latch, 'ALR-R-001031');
    expect(cleared).toBeNull();
    expect(evaluateCameraScanGate(cleared, 'ALR-R-001031', 'camera', 19_920).shouldProcess).toBe(true);
  });

  it('2. #16 Global Scan Wiring: ScannerModal uses camera latch + non-truncated feedback, and GelarBatchScanModal & FgOutboundTab pass initialStagedCodes', async () => {
    const { fs, path, rootDir } = await resolveRoot();
    const scannerSrc = fs.readFileSync(path.join(rootDir, 'src/components/shared/ScannerModal.tsx'), 'utf8');
    expect(scannerSrc).toContain('evaluateCameraScanGate');
    expect(scannerSrc).toContain('clearCameraLatchForCode');
    expect(scannerSrc).toContain("handleIngestCode(raw, 'camera')");
    expect(scannerSrc).toContain("handleIngestCode(code, 'hid')");
    expect(scannerSrc).toContain("handleIngestCode(inputValue, 'manual')");
    expect(scannerSrc).not.toContain('<span className="truncate">{feedback.text}</span>');

    const gelarSrc = fs.readFileSync(path.join(rootDir, 'src/features/produksi-wip/GelarBatchScanModal.tsx'), 'utf8');
    expect(gelarSrc).toContain('initialStagedCodes={stagedScannerQrs}');

    const fgOutSrc = fs.readFileSync(path.join(rootDir, 'src/features/gudang-jadi/FgOutboundTab.tsx'), 'utf8');
    expect(fgOutSrc).toContain('initialStagedCodes={stagedUnitQrs}');

    const modalHtml = renderToStaticMarkup(
      React.createElement(ScannerModal, {
        open: true,
        title: 'Scan Masuk Roll Kain ke Rak',
        mode: 'staged_batch',
        initialStagedCodes: ['ALR-R-001031'],
        onCommitBatch: () => undefined,
        onClose: () => undefined,
      }),
    );
    expect(modalHtml).toContain('ALR-R-001031');
    expect(modalHtml).toContain('Konfirmasi Batch (1)');
  });

  it('3. #17A StatusBadge global max-w-full & Retur Supplier structured 2-stage mobile audit blocks with zero truncation', () => {
    const shortHtml = renderToStaticMarkup(React.createElement(StatusBadge, { label: 'Selesai Retur', tone: 'success' }));
    expect(shortHtml).toContain('max-w-full');
    expect(shortHtml).toContain('whitespace-nowrap');

    const longHtml = renderToStaticMarkup(
      React.createElement(StatusBadge, { label: 'Menunggu Diterima Kembali di Rak', tone: 'warning' }),
    );
    expect(longHtml).toContain('whitespace-normal');
    expect(longHtml).toContain('break-words');

    const wrapHtml = renderToStaticMarkup(
      React.createElement(StatusBadge, { wrap: true, label: 'Gudang: Selesai Dikirim · Dedi Kurniawan · 18 Nov 2026, 10.00', tone: 'success' }),
    );
    expect(wrapHtml).toContain('max-w-full');
    expect(wrapHtml).toContain('whitespace-normal');
    expect(wrapHtml).toContain('break-words');

    const readOnlyHtml = renderToStaticMarkup(React.createElement(ReadOnlyTag));
    expect(readOnlyHtml).toContain('max-w-full');

    const kaya = createRichDemoAloraState();
    const gudang = kaya.users.find((u) => u.role === 'admin_gudang')!;
    const motifMap = new Map(kaya.fabricMotifs.map((m) => [m.id, m]));
    const doneSj = kaya.suratJalanReturs.find((s) => s.status === 'selesai_retur')!;
    const stages = deriveSjReturStageInfo(doneSj);
    expect(stages.gudang.heading).toBe('Gudang: Selesai Dikirim');
    expect(stages.gudang.actorMeta).toContain('Dedi Kurniawan');
    expect(stages.finance.heading).toBe('Finance: Selesai Penyelesaian');
    expect(stages.finance.actorMeta).toContain('Rina Rahmawati');

    const mobileHtml = renderToStaticMarkup(
      React.createElement(SjReturMobileList, {
        suratJalans: kaya.suratJalanReturs,
        fabricRolls: kaya.fabricRolls,
        motifMap,
        canWrite: true,
        canSettle: false,
        showFinancials: false,
        currentUser: gudang,
        onPrint: () => undefined,
        onShip: () => undefined,
        onSettle: () => undefined,
      }),
    );
    expect(mobileHtml).toContain('data-testid="sj-retur-mobile-stages"');
    expect(mobileHtml).toContain('Gudang: Selesai Dikirim');
    expect(mobileHtml).toContain('Dedi Kurniawan');
    expect(mobileHtml).toContain('Finance: Selesai Penyelesaian');
    expect(mobileHtml).toContain('Rina Rahmawati');
    expect(mobileHtml).toContain('whitespace-normal break-words');

    const desktopHtml = renderToStaticMarkup(
      React.createElement(SjReturDesktopTable, {
        suratJalans: kaya.suratJalanReturs,
        fabricRolls: kaya.fabricRolls,
        motifMap,
        canWrite: true,
        canSettle: false,
        showFinancials: false,
        currentUser: gudang,
        onPrint: () => undefined,
        onShip: () => undefined,
        onSettle: () => undefined,
      }),
    );
    expect(desktopHtml).toContain('Gudang: Selesai Dikirim');
    expect(desktopHtml).toContain('Finance: Selesai Penyelesaian');
  });

  it('4. #17B/17C/17D LogTimestampGrid container-responsive + full-width in all 3 squeezed cards, MinStock 1-row filter, TopNav no pr-6 & sub-tab mobile flex-grow', async () => {
    const { fs, path, rootDir } = await resolveRoot();
    const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
    expect(css).toContain('.alora-timestamp-container');
    expect(css).toContain('container-type: inline-size;');
    expect(css).toContain('@container (min-width: 220px)');
    expect(css).toContain('.alora-segmented-filter-track');
    expect(css).toMatch(/\.alora-subtab-btn\s*\{[^}]*flex-grow:\s*1;[^}]*flex-shrink:\s*0;/s);
    expect(css).toMatch(/@media\s*\(min-width:\s*640px\)\s*\{[^}]*\.alora-subtab-btn\s*\{[^}]*flex-grow:\s*0;/s);

    const gridHtml = renderToStaticMarkup(React.createElement(LogTimestampGrid, { iso: '2026-12-06T00:30:00Z' }));
    expect(gridHtml).toContain('alora-timestamp-container');
    expect(gridHtml).toContain('data-testid="log-timestamp-grid"');
    expect(gridHtml).toContain('07:30:00 WIB');

    const kaya = createRichDemoAloraState();
    const motifMap = new Map(kaya.fabricMotifs.map((m) => [m.id, m]));
    const spkMap = new Map(kaya.spks.map((s) => [s.id, s]));
    const pendingRolls = kaya.fabricRolls.filter((r) => r.status === 'pending_scan_in');
    const scanInHtml = renderToStaticMarkup(
      React.createElement(FabricScanInPanel, {
        canWrite: true,
        rackTarget: 'RAK-A1',
        rackInputRef: { current: null },
        pendingScanInRolls: pendingRolls,
        motifMap,
        spkMap,
        onChangeRackTarget: () => undefined,
        onOpenScanIn: () => undefined,
      }),
    );
    expect(scanInHtml).toContain('alora-timestamp-container');
    expect(scanInHtml).toContain('Tanggal Terima');

    const bannerSrc = fs.readFileSync(path.join(rootDir, 'src/features/payroll-borongan/PayrollGradeBAndRejectBanner.tsx'), 'utf8');
    expect(bannerSrc).toContain('min-w-0 flex-1 space-y-2 text-xs');
    expect(bannerSrc).not.toContain('<LogTimestampGrid iso={qc.inspectedAt} className="mt-1.5" />');

    const auditBannerSrc = fs.readFileSync(path.join(rootDir, 'src/components/shared/AuditSyncAlertBanner.tsx'), 'utf8');
    expect(auditBannerSrc).toContain('space-y-2 rounded-xl border border-alora-danger-border/60');
    expect(auditBannerSrc).not.toContain('<LogTimestampGrid iso={item.entry.createdAt} className="mt-1.5" />');
    expect(AuditSyncAlertBanner).toBeDefined();
    expect(PayrollGradeBAndRejectBanner).toBeDefined();

    const alerts = computeMinStockAlerts(kaya);
    const minStockHtml = renderToStaticMarkup(
      React.createElement(MinStockAlertPanel, {
        alerts,
        allowedTabs: ['dashboard', 'gudang_kain', 'gudang_jadi'],
        onNavigateTab: () => undefined,
      }),
    );
    expect(minStockHtml).toContain('alora-segmented-filter-track');
    expect(minStockHtml).toContain('flex-1 sm:flex-none');
    expect(minStockHtml).toContain(`Semua (${alerts.length})`);

    const gudang = kaya.users.find((u) => u.role === 'admin_gudang')!;
    const topNavHtml = renderToStaticMarkup(
      React.createElement(TopNavHeader, {
        currentUser: gudang,
        companySettings: kaya.companySettings,
        activeTab: 'gudang_kain',
        minStockAlerts: alerts,
        onSelectTab: () => undefined,
        onOpenQuickQr: () => undefined,
        onLogout: () => undefined,
      }),
    );
    expect(topNavHtml).not.toContain('py-0.5 pr-6');
    expect(topNavHtml).toContain('md:flex-wrap md:overflow-x-visible md:pr-0');
    expect(topNavHtml).toContain('flex-1 shrink-0 items-center justify-center');
  });

  it('5. #18 3-Layer Quiet-Boot Lock suppresses inert/readOnly/password heuristics while keeping login-brand-emblem mounted for bowed_silk_logo FLIP', async () => {
    expect(POST_SPLASH_SHIELD_MS).toBe(80);
    let blurred = false;
    blurActiveFormControl({ activeElement: { tagName: 'INPUT', blur: () => { blurred = true; } } } as unknown as Document);
    expect(blurred).toBe(true);

    const ringkas = createInitialAloraState();
    const storage = createFakeStorage([['alora_garment_sim_v1', JSON.stringify(ringkas)]]);
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage, sessionStorage: createFakeStorage(), scrollTo: () => undefined },
      configurable: true,
      writable: true,
    });

    // During splash: inert + readOnly + tabIndex=-1 + autocomplete="off" + zero type="password", emblem still mounted
    const duringSplashHtml = renderToStaticMarkup(
      React.createElement(AloraStoreProvider, null, React.createElement(LoginPage, { quietBoot: true, splashActive: true })),
    );
    expect(duringSplashHtml).toContain('data-splash-inert="true"');
    expect(duringSplashHtml).toMatch(/\binert(?:="")?/i);
    expect(duringSplashHtml).toMatch(/\breadonly(?:="")?/i);
    expect(duringSplashHtml).toContain('tabindex="-1"');
    expect(duringSplashHtml).toMatch(/autocomplete="off"/i);
    expect(duringSplashHtml).not.toContain('type="password"');
    expect(duringSplashHtml).not.toMatch(/autocomplete="username"/i);
    expect(duringSplashHtml).not.toMatch(/autocomplete="current-password"/i);
    expect(duringSplashHtml).toContain('data-testid="login-brand-emblem"');

    // Post-splash idle before user tap: inert removed, inputs stay disarmed (readOnly + autocomplete="off" + zero type="password")
    const postSplashIdleHtml = renderToStaticMarkup(
      React.createElement(AloraStoreProvider, null, React.createElement(LoginPage, { quietBoot: true, splashActive: false })),
    );
    expect(postSplashIdleHtml).not.toContain('data-splash-inert="true"');
    expect(postSplashIdleHtml).toMatch(/\breadonly(?:="")?/i);
    expect(postSplashIdleHtml).toMatch(/autocomplete="off"/i);
    expect(postSplashIdleHtml).not.toContain('type="password"');

    const { fs, path, rootDir } = await resolveRoot();
    const splashSrc = fs.readFileSync(path.join(rootDir, 'src/components/splash/AloraSplashScreen.tsx'), 'utf8');
    expect(splashSrc).toContain('e?.preventDefault();');
    expect(splashSrc).toContain('e?.stopPropagation();');
    expect(splashSrc).toContain('onClick={handleSkip}');

    const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
    expect(appSrc).toContain('useQuietBootSplashLock');
    expect(appSrc).toContain('<LoginPage quietBoot splashActive={splashBlocking} />');
  });

  it('6. Enforces strict file line-count caps (<=400 globally + strict caps) and Rp 0 financial baselines (Ringkas & Kaya)', async () => {
    const { fs, path, rootDir } = await resolveRoot();
    const caps: Array<[string, number]> = [
      ['src/App.tsx', 75],
      ['src/components/splash/AloraSplashScreen.tsx', 390],
      ['src/components/shared/AloraSubTabBar.tsx', 195],
      ['src/components/shared/scannerCameraLatch.ts', 120],
      ['src/components/shared/ScannerModal.tsx', 400],
      ['src/components/shared/StatusBadge.tsx', 120],
      ['src/components/shared/LogTimestampPair.tsx', 100],
      ['src/components/shared/AuditSyncAlertBanner.tsx', 200],
      ['src/features/auth/quietBootLock.ts', 100],
      ['src/features/auth/LoginPage.tsx', 360],
      ['src/features/auth/TopNavHeader.tsx', 320],
      ['src/features/dashboard/MinStockAlertPanel.tsx', 320],
      ['src/features/gudang-kain/fabricUiHelpers.ts', 400],
      ['src/features/gudang-kain/FabricReturMobileCards.tsx', 400],
      ['src/features/gudang-kain/FabricReturDesktopTables.tsx', 400],
      ['src/features/gudang-kain/FabricScanInPanel.tsx', 300],
      ['src/features/gudang-jadi/FgOutboundTab.tsx', 300],
      ['src/features/produksi-wip/GelarBatchScanModal.tsx', 400],
      ['src/features/payroll-borongan/PayrollGradeBAndRejectBanner.tsx', 320],
      ['src/features/payroll-borongan/PayrollBoronganPage.tsx', 400],
    ];
    for (const [rel, maxLines] of caps) {
      const count = fs.readFileSync(path.join(rootDir, rel), 'utf8').replace(/\r?\n$/, '').split(/\r?\n/).length;
      expect(count, `${rel} (${count} lines) must be <= ${maxLines}`).toBeLessThanOrEqual(maxLines);
    }

    for (const [dataset, expectedRp, expectedPcs] of [
      [createInitialAloraState(), 18_074_200, 150],
      [createRichDemoAloraState(), 77_145_819, 445],
    ] as const) {
      const report = calculateFactoryValuation({
        models: dataset.models, motifs: dataset.fabricMotifs, rolls: dataset.fabricRolls,
        suratJalanReturs: dataset.suratJalanReturs, spks: dataset.spks, spkMotifs: dataset.spkMotifs,
        qcInspections: dataset.qcInspections, fgBatches: dataset.fgBatches, outboundLogs: dataset.outboundLogs,
        customerReturns: dataset.customerReturns, inventoryItems: dataset.inventoryItems,
        inventoryTransactions: dataset.inventoryTransactions, pieceRateLedger: dataset.pieceRateLedger,
        wasteLogs: dataset.wasteLogs,
      });
      expect(getReconciledAssetDisplayBuckets(report).totalFactoryAssetRp).toBe(expectedRp);
      expect(dataset.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(expectedPcs);
      expect(report.conservationDriftExactRp).toBe(0);
    }
  });
});
