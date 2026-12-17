import { resolveEntityWarehouseId } from '../../data/seedWarehouses';
import { isRollAwaitingReturPickup } from '../../domain/spkRollAndQuarantineMetrics';
import { filterWarehousesForActor } from '../../domain/warehouseAccessGuards';
import type { FabricRoll, NavTabId, UserProfile, WarehouseSite } from '../../types';

/** Jumlah roll cacat menunggu dijemput, hanya dari gudang yang boleh dilihat user ini. */
export function countScopedPickupRetur(
  fabricRolls: readonly FabricRoll[],
  currentUser: UserProfile | null,
  warehouses: readonly WarehouseSite[],
): number {
  const allowed = new Set(filterWarehousesForActor(currentUser, warehouses).map((w) => w.id));
  return fabricRolls.filter(
    (r) => isRollAwaitingReturPickup(r) && allowed.has(resolveEntityWarehouseId(r.warehouseId, warehouses)),
  ).length;
}

export interface TopNavBadgeInput {
  canSeeStockAlerts: boolean;
  allowedTabs: ReadonlySet<NavTabId>;
  fabricAlerts: number;
  accAlerts: number;
  /** Roll cacat yang masih di Ruang Produksi dan menunggu dijemput ke Rak Retur. */
  pickupReturCount?: number;
}

/** Angka merah pada tab menu atas: stok menipis kain/aksesoris + roll cacat menunggu dijemput. */
export function computeTopNavBadge(tabId: NavTabId, input: TopNavBadgeInput): number {
  if (!input.canSeeStockAlerts) return 0;
  const pickup = input.pickupReturCount ?? 0;
  const gudangKain = input.fabricAlerts + pickup;
  if (tabId === 'dashboard') {
    return (
      (input.allowedTabs.has('gudang_kain') ? gudangKain : 0) +
      (input.allowedTabs.has('aksesoris_sparepart') ? input.accAlerts : 0)
    );
  }
  if (tabId === 'gudang_kain') return gudangKain;
  if (tabId === 'aksesoris_sparepart') return input.accAlerts;
  return 0;
}
