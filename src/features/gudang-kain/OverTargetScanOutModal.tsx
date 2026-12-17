import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { EntityThumbnail, OverflowMarqueeText } from '../../components/shared';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import type { OverTargetMotifDetail } from './spkScanOutHelper';

export interface OverTargetScanOutModalProps {
  open: boolean;
  spkCode: string;
  rollCount: number;
  details: OverTargetMotifDetail[];
  isSubmitting?: boolean;
  errorMessage?: string | null;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

export const OverTargetScanOutModal: React.FC<OverTargetScanOutModalProps> = ({
  open,
  spkCode,
  rollCount,
  details,
  isSubmitting = false,
  errorMessage = null,
  onConfirm,
  onCancel,
}) => {
  const titleId = useId();
  const reasonId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const busy = Boolean(isSubmitting);

  useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);

  const handleCancelSafe = () => {
    if (busy) return;
    onCancel();
  };

  useModalDialogA11y({
    open,
    containerRef: dialogRef,
    onClose: handleCancelSafe,
    locked: busy,
  });

  if (!open) return null;

  const trimmedReason = reason.trim();
  const activeError = error ?? errorMessage;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!trimmedReason) {
      setError('Alasan wajib diisi sebelum mengeluarkan roll melebihi target SPK.');
      return;
    }
    onConfirm(trimmedReason);
  };

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="alora-modal-enter flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-alora-warning-border bg-alora-warning-soft px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-alora-warning" aria-hidden="true" />
            <h3 id={titleId} className="font-display text-sm font-bold text-alora-warning-ink">
              Konfirmasi Scan-Out Melebihi Target ({spkCode})
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleCancelSafe}
            aria-label="Tutup konfirmasi over-issue"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-alora-warning-ink hover:bg-alora-warning-badge disabled:cursor-not-allowed disabled:opacity-45"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
            <p className="text-xs leading-relaxed text-[#334155]">
              Pengeluaran <strong className="font-bold tabular-nums text-[#14171A]">{rollCount} roll</strong> ini
              melebihi rencana target roll pada SPK. Roll ekstra akan dicatat ke beban kain SPK dan
              terekam di riwayat audit.
            </p>

            <div className="divide-y divide-alora-warning-border/60 rounded-xl border border-alora-warning-border bg-alora-warning-soft/70 text-xs">
              {details.map((d) => (
                <div key={d.motifId} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <EntityThumbnail
                      size="xs"
                      src={d.photoUrl}
                      alt={d.motifName}
                      fallbackCode={d.motifCode}
                    />
                    <div className="min-w-0">
                      <OverflowMarqueeText text={d.motifName} className="font-semibold text-alora-warning-ink" />
                      <div className="text-xs text-alora-warning-ink/80">
                        <span className="font-mono">{d.motifCode}</span>
                        {d.colorVariant ? ` • ${d.colorVariant}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-xs font-bold tabular-nums text-alora-warning-ink">
                    Target {d.targetRolls} → Total {d.projectedTotal} (+{d.overBy} Roll)
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label htmlFor={reasonId} className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                Alasan Pengeluaran Ekstra <span className="text-alora-danger">*</span>
              </label>
              <textarea
                id={reasonId}
                name="overTargetReason"
                autoComplete="off"
                disabled={busy}
                rows={2}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="cth: Panjang yard aktual kurang / susut di meja gelar"
                className="w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-55"
              />
              {activeError ? (
                <p role="alert" className="mt-1 text-xs font-medium text-alora-danger-ink">
                  {activeError}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)] gap-2 border-t border-alora-border bg-white px-4 py-3.5 sm:flex sm:flex-row sm:px-5 sm:justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={handleCancelSafe}
              className="min-h-11 sm:min-h-10 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-45"
            >
              Batalkan
            </button>
            <button
              type="submit"
              disabled={!trimmedReason || busy}
              className="min-h-11 min-w-0 sm:min-h-10 rounded-xl bg-alora-navy px-3 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45 sm:px-4"
            >
              {busy ? 'Menyimpan...' : `Konfirmasi Keluar Ekstra (${rollCount} Roll)`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
