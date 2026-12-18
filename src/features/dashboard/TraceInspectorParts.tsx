import React from 'react';
import { ChevronRight } from 'lucide-react';
import { EntityThumbnail, OverflowMarqueeText, StatusBadge, type BadgeTone } from '../../components/shared';
import type { TraceTarget } from '../../domain/warehouseTraceTypes';

export type TraceDrillHandler = (target: TraceTarget) => void;

export const TraceSection: React.FC<{ title: string; count?: number; children: React.ReactNode }> = ({
  title, count, children,
}) => (
  <section className="space-y-2" aria-label={title}>
    <h4 className="alora-type-overline text-alora-navy">
      {title}
      {count !== undefined ? <span className="ml-1.5 tabular-nums text-alora-gold-ink">({count})</span> : null}
    </h4>
    {children}
  </section>
);

export const TraceStatGrid: React.FC<{ items: ReadonlyArray<{ label: string; value: string }> }> = ({ items }) => (
  <dl className="grid grid-cols-2 gap-2">
    {items.map((item) => (
      <div key={item.label} className="min-w-0 rounded-xl border border-alora-border bg-alora-linen px-3 py-2">
        <dt className="text-[0.6875rem] font-semibold text-[#334155]">{item.label}</dt>
        <dd className="mt-0.5 break-words text-sm font-bold tabular-nums text-alora-navy">{item.value}</dd>
      </div>
    ))}
  </dl>
);

export const TraceChips: React.FC<{ items: readonly string[] }> = ({ items }) =>
  items.length === 0 ? null : (
    <div className="flex flex-wrap gap-1">
      {items.map((part) => (
        <span
          key={part}
          className="inline-flex max-w-full items-center rounded-md border border-alora-border bg-white px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-tight text-alora-navy"
        >
          {part}
        </span>
      ))}
    </div>
  );

export const TraceInfoLine: React.FC<{ label: string; value?: string }> = ({ label, value }) =>
  value ? (
    <div className="flex min-w-0 flex-col gap-0.5 text-xs sm:flex-row sm:gap-2">
      <span className="shrink-0 font-semibold text-[#334155] sm:w-32">{label}</span>
      <span className="min-w-0 break-words font-medium text-[#14171A]">{value}</span>
    </div>
  ) : null;

interface TraceDrillRowProps {
  code?: string;
  title: string;
  meta?: string;
  badge?: { label: string; tone: BadgeTone };
  thumbSrc?: string;
  target?: TraceTarget;
  onDrill?: TraceDrillHandler;
  highlighted?: boolean;
  dimmed?: boolean;
  testId?: string;
  action?: React.ReactNode;
}

export const TraceDrillRow: React.FC<TraceDrillRowProps> = ({
  code, title, meta, badge, thumbSrc, target, onDrill, highlighted = false, dimmed = false, testId, action,
}) => {
  const clickable = Boolean(target && onDrill);
  const frame = `flex min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-left ${
    highlighted ? 'border-alora-gold bg-alora-gold-muted' : 'border-alora-border bg-white'
  } ${dimmed ? 'opacity-80' : ''}`;
  const body = (
    <>
      {thumbSrc !== undefined ? (
        <EntityThumbnail src={thumbSrc} alt={title} fallbackCode={code ?? title} size="sm" />
      ) : null}
      <div className="min-w-0 flex-1">
        {code ? (
          <OverflowMarqueeText text={code} className="font-mono text-xs font-bold tabular-nums text-alora-navy" />
        ) : null}
        <div className="break-words text-sm font-semibold leading-snug text-[#14171A]">{title}</div>
        {meta ? <div className="break-words text-xs leading-snug text-[#334155]">{meta}</div> : null}
      </div>
      {badge ? <StatusBadge label={badge.label} tone={badge.tone} size="sm" /> : null}
      {clickable ? <ChevronRight className="h-4 w-4 shrink-0 text-alora-gold-ink" aria-hidden="true" /> : null}
    </>
  );
  if (clickable && target && onDrill) {
    return (
      <div className="flex min-w-0 items-stretch gap-1.5" data-testid={testId}>
        <button
          type="button"
          aria-label={`Buka rincian ${title}`}
          onClick={() => onDrill(target)}
          className={`${frame} min-h-11 flex-1 transition-colors hover:border-alora-navy`}
        >
          {body}
        </button>
        {action}
      </div>
    );
  }
  return (
    <div className="flex min-w-0 items-stretch gap-1.5" data-testid={testId}>
      <div className={`${frame} flex-1`}>{body}</div>
      {action}
    </div>
  );
};
