import React, { useId, useRef, useState } from 'react';
import { Lock, Pencil, Trash2 } from 'lucide-react';
import type { SpkMotifEditLockResult } from '../../domain/spkMotifEditGuards';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import type { UpdateSpkMotifTargetRollsPayload } from '../../store/storeTypes';
import type { ActionResult, SpkMotifItem } from '../../types';
import { EntityThumbnail, NumericInput } from '../../components/shared';
import type { MotifMetrics } from './spkMetricsHelper';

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
  onRequestRemove: (motif: MotifMetrics) => void;
  onFeedback?: (fb: { ok: boolean; text: string }) => void;
}

export const SpkMotifTargetRowControl: React.FC<SpkMotifTargetRowControlProps> = ({
  spkId,
  motif,
  lock,
  canRemoveAction,
  initialEditing = false,
  onUpdateSpkMotifTargetRolls,
  onRequestRemove,
  onFeedback,
}) => {
  const fieldId = useId();
  const [editing, setEditing] = useState(initialEditing);
  const [editSeq, setEditSeq] = useState(0);
  const editFormRef = useRef<HTMLDivElement | null>(null);
  const [draftTarget, setDraftTarget] = useState(motif.targetRolls);
  const [targetError, setTargetError] = useState<string | null>(null);

  useFormRevealAndFocus({ targetRef: editFormRef, revealSeq: editSeq });

  const handleStartEdit = () => {
    setDraftTarget(motif.targetRolls);
    setTargetError(null);
    setEditing(true);
    setEditSeq((s) => s + 1);
  };

  const handleSave = () => {
    const cleanTarget = Math.floor(draftTarget);
    const err = validateSpkMotifTargetInput(cleanTarget, lock.currentlyIssuedRolls);
    if (err) {
      setTargetError(err);
      onFeedback?.({ ok: false, text: err });
      return;
    }
    if (!onUpdateSpkMotifTargetRolls) return;
    const res = onUpdateSpkMotifTargetRolls({
      spkId,
      spkMotifId: motif.spkMotif.id,
      targetRolls: cleanTarget,
    });
    onFeedback?.({ ok: res.ok, text: res.message });
    if (res.ok) {
      setEditing(false);
      setTargetError(null);
    } else {
      setTargetError(res.message);
    }
  };

  return (
    <div className="rounded-xl border border-alora-border bg-white px-3 py-2.5">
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

        <div className="flex flex-wrap items-center gap-1.5">
          {lock.canEditTarget && !editing && (
            <button
              type="button"
              onClick={handleStartEdit}
              className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Ubah Target
            </button>
          )}

          {lock.canRemove ? (
            <button
              type="button"
              disabled={!canRemoveAction}
              onClick={() => onRequestRemove(motif)}
              className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-alora-danger-border bg-white px-2.5 py-1.5 text-xs font-semibold text-alora-danger hover:bg-alora-danger-soft disabled:opacity-45"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus Motif
            </button>
          ) : (
            <span
              data-motif-lock={motif.motifCode}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-alora-border bg-alora-linen px-2.5 py-1 text-xs font-medium text-[#334155]"
            >
              <Lock className="h-3.5 w-3.5 shrink-0 text-alora-muted" aria-hidden="true" />
              <span>{lock.lockReason ?? 'Terkunci'}</span>
            </span>
          )}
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
              ariaLabel={`Target Roll ${motif.motifCode}`}
              value={draftTarget}
              onChange={(nextVal) => {
                setDraftTarget(nextVal);
                setTargetError(null);
              }}
              className="w-40"
              inputClassName="rounded-xl bg-white font-bold text-[#14171A]"
            />
            <button
              type="button"
              onClick={handleSave}
              className="min-h-10 rounded-xl bg-alora-navy px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              Simpan
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setTargetError(null);
              }}
              className="min-h-10 rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] hover:bg-alora-linen"
            >
              Batal
            </button>
          </div>
          {targetError && (
            <p role="alert" className="text-xs font-semibold text-alora-danger">
              {targetError}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
