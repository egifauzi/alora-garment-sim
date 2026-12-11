import { useEffect, useRef } from 'react';
import type React from 'react';
import { performSmartAnchorScroll } from './useSmartSectionJump';

export const DEFAULT_REVEAL_FIELD_SELECTOR =
  'input:not([disabled]):not([type="hidden"]):not([readonly]), textarea:not([disabled]):not([readonly]), select:not([disabled]), button[aria-haspopup="listbox"]:not([disabled]), [data-alora-focus-target]:not([disabled])';

export const REVEAL_COMFORT_TOP_MIN_PX = 104;
export const REVEAL_COMFORT_TOP_MAX_PX = 240;
export const SCROLL_IDLE_SETTLE_MS = 110;
export const SCROLL_MAX_WAIT_MS = 700;

export interface FormRevealOptions {
  targetRef: React.RefObject<HTMLElement | null>;
  revealSeq: number;
  firstFieldSelector?: string;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  onlyIfOutOfBand?: boolean;
  focusFirstField?: boolean;
  smartStickyHeader?: boolean;
  arrivalSurfaceRef?: React.RefObject<HTMLElement | null>;
}

export function isRectOutOfComfortBand(rectTop: number): boolean {
  return rectTop < REVEAL_COMFORT_TOP_MIN_PX || rectTop > REVEAL_COMFORT_TOP_MAX_PX;
}

export function prefersReducedMotionNow(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function isRevealFieldVisible(el: HTMLElement): boolean {
  if (el.offsetParent !== null) return true;
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const style = window.getComputedStyle(el);
    if (style.display !== 'none' && style.visibility !== 'hidden' && style.position === 'fixed') {
      return el.getClientRects().length > 0;
    }
  }
  return false;
}

export function findFirstRevealableField(
  root: ParentNode,
  selector: string = DEFAULT_REVEAL_FIELD_SELECTOR,
): HTMLElement | null {
  const candidates = root.querySelectorAll<HTMLElement>(selector);
  for (let i = 0; i < candidates.length; i += 1) {
    if (isRevealFieldVisible(candidates[i])) return candidates[i];
  }
  return null;
}

export function waitForScrollCompletion(
  scroller: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
  scrollCallResult: unknown,
  reducedMotion: boolean,
): Promise<void> {
  if (reducedMotion) return Promise.resolve();
  if (scrollCallResult instanceof Promise) {
    return new Promise<void>((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; clearTimeout(safetyTimer); resolve(); } };
      const safetyTimer = setTimeout(finish, SCROLL_MAX_WAIT_MS);
      scrollCallResult.then(finish, finish);
    });
  }
  return new Promise<void>((resolve) => {
    let settled = false;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (idleTimer !== undefined) clearTimeout(idleTimer);
      clearTimeout(maxTimer);
      scroller.removeEventListener('scrollend', finish);
      scroller.removeEventListener('scroll', armIdle);
      resolve();
    };
    const armIdle = () => {
      if (idleTimer !== undefined) clearTimeout(idleTimer);
      idleTimer = setTimeout(finish, SCROLL_IDLE_SETTLE_MS);
    };
    scroller.addEventListener('scrollend', finish, { once: true });
    scroller.addEventListener('scroll', armIdle, { passive: true });
    armIdle();
    const maxTimer = setTimeout(finish, SCROLL_MAX_WAIT_MS);
  });
}

export function useFormRevealAndFocus(options: FormRevealOptions): void {
  const {
    targetRef, revealSeq, firstFieldSelector, scrollContainerRef,
    onlyIfOutOfBand = true, focusFirstField = true, smartStickyHeader = false, arrivalSurfaceRef,
  } = options;
  const latestRef = useRef({
    targetRef, firstFieldSelector, scrollContainerRef, onlyIfOutOfBand, focusFirstField, smartStickyHeader, arrivalSurfaceRef,
  });
  latestRef.current = {
    targetRef, firstFieldSelector, scrollContainerRef, onlyIfOutOfBand, focusFirstField, smartStickyHeader, arrivalSurfaceRef,
  };

  useEffect(() => {
    if (revealSeq <= 0 || typeof window === 'undefined') return;
    let cancelled = false;
    let cleanupArrival: (() => void) | undefined;
    const reducedMotion = prefersReducedMotionNow();
    const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';
    let settleTimer: number | undefined;

    const rafId = window.requestAnimationFrame(() => {
      settleTimer = window.setTimeout(() => {
        if (cancelled) return;
        const cfg = latestRef.current;
        const el = cfg.targetRef.current;
        if (!el) return;
        el.setAttribute('data-alora-reveal-target', 'true');
        if (cfg.smartStickyHeader) {
          cleanupArrival = performSmartAnchorScroll(el, cfg.arrivalSurfaceRef?.current);
          return;
        }
        const container = cfg.scrollContainerRef?.current;
        let scrollCallResult: unknown;
        if (container) scrollCallResult = container.scrollTo({ top: 0, behavior });
        else if (!cfg.onlyIfOutOfBand || isRectOutOfComfortBand(el.getBoundingClientRect().top)) {
          scrollCallResult = el.scrollIntoView({ behavior, block: 'start' });
        }
        void waitForScrollCompletion(container ?? window, scrollCallResult, reducedMotion).then(() => {
          if (cancelled) return;
          if (cfg.focusFirstField !== false) {
            findFirstRevealableField(el, cfg.firstFieldSelector ?? DEFAULT_REVEAL_FIELD_SELECTOR)?.focus({ preventScroll: true });
          }
        });
      }, 32);
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      if (settleTimer !== undefined) window.clearTimeout(settleTimer);
      cleanupArrival?.();
    };
  }, [revealSeq]);
}
