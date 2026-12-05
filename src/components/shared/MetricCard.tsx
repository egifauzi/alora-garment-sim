import React from 'react';

export interface MetricCardProps {
  label: string;
  value: string;
  sublabel?: string;
  accent?: 'navy' | 'gold' | 'emerald' | 'danger' | 'slate';
  icon?: React.ReactNode;
  className?: string;
}

const ACCENT_BAR: Record<NonNullable<MetricCardProps['accent']>, string> = {
  navy: 'border-l-4 border-l-alora-navy',
  gold: 'border-l-4 border-l-alora-gold',
  emerald: 'border-l-4 border-l-emerald-700',
  danger: 'border-l-4 border-l-red-700',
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
      className={`rounded-xl border border-alora-border bg-white p-4 sm:p-5 shadow-2xs transition-colors hover:border-alora-border-strong ${ACCENT_BAR[accent]} ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[11px] font-semibold uppercase tracking-[0.08em] text-[#334155]">
          {label}
        </span>
        {icon && <span className="text-[#334155]">{icon}</span>}
      </div>
      <div className="mt-2 break-words font-mono text-lg font-bold tabular-nums text-[#14171A] sm:text-2xl">
        {value}
      </div>
      {sublabel && <div className="mt-1.5 text-xs text-[#334155]">{sublabel}</div>}
    </div>
  );
};
