export type ScanSuccessEvent =
  | 'scan_in'
  | 'scan_out_gelar'
  | 'scan_out_outbound'
  | 'scan_inspect'
  | 'scan_quarantine';

export type ScanFailureEvent = 'wrong_item' | 'duplicate' | 'invalid_qr' | 'error';

export type ScanSoundEvent = ScanSuccessEvent | ScanFailureEvent;
export type ScanToneKind = ScanSoundEvent;

export interface ScanToneSegment {
  type: OscillatorType;
  frequencyHz: number;
  endFrequencyHz?: number;
  startOffsetSec: number;
  durationSec: number;
  peakGain: number;
}

export interface ScanToneProfile {
  label: string;
  category: 'positive' | 'negative';
  segments: readonly ScanToneSegment[];
  vibratePattern: number | readonly number[];
}

export const POSITIVE_SCAN_EVENTS: ReadonlySet<ScanSoundEvent> = new Set<ScanSoundEvent>([
  'scan_in',
  'scan_out_gelar',
  'scan_out_outbound',
  'scan_inspect',
  'scan_quarantine',
]);

export function isPositiveScanEvent(kind: ScanSoundEvent): boolean {
  return POSITIVE_SCAN_EVENTS.has(kind);
}

/**
 * Global 9-Earcon Warehouse Scan Sound Map (Psychoacoustic Separation):
 * Group A — Positive (upper-mid consonant triangle/sine, 698–2093 Hz):
 *  - scan_in:           2-note warm rising 4th (880 -> 1175 Hz, ~156ms) — dock into rack
 *  - scan_out_gelar:    3-note brisk rising major triad (1047 -> 1319 -> 1568 Hz, ~174ms) — launch to cutting lay
 *  - scan_out_outbound: 2-note detached octave leap (784 -> gap -> 1568 Hz, ~172ms) — parcel dispatched outbound
 *  - scan_inspect:      1-note pure crystal high bell ping (2093 Hz, 115ms) — read-only QR lookup
 *  - scan_quarantine:   3-note up-down caution arch (698 -> 1047 -> 698 Hz, ~197ms) — defective roll locked
 *
 * Group B — Negative (harmonic-rich sawtooth/square, 145–622 Hz for crisp iPhone speaker projection):
 *  - wrong_item:        4-pulse urgent alternating hi-lo siren (622 <-> 415 Hz, ~295ms) — wrong/swapped item
 *  - duplicate:         2-note short flat identical double-tap (349 + 349 Hz, ~138ms) — already selected
 *  - invalid_qr:        2-note heavy descending glide buzz (260 -> 185..145 Hz, ~272ms) — unregistered QR
 *  - error:             3-note rapid descending gate stop (466 -> 349 -> 233 Hz, ~211ms) — limit/camera/precondition error
 *
 * Pure Web Audio API (no <audio> override) so iOS hardware Silent Mode is respected naturally.
 */
export const SCAN_TONE_PROFILES: Record<ScanSoundEvent, ScanToneProfile> = {
  scan_in: {
    label: 'Scan Masuk Rak',
    category: 'positive',
    segments: [
      { type: 'triangle', frequencyHz: 880, startOffsetSec: 0, durationSec: 0.062, peakGain: 0.25 },
      { type: 'triangle', frequencyHz: 1175, startOffsetSec: 0.058, durationSec: 0.098, peakGain: 0.27 },
    ],
    vibratePattern: 25,
  },
  scan_out_gelar: {
    label: 'Scan Keluar Meja Gelar / Cutting',
    category: 'positive',
    segments: [
      { type: 'triangle', frequencyHz: 1047, startOffsetSec: 0, durationSec: 0.046, peakGain: 0.23 },
      { type: 'triangle', frequencyHz: 1319, startOffsetSec: 0.044, durationSec: 0.046, peakGain: 0.25 },
      { type: 'triangle', frequencyHz: 1568, startOffsetSec: 0.088, durationSec: 0.086, peakGain: 0.27 },
    ],
    vibratePattern: [18, 24, 28],
  },
  scan_out_outbound: {
    label: 'Scan Pengiriman Barang Jadi',
    category: 'positive',
    segments: [
      { type: 'sine', frequencyHz: 784, startOffsetSec: 0, durationSec: 0.045, peakGain: 0.24 },
      { type: 'triangle', frequencyHz: 1568, startOffsetSec: 0.067, durationSec: 0.105, peakGain: 0.27 },
    ],
    vibratePattern: [20, 30, 22],
  },
  scan_inspect: {
    label: 'Inspeksi QR Cepat',
    category: 'positive',
    segments: [
      { type: 'sine', frequencyHz: 2093, startOffsetSec: 0, durationSec: 0.115, peakGain: 0.22 },
    ],
    vibratePattern: 15,
  },
  scan_quarantine: {
    label: 'Kunci Roll Cacat Karantina',
    category: 'positive',
    segments: [
      { type: 'triangle', frequencyHz: 698, startOffsetSec: 0, durationSec: 0.055, peakGain: 0.24 },
      { type: 'triangle', frequencyHz: 1047, startOffsetSec: 0.056, durationSec: 0.055, peakGain: 0.25 },
      { type: 'triangle', frequencyHz: 698, startOffsetSec: 0.112, durationSec: 0.085, peakGain: 0.24 },
    ],
    vibratePattern: [28, 32, 28],
  },
  wrong_item: {
    label: 'Barang Salah / Tertukar',
    category: 'negative',
    segments: [
      { type: 'sawtooth', frequencyHz: 622, startOffsetSec: 0, durationSec: 0.064, peakGain: 0.2 },
      { type: 'sawtooth', frequencyHz: 415, startOffsetSec: 0.07, durationSec: 0.064, peakGain: 0.2 },
      { type: 'sawtooth', frequencyHz: 622, startOffsetSec: 0.14, durationSec: 0.064, peakGain: 0.2 },
      { type: 'sawtooth', frequencyHz: 415, startOffsetSec: 0.21, durationSec: 0.085, peakGain: 0.2 },
    ],
    vibratePattern: [55, 35, 55, 35, 55],
  },
  duplicate: {
    label: 'Scan Duplikat',
    category: 'negative',
    segments: [
      { type: 'square', frequencyHz: 349, startOffsetSec: 0, durationSec: 0.046, peakGain: 0.15 },
      { type: 'square', frequencyHz: 349, startOffsetSec: 0.088, durationSec: 0.05, peakGain: 0.15 },
    ],
    vibratePattern: [25, 38, 25],
  },
  invalid_qr: {
    label: 'QR Tidak Terdaftar / Tidak Valid',
    category: 'negative',
    segments: [
      { type: 'sawtooth', frequencyHz: 260, startOffsetSec: 0, durationSec: 0.088, peakGain: 0.22 },
      { type: 'sawtooth', frequencyHz: 185, endFrequencyHz: 145, startOffsetSec: 0.112, durationSec: 0.16, peakGain: 0.23 },
    ],
    vibratePattern: [45, 45, 85],
  },
  error: {
    label: 'Batas / Kesalahan Sistem',
    category: 'negative',
    segments: [
      { type: 'sawtooth', frequencyHz: 466, startOffsetSec: 0, durationSec: 0.05, peakGain: 0.19 },
      { type: 'sawtooth', frequencyHz: 349, startOffsetSec: 0.068, durationSec: 0.05, peakGain: 0.19 },
      { type: 'sawtooth', frequencyHz: 233, startOffsetSec: 0.136, durationSec: 0.075, peakGain: 0.2 },
    ],
    vibratePattern: [35, 28, 35, 28, 45],
  },
};

export interface ScanAudioDiagnostics {
  contextState: string;
  primed: boolean;
  lastToneKind: ScanSoundEvent | null;
  lastCategory: 'positive' | 'negative' | null;
  playCount: number;
  successCount: number;
  errorCount: number;
  countsByKind: Record<ScanSoundEvent, number>;
}

function createEmptyCounts(): Record<ScanSoundEvent, number> {
  return {
    scan_in: 0,
    scan_out_gelar: 0,
    scan_out_outbound: 0,
    scan_inspect: 0,
    scan_quarantine: 0,
    wrong_item: 0,
    duplicate: 0,
    invalid_qr: 0,
    error: 0,
  };
}

const GLOBAL_UNLOCK_EVENTS: ReadonlyArray<keyof WindowEventMap> = ['pointerdown', 'touchstart', 'keydown'];

let sharedAudioCtx: AudioContext | null = null;
let globalUnlockInstalled = false;
let globalUnlockHandler: (() => void) | null = null;
let globalUnlockTarget: Pick<Window, 'removeEventListener'> | null = null;
let diag: ScanAudioDiagnostics = {
  contextState: 'uninitialized',
  primed: false,
  lastToneKind: null,
  lastCategory: null,
  playCount: 0,
  successCount: 0,
  errorCount: 0,
  countsByKind: createEmptyCounts(),
};

function syncWindowDiag(): void {
  if (typeof window !== 'undefined') {
    (window as unknown as { __aloraScanAudioDiag?: ScanAudioDiagnostics }).__aloraScanAudioDiag = {
      ...diag,
      countsByKind: { ...diag.countsByKind },
    };
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.scanAudioState = diag.contextState;
    document.documentElement.dataset.scanAudioPrimed = String(diag.primed);
    document.documentElement.dataset.scanLastTone = diag.lastToneKind ?? '';
    document.documentElement.dataset.scanPlayCount = String(diag.playCount);
  }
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
    const nextCtx = new Ctx({ latencyHint: 'interactive' });
    sharedAudioCtx = nextCtx;
    try {
      nextCtx.onstatechange = () => {
        if (sharedAudioCtx !== nextCtx) return;
        const nextState = String(nextCtx.state);
        diag.contextState = nextState;
        if (nextState !== 'running') diag.primed = false;
        syncWindowDiag();
      };
    } catch {
      // Ignore read-only onstatechange in minimal mock environments
    }
  }
  diag.contextState = String(sharedAudioCtx.state);
  syncWindowDiag();
  return sharedAudioCtx;
}

export function synthesizeScanTone(ctx: AudioContext, kind: ScanSoundEvent): void {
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
    if (
      seg.endFrequencyHz &&
      seg.endFrequencyHz > 0 &&
      typeof osc.frequency.exponentialRampToValueAtTime === 'function'
    ) {
      osc.frequency.exponentialRampToValueAtTime(seg.endFrequencyHz, end);
    }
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

function triggerCompanionHaptic(kind: ScanSoundEvent): void {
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

export function playScanTone(kind: ScanSoundEvent): void {
  triggerCompanionHaptic(kind);
  const positive = isPositiveScanEvent(kind);
  diag.lastToneKind = kind;
  diag.lastCategory = positive ? 'positive' : 'negative';
  diag.playCount += 1;
  diag.countsByKind[kind] += 1;
  if (positive) diag.successCount += 1;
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
  if (globalUnlockInstalled || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  globalUnlockInstalled = true;
  const onUserGesture = () => {
    if (sharedAudioCtx && (sharedAudioCtx.state as string) === 'running') return;
    primeScanAudio();
  };
  globalUnlockHandler = onUserGesture;
  globalUnlockTarget = window;
  for (const evt of GLOBAL_UNLOCK_EVENTS) {
    window.addEventListener(evt, onUserGesture, { capture: true, passive: true });
  }
}

export function getScanAudioDiagnostics(): ScanAudioDiagnostics {
  if (sharedAudioCtx) diag.contextState = String(sharedAudioCtx.state);
  return { ...diag, countsByKind: { ...diag.countsByKind } };
}

export function resetScanAudioForTests(): void {
  if (sharedAudioCtx) {
    try { sharedAudioCtx.onstatechange = null; } catch { /* ignore */ }
  }
  if (globalUnlockHandler) {
    const targets = new Set<Pick<Window, 'removeEventListener'>>();
    if (globalUnlockTarget && typeof globalUnlockTarget.removeEventListener === 'function') targets.add(globalUnlockTarget);
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') targets.add(window);
    for (const target of targets) {
      for (const evt of GLOBAL_UNLOCK_EVENTS) target.removeEventListener(evt, globalUnlockHandler, true);
    }
  }
  sharedAudioCtx = null;
  globalUnlockInstalled = false;
  globalUnlockHandler = null;
  globalUnlockTarget = null;
  diag = {
    contextState: 'uninitialized', primed: false, lastToneKind: null, lastCategory: null,
    playCount: 0, successCount: 0, errorCount: 0, countsByKind: createEmptyCounts(),
  };
  syncWindowDiag();
}

installGlobalScanAudioUnlock();
