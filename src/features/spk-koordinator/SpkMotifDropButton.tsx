import React, { useId, useMemo, useState } from 'react';
import { Undo2 } from 'lucide-react';
import {
  evaluateSpkMotifDropEligibility,
  type SpkMotifEditLockDataset,
} from '../../domain/spkMotifEditGuards';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type { DropReturnedSpkMotifPayload } from '../../store/storeTypes';
import type { ActionResult, SpkMotifItem } from '../../types';
import { ConfirmDialog, MarqueeTextInput } from '../../components/shared';
import type { MotifMetrics } from './spkMetricsHelper';

export interface SpkMotifDropButtonProps {
  spkId: string;
  motif: MotifMetrics;
  guardDataset: SpkMotifEditLockDataset;
  onDropReturnedSpkMotif?: (payload: DropReturnedSpkMotifPayload) => ActionResult<SpkMotifItem>;
  onFeedback?: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: AfterServerConfirmFn;
}

interface DropMotifSnapshot {
  spkMotifId: string;
  motifCode: string;
  motifLabel: string;
  targetRolls: number;
}

export const SpkMotifDropButton: React.FC<SpkMotifDropButtonProps> = ({
  spkId, motif, guardDataset, onDropReturnedSpkMotif, onFeedback, afterServerConfirm,
}) => {
  const optionalStore = useOptionalAloraStore();
  const dropMut = useConfirmedMutation(afterServerConfirm ?? optionalStore?.afterServerConfirm);
  const reasonId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [snapshot, setSnapshot] = useState<DropMotifSnapshot | null>(null);
  const eligibility = useMemo(
    () => evaluateSpkMotifDropEligibility(guardDataset, spkId, motif.spkMotif.id),
    [guardDataset, spkId, motif.spkMotif.id],
  );
  const isDialogActive = open || dropMut.isSubmitting || Boolean(dropMut.submitError);
  const canShowTrigger = eligibility.canDrop && Boolean(onDropReturnedSpkMotif);

  if (!canShowTrigger && !isDialogActive) return null;

  const displayMotif: DropMotifSnapshot = isDialogActive && snapshot
    ? snapshot
    : {
        spkMotifId: motif.spkMotif.id,
        motifCode: motif.motifCode,
        motifLabel: motif.motifLabel,
        targetRolls: motif.targetRolls,
      };

  const openDialog = () => {
    dropMut.clearSubmitError();
    setSnapshot({
      spkMotifId: motif.spkMotif.id,
      motifCode: motif.motifCode,
      motifLabel: motif.motifLabel,
      targetRolls: motif.targetRolls,
    });
    setOpen(true);
  };

  const close = () => {
    if (dropMut.isSubmitting) return;
    dropMut.clearSubmitError();
    setOpen(false);
    setSnapshot(null);
  };

  const confirm = () => {
    if (dropMut.isSubmitting || !onDropReturnedSpkMotif) return;
    const note = reason.trim();
    const targetMotifId = displayMotif.spkMotifId;
    dropMut.runConfirmedMutation({
      mutate: () => onDropReturnedSpkMotif({ spkId, spkMotifId: targetMotifId, ...(note ? { reason: note } : {}) }),
      onConfirmed: (res) => {
        setOpen(false);
        setSnapshot(null);
        setReason('');
        onFeedback?.({ ok: true, text: res.message });
      },
      onRejected: (msg) => onFeedback?.({ ok: false, text: msg }),
    });
  };

  return (
    <>
      {canShowTrigger ? (
        <button
          type="button"
          onClick={openDialog}
          className="col-span-2 inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-danger-border bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-danger hover:bg-alora-danger-soft sm:px-3 sm:text-xs"
        >
          <Undo2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Batalkan Motif (Retur Penuh)
        </button>
      ) : null}
      <ConfirmDialog
        open={open}
        variant="danger"
        title="Batalkan Motif (Retur Penuh)?"
        description="Seluruh roll motif ini sudah dikembalikan ke gudang. Motif ditandai dibatalkan dan tidak lagi dihitung sebagai target SPK."
        confirmLabel="Batalkan Motif"
        details={[
          { label: 'Motif Kain', value: `${displayMotif.motifCode} — ${displayMotif.motifLabel}` },
          { label: 'Target Roll', value: `${displayMotif.targetRolls} Roll` },
        ]}
        isSubmitting={dropMut.isSubmitting}
        errorMessage={dropMut.submitError}
        onConfirm={confirm}
        onCancel={close}
      >
        <label htmlFor={reasonId} className="mb-1 block text-xs font-semibold text-[#14171A]">Alasan (Opsional)</label>
        <MarqueeTextInput
          id={reasonId}
          name={`dropMotifReason_${displayMotif.spkMotifId}`}
          type="text"
          autoComplete="off"
          disabled={dropMut.isSubmitting}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Contoh: Kain motif ini cacat semua"
          className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-danger focus:outline-none disabled:opacity-55"
        />
      </ConfirmDialog>
    </>
  );
};
