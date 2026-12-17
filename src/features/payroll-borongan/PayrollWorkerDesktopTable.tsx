import React, { useEffect, useRef } from 'react';
import { Check, Edit3, Lock, X } from 'lucide-react';
import { EntityThumbnail, NumericInput } from '../../components/shared';
import { computePieceRateGrossRp } from '../../domain/payrollEngine';
import {
  buildPayrollGradeBBenchmarkHint,
  buildPayrollZeroAdjustmentCaption,
  formatGradeBReasonText,
  formatPayrollGradeBReasonNote,
  isTailorFaultAdjusted,
  isTailorFaultPendingAdjustment,
} from '../../domain/qcGradeBHelper';
import { findFirstRevealableField } from '../../hooks/useFormRevealAndFocus';
import type {
  CompanySettings,
  FabricMotif,
  MasterModel,
  PieceRateLedgerRow,
  PieceRateRoleCategory,
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
} from '../../types';
import { formatDateWib, formatQty, formatRp } from '../../utils/formatters';
import {
  applyPayrollPresetChip,
  PAYROLL_PRESET_CHIPS,
  type PayrollRowDraft,
} from './WorkerMobileLedgerCards';

const ROLE_CATEGORY_LABEL: Record<PieceRateRoleCategory, string> = {
  sewing: 'Jahit / CMT',
  button_lubang: 'Lubang Kancing',
  button_pasang: 'Pasang Kancing',
  button_combined: 'Lubang + Pasang',
};

export interface PayrollWorkerDesktopTableProps {
  rows: PieceRateLedgerRow[];
  isButtonSection: boolean;
  draft: PayrollRowDraft | null;
  spkMap: Map<string, ProductionSpk>;
  spkMotifMap: Map<string, SpkMotifItem>;
  modelMap: Map<string, MasterModel>;
  motifMap: Map<string, FabricMotif>;
  currentUser: UserProfile;
  companySettings?: CompanySettings;
  onBeginEdit: (row: PieceRateLedgerRow) => void;
  onChangeDraft: (next: PayrollRowDraft | null) => void;
  onSaveEdit: () => void;
}

export const PayrollWorkerDesktopTable: React.FC<PayrollWorkerDesktopTableProps> = ({
  rows,
  isButtonSection,
  draft,
  spkMap,
  spkMotifMap,
  modelMap,
  motifMap,
  currentUser,
  companySettings,
  onBeginEdit,
  onChangeDraft,
  onSaveEdit,
}) => {
  const tableWrapRef = useRef<HTMLDivElement | null>(null);
  const editingRowId = draft && rows.some((r) => r.id === draft.rowId) ? draft.rowId : null;

  useEffect(() => {
    if (!editingRowId || typeof window === 'undefined') return;
    const rafId = window.requestAnimationFrame(() => {
      if (!tableWrapRef.current) return;
      findFirstRevealableField(tableWrapRef.current, 'input[id^="payroll-desktop-rate-"]')?.focus({
        preventScroll: true,
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [editingRowId]);

  return (
  <div ref={tableWrapRef} className="hidden overflow-x-auto rounded-xl border border-alora-border lg:block">
    <table className="w-full border-collapse text-left alora-type-table tabular-nums">
      <thead className="sticky top-0 z-10 bg-alora-navy">
        <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
          <th className="px-3.5 py-2.5">Tgl QC</th>
          <th className="px-3.5 py-2.5">SPK / Model / Motif</th>
          <th className="px-3.5 py-2.5">Peran &amp; Grade</th>
          <th className="px-3.5 py-2.5 text-right">
            {isButtonSection ? 'Pcs x Titik' : 'Qty Pcs'}
          </th>
          <th className="px-3.5 py-2.5 text-right">
            {isButtonSection ? 'Tarif / Titik' : 'Tarif / Pcs'}
          </th>
          <th className="px-3.5 py-2.5 text-right">Penyesuaian (+/-)</th>
          <th className="px-3.5 py-2.5 text-right">Total Upah</th>
          <th className="px-3.5 py-2.5 text-right">Status / Aksi</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-alora-border bg-white">
        {rows.map((row) => {
          const spk = spkMap.get(row.spkId);
          const sm = spkMotifMap.get(row.spkMotifId);
          const model = modelMap.get(row.modelId);
          const motif = sm ? motifMap.get(sm.motifId) : undefined;
          const isEditing = draft?.rowId === row.id;
          const isPaid = row.status === 'paid';
          const tailorFaultPending = isTailorFaultPendingAdjustment(row);
          const tailorFaultCorrected = isTailorFaultAdjusted(row);
          const displayGradeBNote = formatPayrollGradeBReasonNote(row);
          const gradeBReasonLabel =
            row.gradeAttributed === 'B' && row.gradeBReason
              ? formatGradeBReasonText(row.gradeBReason, row.gradeBCustomReasonLabel)
              : null;
          const customTailorFaultLabel =
            row.gradeBReason === 'lainnya' ? row.gradeBCustomReasonLabel?.trim() || null : null;
          const benchmarkHint = isEditing ? buildPayrollGradeBBenchmarkHint(row, companySettings) : null;
          const zeroAdjCaption = !isEditing ? buildPayrollZeroAdjustmentCaption(row) : null;
          const previewGross = isEditing
            ? computePieceRateGrossRp({
                roleCategory: row.roleCategory,
                qtyPcs: row.qtyPcs,
                titikKancing: row.titikKancing,
                unitRateRp: Math.max(0, Number(draft.unitRateRp) || 0),
                adjustmentRp: Number(draft.adjustmentRp) || 0,
              })
            : row.grossPayRp;

          return (
            <tr
              key={row.id}
              data-tailor-fault-highlight={tailorFaultPending ? 'true' : undefined}
              data-tailor-fault-adjusted={tailorFaultCorrected ? 'true' : undefined}
              className={`transition-colors duration-150 ${
                tailorFaultPending
                  ? 'bg-alora-warning-soft/75 hover:bg-alora-warning-soft'
                  : 'hover:bg-alora-linen'
              }`}
            >
              <td
                className={`whitespace-nowrap px-3.5 py-2.5 align-top text-xs tabular-nums text-[#334155] ${
                  tailorFaultPending ? 'border-l-4 border-l-alora-danger' : ''
                }`}
              >
                {formatDateWib(row.earnedAt)}
              </td>
              <td className="px-3.5 py-2.5 align-top">
                <div className="flex items-start gap-2.5">
                  <EntityThumbnail
                    src={model?.samplePhotoUrl}
                    fallbackSrc={motif?.photoUrl}
                    secondarySrc={model?.samplePhotoUrl ? motif?.photoUrl : undefined}
                    secondaryAlt={motif?.motifName}
                    alt={model?.modelName ?? motif?.motifName ?? spk?.spkCode ?? row.spkId}
                    fallbackCode={model?.modelCode ?? motif?.motifCode}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-[#14171A]">
                      {spk?.spkCode ?? row.spkId}
                    </div>
                    <div className="text-xs text-[#334155]">
                      {model?.modelName ?? '-'} — {motif?.motifName ?? '-'}
                    </div>
                  </div>
                </div>
              </td>
              <td className="px-3.5 py-2.5 align-top">
                <div className="font-medium text-[#14171A]">
                  {ROLE_CATEGORY_LABEL[row.roleCategory]}
                </div>
                <div className="text-xs text-[#334155]">
                  Grade {row.gradeAttributed}
                </div>
                {tailorFaultPending ? (
                  <div className="mt-1">
                    <span
                      data-tailor-fault-highlight="true"
                      className="inline-flex items-center rounded-md border border-alora-danger-border bg-alora-danger-badge px-2 py-0.5 text-xs font-semibold text-alora-danger-ink"
                    >
                      Perlu penyesuaian — kesalahan penjahit
                    </span>
                    {customTailorFaultLabel && (
                      <div className="mt-0.5 text-xs font-medium text-alora-danger-ink">Alasan: {customTailorFaultLabel}</div>
                    )}
                    {displayGradeBNote && (
                      <div className="mt-0.5 text-xs text-alora-danger-ink">
                        {displayGradeBNote}
                      </div>
                    )}
                  </div>
                ) : tailorFaultCorrected ? (
                  <div className="mt-1">
                    <span
                      data-tailor-fault-adjusted="true"
                      className="inline-flex items-center rounded-md border border-alora-success-border bg-alora-success-badge px-2 py-0.5 text-xs font-semibold text-alora-success-ink"
                    >
                      Sudah dikoreksi — kesalahan penjahit
                    </span>
                    {customTailorFaultLabel && (
                      <div className="mt-0.5 text-xs font-medium text-[#334155]">Alasan: {customTailorFaultLabel}</div>
                    )}
                    {displayGradeBNote && (
                      <div className="mt-0.5 text-xs text-[#334155]">
                        {displayGradeBNote}
                      </div>
                    )}
                  </div>
                ) : gradeBReasonLabel ? (
                  <div className="mt-0.5 text-xs text-[#334155]">
                    Alasan Grade B: {gradeBReasonLabel}
                    {displayGradeBNote ? ` — ${displayGradeBNote}` : ''}
                  </div>
                ) : row.gradeAttributed === 'B' ? (
                  <div className="mt-0.5 text-xs text-[#526071]">
                    Alasan belum tercatat
                  </div>
                ) : null}
              </td>
              <td className="px-3.5 py-2.5 align-top text-right tabular-nums text-[#14171A]">
                {isButtonSection
                  ? `${row.qtyPcs} x ${row.titikKancing} (${row.qtyPcs * row.titikKancing} ttk)`
                  : formatQty(row.qtyPcs, 'pcs')}
              </td>
              <td className="px-3.5 py-2.5 align-top text-right tabular-nums">
                {isEditing ? (
                  <>
                    <label htmlFor={`payroll-desktop-rate-${row.id}`} className="sr-only">
                      Tarif satuan Rp
                    </label>
                    <NumericInput
                      id={`payroll-desktop-rate-${row.id}`}
                      name="unitRateRp"
                      allowEmpty
                    formatThousands
                    min={0}
                    align="right"
                    ariaLabel="Tarif satuan Rp"
                    value={
                      draft.unitRateRp === '' || !Number.isFinite(Number(draft.unitRateRp))
                        ? null
                        : Number(draft.unitRateRp)
                    }
                    onChange={(next) => onChangeDraft({ ...draft, unitRateRp: String(next) })}
                    onChangeNullable={(next) =>
                      onChangeDraft({ ...draft, unitRateRp: next === null ? '' : String(next) })
                    }
                      className="ml-auto w-28"
                      inputClassName="min-h-9 rounded-lg border-alora-navy px-2 py-1 text-xs"
                    />
                  </>
                ) : (
                  formatRp(row.unitRateRp, currentUser)
                )}
              </td>
              <td className="px-3.5 py-2.5 align-top text-right">
                {isEditing ? (
                  <div className="flex flex-col items-end gap-1">
                    <label htmlFor={`payroll-desktop-adj-${row.id}`} className="sr-only">
                      Penyesuaian upah Rp
                    </label>
                    <NumericInput
                      id={`payroll-desktop-adj-${row.id}`}
                      name="adjustmentRp"
                      allowEmpty
                      allowNegative
                      formatThousands
                      align="right"
                      ariaLabel="Penyesuaian upah Rp"
                      value={
                        draft.adjustmentRp === '' || !Number.isFinite(Number(draft.adjustmentRp))
                          ? null
                          : Number(draft.adjustmentRp)
                      }
                      onChange={(next) => onChangeDraft({ ...draft, adjustmentRp: String(next) })}
                      onChangeNullable={(next) =>
                        onChangeDraft({ ...draft, adjustmentRp: next === null ? '' : String(next) })
                      }
                      placeholder="+/- Rp"
                      className="w-28"
                      inputClassName="min-h-9 rounded-lg px-2 py-1 text-xs"
                    />
                    {benchmarkHint && (
                      <div className="max-w-52 text-right text-xs font-medium text-[#334155]">
                        {benchmarkHint}
                      </div>
                    )}
                    <div className="flex flex-wrap justify-end gap-1">
                      {PAYROLL_PRESET_CHIPS.map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => onChangeDraft(applyPayrollPresetChip(row, draft, chip.id))}
                          className="rounded-md border border-alora-border-strong bg-white px-1.5 py-0.5 text-xs font-semibold tabular-nums text-alora-navy hover:bg-alora-stone"
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                    <label htmlFor={`payroll-desktop-note-${row.id}`} className="sr-only">
                      Catatan penyesuaian
                    </label>
                    <input
                      id={`payroll-desktop-note-${row.id}`}
                      name="adjustmentNote"
                      type="text"
                      autoComplete="off"
                      aria-label="Catatan penyesuaian"
                      value={draft.adjustmentNote}
                      onChange={(e) =>
                        onChangeDraft({ ...draft, adjustmentNote: e.target.value })
                      }
                      placeholder="Catatan singkat"
                      className="min-h-9 w-36 rounded-lg border border-alora-border-strong bg-white px-2 py-1 text-xs"
                    />
                  </div>
                ) : (
                  <div>
                    <div
                      className={`tabular-nums ${
                        row.adjustmentRp > 0
                          ? 'font-semibold text-alora-success'
                          : row.adjustmentRp < 0
                            ? 'font-semibold text-alora-danger'
                            : 'text-[#526071]'
                      }`}
                    >
                      {row.adjustmentRp === 0
                        ? 'Rp 0'
                        : `${row.adjustmentRp > 0 ? '+' : ''}${formatRp(row.adjustmentRp, currentUser)}`}
                    </div>
                    {zeroAdjCaption && (
                      <div className="mt-0.5 text-xs text-[#526071]">
                        {zeroAdjCaption}
                      </div>
                    )}
                    {row.adjustmentRp !== 0 && row.adjustmentNote && (
                      <div className="text-xs text-[#334155]">
                        {row.adjustmentNote}
                      </div>
                    )}
                  </div>
                )}
              </td>
              <td className="px-3.5 py-2.5 align-top text-right font-bold tabular-nums text-[#14171A]">
                {formatRp(previewGross, currentUser)}
              </td>
              <td className="px-3.5 py-2.5 align-top text-right">
                {isPaid ? (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-alora-success-border bg-alora-success-soft px-2.5 py-0.5 text-xs font-semibold text-alora-success-ink">
                    <Lock className="h-3 w-3" /> Lunas
                  </span>
                ) : isEditing ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={onSaveEdit}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-alora-navy px-2.5 py-1 text-xs font-semibold text-white hover:bg-alora-navy-light"
                    >
                      <Check className="h-3 w-3" /> Simpan
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeDraft(null)}
                      aria-label="Batal ubah tarif"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-alora-border-strong bg-white text-[#334155]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onBeginEdit(row)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
                  >
                    <Edit3 className="h-3 w-3" /> Tarif / Koreksi
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
  );
};
