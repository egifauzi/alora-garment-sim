import {
  getWarehouseNameById,
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
  resolveEntityWarehouseId,
} from '../data/seedWarehouses';
import type {
  ActionResult,
  InventoryItem,
  InventoryTxType,
  MinStockAlert,
  WarehouseSite,
} from '../types';
import type { AloraDataset } from './storeTypes';

export function computeMinStockAlerts(state: AloraDataset): MinStockAlert[] {
  const alerts: MinStockAlert[] = [];

  for (const motif of state.fabricMotifs) {
    if (!motif.isActive) continue;
    const stockYards = state.fabricRolls
      .filter(
        (r) =>
          r.motifId === motif.id &&
          (r.status === 'in_stock' ||
            r.status === 'pending_scan_in' ||
            r.status === 'in_transit_warehouse'),
      )
      .reduce((s, r) => s + r.yardInitial, 0);

    if (stockYards < motif.minStockYards) {
      alerts.push({
        id: `alt-kain-${motif.id}`,
        source: 'kain',
        code: motif.motifCode,
        name: `${motif.motifName} (${motif.colorVariant})`,
        currentQty: stockYards,
        minQty: motif.minStockYards,
        unit: 'yard',
        deficitQty: motif.minStockYards - stockYards,
        ...(motif.photoUrl ? { photoUrl: motif.photoUrl } : {}),
      });
    }
  }

  for (const item of state.inventoryItems) {
    if (item.currentStock <= item.minStock) {
      alerts.push({
        id: `alt-inv-${item.id}`,
        source: item.category,
        code: item.skuCode,
        name: item.name,
        currentQty: item.currentStock,
        minQty: item.minStock,
        unit: item.unit,
        deficitQty: Math.max(0, item.minStock - item.currentStock),
        ...(item.photoUrl ? { photoUrl: item.photoUrl } : {}),
      });
    }
  }

  return alerts.sort((a, b) => b.deficitQty - a.deficitQty);
}

export function computeMovingWeightedAvgPriceRp(
  item: Pick<InventoryItem, 'currentStock' | 'unitPriceRp'>,
  incomingQty: number,
  incomingPriceRp: number | undefined,
): number {
  if (incomingPriceRp === undefined || !Number.isFinite(incomingPriceRp) || incomingPriceRp <= 0) {
    return item.unitPriceRp;
  }
  if (item.currentStock > 0 && item.unitPriceRp > 0 && incomingPriceRp !== item.unitPriceRp) {
    const totalQty = item.currentStock + incomingQty;
    if (totalQty > 0) {
      return Math.round(
        (item.currentStock * item.unitPriceRp + incomingQty * incomingPriceRp) / totalQty,
      );
    }
  }
  return incomingPriceRp;
}

export interface InventoryWarehouseMutationResult {
  newStock: number;
  txQty: number;
  targetWarehouseId: string;
  stockByWarehouse: Record<string, number>;
  inTransitQty: number;
}

export function resolveInventoryWarehouseMutation(params: {
  item: InventoryItem;
  warehouses: readonly WarehouseSite[];
  txType: Exclude<InventoryTxType, 'transfer'>;
  qty: number;
  requestedWarehouseId?: string;
  actorDefaultWarehouseId?: string;
}): ActionResult<InventoryWarehouseMutationResult> {
  const { item, warehouses, txType, qty } = params;
  const defaultWhId = resolveDefaultWarehouseId(warehouses);
  const explicitWh = params.requestedWarehouseId?.trim();
  const targetWhId = resolveEntityWarehouseId(
    explicitWh || params.actorDefaultWarehouseId,
    warehouses,
  );
  const stockMap = normalizeInventoryStockByWarehouse(item, defaultWhId);
  const inTransit = Math.min(Math.max(0, item.currentStock), Math.max(0, item.inTransitQty ?? 0));
  const availableTotal = Math.max(0, item.currentStock - inTransit);

  if (txType === 'in' || txType === 'return_from_spk') {
    return {
      ok: true,
      message: 'OK',
      data: {
        newStock: item.currentStock + qty,
        txQty: qty,
        targetWarehouseId: targetWhId,
        stockByWarehouse: { ...stockMap, [targetWhId]: (stockMap[targetWhId] ?? 0) + qty },
        inTransitQty: inTransit,
      },
    };
  }

  if (txType === 'out') {
    const nextMap: Record<string, number> = { ...stockMap };
    if (explicitWh) {
      const availAtWh = nextMap[targetWhId] ?? 0;
      if (qty > availAtWh) {
        return {
          ok: false,
          message: `Stok ${item.name} di ${getWarehouseNameById(targetWhId, warehouses)} tidak mencukupi (tersedia ${availAtWh} ${item.unit}).`,
        };
      }
      nextMap[targetWhId] = Math.max(0, availAtWh - qty);
    } else {
      if (qty > availableTotal) {
        return {
          ok: false,
          message: `Stok ${item.name} tidak mencukupi (tersedia ${availableTotal} ${item.unit}).`,
        };
      }
      let remaining = qty;
      const order = Array.from(new Set([targetWhId, defaultWhId, ...Object.keys(nextMap)]));
      for (const whId of order) {
        if (remaining <= 1e-9) break;
        const avail = nextMap[whId] ?? 0;
        if (avail <= 0) continue;
        const take = Math.min(avail, remaining);
        nextMap[whId] = Math.max(0, avail - take);
        remaining -= take;
      }
    }
    const cleaned = normalizeInventoryStockByWarehouse(
      { currentStock: item.currentStock - qty, stockByWarehouse: nextMap, inTransitQty: inTransit },
      defaultWhId,
    );
    return {
      ok: true,
      message: 'OK',
      data: {
        newStock: item.currentStock - qty,
        txQty: qty,
        targetWarehouseId: targetWhId,
        stockByWarehouse: cleaned,
        inTransitQty: inTransit,
      },
    };
  }

  // Opname
  if (explicitWh) {
    const prevAtWh = stockMap[targetWhId] ?? 0;
    const delta = qty - prevAtWh;
    const newStock = Math.max(inTransit, item.currentStock + delta);
    const cleaned = normalizeInventoryStockByWarehouse(
      {
        currentStock: newStock,
        stockByWarehouse: { ...stockMap, [targetWhId]: qty },
        inTransitQty: inTransit,
      },
      defaultWhId,
    );
    return {
      ok: true,
      message: 'OK',
      data: {
        newStock,
        txQty: delta,
        targetWarehouseId: targetWhId,
        stockByWarehouse: cleaned,
        inTransitQty: inTransit,
      },
    };
  }

  if (qty < inTransit) {
    return {
      ok: false,
      message: `Stok fisik hasil opname (${qty}) tidak boleh lebih kecil dari stok dalam perjalanan antar gudang (${inTransit} ${item.unit}).`,
    };
  }
  const cleaned = normalizeInventoryStockByWarehouse(
    { currentStock: qty, stockByWarehouse: stockMap, inTransitQty: inTransit },
    targetWhId,
  );
  return {
    ok: true,
    message: 'OK',
    data: {
      newStock: qty,
      txQty: qty - item.currentStock,
      targetWarehouseId: targetWhId,
      stockByWarehouse: cleaned,
      inTransitQty: inTransit,
    },
  };
}
