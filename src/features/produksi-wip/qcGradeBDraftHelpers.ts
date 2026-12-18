import { formatQcGradeBBreakdownLabel, GRADE_B_ALL_REASONS } from '../../domain/qcGradeBHelper';
import {
  GRADE_B_REASON_LABELS,
  type GradeBReasonBreakdown,
  type GradeBReasonCode,
} from '../../types';

export interface FinalQcDraft {
  passedGradeAPcs: number;
  reworkSeamPcs: number;
  reworkPanelPcs: number;
  permakMetersUsed: number;
  gradeBKainPcs: number;
  gradeBJahitPcs: number;
  gradeBCacatKainPcs?: number;
  gradeBHabisBahanPcs?: number;
  gradeBReworkPcs?: number;
  gradeBKesalahanPenjahitPcs?: number;
  gradeBLainnyaPcs?: number;
  gradeBCustomReasonLabel?: string;
  gradeBCustomIsTailorFault?: boolean;
  gradeBSplitMode?: boolean;
  gradeBReason: GradeBReasonCode;
  gradeBReasonTouched: boolean;
  gradeBReasonNote: string;
  rejectTailorPcs: number;
  rejectReasonNote: string;
  notes: string;
}

export const EMPTY_FINAL_QC_DRAFT: FinalQcDraft = {
  passedGradeAPcs: 0,
  reworkSeamPcs: 0,
  reworkPanelPcs: 0,
  permakMetersUsed: 0,
  gradeBKainPcs: 0,
  gradeBJahitPcs: 0,
  gradeBCacatKainPcs: 0,
  gradeBHabisBahanPcs: 0,
  gradeBReworkPcs: 0,
  gradeBKesalahanPenjahitPcs: 0,
  gradeBLainnyaPcs: 0,
  gradeBCustomReasonLabel: '',
  gradeBCustomIsTailorFault: false,
  gradeBSplitMode: false,
  gradeBReason: 'cacat_kain_supplier',
  gradeBReasonTouched: false,
  gradeBReasonNote: '',
  rejectTailorPcs: 0,
  rejectReasonNote: '',
  notes: '',
};

export const GRADE_B_FIELDS = [
  { key: 'cacatKainPcs', code: 'cacat_kain_supplier', id: 'final-qc-gradeb-cacat-kain', name: 'gradeBCacatKainPcs', label: 'Cacat Kain Supplier (Pcs)', short: 'Cacat Kain Supplier', aria: 'Grade B Cacat Kain Supplier (Pcs)', danger: false },
  { key: 'habisBahanPcs', code: 'habis_bahan', id: 'final-qc-gradeb-habis-bahan', name: 'gradeBHabisBahanPcs', label: 'Habis Bahan / Permak Habis (Pcs)', short: 'Habis Bahan / Permak Habis', aria: 'Grade B Habis Bahan atau Permak Habis (Pcs)', danger: false },
  { key: 'reworkPcs', code: 'rework', id: 'final-qc-gradeb-rework', name: 'gradeBReworkPcs', label: 'Hasil Rework (Pcs)', short: 'Hasil Rework', aria: 'Grade B Hasil Rework (Pcs)', danger: false },
  { key: 'kesalahanPenjahitPcs', code: 'kesalahan_penjahit', id: 'final-qc-gradeb-kesalahan-penjahit', name: 'gradeBKesalahanPenjahitPcs', label: 'Kesalahan Penjahit (Pcs)', short: 'Kesalahan Penjahit', aria: 'Grade B Kesalahan Penjahit (Pcs)', danger: true },
  { key: 'lainnyaPcs', code: 'lainnya', id: 'final-qc-gradeb-lainnya', name: 'gradeBLainnyaPcs', label: 'Lainnya (Custom) (Pcs)', short: 'Lainnya (Tulis alasan sendiri)', aria: 'Grade B Alasan Lainnya Custom (Pcs)', danger: false },
] as const;

export function resolveAutoGradeBReason(params: {
  currentReason: GradeBReasonCode;
  reasonManuallyPicked: boolean;
  gradeBKainPcs: number;
  gradeBJahitPcs: number;
  routedFromPanelRework?: boolean;
}): GradeBReasonCode {
  if (params.routedFromPanelRework) return 'habis_bahan';
  if (params.reasonManuallyPicked) return params.currentReason;
  if (params.gradeBJahitPcs > 0) return 'kesalahan_penjahit';
  if (params.gradeBKainPcs > 0) return 'cacat_kain_supplier';
  return params.currentReason;
}

export interface EffectiveGradeBDraftCounts {
  cacatKainPcs: number;
  habisBahanPcs: number;
  reworkPcs: number;
  kesalahanPenjahitPcs: number;
  lainnyaPcs: number;
  gradeBKainPcs: number;
  gradeBJahitPcs: number;
  totalGradeB: number;
  breakdown?: GradeBReasonBreakdown;
  primaryReason: GradeBReasonCode;
  activeReasons: GradeBReasonCode[];
}

export function resolveEffectiveGradeBDraftCounts(draft: FinalQcDraft): EffectiveGradeBDraftCounts {
  const customIsTailor = draft.gradeBCustomIsTailorFault === true;
  const expCacat = draft.gradeBCacatKainPcs ?? 0;
  const expHabis = draft.gradeBHabisBahanPcs ?? 0;
  const expRework = draft.gradeBReworkPcs ?? 0;
  const expTailor = draft.gradeBKesalahanPenjahitPcs ?? 0;
  const expLainnya = draft.gradeBLainnyaPcs ?? 0;
  const hasExplicit = expCacat > 0 || expHabis > 0 || expRework > 0 || expTailor > 0 || expLainnya > 0;

  let cacatKainPcs = expCacat;
  let habisBahanPcs = expHabis;
  let reworkPcs = expRework;
  let kesalahanPenjahitPcs = expTailor;
  let lainnyaPcs = expLainnya;

  if (!hasExplicit && (draft.gradeBKainPcs > 0 || draft.gradeBJahitPcs > 0)) {
    if (draft.gradeBReason === 'lainnya' && customIsTailor) {
      lainnyaPcs = draft.gradeBJahitPcs;
      cacatKainPcs = draft.gradeBKainPcs;
    } else if (draft.gradeBReason === 'lainnya') {
      kesalahanPenjahitPcs = draft.gradeBJahitPcs;
      lainnyaPcs = draft.gradeBKainPcs;
    } else {
      kesalahanPenjahitPcs = draft.gradeBJahitPcs;
      if (draft.gradeBKainPcs > 0) {
        if (draft.gradeBReason === 'habis_bahan') habisBahanPcs = draft.gradeBKainPcs;
        else if (draft.gradeBReason === 'rework') reworkPcs = draft.gradeBKainPcs;
        else cacatKainPcs = draft.gradeBKainPcs;
      }
    }
  }

  const gradeBKainPcs = cacatKainPcs + habisBahanPcs + reworkPcs + (customIsTailor ? 0 : lainnyaPcs);
  const gradeBJahitPcs = kesalahanPenjahitPcs + (customIsTailor ? lainnyaPcs : 0);
  const totalGradeB = gradeBKainPcs + gradeBJahitPcs;
  const rawMap: Record<GradeBReasonCode, number> = {
    cacat_kain_supplier: cacatKainPcs,
    habis_bahan: habisBahanPcs,
    rework: reworkPcs,
    kesalahan_penjahit: kesalahanPenjahitPcs,
    lainnya: lainnyaPcs,
  };
  const breakdown: GradeBReasonBreakdown = {};
  const activeReasons: GradeBReasonCode[] = [];
  for (const code of GRADE_B_ALL_REASONS) {
    if (rawMap[code] > 0) {
      breakdown[code] = rawMap[code];
      activeReasons.push(code);
    }
  }
  const primaryReason: GradeBReasonCode =
    activeReasons.length === 1
      ? activeReasons[0]
      : kesalahanPenjahitPcs > 0
        ? 'kesalahan_penjahit'
        : customIsTailor && lainnyaPcs > 0
          ? 'lainnya'
          : activeReasons[0] ?? draft.gradeBReason;

  return {
    cacatKainPcs,
    habisBahanPcs,
    reworkPcs,
    kesalahanPenjahitPcs,
    lainnyaPcs,
    gradeBKainPcs,
    gradeBJahitPcs,
    totalGradeB,
    breakdown: activeReasons.length > 0 ? breakdown : undefined,
    primaryReason,
    activeReasons,
  };
}

export function buildGradeBDraftPatch(
  draft: FinalQcDraft,
  nextCounts: Partial<{
    cacatKainPcs: number;
    habisBahanPcs: number;
    reworkPcs: number;
    kesalahanPenjahitPcs: number;
    lainnyaPcs: number;
    customIsTailorFault: boolean;
  }>,
): Partial<FinalQcDraft> {
  const cur = resolveEffectiveGradeBDraftCounts(draft);
  const cacatKainPcs = nextCounts.cacatKainPcs ?? cur.cacatKainPcs;
  const habisBahanPcs = nextCounts.habisBahanPcs ?? cur.habisBahanPcs;
  const reworkPcs = nextCounts.reworkPcs ?? cur.reworkPcs;
  const kesalahanPenjahitPcs = nextCounts.kesalahanPenjahitPcs ?? cur.kesalahanPenjahitPcs;
  const lainnyaPcs = nextCounts.lainnyaPcs ?? cur.lainnyaPcs;
  const customIsTailor = nextCounts.customIsTailorFault ?? (draft.gradeBCustomIsTailorFault === true);
  const gradeBKainPcs = cacatKainPcs + habisBahanPcs + reworkPcs + (customIsTailor ? 0 : lainnyaPcs);
  const gradeBJahitPcs = kesalahanPenjahitPcs + (customIsTailor ? lainnyaPcs : 0);
  const active: GradeBReasonCode[] = [];
  if (cacatKainPcs > 0) active.push('cacat_kain_supplier');
  if (habisBahanPcs > 0) active.push('habis_bahan');
  if (reworkPcs > 0) active.push('rework');
  if (kesalahanPenjahitPcs > 0) active.push('kesalahan_penjahit');
  if (lainnyaPcs > 0) active.push('lainnya');
  const gradeBReason: GradeBReasonCode =
    active.length === 1
      ? active[0]
      : kesalahanPenjahitPcs > 0
        ? 'kesalahan_penjahit'
        : customIsTailor && lainnyaPcs > 0
          ? 'lainnya'
          : active[0] ?? draft.gradeBReason;
  return {
    gradeBCacatKainPcs: cacatKainPcs,
    gradeBHabisBahanPcs: habisBahanPcs,
    gradeBReworkPcs: reworkPcs,
    gradeBKesalahanPenjahitPcs: kesalahanPenjahitPcs,
    gradeBLainnyaPcs: lainnyaPcs,
    gradeBCustomIsTailorFault: customIsTailor,
    gradeBKainPcs,
    gradeBJahitPcs,
    gradeBReason,
    gradeBReasonTouched: true,
  };
}

export function buildSingleReasonGradeBPatch(
  draft: FinalQcDraft,
  reason: GradeBReasonCode | '',
  qtyPcs: number,
): Partial<FinalQcDraft> {
  const safeQty = Math.max(0, Math.floor(qtyPcs));
  return buildGradeBDraftPatch(draft, {
    cacatKainPcs: reason === 'cacat_kain_supplier' ? safeQty : 0,
    habisBahanPcs: reason === 'habis_bahan' ? safeQty : 0,
    reworkPcs: reason === 'rework' ? safeQty : 0,
    kesalahanPenjahitPcs: reason === 'kesalahan_penjahit' ? safeQty : 0,
    lainnyaPcs: reason === 'lainnya' ? safeQty : 0,
  });
}

export function buildClearedGradeBDraftPatch(draft: FinalQcDraft): Partial<FinalQcDraft> {
  return {
    ...buildSingleReasonGradeBPatch(draft, '', 0),
    gradeBCustomReasonLabel: '',
    gradeBCustomIsTailorFault: false,
    gradeBSplitMode: false,
    gradeBReason: 'cacat_kain_supplier',
    gradeBReasonTouched: false,
    gradeBReasonNote: '',
  };
}

export function buildClearedZeroCategoryDraftPatch(
  draft: FinalQcDraft,
  totals: { totalGradeB: number; totalRework: number; totalReject: number },
): Partial<FinalQcDraft> | null {
  const patch: Partial<FinalQcDraft> = {};
  if (totals.totalGradeB <= 0 && draft.gradeBReasonNote !== '') patch.gradeBReasonNote = '';
  if (totals.totalReject <= 0 && draft.rejectReasonNote !== '') patch.rejectReasonNote = '';
  if (totals.totalRework <= 0 && draft.permakMetersUsed !== 0) patch.permakMetersUsed = 0;
  return Object.keys(patch).length > 0 ? patch : null;
}

function resolveDraftGradeBLabel(d: FinalQcDraft, eff: EffectiveGradeBDraftCounts): string {
  return (
    formatQcGradeBBreakdownLabel({
      gradeBReason: eff.primaryReason,
      gradeBReasonBreakdown: eff.breakdown,
      gradeBCustomReasonLabel: d.gradeBCustomReasonLabel,
    }) ?? GRADE_B_REASON_LABELS[eff.primaryReason]
  );
}

export function buildFinalQcConfirmDetails(d: FinalQcDraft): Array<{ label: string; value: string }> {
  const eff = resolveEffectiveGradeBDraftCounts(d);
  const reasonLabel = resolveDraftGradeBLabel(d, eff);
  const details: Array<{ label: string; value: string }> = [
    { label: 'Lolos Grade A', value: `${d.passedGradeAPcs} Pcs` },
    { label: 'Rework (Tanpa / Pakai Kain Permak)', value: `${d.reworkSeamPcs} Pcs / ${d.reworkPanelPcs} Pcs (${d.permakMetersUsed} m)` },
    { label: 'Grade B (Kain / Jahit)', value: eff.totalGradeB > 0 ? `${eff.gradeBKainPcs} Pcs / ${eff.gradeBJahitPcs} Pcs (${reasonLabel})` : '0 Pcs / 0 Pcs' },
  ];
  if (d.rejectTailorPcs > 0) {
    details.push({ label: 'Reject', value: `${d.rejectTailorPcs} Pcs${d.rejectReasonNote.trim() ? ` (${d.rejectReasonNote.trim()})` : ''}` });
  }
  return details;
}

export function buildFinalQcSavedSummary(d: FinalQcDraft, uninspectedCap: number): string {
  const eff = resolveEffectiveGradeBDraftCounts(d);
  const reasonLabel = resolveDraftGradeBLabel(d, eff);
  const parts: string[] = [];
  if (d.passedGradeAPcs > 0) parts.push(`Lolos Grade A ${d.passedGradeAPcs} Pcs`);
  if (d.reworkSeamPcs + d.reworkPanelPcs > 0) parts.push(`Rework ${d.reworkSeamPcs + d.reworkPanelPcs} Pcs`);
  if (eff.totalGradeB > 0) parts.push(`Grade B ${eff.totalGradeB} Pcs (${reasonLabel})`);
  if (d.rejectTailorPcs > 0) parts.push(`Reject ${d.rejectTailorPcs} Pcs`);
  const nextRem = Math.max(0, uninspectedCap - (d.passedGradeAPcs + eff.totalGradeB + d.rejectTailorPcs));
  return `Tersimpan: ${parts.join(', ')} • Sisa Belum QC: ${nextRem} Pcs`;
}
