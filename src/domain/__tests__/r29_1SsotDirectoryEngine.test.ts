import { describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { computeWarehouseDirectoryCounts } from '../../features/dashboard/warehouseDirectoryCounts';
import {
  DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID,
  type FabricMotif, type FabricRoll, type FinishedGoodsBatch, type InventoryItem,
  type InventoryTransaction, type MasterModel, type NavIntent, type ProductionSpk, type SpkMotifItem,
} from '../../types';
import {
  buildWarehouseDirectoryItems,
  collectDirectoryFilterOptions,
  countActiveDirectoryFilters,
  createDefaultDirectoryFilterState,
  DEFAULT_SUPPLIER_PLACEHOLDER,
  filterWarehouseDirectoryItems,
  type DirectoryCategory,
  type DirectorySortBy,
} from '../warehouseDirectoryEngine';

const NOW = '2026-12-18T10:00:00+07:00';

function makeRoll(overrides: Partial<FabricRoll> & Pick<FabricRoll, 'id' | 'qrCode' | 'motifId' | 'rollNumber' | 'status'>): FabricRoll {
  return {
    supplierName: 'PT Tekstil Bandung Jaya',
    rackLocation: 'BP-A1',
    yardInitial: 100,
    yardUsedInSpk: 0,
    yardReturned: 0,
    pricePerYardRp: 25_000,
    priceStatus: 'confirmed',
    receivedAt: '2026-12-10T08:00:00+07:00',
    warehouseId: DEFAULT_WAREHOUSE_ID,
    ...overrides,
  };
}

function makeBatch(overrides: Partial<FinishedGoodsBatch> & Pick<FinishedGoodsBatch, 'id' | 'batchQr' | 'spkId' | 'spkMotifId' | 'status'>): FinishedGoodsBatch {
  return {
    grade: 'A',
    trackingMode: 'batch',
    sizeLabel: 'ALL',
    rackLocation: 'BP-FG-A1',
    initialPcs: 20,
    inStockPcs: 20,
    shippedPcs: 0,
    createdAt: '2026-12-01T09:00:00+07:00',
    scannedInAt: '2026-12-02T09:00:00+07:00',
    warehouseId: DEFAULT_WAREHOUSE_ID,
    ...overrides,
  };
}

function collectVisibleStrings(item: ReturnType<typeof buildWarehouseDirectoryItems>[number]): string {
  return [
    item.categoryLabel, item.code, item.name, item.subtitle,
    item.qtyLabel, item.readyQtyLabel, ...item.offRackQtyParts,
    item.minLabel, item.rackSummary, ...item.rackLocations, ...item.activeLocations,
    item.locationHistoryLabel ?? '', item.warehouseSummary ?? '',
    item.statusLabel, item.supplierSummary, item.agingLabel ?? '',
    item.agingRangeLabel ?? '', item.actionLabel,
    ...item.previewFacts.flatMap((f) => [f.label, f.value]),
  ].join(' | ');
}

describe('R29.1 Part A — SSOT Warehouse Directory Engine, Filter/Sort & Counts', () => {
  it('1. enforces 0% Rp leakage when includeFinancials is false/omitted and exposes prices only when true', () => {
    const kaya = createRichDemoAloraState();
    const annotatedRolls = kaya.fabricRolls.map((r, idx) =>
      idx === 0
        ? {
            ...r,
            priceCorrectionNote: 'Revisi Rp 99.999 per yard',
            rollHistory: [{ at: '2026-12-01T08:00:00+07:00', actorName: 'Finance', action: 'grn' as const, removedValueRp: 123_456 }],
          }
        : idx === 1
          ? { ...r, priceStatus: 'pending_finance' as const, pricePerYardRp: 0 }
          : r,
    );
    const hidden = buildWarehouseDirectoryItems({
      fabricTypes: kaya.fabricTypes, fabricMotifs: kaya.fabricMotifs, fabricRolls: annotatedRolls,
      remnantPermakStocks: kaya.remnantPermakStocks, fgBatches: kaya.fgBatches, fgUnits: kaya.fgUnits,
      inventoryItems: kaya.inventoryItems, inventoryTransactions: kaya.inventoryTransactions,
      models: kaya.models, spks: kaya.spks, spkMotifs: kaya.spkMotifs, warehouses: kaya.warehouses, now: NOW,
    });
    for (const item of hidden) {
      expect('pricePerYardRp' in item).toBe(false);
      expect('unitPriceRp' in item).toBe(false);
      expect('priceLabel' in item).toBe(false);
      expect('removedValueRp' in item).toBe(false);
      const serialized = JSON.stringify(item);
      expect(serialized).not.toMatch(/Rp\b|Rp[\s\u00a0.]?\d/);
      expect(serialized).not.toContain('99.999');
      expect(serialized).not.toContain('123456');
    }

    const revealed = buildWarehouseDirectoryItems({
      fabricTypes: kaya.fabricTypes, fabricMotifs: kaya.fabricMotifs, fabricRolls: annotatedRolls,
      remnantPermakStocks: kaya.remnantPermakStocks, fgBatches: kaya.fgBatches, fgUnits: kaya.fgUnits,
      inventoryItems: kaya.inventoryItems, models: kaya.models, spks: kaya.spks, spkMotifs: kaya.spkMotifs,
      includeFinancials: true, now: NOW,
    });
    const confirmedRoll = revealed.find((i) => i.id === `dir-roll-${annotatedRolls[0].id}`)!;
    const pendingRoll = revealed.find((i) => i.id === `dir-roll-${annotatedRolls[1].id}`)!;
    const accItem = revealed.find((i) => i.category === 'aksesoris')!;
    const kainItem = revealed.find((i) => i.category === 'kain' && i.priceLabel)!;
    expect(confirmedRoll.pricePerYardRp).toBe(annotatedRolls[0].pricePerYardRp);
    expect(confirmedRoll.priceLabel).toMatch(/Rp/);
    expect(pendingRoll.pricePerYardRp).toBeUndefined();
    expect(pendingRoll.priceLabel).toBe('Menunggu Harga Finance');
    expect(accItem.unitPriceRp).toBeTypeOf('number');
    expect(accItem.priceLabel).toMatch(/Rp/);
    expect(kainItem.priceLabel).toMatch(/Rp|Menunggu Harga Finance/);
  });

  it('2. uses unified Indonesian terminology (zero Karantina / zero Stok Minimum) and formats ALL/MIX sizes cleanly', () => {
    for (const state of [createInitialAloraState(), createRichDemoAloraState()]) {
      const items = buildWarehouseDirectoryItems({
        fabricTypes: state.fabricTypes, fabricMotifs: state.fabricMotifs, fabricRolls: state.fabricRolls,
        remnantPermakStocks: state.remnantPermakStocks, fgBatches: state.fgBatches, fgUnits: state.fgUnits,
        inventoryItems: state.inventoryItems, models: state.models, spks: state.spks, spkMotifs: state.spkMotifs,
        now: NOW,
      });
      for (const item of items) {
        const text = collectVisibleStrings(item);
        expect(text).not.toMatch(/karantina/i);
        expect(text).not.toMatch(/stok minimum/i);
      }
      const counts = computeWarehouseDirectoryCounts(items, { multiWh: false, warehouseId: 'all', category: 'all' });
      expect(counts.statusTabs.map((s) => s.label)).toEqual([
        'Semua status', 'Persediaan aman', 'Stok Menipis', 'Habis',
      ]);
      expect(counts.categoryTabs.map((c) => c.id)).toEqual([
        'all', 'kain', 'roll_kain', 'barang_jadi', 'aksesoris', 'model',
      ]);
    }

    const base = createInitialAloraState();
    const sm = base.spkMotifs[0];
    const batches: FinishedGoodsBatch[] = [
      makeBatch({ id: 'b-all', batchQr: 'ALR-B-ALL', spkId: sm.spkId, spkMotifId: sm.id, status: 'in_stock', sizeLabel: 'ALL' }),
      makeBatch({ id: 'b-mix', batchQr: 'ALR-B-MIX', spkId: sm.spkId, spkMotifId: sm.id, status: 'in_stock', sizeLabel: 'MIX' }),
      makeBatch({ id: 'b-m', batchQr: 'ALR-B-M', spkId: sm.spkId, spkMotifId: sm.id, status: 'in_stock', sizeLabel: 'M' }),
    ];
    const items = buildWarehouseDirectoryItems({
      fabricTypes: base.fabricTypes, fabricMotifs: base.fabricMotifs, fabricRolls: [],
      remnantPermakStocks: [], fgBatches: batches, inventoryItems: [], models: base.models,
      spks: base.spks, spkMotifs: base.spkMotifs, now: NOW,
    });
    const bAll = items.find((i) => i.entityId === 'b-all')!;
    const bMix = items.find((i) => i.entityId === 'b-mix')!;
    const bM = items.find((i) => i.entityId === 'b-m')!;
    expect(bAll.fgSizeLabel).toBe('All Size');
    expect(bAll.subtitle).toContain('All Size');
    expect(bAll.subtitle).not.toContain('Size ALL');
    expect(bAll.subtitle).not.toContain('Size All Size');
    expect(bMix.fgSizeLabel).toBe('MIX (Campur)');
    expect(bMix.subtitle).toContain('MIX (Campur)');
    expect(bMix.subtitle).not.toContain('Size MIX');
    expect(bM.fgSizeLabel).toBe('M');
    expect(bM.subtitle).toContain('Size M');
  });

  it('3. builds Daun Kelor SSOT activeLocations, separates readyQtyLabel vs offRackQtyParts, and falls back only when zero active', () => {
    const motif: FabricMotif = {
      id: 'm-dk', fabricTypeId: 'ft-1', motifCode: 'MTF-DK-001', motifName: 'Daun Kelor',
      colorVariant: 'Emerald', photoUrl: '', minStockYards: 400, isActive: true, createdAt: '2026-10-01T08:00:00+07:00',
    };
    const emptyMotif: FabricMotif = {
      ...motif, id: 'm-done', motifCode: 'MTF-DN-002', motifName: 'Polos Habis', minStockYards: 100,
    };
    const rolls: FabricRoll[] = [
      makeRoll({ id: 'r1', qrCode: 'ALR-R-01', motifId: 'm-dk', rollNumber: 1, status: 'in_stock', rackLocation: 'BP-A1', receivedAt: '2026-12-08T08:00:00+07:00' }),
      makeRoll({ id: 'r2', qrCode: 'ALR-R-02', motifId: 'm-dk', rollNumber: 2, status: 'pending_scan_in', rackLocation: 'AREA-TERIMA', receivedAt: '2026-10-14T08:00:00+07:00', pricePerYardRp: 28_000 }),
      makeRoll({ id: 'r3', qrCode: 'ALR-R-03', motifId: 'm-dk', rollNumber: 3, status: 'in_transit_warehouse', rackLocation: 'BP-A1', transitTargetWarehouseId: SECONDARY_WAREHOUSE_ID }),
      makeRoll({ id: 'r4', qrCode: 'ALR-R-04', motifId: 'm-dk', rollNumber: 4, status: 'issued_to_cutting', rackLocation: 'BP-OLD-9' }),
      makeRoll({ id: 'r5', qrCode: 'ALR-R-05', motifId: 'm-dk', rollNumber: 5, status: 'ditahan_meja_gelar', rackLocation: 'BP-A2' }),
      makeRoll({ id: 'r6', qrCode: 'ALR-R-06', motifId: 'm-dk', rollNumber: 6, status: 'menunggu_terima_retur', rackLocation: 'BP-A2', yardReturned: 80 }),
      makeRoll({ id: 'r7', qrCode: 'ALR-R-07', motifId: 'm-dk', rollNumber: 7, status: 'karantina_retur', rackLocation: 'BP-RETUR-01', yardReturned: 60, yardUsedInSpk: 40 }),
      makeRoll({ id: 'r8', qrCode: 'ALR-R-08', motifId: 'm-dk', rollNumber: 8, status: 'dikirim_ke_supplier', rackLocation: 'BP-RETUR-01', yardReturned: 50 }),
      makeRoll({ id: 'r9', qrCode: 'ALR-R-09', motifId: 'm-dk', rollNumber: 9, status: 'consumed_in_spk', rackLocation: 'BP-A1', yardUsedInSpk: 100 }),
      makeRoll({ id: 'r10', qrCode: 'ALR-R-10', motifId: 'm-dk', rollNumber: 10, status: 'selesai_retur', rackLocation: 'BP-RETUR-01', yardReturned: 100 }),
      makeRoll({ id: 'r11', qrCode: 'ALR-R-11', motifId: 'm-done', rollNumber: 1, status: 'consumed_in_spk', rackLocation: 'BP-Z1', yardUsedInSpk: 100 }),
      makeRoll({ id: 'r12', qrCode: 'ALR-R-12', motifId: 'm-done', rollNumber: 2, status: 'selesai_retur', rackLocation: 'BP-RETUR-02', yardReturned: 100 }),
    ];
    const items = buildWarehouseDirectoryItems({
      fabricTypes: [{ id: 'ft-1', code: 'RYN', name: 'Rayon', createdAt: '2026-01-01T00:00:00+07:00' }],
      fabricMotifs: [motif, emptyMotif],
      fabricRolls: rolls,
      remnantPermakStocks: [{ motifId: 'm-dk', balanceMeters: 1.8, updatedAt: '2026-12-17T08:00:00+07:00' }],
      fgBatches: [], inventoryItems: [], models: [], spks: [], spkMotifs: [], now: NOW,
    });

    const dk = items.find((i) => i.entityId === 'm-dk')!;
    expect(dk.entityKind).toBe('motif');
    expect(dk.readyQtyLabel).toBe('1 Roll • 100 Yd');
    expect(dk.offRackQtyParts).toEqual([
      'Area Terima 1 Roll (100 Yd)',
      'Transit 1 Roll (100 Yd)',
      'Cutting 1 Roll',
      'Produksi 1 Roll',
      'Tunggu Jemput Retur 1 Roll',
      'Rak Retur 1 Roll',
      'Retur Supplier 1 Roll',
      'Permak 1,8 m',
    ]);
    expect(dk.activeLocations).toEqual(expect.arrayContaining([
      'BP-A1', 'AREA-TERIMA', 'Transit Antar Gudang', 'Di Meja Cutting',
      'Ruang Produksi (Meja Gelar)', 'Ruang Produksi (Menunggu Dijemput)',
      'Rak Retur (BP-RETUR-01)', 'Dikirim ke Supplier', 'Ruang Produksi',
    ]));
    expect(dk.activeLocations).not.toContain('Terpakai SPK');
    expect(dk.activeLocations).not.toContain('Selesai Retur');
    expect(dk.rackCodes.sort()).toEqual(['BP-A1', 'BP-RETUR-01']);
    expect(dk.rackCodes).not.toContain('BP-OLD-9');
    expect(dk.statusLabel).toBe('Stok Menipis');
    expect(dk.stockStatus).toBe('minimum');
    expect(dk.agingDays).toBe(65);
    expect(dk.agingTier).toBe('stale');
    expect(dk.agingHighlighted).toBe(true);
    expect(dk.agingRangeLabel).toBe('8–65 hari');

    const done = items.find((i) => i.entityId === 'm-done')!;
    expect(done.isArchivedDepleted).toBe(false);
    expect(done.isLowStock).toBe(true);
    expect(done.stockStatus).toBe('habis');
    expect(done.statusLabel).toBe('Habis');
    expect(done.activeLocations).toEqual(['Terpakai SPK', 'Selesai Retur']);
    expect(done.agingDays).toBeNull();

    const rollConsumed = items.find((i) => i.id === 'dir-roll-r9')!;
    const rollSettled = items.find((i) => i.id === 'dir-roll-r10')!;
    const rollRetur = items.find((i) => i.id === 'dir-roll-r7')!;
    expect(rollConsumed).toMatchObject({ isPrimaryEntity: false, isArchivedDepleted: true, stockStatus: 'habis', isLowStock: false, statusLabel: 'Terpakai SPK', canPrintQr: false });
    expect(rollSettled).toMatchObject({ isPrimaryEntity: false, isArchivedDepleted: true, stockStatus: 'habis', isLowStock: false, statusLabel: 'Selesai Retur' });
    expect(rollRetur.qtyLabel).toBe('60 Yd');
    expect(rollRetur.isArchivedDepleted).toBe(false);
  });

  it('4. derives FG/Model suppliers, accessory latest-in aging, model non-highlighted aging, and Q1/Q2 filtering + counts parity', () => {
    const motifA: FabricMotif = { id: 'mA', fabricTypeId: 'ft1', motifCode: 'MA', motifName: 'Alfa', colorVariant: 'Biru', photoUrl: '', minStockYards: 50, isActive: true, createdAt: '2026-11-01T08:00:00+07:00' };
    const motifB: FabricMotif = { id: 'mB', fabricTypeId: 'ft1', motifCode: 'MB', motifName: 'Beta', colorVariant: 'Merah', photoUrl: '', minStockYards: 50, isActive: true, createdAt: '2026-11-01T08:00:00+07:00' };
    const model: MasterModel = {
      id: 'mdl-1', modelCode: 'MDL-1', modelName: 'Gamis Zeta', category: 'Gamis', samplePhotoUrl: '',
      closureType: 'none', titikKancing: 0, sewingRateRp: 10_000, cmtRateRp: 12_000, lubangRatePerTitikRp: 0,
      pasangRatePerTitikRp: 0, sellingPriceEstimateRp: 100_000, isActive: true,
      createdAt: '2026-06-01T08:00:00+07:00', updatedAt: '2026-12-10T08:00:00+07:00',
    };
    const spks: ProductionSpk[] = [
      { id: 'spk-1', spkCode: 'SPK-1', modelId: 'mdl-1', titikKancing: 0, status: 'in_progress', createdBy: 'u1', createdAt: '2026-11-01T08:00:00+07:00', updatedAt: '2026-12-12T08:00:00+07:00' },
      { id: 'spk-c', spkCode: 'SPK-C', modelId: 'mdl-1', titikKancing: 0, status: 'cancelled', createdBy: 'u1', createdAt: '2026-11-01T08:00:00+07:00', updatedAt: '2026-12-12T08:00:00+07:00' },
    ];
    const spkMotifs: SpkMotifItem[] = [
      { id: 'smA', spkId: 'spk-1', motifId: 'mA', targetRolls: 1, sizeCutBreakdown: { ALL: 20, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 20 },
      { id: 'smB', spkId: 'spk-1', motifId: 'mB', targetRolls: 1, sizeCutBreakdown: { ALL: 20, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 20 },
    ];
    const rolls: FabricRoll[] = [
      makeRoll({ id: 'rA', qrCode: 'ALR-RA', motifId: 'mA', rollNumber: 1, status: 'consumed_in_spk', spkId: 'spk-1', supplierName: 'CV Sumber Kain A' }),
      makeRoll({ id: 'rC', qrCode: 'ALR-RC', motifId: 'mB', rollNumber: 1, status: 'in_stock', spkId: 'spk-c', supplierName: 'PT Cancelled Supplier' }),
    ];
    const batches: FinishedGoodsBatch[] = [
      makeBatch({ id: 'fg-1', batchQr: 'ALR-FG-1', spkId: 'spk-1', spkMotifId: 'smA', status: 'in_stock', scannedInAt: '2026-11-10T08:00:00+07:00' }),
      makeBatch({ id: 'fg-2', batchQr: 'ALR-FG-2', spkId: 'spk-1', spkMotifId: 'smB', status: 'depleted', inStockPcs: 0, shippedPcs: 20 }),
      makeBatch({ id: 'fg-3', batchQr: 'ALR-FG-3', spkId: 'spk-1', spkMotifId: 'smA', status: 'depleted', inStockPcs: 0, shippedPcs: 15 }),
    ];
    const accs: InventoryItem[] = [
      { id: 'a1', skuCode: 'ACC-1', name: 'Kancing Mutiara', category: 'aksesoris', unit: 'pcs', currentStock: 50, minStock: 10, unitPriceRp: 500, updatedAt: '2026-12-18T08:00:00+07:00' },
      { id: 'a0', skuCode: 'ACC-0', name: 'Benang Habis', category: 'aksesoris', unit: 'cone', currentStock: 0, minStock: 0, unitPriceRp: 2_000, updatedAt: '2026-12-18T08:00:00+07:00' },
    ];
    const txs: InventoryTransaction[] = [
      { id: 'tx1', itemId: 'a1', txType: 'in', allocationTarget: 'umum', qty: 100, unitPriceRp: 500, createdAt: '2026-11-08T08:00:00+07:00' },
      { id: 'tx2', itemId: 'a1', txType: 'out', allocationTarget: 'spk', qty: 50, unitPriceRp: 500, createdAt: '2026-12-18T08:00:00+07:00' },
    ];
    const items = buildWarehouseDirectoryItems({
      fabricTypes: [{ id: 'ft1', code: 'CTN', name: 'Katun', createdAt: '2026-01-01T00:00:00+07:00' }],
      fabricMotifs: [motifA, motifB], fabricRolls: rolls, remnantPermakStocks: [],
      fgBatches: batches,
      fgUnits: [{ id: 'u1', unitQr: 'ALR-U-1', batchId: 'fg-3', sizeLabel: 'ALL', status: 'pending_scan_in' }],
      inventoryItems: accs, inventoryTransactions: txs, models: [model], spks, spkMotifs, now: NOW,
    });

    const fg1 = items.find((i) => i.entityId === 'fg-1')!;
    const fg2 = items.find((i) => i.entityId === 'fg-2')!;
    const fg3 = items.find((i) => i.entityId === 'fg-3')!;
    const mdlItem = items.find((i) => i.entityId === 'mdl-1')!;
    const acc1 = items.find((i) => i.entityId === 'a1')!;
    const acc0 = items.find((i) => i.entityId === 'a0')!;

    expect(fg1).toMatchObject({ suppliers: ['CV Sumber Kain A'], agingDays: 38, agingTier: 'warning', agingHighlighted: true, canPrintQr: true });
    expect(fg2).toMatchObject({ isArchivedDepleted: true, stockStatus: 'habis', statusLabel: 'Terkirim', suppliers: ['CV Sumber Kain A'], agingDays: null });
    expect(fg3).toMatchObject({ isArchivedDepleted: false, statusLabel: 'Antre Scan Masuk', readyQtyLabel: '1 Pcs' });
    expect(mdlItem.suppliers).toEqual(['CV Sumber Kain A']);
    expect(mdlItem.suppliers).not.toContain('PT Cancelled Supplier');
    expect(mdlItem.agingTier).toBe('normal');
    expect(mdlItem.agingHighlighted).toBe(false);
    expect(mdlItem.agingDays).toBeGreaterThan(150);
    expect(acc1).toMatchObject({ suppliers: [], supplierSummary: DEFAULT_SUPPLIER_PLACEHOLDER, agingDays: 40, agingTier: 'warning' });
    expect(acc0).toMatchObject({ isArchivedDepleted: false, isLowStock: true, stockStatus: 'habis', statusLabel: 'Habis', agingDays: null });

    // Q1 & Q2 filtering
    const defaultAll = filterWarehouseDirectoryItems(items, { category: 'all', stockStatus: 'all', query: '' });
    expect(defaultAll.some((i) => i.category === 'roll_kain')).toBe(false);
    expect(defaultAll.some((i) => i.entityId === 'fg-2')).toBe(false);
    expect(defaultAll.some((i) => i.entityId === 'a0')).toBe(true);
    expect(defaultAll.some((i) => i.entityId === 'mA')).toBe(true);

    // 0-stock accessory appears in BOTH minimum and habis
    expect(filterWarehouseDirectoryItems(items, { category: 'aksesoris', stockStatus: 'minimum', query: '' }).map((i) => i.entityId)).toContain('a0');
    expect(filterWarehouseDirectoryItems(items, { category: 'aksesoris', stockStatus: 'habis', query: '' }).map((i) => i.entityId)).toContain('a0');

    // Search reveals secondary rolls & archived depleted batches; multi-token AND
    expect(filterWarehouseDirectoryItems(items, { category: 'all', stockStatus: 'all', query: 'ALR-RA' }).map((i) => i.category).sort()).toEqual(['kain', 'roll_kain']);
    expect(filterWarehouseDirectoryItems(items, { category: 'all', stockStatus: 'all', query: 'ALR-FG-2 terkirim' }).map((i) => i.entityId)).toEqual(['fg-2']);
    expect(filterWarehouseDirectoryItems(items, { category: 'all', stockStatus: 'all', query: 'ALR-FG-2 nonexistent' })).toEqual([]);

    // Status tab counts match filter lengths 1-to-1 across all 6 categories
    const cats: DirectoryCategory[] = ['all', 'kain', 'roll_kain', 'barang_jadi', 'aksesoris', 'model'];
    for (const category of cats) {
      const counts = computeWarehouseDirectoryCounts(items, { multiWh: false, warehouseId: 'all', category });
      for (const st of counts.statusTabs) {
        const filtered = filterWarehouseDirectoryItems(items, { category, stockStatus: st.id, query: '' });
        expect(st.count, `${category}/${st.id}`).toBe(filtered.length);
      }
      const allCnt = counts.statusTabs.find((s) => s.id === 'all')!.count;
      const safeCnt = counts.statusTabs.find((s) => s.id === 'aman')!.count;
      const lowCnt = counts.statusTabs.find((s) => s.id === 'minimum')!.count;
      expect(safeCnt + lowCnt).toBe(allCnt);
    }
  });

  it('5. supports all 9 sort orders, dynamic filter options, and countActiveDirectoryFilters', () => {
    const kaya = createRichDemoAloraState();
    const items = buildWarehouseDirectoryItems({
      fabricTypes: kaya.fabricTypes, fabricMotifs: kaya.fabricMotifs, fabricRolls: kaya.fabricRolls,
      remnantPermakStocks: kaya.remnantPermakStocks, fgBatches: kaya.fgBatches, fgUnits: kaya.fgUnits,
      inventoryItems: kaya.inventoryItems, inventoryTransactions: kaya.inventoryTransactions,
      models: kaya.models, spks: kaya.spks, spkMotifs: kaya.spkMotifs, warehouses: kaya.warehouses, now: NOW,
    });
    const sorts: DirectorySortBy[] = [
      'newest', 'oldest_aging', 'location_asc', 'supplier_asc',
      'low_stock_first', 'qty_asc', 'qty_desc', 'name_asc', 'category',
    ];
    for (const sortBy of sorts) {
      const res = filterWarehouseDirectoryItems(items, { category: 'all', stockStatus: 'all', query: '', sortBy });
      expect(res.length).toBeGreaterThan(0);
    }

    const byAging = filterWarehouseDirectoryItems(items, { category: 'all', stockStatus: 'all', query: '', sortBy: 'oldest_aging' });
    const firstNullIdx = byAging.findIndex((i) => i.agingDays === null);
    if (firstNullIdx !== -1) {
      expect(byAging.slice(firstNullIdx).every((i) => i.agingDays === null)).toBe(true);
    }
    const nonNullAges = byAging.map((i) => i.agingDays).filter((d): d is number => d !== null);
    expect(nonNullAges).toEqual([...nonNullAges].sort((a, b) => b - a));

    const bySupplier = filterWarehouseDirectoryItems(items, { category: 'all', stockStatus: 'all', query: '', sortBy: 'supplier_asc' });
    const firstMissingSup = bySupplier.findIndex((i) => i.supplierSummary === DEFAULT_SUPPLIER_PLACEHOLDER);
    expect(firstMissingSup).toBeGreaterThan(0);
    expect(bySupplier.slice(firstMissingSup).every((i) => i.supplierSummary === DEFAULT_SUPPLIER_PLACEHOLDER)).toBe(true);

    const byQtyAsc = filterWarehouseDirectoryItems(items, { category: 'all', stockStatus: 'all', query: '', sortBy: 'qty_asc' });
    expect(byQtyAsc.map((i) => i.sortQty)).toEqual([...byQtyAsc.map((i) => i.sortQty)].sort((a, b) => a - b));

    const byQtyDesc = filterWarehouseDirectoryItems(items, { category: 'all', stockStatus: 'all', query: '', sortBy: 'qty_desc' });
    expect(byQtyDesc.map((i) => i.sortQty)).toEqual([...byQtyDesc.map((i) => i.sortQty)].sort((a, b) => b - a));

    const byLow = filterWarehouseDirectoryItems(items, { category: 'all', stockStatus: 'all', query: '', includeArchived: true, sortBy: 'low_stock_first' });
    const rank = (i: typeof byLow[number]) => (i.isArchivedDepleted ? 3 : i.stockStatus === 'habis' ? 0 : i.isLowStock ? 1 : 2);
    expect(byLow.map(rank)).toEqual([...byLow.map(rank)].sort((a, b) => a - b));

    const opts = collectDirectoryFilterOptions(items, { multiWh: true, warehouseId: 'all', category: 'all' });
    expect(opts.positions.slice(0, 7).map((p) => p.value)).toEqual([
      'area_terima', 'di_rak', 'di_meja_cutting', 'ruang_produksi', 'rak_retur', 'siap_jual', 'terkirim',
    ]);
    expect(opts.racks.length).toBeGreaterThan(0);
    expect(opts.fabricTypes.length).toBeGreaterThan(0);
    expect(opts.suppliers.at(-1)?.value).toBe(DEFAULT_SUPPLIER_PLACEHOLDER);

    const def = createDefaultDirectoryFilterState();
    const withExcluded = { ...def, category: 'kain' as const, query: 'abc', warehouseId: DEFAULT_WAREHOUSE_ID };
    expect(countActiveDirectoryFilters(def)).toBe(0);
    expect(countActiveDirectoryFilters(withExcluded)).toBe(0);
    expect(countActiveDirectoryFilters({
      ...def, stockStatus: 'minimum', positionZone: 'di_rak', rackCode: 'BP-A1',
      supplier: 'PT X', agingTier: 'stale', fabricTypeId: 'ft-1',
      accessoryCategory: 'aksesoris', sortBy: 'name_asc',
    })).toBe(8);
    expect(filterWarehouseDirectoryItems(items, { category: 'roll_kain', stockStatus: 'all', query: '' }).every((i) => !i.isArchivedDepleted)).toBe(true);
    expect(filterWarehouseDirectoryItems(items, { category: 'roll_kain', stockStatus: 'all', query: '', positionZone: 'terpakai_spk' }).every((i) => i.statusLabel === 'Terpakai SPK')).toBe(true);
    expect(filterWarehouseDirectoryItems(items, { category: 'aksesoris', stockStatus: 'all', query: '', accessoryCategory: 'sparepart' }).every((i) => i.accessoryCategory === 'sparepart')).toBe(true);
    expect(filterWarehouseDirectoryItems(items, { category: 'kain', stockStatus: 'all', query: '', fabricTypeId: kaya.fabricTypes[0].id }).every((i) => i.fabricTypeId === kaya.fabricTypes[0].id)).toBe(true);
    const intent: NavIntent = { focusSection: 'inventory_directory', directoryCategory: 'kain', directoryStockStatus: 'minimum', subTab: 'stok_masuk', statusFilter: 'all' };
    expect(intent.focusSection).toBe('inventory_directory');
  });
});
