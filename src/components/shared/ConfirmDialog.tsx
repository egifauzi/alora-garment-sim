import React, { useId, useRef } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'navy' | 'danger';
  details?: Array<{ label: string; value: string }>;
  warnings?: string[];
  /** Optional extra content (for example a reason field) shown above the action buttons. */
  children?: React.ReactNode;
  isSubmitting?: boolean;
  errorMessage?: string | null;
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
  children,
  isSubmitting = false,
  errorMessage,
  onConfirm,
  onCancel,
}) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);

  const isDanger = variant === 'danger';
  const busy = Boolean(isSubmitting);

  useModalDialogA11y({
    open,
    containerRef: dialogRef,
    onClose: onCancel,
    locked: busy,
    initialFocusRef: isDanger ? cancelBtnRef : confirmBtnRef,
  });

  if (!open) return null;

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="alora-modal-enter max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-alora-border bg-white p-5 shadow-xl focus:outline-none sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              isDanger
                ? 'border-alora-danger-border bg-alora-danger-soft text-alora-danger'
                : 'border-alora-border bg-alora-linen text-alora-navy'
            }`}
          >
            {isDanger ? (
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            )}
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
                  <dd className="font-semibold tabular-nums text-[#14171A]">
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

        {children ? <div className="mt-4">{children}</div> : null}

        {errorMessage ? (
          <div
            role="alert"
            aria-live="assertive"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-3 text-xs font-medium text-alora-danger-ink"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
            <p className="min-w-0 flex-1 leading-relaxed">{errorMessage}</p>
          </div>
        ) : null}

        <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-2 sm:flex sm:flex-row sm:items-center sm:justify-end">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={busy}
            onClick={() => {
              if (busy) return;
              onCancel();
            }}
            className={`min-h-11 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-linen ${
              busy ? 'cursor-not-allowed opacity-55' : ''
            }`.trim()}
          >
            {cancelLabel}
            <span className="hidden sm:inline"> (Esc)</span>
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            disabled={busy}
            onClick={() => {
              if (busy) return;
              onConfirm();
            }}
            className={`min-h-11 min-w-0 rounded-xl px-3 py-2 text-xs font-semibold text-white sm:px-4 ${
              isDanger
                ? 'bg-alora-danger hover:bg-alora-danger-hover'
                : 'bg-alora-navy hover:bg-alora-navy-light'
            } ${busy ? 'cursor-not-allowed opacity-55' : ''}`.trim()}
          >
            {busy ? 'Menyimpan...' : confirmLabel}
            {!busy && !isDanger ? <span className="hidden sm:inline"> (Enter)</span> : null}
          </button>
        </div>
      </div>
    </div>
  );
};
