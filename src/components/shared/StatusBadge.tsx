import React from 'react';
import { Lock } from 'lucide-react';

export type BadgeTone =
  | 'neutral'
  | 'navy'
  | 'gold'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

export type BadgeSize = 'sm' | 'md';

export interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  size?: BadgeSize;
  mono?: boolean;
  wrap?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-alora-neutral-border bg-alora-neutral-bg text-alora-neutral-ink',
  navy: 'border-alora-navy bg-alora-navy text-white',
  gold: 'border-[#B5895A]/65 bg-[#F2E4D0] text-[#5C3A16]',
  success: 'border-alora-success-border bg-alora-success-badge text-alora-success-ink',
  warning: 'border-alora-warning-border bg-alora-warning-badge text-alora-warning-ink',
  danger: 'border-alora-danger-border bg-alora-danger-badge text-alora-danger-ink',
  info: 'border-alora-info-border bg-alora-info-badge text-alora-info-ink',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-0.5 text-xs',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone = 'neutral',
  size = 'md',
  mono = false,
  wrap = false,
  className = '',
}) => {
  const allowWrap = wrap || label.length > 24;
  const layoutClasses = wrap
    ? 'max-w-full whitespace-normal break-words text-left'
    : allowWrap
      ? 'max-w-[11rem] whitespace-normal break-words text-left sm:max-w-full sm:shrink-0 sm:whitespace-nowrap'
      : 'max-w-full shrink-0 whitespace-nowrap';

  return (
    <span
      className={`inline-flex items-center rounded-md border font-semibold leading-tight tracking-[0.01em] tabular-nums ${layoutClasses} ${SIZE_CLASSES[size]} ${
        mono ? 'font-mono' : ''
      } ${TONE_CLASSES[tone]} ${className}`}
    >
      {label}
    </span>
  );
};

export interface ReadOnlyTagProps {
  label?: string;
  title?: string;
  className?: string;
}

export const ReadOnlyTag: React.FC<ReadOnlyTagProps> = ({
  label = 'Mode Baca',
  title,
  className = '',
}) => {
  return (
    <span
      title={title}
      className={`inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-alora-border bg-alora-linen px-2.5 py-0.5 text-xs font-medium leading-tight text-alora-passive ${className}`}
    >
      <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};
