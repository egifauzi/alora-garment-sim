import React, { useId, useMemo } from 'react';
import { AlertTriangle, CircleDot } from 'lucide-react';
import type {
  ButtoningAssignment,
  FabricMotif,
  PieceRateLedgerRow,
  QcInspection,
  Worker,
} from '../../types';
import {
  computeButtoningBatchFifoStatuses,
  sortMotifButtoningChronological,
} from '../../domain/buttoningFifoEngine';
import { formatQty } from '../../utils/formatters';
import { AloraSelect, NumericInput, type AloraSelectOption } from '../../components/shared';

export interface FinalQcButtoningSelectorProps {
  titikKancing: number;
  spkMotifId: string;
  buttoningAssignments: ButtoningAssignment[];
  qcInspections: QcInspection[];
  pieceRateLedger?: PieceRateLedgerRow[];
  motif?: FabricMotif;
  workers: Worker[];
  value: string;
  onChange: (buttoningAssignmentId: string) => void;
  disabled?: boolean;
  defaultOpen?: boolean;
  uninspectedCap?: number;
}

export const FinalQcButtoningSelector: React.FC<FinalQcButtoningSelectorProps> = ({
  titikKancing,
  spkMotifId,
  buttoningAssignments,
  qcInspections,
  pieceRateLedger,
  motif,
  workers,
  value,
  onChange,
  disabled = false,
  defaultOpen = false,
  uninspectedCap,
}) => {
  const selectId = useId();

  const { activeBatches, statusMap, totalRemainingPcs } = useMemo(() => {
    if (titikKancing <= 0 || !spkMotifId) {
      return {
        activeBatches: [] as ButtoningAssignment[],
        statusMap: new Map<string, { remainingPcs: number }>(),
        totalRemainingPcs: 0,
      };
    }
    const statuses = computeButtoningBatchFifoStatuses({
      buttoningAssignments,
      qcInspections,
      pieceRateLedger,
    });
    const ordered = sortMotifButtoningChronological(buttoningAssignments, spkMotifId);
    const active = ordered.filter((ba) => (statuses.get(ba.id)?.remainingPcs ?? ba.qtyPcs) > 0);
    const totalRem = active.reduce(
      (s, ba) => s + (statuses.get(ba.id)?.remainingPcs ?? ba.qtyPcs),
      0
    );
    return { activeBatches: active, statusMap: statuses, totalRemainingPcs: totalRem };
  }, [titikKancing, spkMotifId, buttoningAssignments, qcInspections, pieceRateLedger]);

  const options = useMemo<AloraSelectOption[]>(() => {
    if (activeBatches.length <= 1) return [];
    const thumbFields = motif
      ? {
          thumbnailSrc: motif.photoUrl,
          thumbnailAlt: motif.motifName,
          thumbnailColorHint: motif.colorVariant,
          thumbnailInitials: motif.motifCode,
          showThumbnail: true,
        }
      : {};
    const fifoOption: AloraSelectOption = {
      value: '',
      label: 'Otomatis Urut FIFO (Disarankan)',
      sublabel: 'Alokasi kuota kancing berurutan dari kloter paling awal',
      badge: `Total ${totalRemainingPcs} Pcs`,
      ...thumbFields,
    };
    const batchOptions = activeBatches.map((ba, idx): AloraSelectOption => {
      const rem = statusMap.get(ba.id)?.remainingPcs ?? ba.qtyPcs;
      const opLubang = workers.find((w) => w.id === ba.lubangWorkerId);
      const opPasang = workers.find((w) => w.id === ba.pasangWorkerId);
      const operatorText =
        ba.mode === 'combined' || ba.lubangWorkerId === ba.pasangWorkerId
          ? `${opLubang?.fullName ?? ba.lubangWorkerId} (1 Op Gabungan)`
          : `Lubang: ${opLubang?.fullName ?? ba.lubangWorkerId} • Pasang: ${opPasang?.fullName ?? ba.pasangWorkerId}`;
      return {
        value: ba.id,
        label: `Kloter #${idx + 1} — ${operatorText}`,
        sublabel: `Kapasitas awal ${ba.qtyPcs} Pcs • ${ba.titikKancing} titik/baju`,
        badge: `Sisa ${rem} Pcs`,
        ...thumbFields,
      };
    });
    return [fifoOption, ...batchOptions];
  }, [activeBatches, statusMap, totalRemainingPcs, workers, motif]);

  if (titikKancing <= 0) return null;

  const shortagePcs =
    uninspectedCap !== undefined ? Math.max(0, uninspectedCap - totalRemainingPcs) : 0;
  const isShort = shortagePcs > 0;
  const shortageText = `Sisa ${shortagePcs} Pcs belum dikancing dan belum bisa lolos Grade A.`;

  if (activeBatches.length <= 1) {
    const batchDesc = activeBatches.length === 1 ? '1 kloter' : 'belum ada kloter selesai';
    return (
      <div
        role="status"
        className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium tabular-nums ${
          isShort
            ? 'border-alora-warning-border bg-alora-warning-soft text-alora-warning-ink'
            : 'border-alora-border bg-alora-linen text-[#14171A]'
        }`}
      >
        <CircleDot
          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${isShort ? 'text-alora-warning' : 'text-alora-navy'}`}
          aria-hidden="true"
        />
        <span>
          Sudah dikancing: <strong className="font-semibold">{totalRemainingPcs} Pcs</strong> ({batchDesc}).
          {isShort ? ` ${shortageText}` : ''}
        </span>
      </div>
    );
  }

  const effectiveValue = activeBatches.some((b) => b.id === value) ? value : '';

  return (
    <div className="space-y-2">
      <div className="rounded-xl border border-alora-border bg-alora-linen p-3.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={selectId} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14171A]">
            <CircleDot className="h-3.5 w-3.5 text-alora-navy" />
            <span>Batch / Operator Proses Kancing</span>
          </label>
          <span className="text-xs font-semibold tabular-nums text-alora-navy">
            Sisa Siap QC: {totalRemainingPcs} Pcs ({activeBatches.length} Kloter)
          </span>
        </div>
        <AloraSelect
          id={selectId}
          aria-label="Pilih Batch atau Operator Kancing"
          value={effectiveValue}
          onChange={(e) => onChange(e.target.value)}
          options={options}
          searchable
          searchPlaceholder="Cari batch atau operator kancing..."
          showSelectedThumbnail={Boolean(motif)}
          disabled={disabled}
          defaultOpen={defaultOpen}
          className="w-full min-w-0 font-semibold"
        />
      </div>
      {isShort ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-alora-warning-border bg-alora-warning-soft px-3.5 py-2.5 text-xs font-medium tabular-nums text-alora-warning-ink"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-alora-warning" aria-hidden="true" />
          <span>{shortageText}</span>
        </div>
      ) : null}
    </div>
  );
};

export interface QcPanelReworkSectionProps {
  canWrite: boolean;
  uninspectedCap: number;
  reworkPanelPcs: number;
  permakMetersUsed: number;
  permakBalanceMeters: number;
  panelReworkBlocked: boolean;
  onChangeReworkPanelPcs: (val: number) => void;
  onChangePermakMetersUsed: (val: number) => void;
  onRouteToGradeB: (kind: 'habis_bahan' | 'kesalahan_penjahit') => void;
}

export const QcPanelReworkSection: React.FC<QcPanelReworkSectionProps> = ({
  canWrite,
  uninspectedCap,
  reworkPanelPcs,
  permakMetersUsed,
  permakBalanceMeters,
  panelReworkBlocked,
  onChangeReworkPanelPcs,
  onChangePermakMetersUsed,
  onRouteToGradeB,
}) => (
  <div className="rounded-xl border border-alora-warning-border bg-alora-warning-soft p-3.5 space-y-2.5">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-bold text-alora-warning-ink">Rework Ganti Panel (pakai kain permak)</span>
      <span className="text-xs font-semibold tabular-nums text-alora-warning-ink">
        Saldo: {formatQty(permakBalanceMeters, 'm')}
      </span>
    </div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div>
        <label htmlFor="final-qc-rework-panel" className="mb-1 block text-xs font-semibold text-[#334155]">Baju Ganti Panel (Pcs)</label>
        <NumericInput
          id="final-qc-rework-panel"
          name="reworkPanelPcs"
          value={reworkPanelPcs}
          onChange={onChangeReworkPanelPcs}
          min={0}
          max={uninspectedCap}
          showStepper
          disabled={!canWrite || uninspectedCap <= 0}
          ariaLabel="Baju Ganti Panel (Pcs)"
          inputClassName="rounded-xl text-xs font-bold text-[#14171A]"
        />
      </div>
      <div>
        <label htmlFor="final-qc-permak-meters" className="mb-1 block text-xs font-semibold text-[#334155]">Meter Kain Permak (m)</label>
        <NumericInput
          id="final-qc-permak-meters"
          name="permakMetersUsed"
          value={reworkPanelPcs > 0 ? permakMetersUsed : 0}
          onChange={onChangePermakMetersUsed}
          min={0}
          max={permakBalanceMeters}
          allowDecimal
          step={0.1}
          maxDecimals={2}
          showStepper
          disabled={!canWrite || reworkPanelPcs <= 0}
          ariaLabel="Meter Kain Permak (m)"
          inputClassName="rounded-xl text-xs font-bold text-[#14171A]"
        />
      </div>
    </div>

    {panelReworkBlocked && (
      <div className="rounded-xl border border-alora-danger-border bg-alora-danger-soft p-3 text-xs text-alora-danger-ink">
        <div className="flex items-center gap-1.5 font-semibold">
          <AlertTriangle className="h-4 w-4 shrink-0 text-alora-danger" />
          <span>
            {permakBalanceMeters <= 0
              ? 'Saldo kain sisa permak kosong (0 m), alihkan ke Grade B.'
              : permakMetersUsed <= 0
                ? 'Isi Meter Kain Permak (pakai kain permak) atau alihkan ke Grade B.'
                : `Melebihi saldo kain permak (${formatQty(permakBalanceMeters, 'm')}).`}
          </span>
        </div>
        <div className="mt-2 grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:gap-2">
          <button
            type="button"
            onClick={() => onRouteToGradeB('habis_bahan')}
            className="inline-flex min-h-11 min-w-0 items-center justify-center rounded-lg bg-alora-danger px-2 py-1.5 text-center text-[0.6875rem] font-semibold leading-tight text-white hover:bg-alora-danger-hover sm:min-h-10 sm:whitespace-nowrap sm:px-3 sm:text-xs"
          >
            Ke Grade B (Habis Bahan / Permak Habis)
          </button>
          <button
            type="button"
            onClick={() => onRouteToGradeB('kesalahan_penjahit')}
            className="inline-flex min-h-11 min-w-0 items-center justify-center rounded-lg border border-alora-danger-border bg-white px-2 py-1.5 text-center text-[0.6875rem] font-semibold leading-tight text-alora-danger-ink sm:min-h-10 sm:whitespace-nowrap sm:px-3 sm:text-xs"
          >
            Ke Grade B (Kesalahan Penjahit)
          </button>
        </div>
      </div>
    )}
  </div>
);
