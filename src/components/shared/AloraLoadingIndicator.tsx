import React from 'react';

export interface AloraInlineSpinnerProps {
  size?: 14 | 16;
  tone?: 'navy' | 'gold' | 'light';
  className?: string;
}

const TONE_CLASS: Record<NonNullable<AloraInlineSpinnerProps['tone']>, string> = {
  navy: 'text-alora-navy',
  gold: 'text-alora-gold',
  light: 'text-alora-gold-light',
};

/** Crisp ring spinner. Spins only when motion is allowed; otherwise a static, subtle ring. */
export const AloraInlineSpinner: React.FC<AloraInlineSpinnerProps> = ({ size = 14, tone = 'gold', className = '' }) => (
  <svg
    aria-hidden="true"
    focusable="false"
    data-alora-spinner="true"
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    className={`shrink-0 opacity-70 motion-safe:animate-spin motion-safe:opacity-100 ${TONE_CLASS[tone]} ${className}`.trim()}
  >
    <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" />
    <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export interface AloraTopLoadBarProps {
  active: boolean;
  /** Non-zero value renders a one-shot confirmation sweep after a fast sync. */
  shimmerSeq?: number;
  /** Status copy for the floating pill, e.g. "Memuat modul...". */
  label?: string;
  /** Set false when the host already renders the hairline (AppShell keeps its own tested markup). */
  hairline?: boolean;
}

/**
 * 2.5px Brushed Gold hairline (transform-only animation) with an optional solid status pill.
 * Existing `data-alora-data-load-bar` / `data-loading-active` hooks are preserved.
 */
export const AloraTopLoadBar: React.FC<AloraTopLoadBarProps> = ({ active, shimmerSeq = 0, label, hairline = true }) => (
  <>
    {!hairline ? null : active ? (
      <div
        aria-hidden="true"
        data-alora-data-load-bar="true"
        data-loading-active="true"
        className="alora-data-load-bar alora-data-load-bar-active alora-load-bar-indeterminate pointer-events-none no-print"
      />
    ) : shimmerSeq > 0 ? (
      <div
        key={shimmerSeq}
        aria-hidden="true"
        data-alora-data-load-bar="true"
        className="alora-data-load-bar pointer-events-none no-print"
      />
    ) : null}
    <div
      role="status"
      aria-live="polite"
      data-alora-load-status="true"
      className="pointer-events-none absolute right-2 top-2 z-20 flex justify-end sm:right-4 no-print"
    >
      {active && label ? (
        <span className="alora-load-pill inline-flex min-w-0 items-center gap-2 rounded-full border border-alora-border bg-white px-3 py-1 text-[0.6875rem] font-medium text-alora-navy sm:text-xs">
          <AloraInlineSpinner size={14} tone="gold" />
          <span className="whitespace-normal">{label}</span>
        </span>
      ) : null}
    </div>
  </>
);

export interface AloraSurfaceSkeletonProps {
  className?: string;
  /** Accessible description; the block is hidden from assistive tech when omitted. */
  label?: string;
  tone?: 'stone' | 'navy';
  children?: React.ReactNode;
}

/** Warm-stone shimmer placeholder reserving layout for lazy modals, camera and panels. */
export const AloraSurfaceSkeleton: React.FC<AloraSurfaceSkeletonProps> = ({ className = '', label, tone = 'stone', children }) => (
  <div
    {...(label ? { role: 'status', 'aria-label': label } : { 'aria-hidden': true })}
    data-alora-skeleton="true"
    className={`alora-skeleton-shimmer ${tone === 'navy' ? 'alora-skeleton-shimmer-navy' : ''} rounded-xl border border-alora-border ${className}`.trim()}
  >
    {children}
  </div>
);
