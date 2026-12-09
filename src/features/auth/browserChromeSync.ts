import { useEffect } from 'react';

export const LEGACY_LAYOUT_STORAGE_KEY = 'alora_dev_viewport_layout_mode';
export const THEME_COLOR_NAVY = '#0B1D3A';

const SPLASH_SELECTOR = '[data-splash-transition-effect], .fixed.inset-0.z-\\[100\\].bg-alora-navy';

type StandaloneNavigator = Navigator & { standalone?: boolean };

const resolveWin = (win?: Window | null): Window | null =>
  win !== undefined ? win : typeof window !== 'undefined' ? window : null;

const resolveDoc = (doc?: Document | null): Document | null =>
  doc !== undefined ? doc : typeof document !== 'undefined' ? document : null;

export function isStandaloneWebAppMode(win?: Window | null): boolean {
  const targetWin = resolveWin(win);
  if (!targetWin) return false;
  if ((targetWin.navigator as StandaloneNavigator | undefined)?.standalone === true) return true;
  return Boolean(targetWin.matchMedia?.('(display-mode: standalone)').matches);
}

export function isSplashOverlayActive(doc?: Document | null): boolean {
  return Boolean(resolveDoc(doc)?.querySelector?.(SPLASH_SELECTOR));
}

export function cleanupLegacyViewportLayoutState(doc?: Document | null, win?: Window | null): void {
  resolveDoc(doc)?.documentElement?.removeAttribute?.('data-alora-layout-mode');
  const targetWin = resolveWin(win);
  try { targetWin?.localStorage?.removeItem(LEGACY_LAYOUT_STORAGE_KEY); } catch { /* noop */ }
  try { targetWin?.sessionStorage?.removeItem(LEGACY_LAYOUT_STORAGE_KEY); } catch { /* noop */ }
}

export function syncBrowserThemeColor(options?: {
  doc?: Document | null;
  win?: Window | null;
  forceSplashActive?: boolean;
}): 'navy' | 'removed' {
  const targetDoc = resolveDoc(options?.doc);
  const targetWin = resolveWin(options?.win);
  const splashActive = options?.forceSplashActive ?? isSplashOverlayActive(targetDoc);

  if (splashActive || isStandaloneWebAppMode(targetWin)) {
    if (targetDoc?.head) {
      const existing = targetDoc.querySelector?.('meta[name="theme-color"]');
      if (existing) existing.setAttribute('content', THEME_COLOR_NAVY);
      else if (typeof targetDoc.createElement === 'function') {
        const meta = targetDoc.createElement('meta');
        meta.setAttribute('name', 'theme-color');
        meta.setAttribute('content', THEME_COLOR_NAVY);
        targetDoc.head.appendChild(meta);
      }
    }
    return 'navy';
  }

  if (targetDoc) {
    const removeEl = (el: Element | null | undefined) => {
      if (!el) return;
      if (typeof el.remove === 'function') el.remove();
      else el.parentNode?.removeChild(el);
    };
    if (typeof targetDoc.querySelectorAll === 'function') {
      targetDoc.querySelectorAll('meta[name="theme-color"]').forEach(removeEl);
    } else {
      removeEl(targetDoc.querySelector?.('meta[name="theme-color"]'));
    }
  }
  return 'removed';
}

export function observeSplashChromeTargets(doc: Document | null | undefined, observer: Pick<MutationObserver, 'observe'>): void {
  if (!doc) return;
  const rootTarget = typeof doc.getElementById === 'function' ? doc.getElementById('root') : null;
  if (rootTarget) observer.observe(rootTarget, { childList: true });
  if (doc.body && doc.body !== rootTarget) observer.observe(doc.body, { childList: true });
}

export function useBrowserChromeSync(): void {
  useEffect(() => {
    cleanupLegacyViewportLayoutState();
    syncBrowserThemeColor();
    const handleSync = () => { syncBrowserThemeColor(); };

    let observer: MutationObserver | null = null;
    if (typeof MutationObserver === 'function' && typeof document !== 'undefined') {
      observer = new MutationObserver(handleSync);
      observeSplashChromeTargets(document, observer);
    }

    let mql: MediaQueryList | null = null;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      mql = window.matchMedia('(display-mode: standalone)');
      if (typeof mql.addEventListener === 'function') mql.addEventListener('change', handleSync);
    }

    return () => {
      observer?.disconnect();
      if (mql && typeof mql.removeEventListener === 'function') mql.removeEventListener('change', handleSync);
    };
  }, []);
}
