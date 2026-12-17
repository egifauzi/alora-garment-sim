import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FeedbackBanner } from '../../components/shared/FeedbackBanner';
import { MobilePullToRefresh } from '../../components/shared/MobilePullToRefresh';
import { ThermalLabelModal } from '../../components/shared/ThermalLabelModal';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { OwnerAccountManagerModal } from '../../features/auth/OwnerAccountManagerModal';
import { TopNavHeader } from '../../features/auth/TopNavHeader';
import { AuditActivityPanel } from '../../features/dashboard/AuditActivityPanel';
import { ButtoningProcessPanel } from '../../features/produksi-wip/ButtoningProcessPanel';
import { createGelarDraftEntry, GelarBatchRollCard } from '../../features/produksi-wip/GelarBatchRollCard';
import { GradeBBatchPrintCard } from '../../features/produksi-wip/GradeBBatchPrintCard';
import { QcInProcessSamplingCard } from '../../features/produksi-wip/QcInProcessSamplingCard';
import { QcInspectionHistoryTable } from '../../features/produksi-wip/QcInspectionHistoryTable';
import { SteamBatchHistoryCard } from '../../features/produksi-wip/SteamBatchHistoryCard';
import { TabSteamSerahTerima } from '../../features/produksi-wip/TabSteamSerahTerima';
import { PhysicalModelModal } from '../../features/spk-koordinator/PhysicalModelModal';
import { createDemoLedgerSession } from '../../services/demoLedgerSync';
import type {
  DemoLedgerSaveParams, DemoLedgerSaveResult, DemoLedgerSessionState, DemoLedgerTransport,
} from '../../services/demoLedgerTypes';
import { runAfterServerConfirmation } from '../../store/serverConfirmGate';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider, type AloraStoreLiveValue } from '../../store/useAloraStore';
import { formatDateTimePartsWib } from '../../utils/formatters';

interface NodeFs {
  readFileSync(p: string, enc: 'utf8'): string;
  readdirSync(p: string, opts: { withFileTypes: true }): Array<{ name: string; isDirectory(): boolean }>;
}
interface NodePath { dirname(p: string): string; join(...parts: string[]): string; resolve(...parts: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }
const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

let mockedOptionalStore: Partial<AloraStoreLiveValue> | null = null;
vi.mock('../../store/useAloraStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../store/useAloraStore')>();
  return {
    ...actual,
    useOptionalAloraStore: () =>
      mockedOptionalStore !== null ? (mockedOptionalStore as AloraStoreLiveValue) : actual.useOptionalAloraStore(),
  };
});

interface Deferred<T> { promise: Promise<T>; resolve: (value: T) => void; }
function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}

function createDeferredLedgerTransport(initialDataset: AloraDataset) {
  let serverDataset = structuredClone(initialDataset);
  let version = 1;
  let resetEpoch = 1;
  let pendingSave: { params: DemoLedgerSaveParams; deferred: Deferred<DemoLedgerSaveResult> } | null = null;
  const baseMeta = () => ({
    initialized: true as const, preset: 'ringkas' as const, version, resetEpoch,
    updatedByName: 'System Seed', updatedByRole: 'owner' as const,
    lastActionLabel: 'INIT_RINGKAS', updatedAt: '2026-12-09T02:00:00Z',
  });
  const transport: DemoLedgerTransport = {
    async getLedger() { return { ...baseMeta(), dataset: structuredClone(serverDataset) }; },
    async getMeta() { return baseMeta(); },
    async initIfEmpty() { return transport.getLedger(); },
    saveLedger(params) {
      const deferred = createDeferred<DemoLedgerSaveResult>();
      pendingSave = { params, deferred };
      return deferred.promise;
    },
    async resetLedger() {
      return { ok: true, code: 'RESET_OK', version: ++version, resetEpoch: ++resetEpoch, preset: 'ringkas', updatedAt: '2026-12-09T02:10:00Z' };
    },
  };
  return {
    transport,
    resolveSaveSaved() {
      if (!pendingSave) throw new Error('No pending saveLedger');
      serverDataset = structuredClone(pendingSave.params.dataset);
      version += 1;
      const d = pendingSave.deferred;
      pendingSave = null;
      d.resolve({ ok: true, code: 'SAVED', version, resetEpoch, preset: 'ringkas', updatedAt: '2026-12-09T02:05:00Z' });
    },
    resolveSaveFailure(code: 'VERSION_CONFLICT' | 'RESET_EPOCH_CHANGED' | 'NETWORK_ERROR') {
      if (!pendingSave) throw new Error('No pending saveLedger');
      if (code === 'VERSION_CONFLICT') version += 1;
      if (code === 'RESET_EPOCH_CHANGED') resetEpoch += 1;
      const d = pendingSave.deferred;
      pendingSave = null;
      d.resolve({
        ok: false, code, currentVersion: version, currentResetEpoch: resetEpoch, currentPreset: 'ringkas',
        updatedByName: 'Rina Finance', lastActionLabel: 'CONCURRENT_UPDATE', updatedAt: '2026-12-09T02:04:00Z',
        errorMessage: code === 'NETWORK_ERROR' ? 'Koneksi terputus' : undefined,
      });
    },
  };
}

const asStoreState = (s: DemoLedgerSessionState): Partial<AloraStoreLiveValue> => ({
  isCloudLedgerActive: true, isAuditSyncActive: false, ...s,
});

async function listTsxFiles(fs: NodeFs, path: NodePath, dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listTsxFiles(fs, path, full)));
    else if (entry.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

describe('R14 Global UI/UX & Reliability Audit Guards (Items 1–7)', () => {
  afterEach(() => { mockedOptionalStore = null; });

  it('Items 1 & 2: delays green FeedbackBanner & afterServerConfirm until SAVED, purges on failure, and bans unguarded green toasts', async () => {
    const seed = createInitialAloraState();
    const ctrl = createDeferredLedgerTransport(seed);
    let latestState: DemoLedgerSessionState = {
      cloudStatus: 'booting', cloudVersion: 0, cloudResetEpoch: 0,
      cloudUpdatedByName: null, cloudUpdatedAt: null, cloudNotice: null,
    };
    const session = createDemoLedgerSession({
      transport: ctrl.transport, initialDataset: seed,
      onStateChange: (st) => { latestState = st; },
      onApplyRemoteSnapshot: () => undefined, onApplyDatasetOnly: () => undefined,
    });
    expect(await session.boot()).toBe(true);
    expect(latestState.cloudStatus).toBe('synced');

    for (const failCode of ['VERSION_CONFLICT', 'RESET_EPOCH_CHANGED', 'NETWORK_ERROR'] as const) {
      let localFeedback: { ok: boolean; text: string } | null = { ok: true, text: 'Tersimpan sementara' };
      const onDismiss = vi.fn(() => { localFeedback = null; });
      const onConfirmed = vi.fn();
      const onRejected = vi.fn();
      const pending = session.commitMutation(seed, { name: 'Budi', role: 'owner' }, 'TEST_MUTATION', 'Ringkasan uji');
      runAfterServerConfirmation(pending, onConfirmed, onRejected);

      expect(latestState.cloudStatus).toBe('saving');
      mockedOptionalStore = asStoreState(latestState);
      expect(renderToStaticMarkup(React.createElement(FeedbackBanner, { feedback: localFeedback, onDismiss }))).toBe('');
      expect(onConfirmed).not.toHaveBeenCalled();

      ctrl.resolveSaveFailure(failCode);
      expect((await pending).confirmed).toBe(false);
      await Promise.resolve();
      expect(onConfirmed).not.toHaveBeenCalled();
      expect(onRejected).toHaveBeenCalledTimes(1);

      mockedOptionalStore = asStoreState(latestState);
      expect(renderToStaticMarkup(React.createElement(FeedbackBanner, { feedback: localFeedback, onDismiss }))).toBe('');
      onDismiss();
      expect(onDismiss).toHaveBeenCalledTimes(1);
      expect(await session.reload()).toBe(true);
      expect(latestState.cloudStatus).toBe('synced');
      mockedOptionalStore = asStoreState(latestState);
      expect(renderToStaticMarkup(React.createElement(FeedbackBanner, { feedback: localFeedback, onDismiss }))).toBe('');
    }

    const onConfirmedOk = vi.fn();
    const onRejectedOk = vi.fn();
    const pendingOk = session.commitMutation(seed, { name: 'Budi', role: 'owner' }, 'TEST_OK', 'Ringkasan sukses');
    runAfterServerConfirmation(pendingOk, onConfirmedOk, onRejectedOk);

    expect(latestState.cloudStatus).toBe('saving');
    mockedOptionalStore = asStoreState(latestState);
    expect(renderToStaticMarkup(React.createElement(FeedbackBanner, {
      feedback: { ok: true, text: 'Data berhasil disimpan ke server.' }, onDismiss: vi.fn(),
    }))).toBe('');
    expect(onConfirmedOk).not.toHaveBeenCalled();

    ctrl.resolveSaveSaved();
    expect((await pendingOk).confirmed).toBe(true);
    await Promise.resolve();
    expect(onConfirmedOk).toHaveBeenCalledTimes(1);
    expect(onRejectedOk).not.toHaveBeenCalled();

    mockedOptionalStore = asStoreState(latestState);
    const confirmedHtml = renderToStaticMarkup(React.createElement(FeedbackBanner, {
      feedback: { ok: true, text: 'Data berhasil disimpan ke server.' }, onDismiss: vi.fn(),
    }));
    expect(confirmedHtml).toContain('role="status"');
    expect(confirmedHtml).toContain('bg-alora-success-soft');
    expect(confirmedHtml).toContain('Data berhasil disimpan ke server.');

    mockedOptionalStore = null;
    expect(renderToStaticMarkup(React.createElement(AloraStoreProvider, {
      demoLedgerTransport: ctrl.transport,
      children: React.createElement(FeedbackBanner, {
        feedback: { ok: true, text: 'Belum terkonfirmasi' }, onDismiss: vi.fn(),
      }),
    }))).toBe('');

    const fs = await importNode<NodeFs>('node:fs');
    const path = await importNode<NodePath>('node:path');
    const url = await importNode<NodeUrl>('node:url');
    const rootDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');
    const fbSrc = fs.readFileSync(path.join(rootDir, 'src/components/shared/FeedbackBanner.tsx'), 'utf8');
    expect(fbSrc).toContain('if (isOk && (hasCloudSaveFailure || hasAuditSyncFailure) && feedback && displayText)');
    expect(fbSrc).toContain('onDismissRef.current();');

    const tsxFiles = [
      ...(await listTsxFiles(fs, path, path.join(rootDir, 'src/features'))),
      ...(await listTsxFiles(fs, path, path.join(rootDir, 'src/components'))),
    ];
    for (const file of tsxFiles) {
      if (file.endsWith('FeedbackBanner.tsx')) continue;
      const src = fs.readFileSync(file, 'utf8');
      expect(src.includes('alora-toast-enter') && src.includes('bg-alora-success-soft'), `${file} unguarded green toast`).toBe(false);
    }

    for (const rel of [
      'src/features/produksi-wip/ProduksiWipPage.tsx',
      'src/features/produksi-wip/TabSteamSerahTerima.tsx',
      'src/features/produksi-wip/CuttingRejectModal.tsx',
      'src/features/produksi-wip/GelarBatchScanModal.tsx',
      'src/features/produksi-wip/OperGarapanModal.tsx',
      'src/features/produksi-wip/MasterPekerjaModal.tsx',
      'src/features/produksi-wip/QcInProcessFormModal.tsx',
      'src/features/produksi-wip/WasteSellModal.tsx',
      'src/features/produksi-wip/TabFinalQcSortir.tsx',
      'src/features/produksi-wip/TabBagiGarapanKancing.tsx',
      'src/features/produksi-wip/TabMejaGelarCutting.tsx',
      'src/features/spk-koordinator/SpkKoordinatorPage.tsx',
      'src/features/spk-koordinator/CreateSpkFormCard.tsx',
      'src/features/spk-koordinator/PhysicalModelModal.tsx',
    ]) {
      expect(fs.readFileSync(path.join(rootDir, rel), 'utf8'), `${rel} must reference afterServerConfirm`).toContain('afterServerConfirm');
    }
  });

  it('Item 3: formatDateTimePartsWib accuracy & 2-column Tanggal/Waktu across AuditActivityPanel and all produksi-wip logs', () => {
    expect(formatDateTimePartsWib('2026-12-09T03:05:09Z')).toEqual({ date: '09 Des 2026', time: '10:05:09 WIB' });
    expect(formatDateTimePartsWib('2026-12-09T17:00:00Z')).toEqual({ date: '10 Des 2026', time: '00:00:00 WIB' });
    expect(formatDateTimePartsWib('2026-12-09')).toEqual({ date: '09 Des 2026', time: '—' });
    expect(formatDateTimePartsWib(undefined)).toEqual({ date: '-', time: '-' });

    const rich = createRichDemoAloraState();
    expect(renderToStaticMarkup(React.createElement(AuditActivityPanel, { auditLogs: rich.auditLogs }))).toContain('data-testid="log-timestamp-grid"');

    const logs: Array<[string, string]> = [
      ['QcInspectionHistoryTable', renderToStaticMarkup(React.createElement(QcInspectionHistoryTable, {
        qcInspections: rich.qcInspections, spks: rich.spks, spkMotifs: rich.spkMotifs,
        models: rich.models, fabricMotifs: rich.fabricMotifs, sewingAssignments: rich.sewingAssignments, workers: rich.workers,
      }))],
      ['QcInProcessSamplingCard', renderToStaticMarkup(React.createElement(QcInProcessSamplingCard, {
        canWrite: true, spks: rich.spks, spkMotifs: rich.spkMotifs, models: rich.models,
        fabricMotifs: rich.fabricMotifs, workers: rich.workers, sewingAssignments: rich.sewingAssignments,
        qcInProcessLogs: rich.qcInProcessLogs,
        onRecordQcInProcessLog: () => ({ ok: true, message: 'OK' }), onFeedback: () => undefined,
      }))],
      ['SteamBatchHistoryCard', renderToStaticMarkup(React.createElement(SteamBatchHistoryCard, {
        canPrintQr: true, spks: rich.spks, spkMotifs: rich.spkMotifs, models: rich.models,
        fabricMotifs: rich.fabricMotifs, fgBatches: rich.fgBatches, fgUnits: rich.fgUnits, onPrintLabels: () => undefined,
      }))],
      ['GradeBBatchPrintCard', renderToStaticMarkup(React.createElement(GradeBBatchPrintCard, {
        canPrintQr: true, spks: rich.spks, spkMotifs: rich.spkMotifs, models: rich.models,
        fabricMotifs: rich.fabricMotifs, fgBatches: rich.fgBatches, onPrintThermalLabels: () => undefined,
      }))],
    ];
    for (const [label, html] of logs) {
      expect(html, `${label} Tanggal th`).toContain('>Tanggal</th>');
      expect(html, `${label} Waktu th`).toContain('>Waktu</th>');
      expect(html, `${label} date col`).toContain('data-log-col="date"');
      expect(html, `${label} time col`).toContain('data-log-col="time"');
      expect(html, `${label} mobile grid`).toContain('data-testid="log-timestamp-grid"');
    }
  });

  it('Items 4, 5 & 7: Navy pull-to-refresh curtain + poor-network notice, 16px mobile auto-zoom CSS, and horizontal sliders', async () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const topNavHtml = renderToStaticMarkup(React.createElement(TopNavHeader, {
      currentUser: owner, companySettings: seed.companySettings, activeTab: 'dashboard',
      minStockAlerts: [], onSelectTab: () => undefined, onOpenQuickQr: () => undefined, onLogout: () => undefined,
    }));
    expect(topNavHtml).toContain('bottom-full h-[100vh] bg-alora-navy');
    expect(topNavHtml).toContain('flex-nowrap items-center gap-1.5 overflow-x-auto');

    const pullHtml = renderToStaticMarkup(React.createElement(MobilePullToRefresh));
    expect(pullHtml).toContain('data-testid="mobile-pull-refresh-hint"');
    expect(pullHtml).toContain('Tarik ke bawah untuk memuat ulang');

    const fs = await importNode<NodeFs>('node:fs');
    const path = await importNode<NodePath>('node:path');
    const url = await importNode<NodeUrl>('node:url');
    const rootDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');

    const pullSrc = fs.readFileSync(path.join(rootDir, 'src/components/shared/MobilePullToRefresh.tsx'), 'utf8');
    expect(pullSrc).toContain('data-testid="pull-refresh-poor-network"');
    expect(pullSrc).toContain('navigator.onLine === false');
    expect(pullSrc).toContain('SLOW_NETWORK_MESSAGE');

    const topNavSrc = fs.readFileSync(path.join(rootDir, 'src/features/auth/TopNavHeader.tsx'), 'utf8');
    expect(topNavSrc).toContain('<HorizontalScrollSlider');
    expect(topNavSrc).toContain('leftTestId="topnav-chevron-left"');
    expect(topNavSrc).toContain('rightTestId="topnav-chevron-right"');

    const minStockSrc = fs.readFileSync(path.join(rootDir, 'src/features/spk-koordinator/MinStockBannerDrawer.tsx'), 'utf8');
    expect(minStockSrc).toContain('<HorizontalScrollSlider');
    expect(minStockSrc).toContain('ariaLabel="Filter kategori stok menipis"');

    const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
    expect(css).toContain('@media (max-width: 767px), (hover: none) and (pointer: coarse)');
    expect(css).toMatch(/font-size:\s*16px\s*!important/);
    expect(css).toContain('select,');
    expect(css).toContain('textarea');

    const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    expect(indexHtml).not.toContain('user-scalable=no');
    expect(indexHtml).not.toContain('maximum-scale=1');
  });

  it('Item 6: renders AtelierChoiceCard across all 6 choice surfaces with ZERO bg-alora-navy text-white on selectable options', () => {
    const rich = createRichDemoAloraState();
    const roll = rich.fabricRolls.find((r) => r.status === 'issued_to_cutting')!;
    const motif = rich.fabricMotifs.find((m) => m.id === roll.motifId);
    const surfaces: Array<[string, string]> = [
      ['TabSteamSerahTerima', renderToStaticMarkup(React.createElement(TabSteamSerahTerima, {
        canWrite: true, spks: rich.spks, spkMotifs: rich.spkMotifs, models: rich.models,
        fabricMotifs: rich.fabricMotifs, qcInspections: rich.qcInspections, steamEntries: rich.steamEntries,
        fgBatches: rich.fgBatches, fgUnits: rich.fgUnits,
        onRecordSteamHandover: () => ({ ok: true, message: 'OK' }),
        onPrintThermalLabels: () => undefined, onFeedback: () => undefined,
      }))],
      ['ButtoningProcessPanel', renderToStaticMarkup(React.createElement(ButtoningProcessPanel, {
        canWrite: true, spks: rich.spks, spkMotifs: rich.spkMotifs, models: rich.models,
        fabricMotifs: rich.fabricMotifs, workers: rich.workers, sewingAssignments: rich.sewingAssignments,
        buttoningAssignments: rich.buttoningAssignments,
        onAssignButtoning: () => ({ ok: true, message: 'OK' }), onFeedback: () => undefined,
      }))],
      ['GelarBatchRollCard', renderToStaticMarkup(React.createElement(GelarBatchRollCard, {
        roll, motif, entry: createGelarDraftEntry(roll, 'return_to_rack'),
        onChange: () => undefined, onRemove: () => undefined,
      }))],
      ['PhysicalModelModal', renderToStaticMarkup(React.createElement(PhysicalModelModal, {
        open: true, canWrite: true, models: rich.models,
        onUpsertModel: () => ({ ok: true, message: 'OK', data: rich.models[0] }), onClose: () => undefined,
      }))],
      ['ThermalLabelModal', renderToStaticMarkup(React.createElement(ThermalLabelModal, {
        open: true, items: [{ qrCode: 'ALR-R-000101', title: 'Test', subtitle: 'Sub' }], onClose: () => undefined,
      }))],
      ['OwnerAccountManagerModal', renderToStaticMarkup(React.createElement(OwnerAccountManagerModal, {
        request: { mode: 'create' }, onClose: () => undefined,
        onCreateUser: () => ({ ok: true, message: 'OK', data: rich.users[0] }),
        onUpdateIdentity: () => ({ ok: true, message: 'OK', data: rich.users[0] }),
        onResetPin: () => ({ ok: true, message: 'OK' }), onSuccess: () => undefined,
      }))],
    ];
    for (const [name, html] of surfaces) {
      expect(html, `${name} AtelierChoiceCard`).toContain('data-atelier-choice="true"');
      expect(html, `${name} alora-choice-card`).toContain('alora-choice-card');
      expect(html, `${name} alora-choice-group`).toContain('alora-choice-group');
      const choiceButtons = html.match(/<button[^>]*data-atelier-choice="true"[^>]*>/g) ?? [];
      expect(choiceButtons.length, `${name} >= 2 choices`).toBeGreaterThanOrEqual(2);
      for (const btn of choiceButtons) {
        expect(btn, `${name} no bg-alora-navy text-white`).not.toContain('bg-alora-navy text-white');
      }
    }
  });
});
