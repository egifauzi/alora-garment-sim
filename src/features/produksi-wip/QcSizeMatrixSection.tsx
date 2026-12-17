import React from 'react';
import { AlertTriangle, CheckCircle2, Layers, QrCode } from 'lucide-react';
import type {
  FgTrackingMode, GarmentSize, QcSizeCell, QcSizeMatrix, SizeCutBreakdown,
} from '../../types';
import { AtelierChoiceCard, NumericInput, StatusBadge } from '../../components/shared';
import { formatQty } from '../../utils/formatters';
import { formatCuttingSizeReference, formatGarmentSizeDisplay } from '../../utils/sizeBreakdownFormatters';
import { formatSizeCountsCompact } from '../../domain/qcSizeAndReworkEngine';
import type { AssignmentQcRemainingSummary } from '../../domain/sewingSizeQuotaHelper';
import { formatAssignmentQcRemainingLabel } from './qcOversizeHelpers';

export interface QcSizeMatrixSectionProps {
  canWrite: boolean;
  activeSizes: readonly GarmentSize[];
  sizeCutBreakdown?: SizeCutBreakdown;
  tailorRemainingBySize?: Partial<Record<GarmentSize, number>>;
  tailorRemainingSummary?: AssignmentQcRemainingSummary;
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
  canWrite, activeSizes, sizeCutBreakdown, tailorRemainingBySize, tailorRemainingSummary,
  matrix, uninspectedCap, fillableGradeA, totalGradeA, totalGradeB, totalRework, totalReject,
  permakMetersUsed, permakBalanceMeters, fgTrackingMode, fgRackLocation, gradeBRackLocation,
  onChangeCell, onFastFillGradeA, onFillSizeGradeA, onChangePermakMetersUsed,
  onChangeFgTrackingMode, onChangeFgRackLocation, onChangeGradeBRackLocation,
}) => {
  const disabled = !canWrite || uninspectedCap <= 0;
  const cuttingRef = formatCuttingSizeReference(sizeCutBreakdown);
  const tailorRef = tailorRemainingSummary?.hasReconciliationDrift
    ? formatAssignmentQcRemainingLabel(tailorRemainingSummary)
    : formatSizeCountsCompact(tailorRemainingBySize);
  const hasDrift = Boolean(tailorRemainingSummary?.hasReconciliationDrift);
  const isSingleSize = activeSizes.length === 1;
  const isAllSizeOnly = isSingleSize && activeSizes[0] === 'ALL';
  const isMultiSize = activeSizes.length > 1;
  const remainingGradeASlot = Math.max(0, fillableGradeA - totalGradeA);
  const permakExceeded = totalRework > 0 && permakMetersUsed > permakBalanceMeters + 1e-6;
  const hasFgOutput = totalGradeA + totalGradeB > 0;

  return (
    <div className="space-y-3.5">
      <div className="overflow-hidden rounded-xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#14171A]">
              <Layers className="h-3.5 w-3.5 shrink-0 text-alora-navy" aria-hidden="true" />
              <span>{isAllSizeOnly ? 'Sortir QC — All Size (Satu Ukuran)' : 'Matriks Sortir QC per Ukuran'}</span>
            </div>
            {cuttingRef ? (
              <p className="mt-0.5 text-xs tabular-nums text-[#334155]">
                Acuan Potong: <strong className="text-alora-navy">{cuttingRef}</strong>
              </p>
            ) : null}
            {tailorRef ? (
              <p className="mt-0.5 text-xs tabular-nums text-[#334155]">
                Jatah penjahit (sisa QC): <strong className={hasDrift ? 'text-alora-warning-ink' : 'text-alora-navy'}>{tailorRef}</strong>
              </p>
            ) : null}
            {hasDrift ? (
              <p className="mt-0.5 text-[0.6875rem] font-semibold tabular-nums text-alora-warning-ink">
                Sisa total belum QC: {uninspectedCap} Pcs (sebelumnya ada ukuran melebihi jatah).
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
            <p className="text-xs font-medium tabular-nums text-[#334155]">
              Kuota Grade A bersama:{' '}
              <strong className="text-alora-navy">{remainingGradeASlot} Pcs</strong>{' '}
              (dipakai bergantian antar ukuran).
            </p>
          ) : null}
        </div>

        <div className="divide-y divide-alora-border">
          {activeSizes.map((sz, idx) => {
            const cell = matrix[sz] ?? { gradeA: 0, gradeB: 0, rework: 0, reject: 0 };
            const cutQty = sizeCutBreakdown?.[sz] ?? 0;
            const hasTailorRemaining = tailorRemainingBySize !== undefined;
            const tailorRemQty = hasTailorRemaining ? (tailorRemainingBySize[sz] ?? 0) : 0;
            const priorOvershoot = tailorRemainingSummary?.overshootBySize[sz] ?? 0;
            const rowUsed = cell.gradeA + cell.gradeB + cell.rework + cell.reject;
            const isRowOversize = hasTailorRemaining && rowUsed > tailorRemQty;
            const tailorRowRem = Math.max(0, tailorRemQty - rowUsed);
            const rowFillable = hasTailorRemaining
              ? Math.min(remainingGradeASlot, tailorRowRem)
              : remainingGradeASlot;
            const isSharedCap = !hasTailorRemaining || tailorRowRem > remainingGradeASlot;
            const slug = sz.toLowerCase();
            const gradeAId = idx === 0 ? 'final-qc-grade-a' : `final-qc-size-${slug}-grade-a`;
            const gradeBId = `final-qc-size-${slug}-grade-b`;
            const reworkId = `final-qc-size-${slug}-rework`;
            const rejectId = `final-qc-size-${slug}-reject`;
            const sizeDisplay = sz === 'ALL' ? 'All Size (Satu Ukuran)' : formatGarmentSizeDisplay(sz);
            const shortSize = formatGarmentSizeDisplay(sz);

            return (
              <div
                key={sz}
                className={`space-y-2.5 p-2.5 sm:p-3 ${
                  isRowOversize
                    ? 'border-l-4 border-l-alora-warning-border bg-alora-warning-soft text-alora-warning-ink'
                    : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-lg border border-alora-border bg-alora-linen px-2.5 py-1 text-xs font-bold tracking-[0.02em] tabular-nums text-alora-navy">
                      {sizeDisplay}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                      {hasTailorRemaining ? (
                        priorOvershoot > 0 ? (
                          <span className="rounded-md border border-alora-warning-border bg-alora-warning-soft px-1.5 py-0.5 text-[0.6875rem] font-semibold text-alora-warning-ink">
                            Sisa 0 (+{priorOvershoot} lebih)
                          </span>
                        ) : hasDrift ? (
                          <span className="font-semibold text-alora-warning-ink">
                            Maks {tailorRemQty} (sisa total {uninspectedCap})
                          </span>
                        ) : (
                          <span className="font-semibold text-alora-navy">Sisa {tailorRemQty}</span>
                        )
                      ) : null}
                      {cutQty > 0 ? (
                        <span className="text-[#526071]">Potong {cutQty}</span>
                      ) : null}
                      {isAllSizeOnly ? (
                        <span className="text-[0.6875rem] text-[#526071]">
                          Satu ukuran standar, bukan campur S–XL
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {canWrite && uninspectedCap > 0 && isMultiSize ? (
                    <button
                      type="button"
                      disabled={disabled || rowFillable <= 0}
                      onClick={() => onFillSizeGradeA?.(sz, rowFillable)}
                      className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-alora-success-border bg-white px-2.5 py-1 text-[0.6875rem] font-semibold tabular-nums text-alora-success-ink hover:bg-alora-success-soft disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {isSharedCap
                        ? `+ Isi ${shortSize} (maks ${rowFillable} kuota bersama)`
                        : `+ Isi Sisa ${shortSize} (${rowFillable} dr kuota ${remainingGradeASlot})`}
                    </button>
                  ) : null}
                </div>

                {isRowOversize ? (
                  <div className="flex items-center gap-1.5 rounded-lg border border-alora-warning-border bg-white/80 px-2.5 py-1.5 text-[0.6875rem] font-semibold tabular-nums text-alora-warning-ink">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-alora-warning" aria-hidden="true" />
                    <span>
                      {shortSize}: {rowUsed} pcs melebihi jatah {tailorRemQty} pcs (+{rowUsed - tailorRemQty} pcs). Tetap dapat disimpan selama total tidak melebihi {uninspectedCap} pcs.
                    </span>
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <div className="min-w-0">
                    <label htmlFor={gradeAId} className="mb-1 block text-xs font-semibold text-alora-success-ink">
                      {isAllSizeOnly ? 'Grade A' : `Grade A (${shortSize})`}
                    </label>
                    <NumericInput
                      id={gradeAId} name={`qcSize_${sz}_gradeA`} value={cell.gradeA}
                      onChange={(v) => onChangeCell(sz, 'gradeA', v)} min={0} max={uninspectedCap} showStepper disabled={disabled}
                      ariaLabel={idx === 0 ? 'Lolos Grade A (Pcs)' : `Grade A Ukuran ${shortSize} (Pcs)`}
                      inputClassName={`rounded-xl font-bold text-[#14171A] ${isRowOversize && cell.gradeA > 0 ? 'border-alora-warning-border bg-white' : 'border-alora-success-border'}`}
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor={gradeBId} className="mb-1 block text-xs font-semibold text-alora-warning-ink">
                      {isAllSizeOnly ? 'Grade B' : `Grade B (${shortSize})`}
                    </label>
                    <NumericInput
                      id={gradeBId} name={`qcSize_${sz}_gradeB`} value={cell.gradeB}
                      onChange={(v) => onChangeCell(sz, 'gradeB', v)} min={0} max={uninspectedCap} showStepper disabled={disabled}
                      ariaLabel={`Grade B Ukuran ${shortSize} (Pcs)`}
                      inputClassName={`rounded-xl font-bold text-[#14171A] ${isRowOversize && cell.gradeB > 0 ? 'border-alora-warning-border bg-white' : 'border-alora-border-strong'}`}
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor={reworkId} className="mb-1 block text-xs font-semibold text-[#14171A]">
                      {isAllSizeOnly ? 'Permak / Rework' : `Rework (${shortSize})`}
                    </label>
                    <NumericInput
                      id={reworkId} name={`qcSize_${sz}_rework`} value={cell.rework}
                      onChange={(v) => onChangeCell(sz, 'rework', v)} min={0} max={uninspectedCap} showStepper disabled={disabled}
                      ariaLabel={`Rework Ukuran ${shortSize} (Pcs)`}
                      inputClassName={`rounded-xl font-bold text-[#14171A] ${isRowOversize && cell.rework > 0 ? 'border-alora-warning-border bg-white' : ''}`}
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor={rejectId} className="mb-1 block text-xs font-semibold text-alora-danger-ink">
                      {isAllSizeOnly ? 'Reject' : `Reject (${shortSize})`}
                    </label>
                    <NumericInput
                      id={rejectId} name={`qcSize_${sz}_reject`} value={cell.reject}
                      onChange={(v) => onChangeCell(sz, 'reject', v)} min={0} max={uninspectedCap} showStepper disabled={disabled}
                      ariaLabel={`Reject Ukuran ${shortSize} (Pcs)`}
                      inputClassName={`rounded-xl font-bold text-[#14171A] ${isRowOversize && cell.reject > 0 ? 'border-alora-warning-border bg-white' : 'border-alora-danger-border'}`}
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
          <div className="alora-odd-last-full-all grid grid-cols-1 gap-3 sm:grid-cols-2">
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
