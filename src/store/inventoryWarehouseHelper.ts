import {
  cleanDecimalQty,
  getWarehouseNameById,
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
  validateWarehouseForAsset,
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
  options?: { allowZeroIncomingPrice?: boolean },
): number {
  const allowZero = options?.allowZeroIncomingPrice === true;
  if (incomingPriceRp === undefined || !Number.isFinite(incomingPriceRp)) {
    return item.unitPriceRp;
  }
  if (allowZero) {
    if (incomingPriceRp < 0) return item.unitPriceRp;
    if (item.currentStock <= 0) return incomingPriceRp;
    if (incomingPriceRp === item.unitPriceRp) return item.unitPriceRp;
    const totalQty = item.currentStock + incomingQty;
    if (totalQty > 0) {
      return (item.currentStock * item.unitPriceRp + incomingQty * incomingPriceRp) / totalQty;
    }
    return incomingPriceRp;
  }
  if (incomingPriceRp <= 0) {
    return item.unitPriceRp;
  }
  if (item.currentStock > 0 && item.unitPriceRp > 0 && incomingPriceRp !== item.unitPriceRp) {
    const totalQty = item.currentStock + incomingQty;
    if (totalQty > 0) {
      return (item.currentStock * item.unitPriceRp + incomingQty * incomingPriceRp) / totalQty;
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
  const whCheck = validateWarehouseForAsset(
    warehouses,
    explicitWh || params.actorDefaultWarehouseId,
    'accessory',
    explicitWh
      ? { allowFallbackToDefault: false }
      : { allowFallbackToDefault: true, fallbackWarehouseId: defaultWhId },
  );
  if (!whCheck.ok || !whCheck.data) {
    return { ok: false, message: whCheck.message };
  }
  const targetWhId = whCheck.data.id;
  const cleanQty = cleanDecimalQty(qty);
  const currentStock = cleanDecimalQty(Math.max(0, item.currentStock));
  const stockMap = normalizeInventoryStockByWarehouse(item, defaultWhId);
  const inTransit = cleanDecimalQty(
    Math.min(currentStock, Math.max(0, item.inTransitQty ?? 0)),
  );

  if (txType === 'in' || txType === 'return_from_spk') {
    const newStock = cleanDecimalQty(currentStock + cleanQty);
    const nextAtWh = cleanDecimalQty((stockMap[targetWhId] ?? 0) + cleanQty);
    const cleaned = normalizeInventoryStockByWarehouse(
      {
        currentStock: newStock,
        stockByWarehouse: { ...stockMap, [targetWhId]: nextAtWh },
        inTransitQty: inTransit,
      },
      defaultWhId,
    );
    return {
      ok: true,
      message: 'OK',
      data: {
        newStock,
        txQty: cleanQty,
        targetWarehouseId: targetWhId,
        stockByWarehouse: cleaned,
        inTransitQty: inTransit,
      },
    };
  }

  if (txType === 'out') {
    const availAtWh = cleanDecimalQty(stockMap[targetWhId] ?? 0);
    if (cleanQty > availAtWh + 1e-9) {
      return {
        ok: false,
        message: `Stok ${item.name} di ${getWarehouseNameById(targetWhId, warehouses)} tidak mencukupi (tersedia ${availAtWh} ${item.unit}).`,
      };
    }
    const deducted = cleanDecimalQty(Math.min(availAtWh, cleanQty));
    const nextAtWh = cleanDecimalQty(Math.max(0, availAtWh - deducted));
    const newStock = cleanDecimalQty(Math.max(inTransit, currentStock - deducted));
    const cleaned = normalizeInventoryStockByWarehouse(
      {
        currentStock: newStock,
        stockByWarehouse: { ...stockMap, [targetWhId]: nextAtWh },
        inTransitQty: inTransit,
      },
      defaultWhId,
    );
    return {
      ok: true,
      message: 'OK',
      data: {
        newStock,
        txQty: deducted,
        targetWarehouseId: targetWhId,
        stockByWarehouse: cleaned,
        inTransitQty: inTransit,
      },
    };
  }

  // Opname
  if (explicitWh) {
    const prevAtWh = cleanDecimalQty(stockMap[targetWhId] ?? 0);
    const delta = cleanDecimalQty(cleanQty - prevAtWh);
    const newStock = cleanDecimalQty(Math.max(inTransit, currentStock + delta));
    const cleaned = normalizeInventoryStockByWarehouse(
      {
        currentStock: newStock,
        stockByWarehouse: { ...stockMap, [targetWhId]: cleanQty },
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

  if (cleanQty < inTransit) {
    return {
      ok: false,
      message: `Stok fisik hasil opname (${cleanQty}) tidak boleh lebih kecil dari stok dalam perjalanan antar gudang (${inTransit} ${item.unit}).`,
    };
  }
  const cleaned = normalizeInventoryStockByWarehouse(
    { currentStock: cleanQty, stockByWarehouse: stockMap, inTransitQty: inTransit },
    targetWhId,
  );
  return {
    ok: true,
    message: 'OK',
    data: {
      newStock: cleanQty,
      txQty: cleanDecimalQty(cleanQty - currentStock),
      targetWarehouseId: targetWhId,
      stockByWarehouse: cleaned,
      inTransitQty: inTransit,
    },
  };
}
