import type {
  DirectoryCategory,
  DirectoryStockStatus,
  WarehouseDirectoryItem,
} from '../../domain/warehouseDirectoryEngine';

export interface DirectoryCountSummary {
  warehouseScopedTotal: number;
  warehouseScopedLowStock: number;
  categoryScopedTotal: number;
  categoryScopedLowStock: number;
  warehouseCounts: Map<string, number>;
  categoryTabs: Array<{ id: DirectoryCategory; label: string; count: number }>;
  statusTabs: Array<{ id: DirectoryStockStatus; label: string; count: number }>;
}

export function computeWarehouseDirectoryCounts(
  allItems: readonly WarehouseDirectoryItem[],
  params: { multiWh: boolean; warehouseId: string; category: DirectoryCategory },
): DirectoryCountSummary {
  const warehouseCounts = new Map<string, number>();
  for (const item of allItems) {
    if (!item.isPrimaryEntity || item.isArchivedDepleted) continue;
    for (const whId of item.warehouseIds) {
      warehouseCounts.set(whId, (warehouseCounts.get(whId) ?? 0) + 1);
    }
  }

  const warehouseScoped =
    params.multiWh && params.warehouseId !== 'all'
      ? allItems.filter((item) => item.warehouseIds.includes(params.warehouseId))
      : allItems;

  let allPrimaryActive = 0;
  let kain = 0;
  let rollKain = 0;
  let barangJadi = 0;
  let aksesoris = 0;
  let model = 0;
  let warehouseScopedLowStock = 0;

  for (const item of warehouseScoped) {
    if (item.isArchivedDepleted) continue;
    if (item.isPrimaryEntity) {
      allPrimaryActive += 1;
      if (item.isLowStock) warehouseScopedLowStock += 1;
    }
    if (item.category === 'kain') kain += 1;
    else if (item.category === 'roll_kain') rollKain += 1;
    else if (item.category === 'barang_jadi') barangJadi += 1;
    else if (item.category === 'aksesoris') aksesoris += 1;
    else model += 1;
  }

  const categoryScopedAll =
    params.category === 'all'
      ? warehouseScoped.filter((item) => item.isPrimaryEntity)
      : warehouseScoped.filter((item) => item.category === params.category);

  let statusAll = 0;
  let statusSafe = 0;
  let statusLow = 0;
  let statusHabis = 0;
  for (const item of categoryScopedAll) {
    if (item.stockStatus === 'habis') statusHabis += 1;
    if (item.isArchivedDepleted) continue;
    statusAll += 1;
    if (item.stockStatus === 'aman') statusSafe += 1;
    if (item.isLowStock) statusLow += 1;
  }

  return {
    warehouseScopedTotal: allPrimaryActive,
    warehouseScopedLowStock,
    categoryScopedTotal: statusAll,
    categoryScopedLowStock: statusLow,
    warehouseCounts,
    categoryTabs: [
      { id: 'all', label: 'Semua', count: allPrimaryActive },
      { id: 'kain', label: 'Kain & Motif', count: kain },
      { id: 'roll_kain', label: 'Roll Kain', count: rollKain },
      { id: 'barang_jadi', label: 'Barang Jadi', count: barangJadi },
      { id: 'aksesoris', label: 'Aksesoris & Part', count: aksesoris },
      { id: 'model', label: 'Model', count: model },
    ],
    statusTabs: [
      { id: 'all', label: 'Semua status', count: statusAll },
      { id: 'aman', label: 'Persediaan aman', count: statusSafe },
      { id: 'minimum', label: 'Stok Menipis', count: statusLow },
      { id: 'habis', label: 'Habis', count: statusHabis },
    ],
  };
}
