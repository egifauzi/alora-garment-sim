import React from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import {
  isStrictlyFinancialAuditEntry,
  redactFinancialAuditSummary,
} from '../../services/auditLogSync';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type { AuditLogEntry } from '../../types';
import { canViewFinancials } from '../../utils/formatters';
import { formatAuditActionLabel } from './auditActionLabels';
import { LogTimestampGrid } from './LogTimestampPair';
import { StatusBadge } from './StatusBadge';

function isHiddenFinancialSyncEntry(entry: Pick<AuditLogEntry, 'actionCode' | 'summary'>): boolean {
  return isStrictlyFinancialAuditEntry(entry);
}

export const AuditSyncAlertBanner: React.FC = () => {
  const store = useOptionalAloraStore();
  if (!store) return null;

  const {
    currentUser,
    auditSyncQueue,
    auditSyncFailedCount,
    auditSyncLastError,
    retryFailedAuditSync,
    dismissAuditSyncError,
  } = store;

  if (!auditSyncLastError && auditSyncFailedCount === 0) {
    return null;
  }

  const showFinancials = canViewFinancials(currentUser);
  const visibleQueue = showFinancials
    ? auditSyncQueue
    : auditSyncQueue.filter((item) => !isHiddenFinancialSyncEntry(item.entry));
  const visibleFailedCount = visibleQueue.filter((item) => item.status === 'failed').length;
  const visiblePendingCount = visibleQueue.filter((item) => item.status === 'pending').length;

  if (
    !showFinancials &&
    visibleFailedCount === 0 &&
    (visiblePendingCount === 0 ||
      auditSyncFailedCount > 0 ||
      auditSyncQueue.some((item) => isHiddenFinancialSyncEntry(item.entry)))
  ) {
    return null;
  }

  const rawPrimaryError =
    visibleQueue.find((item) => item.status === 'failed')?.errorMessage ??
    (visibleFailedCount > 0 || showFinancials ? auditSyncLastError : null) ??
    'Sinkronisasi catatan audit ke server gagal.';
  const primaryError = redactFinancialAuditSummary(rawPrimaryError, showFinancials);
  const isRetrying = visiblePendingCount > 0;
  const visibleItems = visibleQueue.slice(0, 6);

  return (
    <section
      role="alert"
      aria-live="assertive"
      className="no-print mb-4 rounded-2xl border border-alora-border border-l-[3px] border-l-alora-danger bg-white px-4 py-3.5 text-[#14171A] shadow-xs print:hidden"
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-alora-danger"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold leading-snug text-alora-danger-ink">
                Sinkronisasi Audit ke Server Gagal
              </h2>
              {visibleFailedCount > 0 && (
                <StatusBadge
                  label={`${visibleFailedCount} Gagal`}
                  tone="danger"
                  size="sm"
                />
              )}
              {visiblePendingCount > 0 && (
                <StatusBadge
                  label={`${visiblePendingCount} Menunggu`}
                  tone="warning"
                  size="sm"
                />
              )}
            </div>
            <p className="break-words text-xs leading-relaxed text-alora-danger-ink">
              {primaryError}
            </p>
            <p className="text-xs leading-relaxed text-alora-danger-ink/90">
              Data tetap tersimpan lokal dan masuk antrean kirim ulang. Periksa koneksi atau tekan
              tombol kirim ulang untuk menyinkronkan catatan audit.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void retryFailedAuditSync()}
            disabled={isRetrying}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-alora-danger px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-alora-danger-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 shrink-0 ${isRetrying ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isRetrying ? 'Mengirim Ulang...' : 'Coba Kirim Ulang'}</span>
          </button>
          {visibleFailedCount === 0 && auditSyncLastError && (
            <button
              type="button"
              onClick={dismissAuditSyncError}
              aria-label="Tutup peringatan sinkronisasi audit"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-alora-danger-ink transition-colors hover:bg-alora-danger-badge"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {visibleItems.length > 0 && (
        <ul
          aria-label="Daftar antrean sinkronisasi audit"
          className="mt-3 space-y-1.5 border-t border-alora-danger-border/70 pt-2.5"
        >
          {visibleItems.map((item) => (
            <li
              key={item.entry.id}
              className="space-y-2 rounded-xl border border-alora-danger-border/60 bg-white px-3 py-2 text-xs text-[#14171A]"
            >
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-2">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[#14171A]">{item.entry.actorName}</span>
                    <span
                      data-action-code={item.entry.actionCode}
                      className="rounded bg-alora-linen px-1.5 py-0.5 text-xs font-medium text-alora-navy"
                    >
                      {formatAuditActionLabel(item.entry.actionCode)}
                    </span>
                  </div>
                  <p className="break-words leading-snug text-alora-muted">
                    {redactFinancialAuditSummary(item.entry.summary, showFinancials)}
                  </p>
                </div>
                <div className="shrink-0 self-start">
                  <StatusBadge
                    label={item.status === 'failed' ? 'Gagal Sinkron' : 'Menunggu Sinkron'}
                    tone={item.status === 'failed' ? 'danger' : 'warning'}
                    size="sm"
                  />
                </div>
              </div>
              <LogTimestampGrid iso={item.entry.createdAt} />
            </li>
          ))}
          {visibleQueue.length > visibleItems.length && (
            <li className="text-xs font-medium text-alora-danger-ink">
              +{visibleQueue.length - visibleItems.length} catatan audit lainnya dalam antrean.
            </li>
          )}
        </ul>
      )}
    </section>
  );
};
