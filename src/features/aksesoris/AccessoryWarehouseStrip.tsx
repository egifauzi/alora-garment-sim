import React, { useMemo } from 'react';
import { Truck } from 'lucide-react';
import {
  getWarehouseNameById,
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
  SEED_WAREHOUSES,
} from '../../data/seedWarehouses';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type InventoryItem, type WarehouseSite } from '../../types';
import { formatQty } from '../../utils/formatters';

export interface WarehouseStockChipEntry {
  warehouseId: string;
  name: string;
  qty: number;
}

export function buildAccessoryWarehouseBreakdown(
  item: Pick<InventoryItem, 'currentStock' | 'stockByWarehouse' | 'inTransitQty'>,
  warehouses?: readonly WarehouseSite[],
): { entries: WarehouseStockChipEntry[]; inTransitQty: number } {
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const defaultWhId = resolveDefaultWarehouseId(pool);
  const stockMap = normalizeInventoryStockByWarehouse(item, defaultWhId);
  const entries: WarehouseStockChipEntry[] = [];
  const seen = new Set<string>();

  for (const wh of pool) {
    const qty = stockMap[wh.id] ?? 0;
    if (qty > 0) {
      entries.push({ warehouseId: wh.id, name: wh.name, qty });
      seen.add(wh.id);
    }
  }
  for (const [whId, qty] of Object.entries(stockMap)) {
    if (seen.has(whId) || qty <= 0) continue;
    entries.push({ warehouseId: whId, name: getWarehouseNameById(whId, pool), qty });
  }
  const inTransitQty = Math.min(
    Math.max(0, item.currentStock),
    Math.max(0, item.inTransitQty ?? 0),
  );
  return { entries, inTransitQty };
}

export const AccessoryWarehouseStockChips: React.FC<{
  item: Pick<InventoryItem, 'currentStock' | 'stockByWarehouse' | 'inTransitQty' | 'unit'>;
  warehouses?: readonly WarehouseSite[];
  highlightWarehouseId?: string;
  compact?: boolean;
}> = ({ item, warehouses, highlightWarehouseId, compact = false }) => {
  const store = useOptionalAloraStore();
  const { entries, inTransitQty } = useMemo(
    () => buildAccessoryWarehouseBreakdown(item, warehouses),
    [item, warehouses],
  );
  if (store && !isMultiWarehouseEnabled(store.companySettings)) return null;
  if (entries.length === 0 && inTransitQty <= 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-1 ${compact ? 'mt-1' : 'mt-1.5'}`}>
      {entries.map((entry) => {
        const isHighlighted =
          Boolean(highlightWarehouseId) &&
          highlightWarehouseId !== 'ALL' &&
          entry.warehouseId === highlightWarehouseId;
        return (
          <span
            key={entry.warehouseId}
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium tabular-nums ${
              isHighlighted
                ? 'border-alora-navy bg-alora-navy text-white'
                : 'border-alora-border bg-alora-linen text-[#14171A]'
            }`}
          >
            <span>{entry.name}:</span>
            <span className="font-semibold">{entry.qty.toLocaleString('id-ID')}</span>
          </span>
        );
      })}
      {inTransitQty > 0 ? (
        <span className="inline-flex items-center gap-1 rounded-md border border-alora-warning-border bg-alora-warning-soft px-1.5 py-0.5 text-xs font-semibold tabular-nums text-alora-warning-ink">
          <Truck className="h-3 w-3 shrink-0" />
          <span>Transit: {formatQty(inTransitQty, item.unit)}</span>
        </span>
      ) : null}
    </div>
  );
};
