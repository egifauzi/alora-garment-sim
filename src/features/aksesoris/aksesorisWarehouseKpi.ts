import {
  getWarehouseNameById,
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
  resolveEntityWarehouseId,
} from '../../data/seedWarehouses';
import type { InventoryItem, InventoryTransaction, WarehouseSite } from '../../types';

export interface AksesorisScopedMetrics {
  skuCountByWarehouseId: Record<string, number>;
  displayedItemCount: number;
  criticalCount: number;
  scopedTxCount: number;
  spkAllocationCount: number;
  valuationRp: number;
  isBranchScoped: boolean;
  activeWarehouseName: string;
  defaultWhId: string;
}

export function getAccessoryBranchQty(
  item: Pick<InventoryItem, 'currentStock' | 'stockByWarehouse' | 'inTransitQty'>,
  warehouseFilter: string,
  defaultWhId: string,
): number {
  if (!warehouseFilter || warehouseFilter === 'ALL') return item.currentStock;
  return normalizeInventoryStockByWarehouse(item, defaultWhId)[warehouseFilter] ?? 0;
}

export function computeAksesorisScopedMetrics(params: {
  items: readonly InventoryItem[];
  transactions: readonly InventoryTransaction[];
  warehouses: readonly WarehouseSite[];
  warehouseFilter: string;
  globalValuationRp: number;
}): AksesorisScopedMetrics {
  const { items, transactions, warehouses, warehouseFilter, globalValuationRp } = params;
  const defaultWhId = resolveDefaultWarehouseId(warehouses);
  const skuCountByWarehouseId: Record<string, number> = {};

  for (const item of items) {
    const map = normalizeInventoryStockByWarehouse(item, defaultWhId);
    for (const [whId, qty] of Object.entries(map)) {
      if (qty > 0) {
        skuCountByWarehouseId[whId] = (skuCountByWarehouseId[whId] ?? 0) + 1;
      }
    }
  }

  const isBranchScoped = Boolean(warehouseFilter && warehouseFilter !== 'ALL');
  if (!isBranchScoped) {
    return {
      skuCountByWarehouseId,
      displayedItemCount: items.length,
      criticalCount: items.filter((i) => i.currentStock <= i.minStock).length,
      scopedTxCount: transactions.length,
      spkAllocationCount: transactions.filter((t) => t.allocationTarget === 'spk').length,
      valuationRp: globalValuationRp,
      isBranchScoped: false,
      activeWarehouseName: 'Semua Gudang',
      defaultWhId,
    };
  }

  const presentEntries = items
    .map((item) => ({
      item,
      qty: normalizeInventoryStockByWarehouse(item, defaultWhId)[warehouseFilter] ?? 0,
    }))
    .filter((entry) => entry.qty > 0);

  const scopedTxs = transactions.filter(
    (tx) =>
      resolveEntityWarehouseId(tx.warehouseId, warehouses) === warehouseFilter ||
      tx.toWarehouseId === warehouseFilter,
  );

  return {
    skuCountByWarehouseId,
    displayedItemCount: presentEntries.length,
    criticalCount: presentEntries.filter((e) => e.qty <= e.item.minStock).length,
    scopedTxCount: scopedTxs.length,
    spkAllocationCount: scopedTxs.filter((t) => t.allocationTarget === 'spk').length,
    valuationRp: presentEntries.reduce((sum, e) => sum + e.qty * e.item.unitPriceRp, 0),
    isBranchScoped: true,
    activeWarehouseName: getWarehouseNameById(warehouseFilter, warehouses),
    defaultWhId,
  };
}
