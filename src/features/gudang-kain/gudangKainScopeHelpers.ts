import { resolveEntityWarehouseId } from '../../data/seedWarehouses';
import {
  isRollAwaitingReturPickup,
  isRollAwaitingSjRetur,
  isRollPendingWarehouseScanIn,
  isRollUsableForSpk,
} from '../../domain/spkRollAndQuarantineMetrics';
import {
  filterWarehousesForActor,
  resolveActorScopedDefaultWarehouseId,
} from '../../domain/warehouseAccessGuards';
import type {
  FabricMotif,
  FabricRoll,
  FabricRollStatus,
  MinStockAlert,
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
  WarehouseSite,
} from '../../types';

const ACTIVE_WH_ROLL = new Set<FabricRollStatus>([
  'in_stock',
  'pending_scan_in',
  'menunggu_kembali_rak',
  'ditahan_meja_gelar',
  'in_transit_warehouse',
]);

export function resolveGudangKainWarehouseSelection(params: {
  currentSelectedId: string;
  currentUser: UserProfile | null;
  warehouses: readonly WarehouseSite[];
  actorChanged: boolean;
}): string {
  const { currentSelectedId, currentUser, warehouses, actorChanged } = params;
  const scopedDefault = resolveActorScopedDefaultWarehouseId(currentUser, warehouses, {
    allowAllWhenUnset: true,
    assetKind: 'fabric_roll',
  });
  if (actorChanged) return scopedDefault;
  const allowed = filterWarehousesForActor(currentUser, warehouses).filter(
    (w) => w.isActive && w.supportsRawFabric,
  );
  if (currentSelectedId === 'ALL') {
    return scopedDefault === 'ALL' || allowed.length > 1 ? 'ALL' : scopedDefault;
  }
  if (allowed.some((w) => w.id === currentSelectedId)) {
    return currentSelectedId;
  }
  return scopedDefault;
}

export interface GudangKainScopedStatsResult {
  warehouseRollCounts: Record<string, number>;
  totalActiveWarehouseRolls: number;
  stats: {
    inStockCount: number;
    inStockYards: number;
    pendingCount: number;
    pendingYards: number;
    returnFromGelarCount: number;
    karantinaCount: number;
    karantinaYards: number;
    pickupReturCount: number;
    pickupReturYards: number;
    kainAlertCount: number;
    spkShortageRolls: number;
    scopedRawFabricRp: number;
  };
}

export function computeGudangKainScopedStats(params: {
  warehouses: readonly WarehouseSite[];
  fabricMotifs: readonly FabricMotif[];
  fabricRolls: readonly FabricRoll[];
  spks: readonly ProductionSpk[];
  spkMotifs: readonly SpkMotifItem[];
  minStockAlerts: readonly MinStockAlert[];
  selectedWarehouseId: string;
  valuationRawFabricRp: number;
}): GudangKainScopedStatsResult {
  const {
    warehouses,
    fabricMotifs,
    fabricRolls,
    spks,
    spkMotifs,
    minStockAlerts,
    selectedWarehouseId,
    valuationRawFabricRp,
  } = params;

  const counts: Record<string, number> = {};
  let totalActive = 0;
  for (const r of fabricRolls) {
    if (ACTIVE_WH_ROLL.has(r.status)) {
      const whId = resolveEntityWarehouseId(r.warehouseId, warehouses);
      counts[whId] = (counts[whId] ?? 0) + 1;
      totalActive += 1;
    }
  }

  const scoped =
    selectedWarehouseId === 'ALL'
      ? fabricRolls
      : fabricRolls.filter(
          (r) =>
            resolveEntityWarehouseId(r.warehouseId, warehouses) === selectedWarehouseId ||
            r.transitTargetWarehouseId === selectedWarehouseId,
        );

  const inStock = scoped.filter((r) => r.status === 'in_stock');
  const pending = scoped.filter(isRollPendingWarehouseScanIn);
  const karantina = scoped.filter(isRollAwaitingSjRetur);
  const pickupRetur = scoped.filter(isRollAwaitingReturPickup);

  const activeSpkIds = new Set(
    spks
      .filter(
        (s) =>
          s.status !== 'completed' &&
          s.status !== 'cancelled' &&
          (selectedWarehouseId === 'ALL' ||
            resolveEntityWarehouseId(s.warehouseId, warehouses) === selectedWarehouseId),
      )
      .map((s) => s.id),
  );

  const spkShortageRolls = spkMotifs.reduce((sum, sm) => {
    if (!activeSpkIds.has(sm.spkId)) return sum;
    const issued = fabricRolls.filter(
      (r) => r.spkId === sm.spkId && r.motifId === sm.motifId && isRollUsableForSpk(r),
    ).length;
    return sum + Math.max(0, sm.targetRolls - issued);
  }, 0);

  const scopedRawFabricRp =
    selectedWarehouseId === 'ALL'
      ? valuationRawFabricRp
      : scoped
          .filter(
            (r) =>
              ACTIVE_WH_ROLL.has(r.status) &&
              resolveEntityWarehouseId(r.warehouseId, warehouses) === selectedWarehouseId,
          )
          .reduce((s, r) => s + r.yardInitial * r.pricePerYardRp, 0);

  let kainAlertCount = minStockAlerts.filter((a) => a.source === 'kain').length;
  if (selectedWarehouseId !== 'ALL') {
    const scopedMotifIds = new Set(scoped.map((r) => r.motifId));
    kainAlertCount = fabricMotifs.filter((motif) => {
      if (!motif.isActive || !scopedMotifIds.has(motif.id)) return false;
      const yards = scoped
        .filter(
          (r) =>
            r.motifId === motif.id &&
            (r.status === 'in_stock' ||
              r.status === 'pending_scan_in' ||
              r.status === 'in_transit_warehouse'),
        )
        .reduce((s, r) => s + r.yardInitial, 0);
      return yards < motif.minStockYards;
    }).length;
  }

  return {
    warehouseRollCounts: counts,
    totalActiveWarehouseRolls: totalActive,
    stats: {
      inStockCount: inStock.length,
      inStockYards: inStock.reduce((s, r) => s + r.yardInitial, 0),
      pendingCount: pending.length,
      pendingYards: pending.reduce(
        (s, r) => s + Math.max(0, r.yardInitial - r.yardUsedInSpk - r.yardReturned),
        0,
      ),
      returnFromGelarCount: pending.filter((r) => r.status === 'menunggu_kembali_rak').length,
      karantinaCount: karantina.length,
      karantinaYards: karantina.reduce((s, r) => s + r.yardReturned, 0),
      pickupReturCount: pickupRetur.length,
      pickupReturYards: pickupRetur.reduce((s, r) => s + r.yardReturned, 0),
      kainAlertCount,
      spkShortageRolls,
      scopedRawFabricRp,
    },
  };
}
