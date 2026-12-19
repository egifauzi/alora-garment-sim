import React, { useState } from 'react';
import { Activity, ChevronDown, ChevronUp } from 'lucide-react';
import { EmptyState, LogTimestampGrid, OverflowMarqueeText, StatusBadge } from '../../components/shared';
import {
  isStrictlyFinancialAuditEntry,
  redactFinancialAuditSummary,
  type AuditSyncStatus,
} from '../../services/auditLogSync';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type AuditLogEntry } from '../../types';
import { ROLE_PERMISSIONS } from '../../utils/formatters';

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

const INITIAL_VISIBLE_LOGS = 5;
const MAX_EXPANDED_LOGS = 25;

const PAYROLL_AUDIT_ACTIONS = new Set([
  'COMMIT_PAYROLL', 'PAYROLL_PAID', 'ADJUST_PAYROLL_LEDGER', 'TOGGLE_PAYROLL_MODULE',
]);
const MULTI_WH_AUDIT_ACTIONS = new Set([
  'ADD_WAREHOUSE_SITE', 'UPDATE_WAREHOUSE_SITE', 'TOGGLE_MULTI_WAREHOUSE',
  'WAREHOUSE_TRANSFER_INSTANT', 'WAREHOUSE_TRANSFER_OUT', 'WAREHOUSE_TRANSFER_RECEIVE', 'WAREHOUSE_TRANSFER_CANCEL',
  'CREATE_WAREHOUSE_TRANSFER', 'RECEIVE_WAREHOUSE_TRANSFER', 'CANCEL_WAREHOUSE_TRANSFER',
]);
const PAYROLL_SETTINGS_RE = /\b(payroll|upah borongan|gaji borongan|aturan penyesuaian grade b)\b/i;
const MULTI_WH_SETTINGS_RE = /\b(multi[-\s]?gudang|transfer antar gudang|gudang cabang)\b/i;

export const AuditActivityPanel: React.FC<AuditActivityPanelProps> = ({
  auditLogs,
  showFinancials = false,
  unsyncedStatusById,
}) => {
  const [expanded, setExpanded] = useState(false);
  const store = useOptionalAloraStore();
  const queueStatusMap = new Map<string, AuditSyncStatus>(
    (store?.auditSyncQueue ?? []).map((item) => [item.entry.id, item.status])
  );
  const hidePayrollLogs = Boolean(store && !store.companySettings.enablePayrollModule);
  const hideMultiWhLogs = Boolean(store && !isMultiWarehouseEnabled(store.companySettings));
  const visibleAuditLogs = auditLogs.filter((log) => {
    if (!showFinancials && isStrictlyFinancialAuditEntry(log)) return false;
    if (hidePayrollLogs) {
      if (PAYROLL_AUDIT_ACTIONS.has(log.actionCode)) return false;
      if (log.actionCode === 'UPDATE_COMPANY_SETTINGS' && PAYROLL_SETTINGS_RE.test(log.summary)) return false;
    }
    if (hideMultiWhLogs) {
      if (MULTI_WH_AUDIT_ACTIONS.has(log.actionCode)) return false;
      if (log.actionCode === 'UPDATE_COMPANY_SETTINGS' && MULTI_WH_SETTINGS_RE.test(log.summary)) return false;
    }
    return true;
  });
  const hasOverflow = visibleAuditLogs.length > INITIAL_VISIBLE_LOGS;
  const expandedCount = Math.min(visibleAuditLogs.length, MAX_EXPANDED_LOGS);
  const recentLogs = visibleAuditLogs.slice(0, expanded ? MAX_EXPANDED_LOGS : INITIAL_VISIBLE_LOGS);
  const renderSummary = (summary: string) => redactFinancialAuditSummary(summary, showFinancials);

  return (
    <section className="alora-tactile-surface overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Activity className="h-4 w-4 shrink-0 text-alora-navy" />
          <div className="min-w-0">
            <h2 className="alora-type-subheading">Aktivitas Terbaru Pabrik</h2>
            <p className="alora-type-caption mt-0.5">Catatan waktu Indonesia Barat (WIB).</p>
          </div>
        </div>
        <StatusBadge label={`${visibleAuditLogs.length} Catatan`} tone="neutral" />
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
        <>
          <div className="alora-odd-last-full-lg grid grid-cols-1 lg:grid-cols-2">
            {recentLogs.map((log) => {
              const syncStatus = resolveSyncStatus(log.id, queueStatusMap, unsyncedStatusById);
              return (
                <div
                  key={log.id}
                  className="min-w-0 space-y-2 border-b border-alora-border px-4 py-3 transition-colors duration-150 hover:bg-alora-linen sm:px-5 lg:odd:border-r lg:last:border-r-0"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <OverflowMarqueeText text={log.actorName} className="text-xs font-semibold text-[#14171A]" />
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
                  <LogTimestampGrid iso={log.createdAt} />
                  <p className="break-words text-xs leading-relaxed text-[#334155]">
                    {renderSummary(log.summary)}
                  </p>
                </div>
              );
            })}
          </div>
          {hasOverflow && (
            <div className="flex justify-center bg-alora-linen/60 px-4 py-2.5 sm:px-5">
              <button
                type="button"
                data-testid="audit-toggle-expand"
                aria-expanded={expanded}
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-alora-navy transition-colors hover:border-alora-navy hover:bg-alora-linen"
              >
                <span>
                  {expanded ? 'Ringkas (5 Terbaru)' : `Lihat Semua (${expandedCount} Catatan)`}
                </span>
                {expanded ? (
                  <ChevronUp className="h-3.5 w-3.5 text-alora-gold-ink" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-alora-gold-ink" aria-hidden="true" />
                )}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};
