import React from 'react';
import { AlertOctagon, Info } from 'lucide-react';
import { AloraSelect, NumericInput, type AloraSelectOption } from '../../components/shared';
import { GRADE_B_REASON_LABELS, type GradeBReasonCode } from '../../types';

export interface FinalQcDraft {
  passedGradeAPcs: number;
  reworkSeamPcs: number;
  reworkPanelPcs: number;
  permakMetersUsed: number;
  gradeBKainPcs: number;
  gradeBJahitPcs: number;
  gradeBReason: GradeBReasonCode;
  gradeBReasonTouched: boolean;
  gradeBReasonNote: string;
  rejectTailorPcs: number;
  rejectReasonNote: string;
  notes: string;
}

export const EMPTY_FINAL_QC_DRAFT: FinalQcDraft = {
  passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
  gradeBKainPcs: 0, gradeBJahitPcs: 0, gradeBReason: 'cacat_kain_supplier',
  gradeBReasonTouched: false, gradeBReasonNote: '', rejectTailorPcs: 0, rejectReasonNote: '', notes: '',
};

export const GRADE_B_REASON_ORDER: readonly GradeBReasonCode[] = [
  'habis_bahan', 'kesalahan_penjahit', 'cacat_kain_supplier', 'rework',
];

const GRADE_B_REASON_OPTIONS: AloraSelectOption[] = GRADE_B_REASON_ORDER.map((code) => ({
  value: code,
  label: GRADE_B_REASON_LABELS[code],
  sublabel:
    code === 'kesalahan_penjahit'
      ? 'Ditandai kuning-merah di Payroll untuk penyesuaian upah penjahit'
      : code === 'habis_bahan'
        ? 'Penyesuaian harga obral, bukan kesalahan penjahit'
        : code === 'cacat_kain_supplier'
          ? 'Bukan kesalahan penjahit — catat sebagai cacat bahan'
          : 'Hasil perbaikan ulang yang turun ke Grade B',
}));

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

export function buildFinalQcConfirmDetails(d: FinalQcDraft): Array<{ label: string; value: string }> {
  const totalB = d.gradeBKainPcs + d.gradeBJahitPcs;
  const details: Array<{ label: string; value: string }> = [
    { label: 'Lolos Grade A', value: `${d.passedGradeAPcs} Pcs` },
    { label: 'Rework (0m / Panel)', value: `${d.reworkSeamPcs} Pcs / ${d.reworkPanelPcs} Pcs (${d.permakMetersUsed} m)` },
    {
      label: 'Grade B (Kain / Jahit)',
      value: totalB > 0
        ? `${d.gradeBKainPcs} Pcs / ${d.gradeBJahitPcs} Pcs — ${GRADE_B_REASON_LABELS[d.gradeBReason]}`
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
  const totalB = d.gradeBKainPcs + d.gradeBJahitPcs;
  const parts: string[] = [];
  if (d.passedGradeAPcs > 0) parts.push(`Lolos Grade A ${d.passedGradeAPcs} Pcs`);
  if (d.reworkSeamPcs + d.reworkPanelPcs > 0) parts.push(`Rework ${d.reworkSeamPcs + d.reworkPanelPcs} Pcs`);
  if (totalB > 0) parts.push(`Grade B ${totalB} Pcs (${GRADE_B_REASON_LABELS[d.gradeBReason]})`);
  if (d.rejectTailorPcs > 0) parts.push(`Reject ${d.rejectTailorPcs} Pcs`);
  const nextRem = Math.max(0, uninspectedCap - (d.passedGradeAPcs + totalB + d.rejectTailorPcs));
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
  const { gradeBKainPcs, gradeBJahitPcs, gradeBReason, gradeBReasonTouched, gradeBReasonNote, rejectTailorPcs, rejectReasonNote } = draft;
  const totalGradeB = gradeBKainPcs + gradeBJahitPcs;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-alora-danger-border bg-alora-danger-soft p-3.5">
          <label className="mb-1 block text-xs font-bold text-alora-danger-ink">Grade B — Cacat Kain</label>
          <NumericInput
            value={gradeBKainPcs}
            onChange={(v) =>
              onPatchDraft({
                gradeBKainPcs: v,
                gradeBReason: resolveAutoGradeBReason({
                  currentReason: gradeBReason, reasonManuallyPicked: gradeBReasonTouched,
                  gradeBKainPcs: v, gradeBJahitPcs,
                }),
              })
            }
            min={0} max={uninspectedCap} showStepper disabled={disabled}
            ariaLabel="Grade B Cacat Kain (Pcs)"
            inputClassName="rounded-xl border-alora-danger-border font-bold text-[#14171A]"
          />
        </div>
        <div className="rounded-xl border border-alora-danger-border bg-alora-danger-soft p-3.5">
          <label className="mb-1 block text-xs font-bold text-alora-danger-ink">Grade B — Cacat Jahit</label>
          <NumericInput
            value={gradeBJahitPcs}
            onChange={(v) =>
              onPatchDraft({
                gradeBJahitPcs: v,
                gradeBReason: resolveAutoGradeBReason({
                  currentReason: gradeBReason, reasonManuallyPicked: gradeBReasonTouched,
                  gradeBKainPcs, gradeBJahitPcs: v,
                }),
              })
            }
            min={0} max={uninspectedCap} showStepper disabled={disabled}
            ariaLabel="Grade B Cacat Jahit (Pcs)"
            inputClassName="rounded-xl border-alora-danger-border font-bold text-[#14171A]"
          />
        </div>
      </div>

      {totalGradeB > 0 && (
        <div className="space-y-3 rounded-xl border border-alora-warning-border bg-alora-warning-soft/75 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="final-qc-gradeb-reason" className="text-xs font-bold text-alora-warning-ink">
              Alasan Grade B ({totalGradeB} Pcs)
            </label>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#334155]">
              <Info className="h-3.5 w-3.5 shrink-0 text-alora-warning-ink" aria-hidden="true" />
              {gradeBReason === 'kesalahan_penjahit'
                ? 'Akan ditandai di Payroll untuk penyesuaian penjahit'
                : 'Tidak ditandai sebagai penalti kesalahan penjahit'}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <AloraSelect
              id="final-qc-gradeb-reason"
              aria-label="Alasan Grade B"
              value={gradeBReason}
              onChange={(e) => onPatchDraft({ gradeBReason: e.target.value as GradeBReasonCode, gradeBReasonTouched: true })}
              options={GRADE_B_REASON_OPTIONS}
              disabled={disabled}
              className="w-full min-w-0 font-semibold"
            />
            <div>
              <label htmlFor="final-qc-gradeb-note" className="sr-only">Catatan Alasan Grade B (Opsional)</label>
              <input
                id="final-qc-gradeb-note"
                type="text"
                autoComplete="off"
                disabled={disabled}
                value={gradeBReasonNote}
                onChange={(e) => onPatchDraft({ gradeBReasonNote: e.target.value })}
                placeholder="Catatan Alasan Grade B (Opsional)"
                className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>
        </div>
      )}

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
            <label className="mb-1 block text-xs font-semibold text-[#14171A]">Jumlah Reject (Pcs)</label>
            <NumericInput
              value={rejectTailorPcs}
              onChange={(v) => onPatchDraft({ rejectTailorPcs: v })}
              min={0} max={uninspectedCap} showStepper disabled={disabled}
              ariaLabel="Reject Tanggung Jawab Penjahit (Pcs)"
              inputClassName="rounded-xl border-alora-danger-border font-bold text-[#14171A]"
            />
          </div>
          <div>
            <label htmlFor="final-qc-reject-note" className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan Reject (Opsional)</label>
            <input
              id="final-qc-reject-note"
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
