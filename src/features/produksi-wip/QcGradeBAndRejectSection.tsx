import React from 'react';
import { AlertOctagon } from 'lucide-react';
import { MarqueeTextInput, NumericInput } from '../../components/shared';
import { formatQcGradeBBreakdownLabel, GRADE_B_ALL_REASONS } from '../../domain/qcGradeBHelper';
import { GRADE_B_REASON_LABELS, type GradeBReasonBreakdown, type GradeBReasonCode } from '../../types';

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
  gradeBReason: GradeBReasonCode;
  gradeBReasonTouched: boolean;
  gradeBReasonNote: string;
  rejectTailorPcs: number;
  rejectReasonNote: string;
  notes: string;
}

export const EMPTY_FINAL_QC_DRAFT: FinalQcDraft = {
  passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
  gradeBKainPcs: 0, gradeBJahitPcs: 0,
  gradeBCacatKainPcs: 0, gradeBHabisBahanPcs: 0, gradeBReworkPcs: 0, gradeBKesalahanPenjahitPcs: 0,
  gradeBReason: 'cacat_kain_supplier',
  gradeBReasonTouched: false, gradeBReasonNote: '', rejectTailorPcs: 0, rejectReasonNote: '', notes: '',
};

export const GRADE_B_REASON_ORDER: readonly GradeBReasonCode[] = [
  'habis_bahan', 'kesalahan_penjahit', 'cacat_kain_supplier', 'rework',
];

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
  gradeBKainPcs: number;
  gradeBJahitPcs: number;
  totalGradeB: number;
  breakdown?: GradeBReasonBreakdown;
  primaryReason: GradeBReasonCode;
}

export function resolveEffectiveGradeBDraftCounts(draft: FinalQcDraft): EffectiveGradeBDraftCounts {
  const expCacat = draft.gradeBCacatKainPcs ?? 0;
  const expHabis = draft.gradeBHabisBahanPcs ?? 0;
  const expRework = draft.gradeBReworkPcs ?? 0;
  const expTailor = draft.gradeBKesalahanPenjahitPcs ?? 0;
  const hasExplicit = expCacat > 0 || expHabis > 0 || expRework > 0 || expTailor > 0;

  let cacatKainPcs = expCacat;
  let habisBahanPcs = expHabis;
  let reworkPcs = expRework;
  let kesalahanPenjahitPcs = expTailor;

  if (!hasExplicit && (draft.gradeBKainPcs > 0 || draft.gradeBJahitPcs > 0)) {
    kesalahanPenjahitPcs = draft.gradeBJahitPcs;
    if (draft.gradeBKainPcs > 0) {
      if (draft.gradeBReason === 'habis_bahan') habisBahanPcs = draft.gradeBKainPcs;
      else if (draft.gradeBReason === 'rework') reworkPcs = draft.gradeBKainPcs;
      else cacatKainPcs = draft.gradeBKainPcs;
    }
  }

  const gradeBKainPcs = cacatKainPcs + habisBahanPcs + reworkPcs;
  const gradeBJahitPcs = kesalahanPenjahitPcs;
  const totalGradeB = gradeBKainPcs + gradeBJahitPcs;

  const rawMap: Record<GradeBReasonCode, number> = {
    cacat_kain_supplier: cacatKainPcs,
    habis_bahan: habisBahanPcs,
    rework: reworkPcs,
    kesalahan_penjahit: kesalahanPenjahitPcs,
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
        : activeReasons[0] ?? draft.gradeBReason;

  return {
    cacatKainPcs,
    habisBahanPcs,
    reworkPcs,
    kesalahanPenjahitPcs,
    gradeBKainPcs,
    gradeBJahitPcs,
    totalGradeB,
    breakdown: activeReasons.length > 0 ? breakdown : undefined,
    primaryReason,
  };
}

export function buildGradeBDraftPatch(
  draft: FinalQcDraft,
  nextCounts: Partial<{
    cacatKainPcs: number;
    habisBahanPcs: number;
    reworkPcs: number;
    kesalahanPenjahitPcs: number;
  }>,
): Partial<FinalQcDraft> {
  const cur = resolveEffectiveGradeBDraftCounts(draft);
  const cacatKainPcs = nextCounts.cacatKainPcs ?? cur.cacatKainPcs;
  const habisBahanPcs = nextCounts.habisBahanPcs ?? cur.habisBahanPcs;
  const reworkPcs = nextCounts.reworkPcs ?? cur.reworkPcs;
  const kesalahanPenjahitPcs = nextCounts.kesalahanPenjahitPcs ?? cur.kesalahanPenjahitPcs;
  const gradeBKainPcs = cacatKainPcs + habisBahanPcs + reworkPcs;
  const gradeBJahitPcs = kesalahanPenjahitPcs;

  const active: GradeBReasonCode[] = [];
  if (cacatKainPcs > 0) active.push('cacat_kain_supplier');
  if (habisBahanPcs > 0) active.push('habis_bahan');
  if (reworkPcs > 0) active.push('rework');
  if (kesalahanPenjahitPcs > 0) active.push('kesalahan_penjahit');

  const gradeBReason: GradeBReasonCode =
    active.length === 1
      ? active[0]
      : kesalahanPenjahitPcs > 0
        ? 'kesalahan_penjahit'
        : active[0] ?? draft.gradeBReason;

  return {
    gradeBCacatKainPcs: cacatKainPcs,
    gradeBHabisBahanPcs: habisBahanPcs,
    gradeBReworkPcs: reworkPcs,
    gradeBKesalahanPenjahitPcs: kesalahanPenjahitPcs,
    gradeBKainPcs,
    gradeBJahitPcs,
    gradeBReason,
    gradeBReasonTouched: true,
  };
}

export function buildFinalQcConfirmDetails(d: FinalQcDraft): Array<{ label: string; value: string }> {
  const eff = resolveEffectiveGradeBDraftCounts(d);
  const reasonLabel =
    formatQcGradeBBreakdownLabel({ gradeBReason: eff.primaryReason, gradeBReasonBreakdown: eff.breakdown }) ??
    GRADE_B_REASON_LABELS[eff.primaryReason];
  const details: Array<{ label: string; value: string }> = [
    { label: 'Lolos Grade A', value: `${d.passedGradeAPcs} Pcs` },
    { label: 'Rework (0m / Panel)', value: `${d.reworkSeamPcs} Pcs / ${d.reworkPanelPcs} Pcs (${d.permakMetersUsed} m)` },
    {
      label: 'Grade B (Kain / Jahit)',
      value: eff.totalGradeB > 0
        ? `${eff.gradeBKainPcs} Pcs / ${eff.gradeBJahitPcs} Pcs — ${reasonLabel}`
        : '0 Pcs / 0 Pcs',
    },
  ];
  if (d.rejectTailorPcs > 0) {
    details.push({
      label: 'Reject (Tanggung Jawab Penjahit)',
      value: `${d.rejectTailorPcs} Pcs${d.rejectReasonNote.trim() ? ` (${d.rejectReasonNote.trim()})` : ''}`,
    });
  }
  return details;
}

export function buildFinalQcSavedSummary(d: FinalQcDraft, uninspectedCap: number): string {
  const eff = resolveEffectiveGradeBDraftCounts(d);
  const reasonLabel =
    formatQcGradeBBreakdownLabel({ gradeBReason: eff.primaryReason, gradeBReasonBreakdown: eff.breakdown }) ??
    GRADE_B_REASON_LABELS[eff.primaryReason];
  const parts: string[] = [];
  if (d.passedGradeAPcs > 0) parts.push(`Lolos Grade A ${d.passedGradeAPcs} Pcs`);
  if (d.reworkSeamPcs + d.reworkPanelPcs > 0) parts.push(`Rework ${d.reworkSeamPcs + d.reworkPanelPcs} Pcs`);
  if (eff.totalGradeB > 0) parts.push(`Grade B ${eff.totalGradeB} Pcs (${reasonLabel})`);
  if (d.rejectTailorPcs > 0) parts.push(`Reject ${d.rejectTailorPcs} Pcs`);
  const nextRem = Math.max(0, uninspectedCap - (d.passedGradeAPcs + eff.totalGradeB + d.rejectTailorPcs));
  return `Tersimpan: ${parts.join(', ')} • Sisa Belum QC: ${nextRem} Pcs`;
}

export interface QcGradeBAndRejectSectionProps {
  canWrite: boolean;
  uninspectedCap: number;
  draft: FinalQcDraft;
  onPatchDraft: (patch: Partial<FinalQcDraft>) => void;
}

export const QcGradeBAndRejectSection: React.FC<QcGradeBAndRejectSectionProps> = ({
  canWrite, uninspectedCap, draft, onPatchDraft,
}) => {
  const disabled = !canWrite || uninspectedCap <= 0;
  const eff = resolveEffectiveGradeBDraftCounts(draft);
  const { gradeBReasonNote, rejectTailorPcs, rejectReasonNote } = draft;

  return (
    <div className="space-y-3">
      <div className="space-y-2.5 rounded-xl border border-alora-border-strong bg-alora-linen p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-xs font-bold text-[#14171A]">Grade B — Bukan Kesalahan Penjahit</span>
          <span className="text-xs font-medium text-[#334155]">Tidak memotong upah penjahit (0%)</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="final-qc-gradeb-cacat-kain" className="mb-1 block text-xs font-semibold text-[#14171A]">Cacat Kain Supplier (Pcs)</label>
            <NumericInput
              id="final-qc-gradeb-cacat-kain" name="gradeBCacatKainPcs"
              value={eff.cacatKainPcs}
              onChange={(v) => onPatchDraft(buildGradeBDraftPatch(draft, { cacatKainPcs: v }))}
              min={0} max={uninspectedCap} showStepper disabled={disabled}
              ariaLabel="Grade B Cacat Kain Supplier (Pcs)"
              inputClassName="rounded-xl border-alora-border-strong font-bold text-[#14171A]"
            />
          </div>
          <div>
            <label htmlFor="final-qc-gradeb-habis-bahan" className="mb-1 block text-xs font-semibold text-[#14171A]">Habis Bahan / Permak Habis (Pcs)</label>
            <NumericInput
              id="final-qc-gradeb-habis-bahan" name="gradeBHabisBahanPcs"
              value={eff.habisBahanPcs}
              onChange={(v) => onPatchDraft(buildGradeBDraftPatch(draft, { habisBahanPcs: v }))}
              min={0} max={uninspectedCap} showStepper disabled={disabled}
              ariaLabel="Grade B Habis Bahan atau Permak Habis (Pcs)"
              inputClassName="rounded-xl border-alora-border-strong font-bold text-[#14171A]"
            />
          </div>
          <div>
            <label htmlFor="final-qc-gradeb-rework" className="mb-1 block text-xs font-semibold text-[#14171A]">Hasil Rework (Pcs)</label>
            <NumericInput
              id="final-qc-gradeb-rework" name="gradeBReworkPcs"
              value={eff.reworkPcs}
              onChange={(v) => onPatchDraft(buildGradeBDraftPatch(draft, { reworkPcs: v }))}
              min={0} max={uninspectedCap} showStepper disabled={disabled}
              ariaLabel="Grade B Hasil Rework (Pcs)"
              inputClassName="rounded-xl border-alora-border-strong font-bold text-[#14171A]"
            />
          </div>
        </div>
      </div>

      <div className="space-y-2.5 rounded-xl border border-alora-danger-border bg-alora-danger-soft p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-xs font-bold text-alora-danger-ink">Grade B — Tanggung Jawab Penjahit</span>
          <span className="text-xs font-medium text-alora-danger-ink">
            Ditandai kuning-merah di Payroll untuk penyesuaian upah
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="final-qc-gradeb-kesalahan-penjahit" className="mb-1 block text-xs font-semibold text-alora-danger-ink">Kesalahan Penjahit (Pcs)</label>
            <NumericInput
              id="final-qc-gradeb-kesalahan-penjahit" name="gradeBKesalahanPenjahitPcs"
              value={eff.kesalahanPenjahitPcs}
              onChange={(v) => onPatchDraft(buildGradeBDraftPatch(draft, { kesalahanPenjahitPcs: v }))}
              min={0} max={uninspectedCap} showStepper disabled={disabled}
              ariaLabel="Grade B Kesalahan Penjahit (Pcs)"
              inputClassName="rounded-xl border-alora-danger-border font-bold text-[#14171A]"
            />
          </div>
          <div>
            <label htmlFor="final-qc-gradeb-note" className="mb-1 block text-xs font-semibold text-[#14171A]">
              Catatan Alasan Grade B (Opsional)
            </label>
            <MarqueeTextInput
              id="final-qc-gradeb-note"
              name="gradeBReasonNote"
              type="text"
              autoComplete="off"
              disabled={disabled}
              value={gradeBReasonNote}
              onChange={(e) => onPatchDraft({ gradeBReasonNote: e.target.value })}
              placeholder="Cth: 1 pcs serat kain, 1 pcs jahitan miring"
              className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60"
            />
          </div>
        </div>
      </div>

      <div className="space-y-2.5 rounded-xl border border-alora-danger-border bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <AlertOctagon className="h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
            <span className="text-xs font-bold text-alora-danger-ink">Reject (Tanggung Jawab Penjahit)</span>
          </div>
          {rejectTailorPcs > 0 && (
            <span className="rounded-md border border-alora-danger-border bg-alora-danger-badge px-2 py-0.5 text-xs font-semibold tabular-nums text-alora-danger-ink">
              {rejectTailorPcs} Pcs Reject
            </span>
          )}
        </div>
        <p className="text-xs text-[#334155]">
          Upah jahit Rp 0 • Tidak masuk stok jual • Pengingat potongan ganti rugi otomatis dikirim ke Finance.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="final-qc-reject-pcs" className="mb-1 block text-xs font-semibold text-[#14171A]">Jumlah Reject (Pcs)</label>
            <NumericInput
              id="final-qc-reject-pcs" name="rejectTailorPcs"
              value={rejectTailorPcs}
              onChange={(v) => onPatchDraft({ rejectTailorPcs: v })}
              min={0} max={uninspectedCap} showStepper disabled={disabled}
              ariaLabel="Reject Tanggung Jawab Penjahit (Pcs)"
              inputClassName="rounded-xl border-alora-danger-border font-bold text-[#14171A]"
            />
          </div>
          <div>
            <label htmlFor="final-qc-reject-note" className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan Reject (Opsional)</label>
            <MarqueeTextInput
              id="final-qc-reject-note"
              name="rejectReasonNote"
              type="text"
              autoComplete="off"
              disabled={disabled}
              value={rejectReasonNote}
              onChange={(e) => onPatchDraft({ rejectReasonNote: e.target.value })}
              placeholder="Cth: Salah potong lengan fatal / sobek tak bisa dipermak"
              className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
