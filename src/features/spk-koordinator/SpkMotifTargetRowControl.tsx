import React, { useId, useRef, useState } from 'react';
import { Lock, Pencil, Trash2 } from 'lucide-react';
import type { SpkMotifEditLockDataset, SpkMotifEditLockResult } from '../../domain/spkMotifEditGuards';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type { DropReturnedSpkMotifPayload, UpdateSpkMotifTargetRollsPayload } from '../../store/storeTypes';
import type { ActionResult, SpkMotifItem } from '../../types';
import { EntityThumbnail, NumericInput, StatusBadge } from '../../components/shared';
import type { MotifMetrics } from './spkMetricsHelper';
import { SpkMotifDropButton } from './SpkMotifDropButton';

export function validateSpkMotifTargetInput(
  targetRolls: number,
  currentlyIssuedRolls: number
): string | null {
  if (!Number.isInteger(targetRolls) || targetRolls < 1) {
    return 'Target roll motif harus bilangan bulat minimal 1 roll.';
  }
  if (targetRolls < currentlyIssuedRolls) {
    return `Tidak bisa diturun di bawah ${currentlyIssuedRolls} karena ${currentlyIssuedRolls} roll sudah keluar dari gudang`;
  }
  return null;
}

export interface SpkMotifTargetRowControlProps {
  spkId: string;
  motif: MotifMetrics;
  lock: SpkMotifEditLockResult;
  canRemoveAction: boolean;
  initialEditing?: boolean;
  onUpdateSpkMotifTargetRolls?: (
    payload: UpdateSpkMotifTargetRollsPayload
  ) => ActionResult<SpkMotifItem>;
  guardDataset?: SpkMotifEditLockDataset;
  onDropReturnedSpkMotif?: (payload: DropReturnedSpkMotifPayload) => ActionResult<SpkMotifItem>;
  onRequestRemove: (motif: MotifMetrics) => void;
  onFeedback?: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: AfterServerConfirmFn;
}

export const SpkMotifTargetRowControl: React.FC<SpkMotifTargetRowControlProps> = ({
  spkId,
  motif,
  lock,
  canRemoveAction,
  initialEditing = false,
  onUpdateSpkMotifTargetRolls,
  guardDataset,
  onDropReturnedSpkMotif,
  onRequestRemove,
  onFeedback,
  afterServerConfirm,
}) => {
  const optionalStore = useOptionalAloraStore();
  const resolvedAfterConfirm = afterServerConfirm ?? optionalStore?.afterServerConfirm;
  const fieldId = useId();
  const [editing, setEditing] = useState(initialEditing);
  const [editSeq, setEditSeq] = useState(0);
  const editFormRef = useRef<HTMLDivElement | null>(null);
  const [draftTarget, setDraftTarget] = useState(motif.targetRolls);
  const [targetError, setTargetError] = useState<string | null>(null);
  const targetMut = useConfirmedMutation(resolvedAfterConfirm);

  useFormRevealAndFocus({ targetRef: editFormRef, revealSeq: editSeq });

  const handleStartEdit = () => {
    setDraftTarget(motif.targetRolls);
    setTargetError(null);
    targetMut.clearSubmitError();
    setEditing(true);
    setEditSeq((s) => s + 1);
  };

  const handleSave = () => {
    if (targetMut.isSubmitting) return;
    const cleanTarget = Math.floor(draftTarget);
    const err = validateSpkMotifTargetInput(cleanTarget, lock.currentlyIssuedRolls);
    if (err) {
      setTargetError(err);
      onFeedback?.({ ok: false, text: err });
      return;
    }
    if (!onUpdateSpkMotifTargetRolls) return;
    targetMut.runConfirmedMutation({
      mutate: () =>
        onUpdateSpkMotifTargetRolls({
          spkId,
          spkMotifId: motif.spkMotif.id,
          targetRolls: cleanTarget,
        }),
      onConfirmed: (res) => {
        setEditing(false);
        setTargetError(null);
        onFeedback?.({ ok: true, text: res.message });
      },
      onRejected: (msg) => {
        setTargetError(msg);
        onFeedback?.({ ok: false, text: msg });
      },
    });
  };

  const activeError = targetError ?? targetMut.submitError;
  const isDropped = Boolean(motif.spkMotif.droppedAt);

  return (
    <div className="rounded-xl border border-alora-border bg-white px-2.5 py-2.5 sm:px-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <EntityThumbnail
            src={motif.motifPhotoUrl}
            alt={motif.motifLabel}
            fallbackCode={motif.motifCode}
            size="xs"
          />
          <div className="min-w-0">
            <div className="break-words leading-snug font-semibold text-[#14171A]">
              {motif.motifCode} — {motif.motifLabel}
            </div>
            <div className="text-xs tabular-nums text-[#334155]">
              Target {motif.targetRolls} Roll • Keluar {lock.currentlyIssuedRolls} Roll
            </div>
          </div>
        </div>

        <div className={isDropped ? 'flex items-center' : 'grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center'}>
          {isDropped ? (
            <StatusBadge label="Dibatalkan (Retur Penuh)" tone="neutral" />
          ) : null}

          {!isDropped && lock.canEditTarget && !editing ? (
            <button
              type="button"
              onClick={handleStartEdit}
              className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-linen sm:px-2.5 sm:text-xs"
            >
              <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Ubah Target
            </button>
          ) : null}

          {!isDropped ? (
            lock.canRemove ? (
              <button
                type="button"
                disabled={!canRemoveAction || targetMut.isSubmitting}
                onClick={() => onRequestRemove(motif)}
                className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-danger-border bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-danger hover:bg-alora-danger-soft disabled:opacity-45 sm:px-2.5 sm:text-xs"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Hapus Motif
              </button>
            ) : (
              <span
                data-motif-lock={motif.motifCode}
                className="col-span-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-alora-border bg-alora-linen px-2.5 py-1 text-xs font-medium text-[#334155]"
              >
                <Lock className="h-3.5 w-3.5 shrink-0 text-alora-muted" aria-hidden="true" />
                <span>{lock.lockReason ?? 'Terkunci'}</span>
              </span>
            )
          ) : null}
          {guardDataset ? (
            <SpkMotifDropButton
              spkId={spkId}
              motif={motif}
              guardDataset={guardDataset}
              onDropReturnedSpkMotif={onDropReturnedSpkMotif}
              onFeedback={onFeedback}
              afterServerConfirm={resolvedAfterConfirm}
            />
          ) : null}
        </div>
      </div>

      {editing && (
        <div
          ref={editFormRef}
          className="mt-2.5 space-y-2 rounded-xl border border-alora-border bg-alora-linen/60 p-2.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={`edit-target-${fieldId}`} className="sr-only">
              Target Roll {motif.motifCode}
            </label>
            <NumericInput
              id={`edit-target-${fieldId}`}
              name={`targetRolls_${motif.spkMotif.id}`}
              showStepper
              min={1}
              max={99}
              disabled={targetMut.isSubmitting}
              ariaLabel={`Target Roll ${motif.motifCode}`}
              value={draftTarget}
              onChange={(nextVal) => {
                setDraftTarget(nextVal);
                setTargetError(null);
                targetMut.clearSubmitError();
              }}
              className="w-full sm:w-40"
              inputClassName="rounded-xl bg-white font-bold text-[#14171A]"
            />
            <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
              <button
                type="button"
                disabled={targetMut.isSubmitting}
                onClick={handleSave}
                className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2 py-1.5 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-3.5 sm:text-xs"
              >
                {targetMut.isSubmitting ? 'Menyimpan...' : 'Simpan'}
              </button>
              <button
                type="button"
                disabled={targetMut.isSubmitting}
                onClick={() => {
                  if (targetMut.isSubmitting) return;
                  setEditing(false);
                  setTargetError(null);
                  targetMut.clearSubmitError();
                }}
                className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-[#334155] hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-3 sm:text-xs"
              >
                Batal
              </button>
            </div>
          </div>
          {activeError && (
            <p role="alert" className="text-xs font-semibold text-alora-danger">
              {activeError}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
