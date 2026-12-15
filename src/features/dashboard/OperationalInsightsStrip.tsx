import React, { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Clock } from 'lucide-react';
import { StatusBadge } from '../../components/shared';
import type { BadgeTone } from '../../components/shared';
import type {
  InsightSeverity,
  OperationalInsightCard,
} from '../../domain/operationalInsights';
import type { NavIntent, NavTabId } from '../../types';

export interface OperationalInsightsStripProps {
  insights: OperationalInsightCard[];
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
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
  warning: {
    borderClass: 'border-l-4 border-l-alora-warning',
    badgeTone: 'warning',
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

const INITIAL_VISIBLE_INSIGHTS = 4;

export const OperationalInsightsStrip: React.FC<OperationalInsightsStripProps> = ({
  insights,
  onNavigateTab,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (insights.length === 0) return null;

  if (insights.length === 1 && insights[0].severity === 'healthy') {
    const card = insights[0];
    return (
      <section className="alora-surface-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-alora-border border-l-4 border-l-alora-success bg-white px-4 py-3.5 shadow-2xs sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-alora-success-border bg-alora-success-soft text-alora-success">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="alora-type-subheading break-words">
                {card.title}
              </span>
              <StatusBadge label={card.metricBadge} tone="success" />
            </div>
            <p className="alora-type-caption mt-0.5 break-words">{card.detail}</p>
          </div>
        </div>
      </section>
    );
  }

  const hasOverflow = insights.length > INITIAL_VISIBLE_INSIGHTS;
  const visibleInsights =
    hasOverflow && !expanded ? insights.slice(0, INITIAL_VISIBLE_INSIGHTS) : insights;
  const hiddenCount = insights.length - INITIAL_VISIBLE_INSIGHTS;
  const desktopColsClass = visibleInsights.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2';
  const oddSpanClass = visibleInsights.length === 3 ? 'alora-odd-last-full' : 'alora-odd-last-full-all';

  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <h2 className="alora-type-subheading">
          Prioritas Tindakan Hari Ini
        </h2>
        <span className="text-xs font-medium tabular-nums text-alora-passive">
          {insights.length} antrean terdeteksi
        </span>
      </div>

      <div className={`alora-stagger ${oddSpanClass} grid grid-cols-1 gap-3.5 sm:grid-cols-2 ${desktopColsClass} lg:gap-4`}>
        {visibleInsights.map((card) => {
          const meta = SEVERITY_META[card.severity];
          const Icon = meta.Icon;

          return (
            <div
              key={card.id}
              className={`alora-card-interactive flex min-w-0 flex-col justify-between rounded-2xl border border-alora-border bg-white p-4 shadow-2xs hover:border-alora-border-strong ${meta.borderClass}`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="alora-type-overline inline-flex items-center gap-1.5">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-alora-navy" />
                    <span>{card.category}</span>
                  </span>
                  <StatusBadge label={card.metricBadge} tone={meta.badgeTone} />
                </div>

                <h3 className="alora-type-subheading mt-2 break-words">
                  {card.title}
                </h3>
                <p className="alora-type-caption mt-1 line-clamp-2 break-words">
                  {card.detail}
                </p>
              </div>

              {card.targetTab !== 'dashboard' && (
                <button
                  type="button"
                  onClick={() => onNavigateTab(card.targetTab, card.targetIntent)}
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

      {hasOverflow && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-alora-navy transition-colors hover:border-alora-navy hover:bg-alora-linen"
          >
            <span>
              {expanded ? 'Ringkas tampilan' : `Lihat ${hiddenCount} pengingat lainnya`}
            </span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5 text-alora-gold-ink" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-alora-gold-ink" aria-hidden="true" />
            )}
          </button>
        </div>
      )}
    </section>
  );
};
