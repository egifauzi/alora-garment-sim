import { isRollUsableForSpk } from '../../domain/spkRollAndQuarantineMetrics';
import type {
  FabricMotif,
  FabricRoll,
  GarmentSize,
  ProductionSpk,
  RemnantPermakStock,
  SizeCutBreakdown,
  SpkMotifItem,
} from '../../types';
import { formatQty } from '../../utils/formatters';
import {
  formatGarmentSizeDisplay,
  hasAllSizeBreakdownValue,
  hasSizedBreakdownValues,
  isAllSizeOnlyBreakdown,
  SIZED_GARMENT_SIZES,
} from '../../utils/sizeBreakdownFormatters';

export const CUTTING_SIZES: GarmentSize[] = ['ALL', 'S', 'M', 'L', 'XL'];
export type CuttingSizeMode = 'sized' | 'all_size';

export function resolveInitialCuttingSizeMode(breakdown?: SizeCutBreakdown | null): CuttingSizeMode {
  return isAllSizeOnlyBreakdown(breakdown) ? 'all_size' : 'sized';
}

export function buildInitialCuttingSizeModes(
  motifsInSpk: readonly SpkMotifItem[]
): Record<string, CuttingSizeMode> {
  const next: Record<string, CuttingSizeMode> = {};
  for (const sm of motifsInSpk) {
    next[sm.id] = resolveInitialCuttingSizeMode(sm.sizeCutBreakdown);
  }
  return next;
}

export function hasOppositeModeCuttingQty(
  draftSizes: SizeCutBreakdown,
  savedSizes: SizeCutBreakdown,
  nextMode: CuttingSizeMode
): boolean {
  if (nextMode === 'all_size') {
    return hasSizedBreakdownValues(draftSizes) || hasSizedBreakdownValues(savedSizes);
  }
  return hasAllSizeBreakdownValue(draftSizes) || hasAllSizeBreakdownValue(savedSizes);
}

export function clearOppositeModeSizes(
  sizes: SizeCutBreakdown,
  nextMode: CuttingSizeMode
): SizeCutBreakdown {
  if (nextMode === 'all_size') {
    return { ALL: sizes.ALL ?? 0, S: 0, M: 0, L: 0, XL: 0 };
  }
  return { ...sizes, ALL: 0 };
}

export function shouldAutoShowAllSizeColumn(
  breakdowns: readonly SizeCutBreakdown[]
): boolean {
  if (breakdowns.length === 0) return false;
  return breakdowns.some((b) => hasAllSizeBreakdownValue(b));
}

export function resolveVisibleCuttingSizes(
  breakdowns: readonly SizeCutBreakdown[],
  forceShowAll: boolean
): GarmentSize[] {
  if (forceShowAll || shouldAutoShowAllSizeColumn(breakdowns)) {
    return CUTTING_SIZES;
  }
  return [...SIZED_GARMENT_SIZES];
}

export const EMPTY_SIZE_BREAKDOWN: SizeCutBreakdown = {
  ALL: 0,
  S: 0,
  M: 0,
  L: 0,
  XL: 0,
};

export interface MotifMatrixDraft {
  sizes: SizeCutBreakdown;
  permakMetersAdded: number;
}

export function isCuttingMatrixLockedSpk(spk?: ProductionSpk): boolean {
  return Boolean(spk && (spk.status === 'completed' || spk.status === 'cancelled'));
}

export function isCuttingMotifRowLocked(
  spk: ProductionSpk | undefined,
  motifId: string,
  fabricRolls: readonly FabricRoll[]
): boolean {
  if (!spk) return false;
  if (isCuttingMatrixLockedSpk(spk)) return true;
  if (spk.status === 'ditunda_kain_cacat') {
    const hasUsable = fabricRolls.some(
      (r) => r.spkId === spk.id && r.motifId === motifId && isRollUsableForSpk(r)
    );
    return !hasUsable;
  }
  return false;
}

export function getCuttingMatrixLockNote(
  spk?: ProductionSpk,
  hasEditableMotif = false
): string | null {
  if (!spk) return null;
  if (spk.status === 'completed') {
    return 'SPK sudah selesai. Realisasi potong dikunci untuk menjaga keutuhan data.';
  }
  if (spk.status === 'cancelled') {
    return 'SPK telah dibatalkan. Realisasi potong dikunci dan tidak dapat diubah.';
  }
  if (spk.status === 'ditunda_kain_cacat') {
    return hasEditableMotif
      ? 'Sebagian roll SPK ini ditahan di rak retur karena cacat. Motif tanpa roll aktif dikunci, sedangkan motif dengan roll layak pakai tetap dapat dicatat.'
      : 'SPK sedang ditunda karena kain cacat dan belum ada roll layak pakai. Realisasi potong dikunci hingga roll pengganti tersedia.';
  }
  return null;
}

export function buildInitialCuttingDrafts(
  motifsInSpk: readonly SpkMotifItem[]
): Record<string, MotifMatrixDraft> {
  const next: Record<string, MotifMatrixDraft> = {};
  for (const sm of motifsInSpk) {
    next[sm.id] = { sizes: { ...sm.sizeCutBreakdown }, permakMetersAdded: 0 };
  }
  return next;
}

export function sumCutSizes(sizes: SizeCutBreakdown): number {
  return CUTTING_SIZES.reduce((acc, sz) => acc + (sizes[sz] ?? 0), 0);
}

export function isCuttingDraftDirty(
  draft: MotifMatrixDraft,
  savedMotif: Pick<SpkMotifItem, 'sizeCutBreakdown'>
): boolean {
  if (draft.permakMetersAdded > 0) return true;
  return CUTTING_SIZES.some(
    (sz) => (draft.sizes[sz] ?? 0) !== (savedMotif.sizeCutBreakdown[sz] ?? 0)
  );
}

export function formatSavedCuttingSummary(sizes: SizeCutBreakdown): string {
  const parts = CUTTING_SIZES.map((sz) => ({ sz, qty: sizes[sz] ?? 0 }))
    .filter((entry) => entry.qty > 0)
    .map((entry) => `${formatGarmentSizeDisplay(entry.sz)} ${entry.qty}`);
  return parts.length > 0 ? parts.join(' • ') : 'Belum ada hasil potong';
}

export function getMotifNetUsedYards(
  fabricRolls: readonly FabricRoll[],
  spkId: string | undefined,
  motifId: string
): number {
  if (!spkId) return 0;
  return fabricRolls
    .filter((r) => r.spkId === spkId && r.motifId === motifId && isRollUsableForSpk(r))
    .reduce((sum, r) => sum + Math.max(0, r.yardUsedInSpk), 0);
}

export function formatZeroYardCuttingWarning(totalDraftPcs: number): string {
  return `Belum ada roll kain motif ini yang di-Scan-Out ke Meja Gelar (0 Yard terpakai), namun hasil potong diisi ${totalDraftPcs} Pcs.`;
}

export function computeCuttingMatrixWarnings(params: {
  pendingConfirmMotif: SpkMotifItem | null;
  drafts: Record<string, MotifMatrixDraft>;
  fabricRolls: readonly FabricRoll[];
  activeSpk?: ProductionSpk;
  remnantPermakStocks?: readonly RemnantPermakStock[];
}): string[] {
  const { pendingConfirmMotif, drafts, fabricRolls, activeSpk, remnantPermakStocks } = params;
  if (!pendingConfirmMotif) return [];
  const draft = drafts[pendingConfirmMotif.id];
  const totalDraftPcs = draft ? sumCutSizes(draft.sizes) : 0;
  const prevTotal = sumCutSizes(pendingConfirmMotif.sizeCutBreakdown);
  const warnings: string[] = [];
  if (draft && draft.permakMetersAdded > 0 && remnantPermakStocks) {
    const currentPermak =
      remnantPermakStocks.find((r) => r.motifId === pendingConfirmMotif.motifId)?.balanceMeters ?? 0;
    if (currentPermak > 0) {
      const nextPermak = Math.round((currentPermak + draft.permakMetersAdded) * 100) / 100;
      warnings.push(
        `Saldo saat ini ${formatQty(currentPermak, 'm')} + tambah ${formatQty(draft.permakMetersAdded, 'm')} = ${formatQty(nextPermak, 'm')} (menambah saldo Cadangan Permak, bukan mengganti).`
      );
    }
  }
  if (prevTotal > 0 && totalDraftPcs < prevTotal) {
    warnings.push(
      `Total potong baru (${totalDraftPcs} Pcs) lebih kecil dari total tersimpan sebelumnya (${prevTotal} Pcs). Masukkan total kumulatif hasil potong, bukan hanya tambahan batch terbaru, agar data lama tidak tertimpa.`
    );
  }
  if (totalDraftPcs <= 0) return warnings;

  const netUsedYards = getMotifNetUsedYards(fabricRolls, activeSpk?.id, pendingConfirmMotif.motifId);

  if (netUsedYards > 0 && totalDraftPcs > netUsedYards * 3) {
    warnings.push(
      `Total potong (${totalDraftPcs} Pcs) jauh melampaui estimasi wajar kain terpakai (${formatQty(netUsedYards, 'Yard')}). Periksa kembali angka sebelum menyimpan.`
    );
  } else if (netUsedYards === 0) {
    warnings.push(formatZeroYardCuttingWarning(totalDraftPcs));
  }
  return warnings;
}

export function buildCuttingConfirmDetails(params: {
  pendingConfirmMotif: SpkMotifItem | null;
  drafts: Record<string, MotifMatrixDraft>;
  fabricMotifs: readonly FabricMotif[];
  remnantPermakStocks?: readonly RemnantPermakStock[];
}): Array<{ label: string; value: string }> {
  const { pendingConfirmMotif, drafts, fabricMotifs, remnantPermakStocks } = params;
  if (!pendingConfirmMotif) return [];
  const draft = drafts[pendingConfirmMotif.id];
  const motifName =
    fabricMotifs.find((m) => m.id === pendingConfirmMotif.motifId)?.motifName ??
    pendingConfirmMotif.motifId;
  const prev = sumCutSizes(pendingConfirmMotif.sizeCutBreakdown);
  const next = draft ? sumCutSizes(draft.sizes) : 0;
  const details: Array<{ label: string; value: string }> = [
    { label: 'Motif Kain', value: motifName },
    { label: 'Total Potong', value: `${next} Pcs` },
  ];
  if (prev > 0 && prev !== next) {
    details.push({ label: 'Perubahan Total', value: `${prev} Pcs -> ${next} Pcs` });
  }
  const addPermak = draft?.permakMetersAdded ?? 0;
  const currentPermak =
    remnantPermakStocks?.find((r) => r.motifId === pendingConfirmMotif.motifId)?.balanceMeters ?? 0;
  details.push({
    label: '+ Sisa Permak',
    value:
      addPermak > 0 && currentPermak > 0
        ? `${addPermak} Meter (saldo: ${formatQty(currentPermak, 'm')} -> ${formatQty(Math.round((currentPermak + addPermak) * 100) / 100, 'm')})`
        : `${addPermak} Meter`,
  });
  return details;
}

export function clampCleanCutQty(val: number): number {
  return Math.max(0, Math.floor(Number.isFinite(val) ? val : 0));
}

export function clampCleanPermakMeters(val: number): number {
  return Math.max(0, Number.isFinite(val) ? val : 0);
}

export function patchCuttingDraftSize(
  prev: Record<string, MotifMatrixDraft>,
  spkMotifId: string,
  size: GarmentSize,
  val: number
): Record<string, MotifMatrixDraft> {
  const cur = prev[spkMotifId] ?? { sizes: { ...EMPTY_SIZE_BREAKDOWN }, permakMetersAdded: 0 };
  return {
    ...prev,
    [spkMotifId]: { ...cur, sizes: { ...cur.sizes, [size]: clampCleanCutQty(val) } },
  };
}

export function patchCuttingDraftPermak(
  prev: Record<string, MotifMatrixDraft>,
  spkMotifId: string,
  val: number
): Record<string, MotifMatrixDraft> {
  const cur = prev[spkMotifId] ?? { sizes: { ...EMPTY_SIZE_BREAKDOWN }, permakMetersAdded: 0 };
  return {
    ...prev,
    [spkMotifId]: { ...cur, permakMetersAdded: clampCleanPermakMeters(val) },
  };
}
