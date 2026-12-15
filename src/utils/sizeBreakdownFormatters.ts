import type { GarmentSize, SizeCutBreakdown } from '../types';

export const SIZED_GARMENT_SIZES: readonly GarmentSize[] = ['S', 'M', 'L', 'XL'];

function cleanSizeQty(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.floor(value);
}

export function hasSizedBreakdownValues(
  breakdown?: SizeCutBreakdown | null
): boolean {
  if (!breakdown) return false;
  return SIZED_GARMENT_SIZES.some((sz) => cleanSizeQty(breakdown[sz]) > 0);
}

export function hasAllSizeBreakdownValue(
  breakdown?: SizeCutBreakdown | null
): boolean {
  if (!breakdown) return false;
  return cleanSizeQty(breakdown.ALL) > 0;
}

export function formatCuttingSizeReference(
  breakdown?: SizeCutBreakdown | null
): string | null {
  if (!breakdown) return null;

  if (hasSizedBreakdownValues(breakdown)) {
    const parts = SIZED_GARMENT_SIZES.map((sz) => ({
      sz,
      qty: cleanSizeQty(breakdown[sz]),
    }))
      .filter((entry) => entry.qty > 0)
      .map((entry) => `${entry.sz} ${entry.qty}`);
    return parts.length > 0 ? parts.join(' • ') : null;
  }

  if (hasAllSizeBreakdownValue(breakdown)) {
    return `ALL ${cleanSizeQty(breakdown.ALL)}`;
  }

  return null;
}
