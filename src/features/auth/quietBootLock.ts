import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Post-exit shield window (ms) after AloraSplashScreen unmounts so trailing
 * iOS WebKit synthesized tap/focus events from "Ketuk di mana saja" cannot
 * bleed into the LoginPage inputs underneath.
 */
export const POST_SPLASH_SHIELD_MS = 80;

const FORM_CONTROL_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export function blurActiveFormControl(doc?: Document | null): void {
  const targetDoc = doc !== undefined ? doc : typeof document !== 'undefined' ? document : null;
  const active = targetDoc?.activeElement as HTMLElement | null;
  if (active && FORM_CONTROL_TAGS.has(active.tagName) && typeof active.blur === 'function') {
    active.blur();
  }
}

export function useQuietBootSplashLock(
  enabled: boolean,
  replayTrigger: number,
): { splashBlocking: boolean; handleSplashComplete: () => void } {
  const [splashBlocking, setSplashBlocking] = useState<boolean>(enabled);
  const shieldTimerRef = useRef<number | null>(null);

  const clearShieldTimer = useCallback(() => {
    if (shieldTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(shieldTimerRef.current);
      shieldTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearShieldTimer();
    setSplashBlocking(enabled);
    if (enabled) blurActiveFormControl();
  }, [enabled, replayTrigger, clearShieldTimer]);

  useEffect(() => {
    if (enabled && splashBlocking) blurActiveFormControl();
  }, [enabled, splashBlocking]);

  useEffect(() => clearShieldTimer, [clearShieldTimer]);

  const handleSplashComplete = useCallback(() => {
    clearShieldTimer();
    blurActiveFormControl();
    if (typeof window === 'undefined') {
      setSplashBlocking(false);
      return;
    }
    shieldTimerRef.current = window.setTimeout(() => {
      shieldTimerRef.current = null;
      blurActiveFormControl();
      setSplashBlocking(false);
    }, POST_SPLASH_SHIELD_MS);
  }, [clearShieldTimer]);

  return { splashBlocking: enabled && splashBlocking, handleSplashComplete };
}
