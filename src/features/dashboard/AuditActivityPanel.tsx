import React from 'react';
import { Activity } from 'lucide-react';
import { EmptyState, StatusBadge } from '../../components/shared';
import { redactFinancialAuditSummary, type AuditSyncStatus } from '../../services/auditLogSync';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type { AuditLogEntry } from '../../types';
import { ROLE_PERMISSIONS, formatDateTimeSecondsWib } from '../../utils/formatters';

interface AuditActivityPanelProps {
  auditLogs: AuditLogEntry[];
  showFinancials?: boolean;
  unsyncedStatusById?: ReadonlyMap<string, AuditSyncStatus> | Record<string, AuditSyncStatus>;
}

function resolveSyncStatus(
  entryId: string,
  queueStatusMap: Map<string, AuditSyncStatus>,
  unsyncedStatusById?: ReadonlyMap<string, AuditSyncStatus> | Record<string, AuditSyncStatus>
): AuditSyncStatus | undefined {
  if (unsyncedStatusById) {
    if (unsyncedStatusById instanceof Map) {
      const explicit = unsyncedStatusById.get(entryId);
      if (explicit) return explicit;
    } else if (entryId in unsyncedStatusById) {
      return (unsyncedStatusById as Record<string, AuditSyncStatus>)[entryId];
    }
  }
  return queueStatusMap.get(entryId);
}

export const AuditActivityPanel: React.FC<AuditActivityPanelProps> = ({
  auditLogs,
  showFinancials = true,
  unsyncedStatusById,
}) => {
  const store = useOptionalAloraStore();
  const queueStatusMap = new Map<string, AuditSyncStatus>(
    (store?.auditSyncQueue ?? []).map((item) => [item.entry.id, item.status])
  );
  const recentLogs = auditLogs.slice(0, 10);
  const renderSummary = (summary: string) => redactFinancialAuditSummary(summary, showFinancials);

  return (
    <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Activity className="h-4 w-4 shrink-0 text-alora-navy" />
          <div className="min-w-0">
            <h2 className="alora-type-subheading">Aktivitas Terbaru Pabrik</h2>
            <p className="alora-type-caption mt-0.5">Catatan waktu Indonesia Barat (WIB).</p>
          </div>
        </div>
        <StatusBadge label={`${auditLogs.length} Catatan`} tone="neutral" />
      </div>

      {recentLogs.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EmptyState
            icon={<Activity className="h-5 w-5 text-alora-navy" />}
            title="Belum Ada Aktivitas Tercatat"
            description="Belum ada aktivitas operasional tercatat."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2">
          {recentLogs.map((log) => {
            const syncStatus = resolveSyncStatus(log.id, queueStatusMap, unsyncedStatusById);
            return (
              <div
                key={log.id}
                className="min-w-0 space-y-1 border-b border-alora-border px-4 py-3 transition-colors duration-150 hover:bg-alora-linen sm:px-5 lg:odd:border-r"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="truncate text-xs font-semibold text-[#14171A]">{log.actorName}</span>
                    <StatusBadge
                      label={ROLE_PERMISSIONS[log.actorRole]?.shortBadge ?? log.actorRole}
                      tone="neutral"
                    />
                    {syncStatus === 'failed' && (
                      <StatusBadge label="Gagal Sinkron" tone="danger" size="sm" />
                    )}
                    {syncStatus === 'pending' && (
                      <StatusBadge label="Menunggu Sinkron" tone="warning" size="sm" />
                    )}
                  </div>
                  <span className="text-xs tabular-nums text-[#334155]">
                    {formatDateTimeSecondsWib(log.createdAt)}
                  </span>
                </div>
                <p className="break-words text-xs leading-relaxed text-[#334155]">
                  {renderSummary(log.summary)}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
