import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  computeCenteredScrollLeft,
  computeSubTabScrollFlags,
  type SubTabScrollFlags,
} from './AloraSubTabBar';

export interface HorizontalScrollSliderProps {
  as?: 'div' | 'nav';
  ariaLabel?: string;
  className?: string;
  trackClassName?: string;
  activeKey?: string;
  leftTestId?: string;
  rightTestId?: string;
  leftAriaLabel?: string;
  rightAriaLabel?: string;
  chevronHideClass?: string;
  fadeBg?: 'linen' | 'white';
  children: React.ReactNode;
}

const SCROLL_EDGE_TOLERANCE_PX = 4;
const CHEVRON_NUDGE_PX = 165;
const CHEVRON_PILL_CLASS =
  'flex h-7 w-7 items-center justify-center rounded-full border border-alora-gold/60 bg-white/95 text-alora-navy shadow-xs transition-colors hover:border-alora-gold hover:bg-white';

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const HorizontalScrollSlider: React.FC<HorizontalScrollSliderProps> = ({
  as = 'div',
  ariaLabel,
  className = '',
  trackClassName = 'no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto',
  activeKey,
  leftTestId = 'slider-chevron-left',
  rightTestId = 'slider-chevron-right',
  leftAriaLabel = 'Geser ke kiri',
  rightAriaLabel = 'Geser ke kanan',
  chevronHideClass = '',
  fadeBg = 'linen',
  children,
}) => {
  const trackRef = useRef<HTMLElement | null>(null);
  const [scrollFlags, setScrollFlags] = useState<SubTabScrollFlags>({ canScrollLeft: false, canScrollRight: false });

  const syncScrollFlags = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const next = computeSubTabScrollFlags(el.scrollLeft, el.clientWidth, el.scrollWidth);
    setScrollFlags((prev) =>
      prev.canScrollLeft === next.canScrollLeft && prev.canScrollRight === next.canScrollRight ? prev : next,
    );
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    syncScrollFlags();
    el.addEventListener('scroll', syncScrollFlags, { passive: true });
    window.addEventListener('resize', syncScrollFlags);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncScrollFlags) : null;
    observer?.observe(el);
    return () => {
      el.removeEventListener('scroll', syncScrollFlags);
      window.removeEventListener('resize', syncScrollFlags);
      observer?.disconnect();
    };
  }, [syncScrollFlags, activeKey]);

  const hasOverflow = scrollFlags.canScrollLeft || scrollFlags.canScrollRight;

  useEffect(() => {
    const track = trackRef.current;
    if (!track || activeKey === undefined) return;
    const activeEl = track.querySelector<HTMLElement>('[aria-current="page"], [data-active="true"]');
    if (activeEl && track.scrollWidth > track.clientWidth + SCROLL_EDGE_TOLERANCE_PX) {
      const left = computeCenteredScrollLeft(activeEl.offsetLeft, activeEl.offsetWidth, track.clientWidth, track.scrollWidth);
      const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
      if (typeof track.scrollTo === 'function') track.scrollTo({ left, behavior });
      else track.scrollLeft = left;
    }
    syncScrollFlags();
  }, [activeKey, hasOverflow, syncScrollFlags]);

  const handleNudge = useCallback((direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;
    const delta = direction * CHEVRON_NUDGE_PX;
    const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
    if (typeof track.scrollBy === 'function') track.scrollBy({ left: delta, behavior });
    else track.scrollLeft += delta;
  }, []);

  const handleFocusCapture = useCallback((e: React.FocusEvent<HTMLElement>) => {
    const track = trackRef.current;
    const target = e.target as HTMLElement | null;
    if (!track || !target || target === track) return;
    if (track.scrollWidth <= track.clientWidth + SCROLL_EDGE_TOLERANCE_PX) return;
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'nearest',
        inline: 'nearest',
      });
    }
  }, []);

  const leftFadeStyle: React.CSSProperties = {
    background:
      fadeBg === 'white'
        ? 'linear-gradient(90deg, #FFFFFF 0%, rgba(255, 255, 255, 0) 100%)'
        : 'linear-gradient(90deg, #F5F3EC 0%, rgba(245, 243, 236, 0) 100%)',
  };
  const rightFadeStyle: React.CSSProperties = {
    background:
      fadeBg === 'white'
        ? 'linear-gradient(270deg, #FFFFFF 0%, rgba(255, 255, 255, 0) 100%)'
        : 'linear-gradient(270deg, #F5F3EC 0%, rgba(245, 243, 236, 0) 100%)',
  };
  const TrackTag = as;

  return (
    <div className={`isolate relative flex min-w-0 items-center gap-1 ${className}`.trim()}>
      {hasOverflow ? (
        <button type="button" data-side="left" data-testid={leftTestId} aria-label={leftAriaLabel} disabled={!scrollFlags.canScrollLeft} onClick={() => handleNudge(-1)} className={`alora-subtab-chevron pl-0.5 ${chevronHideClass}`.trim()}>
          <span className={CHEVRON_PILL_CLASS}><ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /></span>
        </button>
      ) : null}

      <div className="relative min-w-0 flex-1 overflow-hidden">
        <TrackTag
          ref={trackRef as React.RefObject<HTMLDivElement & HTMLElement>}
          aria-label={ariaLabel}
          onFocusCapture={handleFocusCapture}
          className={`relative w-full ${trackClassName}`.trim()}
        >
          {children}
        </TrackTag>
        {scrollFlags.canScrollLeft ? (
          <div aria-hidden="true" style={leftFadeStyle} className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-3 ${chevronHideClass}`.trim()} />
        ) : null}
        {scrollFlags.canScrollRight ? (
          <div aria-hidden="true" style={rightFadeStyle} className={`pointer-events-none absolute inset-y-0 right-0 z-10 w-3 ${chevronHideClass}`.trim()} />
        ) : null}
      </div>

      {hasOverflow ? (
        <button type="button" data-side="right" data-testid={rightTestId} aria-label={rightAriaLabel} disabled={!scrollFlags.canScrollRight} onClick={() => handleNudge(1)} className={`alora-subtab-chevron pr-0.5 ${chevronHideClass}`.trim()}>
          <span className={CHEVRON_PILL_CLASS}><ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /></span>
        </button>
      ) : null}
    </div>
  );
};
