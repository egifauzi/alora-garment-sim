import React, { useEffect, useRef } from 'react';
import { Check, Edit3, Lock } from 'lucide-react';
import { EntityThumbnail, NumericInput } from '../../components/shared';
import { computePieceRateGrossRp } from '../../domain/payrollEngine';
import { findFirstRevealableField } from '../../hooks/useFormRevealAndFocus';
import type {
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
}

interface WorkerMobileLedgerCardsProps {
  rows: PieceRateLedgerRow[];
  isButtonSection: boolean;
  draft: PayrollRowDraft | null;
  spkMap: Map<string, ProductionSpk>;
  spkMotifMap: Map<string, SpkMotifItem>;
  modelMap: Map<string, MasterModel>;
  motifMap: Map<string, FabricMotif>;
  currentUser: UserProfile;
  onBeginEdit: (row: PieceRateLedgerRow) => void;
  onChangeDraft: (next: PayrollRowDraft | null) => void;
  onSaveEdit: () => void;
}

export const WorkerMobileLedgerCards: React.FC<WorkerMobileLedgerCardsProps> = ({
  rows,
  isButtonSection,
  draft,
  spkMap,
  spkMotifMap,
  modelMap,
  motifMap,
  currentUser,
  onBeginEdit,
  onChangeDraft,
  onSaveEdit,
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
    <div ref={cardsWrapRef} className="space-y-2.5 md:hidden">
      {rows.map((row) => {
        const spk = spkMap.get(row.spkId);
        const sm = spkMotifMap.get(row.spkMotifId);
        const model = modelMap.get(row.modelId);
        const motif = sm ? motifMap.get(sm.motifId) : undefined;
        const isEditing = draft?.rowId === row.id;
        const isPaid = row.status === 'paid';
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
            className="space-y-2.5 rounded-xl border border-alora-border bg-alora-linen p-3.5 text-xs"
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
                      allowEmpty formatThousands min={0} ariaLabel="Tarif Satuan Rp"
                      value={draft.unitRateRp === '' || !Number.isFinite(Number(draft.unitRateRp)) ? null : Number(draft.unitRateRp)}
                      onChange={(next) => onChangeDraft({ ...draft, unitRateRp: String(next) })}
                      onChangeNullable={(next) => onChangeDraft({ ...draft, unitRateRp: next === null ? '' : String(next) })}
                      inputClassName="rounded-xl px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#334155]">Koreksi (+/- Rp)</label>
                    <NumericInput
                      allowEmpty allowNegative formatThousands showSignToggle ariaLabel="Koreksi Upah Rp"
                      value={draft.adjustmentRp === '' || !Number.isFinite(Number(draft.adjustmentRp)) ? null : Number(draft.adjustmentRp)}
                      onChange={(next) => onChangeDraft({ ...draft, adjustmentRp: String(next) })}
                      onChangeNullable={(next) => onChangeDraft({ ...draft, adjustmentRp: next === null ? '' : String(next) })}
                      inputClassName="rounded-xl px-2.5 text-xs"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  aria-label="Catatan penyesuaian"
                  value={draft.adjustmentNote}
                  onChange={(e) =>
                    onChangeDraft({ ...draft, adjustmentNote: e.target.value })
                  }
                  placeholder="Catatan penyesuaian singkat"
                  className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs"
                />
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
                    {row.adjustmentNote && (
                      <span className="text-[#334155]">{row.adjustmentNote}</span>
                    )}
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
