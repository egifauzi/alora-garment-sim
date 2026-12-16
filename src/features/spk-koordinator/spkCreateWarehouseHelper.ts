import { resolveEntityWarehouseId, SEED_WAREHOUSES } from '../../data/seedWarehouses';
import {
  filterWarehousesForActor,
  resolveActorScopedDefaultWarehouseId,
} from '../../domain/warehouseAccessGuards';
import type {
  FabricMotif,
  FabricRoll,
  FabricType,
  UserProfile,
  WarehouseSite,
} from '../../types';
import type { MotifStockStat } from './SpkMotifRowsEditor';

export function resolveSpkProductionWarehouses(
  actor: UserProfile | null | undefined,
  warehouses?: readonly WarehouseSite[],
): WarehouseSite[] {
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  return filterWarehousesForActor(actor, pool).filter(
    (w) => w.isActive && w.supportsProductionFloor,
  );
}

export function resolveDefaultSpkProductionWarehouseId(
  actor: UserProfile | null | undefined,
  warehouses?: readonly WarehouseSite[],
): string {
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const prodSites = resolveSpkProductionWarehouses(actor, pool);
  return resolveActorScopedDefaultWarehouseId(actor, prodSites.length > 0 ? prodSites : pool, {
    allowAllWhenUnset: false,
    assetKind: 'production_floor',
  });
}

export function resolveSpkWarehouseCode(
  warehouseId: string | undefined,
  warehouses?: readonly WarehouseSite[],
): string {
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const resolvedId = resolveEntityWarehouseId(warehouseId, pool);
  return pool.find((w) => w.id === resolvedId)?.code ?? resolvedId;
}

export function formatSpkWarehouseCodeName(
  warehouseId: string | undefined,
  warehouses?: readonly WarehouseSite[],
): string {
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const resolvedId = resolveEntityWarehouseId(warehouseId, pool);
  const site = pool.find((w) => w.id === resolvedId);
  return site ? `${site.name} (${site.code})` : resolvedId;
}

export interface MotifWarehouseRollCount {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  inStockRolls: number;
  inStockYards: number;
}

export interface MotifWarehouseBreakdown {
  totalInStockRolls: number;
  totalInStockYards: number;
  perWarehouse: MotifWarehouseRollCount[];
  summaryText: string;
}

export function computePerWarehouseMotifRollBreakdown(params: {
  motifId: string;
  fabricRolls: readonly FabricRoll[];
  warehouses?: readonly WarehouseSite[];
}): MotifWarehouseBreakdown {
  const pool = params.warehouses && params.warehouses.length > 0 ? params.warehouses : SEED_WAREHOUSES;
  const rawSites = pool.filter((w) => w.isActive && w.supportsRawFabric);
  const inStockRolls = params.fabricRolls.filter(
    (r) => r.motifId === params.motifId && r.status === 'in_stock',
  );
  const perWarehouse: MotifWarehouseRollCount[] = rawSites.map((site) => {
    const siteRolls = inStockRolls.filter(
      (r) => resolveEntityWarehouseId(r.warehouseId, pool) === site.id,
    );
    return {
      warehouseId: site.id,
      warehouseCode: site.code,
      warehouseName: site.name,
      inStockRolls: siteRolls.length,
      inStockYards: siteRolls.reduce((s, r) => s + r.yardInitial, 0),
    };
  });
  const totalInStockRolls = inStockRolls.length;
  const totalInStockYards = inStockRolls.reduce((s, r) => s + r.yardInitial, 0);
  const branchText = perWarehouse.map((b) => `${b.warehouseName}: ${b.inStockRolls}`).join(' | ');
  const summaryText = `Total ${totalInStockRolls} roll${branchText ? ` • ${branchText}` : ''}`;
  return { totalInStockRolls, totalInStockYards, perWarehouse, summaryText };
}

export function buildSpkMotifStockStatsMap(params: {
  activeMotifs: readonly FabricMotif[];
  fabricRolls: readonly FabricRoll[];
  fabricTypes: readonly FabricType[];
}): Map<string, MotifStockStat> {
  const map = new Map<string, MotifStockStat>();
  for (const m of params.activeMotifs) {
    const rolls = params.fabricRolls.filter((r) => r.motifId === m.id);
    const inStock = rolls.filter((r) => r.status === 'in_stock');
    const pending = rolls.filter((r) => r.status === 'pending_scan_in');
    const ft = params.fabricTypes.find((f) => f.id === m.fabricTypeId);
    map.set(m.id, {
      inStockRolls: inStock.length,
      inStockYards: inStock.reduce((s, r) => s + r.yardInitial, 0),
      pendingRolls: pending.length,
      fabricName: ft?.name ?? m.fabricTypeId,
    });
  }
  return map;
}
