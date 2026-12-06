import React from 'react';

export type MetricCardAccent =
  | 'navy'
  | 'gold'
  | 'emerald'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'neutral'
  | 'slate';

export interface MetricCardProps {
  label: string;
  value: string;
  sublabel?: string;
  accent?: MetricCardAccent;
  icon?: React.ReactNode;
  className?: string;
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
}) => {
  return (
    <div
      className={`rounded-xl border border-alora-border bg-white p-3.5 shadow-2xs transition-colors duration-150 hover:border-alora-border-strong sm:p-5 ${ACCENT_BAR[accent]} ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[11px] font-semibold uppercase tracking-[0.08em] text-alora-passive">
          {label}
        </span>
        {icon && <span className="shrink-0 text-alora-passive">{icon}</span>}
      </div>
      <div className="mt-2 break-words font-mono text-lg font-bold tabular-nums text-[#14171A] sm:text-2xl">
        {value}
      </div>
      {sublabel && <div className="mt-1.5 text-xs font-normal text-alora-muted">{sublabel}</div>}
    </div>
  );
};
