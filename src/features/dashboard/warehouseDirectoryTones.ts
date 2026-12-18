import type { BadgeTone } from '../../components/shared';
import type {
  DirectoryItemCategory,
  WarehouseDirectoryItem,
} from '../../domain/warehouseDirectoryEngine';

export const CATEGORY_BADGE_TONE: Record<DirectoryItemCategory, BadgeTone> = {
  kain: 'navy',
  roll_kain: 'info',
  barang_jadi: 'success',
  aksesoris: 'gold',
  model: 'neutral',
};

const NEUTRAL_STATUS_LABELS: ReadonlySet<string> = new Set(['Terkirim', 'Terpakai SPK', 'Selesai Retur']);
const WARNING_STATUS_LABELS: ReadonlySet<string> = new Set(['Stok Menipis', 'Antre Scan Masuk']);

export function resolveDirectoryStatusTone(item: WarehouseDirectoryItem): BadgeTone {
  if (item.stockStatus === 'habis' || item.statusLabel === 'Habis') return 'danger';
  if (NEUTRAL_STATUS_LABELS.has(item.statusLabel)) return 'neutral';
  if (item.isLowStock || WARNING_STATUS_LABELS.has(item.statusLabel)) return 'warning';
  if (/retur/i.test(item.statusLabel)) return 'danger';
  return 'success';
}

export function resolveDirectoryAgingTone(item: WarehouseDirectoryItem): BadgeTone {
  if (item.agingTier === 'stale') return 'danger';
  if (item.agingTier === 'warning') return 'warning';
  return 'neutral';
}
