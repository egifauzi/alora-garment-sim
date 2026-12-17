import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { AloraPrintBrandLockup } from '../../components/brand/AloraPrintBrandLockup';
import {
  OverflowMarqueePlaceholder,
  computeMarqueeTiming,
  prefersReducedMotion,
} from '../../components/shared/OverflowMarqueePlaceholder';
import { ThermalLabelModal } from '../../components/shared/ThermalLabelModal';
import { createInitialAloraState } from '../../data/seedIndex';
import { createRichDemoAloraState } from '../../data/seedRichIndex';
import { applyRecordQcInspection, applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import type { QcInspection, SewingAssignment } from '../../types';
import {
  THERMAL_PRESET_SPECS,
  autoFitThermalTextLayout,
  computeThermalItemLayout,
  estimateThermalTextWidth,
} from '../../utils/thermalLabelLayout';

interface NodeFs {
  readFileSync(p: string, enc: 'utf8'): string;
}
interface NodePath {
  dirname(p: string): string;
  resolve(...parts: string[]): string;
  join(...parts: string[]): string;
}
interface NodeUrl {
  fileURLToPath(u: string): string;
}

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

async function readSrc(relFromSrc: string): Promise<string> {
  const [fs, path, url] = await Promise.all([
    importNode<NodeFs>('node:fs'),
    importNode<NodePath>('node:path'),
    importNode<NodeUrl>('node:url'),
  ]);
  const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
  return fs.readFileSync(path.join(srcRoot, relFromSrc), 'utf8');
}

const originalWindow = (globalThis as { window?: unknown }).window;
afterEach(() => {
  if (originalWindow === undefined) {
    delete (globalThis as { window?: unknown }).window;
  } else {
    (globalThis as { window?: unknown }).window = originalWindow;
  }
});

describe('R28.2 QA & Code Review Medium Fixes (1–4)', () => {
  it('1. prevents prefers-reduced-motion marquee flip loop and clears 10px fade mask', async () => {
    expect(computeMarqueeTiming(0)).toEqual({ shiftPx: -12, durationSec: 5.5 });
    expect(computeMarqueeTiming(40).shiftPx).toBe(-52);
    expect(prefersReducedMotion()).toBe(false);

    (globalThis as { window?: unknown }).window = {
      matchMedia: (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }),
    };
    expect(prefersReducedMotion()).toBe(true);

    const hookSrc = await readSrc('components/shared/OverflowMarqueePlaceholder.tsx');
    expect(hookSrc).toContain("window.matchMedia('(prefers-reduced-motion: reduce)')");
    expect(hookSrc).toContain("mq.addEventListener('change', sync)");
    expect(hookSrc).toContain("mq.removeEventListener('change', sync)");
    expect(hookSrc).toContain('reducedMotion || prefersReducedMotion()');

    const css = await readSrc('index.css');
    const reducedStart = css.indexOf('@media (prefers-reduced-motion: reduce)');
    const printStart = css.indexOf('@media print {');
    const reducedBlock = css.slice(reducedStart, printStart);
    expect(reducedBlock).toMatch(/\.alora-marquee-track,\s*\n\s*\.alora-marquee-host > span\s*\{[\s\S]*?white-space: normal !important;[\s\S]*?max-width: 100% !important;/);

    // Ensure OverflowMarqueePlaceholder itself does not oscillate when overflow state is false.
    const placeholderHtml = renderToStaticMarkup(
      React.createElement(OverflowMarqueePlaceholder, {
        text: 'Cari motif panjang sekali untuk tes reduced motion',
        state: {
          viewportRef: { current: null },
          measureRef: { current: null },
          isOverflowing: false,
          shiftPx: 0,
          durationSec: 7,
          overlayVisible: false,
          inputMarqueeClass: '',
        },
      }),
    );
    expect(placeholderHtml).toContain('data-marquee-active="false"');
  });

  it('2. keeps .alora-card-overlay-btn full-card active hit-target and above active marquee layers', async () => {
    const css = await readSrc('index.css');
    expect(css).toContain('button:not(:disabled):not(.alora-card-overlay-btn):active');

    for (const rel of [
      'features/dashboard/WarehouseDirectoryMobileRow.tsx',
      'features/gudang-kain/FabricMotifSummaryGrid.tsx',
    ]) {
      const src = await readSrc(rel);
      expect(src, `${rel} missing after:z-[1]`).toMatch(/alora-card-overlay-btn[^"]*after:inset-0 after:z-\[1\]/);
    }

    const swatchSrc = await readSrc('components/shared/MotifSwatchStrip.tsx');
    expect(swatchSrc).toContain('shrink-0 max-sm:shrink max-sm:min-w-0');
  });

  it('3. shrinks thermal wordmark and grows header reserve for long custom companyName plus 0.4pt paragraph gap', () => {
    const longCompany40 = 'CV Konveksi Nusantara Prima Sejahtera AB';
    expect(longCompany40).toHaveLength(40);
    const extremeCompany = 'CV Konveksi Nusantara Prima Sejahtera Abadi Jaya Sentosa Tasikmalaya';
    const item = {
      qrCode: 'ALR-U-000101',
      title: 'Gamis Safira Syari • Crinkle Airflow (Hitam Jet)',
      subtitle: 'SPK-2612-005 | All Size | Grade A | Batch ALR-B-00210 | BP-FG-A1',
      metaRight: 'ALL SIZE • GRD-A',
    };

    const base40 = computeThermalItemLayout(item, '40x30', 'ALORA GARMENT');
    const custom40 = computeThermalItemLayout(item, '40x30', longCompany40);
    const extreme40 = computeThermalItemLayout(item, '40x30', extremeCompany);
    const base100 = computeThermalItemLayout(item, '100x50', 'ALORA GARMENT');

    expect(base100.wordmarkPt).toBe(6);
    expect(custom40.wordmarkPt).toBeLessThan(6);
    expect(custom40.wordmarkPt).toBeGreaterThanOrEqual(3.2);
    expect(custom40.headerReserveMm).toBeGreaterThanOrEqual(THERMAL_PRESET_SPECS['40x30'].headerReserveMm);
    expect(custom40.headerReserveMm).toBeLessThanOrEqual(30 * 0.36);
    expect(extreme40.headerReserveMm).toBeGreaterThan(base40.headerReserveMm);

    const lockupHtml = renderToStaticMarkup(
      React.createElement(AloraPrintBrandLockup, {
        variant: 'thermal',
        companyName: longCompany40,
        wordmarkFontSizePt: custom40.wordmarkPt,
      }),
    );
    expect(lockupHtml).toContain(`font-size:${custom40.wordmarkPt}pt`);

    const modalHtml = renderToStaticMarkup(
      React.createElement(ThermalLabelModal, {
        open: true,
        onClose: () => undefined,
        heading: 'Cetak Stiker QR',
        items: [item],
        defaultPreset: '40x30',
        companyName: longCompany40,
      }),
    );
    expect(modalHtml).toContain(`font-size:${custom40.wordmarkPt}pt`);

    const fitNoGap = autoFitThermalTextLayout({
      safeQr: 'ALR-U-1', title: 'Abc', subtitleParagraphs: ['L1', 'L2', 'L3'],
      bodyWidth: 200, bodyHeight: 200, qrStart: 20, qrMin: 16, gap: 4,
      codeStart: 6, titleStart: 6, subStart: 5, codeMin: 4, titleMin: 4, subMin: 4,
      hardMinFont: 3, sectionGap: 1.3, paragraphGap: 0, measure: estimateThermalTextWidth,
    });
    const fitWithGap = autoFitThermalTextLayout({
      safeQr: 'ALR-U-1', title: 'Abc', subtitleParagraphs: ['L1', 'L2', 'L3'],
      bodyWidth: 200, bodyHeight: 200, qrStart: 20, qrMin: 16, gap: 4,
      codeStart: 6, titleStart: 6, subStart: 5, codeMin: 4, titleMin: 4, subMin: 4,
      hardMinFont: 3, sectionGap: 1.3, paragraphGap: 0.4, measure: estimateThermalTextWidth,
    });
    expect(fitWithGap.totalHeight - fitNoGap.totalHeight).toBeCloseTo(0.8, 5);
  });

  it('4. enforces All Size exclusive mode at store boundary for applyRecordQcInspection and applyRecordSteamHandover', () => {
    const kaya = createRichDemoAloraState();
    const prodKaya = kaya.users.find((u) => u.role === 'admin_produksi')!;
    const allSm = kaya.spkMotifs.find((m) => m.id === 'spkm-k005-champagne')!;
    const tailor = kaya.workers[0]!;
    const syntheticAllSa: SewingAssignment = {
      id: 'sew-test-all-only', spkId: allSm.spkId, spkMotifId: allSm.id,
      workerId: tailor.id, assignedPcs: 6, returnedUnsewnPcs: 0,
      sizeBreakdown: { ALL: 6 }, assignedAt: '2026-12-18T00:00:00Z',
    };
    const stateWithAllSa = { ...kaya, sewingAssignments: [...kaya.sewingAssignments, syntheticAllSa] };

    const mixedQc = applyRecordQcInspection(stateWithAllSa, prodKaya, {
      sewingAssignmentId: syntheticAllSa.id,
      passedGradeAPcs: 5, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
      sizeMatrix: {
        ALL: { gradeA: 2, gradeB: 0, rework: 0, reject: 0 },
        S: { gradeA: 3, gradeB: 0, rework: 0, reject: 0 },
      },
    });
    expect(mixedQc.ok).toBe(false);

    const wrongSizedQc = applyRecordQcInspection(stateWithAllSa, prodKaya, {
      sewingAssignmentId: syntheticAllSa.id,
      passedGradeAPcs: 3, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
      sizeMatrix: { S: { gradeA: 3, gradeB: 0, rework: 0, reject: 0 } },
    });
    expect(wrongSizedQc.ok).toBe(false);

    const validAllQc = applyRecordQcInspection(stateWithAllSa, prodKaya, {
      sewingAssignmentId: syntheticAllSa.id,
      passedGradeAPcs: 2, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
      sizeMatrix: { ALL: { gradeA: 2, gradeB: 0, rework: 0, reject: 0 } },
    });
    expect(validAllQc.ok).toBe(true);

    // Steam on ALL-only motif rejects MIX and S, accepts ALL & omitted.
    expect(applyRecordSteamHandover(kaya, prodKaya, {
      spkMotifId: 'spkm-k005-champagne', steamedPcs: 1, trackingMode: 'batch', sizeLabel: 'MIX',
    }).ok).toBe(false);
    expect(applyRecordSteamHandover(kaya, prodKaya, {
      spkMotifId: 'spkm-k005-champagne', steamedPcs: 1, trackingMode: 'batch', sizeLabel: 'S',
    }).ok).toBe(false);
    const allSteamOk = applyRecordSteamHandover(kaya, prodKaya, {
      spkMotifId: 'spkm-k005-champagne', steamedPcs: 1, trackingMode: 'batch', sizeLabel: 'ALL',
    });
    expect(allSteamOk.ok).toBe(true);
    expect(allSteamOk.data!.batch.sizeLabel).toBe('ALL');

    // Steam on S–XL motif rejects ALL, accepts MIX & M.
    const ringkas = createInitialAloraState();
    const prodRingkas = ringkas.users.find((u) => u.role === 'admin_produksi')!;
    const sizedSm = ringkas.spkMotifs.find((m) => m.id === 'spkm-001-polka')!;
    const syntheticQc: QcInspection = {
      id: 'qc-test-sized-steam', spkId: sizedSm.spkId, spkMotifId: sizedSm.id,
      sewingAssignmentId: ringkas.sewingAssignments[0]!.id,
      passedGradeAPcs: 5, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
      inspectedAt: '2026-12-18T00:00:00Z',
    };
    const sizedState = { ...ringkas, qcInspections: [...ringkas.qcInspections, syntheticQc] };
    expect(applyRecordSteamHandover(sizedState, prodRingkas, {
      spkMotifId: sizedSm.id, steamedPcs: 1, trackingMode: 'batch', sizeLabel: 'ALL',
    }).ok).toBe(false);
    expect(applyRecordSteamHandover(sizedState, prodRingkas, {
      spkMotifId: sizedSm.id, steamedPcs: 1, trackingMode: 'batch', sizeLabel: 'MIX',
    }).ok).toBe(true);
    expect(applyRecordSteamHandover(sizedState, prodRingkas, {
      spkMotifId: sizedSm.id, steamedPcs: 1, trackingMode: 'batch', sizeLabel: 'M',
    }).ok).toBe(true);
  });
});
