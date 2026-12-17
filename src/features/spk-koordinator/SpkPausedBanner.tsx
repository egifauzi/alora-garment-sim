import React, { useState } from 'react';
import { AlertTriangle, Play } from 'lucide-react';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type { ActionResult, ProductionSpk } from '../../types';
import type { ResumePausedSpkPayload } from '../../store/storeTypes';
import { formatSpkPausedDaysBadge } from '../../utils/formatters';
import { ConfirmDialog, StatusBadge } from '../../components/shared';
import { useSyncSpkActiveDialog, type OnSpkActiveDialogChange } from './spkActiveDialogState';

export interface SpkPausedBannerProps {
  spk: ProductionSpk;
  canWriteSpk: boolean;
  onResumePausedSpk?: (payload: ResumePausedSpkPayload) => ActionResult<ProductionSpk>;
  onFeedback?: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: AfterServerConfirmFn;
  onActiveDialogChange?: OnSpkActiveDialogChange;
}

export const SpkPausedBanner: React.FC<SpkPausedBannerProps> = ({
  spk,
  canWriteSpk,
  onResumePausedSpk,
  onFeedback,
  afterServerConfirm,
  onActiveDialogChange,
}) => {
  const optionalStore = useOptionalAloraStore();
  const resolvedAfterConfirm = afterServerConfirm ?? optionalStore?.afterServerConfirm;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const resumeMut = useConfirmedMutation(resolvedAfterConfirm);
  const isDialogActive = confirmOpen || resumeMut.isSubmitting || Boolean(resumeMut.submitError);

  useSyncSpkActiveDialog(spk.id, isDialogActive, onActiveDialogChange);

  if (spk.status !== 'ditunda_kain_cacat' && !isDialogActive) return null;

  const pausedDaysLabel = formatSpkPausedDaysBadge(spk.pausedAt);

  const handleConfirmResume = () => {
    if (!onResumePausedSpk) return;
    resumeMut.runConfirmedMutation({
      mutate: () => onResumePausedSpk({ spkId: spk.id }),
      onConfirmed: (res) => {
        setConfirmOpen(false);
        onFeedback?.({ ok: true, text: res.message });
      },
      onRejected: (msg) => onFeedback?.({ ok: false, text: msg }),
    });
  };

  return (
    <div
      role="status"
      className="flex flex-col gap-2.5 rounded-xl border border-alora-warning-border bg-alora-warning-soft px-3.5 py-2.5 text-xs text-alora-warning-ink sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-alora-warning" aria-hidden="true" />
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-alora-warning-ink">Ditunda (Kain Cacat)</span>
            {pausedDaysLabel && <StatusBadge label={pausedDaysLabel} tone="warning" />}
          </div>
          {spk.pauseReason && (
            <p className="leading-snug text-alora-warning-ink">{spk.pauseReason}</p>
          )}
        </div>
      </div>

      {canWriteSpk && onResumePausedSpk && (
        <button
          type="button"
          disabled={resumeMut.isSubmitting}
          onClick={(e) => {
            e.stopPropagation();
            resumeMut.clearSubmitError();
            setConfirmOpen(true);
          }}
          className="inline-flex min-h-10 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          Lanjutkan SPK
        </button>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={`Lanjutkan ${spk.spkCode}?`}
        description="Status SPK akan dikembalikan ke antrean aktif sesuai progres roll kain di meja gelar."
        confirmLabel="Lanjutkan SPK"
        details={[
          { label: 'Kode SPK', value: spk.spkCode },
          ...(pausedDaysLabel ? [{ label: 'Durasi Tunda', value: pausedDaysLabel }] : []),
          ...(spk.pauseReason ? [{ label: 'Alasan Tunda', value: spk.pauseReason }] : []),
        ]}
        isSubmitting={resumeMut.isSubmitting}
        errorMessage={resumeMut.submitError}
        onConfirm={handleConfirmResume}
        onCancel={() => {
          if (resumeMut.isSubmitting) return;
          resumeMut.clearSubmitError();
          setConfirmOpen(false);
        }}
      />
    </div>
  );
};
