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
  neutral: 'border-[#94A3B8] bg-[#E2E8F0] text-[#1E293B]',
  navy: 'border-alora-navy bg-alora-navy text-white',
  gold: 'border-[#B5895A]/65 bg-[#F2E4D0] text-[#5C3A16]',
  success: 'border-emerald-600/55 bg-emerald-100 text-emerald-950',
  warning: 'border-amber-600/55 bg-amber-100 text-amber-950',
  danger: 'border-red-600/55 bg-red-100 text-red-950',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone = 'neutral',
  mono = false,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md border px-2.5 py-0.5 text-[11px] font-semibold leading-tight ${
        mono ? 'font-mono tabular-nums' : ''
      } ${TONE_CLASSES[tone]} ${className}`}
    >
      {label}
    </span>
  );
};
