import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../components/shared/AtelierMicroLottie', () => ({
  AtelierMicroLottie: () => null,
}));

import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { computeWarehouseDirectoryCounts } from '../../features/dashboard/warehouseDirectoryCounts';
import { GudangKainPage } from '../../features/gudang-kain/GudangKainPage';
import { PRESET_STORAGE_KEY, SESSION_USER_KEY, STORAGE_KEY } from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider, useAloraStore } from '../../store/useAloraStore';
import {
  DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID,
  type ActiveNavIntent, type FabricMotif, type FabricRoll,
  type FinishedGoodsBatch, type InventoryItem, type UserRole,
} from '../../types';
import {
  buildWarehouseDirectoryItems,
  filterWarehouseDirectoryItems,
} from '../warehouseDirectoryEngine';
import { sanitizeTraceText } from '../warehouseTraceLinks';
import { resolveWarehouseTraceDetail } from '../warehouseTraceResolver';
import { findNodes, fireClick, mountReactTree, type RenderedChild } from './reactTestHost';

const NOW = '2026-12-18T10:00:00+07:00';
const origWindow = (globalThis as { window?: unknown }).window;

function installMockWindow(dataset: AloraDataset, role: UserRole): void {
  const user = dataset.users.find((u) => u.role === role)!;
  const mem = new Map<string, string>([
    [STORAGE_KEY, JSON.stringify(dataset)],
    [SESSION_USER_KEY, user.id],
    [PRESET_STORAGE_KEY, 'ringkas'],
  ]);
  const storage = {
    get length() { return mem.size; },
    key: (i: number) => [...mem.keys()][i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => mem.set(k, v),
    removeItem: (k: string) => mem.delete(k),
    clear: () => mem.clear(),
  };
  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: storage, sessionStorage: storage,
      matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
      scrollTo: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined,
      dispatchEvent: () => true,
    },
    configurable: true, writable: true,
  });
}

function collectText(child: RenderedChild): string {
  if (child === null || typeof child === 'undefined') return '';
  if (typeof child === 'string' || typeof child === 'number') return String(child);
  return child.children.map(collectText).join(' ');
}

afterEach(() => {
  Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true });
});

describe('R29 QA Review Fixes (Part A — #579 / #581)', () => {
  it('Medium #1: scopes buildWarehouseDirectoryItems roll counts, yards, searchText & accessory stock strictly to allowedWarehouseIds', () => {
    const seed = createInitialAloraState();
    const motif: FabricMotif = { ...seed.fabricMotifs[0], id: 'm-split', minStockYards: 400 };
    const baseRoll = seed.fabricRolls[0];
    const rolls: FabricRoll[] = [
      { ...baseRoll, id: 'ra1', qrCode: 'ALR-R-WHA01', motifId: 'm-split', status: 'in_stock', yardInitial: 100, rackLocation: 'BP-A1', warehouseId: DEFAULT_WAREHOUSE_ID },
      { ...baseRoll, id: 'ra2', qrCode: 'ALR-R-WHA02', motifId: 'm-split', status: 'in_stock', yardInitial: 100, rackLocation: 'BP-A1', warehouseId: DEFAULT_WAREHOUSE_ID },
      { ...baseRoll, id: 'ra3', qrCode: 'ALR-R-WHA03', motifId: 'm-split', status: 'in_stock', yardInitial: 100, rackLocation: 'BP-A1', warehouseId: DEFAULT_WAREHOUSE_ID },
      { ...baseRoll, id: 'rb1', qrCode: 'ALR-R-WHB01', motifId: 'm-split', status: 'in_stock', yardInitial: 100, rackLocation: 'SMB-A1', warehouseId: SECONDARY_WAREHOUSE_ID },
      { ...baseRoll, id: 'rb2', qrCode: 'ALR-R-WHB02', motifId: 'm-split', status: 'in_stock', yardInitial: 100, rackLocation: 'SMB-A1', warehouseId: SECONDARY_WAREHOUSE_ID },
    ];
    const splitAcc: InventoryItem = {
      ...seed.inventoryItems[0], id: 'acc-split', skuCode: 'ACC-SPLIT',
      currentStock: 50, minStock: 40,
      stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 20, [SECONDARY_WAREHOUSE_ID]: 30 },
    };
    const itemsA = buildWarehouseDirectoryItems({
      fabricTypes: seed.fabricTypes, fabricMotifs: [motif], fabricRolls: rolls,
      remnantPermakStocks: [], fgBatches: [], inventoryItems: [splitAcc],
      models: [], spks: [], spkMotifs: [],
      warehouses: seed.warehouses, includeWarehouseMeta: true,
      allowedWarehouseIds: [DEFAULT_WAREHOUSE_ID], now: NOW,
    });
    const mA = itemsA.find((i) => i.entityKind === 'motif')!;
    expect(mA.readyQtyLabel).toBe('3 Roll • 300 Yd');
    expect(mA.isLowStock).toBe(true);
    expect(mA.warehouseIds).toEqual([DEFAULT_WAREHOUSE_ID]);
    expect(mA.warehouseSummary).not.toContain('Sambong');
    expect(mA.searchText).not.toContain('alr-r-whb01');
    expect(mA.searchText).not.toContain('alr-r-whb02');
    expect(itemsA.filter((i) => i.category === 'roll_kain').map((i) => i.code)).toEqual([
      'ALR-R-WHA01', 'ALR-R-WHA02', 'ALR-R-WHA03',
    ]);
    const aA = itemsA.find((i) => i.entityKind === 'aksesoris')!;
    expect(aA.sortQty).toBe(20);
    expect(aA.isLowStock).toBe(true);

    // Intersecting allowedWarehouseIds with selectedWarehouseId outside scope yields empty rolls/batches
    const itemsMismatch = buildWarehouseDirectoryItems({
      fabricTypes: seed.fabricTypes, fabricMotifs: [motif], fabricRolls: rolls,
      remnantPermakStocks: [], fgBatches: [], inventoryItems: [splitAcc],
      models: [], spks: [], spkMotifs: [],
      warehouses: seed.warehouses, includeWarehouseMeta: true,
      allowedWarehouseIds: [DEFAULT_WAREHOUSE_ID], selectedWarehouseId: SECONDARY_WAREHOUSE_ID, now: NOW,
    });
    expect(itemsMismatch).toEqual([]);
  });

  it('Medium #2: keeps 0-stock & consumed-in-WH-B master items visible to WH-B scoped users in Semua and Stok Menipis', () => {
    const seed = createInitialAloraState();
    const zeroMotif: FabricMotif = { ...seed.fabricMotifs[0], id: 'm-zero', motifCode: 'MTF-Z0', motifName: 'Kosong Total', minStockYards: 100 };
    const consumedB: FabricMotif = { ...seed.fabricMotifs[0], id: 'm-cons-b', motifCode: 'MTF-CB', motifName: 'Habis Sambong', minStockYards: 100 };
    const onlyAMotif: FabricMotif = { ...seed.fabricMotifs[0], id: 'm-only-a', motifCode: 'MTF-OA', motifName: 'Khusus BP', minStockYards: 100 };
    const baseRoll = seed.fabricRolls[0];
    const rolls: FabricRoll[] = [
      { ...baseRoll, id: 'rcb', qrCode: 'ALR-R-CB1', motifId: 'm-cons-b', status: 'consumed_in_spk', warehouseId: SECONDARY_WAREHOUSE_ID },
      { ...baseRoll, id: 'roa', qrCode: 'ALR-R-OA1', motifId: 'm-only-a', status: 'in_stock', warehouseId: DEFAULT_WAREHOUSE_ID },
    ];
    const zeroAcc: InventoryItem = {
      ...seed.inventoryItems[0], id: 'acc-z0', skuCode: 'ACC-Z0', currentStock: 0, minStock: 10, stockByWarehouse: {},
    };
    const zeroInBAcc: InventoryItem = {
      ...seed.inventoryItems[0], id: 'acc-zb', skuCode: 'ACC-ZB', currentStock: 25, minStock: 10,
      stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 25, [SECONDARY_WAREHOUSE_ID]: 0 },
    };
    const itemsB = buildWarehouseDirectoryItems({
      fabricTypes: seed.fabricTypes, fabricMotifs: [zeroMotif, consumedB, onlyAMotif], fabricRolls: rolls,
      remnantPermakStocks: [], fgBatches: [], inventoryItems: [zeroAcc, zeroInBAcc],
      models: [], spks: [], spkMotifs: [],
      warehouses: seed.warehouses, includeWarehouseMeta: true,
      allowedWarehouseIds: [SECONDARY_WAREHOUSE_ID], now: NOW,
    });
    const semuaB = filterWarehouseDirectoryItems(itemsB, { category: 'all', stockStatus: 'all', query: '', warehouseId: SECONDARY_WAREHOUSE_ID });
    const lowB = filterWarehouseDirectoryItems(itemsB, { category: 'all', stockStatus: 'minimum', query: '', warehouseId: SECONDARY_WAREHOUSE_ID });
    for (const id of ['m-zero', 'm-cons-b', 'acc-z0', 'acc-zb']) {
      expect(semuaB.map((i) => i.entityId)).toContain(id);
      expect(lowB.map((i) => i.entityId)).toContain(id);
    }
    expect(semuaB.map((i) => i.entityId)).not.toContain('m-only-a');

    // Trace Inspector also opens 0-stock motif & scoped accessory for WH-B
    const traceParams = {
      fabricTypes: seed.fabricTypes, fabricMotifs: [zeroMotif, consumedB], fabricRolls: rolls,
      remnantPermakStocks: [], fgBatches: [], inventoryItems: [zeroAcc, zeroInBAcc],
      models: [], spks: [], spkMotifs: [],
      warehouses: seed.warehouses, includeWarehouseMeta: true,
      allowedWarehouseIds: [SECONDARY_WAREHOUSE_ID], now: NOW,
    };
    expect(resolveWarehouseTraceDetail({ kind: 'motif', id: 'm-zero' }, traceParams)).not.toBeNull();
    const accTrace = resolveWarehouseTraceDetail({ kind: 'aksesoris', id: 'acc-zb' }, traceParams);
    expect(accTrace?.kind === 'aksesoris' && accTrace.currentStock).toBe(0);
  });

  it('Medium #3 & #4 & Low fixes: Area Terima split, categoryScopedLowStock, canPrintQr, sanitizeTraceText & agingRangeLabel', () => {
    const seed = createInitialAloraState();
    const motif: FabricMotif = { ...seed.fabricMotifs[0], id: 'm-pend', minStockYards: 150 };
    const baseRoll = seed.fabricRolls[0];
    const rolls: FabricRoll[] = [
      { ...baseRoll, id: 'rp1', qrCode: 'ALR-R-P1', motifId: 'm-pend', status: 'in_stock', yardInitial: 100, receivedAt: '2026-12-06T08:00:00+07:00' },
      { ...baseRoll, id: 'rp2', qrCode: 'ALR-R-P2', motifId: 'm-pend', status: 'pending_scan_in', yardInitial: 80, rackLocation: 'AREA-TERIMA', receivedAt: '2026-12-06T08:00:00+07:00' },
      { ...baseRoll, id: 'rarch', qrCode: 'ALR-R-AR1', motifId: 'm-pend', status: 'consumed_in_spk', yardInitial: 100 },
    ];
    const depletedFg: FinishedGoodsBatch = {
      ...seed.fgBatches[0], id: 'fg-dep', batchQr: 'ALR-B-DEP', status: 'depleted', inStockPcs: 0, shippedPcs: 10,
    };
    const items = buildWarehouseDirectoryItems({
      fabricTypes: seed.fabricTypes, fabricMotifs: [motif], fabricRolls: rolls,
      remnantPermakStocks: [], fgBatches: [depletedFg], inventoryItems: [],
      models: seed.models, spks: seed.spks, spkMotifs: seed.spkMotifs, now: NOW,
    });
    const mDir = items.find((i) => i.entityId === 'm-pend')!;
    expect(mDir.readyQtyLabel).toBe('1 Roll • 100 Yd');
    expect(mDir.offRackQtyParts).toEqual(['Area Terima 1 Roll (80 Yd)']);
    expect(mDir.isLowStock).toBe(false); // 100 + 80 = 180 >= 150 (matches computeMinStockAlerts)
    expect(mDir.agingDays).toBe(12);
    expect(mDir.agingRangeLabel).toBeUndefined(); // minDays === maxDays

    const traceParams = {
      fabricTypes: seed.fabricTypes, fabricMotifs: [motif], fabricRolls: rolls,
      remnantPermakStocks: [], fgBatches: [depletedFg], inventoryItems: [],
      models: seed.models, spks: seed.spks, spkMotifs: seed.spkMotifs, now: NOW,
    };
    const mTrace = resolveWarehouseTraceDetail({ kind: 'motif', id: 'm-pend' }, traceParams)!;
    expect(mTrace.kind === 'motif' && mTrace.readyQtyLabel).toBe('1 Roll • 100 Yd');
    expect(mTrace.kind === 'motif' && mTrace.offRackQtyParts).toEqual(['Area Terima 1 Roll (80 Yd)']);
    expect(mTrace.aging.agingRangeLabel).toBeUndefined();

    // canPrintQr: false for archived roll & depleted FG in both directory and trace
    expect(items.find((i) => i.entityId === 'rarch')?.canPrintQr).toBe(false);
    expect(items.find((i) => i.entityId === 'fg-dep')?.canPrintQr).toBe(false);
    expect(resolveWarehouseTraceDetail({ kind: 'roll', id: 'rarch' }, traceParams)?.canPrintQr).toBe(false);
    expect(resolveWarehouseTraceDetail({ kind: 'fg_batch', id: 'fg-dep' }, traceParams)?.canPrintQr).toBe(false);
    expect(resolveWarehouseTraceDetail({ kind: 'roll', id: 'rp1' }, traceParams)?.canPrintQr).toBe(true);

    // sanitizeTraceText scrubs free-text price phrases
    const scrubbed = sanitizeTraceText('Supplier info harga 45.000/yd dan harga beli 120rb', false);
    expect(scrubbed).toContain('harga [disembunyikan]');
    expect(scrubbed).not.toContain('45.000');
    expect(scrubbed).not.toContain('120rb');
    expect(sanitizeTraceText('harga 45.000/yd', true)).toBe('harga 45.000/yd');

    // Medium #4: categoryScopedLowStock (kain = 7 vs all = 10 on Demo Kaya)
    const kaya = createRichDemoAloraState();
    const kayaItems = buildWarehouseDirectoryItems({
      fabricTypes: kaya.fabricTypes, fabricMotifs: kaya.fabricMotifs, fabricRolls: kaya.fabricRolls,
      remnantPermakStocks: kaya.remnantPermakStocks, fgBatches: kaya.fgBatches, fgUnits: kaya.fgUnits,
      inventoryItems: kaya.inventoryItems, models: kaya.models, spks: kaya.spks, spkMotifs: kaya.spkMotifs, now: NOW,
    });
    const allCounts = computeWarehouseDirectoryCounts(kayaItems, { multiWh: false, warehouseId: 'all', category: 'all' });
    const kainCounts = computeWarehouseDirectoryCounts(kayaItems, { multiWh: false, warehouseId: 'all', category: 'kain' });
    expect(allCounts.categoryScopedLowStock).toBe(allCounts.warehouseScopedLowStock);
    expect(kainCounts.categoryScopedLowStock).toBeLessThan(allCounts.warehouseScopedLowStock);
    expect(kainCounts.categoryScopedLowStock).toBe(
      kayaItems.filter((i) => i.category === 'kain' && i.isLowStock).length,
    );
  });

  it('Medium #5: floor MetricCard Motif Stok Menipis navigates to all when kainAlertCount === 0 and minimum when > 0', () => {
    const seed = createInitialAloraState();
    const zeroAlerts: AloraDataset = {
      ...seed,
      fabricMotifs: seed.fabricMotifs.map((m) => ({ ...m, minStockYards: 0 })),
    };
    installMockWindow(zeroAlerts, 'admin_gudang');
    let intent: ActiveNavIntent | null = null;
    const Probe: React.FC = () => { intent = useAloraStore().navIntent; return null; };
    const tree = mountReactTree(
      React.createElement(AloraStoreProvider, null, React.createElement(Probe), React.createElement(GudangKainPage)),
    );
    const card = findNodes(
      tree.root,
      (n) => n.type === 'div' && n.props['role'] === 'button' && collectText(n).includes('Motif Stok Menipis'),
    )[0];
    expect(card).toBeDefined();
    fireClick(card!);
    expect(intent).toMatchObject({
      tab: 'dashboard',
      focusSection: 'inventory_directory',
      directoryCategory: 'kain',
      directoryStockStatus: 'all',
    });
    tree.unmount();
  });
});
