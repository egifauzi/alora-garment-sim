import type { AloraSelectOption } from '../../components/shared';
import type { MasterModel, ProductionSpk } from '../../types';

export const PRODUKSI_LIST_PAGE_STEP = 25;

export interface ProduksiListState {
  query: string;
  visibleLimit: number;
}

export type ProduksiListAction =
  | { type: 'query'; query: string }
  | { type: 'load_more' }
  | { type: 'reset' };

export function createProduksiListState(initialQuery = ''): ProduksiListState {
  return {
    query: initialQuery,
    visibleLimit: PRODUKSI_LIST_PAGE_STEP,
  };
}

export function reduceProduksiListState(
  state: ProduksiListState,
  action: ProduksiListAction,
): ProduksiListState {
  switch (action.type) {
    case 'query':
      return {
        query: action.query,
        visibleLimit: PRODUKSI_LIST_PAGE_STEP,
      };
    case 'load_more':
      return {
        query: state.query,
        visibleLimit: state.visibleLimit + PRODUKSI_LIST_PAGE_STEP,
      };
    case 'reset':
      return {
        query: '',
        visibleLimit: PRODUKSI_LIST_PAGE_STEP,
      };
  }
}

export function matchesProduksiSearch(
  query: string,
  fields: ReadonlyArray<string | number | null | undefined>,
): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;
  const haystack = fields
    .filter((v): v is string | number => v !== null && v !== undefined && v !== '')
    .join(' ')
    .toLowerCase();
  return haystack.includes(trimmed);
}

export function buildSpkThumbnailOptions(params: {
  spks: readonly ProductionSpk[];
  models?: readonly MasterModel[];
  emptyLabel: string;
  includeModelInLabel?: boolean;
}): AloraSelectOption[] {
  const { spks, models, emptyLabel, includeModelInLabel = true } = params;
  return [
    { value: '', label: emptyLabel },
    ...spks.map((s) => {
      const mdl = models?.find((m) => m.id === s.modelId);
      const label =
        includeModelInLabel && (mdl?.modelName || s.modelId)
          ? `${s.spkCode} — ${mdl?.modelName ?? s.modelId}`
          : s.spkCode;
      return {
        value: s.id,
        label,
        sublabel: mdl?.category,
        thumbnailSrc: mdl?.samplePhotoUrl,
        thumbnailAlt: mdl?.modelName ?? s.spkCode,
        thumbnailColorHint: mdl?.category,
        thumbnailInitials: mdl?.modelCode ?? s.spkCode,
        showThumbnail: true,
      };
    }),
  ];
}
