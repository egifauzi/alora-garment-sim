import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, X } from 'lucide-react';
import type {
  ActionResult,
  FabricMotif,
  ProductionSpk,
  QcInspection,
  SewingAssignment,
  SpkMotifItem,
  Worker,
} from '../../types';
import { getUninspectedAssignmentPcs } from '../../domain/quotaGuards';
import { AloraSelect, ConfirmDialog, EntityThumbnail, NumericInput } from '../../components/shared';
import { useOptionalAloraStore } from '../../store/useAloraStore';

export interface OperGarapanModalProps {
  sourceAssignment: SewingAssignment | null;
  workers: Worker[];
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  fabricMotifs: FabricMotif[];
  qcInspections: QcInspection[];
  onTransferSewing: (params: {
    sourceAssignmentId: string;
    targetWorkerId: string;
    transferPcs: number;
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
  qcInspections,
  onTransferSewing,
  onFeedback,
  onClose,
  afterServerConfirm,
}) => {
  const store = useOptionalAloraStore();
  const confirmServer = afterServerConfirm ?? store?.afterServerConfirm;
  const tailors = workers.filter(
    (w) =>
      w.isActive &&
      (w.workerType === 'penjahit_internal' || w.workerType === 'cmt_maklon') &&
      w.id !== sourceAssignment?.workerId
  );

  const maxTransferable = sourceAssignment
    ? getUninspectedAssignmentPcs(sourceAssignment, qcInspections)
    : 0;

  const [targetWorkerId, setTargetWorkerId] = useState<string>('');
  const [transferPcs, setTransferPcs] = useState<number>(1);
  const [notes, setNotes] = useState<string>('Oper sisa garapan');
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (sourceAssignment) {
      setTargetWorkerId((prev) => (tailors.some((t) => t.id === prev) ? prev : tailors[0]?.id ?? ''));
      setTransferPcs(Math.max(1, maxTransferable));
      setNotes('Oper sisa garapan');
    }
  }, [sourceAssignment?.id, workers.length]);

  if (!sourceAssignment) return null;

  const srcWorker = workers.find((w) => w.id === sourceAssignment.workerId);
  const spk = spks.find((s) => s.id === sourceAssignment.spkId);
  const sm = spkMotifs.find((m) => m.id === sourceAssignment.spkMotifId);
  const motif = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
  const targetWorker = workers.find((w) => w.id === targetWorkerId);

  const handleConfirm = () => {
    setConfirmOpen(false);
    const res = onTransferSewing({
      sourceAssignmentId: sourceAssignment.id,
      targetWorkerId,
      transferPcs,
      notes: notes.trim() || undefined,
    });
    onFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      if (confirmServer) confirmServer(onClose, (msg) => onFeedback({ ok: false, text: msg }));
      else onClose();
    }
  };

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Oper Sisa Garapan"
    >
      <div className="alora-modal-enter max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-alora-border bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-navy px-4 py-3 text-white sm:px-5">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="h-4 w-4 shrink-0 text-alora-gold" />
            <h3 className="font-display text-base font-semibold leading-snug tracking-[-0.015em] text-white">Oper Sisa Garapan</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form oper sisa garapan"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!targetWorkerId || transferPcs <= 0 || transferPcs > maxTransferable) return;
            setConfirmOpen(true);
          }}
          className="space-y-3.5 p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2.5 rounded-xl border border-alora-border bg-alora-linen p-3.5 text-xs">
            <div className="flex min-w-0 items-center gap-2.5">
              <EntityThumbnail
                size="sm"
                src={motif?.photoUrl}
                alt={motif?.motifName ?? sm?.motifId ?? spk?.spkCode ?? ''}
                fallbackCode={motif?.motifCode}
              />
              <div className="min-w-0">
                <div className="truncate font-semibold text-[#14171A]">{srcWorker?.fullName ?? sourceAssignment.workerId}</div>
                <div className="truncate text-[#334155]"><span className="font-mono font-semibold text-alora-navy">{spk?.spkCode}</span> — {motif?.motifName ?? sm?.motifId}</div>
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

          <div>
            <label htmlFor="oper-transfer-pcs" className="mb-1 block text-xs font-semibold text-[#14171A]">Jumlah Dioper (Pcs)</label>
            <NumericInput
              id="oper-transfer-pcs"
              name="transferPcs"
              value={transferPcs}
              onChange={setTransferPcs}
              min={1}
              max={Math.max(1, maxTransferable)}
              showStepper
              required
              disabled={maxTransferable <= 0}
              ariaLabel="Jumlah Dioper (Pcs)"
              inputClassName="rounded-xl font-bold text-[#14171A]"
            />
          </div>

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

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#334155]">
              Batal
            </button>
            <button
              type="submit"
              disabled={maxTransferable <= 0 || !targetWorkerId || transferPcs <= 0 || transferPcs > maxTransferable}
              className="min-h-11 rounded-xl bg-alora-navy px-5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:opacity-45"
            >
              Konfirmasi Oper
            </button>
          </div>
        </form>

        <ConfirmDialog
          open={confirmOpen}
          title="Oper Sisa Garapan?"
          description="Kuota penjahit asal dikurangi dan dipindahkan ke penjahit penerima."
          details={[
            { label: 'Asal', value: srcWorker?.fullName ?? '-' },
            { label: 'Tujuan', value: targetWorker?.fullName ?? '-' },
            { label: 'Jumlah', value: `${transferPcs} Pcs` },
          ]}
          onConfirm={handleConfirm}
          onCancel={() => setConfirmOpen(false)}
        />
      </div>
    </div>
  );
};
