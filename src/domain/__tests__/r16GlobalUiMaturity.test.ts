import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ATELIER_LOTTIE_SETTLED_FRAME,
  AtelierMicroLottie,
  getAtelierMicroLottieJson,
  MetricCard,
  type AtelierLottieKind,
} from '../../components/shared';
import { createBlankAloraState, createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { AuditActivityPanel } from '../../features/dashboard/AuditActivityPanel';
import { DashboardPage } from '../../features/dashboard/DashboardPage';
import { OperationalInsightsStrip } from '../../features/dashboard/OperationalInsightsStrip';
import { SpkKoordinatorPage } from '../../features/spk-koordinator/SpkKoordinatorPage';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { AloraDataset } from '../../store/storeTypes';
import { DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID, type UserProfile, type UserRole } from '../../types';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import {
  buildOperationalInsights,
  filterNonDuplicateDashboardInsights,
  type OperationalInsightCard,
} from '../operationalInsights';
import { buildRoleWorkspaceHome } from '../roleWorkspaceBlueprint';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';
import { buildWarehouseDirectoryItems, filterWarehouseDirectoryItems } from '../warehouseDirectoryEngine';

const STORAGE_KEY = 'alora_garment_sim_v1';
const SESSION_STORAGE_KEY = 'alora_garment_user_v1';

interface NodeFs {
  readFileSync(filePath: string, encoding: 'utf8'): string;
}
interface NodePath {
  dirname(filePath: string): string;
  join(...segments: string[]): string;
  resolve(...segments: string[]): string;
}
interface NodeUrl {
  fileURLToPath(url: string): string;
}

async function importNode<T>(spec: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ spec);
  return mod as T;
}

function renderSpkWithUser(dataset: AloraDataset, user: UserProfile, initialSubTab?: 'daftar_spk' | 'buat_spk' | 'katalog_model'): string {
  const mem = new Map<string, string>([
    [STORAGE_KEY, JSON.stringify(dataset)],
    [SESSION_STORAGE_KEY, user.id],
  ]);
  const fakeStorage = {
    get length() { return mem.size; },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => { mem.clear(); },
  };
  const origWindow = (globalThis as { window?: unknown }).window;
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage, sessionStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  try {
    return renderToStaticMarkup(
      React.createElement(AloraStoreProvider, null, React.createElement(SpkKoordinatorPage, { initialSubTab })),
    );
  } finally {
    Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true });
  }
}

function makeInsight(id: string): OperationalInsightCard {
  return {
    id,
    severity: 'warning',
    category: 'Gudang Kain',
    title: `Antrean ${id}`,
    metricBadge: '1 Roll',
    detail: 'Detail singkat antrean operasional.',
    actionLabel: 'Buka Modul',
    targetTab: 'gudang_kain',
    targetIntent: { subTab: 'stok_masuk' },
    isFinancial: false,
  };
}

describe('R16 — Global UI/UX Maturity (#13, #14, #15 & Atelier Micro-Interactions)', () => {
  it('1. #13 Global: removes #B5895A reveal outline & 3x re-animation, and decouples passive sub-tabs from scroll/autofocus across all 6 pages', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const hookSrc = fs.readFileSync(path.join(srcRoot, 'hooks/useFormRevealAndFocus.ts'), 'utf8');
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');

    expect(hookSrc).toContain('data-alora-reveal-target');
    expect(hookSrc).not.toContain('data-alora-revealed');
    expect(hookSrc).not.toContain('950');

    expect(css).toContain('[data-alora-reveal-target="true"]');
    expect(css).not.toContain('[data-alora-revealed="true"]');
    expect(css).not.toContain('outline: 2px solid #B5895A');
    expect(css).not.toContain('aloraRevealArrive');

    const subTabPages = [
      'features/produksi-wip/ProduksiWipPage.tsx',
      'features/spk-koordinator/SpkKoordinatorPage.tsx',
      'features/gudang-kain/GudangKainPage.tsx',
      'features/gudang-jadi/GudangJadiPage.tsx',
      'features/aksesoris/AksesorisPage.tsx',
      'features/finance-hpp/LaporanValuasiPage.tsx',
    ];
    for (const rel of subTabPages) {
      const pageSrc = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      expect(pageSrc, `${rel} must set focusFirstField: false on sub-tab reveal hook`).toContain('focusFirstField: false');
      const handleBlock = pageSrc.match(/const handleSelectSubTab[\s\S]*?\n  \};/)?.[0] ?? '';
      expect(handleBlock.length, `${rel} handleSelectSubTab`).toBeGreaterThan(0);
      expect(handleBlock, `${rel} passive sub-tab must not trigger reveal scroll`).not.toContain('RevealSeq');
    }
  });

  it('2. #14 Global: keeps AloraSubTabBar strictly above CreateSpkFormCard and all sub-tab content on SPK & Model', () => {
    const state = createInitialAloraState();
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;

    for (const tab of ['daftar_spk', 'buat_spk', 'katalog_model'] as const) {
      const html = renderSpkWithUser(state, koord, tab);
      const subTabIdx = html.indexOf('alora-subtab-shell');
      expect(subTabIdx, `subTab=${tab} renders AloraSubTabBar`).toBeGreaterThan(-1);
      if (tab === 'buat_spk') {
        const panelIdx = html.indexOf('id="alora-create-spk-panel"');
        expect(panelIdx).toBeGreaterThan(subTabIdx);
        expect(html).toContain('Tutup Form SPK');
      }
    }
  });

  it('3. #15 Global: calibrates desktop container & all 4/5/6-item grids while keeping mobile < 1024px untouched', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');

    expect(css).toContain('max-width: 96rem;');
    expect(css).toContain('padding-left: max(0.75rem, calc(env(safe-area-inset-left, 0px) + 0.5rem));');
    expect(css).toContain('padding-left: max(1.25rem, calc(env(safe-area-inset-left, 0px) + 0.75rem));');
    expect(css).toContain('clamp(2.5rem, 4.2vw, 4rem)');

    const fourCardPages = [
      'features/spk-koordinator/SpkKoordinatorPage.tsx',
      'features/gudang-kain/GudangKainPage.tsx',
      'features/gudang-jadi/GudangJadiPage.tsx',
      'features/aksesoris/AksesorisPage.tsx',
      'features/finance-hpp/LaporanValuasiPage.tsx',
      'features/finance-hpp/PeriodAnalyticsTab.tsx',
      'features/payroll-borongan/PayrollBoronganPage.tsx',
    ];
    for (const rel of fourCardPages) {
      const src = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      expect(src, `${rel} uses calm 2x2 desktop KPI strip`).toContain('grid-cols-2 gap-2.5 sm:gap-3 lg:gap-4');
      expect(src, `${rel} removes stretched lg:grid-cols-4 KPI strip`).not.toContain('grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4');
    }

    const dashSrc = fs.readFileSync(path.join(srcRoot, 'features/dashboard/DashboardPage.tsx'), 'utf8');
    expect(dashSrc).not.toContain('xl:grid-cols-6');
    expect(dashSrc).not.toContain('label="Roll Kain Ready"');

    const tariffSrc = fs.readFileSync(path.join(srcRoot, 'features/finance-hpp/ModelTariffEditorPanel.tsx'), 'utf8');
    expect(tariffSrc).toContain('sm:grid-cols-2 lg:grid-cols-3 lg:gap-4');
    expect(tariffSrc).not.toContain('lg:grid-cols-6');

    const workerFormSrc = fs.readFileSync(path.join(srcRoot, 'features/payroll-borongan/PayrollHistoryAndWorkerForm.tsx'), 'utf8');
    expect(workerFormSrc).toContain('sm:grid-cols-2 lg:grid-cols-3 lg:gap-4');
    expect(workerFormSrc).not.toContain('lg:grid-cols-6');

    for (const rel of ['features/produksi-wip/ProduksiWipPage.tsx', 'features/finance-hpp/ZeroDriftAssetTab.tsx']) {
      const src = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      expect(src, `${rel} uses zero-orphan 3+2 desktop bento grid`).toContain('grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-6 lg:gap-4');
      expect(src).toContain('lg:col-span-2');
      expect(src).toContain('lg:col-span-3');
      expect(src).not.toContain('lg:grid-cols-5');
    }

    const html2 = renderToStaticMarkup(
      React.createElement(OperationalInsightsStrip, { insights: [makeInsight('a'), makeInsight('b')], onNavigateTab: () => undefined }),
    );
    expect(html2).toContain('lg:grid-cols-2');
    const html3 = renderToStaticMarkup(
      React.createElement(OperationalInsightsStrip, {
        insights: [makeInsight('a'), makeInsight('b'), makeInsight('c')],
        onNavigateTab: () => undefined,
      }),
    );
    expect(html3).toContain('lg:grid-cols-3');
  });

  it('4. #5 Micro-Interactions, Reduced-Motion, Server-Confirmation Guard & Zero-Drift Baselines remain 100% intact', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');
    const feedbackSrc = fs.readFileSync(path.join(srcRoot, 'components/shared/FeedbackBanner.tsx'), 'utf8');

    const interactiveMetric = renderToStaticMarkup(
      React.createElement(MetricCard, { label: 'SPK Aktif', value: '2', onClick: () => undefined }),
    );
    expect(interactiveMetric).toContain('alora-metric-card');
    expect(interactiveMetric).toContain('alora-metric-card-interactive');

    expect(css).toContain('@media (hover: hover) and (pointer: fine)');
    expect(css).toContain('.alora-metric-card-interactive:hover');
    expect(css).toContain('@keyframes aloraGoldFilamentIn');
    expect(css).toContain('--font-brand-wordmark: "Cinzel"');
    expect(css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)/g) ?? []).toHaveLength(1);
    const reducedBlock = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
    expect(reducedBlock).toContain('.alora-metric-card-interactive');
    expect(reducedBlock).toContain('.alora-subtab-btn[data-active=\'true\']::before');

    expect(feedbackSrc).toContain('shouldSuppressGreenToast');

    for (const [dataset, expectedTotal, expectedCut] of [
      [createInitialAloraState(), 18_074_200, 150],
      [createRichDemoAloraState(), RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS],
    ] as const) {
      const report = calculateFactoryValuation({
        models: dataset.models, motifs: dataset.fabricMotifs, rolls: dataset.fabricRolls,
        spks: dataset.spks, spkMotifs: dataset.spkMotifs, qcInspections: dataset.qcInspections,
        fgBatches: dataset.fgBatches, outboundLogs: dataset.outboundLogs, customerReturns: dataset.customerReturns,
        inventoryItems: dataset.inventoryItems, inventoryTransactions: dataset.inventoryTransactions,
        pieceRateLedger: dataset.pieceRateLedger, wasteLogs: dataset.wasteLogs,
      });
      const buckets = getReconciledAssetDisplayBuckets(report);
      expect(buckets.totalFactoryAssetRp).toBe(expectedTotal);
      expect(Math.abs(report.conservationDriftExactRp)).toBeLessThan(0.01);
      expect(report.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(expectedCut);
    }
  });

  it('5. R25 Wave 2A: micro-Lottie vector docs, B1-B8 bloat cleanup, transit insight dedup, multi-WH directory & 5-row audit', () => {
    expect(ATELIER_LOTTIE_SETTLED_FRAME).toBe(24);
    for (const kind of ['tailor_needle', 'fabric_roll', 'garment_hanger', 'warehouse_transfer'] as const) {
      const doc = getAtelierMicroLottieJson(kind);
      expect(doc.v).toBe('5.7.4');
      expect([doc.w, doc.h, doc.fr, doc.ip, doc.op]).toEqual([48, 48, 30, 0, 28]);
      const json = JSON.stringify(doc);
      expect(json).toContain('0.043,0.114,0.227,1');
      expect(json).toContain('0.71,0.537,0.353,1');
      const lottieHtml = renderToStaticMarkup(React.createElement(AtelierMicroLottie, { kind, size: 24 }));
      expect(lottieHtml).toContain(`data-atelier-lottie="${kind}"`);
      expect(lottieHtml).toContain('<svg');
    }

    const kaya = createRichDemoAloraState();
    const gudang = kaya.users.find((u) => u.role === 'admin_gudang')!;
    const gTabs = getEffectiveAllowedTabs(gudang, true);
    const transit = [{
      id: 'trf-w2a', sjNumber: 'SJ-TRF-20261216-001', fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID,
      assetKind: 'fabric_roll' as const, mode: 'two_step' as const, status: 'in_transit' as const, items: [],
      createdBy: gudang.id, createdAt: '2026-12-16T08:00:00+07:00',
    }];
    const gInsights = buildOperationalInsights({
      viewer: gudang, allowedTabs: gTabs, fabricRolls: kaya.fabricRolls, spks: kaya.spks, spkMotifs: kaya.spkMotifs,
      models: kaya.models, sewingAssignments: kaya.sewingAssignments, buttoningAssignments: kaya.buttoningAssignments,
      qcInspections: kaya.qcInspections, steamEntries: kaya.steamEntries, fgBatches: kaya.fgBatches,
      minStockAlerts: [], pieceRateLedger: kaya.pieceRateLedger, warehouseTransfers: transit, enablePayrollModule: true,
    });
    const transitCard = gInsights.find((c) => c.id === 'ins-transit-gudang');
    expect(transitCard?.severity).toBe('warning');
    expect(/rp/i.test(JSON.stringify(transitCard))).toBe(false);

    const valRep = calculateFactoryValuation({
      models: kaya.models, motifs: kaya.fabricMotifs, rolls: kaya.fabricRolls, spks: kaya.spks, spkMotifs: kaya.spkMotifs,
      qcInspections: kaya.qcInspections, fgBatches: kaya.fgBatches, outboundLogs: kaya.outboundLogs, customerReturns: kaya.customerReturns,
      inventoryItems: kaya.inventoryItems, inventoryTransactions: kaya.inventoryTransactions, pieceRateLedger: kaya.pieceRateLedger, wasteLogs: kaya.wasteLogs,
    });
    const gHome = buildRoleWorkspaceHome({
      viewer: gudang, allowedTabs: gTabs, enablePayrollModule: true, fabricRolls: kaya.fabricRolls, suratJalanReturs: kaya.suratJalanReturs,
      spks: kaya.spks, spkMotifs: kaya.spkMotifs, models: kaya.models, sewingAssignments: kaya.sewingAssignments, qcInspections: kaya.qcInspections,
      steamEntries: kaya.steamEntries, fgBatches: kaya.fgBatches, fgUnits: kaya.fgUnits, customerReturns: kaya.customerReturns,
      inventoryItems: kaya.inventoryItems, minStockAlerts: [], pieceRateLedger: kaya.pieceRateLedger, valuationReport: valRep,
    });
    const deduped = filterNonDuplicateDashboardInsights(gInsights, gHome);
    expect(deduped.some((c) => c.id === 'ins-transit-gudang')).toBe(true);
    expect(deduped.some((c) => c.id === 'ins-scan-kain')).toBe(false);

    const blank = createBlankAloraState();
    const blankOwner = blank.users.find((u) => u.role === 'owner')!;
    const blankInsights = buildOperationalInsights({
      viewer: blankOwner, allowedTabs: getEffectiveAllowedTabs(blankOwner, true), fabricRolls: [], spks: [], spkMotifs: [],
      models: [], sewingAssignments: [], buttoningAssignments: [], qcInspections: [], steamEntries: [], fgBatches: [],
      minStockAlerts: [], pieceRateLedger: [], enablePayrollModule: true,
    });
    expect(filterNonDuplicateDashboardInsights(blankInsights, { ...gHome, cards: [] })).toEqual([]);

    const splitAcc = { ...kaya.inventoryItems[0], currentStock: 380, stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 200, [SECONDARY_WAREHOUSE_ID]: 180 } };
    const dirItems = buildWarehouseDirectoryItems({
      fabricTypes: kaya.fabricTypes, fabricMotifs: kaya.fabricMotifs, fabricRolls: kaya.fabricRolls,
      remnantPermakStocks: kaya.remnantPermakStocks, fgBatches: kaya.fgBatches, fgUnits: kaya.fgUnits,
      inventoryItems: [splitAcc, ...kaya.inventoryItems.slice(1)], models: kaya.models, spks: kaya.spks, spkMotifs: kaya.spkMotifs,
      warehouses: kaya.warehouses,
    });
    const accDir = dirItems.find((i) => i.id === `dir-acc-${splitAcc.id}`)!;
    expect(accDir.warehouseIds).toEqual([DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID]);
    expect(accDir.rackSummary).toContain('Bojong Parang');
    expect(accDir.rackSummary).toContain('Sambong');
    expect(filterWarehouseDirectoryItems(dirItems, { category: 'all', stockStatus: 'all', query: '', warehouseId: SECONDARY_WAREHOUSE_ID }).some((i) => i.id === accDir.id)).toBe(true);

    const auditHtml = renderToStaticMarkup(React.createElement(AuditActivityPanel, { auditLogs: kaya.auditLogs }));
    expect(auditHtml).toContain('data-testid="audit-toggle-expand"');
    expect((auditHtml.match(/data-testid="log-timestamp-grid"/g) ?? []).length).toBe(5);

    const roleLottie: Record<UserRole, AtelierLottieKind> = {
      owner: 'garment_hanger', admin_finance: 'garment_hanger', koordinator_produksi: 'tailor_needle',
      admin_produksi: 'tailor_needle', admin_gudang: 'fabric_roll', admin_inventory: 'warehouse_transfer',
    };
    const origWindow = (globalThis as { window?: unknown }).window;
    try {
      const kayaMw = { ...kaya, companySettings: { ...kaya.companySettings, enableMultiWarehouse: true } };
      for (const [role, kind] of Object.entries(roleLottie) as Array<[UserRole, AtelierLottieKind]>) {
        const user = kayaMw.users.find((u) => u.role === role)!;
        const mem = new Map<string, string>([[STORAGE_KEY, JSON.stringify(kayaMw)], [SESSION_STORAGE_KEY, user.id]]);
        const st = { get length() { return mem.size; }, key: (i: number) => [...mem.keys()][i] ?? null, getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k), clear: () => mem.clear() };
        Object.defineProperty(globalThis, 'window', { value: { localStorage: st, sessionStorage: st }, configurable: true, writable: true });
        const html = renderToStaticMarkup(React.createElement(AloraStoreProvider, null, React.createElement(DashboardPage)));
        expect(html).not.toContain('Roll Kain Ready');
        expect(html).toContain('data-testid="production-flow-critical-stock-btn"');
        expect(html).toContain(`data-atelier-lottie="${kind}"`);
        expect(html).toContain('data-testid="directory-wh-all"');
        expect(html).toContain(`data-testid="directory-wh-${SECONDARY_WAREHOUSE_ID}"`);
      }
    } finally {
      Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true });
    }
  });
});
