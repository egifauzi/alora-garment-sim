import React, { useEffect, useId } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'navy' | 'danger';
  details?: Array<{ label: string; value: string }>;
  warnings?: string[];
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  variant = 'navy',
  details,
  warnings,
  onConfirm,
  onCancel,
}) => {
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onConfirm();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel, onConfirm]);

  if (!open) return null;

  const isDanger = variant === 'danger';

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      <div className="alora-modal-enter max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-alora-border bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
        <div className="flex items-start gap-3.5">
          <div
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              isDanger
                ? 'border-alora-danger-border bg-alora-danger-soft text-alora-danger'
                : 'border-alora-border bg-alora-linen text-alora-navy'
            }`}
          >
            {isDanger ? <AlertTriangle className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <h3 id={titleId} className="font-display text-base font-semibold text-[#14171A]">{title}</h3>
            <p id={descId} className="mt-1 text-sm text-alora-muted">{description}</p>
          </div>
        </div>

        {details && details.length > 0 && (
          <div className="mt-4 rounded-xl border border-alora-border bg-alora-linen px-3.5 py-3">
            <dl className="space-y-1.5 text-xs">
              {details.map((d) => (
                <div key={d.label} className="flex items-center justify-between gap-2">
                  <dt className="text-alora-muted">{d.label}</dt>
                  <dd className="font-mono font-semibold tabular-nums text-[#14171A]">
                    {d.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {warnings && warnings.length > 0 && (
          <div
            role="note"
            aria-label="Catatan Kewajaran"
            className="mt-4 rounded-xl border border-alora-warning-border bg-alora-warning-soft px-3.5 py-3 text-xs text-alora-warning-ink"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-alora-warning"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-alora-warning-ink">
                  Catatan Kewajaran (Tidak Memblokir)
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-alora-warning-ink">
                  {warnings.map((w, idx) => (
                    <li key={`${idx}-${w}`}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-linen"
          >
            {cancelLabel}
            <span className="hidden sm:inline"> (Esc)</span>
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-11 rounded-xl px-4 py-2 text-xs font-semibold text-white ${
              isDanger
                ? 'bg-alora-danger hover:bg-alora-danger-hover'
                : 'bg-alora-navy hover:bg-alora-navy-light'
            }`}
          >
            {confirmLabel}
            <span className="hidden sm:inline"> (Enter)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
