import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useOptionalAloraStore } from '../../store/useAloraStore';

export interface FeedbackBannerProps {
  feedback: { ok: boolean; text?: string; message?: string } | null;
  onDismiss: () => void;
  autoHideMs?: number;
}

export function resolveFeedbackAutoHideMs(ok: boolean, autoHideMs?: number): number {
  return autoHideMs ?? (ok ? 4500 : 5500);
}

export function scheduleFeedbackAutoDismiss(params: {
  feedback: { ok: boolean; text?: string; message?: string } | null;
  displayText: string;
  effectiveAutoHideMs: number;
  getOnDismiss: () => () => void;
}): (() => void) | undefined {
  if (!params.feedback || !params.displayText || params.effectiveAutoHideMs <= 0) return undefined;
  const timer = globalThis.setTimeout(() => {
    params.getOnDismiss()();
  }, params.effectiveAutoHideMs);
  return () => globalThis.clearTimeout(timer);
}

export const FeedbackBanner: React.FC<FeedbackBannerProps> = ({
  feedback,
  onDismiss,
  autoHideMs,
}) => {
  const store = useOptionalAloraStore();
  const displayText = (feedback?.text ?? feedback?.message ?? '').trim();
  const isOk = Boolean(feedback?.ok);
  const effectiveAutoHideMs = resolveFeedbackAutoHideMs(isOk, autoHideMs);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const isCloudLedgerActive = Boolean(store?.isCloudLedgerActive);
  const isCloudSaveInFlight =
    isCloudLedgerActive && (store?.cloudStatus === 'saving' || store?.cloudStatus === 'booting');
  const hasCloudSaveFailure =
    isCloudLedgerActive &&
    (store?.cloudStatus === 'conflict' ||
      store?.cloudStatus === 'offline_error' ||
      (store?.cloudNotice != null && store.cloudNotice.kind !== 'remote_update_while_editing'));

  const isAuditSyncActive = Boolean(store?.isAuditSyncActive);
  const isAuditSyncInFlight = isAuditSyncActive && (store?.auditSyncPendingCount ?? 0) > 0;
  const hasAuditSyncFailure =
    isAuditSyncActive &&
    (store?.auditSyncLastError !== null || (store?.auditSyncFailedCount ?? 0) > 0);
  const shouldSuppressGreenToast =
    isOk &&
    (isCloudSaveInFlight || hasCloudSaveFailure || isAuditSyncInFlight || hasAuditSyncFailure);

  useEffect(() => {
    if (isOk && (hasCloudSaveFailure || hasAuditSyncFailure) && feedback && displayText) {
      onDismissRef.current();
      return undefined;
    }
    if (shouldSuppressGreenToast) {
      return undefined;
    }
    return scheduleFeedbackAutoDismiss({
      feedback,
      displayText,
      effectiveAutoHideMs,
      getOnDismiss: () => onDismissRef.current,
    });
  }, [
    feedback,
    displayText,
    effectiveAutoHideMs,
    isOk,
    hasCloudSaveFailure,
    hasAuditSyncFailure,
    shouldSuppressGreenToast,
  ]);

  if (!feedback || !displayText || shouldSuppressGreenToast) return null;

  const toneClasses = isOk
    ? 'border-alora-success-border bg-alora-success-soft text-alora-success-ink'
    : 'border-alora-danger-border bg-alora-danger-soft text-alora-danger-ink';

  const closeHoverClasses = isOk
    ? 'text-alora-success-ink hover:bg-alora-success-badge'
    : 'text-alora-danger-ink hover:bg-alora-danger-badge';

  const bannerNode = (
    <div className="pointer-events-none fixed bottom-[4.25rem] left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 md:bottom-5 print:hidden">
      <div
        role={isOk ? 'status' : 'alert'}
        aria-live={isOk ? 'polite' : 'assertive'}
        className={`alora-toast-enter pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 shadow-xl ${toneClasses}`}
      >
        <div className="mt-2 shrink-0" aria-hidden="true">
          {isOk ? (
            <CheckCircle2 className="h-4 w-4 text-alora-success" />
          ) : (
            <AlertCircle className="h-4 w-4 text-alora-danger" />
          )}
        </div>
        <p className="min-w-0 flex-1 py-2 text-xs leading-relaxed font-medium">
          {displayText}
        </p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup notifikasi"
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors ${closeHoverClasses}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(bannerNode, document.body);
  }

  return bannerNode;
};
