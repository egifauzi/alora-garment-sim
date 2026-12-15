import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const PRINT_PORTAL_ID = 'alora-print-portal';
const PRINT_STYLE_ID = 'alora-print-page-style';
const PRINT_ACTIVE_ATTR = 'data-alora-print-portal';
const TITLE_RESTORE_FALLBACK_MS = 4000;

let activePortalCount = 0;
let activeTitleRestore: (() => void) | null = null;

export function detectIosStandaloneWebApp(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return true;
  const ua = navigator.userAgent ?? '';
  const isIosTouch =
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
  if (!isIosTouch || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(display-mode: standalone)').matches;
}

export function triggerSynchronousPrint(documentTitle: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  activeTitleRestore?.();
  const previousTitle = document.title;
  const cleanTitle = documentTitle.trim();
  let restored = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  const restoreTitle = (): void => {
    if (restored) return;
    restored = true;
    if (fallbackTimer !== null) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    if (typeof window.removeEventListener === 'function') {
      window.removeEventListener('afterprint', restoreTitle);
    }
    if (activeTitleRestore === restoreTitle) activeTitleRestore = null;
    document.title = previousTitle;
  };

  activeTitleRestore = restoreTitle;
  if (cleanTitle) document.title = cleanTitle;
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('afterprint', restoreTitle, { once: true });
  }
  fallbackTimer = setTimeout(restoreTitle, TITLE_RESTORE_FALLBACK_MS);

  try {
    window.print();
  } catch {
    restoreTitle();
  }
}

function ensurePrintPortalContainer(): HTMLDivElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  const existing = document.getElementById(PRINT_PORTAL_ID) as HTMLDivElement | null;
  if (existing) {
    existing.setAttribute('aria-hidden', 'true');
    return existing;
  }
  const el = document.createElement('div');
  el.id = PRINT_PORTAL_ID;
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  return el;
}

function ensurePrintStyleElement(): HTMLStyleElement | null {
  if (typeof document === 'undefined') return null;
  const existing = document.getElementById(PRINT_STYLE_ID) as HTMLStyleElement | null;
  if (existing) return existing;
  const host = document.head ?? document.documentElement;
  if (!host) return null;
  const styleEl = document.createElement('style');
  styleEl.id = PRINT_STYLE_ID;
  host.appendChild(styleEl);
  return styleEl;
}

export interface AloraPrintPortalProps {
  open: boolean;
  pageCss: string;
  children: React.ReactNode;
}

export const AloraPrintPortal: React.FC<AloraPrintPortalProps> = ({ open, pageCss, children }) => {
  const [portalEl, setPortalEl] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || typeof document === 'undefined') {
      setPortalEl(null);
      return;
    }
    const container = ensurePrintPortalContainer();
    if (!container) return;

    activePortalCount += 1;
    document.documentElement.setAttribute(PRINT_ACTIVE_ATTR, 'active');
    setPortalEl(container);

    return () => {
      activePortalCount = Math.max(0, activePortalCount - 1);
      if (activePortalCount === 0) {
        document.documentElement.removeAttribute(PRINT_ACTIVE_ATTR);
        const styleNode = document.getElementById(PRINT_STYLE_ID);
        if (styleNode) {
          if (typeof styleNode.remove === 'function') styleNode.remove();
          else styleNode.parentNode?.removeChild(styleNode);
        }
        container.textContent = '';
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const styleEl = ensurePrintStyleElement();
    if (styleEl) styleEl.textContent = pageCss;
  }, [open, pageCss]);

  if (!open || typeof document === 'undefined' || !portalEl) return null;
  return createPortal(children, portalEl);
};
