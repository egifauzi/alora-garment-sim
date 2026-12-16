import {
  resolveDefaultWarehouseId,
  resolveEntityWarehouseId,
} from '../data/seedWarehouses';
import type {
  ActionResult,
  FabricRoll,
  ProductionSpk,
  UserProfile,
  UserRole,
  WarehouseSite,
  WarehouseTransferAssetKind,
  WarehouseTransferMode,
} from '../types';
import { hasRoleCapability } from '../utils/formatters';

export type WarehouseAssetKind = WarehouseTransferAssetKind | 'production_floor';

function siteSupportsAssetKind(site: WarehouseSite, assetKind: WarehouseAssetKind): boolean {
  if (assetKind === 'fabric_roll') return site.supportsRawFabric;
  if (assetKind === 'fg_batch') return site.supportsFinishedGoods;
  if (assetKind === 'accessory') return site.supportsAccessories;
  return site.supportsProductionFloor;
}

export function isWarehouseUnrestrictedActor(
  actor: UserProfile | null | undefined,
): boolean {
  if (!actor) return false;
  if (actor.role === 'owner' || hasRoleCapability(actor, 'owner')) return true;
  return !actor.assignedWarehouseIds || actor.assignedWarehouseIds.length === 0;
}

export function resolveActorAllowedWarehouseIds(
  actor: UserProfile | null | undefined,
  warehouses: readonly WarehouseSite[],
): string[] | null {
  if (!actor) return [];
  if (isWarehouseUnrestrictedActor(actor)) return null;
  const assigned = new Set(actor.assignedWarehouseIds ?? []);
  const seen = new Set<string>();
  const allowed: string[] = [];
  for (const site of warehouses) {
    if (site.isActive && assigned.has(site.id) && !seen.has(site.id)) {
      seen.add(site.id);
      allowed.push(site.id);
    }
  }
  return allowed;
}

export function filterWarehousesForActor(
  actor: UserProfile | null | undefined,
  warehouses: readonly WarehouseSite[],
): WarehouseSite[] {
  const allowed = resolveActorAllowedWarehouseIds(actor, warehouses);
  if (allowed === null) {
    return warehouses.filter((w) => w.isActive);
  }
  const allowedSet = new Set(allowed);
  return warehouses.filter((w) => w.isActive && allowedSet.has(w.id));
}

export function canActorAccessWarehouse(
  actor: UserProfile | null | undefined,
  warehouseId: string | undefined,
  warehouses: readonly WarehouseSite[],
): boolean {
  if (!actor) return false;
  const allowed = resolveActorAllowedWarehouseIds(actor, warehouses);
  if (allowed === null) return true;
  const normalizedId = resolveEntityWarehouseId(warehouseId, warehouses);
  return allowed.includes(normalizedId);
}

function formatWarehouseLabel(id: string, warehouses: readonly WarehouseSite[]): string {
  const site = warehouses.find((w) => w.id === id);
  return site ? `${site.name} (${site.code})` : id;
}

export function validateActorWarehouseAccess(
  actor: UserProfile | null | undefined,
  warehouseId: string | undefined,
  warehouses: readonly WarehouseSite[],
  actionLabel?: string,
): ActionResult<true> {
  if (!actor) {
    return { ok: false, message: 'Sesi pengguna tidak valid untuk akses gudang.' };
  }
  if (canActorAccessWarehouse(actor, warehouseId, warehouses)) {
    return { ok: true, message: 'OK', data: true };
  }
  const targetId = resolveEntityWarehouseId(warehouseId, warehouses);
  const targetLabel = formatWarehouseLabel(targetId, warehouses);
  const allowedIds = resolveActorAllowedWarehouseIds(actor, warehouses) ?? [];
  const scopeText =
    allowedIds.length > 0
      ? allowedIds.map((id) => formatWarehouseLabel(id, warehouses)).join(', ')
      : 'tidak ada gudang aktif yang ditugaskan';
  const prefix = actionLabel?.trim() ? `${actionLabel.trim()} di ` : 'Akses ';
  return {
    ok: false,
    message: `${prefix}${targetLabel} ditolak: akun Anda dibatasi hanya untuk gudang ${scopeText}.`,
  };
}

export function validateTransferActorScope(
  actor: UserProfile | null | undefined,
  fromWarehouseId: string,
  toWarehouseId: string,
  mode: 'create' | 'receive' | 'cancel',
  warehouses: readonly WarehouseSite[],
  transferMode?: WarehouseTransferMode,
): ActionResult<true> {
  if (mode === 'receive') {
    return validateActorWarehouseAccess(
      actor,
      toWarehouseId,
      warehouses,
      'Penerimaan transfer di gudang',
    );
  }
  if (mode === 'cancel') {
    return validateActorWarehouseAccess(
      actor,
      fromWarehouseId,
      warehouses,
      'Pembatalan transfer dari gudang',
    );
  }
  const originAccess = validateActorWarehouseAccess(
    actor,
    fromWarehouseId,
    warehouses,
    'Pengiriman transfer dari gudang',
  );
  if (!originAccess.ok) return originAccess;
  if (transferMode === 'instant') {
    return validateActorWarehouseAccess(
      actor,
      toWarehouseId,
      warehouses,
      'Transfer langsung ke gudang tujuan',
    );
  }
  return { ok: true, message: 'OK', data: true };
}

export function resolveActorScopedDefaultWarehouseId(
  actor: UserProfile | null | undefined,
  warehouses: readonly WarehouseSite[],
  options?: { allowAllWhenUnset?: boolean; assetKind?: WarehouseAssetKind },
): string {
  const scoped = filterWarehousesForActor(actor, warehouses);
  const candidates = options?.assetKind
    ? scoped.filter((w) => siteSupportsAssetKind(w, options.assetKind!))
    : scoped;
  const preferred = actor?.defaultWarehouseId?.trim();
  if (preferred && candidates.some((w) => w.id === preferred)) {
    return preferred;
  }
  if (options?.allowAllWhenUnset && isWarehouseUnrestrictedActor(actor)) {
    return 'ALL';
  }
  if (candidates.length > 0) {
    return candidates.find((w) => w.isDefault)?.id ?? candidates[0].id;
  }
  if (options?.allowAllWhenUnset) {
    return 'ALL';
  }
  return resolveDefaultWarehouseId(warehouses);
}

export function reconcileAssignedAndDefaultWarehouse(params: {
  role: UserRole;
  assignedWarehouseIds?: string[];
  defaultWarehouseId?: string;
  warehouses: readonly WarehouseSite[];
}): { assignedWarehouseIds: string[]; defaultWarehouseId?: string } {
  const validIds = new Set(params.warehouses.map((w) => w.id));
  const assignedWarehouseIds = Array.from(
    new Set(
      (params.assignedWarehouseIds ?? [])
        .map((id) => id.trim())
        .filter((id) => validIds.has(id)),
    ),
  );
  let defaultWarehouseId = params.defaultWarehouseId?.trim() || undefined;
  if (defaultWarehouseId && !validIds.has(defaultWarehouseId)) {
    defaultWarehouseId = undefined;
  }
  if (assignedWarehouseIds.length > 0 && params.role !== 'owner') {
    if (!defaultWarehouseId || !assignedWarehouseIds.includes(defaultWarehouseId)) {
      defaultWarehouseId = assignedWarehouseIds[0];
    }
  }
  return {
    assignedWarehouseIds,
    ...(defaultWarehouseId ? { defaultWarehouseId } : {}),
  };
}

export function validateSpkActorWarehouseAccess(
  actor: UserProfile | null | undefined,
  spk: Pick<ProductionSpk, 'spkCode' | 'warehouseId'>,
  warehouses: readonly WarehouseSite[],
  actionLabel?: string,
  targetWarehouseId?: string,
): ActionResult<true> {
  const spkWhId = resolveEntityWarehouseId(spk.warehouseId, warehouses);
  const spkAccess = validateActorWarehouseAccess(
    actor,
    spkWhId,
    warehouses,
    actionLabel ?? `Proses ${spk.spkCode}`,
  );
  if (!spkAccess.ok) return spkAccess;
  if (targetWarehouseId) {
    const targetWhId = resolveEntityWarehouseId(targetWarehouseId, warehouses);
    if (targetWhId !== spkWhId) {
      return validateActorWarehouseAccess(
        actor,
        targetWhId,
        warehouses,
        actionLabel ?? `Proses ${spk.spkCode}`,
      );
    }
  }
  return { ok: true, message: 'OK', data: true };
}

export function validateRollOrSpkActorAccess(
  actor: UserProfile | null | undefined,
  warehouses: readonly WarehouseSite[],
  params: {
    roll?: Pick<FabricRoll, 'qrCode' | 'warehouseId'>;
    spk?: Pick<ProductionSpk, 'spkCode' | 'warehouseId'>;
    actionLabel?: string;
  },
): ActionResult<true> {
  if (params.spk) {
    const spkWhId = resolveEntityWarehouseId(params.spk.warehouseId, warehouses);
    const spkRes = validateActorWarehouseAccess(
      actor,
      spkWhId,
      warehouses,
      params.actionLabel ?? `Proses ${params.spk.spkCode}`,
    );
    if (!spkRes.ok) return spkRes;
  }
  if (params.roll) {
    const rollWhId = resolveEntityWarehouseId(params.roll.warehouseId, warehouses);
    const rollRes = validateActorWarehouseAccess(
      actor,
      rollWhId,
      warehouses,
      params.actionLabel ?? `Proses roll ${params.roll.qrCode}`,
    );
    if (!rollRes.ok) return rollRes;
  }
  return { ok: true, message: 'OK', data: true };
}
