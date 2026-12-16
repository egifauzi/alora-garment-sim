import {
  getWarehouseNameById,
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
  resolveEntityWarehouseId,
  SEED_WAREHOUSES,
} from '../data/seedWarehouses';
import { resolveActualFabricRollLocation } from './actualLocationResolver';
import type {
  FabricRoll,
  FinishedGoodsBatch,
  InventoryItem,
  WarehouseSite,
} from '../types';
import { formatQty } from '../utils/formatters';

export interface DirectoryWarehouseMeta {
  warehouseIds: string[];
  warehouseSummary: string;
  rackSummary: string;
  searchTokens: string[];
}

function resolvePool(warehouses?: readonly WarehouseSite[]): {
  hasExplicit: boolean;
  pool: readonly WarehouseSite[];
  defaultWhId: string;
} {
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
    if (site) tokens.push(site.name, site.code);
    else tokens.push(getWarehouseNameById(id, pool));
  }
  return tokens;
}

export function resolveKainWarehouseMeta(params: {
  activeRolls: readonly FabricRoll[];
  inTransitRolls: readonly FabricRoll[];
  trackedRolls: readonly FabricRoll[];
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
    for (const roll of params.trackedRolls) {
      whIdSet.add(resolveEntityWarehouseId(roll.warehouseId, pool));
    }
  }
  if (whIdSet.size === 0) whIdSet.add(defaultWhId);

  const warehouseIds = Array.from(whIdSet);
  const activeEntries = Array.from(byWh.entries());
  const transitCount = params.inTransitRolls.length;

  let warehouseSummary: string;
  if (activeEntries.length > 1) {
    const parts = activeEntries.map(
      ([id, info]) => `${getWarehouseNameById(id, pool)}: ${info.count} Roll (${formatQty(info.yards, 'yd')})`,
    );
    if (transitCount > 0) parts.push(`Transit: ${transitCount} Roll`);
    warehouseSummary = parts.join(' • ');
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

export function resolveFgWarehouseMeta(params: {
  batch: FinishedGoodsBatch;
  baseRackSummary: string;
  warehouses?: readonly WarehouseSite[];
}): DirectoryWarehouseMeta {
  const { hasExplicit, pool } = resolvePool(params.warehouses);
  const whId = resolveEntityWarehouseId(params.batch.warehouseId, pool);
  const whName = getWarehouseNameById(whId, pool);
  const isTransit = params.batch.status === 'in_transit_warehouse';
  const targetWhId =
    isTransit && params.batch.transitTargetWarehouseId
      ? resolveEntityWarehouseId(params.batch.transitTargetWarehouseId, pool)
      : undefined;

  const warehouseIds = targetWhId && targetWhId !== whId ? [whId, targetWhId] : [whId];
  const warehouseSummary = targetWhId
    ? `${whName} -> ${getWarehouseNameById(targetWhId, pool)}`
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

export function resolveAccessoryWarehouseMeta(params: {
  inv: InventoryItem;
  rack: string;
  warehouses?: readonly WarehouseSite[];
}): DirectoryWarehouseMeta {
  const { hasExplicit, pool, defaultWhId } = resolvePool(params.warehouses);
  const stockMap = normalizeInventoryStockByWarehouse(params.inv, defaultWhId);
  const positive = Object.entries(stockMap)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => [resolveEntityWarehouseId(id, pool), qty] as const);

  const merged = new Map<string, number>();
  for (const [id, qty] of positive) {
    merged.set(id, (merged.get(id) ?? 0) + qty);
  }
  const entries = Array.from(merged.entries());
  const warehouseIds = entries.length > 0 ? entries.map(([id]) => id) : [defaultWhId];
  const inTransit = Math.min(
    Math.max(0, params.inv.currentStock),
    Math.max(0, params.inv.inTransitQty ?? 0),
  );

  let warehouseSummary: string;
  if (entries.length > 1 || inTransit > 0) {
    const parts = entries.map(
      ([id, qty]) => `${getWarehouseNameById(id, pool)}: ${formatQty(qty, params.inv.unit)}`,
    );
    if (inTransit > 0) parts.push(`Transit: ${formatQty(inTransit, params.inv.unit)}`);
    warehouseSummary = parts.length > 0 ? parts.join(' • ') : getWarehouseNameById(defaultWhId, pool);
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
}): DirectoryWarehouseMeta {
  const { hasExplicit, pool, defaultWhId } = resolvePool(params.warehouses);
  const pcsByWh = new Map<string, number>();
  for (const batch of params.readyFgBatches) {
    const whId = resolveEntityWarehouseId(batch.warehouseId, pool);
    pcsByWh.set(whId, (pcsByWh.get(whId) ?? 0) + batch.inStockPcs);
  }
  const entries = Array.from(pcsByWh.entries()).filter(([, pcs]) => pcs > 0);
  const warehouseIds = entries.length > 0 ? entries.map(([id]) => id) : [defaultWhId];
  const warehouseSummary =
    entries.length > 1
      ? entries.map(([id, pcs]) => `${getWarehouseNameById(id, pool)}: ${formatQty(pcs, 'Pcs')}`).join(' • ')
      : getWarehouseNameById(warehouseIds[0], pool);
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
