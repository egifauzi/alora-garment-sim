import React from 'react';
import { AlertTriangle, CheckCircle2, Layers, QrCode } from 'lucide-react';
import type {
  FgTrackingMode, GarmentSize, QcSizeCell, QcSizeMatrix, SizeCutBreakdown,
} from '../../types';
import { AtelierChoiceCard, NumericInput, StatusBadge } from '../../components/shared';
import { formatQty } from '../../utils/formatters';
import { formatCuttingSizeReference } from '../../utils/sizeBreakdownFormatters';
import { formatSizeCountsCompact } from '../../domain/qcSizeAndReworkEngine';

export interface QcSizeMatrixSectionProps {
  canWrite: boolean;
  activeSizes: readonly GarmentSize[];
  sizeCutBreakdown?: SizeCutBreakdown;
  tailorRemainingBySize?: Partial<Record<GarmentSize, number>>;
  matrix: QcSizeMatrix;
  uninspectedCap: number;
  fillableGradeA: number;
  totalGradeA: number;
  totalGradeB: number;
  totalRework: number;
  totalReject: number;
  permakMetersUsed: number;
  permakBalanceMeters: number;
  fgTrackingMode: FgTrackingMode;
  fgRackLocation: string;
  gradeBRackLocation: string;
  onChangeCell: (size: GarmentSize, field: keyof QcSizeCell, value: number) => void;
  onFastFillGradeA: () => void;
  onFillSizeGradeA?: (size: GarmentSize, addQty: number) => void;
  onChangePermakMetersUsed: (meters: number) => void;
  onChangeFgTrackingMode: (mode: FgTrackingMode) => void;
  onChangeFgRackLocation: (rack: string) => void;
  onChangeGradeBRackLocation: (rack: string) => void;
}

export const QcSizeMatrixSection: React.FC<QcSizeMatrixSectionProps> = ({
  canWrite, activeSizes, sizeCutBreakdown, tailorRemainingBySize, matrix, uninspectedCap, fillableGradeA,
  totalGradeA, totalGradeB, totalRework, totalReject, permakMetersUsed, permakBalanceMeters,
  fgTrackingMode, fgRackLocation, gradeBRackLocation, onChangeCell, onFastFillGradeA, onFillSizeGradeA,
  onChangePermakMetersUsed, onChangeFgTrackingMode, onChangeFgRackLocation, onChangeGradeBRackLocation,
}) => {
  const disabled = !canWrite || uninspectedCap <= 0;
  const cuttingRef = formatCuttingSizeReference(sizeCutBreakdown);
  const tailorRef = formatSizeCountsCompact(tailorRemainingBySize);
  const isSingleSize = activeSizes.length === 1;
  const isMultiSize = activeSizes.length > 1;
  const remainingGradeASlot = Math.max(0, fillableGradeA - totalGradeA);
  const permakExceeded = totalRework > 0 && permakMetersUsed > permakBalanceMeters + 1e-6;
  const hasFgOutput = totalGradeA + totalGradeB > 0;
  const xlGridCols = isMultiSize
    ? 'xl:grid-cols-[112px_repeat(4,minmax(0,1fr))]'
    : 'xl:grid-cols-[64px_repeat(4,minmax(0,1fr))]';

  return (
    <div className="space-y-3.5">
      <div className="overflow-hidden rounded-xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#14171A]">
              <Layers className="h-3.5 w-3.5 shrink-0 text-alora-navy" aria-hidden="true" />
              <span>Matriks Sortir QC per Ukuran</span>
            </div>
            {cuttingRef ? (
              <p className="mt-0.5 text-xs tabular-nums text-[#334155]">
                Acuan Potong: <strong className="text-alora-navy">{cuttingRef}</strong>
              </p>
            ) : null}
            {tailorRef ? (
              <p className="mt-0.5 text-xs tabular-nums text-[#334155]">
                Jatah penjahit (sisa QC): <strong className="text-alora-navy">{tailorRef}</strong>
              </p>
            ) : null}
          </div>
          {canWrite && uninspectedCap > 0 && isSingleSize ? (
            <button
              type="button"
              disabled={remainingGradeASlot <= 0}
              onClick={() =>
                onFillSizeGradeA
                  ? onFillSizeGradeA(activeSizes[0], remainingGradeASlot)
                  : onFastFillGradeA()
              }
              className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-alora-success-border bg-white px-3 py-1.5 text-xs font-semibold tabular-nums text-alora-success-ink hover:bg-alora-success-soft disabled:cursor-not-allowed disabled:opacity-45"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Isi Sisa ke Grade A ({remainingGradeASlot})</span>
            </button>
          ) : canWrite && uninspectedCap > 0 && isMultiSize ? (
            <p className="text-xs text-[#334155]">
              Isi sesuai fisik per ukuran, atau ketuk Isi Sisa pada baris ukuran.
            </p>
          ) : null}
        </div>

        <div className={`hidden xl:grid ${xlGridCols} xl:gap-2 border-b border-alora-gold/40 bg-alora-navy px-3 py-2 text-xs font-semibold text-white`}>
          <span>Ukuran</span><span>Grade A</span><span>Grade B</span><span>Rework</span><span>Reject</span>
        </div>

        <div className="divide-y divide-alora-border">
          {activeSizes.map((sz, idx) => {
            const cell = matrix[sz] ?? { gradeA: 0, gradeB: 0, rework: 0, reject: 0 };
            const cutQty = sizeCutBreakdown?.[sz] ?? 0;
            const hasTailorRemaining = tailorRemainingBySize !== undefined;
            const tailorRemQty = hasTailorRemaining ? (tailorRemainingBySize[sz] ?? 0) : 0;
            const rowUsed = cell.gradeA + cell.gradeB + cell.rework + cell.reject;
            const rowFillable = hasTailorRemaining
              ? Math.min(remainingGradeASlot, Math.max(0, tailorRemQty - rowUsed))
              : remainingGradeASlot;
            const slug = sz.toLowerCase();
            const gradeAId = idx === 0 ? 'final-qc-grade-a' : `final-qc-size-${slug}-grade-a`;
            const gradeBId = `final-qc-size-${slug}-grade-b`;
            const reworkId = `final-qc-size-${slug}-rework`;
            const rejectId = `final-qc-size-${slug}-reject`;

            return (
              <div key={sz} className={`space-y-2.5 p-3 xl:grid ${xlGridCols} xl:items-center xl:gap-2 xl:space-y-0`}>
                <div className="flex flex-wrap items-center justify-between gap-2 xl:block">
                  <div className="flex items-center gap-2 xl:block">
                    <span className="inline-flex items-center rounded-lg border border-alora-border bg-alora-linen px-2.5 py-1 text-xs font-bold tracking-[0.02em] tabular-nums text-alora-navy">
                      {sz}
                    </span>
                    <div className="flex items-center gap-2 text-xs tabular-nums xl:mt-1 xl:block">
                      {hasTailorRemaining ? (
                        <span className="font-semibold text-alora-navy xl:block">Sisa {tailorRemQty}</span>
                      ) : null}
                      {cutQty > 0 ? (
                        <span className="text-[#526071] xl:block">Potong {cutQty}</span>
                      ) : null}
                    </div>
                  </div>
                  {canWrite && uninspectedCap > 0 && isMultiSize ? (
                    <button
                      type="button"
                      disabled={disabled || rowFillable <= 0}
                      onClick={() => onFillSizeGradeA?.(sz, rowFillable)}
                      className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-alora-success-border bg-white px-2.5 py-1 text-[0.6875rem] font-semibold tabular-nums text-alora-success-ink hover:bg-alora-success-soft disabled:cursor-not-allowed disabled:opacity-45 xl:mt-1.5 xl:w-full xl:px-2"
                    >
                      + Isi Sisa ({rowFillable})
                    </button>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-2.5 xl:contents">
                  <div>
                    <label htmlFor={gradeAId} className="mb-1 block text-xs font-semibold text-alora-success-ink xl:sr-only">
                      Grade A ({sz})
                    </label>
                    <NumericInput
                      id={gradeAId} name={`qcSize_${sz}_gradeA`} value={cell.gradeA}
                      onChange={(v) => onChangeCell(sz, 'gradeA', v)} min={0} max={uninspectedCap} showStepper disabled={disabled}
                      ariaLabel={idx === 0 ? 'Lolos Grade A (Pcs)' : `Grade A Ukuran ${sz} (Pcs)`}
                      inputClassName="rounded-xl border-alora-success-border font-bold text-[#14171A]"
                    />
                  </div>
                  <div>
                    <label htmlFor={gradeBId} className="mb-1 block text-xs font-semibold text-alora-warning-ink xl:sr-only">
                      Grade B ({sz})
                    </label>
                    <NumericInput
                      id={gradeBId} name={`qcSize_${sz}_gradeB`} value={cell.gradeB}
                      onChange={(v) => onChangeCell(sz, 'gradeB', v)} min={0} max={uninspectedCap} showStepper disabled={disabled}
                      ariaLabel={`Grade B Ukuran ${sz} (Pcs)`}
                      inputClassName="rounded-xl border-alora-border-strong font-bold text-[#14171A]"
                    />
                  </div>
                  <div>
                    <label htmlFor={reworkId} className="mb-1 block text-xs font-semibold text-[#14171A] xl:sr-only">
                      Rework ({sz})
                    </label>
                    <NumericInput
                      id={reworkId} name={`qcSize_${sz}_rework`} value={cell.rework}
                      onChange={(v) => onChangeCell(sz, 'rework', v)} min={0} max={uninspectedCap} showStepper disabled={disabled}
                      ariaLabel={`Rework Ukuran ${sz} (Pcs)`}
                      inputClassName="rounded-xl font-bold text-[#14171A]"
                    />
                  </div>
                  <div>
                    <label htmlFor={rejectId} className="mb-1 block text-xs font-semibold text-alora-danger-ink xl:sr-only">
                      Reject ({sz})
                    </label>
                    <NumericInput
                      id={rejectId} name={`qcSize_${sz}_reject`} value={cell.reject}
                      onChange={(v) => onChangeCell(sz, 'reject', v)} min={0} max={uninspectedCap} showStepper disabled={disabled}
                      ariaLabel={`Reject Ukuran ${sz} (Pcs)`}
                      inputClassName="rounded-xl border-alora-danger-border font-bold text-[#14171A]"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-alora-border bg-alora-linen px-3.5 py-2.5 text-xs tabular-nums">
          <span className="font-bold text-[#14171A]">Total Matriks</span>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge label={`Grade A: ${totalGradeA}`} tone={totalGradeA > 0 ? 'success' : 'neutral'} size="sm" />
            <StatusBadge label={`Grade B: ${totalGradeB}`} tone={totalGradeB > 0 ? 'warning' : 'neutral'} size="sm" />
            <StatusBadge label={`Rework: ${totalRework}`} tone={totalRework > 0 ? 'gold' : 'neutral'} size="sm" />
            <StatusBadge label={`Reject: ${totalReject}`} tone={totalReject > 0 ? 'danger' : 'neutral'} size="sm" />
          </div>
        </div>
      </div>

      {totalRework > 0 ? (
        <div className="space-y-2.5 rounded-xl border border-alora-warning-border bg-alora-warning-soft p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="final-qc-permak-meters" className="text-xs font-bold text-alora-warning-ink">
              Pemakaian Kain Permak (Meter, opsional default 0)
            </label>
            <StatusBadge label={`Cadangan Permak: ${formatQty(permakBalanceMeters, 'm')}`} tone={permakBalanceMeters > 0 ? 'gold' : 'neutral'} size="sm" />
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:items-center">
            <NumericInput
              id="final-qc-permak-meters" name="permakMetersUsed" value={permakMetersUsed}
              onChange={onChangePermakMetersUsed} min={0} max={Math.max(permakBalanceMeters, 0)}
              allowDecimal step={0.1} maxDecimals={2} showStepper disabled={!canWrite}
              ariaLabel="Pemakaian Kain Permak (Meter)" inputClassName="rounded-xl text-xs font-bold text-[#14171A]"
            />
            <p className="text-xs text-alora-warning-ink">
              Biarkan 0 m bila perbaikan jahitan tidak memakai kain pengganti.
            </p>
          </div>
          {permakExceeded ? (
            <div className="flex items-center gap-1.5 rounded-lg border border-alora-danger-border bg-alora-danger-soft px-3 py-2 text-xs font-semibold text-alora-danger-ink">
              <AlertTriangle className="h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
              <span>Pemakaian kain permak melebihi saldo ({formatQty(permakBalanceMeters, 'm')}). Kurangi meter atau set 0 m.</span>
            </div>
          ) : null}
        </div>
      ) : null}

      {hasFgOutput ? (
        <div className="space-y-3 rounded-xl border border-alora-border bg-alora-linen p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div id="qc-fg-tracking-group" className="flex items-center gap-1.5 text-xs font-bold text-[#14171A]">
              <QrCode className="h-3.5 w-3.5 shrink-0 text-alora-navy" aria-hidden="true" />
              <span>Pelacakan Label QR Barang Jadi</span>
            </div>
            <span className="text-xs text-[#334155]">Otomatis 1 batch QR per ukuran &amp; grade</span>
          </div>
          <div role="radiogroup" aria-labelledby="qc-fg-tracking-group" className="alora-choice-group grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <AtelierChoiceCard mode="radio" selected={fgTrackingMode === 'batch'} onSelect={() => onChangeFgTrackingMode('batch')} disabled={!canWrite} label="Per-Batch per Ukuran" subtitle="1 label QR master per ukuran & grade" className="min-h-14" />
            <AtelierChoiceCard mode="radio" selected={fgTrackingMode === 'per_pcs'} onSelect={() => onChangeFgTrackingMode('per_pcs')} disabled={!canWrite} label="Per-Pcs Polybag" subtitle="QR unik tiap pcs per ukuran & grade" className="min-h-14" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {totalGradeA > 0 ? (
              <div>
                <label htmlFor="final-qc-rack-a" className="mb-1 block text-xs font-semibold text-[#14171A]">Rak Grade A</label>
                <input
                  id="final-qc-rack-a" name="fgRackLocation" type="text" autoComplete="off" disabled={!canWrite}
                  value={fgRackLocation} onChange={(e) => onChangeFgRackLocation(e.target.value.toUpperCase())} placeholder="BP-FG-A1"
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs font-bold uppercase tracking-[0.02em] tabular-nums text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60"
                />
              </div>
            ) : null}
            {totalGradeB > 0 ? (
              <div>
                <label htmlFor="final-qc-rack-b" className="mb-1 block text-xs font-semibold text-[#14171A]">Rak Grade B</label>
                <input
                  id="final-qc-rack-b" name="gradeBRackLocation" type="text" autoComplete="off" disabled={!canWrite}
                  value={gradeBRackLocation} onChange={(e) => onChangeGradeBRackLocation(e.target.value.toUpperCase())} placeholder="BP-FG-GRADE-B"
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs font-bold uppercase tracking-[0.02em] tabular-nums text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60"
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
};
