import React from 'react';

export type BadgeTone =
  | 'neutral'
  | 'navy'
  | 'gold'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

export interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  mono?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-[#94A3B8] bg-[#E2E8F0] text-[#1E293B]',
  navy: 'border-alora-navy bg-alora-navy text-white',
  gold: 'border-[#B5895A]/65 bg-[#F2E4D0] text-[#5C3A16]',
  success: 'border-alora-success-border bg-alora-success-badge text-alora-success-ink',
  warning: 'border-alora-warning-border bg-alora-warning-badge text-alora-warning-ink',
  danger: 'border-alora-danger-border bg-alora-danger-badge text-alora-danger-ink',
  info: 'border-alora-info-border bg-alora-info-badge text-alora-info-ink',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone = 'neutral',
  mono = false,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md border px-2.5 py-0.5 text-[11px] font-semibold leading-tight tracking-[0.01em] ${
        mono ? 'font-mono tabular-nums' : ''
      } ${TONE_CLASSES[tone]} ${className}`}
    >
      {label}
    </span>
  );
};
