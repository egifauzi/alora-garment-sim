import type { AloraSelectOption, ScannerSelectableItem } from '../../components/shared';
import { buildSpkPreviewSwatches } from '../../domain/richSelectOptions';
import type { FabricMotif, FabricRoll, MasterModel, ProductionSpk, SpkMotifItem } from '../../types';
import { formatQty } from '../../utils/formatters';
import { padRollNum } from '../gudang-kain/fabricUiHelpers';
import { detectOverTargetScanOut } from '../gudang-kain/spkScanOutHelper';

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
  excludeCancelled?: boolean;
}): AloraSelectOption[] {
  const {
    spks,
    models,
    spkMotifs,
    fabricMotifs,
    emptyLabel,
    includeModelInLabel = true,
    excludeCancelled = true,
  } = params;
  const visibleSpks = excludeCancelled ? spks.filter((s) => s.status !== 'cancelled') : spks;
  return [
    { value: '', label: emptyLabel },
    ...visibleSpks.map((s) => {
      const mdl = models?.find((m) => m.id === s.modelId);
      const motifMap = fabricMotifs ? new Map(fabricMotifs.map((fm) => [fm.id, fm])) : undefined;
      const motifSwatches =
        spkMotifs && motifMap
          ? buildSpkPreviewSwatches({ spkId: s.id, spkMotifs, motifMap })
          : [];
      const firstSm = spkMotifs?.find((sm) => sm.spkId === s.id);
      const firstMotif = firstSm ? motifMap?.get(firstSm.motifId) : undefined;
      const label =
        includeModelInLabel && (mdl?.modelName || s.modelId)
          ? `${s.spkCode} — ${mdl?.modelName ?? s.modelId}`
          : s.spkCode;
      const motifNames = motifSwatches
        .map((sw) => (sw.colorVariant ? `${sw.name} (${sw.colorVariant})` : sw.name))
        .join(' • ');
      return {
        value: s.id,
        entityKind: 'spk' as const,
        label,
        sublabel: motifNames || mdl?.category,
        badge: s.isUrgent
          ? (motifSwatches.length > 0 ? `Urgent • ${motifSwatches.length} Motif` : 'Urgent')
          : (motifSwatches.length > 0 ? `${motifSwatches.length} Motif` : undefined),
        thumbnailSrc: mdl?.samplePhotoUrl || firstMotif?.photoUrl,
        thumbnailAlt: mdl?.modelName || firstMotif?.motifName || s.spkCode,
        thumbnailColorHint: mdl?.category ?? firstMotif?.colorVariant,
        thumbnailInitials: mdl?.modelCode ?? s.spkCode,
        showThumbnail: true,
        motifSwatches: motifSwatches.length > 0 ? motifSwatches : undefined,
        searchKeywords: [s.spkCode, mdl?.modelCode ?? '', mdl?.modelName ?? '', mdl?.category ?? '', s.isUrgent ? 'urgent po khusus prioritas' : '', s.notes ?? ''].join(' '),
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

export function buildGelarRedirectOptionsByMotif(params: {
  activeSpkId: string;
  eligibleRolls: readonly FabricRoll[];
  spks: readonly ProductionSpk[];
  spkMotifs: readonly SpkMotifItem[];
  models: readonly MasterModel[];
  fabricMotifs: readonly FabricMotif[];
}): Map<string, AloraSelectOption[]> {
  const map = new Map<string, AloraSelectOption[]>();
  for (const roll of params.eligibleRolls) {
    if (map.has(roll.motifId)) continue;
    const candidates = params.spks.filter(
      (s) =>
        s.id !== params.activeSpkId &&
        s.status !== 'completed' &&
        s.status !== 'cancelled' &&
        params.spkMotifs.some((sm) => sm.spkId === s.id && sm.motifId === roll.motifId)
    );
    map.set(
      roll.motifId,
      buildSpkThumbnailOptions({
        spks: candidates,
        models: params.models,
        spkMotifs: params.spkMotifs,
        fabricMotifs: params.fabricMotifs,
        emptyLabel:
          candidates.length > 0
            ? '-- Pilih SPK Tujuan --'
            : '-- Tidak ada SPK lain bermotif sama --',
        includeModelInLabel: true,
      })
    );
  }
  return map;
}

export function computeGelarRedirectOverTargetMap(params: {
  entries: ReadonlyArray<{ rollId: string; disposition: string; targetSpkId: string }>;
  rollMap: ReadonlyMap<string, FabricRoll>;
  spkMotifs: readonly SpkMotifItem[];
  fabricRolls: readonly FabricRoll[];
  fabricMotifs: readonly FabricMotif[];
}): Map<string, string> {
  const result = new Map<string, string>();
  const byTarget = new Map<string, string[]>();
  for (const e of params.entries) {
    if (e.disposition !== 'redirect_to_spk' || !e.targetSpkId) continue;
    const roll = params.rollMap.get(e.rollId);
    if (!roll) continue;
    byTarget.set(e.targetSpkId, [...(byTarget.get(e.targetSpkId) ?? []), roll.qrCode]);
  }
  for (const [targetSpkId, qrs] of byTarget.entries()) {
    const over = detectOverTargetScanOut({
      spkId: targetSpkId,
      qrCodes: qrs,
      spkMotifs: params.spkMotifs,
      fabricRolls: params.fabricRolls,
      fabricMotifs: params.fabricMotifs,
    });
    if (over.length === 0) continue;
    const summary = over.map((d) => `${d.motifName} (+${d.overBy} roll)`).join(', ');
    for (const e of params.entries) {
      if (e.disposition === 'redirect_to_spk' && e.targetSpkId === targetSpkId) {
        result.set(e.rollId, summary);
      }
    }
  }
  return result;
}

export function buildGelarSelectableScannerItems(
  rolls: readonly FabricRoll[],
  motifMap: ReadonlyMap<string, FabricMotif>
): ScannerSelectableItem[] {
  return rolls.map((roll) => {
    const motif = motifMap.get(roll.motifId);
    return {
      qrCode: roll.qrCode,
      title: `${motif?.motifName ?? roll.motifId} (${padRollNum(roll.rollNumber)})`,
      subtitle: `${motif?.motifCode ?? roll.motifId} • ${motif?.colorVariant ?? 'Standar'}`,
      metaRight: formatQty(roll.yardInitial, 'Yd'),
      thumbnailSrc: motif?.photoUrl,
      thumbnailAlt: motif?.motifName,
      thumbnailColorHint: motif?.colorVariant,
      showThumbnail: true,
    };
  });
}
