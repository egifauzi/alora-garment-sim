import React, { useEffect, useRef } from 'react';
import { Check, Edit3, Lock } from 'lucide-react';
import { EntityThumbnail, MarqueeTextInput, NumericInput } from '../../components/shared';
import { computePieceRateBaseRp, computePieceRateGrossRp } from '../../domain/payrollEngine';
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
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
} from '../../types';
import { formatDateWib, formatRp } from '../../utils/formatters';

export interface PayrollRowDraft {
  rowId: string;
  unitRateRp: string;
  adjustmentRp: string;
  adjustmentNote: string;
  linkedRejectQcId?: string;
}

export type PayrollPresetChipId = '-10%' | '-20%' | '-30%' | '+lembur';

export const PAYROLL_PRESET_CHIPS: ReadonlyArray<{ id: PayrollPresetChipId; label: string }> = [
  { id: '-10%', label: '-10%' },
  { id: '-20%', label: '-20%' },
  { id: '-30%', label: '-30%' },
  { id: '+lembur', label: '+ Lembur' },
];

export function isTailorFaultGradeBRow(row: PieceRateLedgerRow): boolean {
  if (row.gradeAttributed !== 'B') return false;
  if (row.needsTailorFaultAdjustment === true) return true;
  if (row.needsTailorFaultAdjustment === false) return false;
  return row.roleCategory === 'sewing' && row.gradeBReason === 'kesalahan_penjahit';
}

export function applyPayrollPresetChip(
  row: PieceRateLedgerRow,
  draft: PayrollRowDraft,
  preset: PayrollPresetChipId
): PayrollRowDraft {
  const unitRateRp = Math.max(0, Number(draft.unitRateRp) || 0);
  const baseRp = computePieceRateBaseRp({
    roleCategory: row.roleCategory,
    qtyPcs: row.qtyPcs,
    titikKancing: row.titikKancing,
    unitRateRp,
  });
  if (preset === '+lembur') {
    const bonus = Math.max(10_000, Math.round(baseRp * 0.1));
    return {
      ...draft,
      adjustmentRp: String(bonus),
      adjustmentNote: draft.adjustmentNote.trim() || 'Tambahan lembur',
    };
  }
  const pct = preset === '-10%' ? 10 : preset === '-20%' ? 20 : 30;
  const deduction = -Math.round((baseRp * pct) / 100);
  return {
    ...draft,
    adjustmentRp: String(deduction),
    adjustmentNote: draft.adjustmentNote.trim() || `Penyesuaian potongan -${pct}%`,
  };
}

export interface WorkerMobileLedgerCardsProps {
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

export const WorkerMobileLedgerCards: React.FC<WorkerMobileLedgerCardsProps> = ({
  rows, isButtonSection, draft, spkMap, spkMotifMap, modelMap, motifMap,
  currentUser, companySettings, onBeginEdit, onChangeDraft, onSaveEdit,
}) => {
  const cardsWrapRef = useRef<HTMLDivElement | null>(null);
  const editingRowId = draft && rows.some((r) => r.id === draft.rowId) ? draft.rowId : null;

  useEffect(() => {
    if (!editingRowId || typeof window === 'undefined') return;
    const rafId = window.requestAnimationFrame(() => {
      if (!cardsWrapRef.current) return;
      findFirstRevealableField(cardsWrapRef.current, 'input[id^="payroll-mobile-rate-"]')?.focus({
        preventScroll: true,
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [editingRowId]);

  return (
    <div ref={cardsWrapRef} className="alora-odd-last-full grid grid-cols-1 items-start gap-2.5 md:grid-cols-2 lg:hidden">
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
          <div
            key={row.id}
            data-tailor-fault-highlight={tailorFaultPending ? 'true' : undefined}
            data-tailor-fault-adjusted={tailorFaultCorrected ? 'true' : undefined}
            className={`min-w-0 space-y-2.5 rounded-xl border p-3.5 text-xs ${
              tailorFaultPending
                ? 'border-alora-warning-border border-l-4 border-l-alora-danger bg-alora-warning-soft/80'
                : 'border-alora-border bg-alora-linen'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2.5">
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
                  <div className="font-bold text-[#14171A]">
                    <span className="font-mono">{spk?.spkCode ?? row.spkId}</span> • Grade {row.gradeAttributed}
                  </div>
                  <div className="text-xs tabular-nums text-[#334155]">
                    {model?.modelName ?? '-'} ({motif?.motifName ?? '-'}) •{' '}
                    {formatDateWib(row.earnedAt)}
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
                </div>
              </div>
              <span className="shrink-0 font-bold tabular-nums text-alora-navy">
                {formatRp(previewGross, currentUser)}
              </span>
            </div>

            {isEditing ? (
              <div className="space-y-2 border-t border-alora-border pt-2.5">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`payroll-mobile-rate-${row.id}`} className="mb-1 block text-xs font-semibold text-[#334155]">Tarif Satuan (Rp)</label>
                    <NumericInput
                      id={`payroll-mobile-rate-${row.id}`}
                      name="unitRateRp"
                      allowEmpty formatThousands min={0} ariaLabel="Tarif Satuan Rp"
                      value={draft.unitRateRp === '' || !Number.isFinite(Number(draft.unitRateRp)) ? null : Number(draft.unitRateRp)}
                      onChange={(next) => onChangeDraft({ ...draft, unitRateRp: String(next) })}
                      onChangeNullable={(next) => onChangeDraft({ ...draft, unitRateRp: next === null ? '' : String(next) })}
                      inputClassName="rounded-xl px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor={`payroll-mobile-adj-${row.id}`} className="mb-1 block text-xs font-semibold text-[#334155]">Koreksi (+/- Rp)</label>
                    <NumericInput
                      id={`payroll-mobile-adj-${row.id}`}
                      name="adjustmentRp"
                      allowEmpty allowNegative formatThousands showSignToggle ariaLabel="Koreksi Upah Rp"
                      value={draft.adjustmentRp === '' || !Number.isFinite(Number(draft.adjustmentRp)) ? null : Number(draft.adjustmentRp)}
                      onChange={(next) => onChangeDraft({ ...draft, adjustmentRp: String(next) })}
                      onChangeNullable={(next) => onChangeDraft({ ...draft, adjustmentRp: next === null ? '' : String(next) })}
                      inputClassName="rounded-xl px-2.5 text-xs"
                    />
                  </div>
                </div>
                {benchmarkHint && (
                  <div className="rounded-lg border border-alora-border bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155]">
                    {benchmarkHint}
                  </div>
                )}
                <div className="alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
                  {PAYROLL_PRESET_CHIPS.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => onChangeDraft(applyPayrollPresetChip(row, draft, chip.id))}
                      className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2 py-1 text-[0.6875rem] font-semibold tabular-nums text-alora-navy hover:bg-alora-stone sm:min-h-10 sm:px-2.5 sm:text-xs"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
                <div>
                  <label htmlFor={`payroll-mobile-note-${row.id}`} className="sr-only">
                    Catatan penyesuaian
                  </label>
                  <MarqueeTextInput
                    id={`payroll-mobile-note-${row.id}`}
                    name="adjustmentNote"
                    type="text"
                    autoComplete="off"
                    aria-label="Catatan penyesuaian"
                    value={draft.adjustmentNote}
                    onChange={(e) => onChangeDraft({ ...draft, adjustmentNote: e.target.value })}
                    placeholder="Catatan penyesuaian singkat"
                    className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onSaveEdit}
                    className="inline-flex min-h-11 sm:min-h-10 flex-1 items-center justify-center gap-1 rounded-xl bg-alora-navy px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Check className="h-3.5 w-3.5" /> Simpan
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeDraft(null)}
                    className="min-h-11 sm:min-h-10 rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-[#334155]"
                  >
                    Batal
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5 border-t border-alora-border pt-2">
                {zeroAdjCaption && (
                  <div className="text-xs font-medium text-[#526071]">
                    {zeroAdjCaption}
                  </div>
                )}
                {row.adjustmentRp !== 0 && (
                  <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs">
                    <span
                      className={`font-semibold tabular-nums ${
                        row.adjustmentRp > 0 ? 'text-alora-success' : 'text-alora-danger'
                      }`}
                    >
                      Penyesuaian: {row.adjustmentRp > 0 ? '+' : ''}
                      {formatRp(row.adjustmentRp, currentUser)}
                    </span>
                    {row.adjustmentNote && <span className="text-[#334155]">{row.adjustmentNote}</span>}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs tabular-nums text-[#334155]">
                    {isButtonSection
                      ? `${row.qtyPcs}x${row.titikKancing} ttk @ ${formatRp(row.unitRateRp, currentUser)}`
                      : `${row.qtyPcs} pcs @ ${formatRp(row.unitRateRp, currentUser)}`}
                  </span>
                  {isPaid ? (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-alora-success-border bg-alora-success-soft px-2 py-0.5 text-xs font-semibold text-alora-success-ink">
                      <Lock className="h-3 w-3" /> Lunas
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onBeginEdit(row)}
                      className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-1 text-xs font-semibold text-alora-navy"
                    >
                      <Edit3 className="h-3 w-3" /> Ubah Tarif
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
