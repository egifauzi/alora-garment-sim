import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AloraSelect,
  type AloraSelectOption,
  SelectOptionThumb,
  advanceAloraSelectArrowDown,
  formatSwatchMonogram,
  reduceFilterScopedLimit,
  resolveVisibleFilterLimit,
} from '../../components/shared';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { AksesorisPage } from '../../features/aksesoris/AksesorisPage';
import {
  BestSellerRankingCard,
  type MotifRankingRow,
} from '../../features/finance-hpp/BestSellerRankingCard';
import {
  FG_OUTBOUND_UNIT_PAGE_STEP,
  FgOutboundFormCard,
  toggleSelectedUnitQr,
} from '../../features/gudang-jadi/FgOutboundFormCard';
import { FgOutboundUnitPicker } from '../../features/gudang-jadi/FgOutboundUnitPicker';
import { FabricReturTab } from '../../features/gudang-kain/FabricReturTab';
import { FabricStockTable } from '../../features/gudang-kain/FabricStockTable';
import { MotifCombobox } from '../../features/gudang-kain/MotifCombobox';
import { PayrollWorkerDesktopTable } from '../../features/payroll-borongan/PayrollWorkerDesktopTable';
import {
  reducePayrollListPageState,
  resolvePayrollIncludePaidFromDate,
} from '../../features/payroll-borongan/PayrollWorkerTables';
import { shouldResetCuttingRollsOnSpkChange } from '../../features/produksi-wip/CuttingSpkRollsCard';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { FinishedGoodsUnit, UserProfile } from '../../types';

function renderWithStoreUser(
  dataset: AloraDataset,
  user: UserProfile,
  element: React.ReactElement,
): string {
  const mem = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
  ]);
  const fakeStorage = {
    get length() { return mem.size; },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => { mem.clear(); },
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage, sessionStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, element));
}

describe('Sepaket Grill UI & Caps Remediation Suite (D-03, D-05, D-07b, D-08a..e)', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('1. D-05: strips entity prefixes to <= 4 chars in SelectOptionThumb and unifies MotifCombobox & FabricStockTable monograms', () => {
    expect(formatSwatchMonogram('MTF-LNAG-002')).toBe('LNAG');
    expect(formatSwatchMonogram('MTF-SHKL-002')).toBe('SHKL');
    expect(formatSwatchMonogram('MDL-MLS')).toBe('MLS');
    expect(formatSwatchMonogram('SPK-2612-001')).toBe('2612');
    expect(formatSwatchMonogram('ACC-KNC-14')).toBe('KNC');
    expect(formatSwatchMonogram('KEM-PLB-3040')).toBe('PLB');
    expect(formatSwatchMonogram('SPR-JRM-DB1')).toBe('JRM');

    const thumbSmHtml = renderToStaticMarkup(
      React.createElement(SelectOptionThumb, {
        size: 'sm',
        option: {
          label: 'Tenun Natural Kopi',
          thumbnailSrc: '',
          thumbnailColorHint: 'Espresso',
          thumbnailInitials: 'MTF-LNAG-002',
        },
      }),
    );
    expect(thumbSmHtml).toContain('data-swatch-fallback="true"');
    expect(thumbSmHtml).toContain('overflow-hidden');
    expect(thumbSmHtml).toContain('>LNAG</span>');
    expect(thumbSmHtml).not.toContain('MTF-LNAG-002');

    const kaya = createRichDemoAloraState();
    const kopi = kaya.fabricMotifs.find((m) => m.motifCode === 'MTF-LNAG-002')!;
    const cemara = kaya.fabricMotifs.find((m) => m.motifCode === 'MTF-SHKL-002')!;
    // Demo Kaya now ships photos for every motif; the monogram fallback path is
    // exercised with explicit photo-less variants of the same two motifs.
    const photolessMotifs = kaya.fabricMotifs.map((m) =>
      m.id === kopi.id || m.id === cemara.id ? { ...m, photoUrl: '' } : m,
    );
    const kayaPhotoless = { ...kaya, fabricMotifs: photolessMotifs };
    const closedComboHtml = renderToStaticMarkup(
      React.createElement(MotifCombobox, {
        fabricTypes: kaya.fabricTypes,
        fabricMotifs: photolessMotifs,
        fabricRolls: kaya.fabricRolls,
        selectedFabricTypeId: kopi.fabricTypeId,
        value: kopi.motifName,
        colorVariant: kopi.colorVariant,
        onChangeValue: () => undefined,
        onSelectExisting: () => undefined,
      }),
    );
    expect(closedComboHtml).toContain('>LNAG</span>');
    expect(closedComboHtml).not.toContain('>TN</span>');

    const gudang = kaya.users.find((u) => u.role === 'admin_gudang')!;
    const stockKopiHtml = renderWithStoreUser(
      kayaPhotoless,
      gudang,
      React.createElement(FabricStockTable, { onPrintRolls: () => undefined, initialMotifFilter: kopi.id }),
    );
    expect(stockKopiHtml).toContain('>LNAG</span>');
    expect(stockKopiHtml).not.toContain('>TN</span>');

    const stockCemaraHtml = renderWithStoreUser(
      kayaPhotoless,
      gudang,
      React.createElement(FabricStockTable, { onPrintRolls: () => undefined, initialMotifFilter: cemara.id }),
    );
    expect(stockCemaraHtml).toContain('>SHKL</span>');
    expect(stockCemaraHtml).not.toContain('>PJ</span>');
  });

  it('2. D-08d: excludes empty-value placeholder from >= 12 auto-search, omits search hint when searchable=false, and auto-loads past 60 on ArrowDown', () => {
    const makeReal = (n: number): AloraSelectOption[] =>
      Array.from({ length: n }, (_, i) => ({ value: `opt-${i + 1}`, label: `Opsi Nyata ${i + 1}` }));
    const placeholder: AloraSelectOption = { value: '', label: '-- Pilih Opsi --' };

    const elevenHtml = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: '', defaultOpen: true, onChange: () => undefined, options: [placeholder, ...makeReal(11)],
      }),
    );
    expect(elevenHtml).toContain('role="listbox"');
    expect(elevenHtml).not.toContain('type="text"');

    const twelveHtml = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: '', defaultOpen: true, onChange: () => undefined, options: [placeholder, ...makeReal(12)],
      }),
    );
    expect(twelveHtml).toContain('type="text"');

    const nonSearchable65Html = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: 'opt-1', defaultOpen: true, searchable: false, onChange: () => undefined, options: makeReal(65),
      }),
    );
    expect(nonSearchable65Html).toContain('Menampilkan 60 dari 65 item');
    expect(nonSearchable65Html).toContain('Muat lebih banyak (+60)');
    expect(nonSearchable65Html).not.toContain('ketik untuk menyaring');

    const items75 = makeReal(75);
    expect(advanceAloraSelectArrowDown(items75, 60, 58)).toEqual({ nextIndex: 59, loadMore: false });
    expect(advanceAloraSelectArrowDown(items75, 60, 59)).toEqual({ nextIndex: 60, loadMore: true });
    expect(advanceAloraSelectArrowDown(items75, 120, 74)).toEqual({ nextIndex: 0, loadMore: false });
  });

  it('3. D-08e: keeps "Gunakan sebagai Motif Baru" available and hides wrong-color preview when colorVariant differs', () => {
    const seed = createInitialAloraState();
    const polka = seed.fabricMotifs.find((m) => m.motifName === 'Polkadot Klasik')!;

    const newColorHtml = renderToStaticMarkup(
      React.createElement(MotifCombobox, {
        fabricTypes: seed.fabricTypes, fabricMotifs: seed.fabricMotifs, fabricRolls: seed.fabricRolls,
        selectedFabricTypeId: polka.fabricTypeId, value: 'Polkadot Klasik', colorVariant: 'Dusty Rose Baru',
        defaultOpen: true, onChangeValue: () => undefined, onSelectExisting: () => undefined,
      }),
    );
    expect(newColorHtml).toContain('Gunakan sebagai Motif Baru');
    expect(newColorHtml).not.toMatch(/<img\b[^>]*width="24"/);

    const sameColorHtml = renderToStaticMarkup(
      React.createElement(MotifCombobox, {
        fabricTypes: seed.fabricTypes, fabricMotifs: seed.fabricMotifs, fabricRolls: seed.fabricRolls,
        selectedFabricTypeId: polka.fabricTypeId, value: 'Polkadot Klasik', colorVariant: polka.colorVariant,
        defaultOpen: true, onChangeValue: () => undefined, onSelectExisting: () => undefined,
      }),
    );
    expect(sameColorHtml).not.toContain('Gunakan sebagai Motif Baru');
    expect(sameColorHtml).toMatch(/<img\b[^>]*width="24"/);
  });

  it('4. D-03: resets visibleLimit to 25 on ALL -> X -> ALL round-trip, Payroll worker/paid date changes, and Cutting spkId switch', () => {
    let st = { key: 'false__ALL__', limit: 25 };
    st = reduceFilterScopedLimit(st, { type: 'load_more', key: 'false__ALL__', step: 25 });
    expect(resolveVisibleFilterLimit(st, 'false__ALL__', 25)).toBe(50);
    st = reduceFilterScopedLimit(st, { type: 'sync_key', key: 'false__in__', step: 25 });
    expect(resolveVisibleFilterLimit(st, 'false__in__', 25)).toBe(25);
    st = reduceFilterScopedLimit(st, { type: 'sync_key', key: 'false__ALL__', step: 25 });
    expect(resolveVisibleFilterLimit(st, 'false__ALL__', 25)).toBe(25);

    const pLoaded = reducePayrollListPageState({ query: 'Neneng', limit: 25 }, { type: 'load_more' });
    expect(pLoaded.limit).toBe(50);
    expect(reducePayrollListPageState(pLoaded, { type: 'reset_limit' })).toEqual({ query: 'Neneng', limit: 25 });

    const seed = createInitialAloraState();
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const desktopHtml = renderToStaticMarkup(
      React.createElement(PayrollWorkerDesktopTable, {
        rows: [seed.pieceRateLedger[0]], isButtonSection: false, draft: null,
        spkMap: new Map(seed.spks.map((s) => [s.id, s])),
        spkMotifMap: new Map(seed.spkMotifs.map((sm) => [sm.id, sm])),
        modelMap: new Map(seed.models.map((m) => [m.id, m])),
        motifMap: new Map(seed.fabricMotifs.map((fm) => [fm.id, fm])),
        currentUser: finance, onBeginEdit: () => undefined, onChangeDraft: () => undefined, onSaveEdit: () => undefined,
      }),
    );
    expect(desktopHtml).toContain('overflow-hidden');

    const kaya = createRichDemoAloraState();
    expect(
      resolvePayrollIncludePaidFromDate({
        currentFromDate: '2026-12-02', autoUnpaidFromDate: '2026-12-02',
        ledger: kaya.pieceRateLedger, fromDateManuallyEdited: false,
      }),
    ).toBe('2026-11-21');
    expect(
      resolvePayrollIncludePaidFromDate({
        currentFromDate: '2026-12-04', autoUnpaidFromDate: '2026-12-02',
        ledger: kaya.pieceRateLedger, fromDateManuallyEdited: true,
      }),
    ).toBe('2026-12-04');

    expect(shouldResetCuttingRollsOnSpkChange('spk-1', 'spk-1')).toBe(false);
    expect(shouldResetCuttingRollsOnSpkChange('spk-1', 'spk-2')).toBe(true);
  });

  it('5. D-08c & D-07b: preserves Aksesoris category-label search and renders search-aware EmptyState + ConfirmDialog QR list in FabricReturTab', () => {
    const kaya = createRichDemoAloraState();
    const inventoryUser = kaya.users.find((u) => u.role === 'admin_inventory')!;
    const aksesorisHtml = renderWithStoreUser(
      kaya,
      inventoryUser,
      React.createElement(AksesorisPage, { initialSearch: 'Kemasan' }),
    );
    expect(aksesorisHtml).toContain('KEM-HTG-ALR');
    expect(aksesorisHtml).toContain('KEM-KRG-80');

    const gudang = kaya.users.find((u) => u.role === 'admin_gudang')!;
    const returFilteredEmptyHtml = renderWithStoreUser(
      kaya,
      gudang,
      React.createElement(FabricReturTab, {
        canWrite: true, onNotify: () => undefined,
        initialKarantinaSearch: 'MotifTidakAda999', initialSjSearch: 'SjTidakAda999',
      }),
    );
    expect(returFilteredEmptyHtml).toContain('Tidak Ada Roll Karantina yang Cocok');
    expect(returFilteredEmptyHtml).toContain('Tidak Ada Surat Jalan yang Cocok');
    expect(returFilteredEmptyHtml).not.toContain('Tidak ada roll dalam Karantina Retur saat ini.');

    const returConfirmHiddenHtml = renderWithStoreUser(
      kaya,
      gudang,
      React.createElement(FabricReturTab, {
        canWrite: true, onNotify: () => undefined,
        initialKarantinaSearch: 'Abstrak', initialSelectedRollIds: ['r-k12'], initialConfirmCreateOpen: true,
      }),
    );
    expect(returConfirmHiddenHtml).toContain('ALR-R-001012');
    expect(returConfirmHiddenHtml).toContain('role="note"');
    expect(returConfirmHiddenHtml).toContain('tersembunyi');
  });

  it('6. D-08a & D-08b: caps FgOutboundFormCard polybag checkboxes at 60/+60 preserving selection and BestSellerRankingCard at 25/+25 with category search', () => {
    expect(FG_OUTBOUND_UNIT_PAGE_STEP).toBe(60);
    expect(toggleSelectedUnitQr(['ALR-POLY-001'], 'ALR-POLY-065')).toEqual(['ALR-POLY-001', 'ALR-POLY-065']);
    expect(toggleSelectedUnitQr(['ALR-POLY-001', 'ALR-POLY-065'], 'ALR-POLY-001')).toEqual(['ALR-POLY-065']);

    const seed = createInitialAloraState();
    const perPcsBatch = seed.fgBatches.find((b) => b.trackingMode === 'per_pcs') ?? {
      ...seed.fgBatches[0], trackingMode: 'per_pcs' as const, status: 'in_stock' as const, inStockPcs: 75,
    };
    const units75: FinishedGoodsUnit[] = Array.from({ length: 75 }, (_, idx) => ({
      id: `u-out-${idx + 1}`, batchId: perPcsBatch.id,
      unitQr: `ALR-POLY-${String(idx + 1).padStart(3, '0')}`,
      sizeLabel: idx % 2 === 0 ? 'L' : 'XL', status: 'in_stock',
    }));

    const outboundHtml = renderToStaticMarkup(
      React.createElement(FgOutboundFormCard, {
        readyBatches: [perPcsBatch], selectedBatchId: perPcsBatch.id, selectedBatch: perPcsBatch,
        selectedModel: seed.models[0], selectedMotif: seed.fabricMotifs[0],
        spkMap: new Map(seed.spks.map((s) => [s.id, s])),
        spkMotifMap: new Map(seed.spkMotifs.map((sm) => [sm.id, sm])),
        modelMap: new Map(seed.models.map((m) => [m.id, m])),
        motifMap: new Map(seed.fabricMotifs.map((fm) => [fm.id, fm])),
        channel: 'Shopee', channelNote: '', batchQty: 1, inStockUnitsForSelected: units75,
        onSelectBatch: () => undefined, onChangeChannel: () => undefined, onChangeChannelNote: () => undefined,
        onChangeBatchQty: () => undefined, onSubmitBatch: () => undefined,
        onOpenScanner: () => undefined, onFullRemainingClearance: () => undefined,
      }),
    );
    expect(outboundHtml).toContain('type="search"');
    expect(outboundHtml).toContain('max-h-56');
    expect(outboundHtml).toContain('type="checkbox"');
    expect(outboundHtml.match(/ALR-POLY-[0-9]{3}/g) ?? []).toHaveLength(60);
    expect(outboundHtml).toContain('Muat lebih banyak (+60)');

    const pickerFilteredWithHiddenSelectionHtml = renderToStaticMarkup(
      React.createElement(FgOutboundUnitPicker, {
        batchId: perPcsBatch.id,
        units: units75,
        selectedUnitQrs: ['ALR-POLY-001', 'ALR-POLY-002'],
        initialQuery: 'XL',
        onSubmitSelectedUnits: () => undefined,
      }),
    );
    expect(pickerFilteredWithHiddenSelectionHtml).toContain('Kirim Terpilih (2 Pcs)');
    expect(pickerFilteredWithHiddenSelectionHtml).not.toContain('ALR-POLY-001');
    expect(pickerFilteredWithHiddenSelectionHtml).toContain('ALR-POLY-002');

    const owner = seed.users.find((u) => u.role === 'owner')!;
    const ranking30: MotifRankingRow[] = Array.from({ length: 30 }, (_, idx) => ({
      key: `rk-${idx + 1}`, modelCode: `MDL-R${String(idx + 1).padStart(2, '0')}`,
      modelName: `Model Terlaris ${idx + 1}`,
      category: idx === 29 ? 'Gamis Busui Eksklusif' : 'Oneset Rayon',
      motifCode: `MTF-R${String(idx + 1).padStart(2, '0')}`, motifName: `Motif Laris ${idx + 1}`,
      shippedPcs: 100 - idx, estRevenueRp: (100 - idx) * 95_000, estCogsRp: (100 - idx) * 62_000,
    }));

    const rankHtml = renderToStaticMarkup(
      React.createElement(BestSellerRankingCard, { motifRanking: ranking30, currentUser: owner }),
    );
    expect(rankHtml.indexOf('type="search"')).toBeGreaterThan(-1);
    expect(rankHtml.indexOf('type="search"')).toBeLessThan(rankHtml.indexOf('max-h-[65vh]'));
    expect(rankHtml).toContain('sticky top-0 z-10 bg-alora-navy');
    expect(rankHtml).toContain('Menampilkan 25 dari 30 peringkat');
    expect(rankHtml).toContain('Muat lebih banyak (+25)');

    const rankCatFilteredHtml = renderToStaticMarkup(
      React.createElement(BestSellerRankingCard, {
        motifRanking: ranking30, currentUser: owner, initialSearch: 'Gamis Busui Eksklusif',
      }),
    );
    expect(rankCatFilteredHtml).toContain('MDL-R30');
    expect(rankCatFilteredHtml).toContain('#30');
    expect(rankCatFilteredHtml).not.toContain('MDL-R01');
  });
});
