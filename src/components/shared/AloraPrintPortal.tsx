import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const PRINT_PORTAL_ID = 'alora-print-portal';
const PRINT_STYLE_ID = 'alora-print-page-style';
const PRINT_ACTIVE_ATTR = 'data-alora-print-portal';
const TITLE_RESTORE_FALLBACK_MS = 4000;
const SILENT_PRINT_WATCHDOG_MS = 700;

let activePortalCount = 0;
let activeTitleRestore: (() => void) | null = null;

export function isIosTouchDevice(ua?: string, maxTouchPoints?: number): boolean {
  const resolvedUa = ua ?? (typeof navigator !== 'undefined' ? (navigator.userAgent ?? '') : '');
  const touchPoints = maxTouchPoints ?? (typeof navigator !== 'undefined' ? (navigator.maxTouchPoints ?? 0) : 0);
  return /iPad|iPhone|iPod/i.test(resolvedUa) || (/Macintosh/i.test(resolvedUa) && touchPoints > 1);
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
