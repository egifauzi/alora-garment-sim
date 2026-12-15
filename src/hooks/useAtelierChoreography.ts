import { useEffect, useRef } from 'react';
import type React from 'react';

export const ATELIER_GLIDE_MS = 380;
export const ATELIER_COUTURE_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const SCROLL_ELEVATION_THRESHOLD_PX = 12;
export const SCROLL_REVEAL_VIEWPORT_RATIO = 0.92;

export interface RectLike { left: number; top: number; width: number; height: number; }
export interface FlipDelta { dx: number; dy: number; }
export interface AtelierChoreographyOptions {
  activeTab: string;
  datasetEpoch: number;
  headerRef?: React.RefObject<HTMLElement | null>;
  mainRef?: React.RefObject<HTMLElement | null>;
}

const REVEAL_SELECTOR =
  'section, article, form, [data-alora-scroll-item], .alora-page-stage > div > div > div';

export function computeFlipDelta(prev: RectLike | null, next: RectLike | null): FlipDelta | null {
  if (!prev || !next || prev.width <= 0 || prev.height <= 0 || next.width <= 0 || next.height <= 0) {
    return null;
  }
  const dx = Math.round(prev.left - next.left);
  const dy = Math.round(prev.top - next.top);
  return Math.abs(dx) < 1 && Math.abs(dy) < 1 ? null : { dx, dy };
}

export function computeScrollProgress(scrollY: number, scrollHeight: number, innerHeight: number): number {
  const maxScroll = Math.max(0, scrollHeight - innerHeight);
  return maxScroll <= 0 ? 0 : Math.min(1, Math.max(0, scrollY / maxScroll));
}

export function isBelowScrollRevealThreshold(rectTop: number, viewportHeight: number): boolean {
  return viewportHeight > 0 && rectTop > viewportHeight * SCROLL_REVEAL_VIEWPORT_RATIO;
}

function resolveGlideTarget(el: HTMLElement): HTMLElement {
  return typeof el.querySelector === 'function'
    ? el.querySelector<HTMLElement>('[data-alora-glide-pill="true"]') ?? el
    : el;
}

export function runFlipPillGlide(target: HTMLElement, prev: RectLike | null, reducedMotion: boolean): boolean {
  const glideEl = resolveGlideTarget(target);
  if (reducedMotion || typeof glideEl.animate !== 'function') return false;
  const delta = computeFlipDelta(prev, glideEl.getBoundingClientRect());
  if (!delta) return false;
  try {
    glideEl.animate(
      [{ transform: `translate3d(${delta.dx}px, ${delta.dy}px, 0)` }, { transform: 'none' }],
      { duration: ATELIER_GLIDE_MS, easing: ATELIER_COUTURE_EASING },
    );
    return true;
  } catch {
    return false;
  }
}

function releasePendingReveals(root: ParentNode | null): void {
  root?.querySelectorAll<HTMLElement>('[data-alora-scroll-reveal="pending"]').forEach((el) => {
    el.setAttribute('data-alora-scroll-reveal', 'visible');
  });
}

function collectBelowFoldTargets(mainEl: HTMLElement, viewportHeight: number): HTMLElement[] {
  const selected: HTMLElement[] = [];
  for (const el of Array.from(mainEl.querySelectorAll<HTMLElement>(REVEAL_SELECTOR))) {
    if (el.closest('[role="dialog"], [aria-modal="true"], header, nav, .alora-subtab-track')) continue;
    if (selected.some((parent) => parent.contains(el))) continue;
    const rect = el.getBoundingClientRect();
    if (rect.height > 0 && isBelowScrollRevealThreshold(rect.top, viewportHeight)) selected.push(el);
  }
  return selected;
}

export function useAtelierChoreography({
  activeTab,
  datasetEpoch,
  headerRef,
  mainRef,
}: AtelierChoreographyOptions): void {
  const reducedMotionRef = useRef<boolean>(false);
  const prevNavPillRef = useRef<{ el: HTMLElement; rect: DOMRect } | null>(null);

  // 1. Live prefers-reduced-motion listener
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = (matches: boolean) => {
      reducedMotionRef.current = matches;
      if (matches) releasePendingReveals(mainRef?.current ?? document.getElementById('alora-main-content'));
    };
    sync(mql.matches);
    const onChange = (event: MediaQueryListEvent) => sync(event.matches);
    if (typeof mql.addEventListener !== 'function') return;
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [mainRef]);

  // 2. Passive scroll + rAF header progress filament & elevation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId: number | null = null;
    const flush = () => {
      rafId = null;
      const header = headerRef?.current ?? document.querySelector<HTMLElement>('.alora-vt-header');
      if (!header) return;
      const scrollY = window.scrollY || window.pageYOffset || 0;
      const progress = computeScrollProgress(scrollY, document.documentElement.scrollHeight, window.innerHeight);
      header.style.setProperty('--alora-scroll-progress', progress.toFixed(4));
      if (scrollY > SCROLL_ELEVATION_THRESHOLD_PX) header.setAttribute('data-scrolled', 'true');
      else header.removeAttribute('data-scrolled');
    };
    const schedule = () => {
      if (rafId === null) rafId = window.requestAnimationFrame(flush);
    };
    flush();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [activeTab, datasetEpoch, headerRef]);

  // 3. TopNavHeader module pill FLIP glide (pure translate3d, zero scaleX)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const header = headerRef?.current ?? document.querySelector<HTMLElement>('.alora-vt-header');
    const nav = header?.querySelector<HTMLElement>('nav[aria-label="Navigasi Modul"]');
    if (!nav) return;
    const activeBtn = nav.querySelector<HTMLElement>('button[aria-current="page"]');
    if (activeBtn) {
      const glideEl = resolveGlideTarget(activeBtn);
      const prev = prevNavPillRef.current;
      if (prev && prev.el !== activeBtn) runFlipPillGlide(glideEl, prev.rect, reducedMotionRef.current);
      prevNavPillRef.current = { el: activeBtn, rect: glideEl.getBoundingClientRect() };
    } else {
      prevNavPillRef.current = null;
    }
    const snapshot = () => {
      const current = nav.querySelector<HTMLElement>('button[aria-current="page"]');
      if (current) prevNavPillRef.current = { el: current, rect: resolveGlideTarget(current).getBoundingClientRect() };
    };
    nav.addEventListener('pointerdown', snapshot, { passive: true });
    return () => nav.removeEventListener('pointerdown', snapshot);
  }, [activeTab, headerRef]);

  // 4. Delegated .alora-subtab-track FLIP glide & below-fold IntersectionObserver
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const mainEl = mainRef?.current ?? document.getElementById('alora-main-content');
    if (!mainEl) return;

    const trackLastActive = new WeakMap<Element, { el: HTMLElement; rect: DOMRect }>();
    const syncTrack = (track: Element, allowAnimate: boolean) => {
      const activeBtn = track.querySelector<HTMLElement>('.alora-subtab-btn[data-active="true"]');
      if (!activeBtn) return;
      const glideEl = resolveGlideTarget(activeBtn);
      const prev = trackLastActive.get(track);
      if (allowAnimate && prev && prev.el !== activeBtn) runFlipPillGlide(glideEl, prev.rect, reducedMotionRef.current);
      trackLastActive.set(track, { el: activeBtn, rect: glideEl.getBoundingClientRect() });
    };
    const seedTracks = () => mainEl.querySelectorAll('.alora-subtab-track').forEach((t) => syncTrack(t, false));
    seedTracks();

    const onPointerDown = (event: Event) => {
      const track = event.target instanceof Element ? event.target.closest('.alora-subtab-track') : null;
      if (track) syncTrack(track, false);
    };
    mainEl.addEventListener('pointerdown', onPointerDown, { passive: true });

    const mo = typeof MutationObserver !== 'undefined'
      ? new MutationObserver((records) => {
          const touched = new Set<Element>();
          for (const rec of records) {
            const track = rec.target instanceof Element ? rec.target.closest('.alora-subtab-track') : null;
            if (track) touched.add(track);
          }
          if (touched.size === 0) seedTracks();
          else touched.forEach((track) => syncTrack(track, true));
        })
      : null;
    mo?.observe(mainEl, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-active'] });

    let io: IntersectionObserver | null = null;
    let revealRaf: number | null = null;
    if (!reducedMotionRef.current && typeof IntersectionObserver !== 'undefined') {
      revealRaf = window.requestAnimationFrame(() => {
        revealRaf = null;
        if (reducedMotionRef.current) return;
        const targets = collectBelowFoldTargets(mainEl, window.innerHeight);
        if (targets.length === 0) return;
        io = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              entry.target.setAttribute('data-alora-scroll-reveal', 'visible');
              io?.unobserve(entry.target);
            }
          },
          { threshold: 0.05, rootMargin: '0px 0px -24px 0px' },
        );
        targets.forEach((el) => { el.setAttribute('data-alora-scroll-reveal', 'pending'); io?.observe(el); });
      });
    }

    return () => {
      mainEl.removeEventListener('pointerdown', onPointerDown);
      mo?.disconnect();
      if (revealRaf !== null) window.cancelAnimationFrame(revealRaf);
      io?.disconnect();
      releasePendingReveals(mainEl);
    };
  }, [activeTab, datasetEpoch, mainRef]);
}
