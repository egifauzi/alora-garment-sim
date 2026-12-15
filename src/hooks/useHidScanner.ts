import { useEffect, useRef } from 'react';
import { normalizeQrPayload } from '../utils/formatters';
export {
  SCAN_TONE_PROFILES,
  isPositiveScanEvent,
  playScanTone,
  primeScanAudio,
  type ScanFailureEvent,
  type ScanSoundEvent,
  type ScanSuccessEvent,
  type ScanToneKind,
} from '../utils/scanAudio';

export interface UseHidScannerOptions {
  enabled: boolean;
  onScanCode: (normalizedQr: string) => void;
  maxInterKeyMs?: number;
  minLength?: number;
}

/**
 * Global USB/Bluetooth HID Barcode/QR Gun listener.
 * Ignores keystrokes when user is typing inside standard inputs/textareas/selects
 * (dedicated scan inputs handle their own Enter key cleanly).
 */
export function useHidScanner({
  enabled,
  onScanCode,
  maxInterKeyMs = 55,
  minLength = 5,
}: UseHidScannerOptions): void {
  const bufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);
  const clearTimerRef = useRef<number | null>(null);
  const callbackRef = useRef(onScanCode);
  callbackRef.current = onScanCode;

  useEffect(() => {
    const cancelClearTimer = () => {
      if (clearTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(clearTimerRef.current);
        clearTimerRef.current = null;
      }
    };

    const resetBuffer = () => {
      cancelClearTimer();
      bufferRef.current = '';
      lastKeyTimeRef.current = 0;
    };

    if (!enabled || typeof window === 'undefined') {
      resetBuffer();
      return;
    }

    const inactivityClearMs = Math.max(180, maxInterKeyMs * 3);
    const maxTerminatorGapMs = maxInterKeyMs * 2.5;

    const scheduleInactivityClear = () => {
      cancelClearTimer();
      clearTimerRef.current = window.setTimeout(() => {
        clearTimerRef.current = null;
        bufferRef.current = '';
        lastKeyTimeRef.current = 0;
      }, inactivityClearMs);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const now = performance.now();
      if (e.key === 'Enter' || e.key === 'Tab') {
        const isFreshBurst =
          lastKeyTimeRef.current > 0 && now - lastKeyTimeRef.current <= maxTerminatorGapMs;
        if (bufferRef.current.length >= minLength && isFreshBurst) {
          e.preventDefault();
          const code = normalizeQrPayload(bufferRef.current);
          resetBuffer();
          if (code) callbackRef.current(code);
        } else {
          resetBuffer();
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (lastKeyTimeRef.current === 0 || now - lastKeyTimeRef.current > maxInterKeyMs) {
          bufferRef.current = e.key;
        } else {
          bufferRef.current += e.key;
        }
        lastKeyTimeRef.current = now;
        scheduleInactivityClear();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      resetBuffer();
    };
  }, [enabled, maxInterKeyMs, minLength]);
}
