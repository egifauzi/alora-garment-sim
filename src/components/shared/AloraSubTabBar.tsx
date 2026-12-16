import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface AloraSubTabItem<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
}

export interface AloraSubTabBarProps<T extends string> {
  items: ReadonlyArray<AloraSubTabItem<T>>;
  activeId: T;
  onSelect: (id: T) => void;
  ariaLabel: string;
  className?: string;
}

export interface SubTabScrollFlags {
  canScrollLeft: boolean;
  canScrollRight: boolean;
}

const SCROLL_EDGE_TOLERANCE_PX = 4;
const CHEVRON_NUDGE_PX = 165;
const CHEVRON_PILL_CLASS =
  'flex h-7 w-7 items-center justify-center rounded-full border border-alora-gold/60 bg-white/95 text-alora-navy shadow-xs transition-colors hover:border-alora-gold hover:bg-white';

export function computeSubTabScrollFlags(
  scrollLeft: number,
  clientWidth: number,
  scrollWidth: number,
): SubTabScrollFlags {
  return {
    canScrollLeft: scrollLeft > SCROLL_EDGE_TOLERANCE_PX,
    canScrollRight: scrollLeft + clientWidth < scrollWidth - SCROLL_EDGE_TOLERANCE_PX,
  };
}

export function computeCenteredScrollLeft(
  btnOffsetLeft: number,
  btnOffsetWidth: number,
  trackClientWidth: number,
  trackScrollWidth: number,
): number {
  const maxScroll = Math.max(0, trackScrollWidth - trackClientWidth);
  const targetLeft = btnOffsetLeft - (trackClientWidth - btnOffsetWidth) / 2;
  return Math.min(maxScroll, Math.max(0, targetLeft));
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function findTabButton(track: HTMLDivElement, tabId: string): HTMLButtonElement | null {
  for (const btn of track.querySelectorAll<HTMLButtonElement>('button[data-tab-id]')) {
    if (btn.dataset.tabId === tabId) return btn;
  }
  return null;
}

export function AloraSubTabBar<T extends string>({
  items,
  activeId,
  onSelect,
  ariaLabel,
  className = '',
}: AloraSubTabBarProps<T>): React.ReactElement {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [scrollFlags, setScrollFlags] = useState<SubTabScrollFlags>({
    canScrollLeft: false,
    canScrollRight: false,
  });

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
  }, [syncScrollFlags, items.length]);

  const hasOverflow = scrollFlags.canScrollLeft || scrollFlags.canScrollRight;

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const activeBtn = findTabButton(track, activeId);
    if (activeBtn && track.scrollWidth > track.clientWidth + SCROLL_EDGE_TOLERANCE_PX) {
      const left = computeCenteredScrollLeft(activeBtn.offsetLeft, activeBtn.offsetWidth, track.clientWidth, track.scrollWidth);
      const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
      if (typeof track.scrollTo === 'function') track.scrollTo({ left, behavior });
      else track.scrollLeft = left;
    }
    syncScrollFlags();
  }, [activeId, hasOverflow, syncScrollFlags]);

  const handleNudge = useCallback((direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;
    const delta = direction * CHEVRON_NUDGE_PX;
    const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
    if (typeof track.scrollBy === 'function') track.scrollBy({ left: delta, behavior });
    else track.scrollLeft += delta;
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (items.length === 0) return;
      const cur = Math.max(0, items.findIndex((item) => item.id === activeId));
      const nextIdx =
        e.key === 'ArrowRight' ? (cur + 1) % items.length :
        e.key === 'ArrowLeft' ? (cur - 1 + items.length) % items.length :
        e.key === 'Home' ? 0 :
        e.key === 'End' ? items.length - 1 : -1;
      if (nextIdx === -1) return;
      e.preventDefault();
      const nextId = items[nextIdx].id;
      onSelect(nextId);
      if (trackRef.current) findTabButton(trackRef.current, nextId)?.focus();
    },
    [items, activeId, onSelect],
  );

  return (
    <div className={`alora-subtab-shell isolate relative ${className}`.trim()}>
      {hasOverflow ? (
        <button type="button" data-side="left" data-testid="subtab-chevron-left" aria-label="Geser sub-menu ke kiri" disabled={!scrollFlags.canScrollLeft} onClick={() => handleNudge(-1)} className="alora-subtab-chevron">
          <span className={CHEVRON_PILL_CLASS}><ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /></span>
        </button>
      ) : null}
      <div className="relative min-w-0 flex-1 overflow-hidden rounded-lg">
        <div ref={trackRef} role="tablist" aria-label={ariaLabel} onKeyDown={handleKeyDown} className="alora-subtab-track no-scrollbar">
          {items.map((item) => {
            const active = item.id === activeId;
            return (
              <button key={item.id} type="button" role="tab" aria-selected={active} data-active={active ? 'true' : 'false'} data-tab-id={item.id} tabIndex={active ? 0 : -1} onClick={() => onSelect(item.id)} className="alora-subtab-btn">
                {active ? <i aria-hidden="true" data-alora-glide-pill="true" className="alora-glide-pill alora-subtab-glide-pill" /> : null}
                {item.icon}
                <span className="alora-subtab-label relative z-10">{item.label}</span>
                {item.badge ?? null}
              </button>
            );
          })}
        </div>
        {scrollFlags.canScrollLeft ? <div className="alora-subtab-fade-left" aria-hidden="true" /> : null}
        {scrollFlags.canScrollRight ? <div className="alora-subtab-fade-right" aria-hidden="true" /> : null}
      </div>
      {hasOverflow ? (
        <button type="button" data-side="right" data-testid="subtab-chevron-right" aria-label="Geser sub-menu ke kanan" disabled={!scrollFlags.canScrollRight} onClick={() => handleNudge(1)} className="alora-subtab-chevron">
          <span className={CHEVRON_PILL_CLASS}><ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /></span>
        </button>
      ) : null}
    </div>
  );
}
