import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRightLeft, X } from 'lucide-react';
import type {
  ActionResult,
  FabricMotif,
  GarmentSize,
  ProductionSpk,
  QcInspection,
  SewingAssignment,
  SpkMotifItem,
  Worker,
} from '../../types';
import { formatSizeCountsCompact, getActiveSpkMotifSizes } from '../../domain/qcSizeAndReworkEngine';
import {
  getTransferableAssignmentSizeBreakdown,
  getUntypedTransferCapsBySize,
  validateSewingTransferSizeBreakdownRequest,
  type SizeCountMap,
} from '../../domain/sewingSizeQuotaHelper';
import { AloraSelect, ConfirmDialog, EntityThumbnail, OverflowMarqueeText } from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { SewingSizeBreakdownInput } from './SewingSizeBreakdownInput';
import { buildFillAllSizeBreakdown, summarizeSizeDraft } from './sewingAssignHelpers';

export interface OperGarapanModalProps {
  sourceAssignment: SewingAssignment | null;
  workers: Worker[];
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  fabricMotifs: FabricMotif[];
  sewingAssignments?: readonly SewingAssignment[];
  qcInspections: QcInspection[];
  onTransferSewing: (params: {
    sourceAssignmentId: string;
    targetWorkerId: string;
    transferPcs: number;
    transferSizeBreakdown?: Partial<Record<GarmentSize, number>>;
    notes?: string;
  }) => ActionResult;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  onClose: () => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

export const OperGarapanModal: React.FC<OperGarapanModalProps> = ({
  sourceAssignment,
  workers,
  spks,
  spkMotifs,
  fabricMotifs,
  sewingAssignments,
  qcInspections,
  onTransferSewing,
  onFeedback,
  onClose,
  afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const tailors = useMemo(
    () =>
      workers.filter(
        (w) =>
          w.isActive &&
          (w.workerType === 'penjahit_internal' || w.workerType === 'cmt_maklon') &&
          w.id !== sourceAssignment?.workerId,
      ),
    [workers, sourceAssignment?.workerId],
  );

  const sm = sourceAssignment ? spkMotifs.find((m) => m.id === sourceAssignment.spkMotifId) : undefined;
  const activeSizes = useMemo(() => getActiveSpkMotifSizes(sm), [sm]);
  const transferable = useMemo(
    () =>
      sourceAssignment
        ? getTransferableAssignmentSizeBreakdown(sourceAssignment, qcInspections)
        : { totalTransferable: 0, heldReworkPcs: 0, heldReworkBySize: {}, hasTypedBreakdown: false, bySize: {} },
    [sourceAssignment, qcInspections],
  );
  const maxTransferable = transferable.totalTransferable;
  const capsBySize = useMemo(() => {
    if (transferable.hasTypedBreakdown) return transferable.bySize;
    if (sm && sewingAssignments) {
      return getUntypedTransferCapsBySize(sm, sewingAssignments, maxTransferable, qcInspections);
    }
    return undefined;
  }, [transferable, sm, sewingAssignments, maxTransferable, qcInspections]);

  const [targetWorkerId, setTargetWorkerId] = useState<string>('');
  const [transferSizeDraft, setTransferSizeDraft] = useState<SizeCountMap>({});
  const [notes, setNotes] = useState<string>('Oper sisa garapan');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const draftSummary = useMemo(
    () => summarizeSizeDraft(transferSizeDraft, activeSizes, capsBySize, maxTransferable),
    [transferSizeDraft, activeSizes, capsBySize, maxTransferable],
  );

  const handleCloseSafe = () => {
    if (isSubmitting) return;
    clearSubmitError();
    setConfirmOpen(false);
    onClose();
  };

  useModalDialogA11y({
    open: Boolean(sourceAssignment),
    containerRef: dialogRef,
    onClose: handleCloseSafe,
    locked: isSubmitting,
  });

  useEffect(() => {
    if (sourceAssignment) {
      setTransferSizeDraft({});
      setNotes('Oper sisa garapan');
      setConfirmOpen(false);
      clearSubmitError();
    }
  }, [sourceAssignment?.id, clearSubmitError]);

  useEffect(() => {
    if (!sourceAssignment) return;
    setTargetWorkerId((prev) => (tailors.some((t) => t.id === prev) ? prev : tailors[0]?.id ?? ''));
  }, [sourceAssignment?.id, tailors]);

  if (!sourceAssignment) return null;

  const srcWorker = workers.find((w) => w.id === sourceAssignment.workerId);
  const spk = spks.find((s) => s.id === sourceAssignment.spkId);
  const motif = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
  const targetWorker = workers.find((w) => w.id === targetWorkerId);
  const totalSelected = draftSummary.totalSelectedPcs;

  const handleConfirm = () => {
    if (!draftSummary.isValid) return;
    runConfirmedMutation({
      mutate: () =>
        onTransferSewing({
          sourceAssignmentId: sourceAssignment.id,
          targetWorkerId,
          transferPcs: totalSelected,
          transferSizeBreakdown: draftSummary.normalized,
          notes: notes.trim() || undefined,
        }),
      onConfirmed: (res) => {
        setConfirmOpen(false);
        onClose();
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => {
        onFeedback({ ok: false, text: msg });
      },
    });
  };

  return (
    <>
      <div
        className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Oper Sisa Garapan"
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          className="alora-modal-enter flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white p-0 shadow-xl focus:outline-none sm:rounded-2xl"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-navy px-4 py-3 text-white sm:px-5">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 shrink-0 text-alora-gold" />
              <h3 className="font-display text-base font-semibold leading-snug tracking-[-0.015em] text-white">Oper Sisa Garapan</h3>
            </div>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleCloseSafe}
              aria-label="Tutup form oper sisa garapan"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-55"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (isSubmitting || !targetWorkerId) return;
              const check = validateSewingTransferSizeBreakdownRequest({
                sourceAssignment,
                qcInspections,
                transferPcs: totalSelected,
                transferSizeBreakdown: draftSummary.normalized,
                spkMotif: sm,
                sewingAssignments,
              });
              if (!check.ok) {
                onFeedback({ ok: false, text: check.message });
                return;
              }
              clearSubmitError();
              setConfirmOpen(true);
            }}
            className="flex min-h-0 flex-1 flex-col"
          >
          <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-5">
          <div className="flex items-center justify-between gap-2.5 rounded-xl border border-alora-border bg-alora-linen p-3.5 text-xs">
            <div className="flex min-w-0 items-center gap-2.5">
              <EntityThumbnail
                size="sm"
                src={motif?.photoUrl}
                alt={motif?.motifName ?? sm?.motifId ?? spk?.spkCode ?? ''}
                fallbackCode={motif?.motifCode}
              />
              <div className="min-w-0">
                <OverflowMarqueeText text={srcWorker?.fullName ?? sourceAssignment.workerId} className="font-semibold text-[#14171A]" />
                <OverflowMarqueeText
                  text={`${spk?.spkCode ?? ''} — ${motif?.motifName ?? sm?.motifId ?? ''}`}
                  className="text-[#334155]"
                >
                  <span className="font-mono font-semibold text-alora-navy">{spk?.spkCode}</span> — {motif?.motifName ?? sm?.motifId}
                </OverflowMarqueeText>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-alora-navy px-2.5 py-1 text-xs font-bold tabular-nums text-white">
              Maks {maxTransferable} Pcs
            </span>
          </div>

          <div>
            <label htmlFor="oper-target-worker" className="mb-1 block text-xs font-semibold text-[#14171A]">Penjahit / CMT Tujuan</label>
            <AloraSelect
              id="oper-target-worker"
              aria-label="Penjahit atau CMT Tujuan"
              value={targetWorkerId}
              onChange={(e) => setTargetWorkerId(e.target.value)}
              searchable
              searchPlaceholder="Cari penjahit tujuan..."
              className="min-w-0 w-full font-semibold"
            >
              {tailors.length === 0 ? (
                <option value="">— Belum ada pekerja aktif (klik Master Pekerja) —</option>
              ) : (
                tailors.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.workerCode} — {t.fullName} ({t.mandorGroup})
                  </option>
                ))
              )}
            </AloraSelect>
          </div>

          {transferable.heldReworkPcs > 0 ? (
            <div role="note" className="flex items-start gap-2 rounded-xl border border-alora-warning-border bg-alora-warning-soft px-3.5 py-2.5 text-xs text-alora-warning-ink">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-alora-warning" aria-hidden="true" />
              <span className="tabular-nums">
                <strong>{transferable.heldReworkPcs} Pcs</strong> sedang dalam antrean rework
                {formatSizeCountsCompact(transferable.heldReworkBySize)
                  ? ` (${formatSizeCountsCompact(transferable.heldReworkBySize)})`
                  : ''}{' '}
                dan ditahan pada penjahit asal (tidak dapat dioper). Maksimal dapat dioper:{' '}
                <strong>{maxTransferable} Pcs</strong>.
              </span>
            </div>
          ) : null}

          <SewingSizeBreakdownInput
            idPrefix="oper-transfer-size"
            label={activeSizes.length === 1 && activeSizes[0] === 'ALL' ? 'Jumlah Dioper (All Size — 1 Ukuran)' : 'Jumlah Dioper per Ukuran'}
            sizes={activeSizes}
            capsBySize={capsBySize}
            totalCap={maxTransferable}
            untypedLegacyNote={
              !transferable.hasTypedBreakdown
                ? 'Garapan lama tanpa rincian ukuran. Pilih ukuran yang dioper agar data baru tercatat per ukuran.'
                : undefined
            }
            value={transferSizeDraft}
            disabled={isSubmitting || maxTransferable <= 0}
            onChange={setTransferSizeDraft}
            onFillAll={
              transferable.hasTypedBreakdown || activeSizes.length === 1
                ? () => setTransferSizeDraft(buildFillAllSizeBreakdown(activeSizes, capsBySize, maxTransferable))
                : undefined
            }
            fillAllLabel={`Isi Semua (${maxTransferable})`}
          />

          <div>
            <label htmlFor="oper-transfer-notes" className="mb-1 block text-xs font-semibold text-[#14171A]">Alasan Oper</label>
            <input
              id="oper-transfer-notes"
              name="transferNotes"
              type="text"
              autoComplete="off"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
            />
          </div>

          </div>

          <div className="alora-modal-sticky-footer grid shrink-0 grid-cols-2 gap-1.5 border-t border-alora-border bg-alora-linen px-4 py-3 sm:flex sm:w-auto sm:justify-end sm:gap-2 sm:px-5">
            <button type="button" disabled={isSubmitting} onClick={handleCloseSafe} className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-[#334155] disabled:cursor-not-allowed disabled:opacity-55 sm:px-4 sm:text-xs">
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !targetWorkerId || !draftSummary.isValid}
              className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:opacity-45 sm:px-5 sm:text-xs"
            >
              Konfirmasi Oper
            </button>
          </div>
        </form>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Oper Sisa Garapan?"
        description="Kuota penjahit asal dikurangi dan dipindahkan ke penjahit penerima."
        details={[
          { label: 'Asal', value: srcWorker?.fullName ?? '-' },
          { label: 'Tujuan', value: targetWorker?.fullName ?? '-' },
          { label: 'Jumlah', value: `${totalSelected} Pcs` },
          { label: 'Rincian Ukuran', value: formatSizeCountsCompact(draftSummary.normalized) || '-' },
        ]}
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onConfirm={handleConfirm}
        onCancel={() => {
          if (isSubmitting) return;
          clearSubmitError();
          setConfirmOpen(false);
        }}
      />
    </>
  );
};
