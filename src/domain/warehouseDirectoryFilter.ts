import type { InventoryCategory } from '../types';
import {
  ACCESSORY_CATEGORY_LABELS,
  DEFAULT_DIRECTORY_FILTER_STATE,
  DEFAULT_SUPPLIER_PLACEHOLDER,
  DIRECTORY_CATEGORY_ORDER,
  DYNAMIC_POSITION_ZONES,
  POSITION_ZONE_LABELS,
  PRIMARY_POSITION_ZONES,
  type DirectoryCategory,
  type DirectoryLabeledOption,
  type DirectoryPositionZone,
  type DirectorySortBy,
  type WarehouseDirectoryFilterOptions,
  type WarehouseDirectoryFilterState,
  type WarehouseDirectoryItem,
} from './warehouseDirectoryTypes';

export type LegacyOrExtendedDirectoryFilter = Pick<
  WarehouseDirectoryFilterState,
  'category' | 'stockStatus' | 'query'
> &
  Partial<WarehouseDirectoryFilterState>;

export function createDefaultDirectoryFilterState(
  overrides?: Partial<WarehouseDirectoryFilterState>,
): WarehouseDirectoryFilterState {
  return { ...DEFAULT_DIRECTORY_FILTER_STATE, ...overrides };
}

function isMissingSupplier(summary: string): boolean {
  const trimmed = summary.trim();
  return !trimmed || trimmed === '-' || trimmed === DEFAULT_SUPPLIER_PLACEHOLDER;
}

function lowStockRank(item: WarehouseDirectoryItem): number {
  if (item.isArchivedDepleted) return 3;
  if (item.stockStatus === 'habis') return 0;
  if (item.isLowStock) return 1;
  return 2;
}

export function sortWarehouseDirectoryItems(
  items: readonly WarehouseDirectoryItem[],
  sortBy: DirectorySortBy,
): WarehouseDirectoryItem[] {
  const sorted = [...items];
  sorted.sort((a, b) => {
    switch (sortBy) {
      case 'newest':
        return (
          b.sortUpdatedMs - a.sortUpdatedMs ||
          a.name.localeCompare(b.name, 'id', { numeric: true })
        );
      case 'oldest_aging': {
        if (a.agingDays === null && b.agingDays !== null) return 1;
        if (a.agingDays !== null && b.agingDays === null) return -1;
        if (a.agingDays !== null && b.agingDays !== null && a.agingDays !== b.agingDays) {
          return b.agingDays - a.agingDays;
        }
        return (
          a.sortUpdatedMs - b.sortUpdatedMs ||
          a.name.localeCompare(b.name, 'id', { numeric: true })
        );
      }
      case 'location_asc':
        return (
          a.rackSummary.localeCompare(b.rackSummary, 'id', { numeric: true }) ||
          a.name.localeCompare(b.name, 'id', { numeric: true })
        );
      case 'supplier_asc': {
        const aMissing = isMissingSupplier(a.supplierSummary);
        const bMissing = isMissingSupplier(b.supplierSummary);
        if (aMissing && !bMissing) return 1;
        if (!aMissing && bMissing) return -1;
        return (
          a.supplierSummary.localeCompare(b.supplierSummary, 'id') ||
          a.name.localeCompare(b.name, 'id', { numeric: true })
        );
      }
      case 'low_stock_first':
        return (
          lowStockRank(a) - lowStockRank(b) ||
          a.name.localeCompare(b.name, 'id', { numeric: true })
        );
      case 'qty_asc':
        return (
          a.sortQty - b.sortQty ||
          a.name.localeCompare(b.name, 'id', { numeric: true })
        );
      case 'qty_desc':
        return (
          b.sortQty - a.sortQty ||
          a.name.localeCompare(b.name, 'id', { numeric: true })
        );
      case 'name_asc':
        return (
          a.name.localeCompare(b.name, 'id', { numeric: true }) ||
          a.code.localeCompare(b.code, 'id', { numeric: true })
        );
      case 'category':
        return (
          DIRECTORY_CATEGORY_ORDER[a.category] - DIRECTORY_CATEGORY_ORDER[b.category] ||
          a.name.localeCompare(b.name, 'id', { numeric: true })
        );
    }
  });
  return sorted;
}

export function filterWarehouseDirectoryItems(
  items: readonly WarehouseDirectoryItem[],
  params: LegacyOrExtendedDirectoryFilter,
): WarehouseDirectoryItem[] {
  const state: WarehouseDirectoryFilterState = {
    ...DEFAULT_DIRECTORY_FILTER_STATE,
    ...params,
    warehouseId: params.warehouseId ?? 'all',
  };
  const tokens = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hasQuery = tokens.length > 0;
  const whFilter = state.warehouseId.trim();
  const applyWarehouse = Boolean(whFilter && whFilter.toLowerCase() !== 'all');
  const rackFilter = state.rackCode.trim().toUpperCase();
  const applyRack = Boolean(rackFilter && rackFilter !== 'ALL');
  const wantsArchived =
    hasQuery ||
    state.stockStatus === 'habis' ||
    state.positionZone === 'terkirim' ||
    state.positionZone === 'terpakai_spk' ||
    Boolean(state.includeArchived);

  const matched = items.filter((item) => {
    if (state.category === 'all' && !hasQuery && !state.includeSecondary && !item.isPrimaryEntity) {
      return false;
    }
    if (state.category !== 'all' && item.category !== state.category) return false;
    if (!wantsArchived && item.isArchivedDepleted) return false;
    if (state.stockStatus === 'minimum' && !item.isLowStock) return false;
    if (state.stockStatus === 'habis' && item.stockStatus !== 'habis') return false;
    if (state.stockStatus === 'aman' && item.stockStatus !== 'aman') return false;
    if (applyWarehouse && !item.warehouseIds.includes(whFilter)) return false;
    if (state.positionZone !== 'all' && !item.positionZones.includes(state.positionZone)) {
      return false;
    }
    if (applyRack && !item.rackCodes.some((code) => code.toUpperCase() === rackFilter)) {
      return false;
    }
    if (state.supplier !== 'all') {
      if (state.supplier === DEFAULT_SUPPLIER_PLACEHOLDER) {
        if (item.suppliers.length > 0) return false;
      } else if (!item.suppliers.includes(state.supplier)) {
        return false;
      }
    }
    if (state.agingTier !== 'all' && item.agingTier !== state.agingTier) return false;
    if (state.fabricTypeId !== 'all' && item.fabricTypeId !== state.fabricTypeId) return false;
    if (state.accessoryCategory !== 'all' && item.accessoryCategory !== state.accessoryCategory) {
      return false;
    }
    if (hasQuery && !tokens.every((token) => item.searchText.includes(token))) return false;
    return true;
  });

  return params.sortBy ? sortWarehouseDirectoryItems(matched, params.sortBy) : matched;
}

export function collectDirectoryFilterOptions(
  items: readonly WarehouseDirectoryItem[],
  params: { multiWh: boolean; warehouseId: string; category: DirectoryCategory },
): WarehouseDirectoryFilterOptions {
  const warehouseScoped =
    params.multiWh && params.warehouseId !== 'all'
      ? items.filter((item) => item.warehouseIds.includes(params.warehouseId))
      : items;
  const fullScope =
    params.category === 'all'
      ? warehouseScoped.filter((item) => item.isPrimaryEntity)
      : warehouseScoped.filter((item) => item.category === params.category);
  const activeScope = fullScope.filter((item) => !item.isArchivedDepleted);

  const supplierCounts = new Map<string, number>();
  let unrecordedSupplierCount = 0;
  const rackCounts = new Map<string, number>();
  const fabricTypeCounts = new Map<string, { label: string; count: number }>();
  const activeZoneCounts = new Map<DirectoryPositionZone, number>();
  const fullZoneCounts = new Map<DirectoryPositionZone, number>();
  const accessoryCounts = new Map<InventoryCategory, number>();

  for (const item of fullScope) {
    for (const zone of item.positionZones) {
      fullZoneCounts.set(zone, (fullZoneCounts.get(zone) ?? 0) + 1);
    }
  }
  for (const item of activeScope) {
    if (item.suppliers.length === 0) {
      unrecordedSupplierCount += 1;
    } else {
      for (const sup of item.suppliers) {
        supplierCounts.set(sup, (supplierCounts.get(sup) ?? 0) + 1);
      }
    }
    for (const code of item.rackCodes) {
      rackCounts.set(code, (rackCounts.get(code) ?? 0) + 1);
    }
    if (item.fabricTypeId) {
      const prev = fabricTypeCounts.get(item.fabricTypeId);
      fabricTypeCounts.set(item.fabricTypeId, {
        label: item.fabricTypeName ?? item.fabricTypeId,
        count: (prev?.count ?? 0) + 1,
      });
    }
    for (const zone of item.positionZones) {
      activeZoneCounts.set(zone, (activeZoneCounts.get(zone) ?? 0) + 1);
    }
    if (item.accessoryCategory) {
      accessoryCounts.set(item.accessoryCategory, (accessoryCounts.get(item.accessoryCategory) ?? 0) + 1);
    }
  }

  const suppliers: DirectoryLabeledOption<string>[] = Array.from(supplierCounts.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'id'))
    .map(([value, count]) => ({ value, label: value, count }));
  if (unrecordedSupplierCount > 0) {
    suppliers.push({
      value: DEFAULT_SUPPLIER_PLACEHOLDER,
      label: DEFAULT_SUPPLIER_PLACEHOLDER,
      count: unrecordedSupplierCount,
    });
  }

  const racks: DirectoryLabeledOption<string>[] = Array.from(rackCounts.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'id', { numeric: true }))
    .map(([value, count]) => ({ value, label: value, count }));

  const fabricTypes: DirectoryLabeledOption<string>[] = Array.from(fabricTypeCounts.entries())
    .sort(([, a], [, b]) => a.label.localeCompare(b.label, 'id'))
    .map(([value, info]) => ({ value, label: info.label, count: info.count }));

  const zoneCount = (zone: DirectoryPositionZone): number =>
    zone === 'terkirim' || zone === 'terpakai_spk'
      ? fullZoneCounts.get(zone) ?? 0
      : activeZoneCounts.get(zone) ?? 0;

  const positions: DirectoryLabeledOption<DirectoryPositionZone>[] = [
    ...PRIMARY_POSITION_ZONES.map((zone) => ({
      value: zone,
      label: POSITION_ZONE_LABELS[zone],
      count: zoneCount(zone),
    })),
    ...DYNAMIC_POSITION_ZONES.map((zone) => ({
      value: zone,
      label: POSITION_ZONE_LABELS[zone],
      count: zoneCount(zone),
    })).filter((opt) => opt.count > 0),
  ];

  const allAccKeys: InventoryCategory[] = ['aksesoris', 'sparepart', 'kemasan'];
  const accessoryCategories: DirectoryLabeledOption<InventoryCategory>[] = allAccKeys
    .map((key) => ({
      value: key,
      label: ACCESSORY_CATEGORY_LABELS[key],
      count: accessoryCounts.get(key) ?? 0,
    }))
    .filter((opt) => params.category === 'aksesoris' || opt.count > 0);

  return { suppliers, racks, fabricTypes, positions, accessoryCategories };
}

export function countActiveDirectoryFilters(
  filter: Pick<
    WarehouseDirectoryFilterState,
    | 'stockStatus'
    | 'positionZone'
    | 'rackCode'
    | 'supplier'
    | 'agingTier'
    | 'fabricTypeId'
    | 'accessoryCategory'
    | 'sortBy'
  >,
  options?: { excludeStockStatus?: boolean; excludeSort?: boolean },
): number {
  let count = 0;
  if (!options?.excludeStockStatus && filter.stockStatus !== 'all') count += 1;
  if (filter.positionZone !== 'all') count += 1;
  if (filter.rackCode !== 'all') count += 1;
  if (filter.supplier !== 'all') count += 1;
  if (filter.agingTier !== 'all') count += 1;
  if (filter.fabricTypeId !== 'all') count += 1;
  if (filter.accessoryCategory !== 'all') count += 1;
  if (!options?.excludeSort && filter.sortBy !== DEFAULT_DIRECTORY_FILTER_STATE.sortBy) count += 1;
  return count;
}
