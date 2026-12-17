import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ThermalLabelModal,
  type ThermalLabelItem,
  type ThermalLabelPreset,
} from '../../components/shared/ThermalLabelModal';
import thermalModalSrc from '../../components/shared/ThermalLabelModal.tsx?raw';
import { createRichDemoAloraState } from '../../data/seedIndex';
import { SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { buildBatchThermalLabel, buildUnitThermalLabel } from '../../features/gudang-jadi/fgUiHelpers';
import { buildRollThermalLabel } from '../../features/gudang-kain/fabricUiHelpers';
import {
  SteamBatchHistoryCard,
  buildThermalLabelsForBatch,
} from '../../features/produksi-wip/SteamBatchHistoryCard';
import {
  COMPACT_40X30_NOTICE,
  computeThermalItemLayout,
  computeThermalPreviewScale,
  estimateThermalTextWidth,
  formatMotifWithColor,
  formatThermalSizeLabel,
  wrapTextWithoutEllipsis,
} from '../../utils/thermalLabelLayout';
import {
  THERMAL_PDF_SPECS,
  buildThermalPdfFileSync,
  planThermalPdfStickerLayout,
} from '../../utils/thermalPdfShare';
import thermalPdfSrc from '../../utils/thermalPdfShare.ts?raw';

const ALL_PRESETS: readonly ThermalLabelPreset[] = ['40x30', '50x30', '60x40', '100x50'];
const noop = () => undefined;

const LONG_FG_UNIT_ITEM: ThermalLabelItem = {
  qrCode: 'ALR-U-2060001',
  title: 'Safira Gamis Kancing Rempel • Polos Airflow Hitam (Jet Black)',
  subtitle: 'SPK-2612-003 • Ukuran MIX (Campur) • Grade A • Batch ALR-B-00206 • BP-FG-B2 [WH-SMB]',
  metaRight: 'ALL SIZE • GRD-A',
  isFinishedGoods: true,
  thermalHandling: 'steam_cooldown',
};

const LONG_FG_BATCH_ITEM: ThermalLabelItem = {
  qrCode: 'ALR-B-00206',
  title: 'Kamila Tunik Plisket Kancing • Polos Jatuh Champagne (Champagne Gold)',
  subtitle: 'SPK-2612-019 • All Size • Grade B • 48 Pcs • BP-FG-GRADE-B [WH-BP]',
  metaRight: 'GRADE B',
  isFinishedGoods: false,
  thermalHandling: 'grade_b_direct',
};

const LONG_ROLL_ITEM: ThermalLabelItem = {
  qrCode: 'ALR-R-001031',
  title: 'MTF-CRKL-003 • Polos Airflow Dusty',
  subtitle: 'CRKL (Crinkle Airflow) • Dusty Rose | 100 YD | BP-A1 [WH-BP]',
  metaRight: 'R01',
  isFinishedGoods: false,
};

const SHORT_ITEM: ThermalLabelItem = {
  qrCode: 'ALR-R-000101',
  title: 'Polkadot Navy',
  subtitle: '80 Yd • RAK-A1',
  metaRight: 'R01',
};

function stripSpaces(value: string): string {
  return value.replace(/\s+/g, '');
}

function extractStickerTextBlocks(html: string): string[] {
  const blocks: string[] = [];
  const marker = 'data-thermal-sticker-text="true"';
  let cursor = 0;
  while (cursor < html.length) {
    const start = html.indexOf(marker, cursor);
    if (start === -1) break;
    const end = html.indexOf('</div></div></div>', start);
    blocks.push(html.slice(start, end === -1 ? start + 1500 : end + 6));
    cursor = start + marker.length;
  }
  return blocks;
}

describe('R28.2 Batch 2 — Zero-Truncation Thermal QR Labels (HTML, Mobile Scale, Builders & PDF Share)', () => {
  it('1. renders ThermalLabelModal across all 4 presets with zero truncate/line-clamp on sticker text and full untruncated payload', () => {
    expect(thermalModalSrc).not.toMatch(/text-\[[^\]]*px\]/);
    expect(thermalModalSrc).not.toContain('line-clamp-');
    expect(thermalModalSrc).not.toContain('truncate');
    expect(thermalModalSrc).not.toContain('min-w-max');
    expect(thermalModalSrc).toContain('alora-modal-sticky-footer');
    expect(thermalModalSrc).toContain('bg-white p-0');

    for (const preset of ALL_PRESETS) {
      const html = renderToStaticMarkup(
        React.createElement(ThermalLabelModal, {
          open: true,
          defaultPreset: preset,
          items: [LONG_FG_UNIT_ITEM],
          onClose: noop,
        }),
      );
      const textBlocks = extractStickerTextBlocks(html);
      expect(textBlocks.length, `${preset} sticker text block`).toBe(1);
      for (const block of textBlocks) {
        expect(block, `${preset} no truncate on sticker text`).not.toContain('truncate');
        expect(block, `${preset} no line-clamp on sticker text`).not.toContain('line-clamp-');
        expect(block).toContain('ALR-U-2060001');
        expect(block).toContain('Safira Gamis Kancing Rempel');
        expect(block).toContain('Polos Airflow Hitam (Jet Black)');
        expect(block).toContain('SPK-2612-003');
        expect(block).toContain('Ukuran MIX (Campur)');
        expect(block).toContain('Grade A');
        expect(block).toContain('Batch ALR-B-00206');
        expect(block).toContain('BP-FG-B2 [WH-SMB]');
      }
      expect(html).not.toContain('TANPA UAP');
      expect(html).not.toContain('TEMPEL SETELAH UAP DINGIN');
      expect(html).not.toMatch(/karantina/i);
    }
  });

  it('2. shows the 40x30 compact-text info note only when 40x30 hits the tight floor on long labels (never on short labels or larger presets)', () => {
    const long40Layout = computeThermalItemLayout(LONG_FG_UNIT_ITEM, '40x30');
    const short40Layout = computeThermalItemLayout(SHORT_ITEM, '40x30');
    expect(long40Layout.subPt).toBeLessThan(short40Layout.subPt);
    expect(long40Layout.showCompact40x30Note).toBe(true);
    expect(short40Layout.showCompact40x30Note).toBe(false);

    const long40 = renderToStaticMarkup(
      React.createElement(ThermalLabelModal, {
        open: true,
        defaultPreset: '40x30',
        items: [LONG_FG_UNIT_ITEM],
        onClose: noop,
      }),
    );
    expect(long40).toContain(COMPACT_40X30_NOTICE);
    expect(long40).toContain('print:hidden');

    const short40 = renderToStaticMarkup(
      React.createElement(ThermalLabelModal, {
        open: true,
        defaultPreset: '40x30',
        items: [SHORT_ITEM],
        onClose: noop,
      }),
    );
    expect(short40).not.toContain(COMPACT_40X30_NOTICE);

    for (const preset of ['50x30', '60x40', '100x50'] as const) {
      const longOther = renderToStaticMarkup(
        React.createElement(ThermalLabelModal, {
          open: true,
          defaultPreset: preset,
          items: [LONG_FG_UNIT_ITEM],
          onClose: noop,
        }),
      );
      expect(longOther, `${preset} must not show 40x30 note`).not.toContain(COMPACT_40X30_NOTICE);
    }

    const structuredHtml = renderToStaticMarkup(
      React.createElement(ThermalLabelModal, {
        open: true,
        defaultPreset: '60x40',
        items: [{ qrCode: 'ALR-B-00999', title: 'Safira Gamis', subtitle: '', lines: ['Baris Satu SPK-01', 'Baris Dua All Size'] }],
        onClose: noop,
      }),
    );
    expect(structuredHtml).toContain('Baris Satu SPK-01');
    expect(structuredHtml).toContain('Baris Dua All Size');
  });

  it('3. enriches buildUnitThermalLabel, buildBatchThermalLabel, buildThermalLabelsForBatch, and buildRollThermalLabel with colorVariant (no duplicate parens) and All Size / MIX labels', () => {
    const rich = createRichDemoAloraState();
    const batch = rich.fgBatches.find((b) => b.trackingMode === 'per_pcs')!;
    const spk = rich.spks.find((s) => s.id === batch.spkId)!;
    const model = rich.models.find((m) => m.id === spk.modelId)!;
    const sm = rich.spkMotifs.find((m) => m.id === batch.spkMotifId)!;
    const baseMotif = rich.fabricMotifs.find((m) => m.id === sm.motifId)!;
    const motif = { ...baseMotif, motifName: 'Polos Airflow Hitam', colorVariant: 'Jet Black' };
    const dupMotif = { ...baseMotif, motifName: 'Polos Hitam (Jet Black)', colorVariant: 'Jet Black' };
    const fabricMotifs = rich.fabricMotifs.map((m) => (m.id === motif.id ? motif : m));

    const allBatch = { ...batch, sizeLabel: 'ALL' as const, grade: 'A' as const, rackLocation: 'BP-FG-B2' };
    const allUnit = { id: 'u-all', unitQr: 'ALR-U-999001', batchId: allBatch.id, sizeLabel: 'ALL' as const, status: 'in_stock' as const };
    const mixUnit = { id: 'u-mix', unitQr: 'ALR-U-999002', batchId: allBatch.id, sizeLabel: 'MIX' as const, status: 'in_stock' as const };

    const batchLbl = buildBatchThermalLabel(allBatch, spk, model, motif, '');
    expect(batchLbl.title).toContain(model.modelName);
    expect(batchLbl.title).toContain('Polos Airflow Hitam (Jet Black)');
    expect(batchLbl.subtitle).toContain(spk.spkCode);
    expect(batchLbl.subtitle).toContain('All Size');
    expect(batchLbl.subtitle).not.toContain('Size ALL');
    expect(batchLbl.subtitle).toContain('Grade A');
    expect(batchLbl.subtitle).toContain(`${allBatch.initialPcs} Pcs`);
    expect(batchLbl.subtitle).toContain('BP-FG-B2');
    expect(batchLbl.subtitle).not.toContain('[WH-');

    const unitLbl = buildUnitThermalLabel(allUnit, allBatch, spk, model, motif, SEED_WAREHOUSES);
    expect(unitLbl.title).toContain('Polos Airflow Hitam (Jet Black)');
    expect(unitLbl.subtitle).toContain('All Size');
    expect(unitLbl.subtitle).not.toContain('Size ALL');
    expect(unitLbl.subtitle).toContain('Grade A');
    expect(unitLbl.subtitle).toContain(`Batch ${allBatch.batchQr}`);
    expect(unitLbl.subtitle).toContain('BP-FG-B2');
    expect(unitLbl.subtitle).toMatch(/\[WH-[A-Z0-9-]+\]/);
    expect(unitLbl.metaRight).toBe('ALL SIZE • GRD-A');

    const unitDup = buildUnitThermalLabel(allUnit, allBatch, spk, model, dupMotif, '');
    expect(unitDup.title).not.toContain('(Jet Black) (Jet Black)');
    expect(unitDup.title.match(/Jet Black/g)).toHaveLength(1);

    const mixUnitLbl = buildUnitThermalLabel(mixUnit, allBatch, spk, model, motif, '');
    expect(mixUnitLbl.subtitle).toContain('Ukuran MIX (Campur)');
    expect(mixUnitLbl.metaRight).toBe('MIX • GRD-A');

    const steamUnitLbls = buildThermalLabelsForBatch({
      batch: allBatch,
      units: [allUnit],
      spks: rich.spks,
      spkMotifs: rich.spkMotifs,
      models: rich.models,
      fabricMotifs,
      warehouses: SEED_WAREHOUSES,
      warehouseCode: '',
    });
    expect(steamUnitLbls[0].title).toContain('Polos Airflow Hitam (Jet Black)');
    expect(steamUnitLbls[0].subtitle).toContain('All Size');
    expect(steamUnitLbls[0].subtitle).not.toContain('Size ALL');
    expect(steamUnitLbls[0].subtitle).toContain(`Batch ${allBatch.batchQr}`);
    expect(steamUnitLbls[0].subtitle).toContain('BP-FG-B2');
    expect(steamUnitLbls[0].metaRight).toBe('ALL SIZE • GRD-A');

    const steamBatchLbls = buildThermalLabelsForBatch({
      batch: { ...allBatch, trackingMode: 'batch', grade: 'B' },
      units: [],
      spks: rich.spks,
      spkMotifs: rich.spkMotifs,
      models: rich.models,
      fabricMotifs,
      warehouseCode: 'WH-BP',
    });
    expect(steamBatchLbls[0].title).toContain('Polos Airflow Hitam (Jet Black)');
    expect(steamBatchLbls[0].subtitle).toContain('All Size');
    expect(steamBatchLbls[0].subtitle).toContain('Grade B');
    expect(steamBatchLbls[0].subtitle).toContain('BP-FG-B2 [WH-BP]');
    expect(steamBatchLbls[0].metaRight).toBe('GRADE B');

    const roll = rich.fabricRolls[0];
    const rollMotif = { ...baseMotif, motifCode: 'MTF-CRKL-003', motifName: 'Polos Airflow Dusty', colorVariant: 'Dusty Rose' };
    const fType = { id: 'ft-crkl', code: 'CRKL', name: 'Crinkle Airflow', isActive: true, createdAt: '2026-01-01T00:00:00+07:00' };
    const rollLbl = buildRollThermalLabel(roll, rollMotif, fType, '');
    expect(rollLbl.title).toBe('MTF-CRKL-003 • Polos Airflow Dusty');
    expect(rollLbl.subtitle).toContain('CRKL');
    expect(rollLbl.subtitle).toContain('Crinkle Airflow');
    expect(rollLbl.subtitle).toContain('Dusty Rose');
    expect(rollLbl.subtitle).toContain(`${roll.yardInitial} YD`);
    expect(rollLbl.subtitle).toContain(roll.rackLocation);
    expect(rollLbl.subtitle).not.toContain('...');

    const rollDup = buildRollThermalLabel(roll, dupMotif, fType, '');
    expect(`${rollDup.title} ${rollDup.subtitle}`).not.toContain('(Jet Black) (Jet Black)');

    expect(formatMotifWithColor('Polos', '  ')).toBe('Polos');
    expect(formatThermalSizeLabel('ALL', 'subtitle')).toBe('All Size');
    expect(formatThermalSizeLabel('ALL', 'compact')).toBe('ALL SIZE');
    expect(formatThermalSizeLabel('MIX', 'subtitle')).toBe('Ukuran MIX (Campur)');

    const historyHtml = renderToStaticMarkup(
      React.createElement(SteamBatchHistoryCard, {
        spks: rich.spks,
        spkMotifs: rich.spkMotifs,
        models: rich.models,
        fabricMotifs,
        fgBatches: [allBatch],
        fgUnits: [allUnit],
        warehouses: SEED_WAREHOUSES,
        onPrintLabels: noop,
      }),
    );
    expect(historyHtml).toContain('(All Size)');
    expect(historyHtml).not.toContain('(ALL)');
    expect(historyHtml).not.toContain('Size ALL');
  });

  it('4. wraps & auto-fits PDF and HTML layouts with zero ellipsis and 100% character preservation across all 4 presets', () => {
    expect(thermalPdfSrc).not.toContain("'...'");
    expect(thermalPdfSrc).not.toContain('...');

    const payloads = [LONG_FG_UNIT_ITEM, LONG_FG_BATCH_ITEM, LONG_ROLL_ITEM];
    for (const preset of ALL_PRESETS) {
      const pdfSpec = THERMAL_PDF_SPECS[preset];
      for (const item of payloads) {
        const htmlLayout = computeThermalItemLayout(item, preset);
        expect(htmlLayout.qrMm).toBeGreaterThanOrEqual(10);
        expect(htmlLayout.subPt).toBeGreaterThanOrEqual(3);

        const plan = planThermalPdfStickerLayout(pdfSpec, item, 'ALORA GARMENT', estimateThermalTextWidth);
        const allLines = [plan.brandText, plan.metaText, ...plan.fit.qrLines, ...plan.fit.titleLines, ...plan.fit.subLines];
        for (const line of allLines) {
          expect(line, `${preset} ${item.qrCode} no ellipsis`).not.toContain('...');
        }
        expect(stripSpaces(plan.fit.titleLines.join(' '))).toBe(stripSpaces(item.title));
        expect(stripSpaces(plan.fit.subLines.join(' '))).toBe(stripSpaces(item.subtitle));
        expect(plan.fit.fits, `${preset} ${item.qrCode} fits inside PDF body`).toBe(true);
        expect(plan.fit.totalHeight).toBeLessThanOrEqual(plan.bodyH);
      }
    }

    const unbroken = 'SUPERLONGUNBROKENTOKEN-WITHOUT-SPACES-1234567890-ABCDEFGH';
    const wrapped = wrapTextWithoutEllipsis(unbroken, 40, (seg) => seg.length * 4);
    expect(wrapped.length).toBeGreaterThan(1);
    expect(wrapped.join('')).toBe(unbroken);
    expect(wrapped.join('')).not.toContain('...');

    const huge300 = 'Kain '.repeat(60).trim();
    const extremePlan = planThermalPdfStickerLayout(
      THERMAL_PDF_SPECS['40x30'],
      { qrCode: 'ALR-R-999999', title: huge300, subtitle: 'SPK-01 • All Size • BP-A1', metaRight: 'R99' },
      'CV Konveksi Nusantara Prima Tasikmalaya',
      estimateThermalTextWidth,
    );
    expect(extremePlan.fit.titleLines.join(' ')).not.toContain('...');
    expect(stripSpaces(extremePlan.fit.titleLines.join(' '))).toBe(stripSpaces(huge300));

    const drawnTexts: string[] = [];
    const origDoc = (globalThis as { document?: unknown }).document;
    const mockCtx = {
      font: '700 16px monospace',
      fillStyle: '#FFFFFF',
      strokeStyle: '#000000',
      lineWidth: 2,
      textBaseline: 'top',
      textAlign: 'left',
      imageSmoothingEnabled: false,
      fillRect: () => undefined,
      strokeRect: () => undefined,
      save: () => undefined,
      restore: () => undefined,
      translate: () => undefined,
      scale: () => undefined,
      fill: () => undefined,
      measureText: (txt: string) => {
        const m = /(\d+(?:\.\d+)?)px/.exec(mockCtx.font);
        const sz = m ? Number(m[1]) : 16;
        return { width: txt.length * sz * 0.65 };
      },
      fillText: (txt: string) => { drawnTexts.push(txt); },
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    };
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { createElement: () => ({ width: 0, height: 0, getContext: () => mockCtx }) },
    });
    try {
      const pdfFile = buildThermalPdfFileSync({
        items: [LONG_FG_UNIT_ITEM],
        preset: '40x30',
        companyName: 'ALORA GARMENT',
        fileBaseName: 'test-thermal',
      });
      expect(pdfFile).toBeInstanceOf(File);
      expect(pdfFile?.type).toBe('application/pdf');
      expect(drawnTexts.length).toBeGreaterThan(3);
      for (const t of drawnTexts) expect(t).not.toContain('...');
      expect(stripSpaces(drawnTexts.join(' '))).toContain(stripSpaces(LONG_FG_UNIT_ITEM.title));
      expect(stripSpaces(drawnTexts.join(' '))).toContain(stripSpaces(LONG_FG_UNIT_ITEM.subtitle));
    } finally {
      if (origDoc === undefined) delete (globalThis as { document?: unknown }).document;
      else Object.defineProperty(globalThis, 'document', { configurable: true, value: origDoc });
    }
  });

  it('5. computes responsive preview scale < 1 for 100x50 mm on 328px mobile container and 1 on 600px desktop', () => {
    const mobile100 = computeThermalPreviewScale(100, 50, 328);
    expect(mobile100.stickerWidthPx).toBeCloseTo(377.95, 1);
    expect(mobile100.scale).toBeLessThan(1);
    expect(mobile100.scale).toBeCloseTo(328 / 377.9527, 2);
    expect(mobile100.scaledWidthPx).toBeLessThanOrEqual(328.05);
    expect(mobile100.scaledHeightPx).toBeLessThan(mobile100.stickerHeightPx);

    const desktop100 = computeThermalPreviewScale(100, 50, 600);
    expect(desktop100.scale).toBe(1);
    expect(desktop100.scaledWidthPx).toBeCloseTo(desktop100.stickerWidthPx, 1);

    const mobile60 = computeThermalPreviewScale(60, 40, 328);
    expect(mobile60.scale).toBe(1);

    const ssrFallback = computeThermalPreviewScale(100, 50, 0);
    expect(ssrFallback.scale).toBe(1);
  });
});
