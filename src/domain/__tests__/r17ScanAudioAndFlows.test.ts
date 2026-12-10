import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  POSITIVE_SCAN_EVENTS,
  SCAN_TONE_PROFILES,
  getScanAudioDiagnostics,
  isPositiveScanEvent,
  playScanTone,
  primeScanAudio,
  resetScanAudioForTests,
  type ScanSoundEvent,
} from '../../utils/scanAudio';
import {
  buildKnownQrCatalogSet,
  classifyUnmatchedQrFailure,
  validateGelarRollScan,
} from '../../utils/scanSoundClassifier';
import {
  validateFabricScanInRoll,
  validateFabricScanOutRoll,
} from '../../features/gudang-kain/fabricUiHelpers';
import { validateFgScanInCode } from '../../features/gudang-jadi/fgUiHelpers';
import { createRichDemoAloraState } from '../../data/seedRichIndex';

interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...parts: string[]): string; resolve(...parts: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

interface MockOscRecord {
  type: OscillatorType;
  frequencies: number[];
  ramps: number[];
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
      const rec: MockOscRecord = { type: 'sine', frequencies: [], ramps: [], startedAt: null, stoppedAt: null };
      oscRecords.push(rec);
      return {
        get type() { return rec.type; },
        set type(v: OscillatorType) { rec.type = v; },
        frequency: {
          setValueAtTime: vi.fn((hz: number) => { rec.frequencies.push(hz); }),
          exponentialRampToValueAtTime: vi.fn((hz: number) => { rec.ramps.push(hz); }),
        },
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

describe('R17 Refinement — Global 9-Earcon Warehouse Scan Sound Map & Cross-Flow Classification', () => {
  const originalWindow = globalThis.window;
  const originalNavigator = globalThis.navigator;
  const originalDocument = globalThis.document;

  afterEach(() => {
    resetScanAudioForTests();
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'navigator', { value: originalNavigator, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'document', { value: originalDocument, configurable: true, writable: true });
  });

  it('1. Defines 9 pairwise-distinct earcon profiles separating positive consonant chimes from negative warning/error tones', () => {
    const keys = Object.keys(SCAN_TONE_PROFILES) as ScanSoundEvent[];
    expect(keys.sort()).toEqual([
      'duplicate',
      'error',
      'invalid_qr',
      'scan_in',
      'scan_inspect',
      'scan_out_gelar',
      'scan_out_outbound',
      'scan_quarantine',
      'wrong_item',
    ]);

    const signatures = new Set<string>();
    for (const key of keys) {
      const profile = SCAN_TONE_PROFILES[key];
      expect(profile.segments.length).toBeGreaterThanOrEqual(1);
      const sig = profile.segments
        .map((s) => `${s.type}:${s.frequencyHz}${s.endFrequencyHz ? `>${s.endFrequencyHz}` : ''}`)
        .join('|');
      expect(signatures.has(sig), `Duplicate acoustic signature for ${key}: ${sig}`).toBe(false);
      signatures.add(sig);

      if (isPositiveScanEvent(key)) {
        expect(profile.category).toBe('positive');
        expect(POSITIVE_SCAN_EVENTS.has(key)).toBe(true);
        for (const seg of profile.segments) {
          expect(['triangle', 'sine']).toContain(seg.type);
          expect(seg.frequencyHz).toBeGreaterThanOrEqual(690);
        }
      } else {
        expect(profile.category).toBe('negative');
        for (const seg of profile.segments) {
          expect(['sawtooth', 'square']).toContain(seg.type);
          expect(seg.frequencyHz).toBeLessThanOrEqual(625);
        }
      }
    }

    // Specific psychoacoustic contours requested by Owner G
    expect(SCAN_TONE_PROFILES.scan_in.segments).toHaveLength(2);
    expect(SCAN_TONE_PROFILES.scan_out_gelar.segments).toHaveLength(3);
    expect(SCAN_TONE_PROFILES.scan_inspect.segments).toHaveLength(1);
    expect(SCAN_TONE_PROFILES.wrong_item.segments).toHaveLength(4);
    expect(SCAN_TONE_PROFILES.duplicate.segments.map((s) => s.frequencyHz)).toEqual([349, 349]);
    expect(SCAN_TONE_PROFILES.invalid_qr.segments[1].endFrequencyHz).toBe(145);
    expect(SCAN_TONE_PROFILES.error.segments).toHaveLength(3);
  });

  it('2. Unlocks iOS Safari/PWA via 1-sample silent buffer, defers synthesis until resume, plays pitch glides, and mirrors DOM diagnostic attributes', async () => {
    const env = createMockAudioEnv('suspended');
    const vibrateMock = vi.fn();
    const dataset: Record<string, string> = {};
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
    Object.defineProperty(globalThis, 'document', {
      value: { documentElement: { dataset } },
      configurable: true,
      writable: true,
    });

    primeScanAudio();
    expect(env.getSilentBufferStarted()).toBe(true);
    expect(env.getResumeCalls()).toBe(1);
    expect(dataset.scanAudioPrimed).toBe('true');

    // Suspended context awaits resume() BEFORE scheduling oscillators
    playScanTone('scan_out_gelar');
    expect(vibrateMock).toHaveBeenCalledWith([18, 24, 28]);
    expect(dataset.scanLastTone).toBe('scan_out_gelar');
    expect(env.oscRecords).toHaveLength(0);

    env.finishResume();
    await Promise.resolve();
    await Promise.resolve();

    expect(env.oscRecords).toHaveLength(3);
    expect(env.oscRecords.map((r) => r.frequencies[0])).toEqual([1047, 1319, 1568]);

    // Running context schedules wrong_item (4 alternating pulses) & invalid_qr (pitch glide) immediately
    playScanTone('wrong_item');
    expect(env.oscRecords).toHaveLength(7);
    expect(env.oscRecords.slice(3, 7).map((r) => r.frequencies[0])).toEqual([622, 415, 622, 415]);
    expect(dataset.scanLastTone).toBe('wrong_item');

    playScanTone('invalid_qr');
    expect(env.oscRecords).toHaveLength(9);
    expect(env.oscRecords[8].ramps).toEqual([145]);
    expect(dataset.scanLastTone).toBe('invalid_qr');

    playScanTone('duplicate');
    expect(dataset.scanLastTone).toBe('duplicate');

    const diag = getScanAudioDiagnostics();
    expect(diag.contextState).toBe('running');
    expect(diag.successCount).toBe(1);
    expect(diag.errorCount).toBe(3);
    expect(diag.countsByKind.scan_out_gelar).toBe(1);
    expect(diag.countsByKind.wrong_item).toBe(1);
    expect(diag.countsByKind.invalid_qr).toBe(1);
    expect(diag.countsByKind.duplicate).toBe(1);
    expect(dataset.scanPlayCount).toBe('4');
  });

  it('3. Classifies wrong/swapped items vs unregistered invalid_qr vs duplicate vs precondition error across Fabric, FG & Gelar validators', () => {
    const ds = createRichDemoAloraState();
    const motifMap = new Map(ds.fabricMotifs.map((m) => [m.id, m]));
    const rollByQr = new Map(ds.fabricRolls.map((r) => [r.qrCode, r]));
    const knownCatalogQrs = buildKnownQrCatalogSet({
      fabricRolls: ds.fabricRolls,
      fgBatches: ds.fgBatches,
      fgUnits: ds.fgUnits,
      inventoryItems: ds.inventoryItems,
    });

    const pendingRoll = ds.fabricRolls.find((r) => r.status === 'pending_scan_in')!;
    const inStockRoll = ds.fabricRolls.find((r) => r.status === 'in_stock')!;
    const sampleFgBatch = ds.fgBatches[0]!;
    const sampleAccSku = ds.inventoryItems[0]!.skuCode;

    // Cross-catalog classifier
    expect(classifyUnmatchedQrFailure(sampleFgBatch.batchQr, knownCatalogQrs)).toBe('wrong_item');
    expect(classifyUnmatchedQrFailure(sampleAccSku, knownCatalogQrs)).toBe('wrong_item');
    expect(classifyUnmatchedQrFailure('QR-TIDAK-ADA-999', knownCatalogQrs)).toBe('invalid_qr');

    // Fabric Scan-In
    expect(
      validateFabricScanInRoll({
        qrCode: pendingRoll.qrCode, entryType: 'supplier_receipt', rollByQr, motifMap,
        spks: ds.spks, suratJalanReturs: ds.suratJalanReturs, knownCatalogQrs,
      }).valid,
    ).toBe(true);
    expect(
      validateFabricScanInRoll({
        qrCode: inStockRoll.qrCode, entryType: 'supplier_receipt', rollByQr, motifMap,
        spks: ds.spks, suratJalanReturs: ds.suratJalanReturs, knownCatalogQrs,
      }).failureKind,
    ).toBe('wrong_item');
    expect(
      validateFabricScanInRoll({
        qrCode: sampleFgBatch.batchQr, entryType: 'supplier_receipt', rollByQr, motifMap,
        spks: ds.spks, suratJalanReturs: ds.suratJalanReturs, knownCatalogQrs,
      }).failureKind,
    ).toBe('wrong_item');
    expect(
      validateFabricScanInRoll({
        qrCode: 'QR-TIDAK-ADA-999', entryType: 'supplier_receipt', rollByQr, motifMap,
        spks: ds.spks, suratJalanReturs: ds.suratJalanReturs, knownCatalogQrs,
      }).failureKind,
    ).toBe('invalid_qr');

    // Fabric Scan-Out to SPK (wrong motif, missing SPK, swapped FG QR, unknown QR)
    const activeSpk = ds.spks.find((s) => s.status !== 'completed' && s.status !== 'cancelled')!;
    const allowedMotifIds = new Set(ds.spkMotifs.filter((sm) => sm.spkId === activeSpk.id).map((sm) => sm.motifId));
    const wrongMotifRoll = ds.fabricRolls.find((r) => r.status === 'in_stock' && !allowedMotifIds.has(r.motifId));
    expect(
      validateFabricScanOutRoll({
        qrCode: inStockRoll.qrCode, selectedSpk: null, allowedSpkMotifIds: allowedMotifIds,
        rollByQr, motifMap, spks: ds.spks, suratJalanReturs: ds.suratJalanReturs, knownCatalogQrs,
      }).failureKind,
    ).toBe('error');
    if (wrongMotifRoll) {
      expect(
        validateFabricScanOutRoll({
          qrCode: wrongMotifRoll.qrCode, selectedSpk: activeSpk, allowedSpkMotifIds: allowedMotifIds,
          rollByQr, motifMap, spks: ds.spks, suratJalanReturs: ds.suratJalanReturs, knownCatalogQrs,
        }).failureKind,
      ).toBe('wrong_item');
    }
    expect(
      validateFabricScanOutRoll({
        qrCode: 'QR-UNKNOWN-888', selectedSpk: activeSpk, allowedSpkMotifIds: allowedMotifIds,
        rollByQr, motifMap, spks: ds.spks, suratJalanReturs: ds.suratJalanReturs, knownCatalogQrs,
      }).failureKind,
    ).toBe('invalid_qr');

    // FG Scan-In (batch & per_pcs swapped vs unknown)
    const perPcsBatch = ds.fgBatches.find((b) => b.trackingMode === 'per_pcs')!;
    const otherBatchUnit = ds.fgUnits.find((u) => u.batchId !== perPcsBatch.id);
    if (otherBatchUnit) {
      expect(validateFgScanInCode(perPcsBatch, ds.fgUnits, otherBatchUnit.unitQr, knownCatalogQrs).failureKind).toBe('wrong_item');
    }
    expect(validateFgScanInCode(perPcsBatch, ds.fgUnits, inStockRoll.qrCode, knownCatalogQrs).failureKind).toBe('wrong_item');
    expect(validateFgScanInCode(perPcsBatch, ds.fgUnits, 'QR-TIDAK-ADA-777', knownCatalogQrs).failureKind).toBe('invalid_qr');
    expect(validateFgScanInCode(null, ds.fgUnits, 'ANY', knownCatalogQrs).failureKind).toBe('error');

    // Gelar Roll Scan (valid, duplicate, wrong roll from rack/other SPK, unknown QR)
    const issuedRoll = ds.fabricRolls.find((r) => r.status === 'issued_to_cutting' && r.spkId)!;
    const issuedSpk = ds.spks.find((s) => s.id === issuedRoll.spkId)!;
    expect(
      validateGelarRollScan({
        rawCode: issuedRoll.qrCode, activeSpkCode: issuedSpk.spkCode, eligibleRolls: [issuedRoll],
        allFabricRolls: ds.fabricRolls, selectedIds: new Set(), motifMap, spks: ds.spks, knownCatalogQrs,
      }).valid,
    ).toBe(true);
    expect(
      validateGelarRollScan({
        rawCode: issuedRoll.qrCode, activeSpkCode: issuedSpk.spkCode, eligibleRolls: [issuedRoll],
        allFabricRolls: ds.fabricRolls, selectedIds: new Set([issuedRoll.id]), motifMap, spks: ds.spks, knownCatalogQrs,
      }).failureKind,
    ).toBe('duplicate');
    expect(
      validateGelarRollScan({
        rawCode: inStockRoll.qrCode, activeSpkCode: issuedSpk.spkCode, eligibleRolls: [issuedRoll],
        allFabricRolls: ds.fabricRolls, selectedIds: new Set(), motifMap, spks: ds.spks, knownCatalogQrs,
      }).failureKind,
    ).toBe('wrong_item');
    expect(
      validateGelarRollScan({
        rawCode: 'QR-TIDAK-ADA-666', activeSpkCode: issuedSpk.spkCode, eligibleRolls: [issuedRoll],
        allFabricRolls: ds.fabricRolls, selectedIds: new Set(), motifMap, spks: ds.spks, knownCatalogQrs,
      }).failureKind,
    ).toBe('invalid_qr');
  });

  it('4. Enforces global wiring across all 8 scan flows, zero generic playScanTone(success), Presence Latch intact & <=400-line caps', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const rootDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');

    const filesToCheck: Array<{ rel: string; mustContain: string[] }> = [
      { rel: 'src/utils/scanAudio.ts', mustContain: ['scan_in', 'scan_out_gelar', 'scan_out_outbound', 'scan_inspect', 'scan_quarantine', 'wrong_item', 'duplicate', 'invalid_qr', 'data-scan-last-tone'.replace('data-scan-last-tone', 'scanLastTone')] },
      { rel: 'src/utils/scanSoundClassifier.ts', mustContain: ['buildKnownQrCatalogSet', 'classifyUnmatchedQrFailure', 'validateGelarRollScan'] },
      { rel: 'src/hooks/useHidScanner.ts', mustContain: ['SCAN_TONE_PROFILES', 'playScanTone', 'primeScanAudio'] },
      { rel: 'src/components/shared/ScannerModal.tsx', mustContain: ["playScanTone('duplicate')", "playScanTone('error')", 'check.failureKind', 'evaluateCameraScanGate', 'primeScanAudio'] },
      { rel: 'src/features/gudang-kain/fabricUiHelpers.ts', mustContain: ["failureKind: 'wrong_item'", 'classifyUnmatchedQrFailure'] },
      { rel: 'src/features/gudang-kain/FabricScanSpkTab.tsx', mustContain: ['successTone="scan_in"', 'successTone="scan_out_gelar"', 'buildKnownQrCatalogSet'] },
      { rel: 'src/features/gudang-jadi/fgUiHelpers.ts', mustContain: ["failureKind: 'wrong_item'", "'invalid_qr'"] },
      { rel: 'src/features/gudang-jadi/FgStockScanInTab.tsx', mustContain: ['successTone="scan_in"', 'buildKnownQrCatalogSet'] },
      { rel: 'src/features/gudang-jadi/FgOutboundTab.tsx', mustContain: ['successTone="scan_out_outbound"', 'buildKnownQrCatalogSet'] },
      { rel: 'src/features/gudang-jadi/FgOutboundUnitPicker.tsx', mustContain: ["playScanTone('scan_out_outbound')"] },
      { rel: 'src/features/produksi-wip/GelarBatchScanModal.tsx', mustContain: ['successTone="scan_out_gelar"', "playScanTone('scan_out_gelar')", 'validateGelarRollScan'] },
      { rel: 'src/features/produksi-wip/CuttingRejectModal.tsx', mustContain: ['successTone="scan_quarantine"', 'classifyUnmatchedQrFailure'] },
      { rel: 'src/features/auth/GlobalQrQuickModal.tsx', mustContain: ['deferSingleSuccessTone', "playScanTone('scan_inspect')", "playScanTone('invalid_qr')"] },
    ];

    for (const item of filesToCheck) {
      const src = fs.readFileSync(path.join(rootDir, item.rel), 'utf8');
      expect(src, `${item.rel} must NOT use generic playScanTone('success')`).not.toContain("playScanTone('success')");
      for (const token of item.mustContain) {
        expect(src, `${item.rel} missing ${token}`).toContain(token);
      }
      const lineCount = src.replace(/\r?\n$/, '').split(/\r?\n/).length;
      expect(lineCount, `${item.rel} (${lineCount} lines) must be <= 400`).toBeLessThanOrEqual(400);
    }
  });
});
