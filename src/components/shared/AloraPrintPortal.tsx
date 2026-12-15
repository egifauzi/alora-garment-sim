import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const PRINT_PORTAL_ID = 'alora-print-portal';
const PRINT_STYLE_ID = 'alora-print-page-style';
const PRINT_ACTIVE_ATTR = 'data-alora-print-portal';
const TITLE_RESTORE_FALLBACK_MS = 4000;
const SILENT_PRINT_WATCHDOG_MS = 650;

let activePortalCount = 0;
let activeTitleRestore: (() => void) | null = null;

export type SharePrintOutcome = 'shared' | 'cancelled' | 'unsupported' | 'failed';

function isIosTouchDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent ?? '';
  return /iPad|iPhone|iPod/i.test(ua) || (/Macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
}

export function detectIosStandaloneWebApp(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return true;
  if (!isIosTouchDevice() || typeof window.matchMedia !== 'function') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches
  );
}

export function isTouchMobileBrowser(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (isIosTouchDevice() || /Android|Mobile/i.test(navigator.userAgent ?? '')) return true;
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

export function canSharePrintFiles(files: readonly File[]): boolean {
  if (typeof navigator === 'undefined' || files.length === 0) return false;
  const nav = navigator as Navigator & {
    share?: (data: ShareData) => Promise<void>;
    canShare?: (data?: ShareData) => boolean;
  };
  if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false;
  try { return nav.canShare({ files: [...files] }); } catch { return false; }
}

function getErrName(err: unknown): string {
  return typeof err === 'object' && err !== null && 'name' in err
    ? String((err as { name?: unknown }).name ?? '')
    : '';
}

export function sharePrintFilesWithGesture(files: File[], title: string): Promise<SharePrintOutcome> {
  if (!canSharePrintFiles(files)) return Promise.resolve('unsupported');
  const nav = navigator as Navigator & { share: (data: ShareData) => Promise<void> };
  try {
    return nav.share({ files, title }).then(
      () => 'shared' as const,
      (err: unknown) => (getErrName(err) === 'AbortError' ? 'cancelled' : 'failed'),
    );
  } catch (err: unknown) {
    return Promise.resolve(getErrName(err) === 'AbortError' ? 'cancelled' : 'failed');
  }
}

export function downloadPrintFile(file: File): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  try {
    const objectUrl = URL.createObjectURL(file);
    const a = Object.assign(document.createElement('a'), { href: objectUrl, download: file.name, rel: 'noopener' });
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    return true;
  } catch { return false; }
}

function copyTextFallback(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  const prev = typeof HTMLElement !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const field = Object.assign(document.createElement('textarea'), { value: text });
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0;pointer-events:none;';
  document.body.appendChild(field);
  field.focus({ preventScroll: true });
  field.select();
  if (typeof field.setSelectionRange === 'function') field.setSelectionRange(0, text.length);
  try { return typeof document.execCommand === 'function' && document.execCommand('copy'); }
  catch { return false; }
  finally { field.remove(); prev?.focus({ preventScroll: true }); }
}

export function copyCurrentUrlForSafari(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve(false);
  const url = window.location?.href ?? '';
  if (!url) return Promise.resolve(false);
  if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
    return navigator.clipboard.writeText(url).then(() => true, () => copyTextFallback(url));
  }
  return Promise.resolve(copyTextFallback(url));
}

export function triggerSynchronousPrint(
  documentTitle: string,
  options?: { onSilentNoOp?: () => void },
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  activeTitleRestore?.();
  const previousTitle = document.title;
  const cleanTitle = documentTitle.trim();
  const onSilentNoOp = options?.onSilentNoOp;
  let restored = false;
  let beforePrintFired = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  let watchdogTimer: ReturnType<typeof setTimeout> | null = null;

  function clearWatchdog(): void {
    if (watchdogTimer !== null) { clearTimeout(watchdogTimer); watchdogTimer = null; }
    if (typeof window.removeEventListener === 'function') window.removeEventListener('beforeprint', onBeforePrint);
  }
  function onBeforePrint(): void { beforePrintFired = true; clearWatchdog(); }
  const restoreTitle = (): void => {
    if (restored) return;
    restored = true;
    clearWatchdog();
    if (fallbackTimer !== null) { clearTimeout(fallbackTimer); fallbackTimer = null; }
    if (typeof window.removeEventListener === 'function') window.removeEventListener('afterprint', restoreTitle);
    if (activeTitleRestore === restoreTitle) activeTitleRestore = null;
    document.title = previousTitle;
  };

  activeTitleRestore = restoreTitle;
  if (cleanTitle) document.title = cleanTitle;
  if (typeof window.addEventListener === 'function') {
    if (onSilentNoOp) window.addEventListener('beforeprint', onBeforePrint, { once: true });
    window.addEventListener('afterprint', restoreTitle, { once: true });
  }
  fallbackTimer = setTimeout(restoreTitle, TITLE_RESTORE_FALLBACK_MS);

  try {
    window.print();
  } catch {
    restoreTitle();
    onSilentNoOp?.();
    return;
  }

  if (onSilentNoOp && !beforePrintFired && !restored) {
    watchdogTimer = setTimeout(() => {
      clearWatchdog();
      if (!beforePrintFired && !restored && (typeof document.hasFocus === 'function' ? document.hasFocus() : true) !== false) {
        onSilentNoOp();
      }
    }, SILENT_PRINT_WATCHDOG_MS);
  }
}

export interface AloraPrintPortalProps {
  open: boolean;
  pageCss: string;
  children: React.ReactNode;
}

export const AloraPrintPortal: React.FC<AloraPrintPortalProps> = ({ open, pageCss, children }) => {
  const [portalEl, setPortalEl] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || typeof document === 'undefined' || !document.body) { setPortalEl(null); return; }
    let container = document.getElementById(PRINT_PORTAL_ID) as HTMLDivElement | null;
    if (!container) {
      container = document.createElement('div');
      container.id = PRINT_PORTAL_ID;
      document.body.appendChild(container);
    }
    container.setAttribute('aria-hidden', 'true');
    activePortalCount += 1;
    document.documentElement.setAttribute(PRINT_ACTIVE_ATTR, 'active');
    setPortalEl(container);
    return () => {
      activePortalCount = Math.max(0, activePortalCount - 1);
      if (activePortalCount === 0) {
        document.documentElement.removeAttribute(PRINT_ACTIVE_ATTR);
        document.getElementById(PRINT_STYLE_ID)?.remove?.();
        container.textContent = '';
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    let styleEl = document.getElementById(PRINT_STYLE_ID) as HTMLStyleElement | null;
    if (!styleEl) {
      const host = document.head ?? document.documentElement;
      if (!host) return;
      styleEl = document.createElement('style');
      styleEl.id = PRINT_STYLE_ID;
      host.appendChild(styleEl);
    }
    styleEl.textContent = pageCss;
  }, [open, pageCss]);

  if (!open || typeof document === 'undefined' || !portalEl) return null;
  return createPortal(children, portalEl);
};
