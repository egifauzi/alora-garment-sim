import { normalizeQrPayload } from '../../utils/formatters';

/**
 * Clean camera sightline absence threshold (ms) before the exact same QR code
 * re-arms as a fresh deliberate camera scan. While the QR stays continuously
 * visible (typical LazyQrCamera interval ~650ms), each detection refreshes
 * `lastSeenAtMs`, keeping green "Dipilih" feedback stable indefinitely and
 * preventing repeated sawtooth error tones on invalid codes.
 */
export const CAMERA_SIGHTLINE_BREAK_MS = 2200;

export type ScanInputSource = 'camera' | 'manual' | 'hid' | 'list';

export interface CameraPresenceLatchState {
  code: string;
  lastSeenAtMs: number;
}

export interface CameraScanGateDecision {
  shouldProcess: boolean;
  nextLatch: CameraPresenceLatchState | null;
  normalizedCode: string;
}

export function evaluateCameraScanGate(
  latch: CameraPresenceLatchState | null,
  rawCode: string,
  source: ScanInputSource,
  nowMs: number = Date.now(),
): CameraScanGateDecision {
  const normalizedCode = normalizeQrPayload(rawCode);
  if (!normalizedCode) {
    return { shouldProcess: false, nextLatch: latch, normalizedCode: '' };
  }

  // Manual entry, USB/BT HID barcode guns, and selectable list clicks are
  // deliberate discrete user actions and must never be delayed.
  if (source !== 'camera') {
    return { shouldProcess: true, nextLatch: latch, normalizedCode };
  }

  if (
    latch !== null &&
    latch.code === normalizedCode &&
    nowMs - latch.lastSeenAtMs < CAMERA_SIGHTLINE_BREAK_MS
  ) {
    return {
      shouldProcess: false,
      nextLatch: { code: normalizedCode, lastSeenAtMs: nowMs },
      normalizedCode,
    };
  }

  return {
    shouldProcess: true,
    nextLatch: { code: normalizedCode, lastSeenAtMs: nowMs },
    normalizedCode,
  };
}

export function clearCameraLatchForCode(
  latch: CameraPresenceLatchState | null,
  removedRawCode?: string,
): CameraPresenceLatchState | null {
  if (!removedRawCode) return null;
  const normalized = normalizeQrPayload(removedRawCode);
  if (!normalized) return latch;
  if (latch && latch.code === normalized) return null;
  return latch;
}
