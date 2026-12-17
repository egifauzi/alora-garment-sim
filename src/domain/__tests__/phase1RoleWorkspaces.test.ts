import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { AksesorisPage } from '../../features/aksesoris/AksesorisPage';
import { TopNavHeader } from '../../features/auth/TopNavHeader';
import { DashboardPage } from '../../features/dashboard/DashboardPage';
import { MinStockAlertPanel } from '../../features/dashboard/MinStockAlertPanel';
import { GudangJadiPage } from '../../features/gudang-jadi/GudangJadiPage';
import { FabricScanSpkTab } from '../../features/gudang-kain/FabricScanSpkTab';
import { GudangKainPage } from '../../features/gudang-kain/GudangKainPage';
import { ProduksiWipPage } from '../../features/produksi-wip/ProduksiWipPage';
import { WasteMajunCard } from '../../features/produksi-wip/WasteMajunCard';
import { ModelCatalogPanel } from '../../features/spk-koordinator/ModelCatalogPanel';
import { SpkKoordinatorPage } from '../../features/spk-koordinator/SpkKoordinatorPage';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { computeMinStockAlerts } from '../../store/inventoryActions';
import type { UserProfile, UserRole } from '../../types';
import { canViewFinancials, canViewWasteMajunNominal, formatRp, getEffectiveAllowedTabs } from '../../utils/formatters';
import { buildWarehouseSpkMonitorRows, filterMinStockAlertsForViewer } from '../roleWorkspaceBlueprint';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

interface NodeFs {
  readFileSync(p: string, enc: 'utf8'): string;
  readdirSync(p: string, opts: { withFileTypes: true }): Array<{ name: string; isDirectory(): boolean }>;
}
interface NodePath { dirname(p: string): string; join(...parts: string[]): string; resolve(...parts: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

async function resolveSrc(): Promise<{ fs: NodeFs; path: NodePath; srcRoot: string }> {
  const [fs, path, url] = await Promise.all([
    importNode<NodeFs>('node:fs'),
    importNode<NodePath>('node:path'),
    importNode<NodeUrl>('node:url'),
  ]);
  return { fs, path, srcRoot: path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..') };
}

function walkFiles(fs: NodeFs, path: NodePath, dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') continue;
      results.push(...walkFiles(fs, path, full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

const datasetJsonCache = new WeakMap<AloraDataset, string>();

function renderAsRole(
  dataset: AloraDataset,
  preset: 'ringkas' | 'kaya',
  role: UserRole,
  element: React.ReactElement,
): string {
  const user = dataset.users.find((u) => u.role === role);
  if (!user) throw new Error(`Missing seed user for ${role}`);
  let cachedJson = datasetJsonCache.get(dataset);
  if (!cachedJson) {
    cachedJson = JSON.stringify(dataset);
    datasetJsonCache.set(dataset, cachedJson);
  }
  const store = new Map<string, string>([
    ['alora_garment_sim_v1', cachedJson],
    ['alora_garment_user_v1', user.id],
    ['alora_garment_preset_v1', preset],
  ]);
  const fakeStorage = {
    get length() { return store.size; },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(),
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, element));
}

describe('Phase 1 Role Workspaces — Zero Mode Labels, Executive Home, Gudang SPK Monitor, RBAC & Dead-Control Guards', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('1. enforces zero staff-facing "Mode" labels, zero ReadOnlyTag, and <= 400 lines across Phase 1 modules', async () => {
    const { fs, path, srcRoot } = await resolveSrc();
    const uiFiles = [
      ...walkFiles(fs, path, path.join(srcRoot, 'components')),
      ...walkFiles(fs, path, path.join(srcRoot, 'features')),
    ];

    const forbiddenUiTokens = [
      'ReadOnlyTag',
      'Mode Baca',
      'Mode Operasional',
      'Mode Per Pcs',
      'Mode Per Batch',
      'Mode QR',
      'Mode Operator Kancing',
      'Grade & Mode',
      'Mode & Rak',
      'mode pelacakan QR',
    ];

    for (const file of uiFiles) {
      if (file.endsWith('DevFloatingPanel.tsx')) continue;
      const content = fs.readFileSync(file, 'utf8');
      for (const token of forbiddenUiTokens) {
        expect(content, `${file} must not contain "${token}"`).not.toContain(token);
      }
    }

    const phase1Files = [
      'domain/roleWorkspaceBlueprint.ts',
      'domain/roleWorkspaceHelpers.ts',
      'domain/roleWorkspaceHomeExec.ts',
      'features/dashboard/RoleWorkspaceHomeSection.tsx',
      'features/dashboard/WarehouseSpkMonitorPanel.tsx',
      'features/dashboard/DashboardPage.tsx',
      'features/dashboard/MinStockAlertPanel.tsx',
      'features/auth/TopNavHeader.tsx',
      'features/gudang-kain/GudangKainPage.tsx',
      'features/gudang-kain/FabricScanSpkTab.tsx',
      'features/gudang-kain/FabricScanInPanel.tsx',
      'features/gudang-jadi/GudangJadiPage.tsx',
      'features/produksi-wip/ProduksiWipPage.tsx',
      'features/produksi-wip/WasteMajunCard.tsx',
      'features/spk-koordinator/SpkKoordinatorPage.tsx',
      'features/aksesoris/AksesorisPage.tsx',
    ];
    for (const rel of phase1Files) {
      const lineCount = fs.readFileSync(path.join(srcRoot, rel), 'utf8').split('\n').length;
      expect(lineCount, `${rel} must stay <= 400 lines`).toBeLessThanOrEqual(400);
    }
  });

  it('2. fixes canViewFinancials for extraCapabilities & enforces Admin Produksi Majun-only nominal visibility', () => {
    const kaya = createRichDemoAloraState();
    const owner = kaya.users.find((u) => u.role === 'owner')!;
    const finance = kaya.users.find((u) => u.role === 'admin_finance')!;
    const koord = kaya.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = kaya.users.find((u) => u.role === 'admin_gudang')!;
    const prod = kaya.users.find((u) => u.role === 'admin_produksi')!;
    const inv = kaya.users.find((u) => u.role === 'admin_inventory')!;

    expect(canViewFinancials(owner)).toBe(true);
    expect(canViewFinancials(finance)).toBe(true);
    expect(canViewFinancials(gudang)).toBe(false);
    expect(canViewFinancials(prod)).toBe(false);

    // Extra capability admin_finance grants financial visibility; inactive user never gets it
    const boostedGudang: UserProfile = { ...gudang, extraCapabilities: ['admin_finance'] };
    expect(canViewFinancials(boostedGudang)).toBe(true);
    expect(canViewFinancials({ ...finance, isActive: false })).toBe(false);

    // Majun nominal visibility: Owner and Finance ONLY (R28.1 masks Rp for Admin Produksi on floor)
    expect(canViewWasteMajunNominal(owner)).toBe(true);
    expect(canViewWasteMajunNominal(finance)).toBe(true);
    expect(canViewWasteMajunNominal(prod)).toBe(false);
    expect(canViewWasteMajunNominal(koord)).toBe(false);
    expect(canViewWasteMajunNominal(gudang)).toBe(false);
    expect(canViewWasteMajunNominal(inv)).toBe(false);

    const soldWaste = kaya.wasteLogs.find((w) => w.status === 'sold' && (w.soldAmountRp ?? 0) > 0);
    expect(soldWaste).toBeDefined();
    const expectedWasteRp = formatRp(soldWaste!.soldAmountRp!);

    // Admin Produksi does NOT see Rp column or nominal figure in WasteMajunCard
    const prodWasteHtml = renderToStaticMarkup(
      React.createElement(WasteMajunCard, {
        canWrite: true,
        currentUser: prod,
        spks: kaya.spks,
        wasteLogs: kaya.wasteLogs,
        onLogWasteMajun: () => ({ ok: true, message: '' }),
        onMarkWasteSold: () => ({ ok: true, message: '' }),
        onFeedback: () => undefined,
      }),
    );
    expect(prodWasteHtml).not.toContain('Nilai Jual');
    expect(prodWasteHtml).not.toContain('Rp');
    expect(prodWasteHtml).not.toContain(expectedWasteRp);

    // Koordinator Produksi does NOT see Majun Rp column
    const koordWasteHtml = renderToStaticMarkup(
      React.createElement(WasteMajunCard, {
        canWrite: false,
        currentUser: koord,
        spks: kaya.spks,
        wasteLogs: kaya.wasteLogs,
        onLogWasteMajun: () => ({ ok: true, message: '' }),
        onMarkWasteSold: () => ({ ok: true, message: '' }),
        onFeedback: () => undefined,
      }),
    );
    expect(koordWasteHtml).not.toContain('Nilai Jual');
    expect(koordWasteHtml).not.toContain(expectedWasteRp);

    // Admin Produksi STILL sees 0% HPP/Valuation on Dashboard & ModelCatalogPanel
    const prodDashHtml = renderAsRole(kaya, 'kaya', 'admin_produksi', React.createElement(DashboardPage));
    expect(prodDashHtml).toContain('Antrean 4 Tahap Produksi Hari Ini');
    expect(prodDashHtml).not.toContain('jump-warehouse-spk-monitor');
    expect(prodDashHtml).not.toContain('Rp 77.145.819');
    expect(prodDashHtml).not.toContain('Valuasi');

    const prodModelsHtml = renderToStaticMarkup(
      React.createElement(ModelCatalogPanel, {
        canWrite: false,
        currentUser: prod,
        models: kaya.models,
        onAddNew: () => undefined,
        onEditModel: () => undefined,
      }),
    );
    expect(prodModelsHtml).not.toContain('Tarif Jahit');
  });

  it('3. renders Owner Beranda Eksekutif (4 clickable exception/Zero-Drift cards), Finance, Koordinator, Inventory & Gudang SPK Monitor', () => {
    const kaya = createRichDemoAloraState();

    // Owner Beranda Eksekutif
    const ownerDash = renderAsRole(kaya, 'kaya', 'owner', React.createElement(DashboardPage));
    expect(ownerDash).toContain('Beranda Eksekutif');
    expect(ownerDash).toContain('data-role-card="exec-pending-roll-price"');
    expect(ownerDash).toContain('data-role-card="exec-paused-spk"');
    expect(ownerDash).toContain('data-role-card="exec-supplier-return"');
    expect(ownerDash).toContain('data-role-card="exec-zero-drift"');
    expect(ownerDash).toContain('Selisih Rp 0');
    expect(ownerDash).not.toContain('warehouse-spk-monitor');
    expect(ownerDash).not.toContain('jump-warehouse-spk-monitor');

    // Admin Gudang gets 4-step worklist + above-the-fold quick-jump + Monitor SPK (0% Rp)
    const gudangDash = renderAsRole(kaya, 'kaya', 'admin_gudang', React.createElement(DashboardPage));
    expect(gudangDash).toContain('Alur Kerja Harian Admin Gudang');
    expect(gudangDash).toContain('data-testid="jump-warehouse-spk-monitor"');
    expect(gudangDash).toContain('aria-controls="warehouse-spk-monitor"');
    expect(gudangDash).toContain('Lihat Monitor SPK');
    expect(gudangDash).toContain('id="warehouse-spk-monitor"');
    expect(gudangDash).toContain('scroll-mt-36');
    expect(gudangDash).toContain('data-testid="warehouse-spk-monitor"');
    expect(gudangDash).toContain('Monitor Kebutuhan Kain &amp; Barang Jadi per SPK');
    expect(gudangDash).toContain('Distribusi Kain SPK');
    expect(gudangDash).not.toContain('Rp 77.145.819');
    // Scoped MinStockAlertPanel for Admin Gudang shows fabric alerts only (no Aksesoris slider/dead cells)
    expect(gudangDash).not.toContain('Aksesoris &amp; Part (');
    expect(gudangDash).not.toContain('Info Gudang');

    const spkMonitorRows = buildWarehouseSpkMonitorRows({
      spks: kaya.spks,
      spkMotifs: kaya.spkMotifs,
      models: kaya.models,
      fabricMotifs: kaya.fabricMotifs,
      fabricRolls: kaya.fabricRolls,
      fgBatches: kaya.fgBatches,
      fgUnits: kaya.fgUnits,
    });
    expect(spkMonitorRows.length).toBeGreaterThan(0);

    // Admin Finance, Koordinator, Admin Inventory role-native homes (no Gudang SPK quick-jump)
    const finDash = renderAsRole(kaya, 'kaya', 'admin_finance', React.createElement(DashboardPage));
    expect(finDash).toContain('Tugas Prioritas Admin Finance');
    expect(finDash).toContain('data-role-card="fin-zero-drift"');
    expect(finDash).not.toContain('jump-warehouse-spk-monitor');

    const koordDash = renderAsRole(kaya, 'kaya', 'koordinator_produksi', React.createElement(DashboardPage));
    expect(koordDash).toContain('Pusat Perencanaan SPK &amp; Pantauan Fisik Produksi');
    expect(koordDash).toContain('Terbitkan SPK Baru');
    expect(koordDash).not.toContain('jump-warehouse-spk-monitor');

    const invDash = renderAsRole(kaya, 'kaya', 'admin_inventory', React.createElement(DashboardPage));
    expect(invDash).toContain('Kendali Stok Aksesoris, Kemasan &amp; Sparepart Mesin');
    expect(invDash).not.toContain('Kain (');
    expect(invDash).not.toContain('jump-warehouse-spk-monitor');
  }, 15_000);

  it('4. enforces Capability = Presence (zero dead controls) across TopNavHeader, GudangKainPage, FabricScanSpkTab & MinStockAlertPanel', () => {
    const kaya = createRichDemoAloraState();
    const alerts = computeMinStockAlerts(kaya);

    // MinStockAlertPanel for pure Admin Gudang only shows kain alerts
    const gudangTabs = getEffectiveAllowedTabs(
      kaya.users.find((u) => u.role === 'admin_gudang')!,
      kaya.companySettings.enablePayrollModule,
    );
    const gudangAlerts = filterMinStockAlertsForViewer(alerts, gudangTabs);
    expect(gudangAlerts.every((a) => a.source === 'kain')).toBe(true);
    const gudangMinHtml = renderToStaticMarkup(
      React.createElement(MinStockAlertPanel, {
        alerts: gudangAlerts,
        allowedTabs: gudangTabs,
        onNavigateTab: () => undefined,
      }),
    );
    expect(gudangMinHtml).not.toContain('Info Gudang');
    expect(gudangMinHtml).not.toContain('Filter peringatan stok minimum');

    // Pure Admin Finance on GudangKainPage sees 2 tabs only (no floor-only scan_spk tab)
    const finGudangHtml = renderAsRole(kaya, 'kaya', 'admin_finance', React.createElement(GudangKainPage));
    expect(finGudangHtml).toContain('Stok &amp; Kain Masuk');
    expect(finGudangHtml).toContain('Retur Supplier');
    expect(finGudangHtml).not.toContain('Scan ke Cutting (SPK)');
    expect(finGudangHtml).not.toContain('Kesiapan Kain SPK');

    // Non-writer FabricScanSpkTab hides operator scan bar & radio intake cards
    const ownerScanTabHtml = renderAsRole(
      kaya,
      'kaya',
      'owner',
      React.createElement(FabricScanSpkTab, { canWrite: false, onNotify: () => undefined }),
    );
    expect(ownerScanTabHtml).not.toContain('Pilih panel pemindaian masuk rak');
    expect(ownerScanTabHtml).not.toContain('role="radiogroup"');
    expect(ownerScanTabHtml).not.toContain('Terima Kain Baru dari Supplier');
    expect(ownerScanTabHtml).toContain('Antrean Roll Menunggu Scan Masuk');
    expect(ownerScanTabHtml).toContain('role="tablist"');
    expect(ownerScanTabHtml).toContain('Kain Baru (');

    // TopNavHeader shows domain badge & named extra capability badge, zero Mode Operasional
    const boostedGudangUser: UserProfile = {
      ...kaya.users.find((u) => u.role === 'admin_gudang')!,
      extraCapabilities: ['admin_inventory'],
    };
    const topNavHtml = renderToStaticMarkup(
      React.createElement(TopNavHeader, {
        currentUser: boostedGudangUser,
        companySettings: kaya.companySettings,
        activeTab: 'dashboard',
        minStockAlerts: alerts,
        onSelectTab: () => undefined,
        onOpenQuickQr: () => undefined,
        onLogout: () => undefined,
      }),
    );
    expect(topNavHtml).not.toContain('Mode Operasional');
    expect(topNavHtml).toContain('+ Inventory');

    // All 5 operational module pages render cleanly for Owner with zero Mode Baca
    for (const el of [
      React.createElement(SpkKoordinatorPage),
      React.createElement(GudangKainPage),
      React.createElement(ProduksiWipPage),
      React.createElement(GudangJadiPage),
      React.createElement(AksesorisPage),
    ]) {
      const html = renderAsRole(kaya, 'kaya', 'owner', el);
      expect(html).not.toContain('Mode Baca');
    }
  }, 15_000);

  it('5. keeps Ringkas (Rp 18.074.200 / 150 pcs / Rp 0) and Kaya (Rp 77.145.819 / 445 pcs / Rp 0) baselines untouched', () => {
    const verify = (state: AloraDataset, expectedRp: number, expectedCut: number) => {
      const report = calculateFactoryValuation({
        models: state.models, motifs: state.fabricMotifs, rolls: state.fabricRolls,
        suratJalanReturs: state.suratJalanReturs, spks: state.spks, spkMotifs: state.spkMotifs,
        qcInspections: state.qcInspections, fgBatches: state.fgBatches, outboundLogs: state.outboundLogs,
        customerReturns: state.customerReturns, inventoryItems: state.inventoryItems,
        inventoryTransactions: state.inventoryTransactions, pieceRateLedger: state.pieceRateLedger,
        wasteLogs: state.wasteLogs,
      });
      const buckets = getReconciledAssetDisplayBuckets(report);
      expect(buckets.totalFactoryAssetRp).toBe(expectedRp);
      expect(report.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(expectedCut);
      expect(Math.abs(report.conservationDriftExactRp)).toBe(0);
    };

    verify(createInitialAloraState(), 18_074_200, 150);
    verify(createRichDemoAloraState(), RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS);
  });
});
