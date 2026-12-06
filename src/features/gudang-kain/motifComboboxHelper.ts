import type { FabricMotif, FabricRoll, FabricType } from '../../types';
import { getActiveMotifYards } from './fabricUiHelpers';

export const MOTIF_COMBOBOX_PAGE_STEP = 60;

export interface MotifComboboxItem {
  id: string;
  motifCode: string;
  motifName: string;
  colorVariant: string;
  fabricTypeId: string;
  fabricTypeCode: string;
  fabricTypeName: string;
  photoUrl: string;
  activeRollCount: number;
}

export interface MotifComboboxGroup {
  fabricTypeId: string;
  fabricTypeCode: string;
  fabricTypeName: string;
  isSelectedType: boolean;
  items: MotifComboboxItem[];
}

export interface MotifComboboxBuildResult {
  groups: MotifComboboxGroup[];
  flatItems: MotifComboboxItem[];
  exactMatch: MotifComboboxItem | null;
}

export interface SlicedMotifComboboxGroup extends MotifComboboxGroup {
  totalGroupCount: number;
}

export interface SlicedMotifComboboxResult {
  visibleGroups: SlicedMotifComboboxGroup[];
  visibleFlatItems: MotifComboboxItem[];
  shownCount: number;
  totalCount: number;
  hasMore: boolean;
}

export interface MotifComboboxState {
  visibleLimit: number;
}

export type MotifComboboxAction =
  | { type: 'query' }
  | { type: 'close' }
  | { type: 'load_more' };

export interface MotifPopoverPos {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function reduceMotifComboboxState(
  state: MotifComboboxState,
  action: MotifComboboxAction,
): MotifComboboxState {
  if (action.type === 'load_more') {
    return { visibleLimit: state.visibleLimit + MOTIF_COMBOBOX_PAGE_STEP };
  }
  return { visibleLimit: MOTIF_COMBOBOX_PAGE_STEP };
}

export function sliceMotifComboboxGroups(
  groups: readonly MotifComboboxGroup[],
  limit: number,
): SlicedMotifComboboxResult {
  const safeLimit = Math.max(0, limit);
  const totalCount = groups.reduce((sum, g) => sum + g.items.length, 0);
  let remaining = safeLimit;
  const visibleGroups: SlicedMotifComboboxGroup[] = [];
  const visibleFlatItems: MotifComboboxItem[] = [];

  for (const group of groups) {
    if (remaining <= 0) break;
    const slicedItems = group.items.slice(0, remaining);
    if (slicedItems.length > 0) {
      visibleGroups.push({
        ...group,
        items: slicedItems,
        totalGroupCount: group.items.length,
      });
      visibleFlatItems.push(...slicedItems);
      remaining -= slicedItems.length;
    }
  }

  return {
    visibleGroups,
    visibleFlatItems,
    shownCount: visibleFlatItems.length,
    totalCount,
    hasMore: visibleFlatItems.length < totalCount,
  };
}

export function findMatchedMotifItem(params: {
  flatItems: readonly MotifComboboxItem[];
  exactMatch: MotifComboboxItem | null;
  value: string;
  colorVariant: string;
  selectedFabricTypeId: string;
}): MotifComboboxItem | null {
  const cleanName = params.value.trim().toLowerCase();
  if (!cleanName) return null;
  const explicitColor = params.colorVariant.trim().toLowerCase();
  const targetColor = explicitColor || 'standar';
  const colorMatched =
    params.flatItems.find(
      (item) =>
        item.motifName.trim().toLowerCase() === cleanName &&
        item.fabricTypeId === params.selectedFabricTypeId &&
        item.colorVariant.trim().toLowerCase() === targetColor,
    ) ?? null;
  return explicitColor.length > 0 ? colorMatched : (colorMatched ?? params.exactMatch);
}

export function computeMotifPopoverPos(
  el: HTMLElement,
  hasFooter: boolean,
): MotifPopoverPos {
  const rect = el.getBoundingClientRect();
  const gap = 6;
  const spaceBelow = window.innerHeight - rect.bottom - 12;
  const spaceAbove = rect.top - 12;
  const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
  const targetMax = hasFooter ? 340 : 300;
  const maxHeight = Math.max(
    160,
    Math.min(targetMax, openUp ? spaceAbove - gap : spaceBelow - gap),
  );
  const width = Math.max(rect.width, Math.min(380, window.innerWidth - 24));
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
  const top = openUp ? Math.max(12, rect.top - gap - maxHeight) : rect.bottom + gap;
  return { top, left, width, maxHeight };
}

export function buildMotifComboboxGroups(params: {
  fabricTypes: FabricType[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  selectedFabricTypeId: string;
  query: string;
  colorVariant?: string;
}): MotifComboboxBuildResult {
  const typeMap = new Map(params.fabricTypes.map((ft) => [ft.id, ft]));
  const normalizedQuery = params.query.trim().toLowerCase();
  const trimmedColor = params.colorVariant?.trim().toLowerCase() ?? '';

  const allItems: MotifComboboxItem[] = params.fabricMotifs
    .filter((m) => m.isActive)
    .map((m) => {
      const fType = typeMap.get(m.fabricTypeId);
      const { rollCount } = getActiveMotifYards(m.id, params.fabricRolls);
      return {
        id: m.id,
        motifCode: m.motifCode,
        motifName: m.motifName,
        colorVariant: m.colorVariant || 'Standar',
        fabricTypeId: m.fabricTypeId,
        fabricTypeCode: fType?.code ?? 'KAIN',
        fabricTypeName: fType?.name ?? 'Jenis Bahan Lain',
        photoUrl: m.photoUrl,
        activeRollCount: rollCount,
      };
    });

  const exactMatch =
    normalizedQuery.length > 0
      ? allItems.find(
          (item) =>
            item.motifName.trim().toLowerCase() === normalizedQuery &&
            (!params.selectedFabricTypeId ||
              item.fabricTypeId === params.selectedFabricTypeId) &&
            (trimmedColor.length === 0 ||
              item.colorVariant.trim().toLowerCase() === trimmedColor),
        ) ?? null
      : null;

  const filtered = normalizedQuery
    ? allItems.filter((item) => {
        const haystack = [
          item.motifName,
          item.colorVariant,
          item.motifCode,
          item.fabricTypeCode,
          item.fabricTypeName,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(normalizedQuery);
      })
    : allItems;

  const byType = new Map<string, MotifComboboxGroup>();
  for (const item of filtered) {
    let group = byType.get(item.fabricTypeId);
    if (!group) {
      group = {
        fabricTypeId: item.fabricTypeId,
        fabricTypeCode: item.fabricTypeCode,
        fabricTypeName: item.fabricTypeName,
        isSelectedType: item.fabricTypeId === params.selectedFabricTypeId,
        items: [],
      };
      byType.set(item.fabricTypeId, group);
    }
    group.items.push(item);
  }

  const groups = Array.from(byType.values())
    .map((group) => ({
      ...group,
      items: [...group.items].sort((a, b) => {
        if (b.activeRollCount > 0 !== a.activeRollCount > 0) {
          return b.activeRollCount > 0 ? 1 : -1;
        }
        return a.motifName.localeCompare(b.motifName, 'id');
      }),
    }))
    .sort((a, b) => {
      if (a.isSelectedType !== b.isSelectedType) return a.isSelectedType ? -1 : 1;
      return a.fabricTypeName.localeCompare(b.fabricTypeName, 'id');
    });

  const flatItems = groups.flatMap((g) => g.items);
  return { groups, flatItems, exactMatch };
}
