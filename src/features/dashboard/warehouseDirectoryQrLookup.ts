import type { WarehouseDirectoryItem } from '../../domain/warehouseDirectoryEngine';
import type { FinishedGoodsBatch, FinishedGoodsUnit } from '../../types';
import { normalizeQrPayload } from '../../utils/formatters';

function stripKnownPrefix(norm: string): string {
  if (norm.startsWith('ROLL')) return norm.slice(4).replace(/^-+/, '');
  if (norm.startsWith('FG')) return norm.slice(2).replace(/^-+/, '');
  return norm;
}

const MATCH_PRIORITY: Record<WarehouseDirectoryItem['category'], number> = {
  roll_kain: 0,
  barang_jadi: 1,
  aksesoris: 2,
  kain: 3,
  model: 4,
};

/**
 * Cari item direktori dari hasil scan QR. Mencocokkan kode roll / batch / SKU / motif,
 * termasuk QR unit polybag (diarahkan ke batch induknya) dan item arsip yang sudah habis.
 */
export function findDirectoryItemByQr(
  rawCode: string,
  items: readonly WarehouseDirectoryItem[],
  fgUnits: readonly FinishedGoodsUnit[],
  fgBatches: readonly FinishedGoodsBatch[],
): WarehouseDirectoryItem | null {
  const clean = normalizeQrPayload(rawCode);
  if (!clean) return null;
  const candidates = new Set<string>([clean, stripKnownPrefix(clean)]);
  const unit = fgUnits.find((u) => normalizeQrPayload(u.unitQr) === clean);
  if (unit) {
    const parent = fgBatches.find((b) => b.id === unit.batchId);
    if (parent) candidates.add(normalizeQrPayload(parent.batchQr));
  }
  const matches = items.filter((item) => {
    const code = normalizeQrPayload(item.code);
    return candidates.has(code) || candidates.has(stripKnownPrefix(code));
  });
  if (matches.length === 0) return null;
  return [...matches].sort((a, b) => MATCH_PRIORITY[a.category] - MATCH_PRIORITY[b.category])[0] ?? null;
}
