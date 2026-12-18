import React from 'react';
import { History } from 'lucide-react';
import { StatusBadge } from '../../components/shared';
import type { TraceTimelineEvent } from '../../domain/warehouseTraceTypes';
import type { BadgeTone } from '../../components/shared';

const DOT_TONE: Record<BadgeTone, string> = {
  neutral: 'bg-alora-border-strong',
  navy: 'bg-alora-navy',
  gold: 'bg-alora-gold',
  success: 'bg-alora-success-border',
  warning: 'bg-alora-warning',
  danger: 'bg-alora-danger',
  info: 'bg-alora-navy',
};

interface TraceInspectorTimelineProps {
  events: readonly TraceTimelineEvent[];
  hasFallback: boolean;
}

export const TraceInspectorTimeline: React.FC<TraceInspectorTimelineProps> = ({ events, hasFallback }) => (
  <section className="space-y-2" aria-label="Riwayat pergerakan" data-testid="trace-timeline">
    <h4 className="alora-type-overline flex items-center gap-1.5 text-alora-navy">
      <History className="h-3.5 w-3.5 text-alora-gold-ink" aria-hidden="true" />
      Riwayat Pergerakan (WIB)
      <span className="tabular-nums text-alora-gold-ink">({events.length})</span>
    </h4>
    {events.length === 0 ? (
      <p className="rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs text-[#334155]">
        Belum ada catatan pergerakan untuk item ini.
      </p>
    ) : (
      <ol className="relative space-y-3 border-l border-alora-border pl-4">
        {events.map((event) => (
          <li key={event.id} className="relative min-w-0" data-testid="trace-timeline-event">
            <span
              aria-hidden="true"
              className={`absolute -left-[1.3125rem] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white ${DOT_TONE[event.tone]}`}
            />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.6875rem] font-semibold tabular-nums text-[#334155]">
              <span>{event.dateWib}</span>
              <span>{event.timeWib || '—'}</span>
              {event.isEstimatedFallback ? <StatusBadge label="Perkiraan" tone="neutral" size="sm" /> : null}
            </div>
            <div className="break-words text-sm font-semibold leading-snug text-[#14171A]">{event.title}</div>
            {event.detail ? <div className="break-words text-xs leading-snug text-[#334155]">{event.detail}</div> : null}
            {event.location || event.actorName ? (
              <div className="break-words text-xs text-[#334155]">
                {[event.location, event.actorName ? `Oleh ${event.actorName}` : undefined].filter(Boolean).join(' • ')}
              </div>
            ) : null}
            {event.removedValueLabel ? (
              <div className="font-mono text-xs font-semibold text-alora-navy">{event.removedValueLabel}</div>
            ) : null}
          </li>
        ))}
      </ol>
    )}
    {hasFallback ? (
      <p className="text-[0.6875rem] leading-snug text-[#334155]" data-testid="trace-timeline-fallback-note">
        Sebagian riwayat disusun dari tanggal pada catatan item, bukan dari log gerakan lengkap.
      </p>
    ) : null}
  </section>
);
