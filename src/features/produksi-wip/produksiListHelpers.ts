import type { AloraSelectOption } from '../../components/shared';
import type { FabricMotif, MasterModel, ProductionSpk, SpkMotifItem } from '../../types';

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
  spkMotifs?: readonly SpkMotifItem[];
  fabricMotifs?: readonly FabricMotif[];
  emptyLabel: string;
  includeModelInLabel?: boolean;
}): AloraSelectOption[] {
  const { spks, models, spkMotifs, fabricMotifs, emptyLabel, includeModelInLabel = true } = params;
  return [
    { value: '', label: emptyLabel },
    ...spks.map((s) => {
      const mdl = models?.find((m) => m.id === s.modelId);
      const firstSm = spkMotifs?.find((sm) => sm.spkId === s.id);
      const firstMotif = firstSm ? fabricMotifs?.find((fm) => fm.id === firstSm.motifId) : undefined;
      const label =
        includeModelInLabel && (mdl?.modelName || s.modelId)
          ? `${s.spkCode} — ${mdl?.modelName ?? s.modelId}`
          : s.spkCode;
      return {
        value: s.id,
        label,
        sublabel: mdl?.category,
        thumbnailSrc: mdl?.samplePhotoUrl || firstMotif?.photoUrl,
        thumbnailAlt: mdl?.modelName || firstMotif?.motifName || s.spkCode,
        thumbnailColorHint: firstMotif?.colorVariant ?? mdl?.category,
        thumbnailInitials: mdl?.modelCode ?? firstMotif?.motifCode ?? s.spkCode,
        showThumbnail: true,
      };
    }),
  ];
}

export function resolveButtoningAnchorElement(
  doc: Pick<Document, 'getElementById'>,
): HTMLElement | null {
  return (
    doc.getElementById('alora-buttoning-panel') ??
    doc.getElementById('alora-buttoning-tracking')
  );
}
