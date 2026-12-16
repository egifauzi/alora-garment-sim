import {
  DEFAULT_WAREHOUSE_ID,
  SECONDARY_WAREHOUSE_ID,
  type ActionResult,
  type InventoryItem,
  type WarehouseSite,
  type WarehouseTransferAssetKind,
} from '../types';

const SEED_WAREHOUSE_ISO = '2026-11-01T08:00:00+07:00';

export const SEED_WAREHOUSES: WarehouseSite[] = [
  {
    id: DEFAULT_WAREHOUSE_ID,
    code: 'WH-BP',
    name: 'Bojong Parang',
    address: 'Bojong Parang, Tasikmalaya, Jawa Barat',
    isDefault: true,
    isActive: true,
    supportsRawFabric: true,
    supportsFinishedGoods: true,
    supportsAccessories: true,
    supportsProductionFloor: true,
    createdAt: SEED_WAREHOUSE_ISO,
    updatedAt: SEED_WAREHOUSE_ISO,
  },
  {
    id: SECONDARY_WAREHOUSE_ID,
    code: 'WH-SMB',
    name: 'Sambong',
    address: 'Sambong, Tasikmalaya, Jawa Barat',
    isDefault: false,
    isActive: true,
    supportsRawFabric: true,
    supportsFinishedGoods: true,
    supportsAccessories: true,
    supportsProductionFloor: false,
    createdAt: SEED_WAREHOUSE_ISO,
    updatedAt: SEED_WAREHOUSE_ISO,
  },
];

export function resolveDefaultWarehouseId(warehouses?: readonly WarehouseSite[]): string {
  if (!warehouses || warehouses.length === 0) return DEFAULT_WAREHOUSE_ID;
  const activeDefault = warehouses.find((w) => w.isDefault && w.isActive);
  if (activeDefault) return activeDefault.id;
  const anyDefault = warehouses.find((w) => w.isDefault);
  if (anyDefault) return anyDefault.id;
  const firstActive = warehouses.find((w) => w.isActive);
  if (firstActive) return firstActive.id;
  return warehouses[0]?.id ?? DEFAULT_WAREHOUSE_ID;
}

export function resolveEntityWarehouseId(
  warehouseId: string | undefined,
  warehouses?: readonly WarehouseSite[],
): string {
  const trimmed = warehouseId?.trim();
  if (trimmed) {
    if (!warehouses || warehouses.length === 0) return trimmed;
    if (warehouses.some((w) => w.id === trimmed)) return trimmed;
  }
  return resolveDefaultWarehouseId(warehouses);
}

export function getWarehouseNameById(
  warehouseId: string | undefined,
  warehouses?: readonly WarehouseSite[],
): string {
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const resolvedId = resolveEntityWarehouseId(warehouseId, pool);
  return pool.find((w) => w.id === resolvedId)?.name ?? resolvedId;
}

export function cleanDecimalQty(value: number): number {
  if (!Number.isFinite(value) || Math.abs(value) <= 1e-9) return 0;
  const rounded = Math.round(value * 1e6) / 1e6;
  return Math.abs(rounded) <= 1e-9 ? 0 : rounded;
}

const ASSET_KIND_CAPABILITY_LABELS: Record<WarehouseTransferAssetKind | 'production_floor', string> = {
  fabric_roll: 'kain mentah',
  fg_batch: 'barang jadi',
  accessory: 'aksesoris & sparepart',
  production_floor: 'lantai produksi / SPK',
};

export function validateWarehouseForAsset(
  warehouses: readonly WarehouseSite[],
  warehouseId: string | undefined,
  assetKind: WarehouseTransferAssetKind | 'production_floor',
  options?: { allowFallbackToDefault?: boolean; fallbackWarehouseId?: string },
): ActionResult<WarehouseSite> {
  const trimmed = warehouseId?.trim();
  if (!trimmed && options?.allowFallbackToDefault === false) {
    return { ok: false, message: 'Lokasi gudang wajib dipilih.' };
  }
  const targetId =
    trimmed || options?.fallbackWarehouseId?.trim() || resolveDefaultWarehouseId(warehouses);
  const site = warehouses.find((w) => w.id === targetId);
  if (!site) {
    return { ok: false, message: `Lokasi gudang "${targetId}" tidak ditemukan.` };
  }
  if (!site.isActive) {
    return {
      ok: false,
      message: `Gudang ${site.name} berstatus nonaktif dan tidak dapat digunakan untuk mutasi.`,
    };
  }
  const supports =
    assetKind === 'fabric_roll'
      ? site.supportsRawFabric
      : assetKind === 'fg_batch'
        ? site.supportsFinishedGoods
        : assetKind === 'accessory'
          ? site.supportsAccessories
          : site.supportsProductionFloor;
  if (!supports) {
    return {
      ok: false,
      message: `Gudang ${site.name} tidak mendukung aktivitas ${ASSET_KIND_CAPABILITY_LABELS[assetKind]}.`,
    };
  }
  return { ok: true, message: 'OK', data: site };
}

/**
 * Produces a clean non-negative per-warehouse availability map for an accessory/sparepart SKU
 * whose sum satisfies `sum(available) + inTransit === item.currentStock`.
 */
export function normalizeInventoryStockByWarehouse(
  item: Pick<InventoryItem, 'currentStock' | 'stockByWarehouse' | 'inTransitQty'>,
  defaultWhId: string = DEFAULT_WAREHOUSE_ID,
): Record<string, number> {
  const cleanDefault = defaultWhId.trim() || DEFAULT_WAREHOUSE_ID;
  const totalStock = Number.isFinite(item.currentStock) ? cleanDecimalQty(Math.max(0, item.currentStock)) : 0;
  const inTransit = Math.min(
    totalStock,
    Number.isFinite(item.inTransitQty) ? cleanDecimalQty(Math.max(0, item.inTransitQty ?? 0)) : 0,
  );
  const targetAvailable = cleanDecimalQty(Math.max(0, totalStock - inTransit));

  const normalized: Record<string, number> = {};
  if (item.stockByWarehouse && typeof item.stockByWarehouse === 'object') {
    for (const [whId, rawQty] of Object.entries(item.stockByWarehouse)) {
      const key = whId.trim();
      if (!key) continue;
      const qty = typeof rawQty === 'number' && Number.isFinite(rawQty) ? cleanDecimalQty(Math.max(0, rawQty)) : 0;
      if (qty > 0) normalized[key] = cleanDecimalQty((normalized[key] ?? 0) + qty);
    }
  }

  let currentSum = cleanDecimalQty(Object.values(normalized).reduce((s, v) => s + v, 0));
  const diff = cleanDecimalQty(targetAvailable - currentSum);

  if (Math.abs(diff) <= 1e-9) {
    if (Object.keys(normalized).length === 0) {
      normalized[cleanDefault] = 0;
    }
    return normalized;
  }

  if (diff > 0) {
    normalized[cleanDefault] = cleanDecimalQty((normalized[cleanDefault] ?? 0) + diff);
    return normalized;
  }

  let excess = cleanDecimalQty(currentSum - targetAvailable);
  const orderedKeys = [
    ...(cleanDefault in normalized ? [cleanDefault] : []),
    ...Object.keys(normalized).filter((k) => k !== cleanDefault),
  ];
  for (const key of orderedKeys) {
    if (excess <= 1e-9) break;
    const take = Math.min(normalized[key], excess);
    normalized[key] = cleanDecimalQty(Math.max(0, normalized[key] - take));
    excess = cleanDecimalQty(excess - take);
    if (normalized[key] <= 1e-9) {
      delete normalized[key];
    }
  }
  currentSum = cleanDecimalQty(Object.values(normalized).reduce((s, v) => s + v, 0));
  if (Object.keys(normalized).length === 0 && currentSum <= 1e-9) {
    normalized[cleanDefault] = 0;
  }
  return normalized;
}
