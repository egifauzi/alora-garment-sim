import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

const ARRIVAL_HIGHLIGHT_MS = 560;
const HEADER_BREATHING_GAP_PX = 12;

function isReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function getLiveStickyHeaderHeightPx(): number {
  if (typeof document === 'undefined') return 116;
  const header = document.querySelector<HTMLElement>('header.alora-vt-header');
  if (header) {
    const h = Math.ceil(header.getBoundingClientRect().height);
    if (h > 0) return h;
  }
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const raw = window
      .getComputedStyle(document.documentElement)
      .getPropertyValue('--alora-sticky-header-h');
    const parsed = Number.parseFloat(raw);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 116;
}

export function performSmartAnchorScroll(
  anchorEl: HTMLElement | null,
  arrivalSurfaceEl?: HTMLElement | null,
): (() => void) | undefined {
  if (!anchorEl || typeof window === 'undefined') return undefined;
  const reducedMotion = isReducedMotion();
  const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';

  const activeSubTabBtn = anchorEl.querySelector<HTMLElement>(
    '[data-active="true"], [aria-selected="true"], [aria-current="page"]',
  );
  if (activeSubTabBtn && typeof activeSubTabBtn.scrollIntoView === 'function') {
    activeSubTabBtn.scrollIntoView({
      behavior,
      block: 'nearest',
      inline: 'center',
    });
  }

  const headerH = getLiveStickyHeaderHeightPx();
  const rect = anchorEl.getBoundingClientRect();
  const desiredTop = Math.max(0, Math.round(window.scrollY + rect.top - headerH - HEADER_BREATHING_GAP_PX));
  window.scrollTo({ top: desiredTop, behavior });

  const highlightEl = arrivalSurfaceEl ?? anchorEl;
  highlightEl.setAttribute('data-alora-jump-arrival', 'true');
  const clearTimer = window.setTimeout(() => {
    highlightEl.removeAttribute('data-alora-jump-arrival');
  }, ARRIVAL_HIGHLIGHT_MS);

  return () => {
    window.clearTimeout(clearTimer);
    highlightEl.removeAttribute('data-alora-jump-arrival');
  };
}

/**
 * Scrolls the target sub-tab bar (or section anchor) cleanly below the live sticky header
 * so both the active subTabButton and its workspace data below are immediately visible.
 */
export function useSmartSectionJump(
  anchorRef: React.RefObject<HTMLElement | null>,
  arrivalSurfaceRef?: React.RefObject<HTMLElement | null>,
): () => void {
  const [jumpSeq, setJumpSeq] = useState(0);
  const latestRefs = useRef({ anchorRef, arrivalSurfaceRef });
  latestRefs.current = { anchorRef, arrivalSurfaceRef };

  useEffect(() => {
    if (jumpSeq <= 0 || typeof window === 'undefined') return;
    let cleanupHighlight: (() => void) | undefined;
    let timerId: number | undefined;
    const rafId = window.requestAnimationFrame(() => {
      timerId = window.setTimeout(() => {
        cleanupHighlight = performSmartAnchorScroll(
          latestRefs.current.anchorRef.current,
          latestRefs.current.arrivalSurfaceRef?.current,
        );
      }, 28);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      if (timerId !== undefined) window.clearTimeout(timerId);
      cleanupHighlight?.();
    };
  }, [jumpSeq]);

  return useCallback(() => {
    setJumpSeq((prev) => prev + 1);
  }, []);
}
