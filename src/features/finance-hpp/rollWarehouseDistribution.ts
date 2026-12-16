import {
  getWarehouseNameById,
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
  resolveEntityWarehouseId,
  SEED_WAREHOUSES,
} from '../../data/seedWarehouses';
import type { FabricRoll, InventoryItem, WarehouseSite } from '../../types';

export interface RollLocationBucket {
  label: string;
  count: number;
  kind: 'warehouse' | 'transit' | 'spk' | 'quarantine';
}

export function summarizeRollWarehouseDistribution(
  rolls: readonly FabricRoll[],
  warehouses?: readonly WarehouseSite[],
): { parts: RollLocationBucket[]; summaryText: string } {
  const whPool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const whCounts = new Map<string, number>();
  let transitCount = 0;
  let spkCount = 0;
  let quarantineCount = 0;

  for (const r of rolls) {
    if (
      r.status === 'in_stock' ||
      r.status === 'pending_scan_in' ||
      r.status === 'menunggu_kembali_rak' ||
      r.status === 'ditahan_meja_gelar'
    ) {
      const whId = resolveEntityWarehouseId(r.warehouseId, whPool);
      whCounts.set(whId, (whCounts.get(whId) ?? 0) + 1);
    } else if (r.status === 'in_transit_warehouse') {
      transitCount += 1;
    } else if (r.status === 'issued_to_cutting' || r.status === 'consumed_in_spk') {
      spkCount += 1;
    } else {
      quarantineCount += 1;
    }
  }

  const parts: RollLocationBucket[] = [];
  const seen = new Set<string>();
  for (const wh of whPool) {
    const count = whCounts.get(wh.id) ?? 0;
    if (count > 0) {
      parts.push({ label: wh.name, count, kind: 'warehouse' });
      seen.add(wh.id);
    }
  }
  for (const [whId, count] of whCounts.entries()) {
    if (seen.has(whId) || count <= 0) continue;
    parts.push({ label: getWarehouseNameById(whId, whPool), count, kind: 'warehouse' });
  }
  if (transitCount > 0) parts.push({ label: 'Transit Gudang', count: transitCount, kind: 'transit' });
  if (spkCount > 0) parts.push({ label: 'Produksi SPK', count: spkCount, kind: 'spk' });
  if (quarantineCount > 0) parts.push({ label: 'Karantina / Retur', count: quarantineCount, kind: 'quarantine' });

  const summaryText = parts.map((p) => `${p.label}: ${p.count}`).join(' • ');
  return { parts, summaryText };
}

export function summarizeAccessoryWarehouseDistribution(
  item: Pick<InventoryItem, 'currentStock' | 'stockByWarehouse' | 'inTransitQty'>,
  warehouses?: readonly WarehouseSite[],
): {
  entries: Array<{ warehouseId: string; name: string; qty: number }>;
  inTransitQty: number;
  summaryText: string;
} {
  const whPool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const defaultWhId = resolveDefaultWarehouseId(whPool);
  const stockMap = normalizeInventoryStockByWarehouse(item, defaultWhId);
  const entries: Array<{ warehouseId: string; name: string; qty: number }> = [];
  const seen = new Set<string>();

  for (const wh of whPool) {
    const qty = stockMap[wh.id] ?? 0;
    if (qty > 0) {
      entries.push({ warehouseId: wh.id, name: wh.name, qty });
      seen.add(wh.id);
    }
  }
  for (const [whId, qty] of Object.entries(stockMap)) {
    if (seen.has(whId) || qty <= 0) continue;
    entries.push({ warehouseId: whId, name: getWarehouseNameById(whId, whPool), qty });
  }
  const inTransitQty = Math.min(Math.max(0, item.currentStock), Math.max(0, item.inTransitQty ?? 0));
  const summaryParts = entries.map((e) => `${e.name}: ${e.qty.toLocaleString('id-ID')}`);
  if (inTransitQty > 0) summaryParts.push(`Transit: ${inTransitQty.toLocaleString('id-ID')}`);
  return { entries, inTransitQty, summaryText: summaryParts.join(' • ') };
}
