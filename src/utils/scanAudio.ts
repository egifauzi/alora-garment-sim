export type ScanToneKind = 'success' | 'error';

export interface ScanToneSegment {
  type: OscillatorType;
  frequencyHz: number;
  startOffsetSec: number;
  durationSec: number;
  peakGain: number;
}

export interface ScanToneProfile {
  segments: readonly ScanToneSegment[];
  vibratePattern: number | readonly number[];
}

/**
 * Distinct industrial warehouse acoustic profiles:
 * - success: crisp 2-note ascending triangle chime (E6 1320Hz -> A6 1760Hz, ~135ms)
 * - error: low descending double-buzz sawtooth warning (240Hz -> 185Hz, ~235ms)
 * Uses pure Web Audio API (no <audio> override) so iOS hardware Silent Mode is respected.
 */
export const SCAN_TONE_PROFILES: Record<ScanToneKind, ScanToneProfile> = {
  success: {
    segments: [
      { type: 'triangle', frequencyHz: 1320, startOffsetSec: 0, durationSec: 0.055, peakGain: 0.24 },
      { type: 'triangle', frequencyHz: 1760, startOffsetSec: 0.052, durationSec: 0.083, peakGain: 0.26 },
    ],
    vibratePattern: 25,
  },
  error: {
    segments: [
      { type: 'sawtooth', frequencyHz: 240, startOffsetSec: 0, durationSec: 0.085, peakGain: 0.22 },
      { type: 'sawtooth', frequencyHz: 185, startOffsetSec: 0.115, durationSec: 0.12, peakGain: 0.22 },
    ],
    vibratePattern: [40, 45, 40],
  },
};

export interface ScanAudioDiagnostics {
  contextState: string;
  primed: boolean;
  lastToneKind: ScanToneKind | null;
  playCount: number;
  successCount: number;
  errorCount: number;
}

let sharedAudioCtx: AudioContext | null = null;
let globalUnlockInstalled = false;
let diag: ScanAudioDiagnostics = {
  contextState: 'uninitialized',
  primed: false,
  lastToneKind: null,
  playCount: 0,
  successCount: 0,
  errorCount: 0,
};

function syncWindowDiag(): void {
  if (typeof window === 'undefined') return;
  (window as unknown as { __aloraScanAudioDiag?: ScanAudioDiagnostics }).__aloraScanAudioDiag = { ...diag };
}

function resolveAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctx = resolveAudioContextCtor();
  if (!Ctx) return null;
  if (!sharedAudioCtx || (sharedAudioCtx.state as string) === 'closed') {
    sharedAudioCtx = new Ctx({ latencyHint: 'interactive' });
  }
  diag.contextState = String(sharedAudioCtx.state);
  syncWindowDiag();
  return sharedAudioCtx;
}

export function synthesizeScanTone(ctx: AudioContext, kind: ScanToneKind): void {
  const profile = SCAN_TONE_PROFILES[kind];
  const baseTime = ctx.currentTime;

  for (const seg of profile.segments) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = baseTime + seg.startOffsetSec;
    const attackEnd = start + Math.min(0.004, seg.durationSec * 0.2);
    const end = start + seg.durationSec;

    osc.type = seg.type;
    osc.frequency.setValueAtTime(seg.frequencyHz, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(seg.peakGain, attackEnd);
    gain.gain.exponentialRampToValueAtTime(0.001, end);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // Safe cleanup
      }
    };
    osc.start(start);
    osc.stop(end);
  }
}

function triggerCompanionHaptic(kind: ScanToneKind): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    const pattern = SCAN_TONE_PROFILES[kind].vibratePattern;
    navigator.vibrate(typeof pattern === 'number' ? pattern : [...pattern]);
  } catch {
    // Ignore restricted haptic environments
  }
}

/**
 * Unlocks Web Audio inside a direct user touch/pointer/click gesture (essential
 * for iOS Safari & iOS PWA where async camera `onScan` callbacks lack user activation).
 */
export function primeScanAudio(): void {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    if (typeof ctx.createBuffer === 'function' && typeof ctx.createBufferSource === 'function') {
      const silent = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    }

    if ((ctx.state as string) !== 'running' && typeof ctx.resume === 'function') {
      void Promise.resolve(ctx.resume())
        .then(() => {
          diag.contextState = String(ctx.state);
          syncWindowDiag();
        })
        .catch(() => undefined);
    }

    diag.primed = true;
    diag.contextState = String(ctx.state);
    syncWindowDiag();
  } catch {
    // Ignore autoplay restriction
  }
}

export function playScanTone(kind: ScanToneKind): void {
  triggerCompanionHaptic(kind);
  diag.lastToneKind = kind;
  diag.playCount += 1;
  if (kind === 'success') diag.successCount += 1;
  else diag.errorCount += 1;
  syncWindowDiag();

  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    if ((ctx.state as string) === 'running') {
      synthesizeScanTone(ctx, kind);
      return;
    }

    if (typeof ctx.resume === 'function') {
      void Promise.resolve(ctx.resume())
        .then(() => {
          diag.contextState = String(ctx.state);
          syncWindowDiag();
          if ((ctx.state as string) === 'running') {
            synthesizeScanTone(ctx, kind);
          }
        })
        .catch(() => undefined);
    }
  } catch {
    // Ignore audio context restriction
  }
}

export function installGlobalScanAudioUnlock(): void {
  if (globalUnlockInstalled || typeof window === 'undefined') return;
  globalUnlockInstalled = true;
  const events: ReadonlyArray<keyof WindowEventMap> = ['pointerdown', 'touchstart', 'keydown'];
  const onFirstGesture = () => {
    primeScanAudio();
    if (sharedAudioCtx && (sharedAudioCtx.state as string) === 'running') {
      for (const evt of events) window.removeEventListener(evt, onFirstGesture, true);
    }
  };
  for (const evt of events) {
    window.addEventListener(evt, onFirstGesture, { capture: true, passive: true });
  }
}

export function getScanAudioDiagnostics(): ScanAudioDiagnostics {
  if (sharedAudioCtx) diag.contextState = String(sharedAudioCtx.state);
  return { ...diag };
}

export function resetScanAudioForTests(): void {
  sharedAudioCtx = null;
  globalUnlockInstalled = false;
  diag = {
    contextState: 'uninitialized',
    primed: false,
    lastToneKind: null,
    playCount: 0,
    successCount: 0,
    errorCount: 0,
  };
  syncWindowDiag();
}

installGlobalScanAudioUnlock();
