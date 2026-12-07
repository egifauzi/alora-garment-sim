import React from 'react';
import { Activity } from 'lucide-react';
import { EmptyState, StatusBadge } from '../../components/shared';
import type { AuditLogEntry } from '../../types';
import { ROLE_PERMISSIONS, formatDateTimeSecondsWib } from '../../utils/formatters';

interface AuditActivityPanelProps {
  auditLogs: AuditLogEntry[];
  showFinancials?: boolean;
}

export const AuditActivityPanel: React.FC<AuditActivityPanelProps> = ({
  auditLogs,
  showFinancials = true,
}) => {
  const recentLogs = auditLogs.slice(0, 10);
  const renderSummary = (summary: string) =>
    showFinancials
      ? summary
      : summary
          .replace(/\s*[•|-]?\s*Nilai dikeluarkan dari buku:\s*Rp\s?[\d.,]+/gi, '')
          .replace(/Rp\s?[\d.,]+/g, '[Nominal Disembunyikan]');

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
          {recentLogs.map((log) => (
            <div
              key={log.id}
              className="min-w-0 space-y-1 border-b border-alora-border px-4 py-3 transition-colors duration-150 hover:bg-alora-linen sm:px-5 lg:odd:border-r"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-xs font-semibold text-[#14171A]">{log.actorName}</span>
                  <StatusBadge
                    label={ROLE_PERMISSIONS[log.actorRole]?.shortBadge ?? log.actorRole}
                    tone="neutral"
                  />
                </div>
                <span className="text-xs tabular-nums text-[#334155]">
                  {formatDateTimeSecondsWib(log.createdAt)}
                </span>
              </div>
              <p className="break-words text-xs leading-relaxed text-[#334155]">
                {renderSummary(log.summary)}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
