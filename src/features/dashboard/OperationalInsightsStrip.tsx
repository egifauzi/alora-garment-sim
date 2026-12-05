import React from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { StatusBadge } from '../../components/shared';
import type { BadgeTone } from '../../components/shared';
import type {
  InsightSeverity,
  OperationalInsightCard,
} from '../../domain/operationalInsights';
import type { NavTabId } from '../../types';

export interface OperationalInsightsStripProps {
  insights: OperationalInsightCard[];
  onNavigateTab: (tab: NavTabId) => void;
}

const SEVERITY_META: Record<
  InsightSeverity,
  { borderClass: string; badgeTone: BadgeTone; Icon: React.ComponentType<{ className?: string }> }
> = {
  critical: {
    borderClass: 'border-l-4 border-l-alora-danger',
    badgeTone: 'danger',
    Icon: AlertTriangle,
  },
  attention: {
    borderClass: 'border-l-4 border-l-alora-gold',
    badgeTone: 'gold',
    Icon: Clock,
  },
  healthy: {
    borderClass: 'border-l-4 border-l-alora-success',
    badgeTone: 'success',
    Icon: CheckCircle2,
  },
};

export const OperationalInsightsStrip: React.FC<OperationalInsightsStripProps> = ({
  insights,
  onNavigateTab,
}) => {
  if (insights.length === 0) return null;

  if (insights.length === 1 && insights[0].severity === 'healthy') {
    const card = insights[0];
    return (
      <section className="alora-surface-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-alora-border border-l-4 border-l-alora-success bg-white px-4 py-3.5 shadow-2xs sm:px-5">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-alora-success-border bg-alora-success-soft text-alora-success">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-sm font-bold text-[#14171A]">
                {card.title}
              </span>
              <StatusBadge label={card.metricBadge} tone="success" mono />
            </div>
            <p className="mt-0.5 text-xs text-[#334155]">{card.detail}</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="font-display text-xs font-bold uppercase tracking-wider text-[#334155]">
          Prioritas Tindakan Hari Ini
        </h2>
        <span className="font-mono text-[11px] text-[#334155]">
          {insights.length} antrean terdeteksi
        </span>
      </div>

      <div className="alora-stagger grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {insights.map((card) => {
          const meta = SEVERITY_META[card.severity];
          const Icon = meta.Icon;

          return (
            <div
              key={card.id}
              className={`alora-card-interactive flex flex-col justify-between rounded-2xl border border-alora-border bg-white p-4 shadow-2xs hover:border-alora-border-strong ${meta.borderClass}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#334155]">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-alora-navy" />
                    <span>{card.category}</span>
                  </span>
                  <StatusBadge label={card.metricBadge} tone={meta.badgeTone} mono />
                </div>

                <h3 className="font-display mt-2 text-sm font-bold text-[#14171A]">
                  {card.title}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#334155]">
                  {card.detail}
                </p>
              </div>

              {card.targetTab !== 'dashboard' && (
                <button
                  type="button"
                  onClick={() => onNavigateTab(card.targetTab)}
                  className="mt-3.5 inline-flex min-h-11 sm:min-h-10 w-full items-center justify-between rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-2 text-xs font-semibold text-alora-navy transition-colors hover:border-alora-navy hover:bg-white"
                >
                  <span>{card.actionLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-alora-gold-ink" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
