import React from 'react';

export interface MetricCardProps {
  label: string;
  value: string;
  sublabel?: string;
  accent?: 'navy' | 'gold' | 'emerald' | 'success' | 'warning' | 'danger' | 'info' | 'slate';
  icon?: React.ReactNode;
  className?: string;
}

const ACCENT_BAR: Record<NonNullable<MetricCardProps['accent']>, string> = {
  navy: 'border-l-4 border-l-alora-navy',
  gold: 'border-l-4 border-l-alora-gold',
  emerald: 'border-l-4 border-l-alora-success',
  success: 'border-l-4 border-l-alora-success',
  warning: 'border-l-4 border-l-alora-warning',
  danger: 'border-l-4 border-l-alora-danger',
  info: 'border-l-4 border-l-alora-info',
  slate: 'border-l-4 border-l-[#64748B]',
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
      className={`rounded-xl border border-alora-border bg-white p-4 sm:p-5 shadow-2xs transition-colors duration-150 hover:border-alora-border-strong ${ACCENT_BAR[accent]} ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[11px] font-semibold uppercase tracking-[0.08em] text-alora-muted">
          {label}
        </span>
        {icon && <span className="text-alora-muted">{icon}</span>}
      </div>
      <div className="mt-2 break-words font-mono text-lg font-bold tabular-nums text-[#14171A] sm:text-2xl">
        {value}
      </div>
      {sublabel && <div className="mt-1.5 text-xs text-alora-muted">{sublabel}</div>}
    </div>
  );
};
