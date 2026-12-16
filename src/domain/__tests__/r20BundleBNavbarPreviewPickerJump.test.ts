import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AloraSelect,
  OverflowMarqueeText,
  SwatchPreviewModal,
} from '../../components/shared';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP,
} from '../../data/seedIndex';
import { AksesorisPage } from '../../features/aksesoris/AksesorisPage';
import { TopNavHeader } from '../../features/auth/TopNavHeader';
import { WarehouseDirectoryViews } from '../../features/dashboard/WarehouseDirectoryViews';
import { LaporanValuasiPage } from '../../features/finance-hpp/LaporanValuasiPage';
import { GudangJadiPage } from '../../features/gudang-jadi/GudangJadiPage';
import { FabricMotifSummaryGrid } from '../../features/gudang-kain/FabricMotifSummaryGrid';
import { GudangKainPage } from '../../features/gudang-kain/GudangKainPage';
import { ProduksiWipPage } from '../../features/produksi-wip/ProduksiWipPage';
import { SpkKoordinatorPage } from '../../features/spk-koordinator/SpkKoordinatorPage';
import { performSmartAnchorScroll } from '../../hooks/useSmartSectionJump';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { UserRole } from '../../types';
import {
  buildRichMotifSelectOption,
  buildRichSpkSelectOption,
} from '../richSelectOptions';
import {
  calculateFactoryValuation,
  getReconciledAssetDisplayBuckets,
} from '../valuationEngine';
import { buildWarehouseDirectoryItems } from '../warehouseDirectoryEngine';

interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; resolve(...parts: string[]): string; join(...parts: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

async function readSrcFile(relPath: string): Promise<string> {
  const [fs, path, url] = await Promise.all([
    importNode<NodeFs>('node:fs'), importNode<NodePath>('node:path'), importNode<NodeUrl>('node:url'),
  ]);
  const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
  return fs.readFileSync(path.join(srcRoot, relPath), 'utf8');
}

const originalWindow = globalThis.window;
afterEach(() => {
  if (originalWindow === undefined) delete (globalThis as { window?: unknown }).window;
  else globalThis.window = originalWindow;
});

function renderAsRole(dataset: AloraDataset, preset: 'ringkas' | 'kaya', role: UserRole, node: React.ReactElement): string {
  const user = dataset.users.find((u) => u.role === role);
  if (!user) throw new Error(`Missing seed user for ${role}`);
  const store = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
    ['alora_garment_dataset_preset_v1', preset],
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
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, node));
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

describe('R20 Bundle B — Responsive Navbar, Single Motif Preview, Deduplicated Pickers, MetricCard Smart Jump & Location Marquee', () => {
  it('1. Navbar: icon-only actions below 1024px (lg), single-row scrollable slider across all widths, and live --alora-sticky-header-h', async () => {
    const kaya = createRichDemoAloraState();
    for (const role of ['owner', 'admin_finance', 'koordinator_produksi', 'admin_gudang', 'admin_produksi', 'admin_inventory'] as const) {
      const user = kaya.users.find((u) => u.role === role)!;
      const html = renderToStaticMarkup(
        React.createElement(TopNavHeader, {
          currentUser: user,
          companySettings: kaya.companySettings,
          activeTab: 'dashboard',
          minStockAlerts: [],
          onSelectTab: () => undefined,
          onOpenQuickQr: () => undefined,
          onLogout: () => undefined,
        }),
      );
      expect(html).toContain('flex-nowrap items-center gap-1.5 overflow-x-auto');
      expect(html).not.toContain('md:flex-wrap');
      expect(html).toContain('aria-label="Keluar dari sistem"');
      expect(html).toContain('title="Keluar dari sistem"');
      expect(html).toContain('<span class="hidden lg:inline">Keluar</span>');
      if (role === 'owner') {
        expect(html).toContain('aria-label="Pengaturan &amp; User"');
        expect(html).toContain('<span class="hidden lg:inline">Pengaturan &amp; User</span>');
      }
      if (role !== 'admin_finance') {
        expect(html).toContain('aria-label="Scan QR Cepat"');
        expect(html).toContain('<span class="hidden lg:inline">Scan QR Cepat</span>');
      }
    }

    const topNavSrc = await readSrcFile('features/auth/TopNavHeader.tsx');
    expect(topNavSrc).not.toContain('chevronHideClass="md:hidden"');

    const shellSrc = await readSrcFile('features/auth/AppShell.tsx');
    expect(shellSrc).toContain('--alora-sticky-header-h');

    const css = await readSrcFile('index.css');
    expect(css).toContain('@media (max-height: 500px) and (orientation: landscape)');
  });

  it('2. Motif Preview: single motif renders once cleanly without Lapisan Motif Kain, while SPK/Model/FG use factory-clear headings', () => {
    const singleMotifHtml = renderToStaticMarkup(
      React.createElement(SwatchPreviewModal, {
        open: true,
        entityKind: 'motif',
        title: 'Bunga Aster',
        subtitle: 'Seri Warna: Sage Green',
        primaryCode: 'MTF-RTWL-002',
        colorHint: 'Sage Green',
        facts: [
          { label: 'Stok Rak', value: '1 Roll (120 yd)' },
          { label: 'Lokasi Aktual', value: 'RAK-A2, Ruang Produksi' },
          { label: 'Cadangan Permak', value: '1,6 m' },
        ],
        swatches: [
          { code: 'MTF-RTWL-002', name: 'Bunga Aster', colorVariant: 'Sage Green', meta: '1 Roll' },
        ],
        onClose: () => undefined,
      }),
    );
    expect(singleMotifHtml).toContain('Pratinjau Motif Kain');
    expect(singleMotifHtml).toContain('data-preview-kind="motif"');
    expect(singleMotifHtml).not.toContain('Lapisan Motif Kain');
    expect(singleMotifHtml).not.toContain('Daftar Motif pada SPK');
    expect(singleMotifHtml).toContain('RAK-A2, Ruang Produksi');
    expect(singleMotifHtml.match(/MTF-RTWL-002/g) ?? []).toHaveLength(1);

    const spkHtml = renderToStaticMarkup(
      React.createElement(SwatchPreviewModal, {
        open: true,
        entityKind: 'spk',
        title: 'SPK-2612-008 — Melisa Oneset Kancing',
        primaryCode: 'MDL-MLS',
        swatches: [
          { code: 'MTF-PPLN-002', name: 'Garis Kemeja', colorVariant: 'Sky Sand', meta: 'Target 2 Roll' },
          { code: 'MTF-RTWL-005', name: 'Abstrak Daun', colorVariant: 'Olive Drab', meta: 'Target 2 Roll' },
        ],
        onClose: () => undefined,
      }),
    );
    expect(spkHtml).toContain('Pratinjau SPK &amp; Motif Kain');
    expect(spkHtml).toContain('Daftar Motif pada SPK (2 Motif)');
    expect(spkHtml).not.toContain('Lapisan Motif Kain');

    const emptyModelHtml = renderToStaticMarkup(
      React.createElement(SwatchPreviewModal, {
        open: true,
        entityKind: 'model',
        title: 'Gamis Polos Baru',
        primaryCode: 'MDL-NEW',
        swatches: [],
        onClose: () => undefined,
      }),
    );
    expect(emptyModelHtml).toContain('Pratinjau Model Pakaian');
    expect(emptyModelHtml).toContain('Belum ada motif kain terhubung.');
  });

  it('3. Dropdown Pickers: motif dropdown shows one crisp thumbnail (zero small duplicate), while SPK dropdown keeps companion Motif swatches', () => {
    const kaya = createRichDemoAloraState();
    const motifOptions = kaya.fabricMotifs.map((m) => buildRichMotifSelectOption(m, kaya.fabricRolls));
    expect(motifOptions.every((o) => o.entityKind === 'motif' && o.motifSwatches === undefined)).toBe(true);

    const motifDropdownHtml = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: motifOptions[0].value,
        options: motifOptions,
        searchable: true,
        defaultOpen: true,
        onChange: () => undefined,
      }),
    );
    const motifListboxHtml = motifDropdownHtml.slice(motifDropdownHtml.indexOf('role="listbox"'));
    expect(motifListboxHtml).toContain('h-10 w-10 rounded-xl');
    expect(motifListboxHtml).not.toContain('h-6 w-6 rounded-md');
    expect(motifListboxHtml).not.toContain('Motif:');

    const motifMap = new Map(kaya.fabricMotifs.map((m) => [m.id, m]));
    const multiMotifSpk = kaya.spks.find((s) => kaya.spkMotifs.filter((sm) => sm.spkId === s.id).length >= 2) ?? kaya.spks[0];
    const spkOpt = buildRichSpkSelectOption({
      spk: multiMotifSpk,
      model: kaya.models.find((m) => m.id === multiMotifSpk.modelId),
      spkMotifs: kaya.spkMotifs,
      motifMap,
      fabricRolls: kaya.fabricRolls,
    });
    const spkDropdownHtml = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: spkOpt.value,
        options: [spkOpt],
        searchable: true,
        defaultOpen: true,
        onChange: () => undefined,
      }),
    );
    const spkListboxHtml = spkDropdownHtml.slice(spkDropdownHtml.indexOf('role="listbox"'));
    expect(spkListboxHtml).toContain('h-10 w-10 rounded-xl');
    expect(spkListboxHtml).toContain('h-6 w-6 rounded-md');
    expect(spkListboxHtml).toContain('Motif:');
  });

  it('4. MetricCard Smart Jump: all 4 Laporan & HPP cards are interactive, module subtabs carry dynamic sticky jump anchors, and scroll offset honors live header height', () => {
    const kaya = createRichDemoAloraState();
    const laporanHtml = renderAsRole(kaya, 'kaya', 'owner', React.createElement(LaporanValuasiPage));
    const metricButtonMatches = laporanHtml.match(/alora-metric-card-interactive/g) ?? [];
    expect(metricButtonMatches).toHaveLength(4);
    expect(laporanHtml).toContain('alora-sticky-jump-anchor');

    for (const [role, page] of [
      ['admin_gudang', React.createElement(GudangKainPage)],
      ['admin_gudang', React.createElement(GudangJadiPage)],
      ['admin_produksi', React.createElement(ProduksiWipPage)],
      ['koordinator_produksi', React.createElement(SpkKoordinatorPage)],
      ['admin_inventory', React.createElement(AksesorisPage)],
    ] as const) {
      const pageHtml = renderAsRole(kaya, 'kaya', role, page);
      expect(pageHtml).toContain('alora-sticky-jump-anchor');
    }

    let scrolledTop = -1;
    let arrivalAttr = '';
    Object.defineProperty(globalThis, 'window', {
      value: {
        scrollY: 300,
        matchMedia: () => ({ matches: false }),
        scrollTo: (opts: { top: number }) => { scrolledTop = opts.top; },
        setTimeout: () => 1,
        clearTimeout: () => undefined,
        getComputedStyle: () => ({ getPropertyValue: () => '96px' }),
      },
      configurable: true,
      writable: true,
    });
    const prevDoc = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = {
      documentElement: {},
      querySelector: () => ({ getBoundingClientRect: () => ({ height: 96 }) }),
    };
    try {
      const fakeAnchor = {
        querySelector: () => null,
        getBoundingClientRect: () => ({ top: 220 }),
        setAttribute: (_k: string, v: string) => { arrivalAttr = v; },
        removeAttribute: () => undefined,
      } as unknown as HTMLElement;
      performSmartAnchorScroll(fakeAnchor);
      expect(scrolledTop).toBe(300 + 220 - 96 - 12);
      expect(arrivalAttr).toBe('true');
    } finally {
      if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
      else (globalThis as { document?: unknown }).document = prevDoc;
    }
  });

  it('5. Location Marquee (MTF-RTWL-005) & Zero-Drift Baselines: full multi-zone location is rendered with OverflowMarqueeText and Rp 0 drift holds', async () => {
    const kaya = createRichDemoAloraState();
    const mtf005 = kaya.fabricMotifs.find((m) => m.motifCode === 'MTF-RTWL-005')!;
    const baseRoll = kaya.fabricRolls.find((r) => r.motifId === mtf005.id) ?? kaya.fabricRolls[0];
    const multiZoneRolls = [
      ...kaya.fabricRolls,
      { ...baseRoll, id: 'r-mz-recv', qrCode: 'ALR-R-910001', motifId: mtf005.id, status: 'pending_scan_in' as const, rackLocation: 'AREA-TERIMA' },
      { ...baseRoll, id: 'r-mz-rack', qrCode: 'ALR-R-910002', motifId: mtf005.id, status: 'in_stock' as const, rackLocation: 'RAK-A1' },
      { ...baseRoll, id: 'r-mz-cut', qrCode: 'ALR-R-910003', motifId: mtf005.id, status: 'issued_to_cutting' as const, rackLocation: 'RAK-A1' },
      { ...baseRoll, id: 'r-mz-kar', qrCode: 'ALR-R-910004', motifId: mtf005.id, status: 'karantina_retur' as const, rackLocation: 'KARANTINA-RETUR' },
    ];
    const dirItems = buildWarehouseDirectoryItems({
      fabricTypes: kaya.fabricTypes, fabricMotifs: [mtf005], fabricRolls: multiZoneRolls,
      remnantPermakStocks: kaya.remnantPermakStocks, fgBatches: [], fgUnits: [],
      inventoryItems: [], models: [], spks: [], spkMotifs: [],
    });
    expect(dirItems[0].rackSummary).toBe('AREA-TERIMA, RAK-A1, Di Meja Cutting, Karantina Retur');

    for (const viewStyle of ['list', 'grid'] as const) {
      const viewHtml = renderToStaticMarkup(
        React.createElement(WarehouseDirectoryViews, {
          items: dirItems,
          viewStyle,
          allowedTabs: ['gudang_kain'],
          onNavigateTab: () => undefined,
          onPreviewItem: () => undefined,
        }),
      );
      expect(viewHtml).toContain('AREA-TERIMA, RAK-A1, Di Meja Cutting, Karantina Retur');
      expect(viewHtml).toContain('data-text-marquee-active=');
    }

    const motifGridHtml = renderToStaticMarkup(
      React.createElement(FabricMotifSummaryGrid, {
        fabricMotifs: [mtf005],
        fabricRolls: multiZoneRolls,
        activeStatusFilter: 'issued_to_cutting',
        motifFilter: 'ALL',
        canPrintQr: true,
        onToggleMotifFilter: () => undefined,
        onPrintRolls: () => undefined,
      }),
    );
    expect(motifGridHtml).toContain('data-text-marquee-active=');

    const marqueeSpanHtml = renderToStaticMarkup(
      React.createElement(OverflowMarqueeText, { text: 'AREA-TERIMA, RAK-A1, Di Meja Cutting, Karantina Retur' }),
    );
    expect(marqueeSpanHtml).toContain('data-text-marquee-active=');

    const css = await readSrcFile('index.css');
    expect(css.match(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/g) ?? []).toHaveLength(1);

    const ringkas = createInitialAloraState();
    const rVal = calcVal(ringkas);
    const kVal = calcVal(kaya);
    expect(getReconciledAssetDisplayBuckets(rVal).totalFactoryAssetRp).toBe(18_074_200);
    expect(Math.abs(rVal.conservationDriftExactRp)).toBe(0);
    expect(getReconciledAssetDisplayBuckets(kVal).totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
    expect(Math.abs(kVal.conservationDriftExactRp)).toBe(0);
  });
});
