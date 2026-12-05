import React from 'react';

export type BadgeTone =
  | 'neutral'
  | 'navy'
  | 'gold'
  | 'success'
  | 'warning'
  | 'danger';

export interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  mono?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-alora-border bg-alora-linen text-[#474D52]',
  navy: 'border-alora-navy bg-alora-navy text-white',
  gold: 'border-alora-gold/45 bg-alora-gold-muted text-[#7A562D]',
  success: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  warning: 'border-amber-300 bg-amber-50 text-amber-900',
  danger: 'border-red-300 bg-red-50 text-red-800',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone = 'neutral',
  mono = false,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-[11px] font-medium leading-tight ${
        mono ? 'font-mono tabular-nums' : ''
      } ${TONE_CLASSES[tone]} ${className}`}
    >
      {label}
    </span>
  );
};
