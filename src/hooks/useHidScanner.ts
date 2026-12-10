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
  const callbackRef = useRef(onScanCode);
  callbackRef.current = onScanCode;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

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
        if (bufferRef.current.length >= minLength) {
          e.preventDefault();
          const code = normalizeQrPayload(bufferRef.current);
          bufferRef.current = '';
          if (code) callbackRef.current(code);
        } else {
          bufferRef.current = '';
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (now - lastKeyTimeRef.current > maxInterKeyMs) {
          bufferRef.current = e.key;
        } else {
          bufferRef.current += e.key;
        }
        lastKeyTimeRef.current = now;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, maxInterKeyMs, minLength]);
}
