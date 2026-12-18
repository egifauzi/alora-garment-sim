import {
  getWarehouseNameById, normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId, resolveEntityWarehouseId, SEED_WAREHOUSES,
} from '../data/seedWarehouses';
import type { FabricRoll, FabricRollStatus, FinishedGoodsBatch, InventoryItem, WarehouseSite } from '../types';
import { formatQty, formatRp } from '../utils/formatters';
import { isStoredWarehouseRackCode, resolveActualFabricRollLocation } from './actualLocationResolver';
import { ACTIVE_WAREHOUSE_AGING_STATUSES, getFabricAgingMeta, type FabricAgingTier } from './fabricAgingHelper';
import { isReturRackCode } from './spkRollAndQuarantineMetrics';
import { DEFAULT_SUPPLIER_PLACEHOLDER, type DirectoryPositionZone } from './warehouseDirectoryTypes';

export interface DirectoryWarehouseMeta {
  warehouseIds: string[];
  warehouseSummary: string;
  rackSummary: string;
  searchTokens: string[];
}

function resolvePool(warehouses?: readonly WarehouseSite[]) {
  const hasExplicit = Boolean(warehouses && warehouses.length > 0);
  const pool = hasExplicit ? warehouses! : SEED_WAREHOUSES;
  return { hasExplicit, pool, defaultWhId: resolveDefaultWarehouseId(pool) };
}

function collectWarehouseSearchTokens(
  warehouseIds: readonly string[],
  pool: readonly WarehouseSite[],
  warehouseSummary: string,
): string[] {
  const tokens = [warehouseSummary];
  for (const id of warehouseIds) {
    const site = pool.find((w) => w.id === id);
    tokens.push(...(site ? [site.name, site.code] : [getWarehouseNameById(id, pool)]));
  }
  return tokens;
}

function resolveSingleAssetWarehouseMeta(params: {
  warehouseId?: string;
  isTransit: boolean;
  transitTargetWarehouseId?: string;
  baseRackSummary: string;
  warehouses?: readonly WarehouseSite[];
}): DirectoryWarehouseMeta {
  const { hasExplicit, pool } = resolvePool(params.warehouses);
  const whId = resolveEntityWarehouseId(params.warehouseId, pool);
  const whName = getWarehouseNameById(whId, pool);
  const targetWhId =
    params.isTransit && params.transitTargetWarehouseId
      ? resolveEntityWarehouseId(params.transitTargetWarehouseId, pool)
      : undefined;
  const warehouseIds = targetWhId && targetWhId !== whId ? [whId, targetWhId] : [whId];
  const warehouseSummary = targetWhId
    ? `${whName} → ${getWarehouseNameById(targetWhId, pool)}`
    : whName;
  const rackSummary = hasExplicit
    ? `${warehouseSummary} • ${params.baseRackSummary}`
    : params.baseRackSummary;
  return {
    warehouseIds,
    warehouseSummary,
    rackSummary,
    searchTokens: collectWarehouseSearchTokens(warehouseIds, pool, warehouseSummary),
  };
}

function applyWarehouseFallback(
  whIdSet: Set<string>,
  fallbackWarehouseIds: readonly string[] | undefined,
  defaultWhId: string,
): void {
  if (whIdSet.size > 0) return;
  for (const id of fallbackWarehouseIds ?? []) whIdSet.add(id);
  if (whIdSet.size === 0) whIdSet.add(defaultWhId);
}

export function resolveKainWarehouseMeta(params: {
  activeRolls: readonly FabricRoll[];
  inTransitRolls: readonly FabricRoll[];
  trackedRolls: readonly FabricRoll[];
  archivedRolls?: readonly FabricRoll[];
  fallbackWarehouseIds?: readonly string[];
  extraZones: readonly string[];
  baseRackSummary: string;
  warehouses?: readonly WarehouseSite[];
}): DirectoryWarehouseMeta {
  const { hasExplicit, pool, defaultWhId } = resolvePool(params.warehouses);
  const byWh = new Map<string, { count: number; yards: number; racks: Set<string> }>();
  for (const roll of params.activeRolls) {
    const whId = resolveEntityWarehouseId(roll.warehouseId, pool);
    const entry = byWh.get(whId) ?? { count: 0, yards: 0, racks: new Set<string>() };
    entry.count += 1;
    entry.yards += roll.yardInitial;
    const loc = resolveActualFabricRollLocation(roll).currentLocation;
    if (loc) entry.racks.add(loc);
    byWh.set(whId, entry);
  }
  const whIdSet = new Set<string>(byWh.keys());
  for (const roll of params.inTransitRolls) {
    whIdSet.add(resolveEntityWarehouseId(roll.warehouseId, pool));
    if (roll.transitTargetWarehouseId) {
      whIdSet.add(resolveEntityWarehouseId(roll.transitTargetWarehouseId, pool));
    }
  }
  if (whIdSet.size === 0) {
    for (const roll of params.trackedRolls) whIdSet.add(resolveEntityWarehouseId(roll.warehouseId, pool));
  }
  if (whIdSet.size === 0 && params.archivedRolls) {
    for (const roll of params.archivedRolls) whIdSet.add(resolveEntityWarehouseId(roll.warehouseId, pool));
  }
  applyWarehouseFallback(whIdSet, params.fallbackWarehouseIds, defaultWhId);

  const warehouseIds = Array.from(whIdSet);
  const activeEntries = Array.from(byWh.entries());
  const transitCount = params.inTransitRolls.length;
  let warehouseSummary: string;
  if (activeEntries.length > 1) {
    const parts = activeEntries.map(
      ([id, info]) => `${getWarehouseNameById(id, pool)}: ${info.count} Roll (${formatQty(info.yards, 'Yd')})`,
    );
    if (transitCount > 0) parts.push(`Transit: ${transitCount} Roll`);
    warehouseSummary = parts.join(' • ');
  } else if (activeEntries.length === 0 && transitCount === 0 && warehouseIds.length > 1) {
    warehouseSummary = 'Belum ada stok di rak';
  } else {
    const primaryName = getWarehouseNameById(warehouseIds[0], pool);
    warehouseSummary = transitCount > 0 ? `${primaryName} • Transit: ${transitCount} Roll` : primaryName;
  }

  let rackSummary = params.baseRackSummary;
  if (hasExplicit) {
    if (activeEntries.length > 1) {
      const parts = activeEntries.map(([id, info]) => {
        const racks = Array.from(info.racks).join(', ') || 'Gudang Kain';
        return `${getWarehouseNameById(id, pool)} (${racks})`;
      });
      if (params.extraZones.length > 0) parts.push(params.extraZones.join(', '));
      rackSummary = parts.join(' • ');
    } else {
      rackSummary = `${warehouseSummary} • ${params.baseRackSummary}`;
    }
  }
  return {
    warehouseIds,
    warehouseSummary,
    rackSummary,
    searchTokens: collectWarehouseSearchTokens(warehouseIds, pool, warehouseSummary),
  };
}

export function resolveRollWarehouseMeta(params: {
  roll: FabricRoll; baseRackSummary: string; warehouses?: readonly WarehouseSite[];
}): DirectoryWarehouseMeta {
  return resolveSingleAssetWarehouseMeta({
    warehouseId: params.roll.warehouseId, isTransit: params.roll.status === 'in_transit_warehouse',
    transitTargetWarehouseId: params.roll.transitTargetWarehouseId,
    baseRackSummary: params.baseRackSummary, warehouses: params.warehouses,
  });
}

export function resolveFgWarehouseMeta(params: {
  batch: FinishedGoodsBatch; baseRackSummary: string; warehouses?: readonly WarehouseSite[];
}): DirectoryWarehouseMeta {
  return resolveSingleAssetWarehouseMeta({
    warehouseId: params.batch.warehouseId, isTransit: params.batch.status === 'in_transit_warehouse',
    transitTargetWarehouseId: params.batch.transitTargetWarehouseId,
    baseRackSummary: params.baseRackSummary, warehouses: params.warehouses,
  });
}

export function resolveAccessoryWarehouseMeta(params: {
  inv: InventoryItem;
  rack: string;
  warehouses?: readonly WarehouseSite[];
  fallbackWarehouseIds?: readonly string[];
}): DirectoryWarehouseMeta {
  const { hasExplicit, pool, defaultWhId } = resolvePool(params.warehouses);
  const stockMap = normalizeInventoryStockByWarehouse(params.inv, defaultWhId);
  const merged = new Map<string, number>();
  for (const [id, qty] of Object.entries(stockMap)) {
    if (qty <= 0) continue;
    const resolvedId = resolveEntityWarehouseId(id, pool);
    merged.set(resolvedId, (merged.get(resolvedId) ?? 0) + qty);
  }
  const entries = Array.from(merged.entries());
  const whIdSet = new Set<string>(entries.map(([id]) => id));
  applyWarehouseFallback(whIdSet, params.fallbackWarehouseIds, defaultWhId);
  const warehouseIds = Array.from(whIdSet);
  const inTransit = Math.min(Math.max(0, params.inv.currentStock), Math.max(0, params.inv.inTransitQty ?? 0));
  let warehouseSummary: string;
  if (entries.length > 1 || inTransit > 0) {
    const parts = entries.map(([id, qty]) => `${getWarehouseNameById(id, pool)}: ${formatQty(qty, params.inv.unit)}`);
    if (inTransit > 0) parts.push(`Transit: ${formatQty(inTransit, params.inv.unit)}`);
    warehouseSummary = parts.length > 0 ? parts.join(' • ') : getWarehouseNameById(defaultWhId, pool);
  } else if (entries.length === 0 && warehouseIds.length > 1) {
    warehouseSummary = 'Belum ada stok di rak';
  } else {
    warehouseSummary = getWarehouseNameById(warehouseIds[0], pool);
  }
  const rackSummary = hasExplicit ? `${warehouseSummary} • ${params.rack}` : params.rack;
  return {
    warehouseIds,
    warehouseSummary,
    rackSummary,
    searchTokens: collectWarehouseSearchTokens(warehouseIds, pool, warehouseSummary),
  };
}

export function resolveModelWarehouseMeta(params: {
  readyFgBatches: readonly FinishedGoodsBatch[];
  baseRackSummary: string;
  warehouses?: readonly WarehouseSite[];
  fallbackWarehouseIds?: readonly string[];
}): DirectoryWarehouseMeta {
  const { hasExplicit, pool, defaultWhId } = resolvePool(params.warehouses);
  const pcsByWh = new Map<string, number>();
  for (const batch of params.readyFgBatches) {
    const whId = resolveEntityWarehouseId(batch.warehouseId, pool);
    pcsByWh.set(whId, (pcsByWh.get(whId) ?? 0) + batch.inStockPcs);
  }
  const entries = Array.from(pcsByWh.entries()).filter(([, pcs]) => pcs > 0);
  const whIdSet = new Set<string>(entries.map(([id]) => id));
  applyWarehouseFallback(whIdSet, params.fallbackWarehouseIds, defaultWhId);
  const warehouseIds = Array.from(whIdSet);
  const warehouseSummary =
    entries.length > 1
      ? entries.map(([id, pcs]) => `${getWarehouseNameById(id, pool)}: ${formatQty(pcs, 'Pcs')}`).join(' • ')
      : getWarehouseNameById(warehouseIds[0], pool);
  const rackSummary = hasExplicit ? `${warehouseSummary} • ${params.baseRackSummary}` : params.baseRackSummary;
  return {
    warehouseIds,
    warehouseSummary,
    rackSummary,
    searchTokens: collectWarehouseSearchTokens(warehouseIds, pool, warehouseSummary),
  };
}

export function resolveInventoryRackLocation(item: Pick<InventoryItem, 'category' | 'rackLocation'>): string {
  const custom = item.rackLocation?.trim();
  if (custom) return custom;
  if (item.category === 'sparepart') return 'BP-PRT';
  if (item.category === 'kemasan') return 'BP-KMS';
  return 'BP-ACC';
}

export const ACTIVE_MOTIF_LOCATION_STATUSES: ReadonlySet<FabricRollStatus> = new Set([
  'in_stock', 'pending_scan_in', 'in_transit_warehouse', 'issued_to_cutting',
  'menunggu_kembali_rak', 'ditahan_meja_gelar', 'menunggu_terima_retur',
  'karantina_retur', 'dikirim_ke_supplier',
]);

export function resolveRollPositionZone(status: FabricRollStatus): DirectoryPositionZone {
  switch (status) {
    case 'pending_scan_in': return 'area_terima';
    case 'in_stock': return 'di_rak';
    case 'issued_to_cutting': return 'di_meja_cutting';
    case 'menunggu_kembali_rak':
    case 'ditahan_meja_gelar':
    case 'menunggu_terima_retur': return 'ruang_produksi';
    case 'karantina_retur': return 'rak_retur';
    case 'dikirim_ke_supplier':
    case 'selesai_retur': return 'dikirim_supplier';
    case 'in_transit_warehouse': return 'transit';
    case 'consumed_in_spk': return 'terpakai_spk';
  }
}

export function extractRollRackCodes(roll: Pick<FabricRoll, 'status' | 'rackLocation'>): string[] {
  const code = roll.rackLocation?.trim() ?? '';
  if (!code) return [];
  if (roll.status === 'in_stock' && isStoredWarehouseRackCode(code)) return [code];
  if (roll.status === 'karantina_retur' && isReturRackCode(code)) return [code];
  return [];
}

export function parseTimestampMs(...values: Array<string | undefined>): number {
  let maxMs = 0;
  for (const val of values) {
    if (!val) continue;
    const ms = Date.parse(val);
    if (Number.isFinite(ms) && ms > maxMs) maxMs = ms;
  }
  return maxMs;
}

export function getRollLatestTimestampMs(roll: FabricRoll): number {
  return parseTimestampMs(
    roll.receivedAt, roll.scannedInAt, roll.issuedAt, roll.returnedAt, roll.returReceivedAt,
    ...(roll.rollHistory ?? []).map((entry) => entry.at),
  );
}

export function collectUniqueSuppliers(values: Iterable<string | undefined>): {
  suppliers: string[];
  supplierSummary: string;
} {
  const unique = new Set<string>();
  for (const raw of values) {
    const trimmed = raw?.trim() ?? '';
    if (trimmed) unique.add(trimmed);
  }
  const suppliers = Array.from(unique).sort((a, b) => a.localeCompare(b, 'id'));
  return {
    suppliers,
    supplierSummary: suppliers.length > 0 ? suppliers.join(', ') : DEFAULT_SUPPLIER_PLACEHOLDER,
  };
}

export function resolveAgingTierFromDays(ageDays: number, eligible: boolean): {
  tier: FabricAgingTier;
  isHighlighted: boolean;
  statusLabel: 'Mulai Lama' | 'Stok Lama' | null;
} {
  if (!eligible) return { tier: 'normal', isHighlighted: false, statusLabel: null };
  if (ageDays >= 60) return { tier: 'stale', isHighlighted: true, statusLabel: 'Stok Lama' };
  if (ageDays >= 30) return { tier: 'warning', isHighlighted: true, statusLabel: 'Mulai Lama' };
  return { tier: 'normal', isHighlighted: false, statusLabel: null };
}

export function formatAgeBadgeLabel(ageDays: number, statusLabel: 'Mulai Lama' | 'Stok Lama' | null): string {
  return statusLabel ? `Umur: ${ageDays} hari • ${statusLabel}` : `Umur: ${ageDays} hari`;
}

export function resolveMotifAging(motifRolls: readonly FabricRoll[], now: Date | string): {
  agingDays: number | null;
  agingTier: FabricAgingTier;
  agingHighlighted: boolean;
  agingLabel?: string;
  agingRangeLabel?: string;
} {
  const eligibleRolls = motifRolls.filter((r) => ACTIVE_WAREHOUSE_AGING_STATUSES.has(r.status));
  if (eligibleRolls.length === 0) {
    return { agingDays: null, agingTier: 'normal', agingHighlighted: false };
  }
  let minDays = Number.POSITIVE_INFINITY;
  let maxDays = 0;
  for (const roll of eligibleRolls) {
    const { ageDays } = getFabricAgingMeta(roll, now);
    if (ageDays < minDays) minDays = ageDays;
    if (ageDays > maxDays) maxDays = ageDays;
  }
  const tierMeta = resolveAgingTierFromDays(maxDays, true);
  const rangeText = minDays === maxDays ? `${maxDays} hari` : `${minDays}–${maxDays} hari`;
  return {
    agingDays: maxDays,
    agingTier: tierMeta.tier,
    agingHighlighted: tierMeta.isHighlighted,
    agingLabel: tierMeta.statusLabel ? `Umur: ${rangeText} • ${tierMeta.statusLabel}` : `Umur: ${rangeText}`,
    agingRangeLabel: minDays === maxDays ? undefined : rangeText,
  };
}

export function resolveRollPriceMeta(roll: Pick<FabricRoll, 'pricePerYardRp' | 'priceStatus'>): {
  pricePerYardRp?: number;
  priceLabel: string;
} {
  if (roll.priceStatus === 'pending_finance') return { priceLabel: 'Menunggu Harga Finance' };
  return { pricePerYardRp: roll.pricePerYardRp, priceLabel: `${formatRp(roll.pricePerYardRp)}/yd` };
}

export function resolveMotifPriceMeta(rolls: readonly FabricRoll[]): {
  pricePerYardRp?: number;
  priceLabel?: string;
} {
  if (rolls.length === 0) return {};
  const confirmed = rolls
    .filter((r) => r.priceStatus === 'confirmed' && r.pricePerYardRp > 0)
    .map((r) => r.pricePerYardRp);
  if (confirmed.length === 0) {
    return rolls.some((r) => r.priceStatus === 'pending_finance')
      ? { priceLabel: 'Menunggu Harga Finance' }
      : {};
  }
  const minPrice = Math.min(...confirmed);
  const maxPrice = Math.max(...confirmed);
  if (minPrice === maxPrice) {
    return { pricePerYardRp: minPrice, priceLabel: `${formatRp(minPrice)}/yd` };
  }
  return { priceLabel: `${formatRp(minPrice)}–${formatRp(maxPrice)}/yd` };
}
