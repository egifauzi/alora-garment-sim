import type { StagedScanValidation } from '../../components/shared';
import { resolveEntityWarehouseId, SEED_WAREHOUSES } from '../../data/seedWarehouses';
import {
  filterWarehousesForActor,
  resolveActorScopedDefaultWarehouseId,
} from '../../domain/warehouseAccessGuards';
import type {
  FabricMotif,
  FabricRoll,
  ProductionSpk,
  SuratJalanRetur,
  UserProfile,
  WarehouseSite,
} from '../../types';
import { validateFabricScanOutRoll } from './fabricUiHelpers';

export function resolveActorRawWarehouses(
  actor: UserProfile | null | undefined,
  warehouses: readonly WarehouseSite[],
): WarehouseSite[] {
  return filterWarehousesForActor(actor, warehouses).filter(
    (w) => w.isActive && w.supportsRawFabric,
  );
}

export function resolveDefaultFabricScanInWarehouseId(params: {
  warehouseFilter?: string;
  currentUser: UserProfile | null | undefined;
  warehouses: readonly WarehouseSite[];
}): string {
  const actorSites = resolveActorRawWarehouses(params.currentUser, params.warehouses);
  if (
    params.warehouseFilter &&
    params.warehouseFilter !== 'ALL' &&
    actorSites.some((w) => w.id === params.warehouseFilter)
  ) {
    return params.warehouseFilter;
  }
  return resolveActorScopedDefaultWarehouseId(params.currentUser, actorSites, {
    allowAllWhenUnset: false,
    assetKind: 'fabric_roll',
  });
}

export function filterRollsByWarehouseScope(
  rolls: readonly FabricRoll[],
  warehouseFilter: string | undefined,
  warehouses: readonly WarehouseSite[],
): FabricRoll[] {
  if (!warehouseFilter || warehouseFilter === 'ALL') return [...rolls];
  return rolls.filter(
    (r) => resolveEntityWarehouseId(r.warehouseId, warehouses) === warehouseFilter,
  );
}

export function filterSpksByWarehouseScope(
  spks: readonly ProductionSpk[],
  warehouseFilter: string | undefined,
  warehouses: readonly WarehouseSite[],
): ProductionSpk[] {
  if (!warehouseFilter || warehouseFilter === 'ALL') return [...spks];
  return spks.filter(
    (s) => resolveEntityWarehouseId(s.warehouseId, warehouses) === warehouseFilter,
  );
}

export function formatWarehouseCodeAndName(
  warehouseId: string | undefined,
  warehouses?: readonly WarehouseSite[],
): string {
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const resolvedId = resolveEntityWarehouseId(warehouseId, pool);
  const site = pool.find((w) => w.id === resolvedId);
  return site ? `${site.name} (${site.code})` : resolvedId;
}

export function resolveWarehouseCode(
  warehouseId: string | undefined,
  warehouses?: readonly WarehouseSite[],
): string {
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const resolvedId = resolveEntityWarehouseId(warehouseId, pool);
  return pool.find((w) => w.id === resolvedId)?.code ?? resolvedId;
}

export function validateFabricScanOutWithWarehouse(params: {
  qrCode: string;
  selectedSpk: ProductionSpk | null;
  allowedSpkMotifIds: ReadonlySet<string>;
  rollByQr: ReadonlyMap<string, FabricRoll>;
  motifMap: ReadonlyMap<string, FabricMotif>;
  spks: ProductionSpk[];
  suratJalanReturs: SuratJalanRetur[];
  knownCatalogQrs?: ReadonlySet<string>;
  warehouses: readonly WarehouseSite[];
}): StagedScanValidation {
  const base = validateFabricScanOutRoll(params);
  if (!base.valid || !params.selectedSpk) return base;
  const roll = params.rollByQr.get(params.qrCode);
  if (!roll) return base;
  const spkWhId = resolveEntityWarehouseId(params.selectedSpk.warehouseId, params.warehouses);
  const rollWhId = resolveEntityWarehouseId(roll.warehouseId, params.warehouses);
  if (spkWhId !== rollWhId) {
    return {
      valid: false,
      failureKind: 'wrong_item',
      errorMessage: `Roll ${roll.qrCode} berada di ${formatWarehouseCodeAndName(rollWhId, params.warehouses)}, bukan lokasi SPK (${formatWarehouseCodeAndName(spkWhId, params.warehouses)}).`,
    };
  }
  return base;
}
