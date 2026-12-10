import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SCAN_TONE_PROFILES,
  getScanAudioDiagnostics,
  playScanTone,
  primeScanAudio,
  resetScanAudioForTests,
} from '../../utils/scanAudio';

interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...parts: string[]): string; resolve(...parts: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

interface MockOscRecord {
  type: OscillatorType;
  frequencies: number[];
  startedAt: number | null;
  stoppedAt: number | null;
}

function createMockAudioEnv(initialState: 'running' | 'suspended' | 'interrupted' = 'running') {
  const oscRecords: MockOscRecord[] = [];
  let silentBufferStarted = false;
  let resumeCalls = 0;
  let resolveResume: (() => void) | null = null;
  let currentState: string = initialState;

  class MockAudioContext {
    currentTime = 1.0;
    destination = {};
    get state() { return currentState; }
    createBuffer(_ch: number, _len: number, _rate: number) { return {}; }
    createBufferSource() {
      return {
        buffer: null as unknown,
        connect: vi.fn(),
        start: vi.fn(() => { silentBufferStarted = true; }),
      };
    }
    createOscillator() {
      const rec: MockOscRecord = { type: 'sine', frequencies: [], startedAt: null, stoppedAt: null };
      oscRecords.push(rec);
      return {
        get type() { return rec.type; },
        set type(v: OscillatorType) { rec.type = v; },
        frequency: { setValueAtTime: vi.fn((hz: number) => { rec.frequencies.push(hz); }) },
        connect: vi.fn(),
        disconnect: vi.fn(),
        onended: null as (() => void) | null,
        start: vi.fn((t: number) => { rec.startedAt = t; }),
        stop: vi.fn((t: number) => { rec.stoppedAt = t; }),
      };
    }
    createGain() {
      return {
        gain: {
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    }
    resume() {
      resumeCalls += 1;
      return new Promise<void>((res) => {
        resolveResume = () => {
          currentState = 'running';
          res();
        };
      });
    }
  }

  return {
    MockAudioContext,
    oscRecords,
    getSilentBufferStarted: () => silentBufferStarted,
    getResumeCalls: () => resumeCalls,
    finishResume: () => { resolveResume?.(); },
  };
}

describe('R17 Follow-Up — Cross-Platform Scan Audio Engine, iOS Unlock & All-Flow Coverage', () => {
  const originalWindow = globalThis.window;
  const originalNavigator = globalThis.navigator;

  afterEach(() => {
    resetScanAudioForTests();
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'navigator', { value: originalNavigator, configurable: true, writable: true });
  });

  it('1. Defines distinct ascending success chime (1320Hz->1760Hz triangle) vs descending error double-buzz (240Hz->185Hz sawtooth)', () => {
    const ok = SCAN_TONE_PROFILES.success.segments;
    const err = SCAN_TONE_PROFILES.error.segments;
    expect(ok).toHaveLength(2);
    expect(err).toHaveLength(2);
    expect(ok[0].type).toBe('triangle');
    expect(ok[1].frequencyHz).toBeGreaterThan(ok[0].frequencyHz);
    expect(ok[0].frequencyHz).toBe(1320);
    expect(ok[1].frequencyHz).toBe(1760);

    expect(err[0].type).toBe('sawtooth');
    expect(err[1].frequencyHz).toBeLessThan(err[0].frequencyHz);
    expect(err[0].frequencyHz).toBe(240);
    expect(err[1].frequencyHz).toBe(185);
  });

  it('2. Unlocks iOS Safari/PWA via 1-sample silent buffer in primeScanAudio() and defers synthesis until suspended/interrupted AudioContext resumes', async () => {
    const env = createMockAudioEnv('suspended');
    const vibrateMock = vi.fn();
    Object.defineProperty(globalThis, 'window', {
      value: { AudioContext: env.MockAudioContext },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: { vibrate: vibrateMock },
      configurable: true,
      writable: true,
    });

    // Gesture unlock primes 1-sample silent buffer & requests resume
    primeScanAudio();
    expect(env.getSilentBufferStarted()).toBe(true);
    expect(env.getResumeCalls()).toBe(1);
    expect(getScanAudioDiagnostics().primed).toBe(true);

    // Calling playScanTone while context is still suspended waits for resume() BEFORE scheduling oscillators
    playScanTone('success');
    expect(vibrateMock).toHaveBeenCalledWith(25);
    expect(env.oscRecords).toHaveLength(0);

    env.finishResume();
    await Promise.resolve();
    await Promise.resolve();

    expect(env.oscRecords).toHaveLength(2);
    expect(env.oscRecords[0]).toMatchObject({ type: 'triangle', frequencies: [1320], startedAt: 1.0 });
    expect(env.oscRecords[1]).toMatchObject({ type: 'triangle', frequencies: [1760], startedAt: 1.052 });

    // Once running, error tone schedules immediately (0ms latency) with low sawtooth double-buzz + double haptic
    playScanTone('error');
    expect(vibrateMock).toHaveBeenCalledWith([40, 45, 40]);
    expect(env.oscRecords).toHaveLength(4);
    expect(env.oscRecords[2]).toMatchObject({ type: 'sawtooth', frequencies: [240] });
    expect(env.oscRecords[3]).toMatchObject({ type: 'sawtooth', frequencies: [185] });

    const diag = getScanAudioDiagnostics();
    expect(diag.contextState).toBe('running');
    expect(diag.lastToneKind).toBe('error');
    expect(diag.successCount).toBe(1);
    expect(diag.errorCount).toBe(1);
  });

  it('3. Wires primeScanAudio, GlobalQrQuickModal error tone on unknown QR, GelarBatchScanModal quick-pick chime, Presence Latch & <=400-line caps', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const rootDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');

    const scannerSrc = fs.readFileSync(path.join(rootDir, 'src/components/shared/ScannerModal.tsx'), 'utf8');
    expect(scannerSrc).toContain('primeScanAudio');
    expect(scannerSrc).toContain('deferSingleSuccessTone');
    expect(scannerSrc).toContain('evaluateCameraScanGate');

    const quickQrSrc = fs.readFileSync(path.join(rootDir, 'src/features/auth/GlobalQrQuickModal.tsx'), 'utf8');
    expect(quickQrSrc).toContain('deferSingleSuccessTone');
    expect(quickQrSrc).toContain("playScanTone('success')");
    expect(quickQrSrc).toContain("playScanTone('error')");

    const gelarSrc = fs.readFileSync(path.join(rootDir, 'src/features/produksi-wip/GelarBatchScanModal.tsx'), 'utf8');
    expect(gelarSrc).toContain('primeScanAudio()');
    expect(gelarSrc).toContain("if (!selectedIds.has(roll.id)) playScanTone('success')");

    for (const rel of [
      'src/utils/scanAudio.ts',
      'src/hooks/useHidScanner.ts',
      'src/components/shared/ScannerModal.tsx',
      'src/features/auth/GlobalQrQuickModal.tsx',
      'src/features/produksi-wip/GelarBatchScanModal.tsx',
    ]) {
      const count = fs.readFileSync(path.join(rootDir, rel), 'utf8').replace(/\r?\n$/, '').split(/\r?\n/).length;
      expect(count, `${rel} (${count} lines) must be <= 400`).toBeLessThanOrEqual(400);
    }
  });
});
