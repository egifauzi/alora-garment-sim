import type {
  DirectoryCategory,
  DirectoryStockStatus,
  WarehouseDirectoryItem,
} from '../../domain/warehouseDirectoryEngine';

export interface DirectoryCountSummary {
  warehouseScopedTotal: number;
  warehouseScopedLowStock: number;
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
    for (const whId of item.warehouseIds) {
      warehouseCounts.set(whId, (warehouseCounts.get(whId) ?? 0) + 1);
    }
  }

  const warehouseScoped =
    params.multiWh && params.warehouseId !== 'all'
      ? allItems.filter((item) => item.warehouseIds.includes(params.warehouseId))
      : allItems;

  let kain = 0;
  let barangJadi = 0;
  let aksesoris = 0;
  let model = 0;
  let warehouseScopedLowStock = 0;

  for (const item of warehouseScoped) {
    if (item.category === 'kain') kain += 1;
    else if (item.category === 'barang_jadi') barangJadi += 1;
    else if (item.category === 'aksesoris') aksesoris += 1;
    else model += 1;
    if (item.isLowStock) warehouseScopedLowStock += 1;
  }

  const categoryScoped =
    params.category === 'all'
      ? warehouseScoped
      : warehouseScoped.filter((item) => item.category === params.category);

  let statusLow = 0;
  let statusSafe = 0;
  for (const item of categoryScoped) {
    if (item.isLowStock) statusLow += 1;
    else statusSafe += 1;
  }

  return {
    warehouseScopedTotal: warehouseScoped.length,
    warehouseScopedLowStock,
    warehouseCounts,
    categoryTabs: [
      { id: 'all', label: 'Semua', count: warehouseScoped.length },
      { id: 'kain', label: 'Kain & Motif', count: kain },
      { id: 'barang_jadi', label: 'Barang Jadi', count: barangJadi },
      { id: 'aksesoris', label: 'Aksesoris & Part', count: aksesoris },
      { id: 'model', label: 'Model', count: model },
    ],
    statusTabs: [
      { id: 'all', label: 'Semua status', count: categoryScoped.length },
      { id: 'aman', label: 'Persediaan aman', count: statusSafe },
      { id: 'minimum', label: 'Stok minimum', count: statusLow },
    ],
  };
}
