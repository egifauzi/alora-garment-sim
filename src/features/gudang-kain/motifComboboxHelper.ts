import type { FabricMotif, FabricRoll, FabricType } from '../../types';
import { getActiveMotifYards } from './fabricUiHelpers';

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

export function buildMotifComboboxGroups(params: {
  fabricTypes: FabricType[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  selectedFabricTypeId: string;
  query: string;
}): MotifComboboxBuildResult {
  const typeMap = new Map(params.fabricTypes.map((ft) => [ft.id, ft]));
  const normalizedQuery = params.query.trim().toLowerCase();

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
            (!params.selectedFabricTypeId || item.fabricTypeId === params.selectedFabricTypeId)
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
