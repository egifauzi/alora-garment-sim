import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, RefreshCw, WifiOff, X } from 'lucide-react';
import { redactFinancialAuditSummary } from '../../services/auditLogSync';
import type { CloudLedgerNotice, DemoLedgerStatus } from '../../services/demoLedgerTypes';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type { UserProfile } from '../../types';
import { canViewFinancials } from '../../utils/formatters';
import { StatusBadge } from './StatusBadge';

export interface CloudLedgerAlertBannerViewProps {
  cloudStatus: DemoLedgerStatus;
  cloudNotice: CloudLedgerNotice | null;
  currentUser: UserProfile | null;
  onReload: () => Promise<boolean> | void;
  onDismiss?: () => void;
}

export const CloudLedgerAlertBannerView: React.FC<CloudLedgerAlertBannerViewProps> = ({
  cloudStatus,
  cloudNotice,
  currentUser,
  onReload,
  onDismiss,
}) => {
  const [reloading, setReloading] = useState(false);
  const [copied, setCopied] = useState(false);

  if (cloudStatus === 'booting' && !cloudNotice) {
    return (
      <section
        role="status"
        aria-live="polite"
        data-testid="cloud-ledger-booting-banner"
        className="no-print relative mb-3 flex items-center gap-2.5 overflow-hidden rounded-2xl border border-alora-info-border bg-alora-info-soft px-4 py-3 text-xs font-medium text-alora-info-ink shadow-2xs print:hidden"
      >
        <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-alora-info" aria-hidden="true" />
        <span>Menghubungkan ke server data pabrik...</span>
        <span aria-hidden="true" className="alora-skeleton pointer-events-none absolute inset-x-0 bottom-0 h-1 opacity-75" />
      </section>
    );
  }

  const effectiveNotice: CloudLedgerNotice | null =
    cloudNotice ??
    (cloudStatus === 'offline_error'
      ? {
          kind: 'offline_refused',
          title: 'Koneksi ke Server Data Pabrik Terputus',
          message:
            'Penyimpanan dinonaktifkan sementara agar tidak terjadi salinan lokal terpisah. Sambungkan internet lalu muat ulang data terbaru.',
        }
      : null);

  if (!effectiveNotice) return null;

  const isDanger =
    effectiveNotice.kind === 'boot_offline' ||
    effectiveNotice.kind === 'offline_refused' ||
    effectiveNotice.kind === 'conservation_refused';
  const showFinancials = canViewFinancials(currentUser);
  const redactedSummary = effectiveNotice.unsavedSummary
    ? redactFinancialAuditSummary(effectiveNotice.unsavedSummary, showFinancials)
    : null;
  const badgeLabel =
    effectiveNotice.kind === 'reset_epoch_changed'
      ? 'Dataset Direset'
      : effectiveNotice.kind === 'version_conflict'
      ? 'Konflik Versi'
      : effectiveNotice.kind === 'remote_update_while_editing'
      ? 'Pembaruan Server'
      : effectiveNotice.kind === 'conservation_refused'
      ? 'Neraca Ditolak'
      : 'Koneksi Terputus';

  const handleReload = async () => {
    setReloading(true);
    try {
      await onReload();
    } finally {
      setReloading(false);
    }
  };

  const handleCopy = async () => {
    if (!redactedSummary) return;
    try {
      await navigator.clipboard?.writeText(redactedSummary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      role="alert"
      aria-live={isDanger ? 'assertive' : 'polite'}
      data-testid={isDanger ? 'cloud-ledger-offline-banner' : 'cloud-ledger-conflict-banner'}
      data-notice-kind={effectiveNotice.kind}
      className={`no-print mb-4 rounded-2xl border px-4 py-3.5 shadow-2xs print:hidden ${
        isDanger
          ? 'border-alora-danger-border bg-alora-danger-soft text-alora-danger-ink'
          : 'border-alora-warning-border bg-alora-warning-soft text-alora-warning-ink'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          {isDanger ? (
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-alora-danger" aria-hidden="true" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-alora-warning" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold leading-snug">{effectiveNotice.title}</h2>
              <StatusBadge label={badgeLabel} tone={isDanger ? 'danger' : 'warning'} size="sm" />
            </div>
            <p className="break-words text-xs leading-relaxed">{effectiveNotice.message}</p>
            {effectiveNotice.updatedByName && (
              <p className="text-xs font-medium tabular-nums">
                Pembaruan terakhir oleh {effectiveNotice.updatedByName}
                {effectiveNotice.remoteVersion ? ` • Versi #${effectiveNotice.remoteVersion}` : ''}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void handleReload()}
            disabled={reloading}
            className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              isDanger
                ? 'bg-alora-danger hover:bg-alora-danger-hover'
                : 'bg-alora-navy hover:bg-alora-navy-light'
            }`}
          >
            <RefreshCw className={`h-4 w-4 shrink-0 ${reloading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{reloading ? 'Memuat Ulang...' : 'Muat Ulang Data Terbaru'}</span>
          </button>
          {effectiveNotice.kind === 'remote_update_while_editing' && onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Tutup pemberitahuan pembaruan server"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-alora-warning-ink transition-colors hover:bg-alora-warning-badge"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {redactedSummary && (
        <div
          data-testid="cloud-ledger-unsaved-summary"
          className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white px-3.5 py-2.5 text-xs text-[#14171A] ${
            isDanger ? 'border-alora-danger-border/70' : 'border-alora-warning-border/80'
          }`}
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-xs font-semibold text-alora-navy">Catatan Ketikan Terakhir Anda</div>
            <p className="break-words leading-relaxed text-alora-muted">{redactedSummary}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-2 text-xs font-semibold text-alora-navy transition-colors hover:bg-alora-stone"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-alora-success" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{copied ? 'Tersalin' : 'Salin Catatan'}</span>
          </button>
        </div>
      )}
    </section>
  );
};

export const CloudLedgerAlertBanner: React.FC = () => {
  const store = useOptionalAloraStore();
  if (!store || !store.isCloudLedgerActive) return null;
  return (
    <CloudLedgerAlertBannerView
      cloudStatus={store.cloudStatus}
      cloudNotice={store.cloudNotice}
      currentUser={store.currentUser}
      onReload={store.reloadCloudLedger}
      onDismiss={store.dismissCloudNotice}
    />
  );
};
