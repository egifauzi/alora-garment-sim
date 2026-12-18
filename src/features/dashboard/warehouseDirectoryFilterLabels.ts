import {
  ACCESSORY_CATEGORY_LABELS,
  DEFAULT_DIRECTORY_FILTER_STATE,
  DIRECTORY_SORT_OPTIONS,
  DIRECTORY_STATUS_LABELS,
  POSITION_ZONE_LABELS,
  type DirectoryStockStatus,
  type WarehouseDirectoryFilterOptions,
  type WarehouseDirectoryFilterState,
} from '../../domain/warehouseDirectoryTypes';
import type { FabricAgingTier } from '../../domain/fabricAgingHelper';

export const STOCK_STATUS_FILTER_OPTIONS: ReadonlyArray<{ value: DirectoryStockStatus; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'aman', label: DIRECTORY_STATUS_LABELS.safe },
  { value: 'minimum', label: DIRECTORY_STATUS_LABELS.low },
  { value: 'habis', label: DIRECTORY_STATUS_LABELS.depleted },
];

export const AGING_FILTER_OPTIONS: ReadonlyArray<{
  value: 'all' | FabricAgingTier;
  label: string;
  shortLabel: string;
}> = [
  { value: 'all', label: 'Semua umur', shortLabel: 'Semua umur' },
  { value: 'normal', label: 'Normal (< 30 hari)', shortLabel: 'Normal' },
  { value: 'warning', label: 'Mulai Lama (30–59 hari)', shortLabel: 'Mulai Lama' },
  { value: 'stale', label: 'Stok Lama (≥ 60 hari)', shortLabel: 'Stok Lama' },
];

export interface ActiveFilterChip {
  key: string;
  label: string;
  patch: Partial<WarehouseDirectoryFilterState>;
}

export function describeActiveDirectoryFilters(
  filter: WarehouseDirectoryFilterState,
  options: WarehouseDirectoryFilterOptions,
): ActiveFilterChip[] {
  const defaults = DEFAULT_DIRECTORY_FILTER_STATE;
  const chips: ActiveFilterChip[] = [];
  if (filter.stockStatus !== 'all') {
    const label = STOCK_STATUS_FILTER_OPTIONS.find((o) => o.value === filter.stockStatus)?.label ?? filter.stockStatus;
    chips.push({ key: 'stockStatus', label: `Status: ${label}`, patch: { stockStatus: 'all' } });
  }
  if (filter.positionZone !== 'all') {
    chips.push({
      key: 'positionZone',
      label: `Posisi: ${POSITION_ZONE_LABELS[filter.positionZone]}`,
      patch: { positionZone: 'all' },
    });
  }
  if (filter.rackCode !== 'all') {
    chips.push({ key: 'rackCode', label: `Rak: ${filter.rackCode}`, patch: { rackCode: 'all' } });
  }
  if (filter.supplier !== 'all') {
    chips.push({ key: 'supplier', label: `Supplier: ${filter.supplier}`, patch: { supplier: 'all' } });
  }
  if (filter.agingTier !== 'all') {
    const label = AGING_FILTER_OPTIONS.find((o) => o.value === filter.agingTier)?.shortLabel ?? filter.agingTier;
    chips.push({ key: 'agingTier', label: `Aging: ${label}`, patch: { agingTier: 'all' } });
  }
  if (filter.fabricTypeId !== 'all') {
    const label = options.fabricTypes.find((o) => o.value === filter.fabricTypeId)?.label ?? filter.fabricTypeId;
    chips.push({ key: 'fabricTypeId', label: `Bahan: ${label}`, patch: { fabricTypeId: 'all' } });
  }
  if (filter.accessoryCategory !== 'all') {
    chips.push({
      key: 'accessoryCategory',
      label: `Sub-kategori: ${ACCESSORY_CATEGORY_LABELS[filter.accessoryCategory]}`,
      patch: { accessoryCategory: 'all' },
    });
  }
  if (filter.sortBy !== defaults.sortBy) {
    const label = DIRECTORY_SORT_OPTIONS.find((o) => o.value === filter.sortBy)?.label ?? filter.sortBy;
    chips.push({ key: 'sortBy', label: `Urut: ${label}`, patch: { sortBy: defaults.sortBy } });
  }
  return chips;
}

export const DIRECTORY_FILTER_RESET_PATCH: Partial<WarehouseDirectoryFilterState> = {
  stockStatus: 'all',
  positionZone: 'all',
  rackCode: 'all',
  supplier: 'all',
  agingTier: 'all',
  fabricTypeId: 'all',
  accessoryCategory: 'all',
  sortBy: DEFAULT_DIRECTORY_FILTER_STATE.sortBy,
};
