import type { DirectoryCategory, DirectoryStockStatus } from '../../domain/warehouseDirectoryTypes';
import type { NavIntent } from '../../types';

const CATEGORY_VALUES: readonly string[] = ['all', 'kain', 'roll_kain', 'barang_jadi', 'aksesoris', 'model'];
const STATUS_VALUES: readonly string[] = ['all', 'aman', 'minimum', 'habis'];

export function parseDirectoryCategory(raw: string | undefined): DirectoryCategory {
  return raw && CATEGORY_VALUES.includes(raw) ? (raw as DirectoryCategory) : 'all';
}

export function parseDirectoryStockStatus(raw: string | undefined): DirectoryStockStatus {
  return raw && STATUS_VALUES.includes(raw) ? (raw as DirectoryStockStatus) : 'all';
}

export interface ResolvedDirectoryIntent {
  category: DirectoryCategory;
  stockStatus: DirectoryStockStatus;
  warehouseId?: string;
}

export function resolveDirectoryIntent(
  intent: (NavIntent & { tab?: string }) | null | undefined,
): ResolvedDirectoryIntent | null {
  if (!intent || intent.tab !== 'dashboard' || intent.focusSection !== 'inventory_directory') return null;
  return {
    category: parseDirectoryCategory(intent.directoryCategory ?? intent.subTab),
    stockStatus: parseDirectoryStockStatus(intent.directoryStockStatus ?? intent.statusFilter),
    ...(intent.directoryWarehouseId?.trim() ? { warehouseId: intent.directoryWarehouseId.trim() } : {}),
  };
}
