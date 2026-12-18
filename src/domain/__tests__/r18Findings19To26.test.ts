import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AloraSelect, EntityThumbnail, ListLoadMoreBar, ListSearchBar, MarqueeTextInput,
  SwatchPreviewModal, computeMarqueeTiming, filterAloraSelectOptions,
} from '../../components/shared';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP,
} from '../../data/seedIndex';
import { DashboardPage } from '../../features/dashboard/DashboardPage';
import { RoleWorkspaceHomeSection } from '../../features/dashboard/RoleWorkspaceHomeSection';
import { WarehouseInventoryDirectoryPanel } from '../../features/dashboard/WarehouseInventoryDirectoryPanel';
import { FgBatchMobileCards } from '../../features/gudang-jadi/FgBatchMobileCards';
import { FgStockDesktopTable } from '../../features/gudang-jadi/FgStockDesktopTable';
import { GudangJadiPage } from '../../features/gudang-jadi/GudangJadiPage';
import { FabricMotifSummaryGrid } from '../../features/gudang-kain/FabricMotifSummaryGrid';
import { FabricScanSpkTab } from '../../features/gudang-kain/FabricScanSpkTab';
import { FabricStockTable } from '../../features/gudang-kain/FabricStockTable';
import { GudangKainPage } from '../../features/gudang-kain/GudangKainPage';
import { MotifCombobox } from '../../features/gudang-kain/MotifCombobox';
import { buildScanOutSpkOptions } from '../../features/gudang-kain/fabricUiHelpers';
import { GradeBBatchPrintCard } from '../../features/produksi-wip/GradeBBatchPrintCard';
import { SteamBatchHistoryCard } from '../../features/produksi-wip/SteamBatchHistoryCard';
import { buildSpkThumbnailOptions } from '../../features/produksi-wip/produksiListHelpers';
import { computeMinStockAlerts } from '../../store/inventoryActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { UserRole } from '../../types';
import { buildRoleWorkspaceHome } from '../roleWorkspaceBlueprint';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';
import {
  buildWarehouseDirectoryItems, filterWarehouseDirectoryItems, resolveInventoryRackLocation,
} from '../warehouseDirectoryEngine';

interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; resolve(...parts: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

async function readIndexCss(): Promise<string> {
  const [fs, path, url] = await Promise.all([
    importNode<NodeFs>('node:fs'), importNode<NodePath>('node:path'), importNode<NodeUrl>('node:url'),
  ]);
  return fs.readFileSync(path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../index.css'), 'utf8');
}

const datasetJsonCache = new WeakMap<AloraDataset, string>();
const originalWindow = globalThis.window;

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
    clear: () => { store.clear(); },
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, element));
}

function calcVal(s: AloraDataset) {
  return calculateFactoryValuation({
    models: s.models, motifs: s.fabricMotifs, rolls: s.fabricRolls,
    suratJalanReturs: s.suratJalanReturs, spks: s.spks, spkMotifs: s.spkMotifs,
    qcInspections: s.qcInspections, fgBatches: s.fgBatches, outboundLogs: s.outboundLogs,
    customerReturns: s.customerReturns, inventoryItems: s.inventoryItems,
    inventoryTransactions: s.inventoryTransactions, pieceRateLedger: s.pieceRateLedger,
    wasteLogs: s.wasteLogs,
  });
}

afterEach(() => {
  Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
});

describe('R18 Package — Findings #19 through #26 + Stock Status Filter', () => {
  it('#19: EntityThumbnail isolates stacking context and sticky table headers stay opaque navy at z-index 20', async () => {
    const thumbHtml = renderToStaticMarkup(
      React.createElement(EntityThumbnail, {
        src: 'data:image/svg+xml,<svg/>', alt: 'Polkadot', secondarySrc: 'data:image/svg+xml,<svg/>', fallbackCode: 'MTF-01',
      }),
    );
    expect(thumbHtml).toContain('relative isolate inline-flex');
    const css = await readIndexCss();
    expect(css).toContain('thead.sticky');
    expect(css).toContain('z-index: 20');
    expect(css).toContain('background-color: var(--color-alora-navy)');
  });

  it('#20: Searchable SPK/motif pickers include motif swatches, keyword filtering & SwatchPreviewModal zoom layer', () => {
    const seed = createInitialAloraState();
    const modelMap = new Map(seed.models.map((m) => [m.id, m]));
    const motifMap = new Map(seed.fabricMotifs.map((m) => [m.id, m]));
    const scanOutOptions = buildScanOutSpkOptions(seed.spks, modelMap, seed.spkMotifs, motifMap, seed.fabricRolls);
    const firstSpkOpt = scanOutOptions.find((o) => o.value !== '');
    expect(firstSpkOpt?.motifSwatches?.length).toBeGreaterThan(0);
    expect(firstSpkOpt?.searchKeywords).toContain(seed.spks[0].spkCode);

    const firstMotif = seed.fabricMotifs.find((m) => m.id === seed.spkMotifs.find((sm) => sm.spkId === seed.spks[0].id)?.motifId)!;
    expect(filterAloraSelectOptions(scanOutOptions, firstMotif.motifName).some((o) => o.value === seed.spks[0].id)).toBe(true);

    const prodSpkOpts = buildSpkThumbnailOptions({
      spks: seed.spks, models: seed.models, spkMotifs: seed.spkMotifs, fabricMotifs: seed.fabricMotifs, emptyLabel: '-- Pilih SPK --',
    });
    expect(prodSpkOpts.find((o) => o.value === seed.spks[0].id)?.motifSwatches?.length).toBeGreaterThan(0);

    const openSelectHtml = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: seed.spks[0].id, options: scanOutOptions, searchable: true, defaultOpen: true, onChange: () => undefined,
      }),
    );
    expect(openSelectHtml).toContain('h-10 w-10 rounded-xl');
    expect(openSelectHtml).toContain('aria-label="Pratinjau ');
    expect(openSelectHtml).toContain('Ketik untuk menyaring');

    const scanTabHtml = renderAsRole(
      seed, 'ringkas', 'admin_gudang',
      React.createElement(FabricScanSpkTab, { canWrite: true, onNotify: () => undefined }),
    );
    expect(scanTabHtml).toContain('id="alora-scan-out-spk"');
    expect(scanTabHtml).toContain(`Pratinjau motif ${seed.spks[0].spkCode}`);

    const modalHtml = renderToStaticMarkup(
      React.createElement(SwatchPreviewModal, {
        open: true, title: 'SPK-2612-001', swatches: firstSpkOpt?.motifSwatches ?? [], onClose: () => undefined,
      }),
    );
    expect(modalHtml).toContain('data-testid="swatch-preview-modal"');
    expect(modalHtml).toContain('Daftar Motif pada SPK');
    expect(modalHtml).not.toContain('Lapisan Motif Kain');
  });

  it('#21: QR print buttons & headers unify to Cetak QR / Cetak QR (N) with zero legacy aliases', () => {
    const seed = createInitialAloraState();
    const stockListHtml = renderAsRole(
      seed, 'ringkas', 'admin_gudang',
      React.createElement(FabricStockTable, { initialMotifFilter: 'mtf-polka-navy', onPrintRolls: () => undefined }),
    );
    expect(stockListHtml).toContain('Cetak QR (1)');
    expect(stockListHtml).toContain('>Cetak QR</th>');
    expect(stockListHtml).toContain('whitespace-nowrap');
    expect(stockListHtml).not.toContain('Label QR');
    expect(stockListHtml).not.toContain('>Label</th>');

    const motifGridHtml = renderToStaticMarkup(
      React.createElement(FabricMotifSummaryGrid, {
        fabricMotifs: seed.fabricMotifs, fabricRolls: seed.fabricRolls, motifFilter: 'ALL',
        canPrintQr: true, onToggleMotifFilter: () => undefined, onPrintRolls: () => undefined,
      }),
    );
    expect(motifGridHtml).toContain('Cetak QR (');
    expect(motifGridHtml).not.toContain('>QR (');

    const steamHtml = renderToStaticMarkup(
      React.createElement(SteamBatchHistoryCard, {
        canPrintQr: true, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
        fabricMotifs: seed.fabricMotifs, fgBatches: seed.fgBatches, fgUnits: seed.fgUnits, onPrintLabels: () => undefined,
      }),
    );
    expect(steamHtml).toContain('>Cetak QR</th>');
    expect(steamHtml).not.toContain('Label QR');
    expect(steamHtml).not.toContain('>Stiker QR</th>');

    const gradeBHtml = renderToStaticMarkup(
      React.createElement(GradeBBatchPrintCard, {
        canPrintQr: true, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
        fabricMotifs: seed.fabricMotifs, fgBatches: seed.fgBatches.map((b) => ({ ...b, grade: 'B' as const })),
        onPrintThermalLabels: () => undefined,
      }),
    );
    expect(gradeBHtml).toContain('>Cetak QR</th>');
    expect(gradeBHtml).not.toContain('Cetak QR Grade B');
    expect(gradeBHtml).not.toContain('>Stiker QR</th>');

    const spkMap = new Map(seed.spks.map((s) => [s.id, s]));
    const spkMotifMap = new Map(seed.spkMotifs.map((sm) => [sm.id, sm]));
    const modelMap = new Map(seed.models.map((m) => [m.id, m]));
    const motifMap = new Map(seed.fabricMotifs.map((m) => [m.id, m]));
    const fgDesktopHtml = renderToStaticMarkup(
      React.createElement(FgStockDesktopTable, {
        viewMode: 'ready_stock', batches: seed.fgBatches, fgUnits: seed.fgUnits,
        pendingUnitCountByBatch: new Map(), spkMap, spkMotifMap, modelMap, motifMap,
        canWrite: true, canPrintQr: true, onPrintBatch: () => undefined,
        onPrintUnits: () => undefined, onToggleInspect: () => undefined, onOpenScanIn: () => undefined,
      }),
    );
    const fgMobileHtml = renderToStaticMarkup(
      React.createElement(FgBatchMobileCards, {
        batches: seed.fgBatches, fgUnits: seed.fgUnits, spkMap, spkMotifMap, modelMap, motifMap,
        canWrite: true, canPrintQr: true, onPrintBatch: () => undefined,
        onPrintUnits: () => undefined, onToggleInspect: () => undefined, onOpenScanIn: () => undefined,
      }),
    );
    expect(fgDesktopHtml).toContain('Cetak QR &amp; Scan Masuk');
    expect(fgDesktopHtml).toContain('Cetak QR (5)');
    expect(fgMobileHtml).toContain('Cetak QR');
    expect(fgMobileHtml).toContain('Cetak QR (5)');
    expect(fgMobileHtml).not.toContain('Cetak Label');
  });

  it('#22: FabricStockTable merges motif cards & roll table into single-source Daftar Roll (default) | Kartu Motif toggle', () => {
    const seed = createInitialAloraState();
    const listHtml = renderAsRole(seed, 'ringkas', 'admin_gudang', React.createElement(FabricStockTable, { onPrintRolls: () => undefined }));
    expect(listHtml).toContain('data-testid="fabric-view-list"');
    expect(listHtml).toContain('data-testid="fabric-view-grid"');
    expect(listHtml).toContain('Daftar Roll');
    expect(listHtml).toContain('Kartu Motif');
    expect(listHtml).not.toContain('Mode Daftar');
    expect(listHtml).not.toContain('Mode Kartu');
    expect(listHtml).toContain('<table');

    const gridHtml = renderAsRole(seed, 'ringkas', 'admin_gudang', React.createElement(FabricStockTable, { initialViewStyle: 'grid', onPrintRolls: () => undefined }));
    expect(gridHtml).not.toContain('<table');
    expect(gridHtml).toContain('Pratinjau motif');
  });

  it('#23 & #24: ListLoadMoreBar shows exact remaining count, CSS releases mobile scroll trap, and dual hero buttons align side-by-side', async () => {
    const barHtml = renderToStaticMarkup(
      React.createElement(ListLoadMoreBar, { shownCount: 25, totalCount: 34, step: 25, unitLabel: 'Roll', onLoadMore: () => undefined }),
    );
    expect(barHtml).toContain('Menampilkan 25 dari 34 Roll');
    expect(barHtml).toContain('Muat lebih banyak (+9)');
    expect(barHtml).not.toContain('Muat lebih banyak (+25)');

    const css = await readIndexCss();
    expect(css).toContain('@media (max-width: 767px)');
    expect(css).toContain('max-height: none');

    const seed = createInitialAloraState();
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;
    const kainPageHtml = renderAsRole(seed, 'ringkas', 'admin_gudang', React.createElement(GudangKainPage));
    expect(kainPageHtml).toContain('grid w-full grid-cols-2 gap-1.5 sm:flex');
    expect(kainPageHtml).toContain('Scan Keluar SPK');
    expect(kainPageHtml).toContain('Panel Scan Roll');

    const jadiPageHtml = renderAsRole(seed, 'ringkas', 'admin_gudang', React.createElement(GudangJadiPage));
    expect(jadiPageHtml).toContain('grid w-full grid-cols-2 gap-1.5 sm:flex');
    expect(jadiPageHtml).toContain('Scan Masuk FG');
    expect(jadiPageHtml).toContain('Form Pengiriman');

    const roleHome = buildRoleWorkspaceHome({
      viewer: gudang, allowedTabs: ['dashboard', 'gudang_kain', 'gudang_jadi'],
      enablePayrollModule: false, fabricRolls: seed.fabricRolls, suratJalanReturs: seed.suratJalanReturs,
      spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
      sewingAssignments: seed.sewingAssignments, qcInspections: seed.qcInspections,
      steamEntries: seed.steamEntries, fgBatches: seed.fgBatches, fgUnits: seed.fgUnits,
      customerReturns: seed.customerReturns, inventoryItems: seed.inventoryItems,
      minStockAlerts: computeMinStockAlerts(seed), pieceRateLedger: seed.pieceRateLedger,
      valuationReport: calcVal(seed),
    });
    const heroHtml = renderToStaticMarkup(
      React.createElement(RoleWorkspaceHomeSection, {
        model: roleHome, showHeroBanner: true, unitBalanced: true,
        spkMonitorQuickJump: { spkCount: 2, targetId: 'warehouse-spk-monitor', onJump: () => undefined },
        onNavigateTab: () => undefined,
      }),
    );
    expect(heroHtml).toContain('grid w-full grid-cols-2 gap-1.5 sm:flex');
    expect(heroHtml).toContain('Monitor SPK (2)');
  });

  it('#25: OverflowMarqueePlaceholder wires marquee gliding with single reduced-motion guard', async () => {
    const timing = computeMarqueeTiming(96);
    expect(timing.shiftPx).toBe(-108);
    expect(timing.durationSec).toBeGreaterThanOrEqual(5.5);

    const searchHtml = renderToStaticMarkup(
      React.createElement(ListSearchBar, { value: '', onChange: () => undefined, placeholder: 'Cari kode QR roll, motif, atau warna...' }),
    );
    expect(searchHtml).toContain('data-marquee-active=');

    const seed = createInitialAloraState();
    const comboHtml = renderToStaticMarkup(
      React.createElement(MotifCombobox, {
        fabricTypes: seed.fabricTypes, fabricMotifs: seed.fabricMotifs, fabricRolls: seed.fabricRolls,
        selectedFabricTypeId: seed.fabricTypes[0].id, value: '', colorVariant: '',
        onChangeValue: () => undefined, onSelectExisting: () => undefined,
      }),
    );
    expect(comboHtml).toContain('Pilih motif terdaftar atau ketik motif baru...');
    expect(comboHtml).toContain('data-marquee-active=');

    const inputHtml = renderToStaticMarkup(
      React.createElement(MarqueeTextInput, {
        value: '', onChange: () => undefined, placeholder: 'Contoh: Nota beli #812 / Sisa kancing SPK / Hitung rak...',
      }),
    );
    expect(inputHtml).toContain('data-marquee-active=');

    const css = await readIndexCss();
    expect(css.match(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/g) ?? []).toHaveLength(1);
    expect(css).toContain('aloraPlaceholderGlide');
  });

  it('#26 (+ G Stock Status Filter) & Zero-Drift Baselines: Complete 6-role directory with rack locations, 0% Rp, and exact Ringkas/Kaya Rp 0 drift', () => {
    const ringkas = createInitialAloraState();
    const kaya = createRichDemoAloraState();
    const dirItems = buildWarehouseDirectoryItems({
      fabricTypes: kaya.fabricTypes, fabricMotifs: kaya.fabricMotifs, fabricRolls: kaya.fabricRolls,
      remnantPermakStocks: kaya.remnantPermakStocks, fgBatches: kaya.fgBatches,
      inventoryItems: kaya.inventoryItems, models: kaya.models, spks: kaya.spks, spkMotifs: kaya.spkMotifs,
    });

    expect(dirItems.some((i) => i.category === 'kain')).toBe(true);
    expect(dirItems.some((i) => i.category === 'barang_jadi')).toBe(true);
    expect(dirItems.some((i) => i.category === 'aksesoris')).toBe(true);
    expect(dirItems.some((i) => i.category === 'model')).toBe(true);
    expect(dirItems.every((i) => i.rackSummary.length > 0)).toBe(true);
    expect(resolveInventoryRackLocation({ category: 'sparepart' })).toBe('BP-PRT');
    expect(resolveInventoryRackLocation({ category: 'kemasan' })).toBe('BP-KMS');
    expect(resolveInventoryRackLocation({ category: 'aksesoris' })).toBe('BP-ACC');

    const minOnly = filterWarehouseDirectoryItems(dirItems, { category: 'all', stockStatus: 'minimum', query: '' });
    const safeOnly = filterWarehouseDirectoryItems(dirItems, { category: 'all', stockStatus: 'aman', query: '' });
    expect(minOnly.length).toBeGreaterThan(0);
    expect(safeOnly.length).toBeGreaterThan(0);
    const activePrimaryCount = dirItems.filter((i) => i.isPrimaryEntity && !i.isArchivedDepleted).length;
    expect(minOnly.length + safeOnly.length).toBe(activePrimaryCount);
    expect(minOnly.every((i) => i.isLowStock)).toBe(true);
    expect(safeOnly.every((i) => !i.isLowStock)).toBe(true);

    const panelHtml = renderAsRole(
      kaya, 'kaya', 'admin_gudang',
      React.createElement(WarehouseInventoryDirectoryPanel, {
        allowedTabs: ['dashboard', 'gudang_kain', 'gudang_jadi'], onNavigateTab: () => undefined,
      }),
    );
    for (const expected of [
      'Direktori &amp; Pelacakan Persediaan', 'Stok Menipis (', 'Filter &amp; Urutkan', 'Scan QR', 'Kartu', 'Daftar',
      'Semua', 'Roll Kain',
      'Kain &amp; Motif', 'Barang Jadi', 'Aksesoris &amp; Part', 'Model',
    ]) {
      expect(panelHtml).toContain(expected);
    }
    expect(panelHtml).not.toContain('Rp ');

    for (const role of ['owner', 'admin_finance', 'koordinator_produksi', 'admin_gudang', 'admin_produksi', 'admin_inventory'] as const) {
      const dashHtml = renderAsRole(ringkas, 'ringkas', role, React.createElement(DashboardPage));
      expect(dashHtml, `Dashboard for ${role} must render full inventory directory`).toContain('data-testid="warehouse-inventory-directory"');
    }

    const rVal = calcVal(ringkas);
    const kVal = calcVal(kaya);
    expect(getReconciledAssetDisplayBuckets(rVal).totalFactoryAssetRp).toBe(18_074_200);
    expect(Math.abs(rVal.conservationDriftExactRp)).toBe(0);
    expect(getReconciledAssetDisplayBuckets(kVal).totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
    expect(Math.abs(kVal.conservationDriftExactRp)).toBe(0);
  });
});
