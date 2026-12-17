import type { GarmentSize, SizeCutBreakdown } from '../types';

export const SIZED_GARMENT_SIZES: readonly GarmentSize[] = ['S', 'M', 'L', 'XL'];

function cleanSizeQty(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.floor(value);
}

export function formatGarmentSizeDisplay(size: GarmentSize | 'MIX' | string): string {
  if (size === 'ALL') return 'All Size';
  if (size === 'MIX') return 'MIX (Campur)';
  return size;
}

export function formatGarmentSizeOptionLabel(size: GarmentSize | 'MIX'): string {
  if (size === 'ALL') return 'All Size (1 Ukuran)';
  if (size === 'MIX') return 'MIX (Campur)';
  return `Size ${size}`;
}

export function hasSizedBreakdownValues(
  breakdown?: Partial<Record<GarmentSize, number>> | SizeCutBreakdown | null
): boolean {
  if (!breakdown) return false;
  return SIZED_GARMENT_SIZES.some((sz) => cleanSizeQty(breakdown[sz]) > 0);
}

export function hasAllSizeBreakdownValue(
  breakdown?: Partial<Record<GarmentSize, number>> | SizeCutBreakdown | null
): boolean {
  if (!breakdown) return false;
  return cleanSizeQty(breakdown.ALL) > 0;
}

export function isAllSizeOnlyBreakdown(
  breakdown?: Partial<Record<GarmentSize, number>> | SizeCutBreakdown | null
): boolean {
  return hasAllSizeBreakdownValue(breakdown) && !hasSizedBreakdownValues(breakdown);
}

export function hasMixedAllAndSizedBreakdown(
  breakdown?: Partial<Record<GarmentSize, number>> | SizeCutBreakdown | null
): boolean {
  return hasAllSizeBreakdownValue(breakdown) && hasSizedBreakdownValues(breakdown);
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
    return `All Size ${cleanSizeQty(breakdown.ALL)}`;
  }

  return null;
}
