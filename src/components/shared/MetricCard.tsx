import React from 'react';

export type MetricCardAccent = 'navy' | 'gold' | 'emerald' | 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'slate';

export interface MetricCardProps {
  label: string;
  value: string;
  sublabel?: string;
  accent?: MetricCardAccent;
  icon?: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

const ACCENT_BAR: Record<MetricCardAccent, string> = {
  navy: 'border-l-[3px] border-l-alora-navy',
  gold: 'border-l-[3px] border-l-alora-gold',
  emerald: 'border-l-[3px] border-l-alora-success',
  success: 'border-l-[3px] border-l-alora-success',
  warning: 'border-l-[3px] border-l-alora-warning',
  danger: 'border-l-[3px] border-l-alora-danger',
  info: 'border-l-[3px] border-l-alora-info',
  neutral: 'border-l-[3px] border-l-alora-planned',
  slate: 'border-l-[3px] border-l-alora-planned',
};

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  sublabel,
  accent = 'navy',
  icon,
  className = '',
  onClick,
}) => {
  const interactiveProps = onClick
    ? {
        role: 'button' as const,
        tabIndex: 0,
        onClick,
        onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        },
      }
    : {};

  const interactiveClass = onClick
    ? ' alora-metric-card-interactive cursor-pointer hover:bg-alora-linen/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-alora-gold'
    : '';

  const keepSingleLine = value.startsWith('Rp') || value.length <= 18;

  return (
    <div
      {...interactiveProps}
      className={`alora-metric-card rounded-xl border border-alora-border bg-white px-3 py-3.5 shadow-2xs transition-colors duration-150 hover:border-alora-border-strong sm:p-5 ${ACCENT_BAR[accent]}${interactiveClass} ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium tracking-[0.01em] text-alora-passive">
          {label}
        </span>
        {icon && (
          <span className="alora-metric-icon inline-flex shrink-0 items-center justify-center rounded-lg border border-alora-border/80 bg-alora-linen/70 p-1.5 text-alora-passive">
            {icon}
          </span>
        )}
      </div>
      <div className={`alora-type-kpi font-display mt-2 tabular-nums text-[#14171A] ${keepSingleLine ? 'whitespace-nowrap' : 'break-words'}`}>
        {value}
      </div>
      {sublabel && <div className="mt-1.5 text-xs font-normal text-alora-muted">{sublabel}</div>}
    </div>
  );
};
