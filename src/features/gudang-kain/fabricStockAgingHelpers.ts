import { getFabricAgingMeta, isRollEligibleForAgingHighlight } from '../../domain/fabricAgingHelper';
import type { FabricRoll } from '../../types';

export type FabricAgeFilter = 'ALL' | 'GTE_30' | 'GTE_60';
export type FabricAgeSort = 'terbaru' | 'terlama';

export const FABRIC_AGE_FILTER_OPTIONS: ReadonlyArray<{ value: FabricAgeFilter; label: string }> = [
  { value: 'ALL', label: 'Semua Umur' },
  { value: 'GTE_30', label: '≥ 30 hari' },
  { value: 'GTE_60', label: '≥ 60 hari' },
];

export const FABRIC_AGE_SORT_OPTIONS: ReadonlyArray<{ value: FabricAgeSort; label: string }> = [
  { value: 'terbaru', label: 'Terbaru' },
  { value: 'terlama', label: 'Terlama di Gudang' },
];

/** Filter umur hanya berlaku untuk roll yang masih aktif di gudang (sama dengan penanda umur kain). */
export function matchesFabricAgeFilter(roll: FabricRoll, filter: FabricAgeFilter, now: Date = new Date()): boolean {
  if (filter === 'ALL') return true;
  const meta = getFabricAgingMeta(roll, now);
  if (!meta.isHighlighted) return false;
  return filter === 'GTE_60' ? meta.ageDays >= 60 : meta.ageDays >= 30;
}

/** `terbaru` mempertahankan urutan masuk terbaru dulu; `terlama` menaruh roll aktif tertua di atas. */
export function sortRollsByFabricAge(
  rolls: readonly FabricRoll[],
  sort: FabricAgeSort,
  now: Date = new Date(),
): FabricRoll[] {
  if (sort === 'terbaru') return [...rolls];
  return rolls
    .map((roll, index) => ({
      roll,
      index,
      active: isRollEligibleForAgingHighlight(roll.status),
      ageDays: getFabricAgingMeta(roll, now).ageDays,
    }))
    .sort((a, b) => Number(b.active) - Number(a.active) || (a.active ? b.ageDays - a.ageDays : 0) || a.index - b.index)
    .map((entry) => entry.roll);
}
