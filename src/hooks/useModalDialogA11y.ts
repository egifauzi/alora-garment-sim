import { useEffect, useRef } from 'react';
import type React from 'react';

export const MODAL_FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface UseModalDialogA11yOptions {
  open: boolean;
  containerRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  locked?: boolean;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  skipAutoFocus?: boolean;
  trapFocus?: boolean;
}

const modalStack: symbol[] = [];

export const SCROLL_LOCK_CLASS = 'alora-scroll-locked';

let scrollLockActive = false;
let savedScrollY = 0;

export function isBodyScrollLocked(): boolean {
  return scrollLockActive;
}

function setRootVar(root: HTMLElement, name: string, value: string | null): void {
  const style = root.style as CSSStyleDeclaration | undefined;
  if (!style) return;
  if (value === null) {
    if (typeof style.removeProperty === 'function') style.removeProperty(name);
    else delete (style as unknown as Record<string, string>)[name];
  } else if (typeof style.setProperty === 'function') style.setProperty(name, value);
  else (style as unknown as Record<string, string>)[name] = value;
}

function toggleLockClass(el: HTMLElement, on: boolean): void {
  if (!el.classList) return;
  if (on) el.classList.add(SCROLL_LOCK_CLASS);
  else el.classList.remove(SCROLL_LOCK_CLASS);
}

function lockBackgroundScroll(): void {
  if (scrollLockActive || typeof window === 'undefined' || typeof document === 'undefined') return;
  const root = document.documentElement;
  const body = document.body;
  if (!root || !body) return;
  savedScrollY = window.scrollY || 0;
  const scrollbarWidth = Math.max(0, (window.innerWidth || 0) - (root.clientWidth || 0));
  setRootVar(root, '--alora-scrollbar-comp', `${scrollbarWidth}px`);
  setRootVar(root, '--alora-scroll-lock-top', `-${savedScrollY}px`);
  toggleLockClass(root, true);
  toggleLockClass(body, true);
  scrollLockActive = true;
}

function unlockBackgroundScroll(): void {
  if (!scrollLockActive || typeof window === 'undefined' || typeof document === 'undefined') return;
  const root = document.documentElement;
  const body = document.body;
  toggleLockClass(root, false);
  toggleLockClass(body, false);
  setRootVar(root, '--alora-scrollbar-comp', null);
  setRootVar(root, '--alora-scroll-lock-top', null);
  scrollLockActive = false;
  const top = savedScrollY;
  savedScrollY = 0;
  if (typeof window.scrollTo !== 'function') return;
  try {
    window.scrollTo({ top, behavior: 'instant' as ScrollBehavior });
  } catch {
    window.scrollTo(0, top);
  }
}

/** Ref-counted lock: first modal locks, last modal unlocks; nested open/close keeps the saved offset. */
export function syncModalScrollLock(stackDepth: number): void {
  if (stackDepth > 0) lockBackgroundScroll();
  else unlockBackgroundScroll();
}

function isElementFocusable(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || (el as HTMLButtonElement).disabled) return false;
  if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'hidden') return false;
  if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return false;
  if (typeof el.closest === 'function' && el.closest('[inert], [hidden]')) return false;
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const style = window.getComputedStyle(el);
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
  }
  return true;
}

export function getModalFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(MODAL_FOCUSABLE_SELECTOR)).filter(isElementFocusable);
}

function focusSafely(el: HTMLElement): void {
  if (typeof el.focus !== 'function') return;
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
}

function focusContainerFallback(container: HTMLElement): void {
  if (container.getAttribute('tabindex') === null) container.tabIndex = -1;
  focusSafely(container);
}

export function useModalDialogA11y(options: UseModalDialogA11yOptions): void {
  const { open, containerRef, onClose, locked = false, initialFocusRef, skipAutoFocus = false, trapFocus = true } =
    options;

  const optsRef = useRef({ onClose, locked: Boolean(locked), initialFocusRef, skipAutoFocus: Boolean(skipAutoFocus), trapFocus: trapFocus !== false });
  optsRef.current = { onClose, locked: Boolean(locked), initialFocusRef, skipAutoFocus: Boolean(skipAutoFocus), trapFocus: trapFocus !== false };
  const previousActiveRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open || typeof window === 'undefined' || typeof document === 'undefined') return undefined;

    const token = Symbol('alora-modal-dialog');
    modalStack.push(token);
    syncModalScrollLock(modalStack.length);
    previousActiveRef.current = (document.activeElement as HTMLElement | null) ?? null;

    let cancelled = false;
    let rafId: number | null = null;

    const runInitialFocus = (): void => {
      const cfg = optsRef.current;
      const container = containerRef.current;
      if (cancelled || cfg.skipAutoFocus || !container) return;
      const active = document.activeElement;
      if (active && typeof container.contains === 'function' && container.contains(active)) return;

      const preferred = cfg.initialFocusRef?.current ?? null;
      if (preferred && isElementFocusable(preferred) && (typeof container.contains !== 'function' || container.contains(preferred))) {
        focusSafely(preferred);
        return;
      }
      const first = getModalFocusableElements(container)[0];
      if (first) focusSafely(first);
      else focusContainerFallback(container);
    };

    if (!optsRef.current.skipAutoFocus) {
      if (typeof window.requestAnimationFrame === 'function') rafId = window.requestAnimationFrame(runInitialFocus);
      else queueMicrotask(runInitialFocus);
    }

    const handleKeyDown = (e: KeyboardEvent): void => {
      if (modalStack[modalStack.length - 1] !== token) return;
      const cfg = optsRef.current;

      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        e.preventDefault();
        e.stopPropagation();
        if (!cfg.locked) cfg.onClose();
        return;
      }

      if (e.key === 'Tab' && cfg.trapFocus && !e.defaultPrevented) {
        const container = containerRef.current;
        if (!container) return;
        const focusables = getModalFocusableElements(container);
        if (focusables.length === 0) {
          e.preventDefault();
          focusContainerFallback(container);
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        const activeInside = Boolean(active && container.contains(active));

        if (e.shiftKey) {
          if (!activeInside || active === first || active === container) {
            e.preventDefault();
            focusSafely(last);
          }
        } else if (!activeInside || active === last) {
          e.preventDefault();
          focusSafely(first);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelled = true;
      if (rafId !== null && typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      const idx = modalStack.lastIndexOf(token);
      if (idx !== -1) modalStack.splice(idx, 1);
      syncModalScrollLock(modalStack.length);
      const prev = previousActiveRef.current;
      previousActiveRef.current = null;
      if (prev && prev.isConnected) focusSafely(prev);
    };
  }, [open, containerRef]);
}
