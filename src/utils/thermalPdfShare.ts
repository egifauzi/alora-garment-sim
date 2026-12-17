import { normalizeQrPayload } from './formatters';
import { buildMonochromeRasterPdf, type MonochromeRasterPage } from './pdfBinaryWriter';
import {
  THERMAL_PRESET_SPECS,
  autoFitThermalTextLayout,
  estimateThermalTextWidth,
  fitSingleLineFontSize,
  resolveThermalSubtitleParagraphs,
  type AutoFitThermalTextResult,
  type ThermalFontStyle,
  type ThermalLabelItem,
  type ThermalLabelPreset,
  type ThermalTextMeasureFn,
} from './thermalLabelLayout';

export interface ThermalPdfSpec {
  preset: ThermalLabelPreset;
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
}

export interface QrSvgPathEntry {
  viewBoxSize: number;
  pathD: string;
}

export type ThermalShareStatus = 'shared' | 'cancelled' | 'unsupported';

export interface PlannedThermalPdfSticker {
  pad: number;
  headerH: number;
  ruleW: number;
  safeQr: string;
  brandText: string;
  brandPx: number;
  brandMaxW: number;
  metaText: string;
  metaPx: number;
  metaMaxW: number;
  bodyTop: number;
  bodyH: number;
  qrBox: number;
  qrTop: number;
  gapPx: number;
  textX: number;
  fit: AutoFitThermalTextResult;
}

export const THERMAL_PDF_SPECS: Record<ThermalLabelPreset, ThermalPdfSpec> = {
  '50x30': { preset: '50x30', widthMm: 50, heightMm: 30, widthPx: 591, heightPx: 354 },
  '40x30': { preset: '40x30', widthMm: 40, heightMm: 30, widthPx: 472, heightPx: 354 },
  '60x40': { preset: '60x40', widthMm: 60, heightMm: 40, widthPx: 709, heightPx: 472 },
  '100x50': { preset: '100x50', widthMm: 100, heightMm: 50, widthPx: 1181, heightPx: 591 },
};

const LIGHT_FILLS = new Set(['', 'none', 'transparent', '#fff', '#ffffff', 'white', 'rgb(255, 255, 255)']);
const MONO_FONT = 'ui-monospace, Menlo, Consolas, monospace';
const SANS_FONT = 'system-ui, -apple-system, Helvetica, Arial, sans-serif';

function buildCanvasFont(sizePx: number, style: ThermalFontStyle): string {
  if (style === 'sans-bold') return `700 ${sizePx}px ${SANS_FONT}`;
  if (style === 'mono-semi') return `600 ${sizePx}px ${MONO_FONT}`;
  return `700 ${sizePx}px ${MONO_FONT}`;
}

function parseViewBoxSize(svg: Element): number {
  const vb = svg.getAttribute('viewBox');
  if (vb) {
    const parts = vb.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && Number.isFinite(parts[2]) && parts[2] > 0) return parts[2];
  }
  const w = Number(svg.getAttribute('width'));
  return Number.isFinite(w) && w > 0 ? w : 29;
}

export function extractQrSvgForegroundPaths(
  container: ParentNode | null | undefined,
): Map<string, QrSvgPathEntry> {
  const map = new Map<string, QrSvgPathEntry>();
  if (!container) return map;
  for (const host of Array.from(container.querySelectorAll('[data-thermal-qr-code]'))) {
    const code = normalizeQrPayload(host.getAttribute('data-thermal-qr-code') ?? '');
    if (!code) continue;
    const svg = host.tagName.toLowerCase() === 'svg' ? host : host.querySelector('svg');
    if (!svg) continue;
    let chosenD = '';
    for (const p of Array.from(svg.querySelectorAll('path'))) {
      const fill = (p.getAttribute('fill') ?? '').trim().toLowerCase();
      const d = (p.getAttribute('d') ?? '').trim();
      if (d && !LIGHT_FILLS.has(fill) && d.length > chosenD.length) chosenD = d;
    }
    if (chosenD) map.set(code, { viewBoxSize: parseViewBoxSize(svg), pathD: chosenD });
  }
  return map;
}

function sanitizeFileBase(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'alora-thermal';
}

export function planThermalPdfStickerLayout(
  spec: ThermalPdfSpec,
  item: ThermalLabelItem,
  companyName: string,
  measure: ThermalTextMeasureFn = estimateThermalTextWidth,
): PlannedThermalPdfSticker {
  const { widthPx: w, heightPx: h } = spec;
  const presetSpec = THERMAL_PRESET_SPECS[spec.preset] ?? THERMAL_PRESET_SPECS['50x30'];
  const pxPerMm = w / spec.widthMm;
  const pxPerPt = (pxPerMm * 25.4) / 72;
  const pad = Math.round(Math.min(w, h) * 0.042);
  const innerW = w - pad * 2;
  const headerH = Math.round(h * 0.145);
  const ruleW = Math.max(2, Math.round(h * 0.006));
  const safeQr = normalizeQrPayload(item.qrCode);

  const metaText = (item.metaRight ?? '').trim();
  const headerGap = Math.max(10, Math.round(pad * 0.75));
  const metaStartPx = Math.max(14, Math.round(headerH * 0.48));
  const metaMinPx = Math.max(9, Math.round(headerH * 0.24));
  const metaMaxW = Math.round(innerW * 0.44);
  const metaPx = metaText
    ? fitSingleLineFontSize(metaText, metaMaxW, metaStartPx, metaMinPx, 'mono-bold', measure)
    : metaStartPx;
  const metaRenderedW = metaText ? Math.min(metaMaxW, Math.ceil(measure(metaText, metaPx, 'mono-bold'))) : 0;

  const brandText = (companyName.trim() || 'ALORA GARMENT').toUpperCase();
  const brandMaxW = Math.max(40, innerW - (metaRenderedW > 0 ? metaRenderedW + headerGap : 0));
  const brandStartPx = Math.max(15, Math.round(headerH * 0.54));
  const brandMinPx = Math.max(9, Math.round(headerH * 0.24));
  const brandPx = fitSingleLineFontSize(brandText, brandMaxW, brandStartPx, brandMinPx, 'sans-bold', measure);

  const bodyTop = pad + headerH + ruleW + Math.round(h * 0.028);
  const bodyH = h - bodyTop - pad;
  const gapPx = Math.max(10, Math.round(presetSpec.gapMm * pxPerMm));
  const qrStart = Math.min(bodyH, Math.round(presetSpec.qrStartMm * pxPerMm));
  const qrMin = Math.min(qrStart, Math.max(96, Math.round(presetSpec.qrMinMm * pxPerMm)));

  const fit = autoFitThermalTextLayout({
    safeQr,
    title: item.title,
    subtitleParagraphs: resolveThermalSubtitleParagraphs(item),
    bodyWidth: innerW,
    bodyHeight: bodyH,
    qrStart,
    qrMin,
    gap: gapPx,
    codeStart: Math.max(16, Math.round(presetSpec.codeStartPt * pxPerPt)),
    titleStart: Math.max(15, Math.round(presetSpec.titleStartPt * pxPerPt)),
    subStart: Math.max(13, Math.round(presetSpec.subStartPt * pxPerPt)),
    codeMin: Math.max(12, Math.round(presetSpec.codeMinPt * pxPerPt)),
    titleMin: Math.max(12, Math.round(presetSpec.titleMinPt * pxPerPt)),
    subMin: Math.max(11, Math.round(presetSpec.subMinPt * pxPerPt)),
    hardMinFont: 10,
    sectionGap: Math.max(4, Math.round(h * 0.015)),
    measure,
  });

  const qrBox = Math.round(fit.qrSize);
  const qrTop = bodyTop + Math.floor((bodyH - qrBox) / 2);
  const textX = pad + qrBox + gapPx;

  return {
    pad, headerH, ruleW, safeQr, brandText, brandPx, brandMaxW,
    metaText, metaPx, metaMaxW, bodyTop, bodyH, qrBox, qrTop, gapPx, textX, fit,
  };
}

function packMonochromeRows(ctx: CanvasRenderingContext2D, w: number, h: number): Uint8Array {
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const rowBytes = Math.ceil(w / 8);
  const packed = new Uint8Array(rowBytes * h);
  for (let y = 0; y < h; y += 1) {
    const rowOff = y * rowBytes;
    const pxOff = y * w * 4;
    for (let x = 0; x < w; x += 1) {
      const i = pxOff + x * 4;
      if (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2] >= 160) {
        packed[rowOff + (x >> 3)] |= 1 << (7 - (x & 7));
      }
    }
  }
  return packed;
}

function renderThermalSticker(
  ctx: CanvasRenderingContext2D,
  spec: ThermalPdfSpec,
  item: ThermalLabelItem,
  companyName: string,
  qrEntry: QrSvgPathEntry | undefined,
): void {
  const { widthPx: w, heightPx: h } = spec;
  const measure: ThermalTextMeasureFn = (text, fontSize, style) => {
    ctx.font = buildCanvasFont(fontSize, style);
    return ctx.measureText(text).width;
  };
  const plan = planThermalPdfStickerLayout(spec, item, companyName, measure);
  const { pad, headerH, ruleW, qrBox, qrTop, textX, fit } = plan;

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.textBaseline = 'top';

  if (plan.metaText) {
    ctx.font = buildCanvasFont(plan.metaPx, 'mono-bold');
    ctx.textAlign = 'right';
    ctx.fillText(plan.metaText, w - pad, pad + Math.round((headerH - plan.metaPx) * 0.4), plan.metaMaxW);
  }

  ctx.textAlign = 'left';
  ctx.font = buildCanvasFont(plan.brandPx, 'sans-bold');
  ctx.fillText(plan.brandText, pad, pad + Math.round((headerH - plan.brandPx) * 0.35), plan.brandMaxW);
  ctx.fillRect(pad, pad + headerH, w - pad * 2, ruleW);

  const quiet = Math.max(8, Math.round(qrBox * 0.06));
  const qrInner = Math.max(16, qrBox - quiet * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(pad, qrTop, qrBox, qrBox);
  ctx.fillStyle = '#000000';
  if (qrEntry && typeof Path2D !== 'undefined') {
    ctx.save();
    ctx.translate(pad + quiet, qrTop + quiet);
    const scale = qrInner / qrEntry.viewBoxSize;
    ctx.scale(scale, scale);
    ctx.fill(new Path2D(qrEntry.pathD));
    ctx.restore();
  } else {
    ctx.lineWidth = ruleW;
    ctx.strokeRect(pad + quiet, qrTop + quiet, qrInner, qrInner);
  }

  let y = plan.bodyTop + Math.max(0, Math.floor((plan.bodyH - fit.totalHeight) / 2));
  const drawLines = (lines: readonly string[], fontSize: number, style: ThermalFontStyle): void => {
    if (lines.length === 0) return;
    ctx.font = buildCanvasFont(fontSize, style);
    const step = fontSize * fit.lineHeight;
    for (const line of lines) {
      ctx.fillText(line, textX, Math.round(y), fit.textWidth);
      y += step;
    }
  };

  drawLines(fit.qrLines, fit.codeSize, 'mono-bold');
  if (fit.titleLines.length > 0) {
    if (fit.qrLines.length > 0) y += fit.sectionGap;
    drawLines(fit.titleLines, fit.titleSize, 'sans-bold');
  }
  if (fit.subLines.length > 0) {
    if (fit.qrLines.length + fit.titleLines.length > 0) y += fit.sectionGap;
    drawLines(fit.subLines, fit.subSize, 'mono-semi');
  }
}

export function buildThermalPdfFileSync(params: {
  items: readonly ThermalLabelItem[];
  preset: ThermalLabelPreset;
  companyName: string;
  fileBaseName: string;
  qrPathsByCode?: ReadonlyMap<string, QrSvgPathEntry>;
}): File | null {
  if (params.items.length === 0 || typeof document === 'undefined' || typeof File === 'undefined') return null;
  const spec = THERMAL_PDF_SPECS[params.preset] ?? THERMAL_PDF_SPECS['50x30'];
  const canvas = document.createElement('canvas');
  canvas.width = spec.widthPx;
  canvas.height = spec.heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const company = params.companyName.trim() || 'ALORA GARMENT';
  const safeBase = sanitizeFileBase(params.fileBaseName);
  const pages: MonochromeRasterPage[] = params.items.map((item) => {
    renderThermalSticker(ctx, spec, item, company, params.qrPathsByCode?.get(normalizeQrPayload(item.qrCode)));
    return {
      widthPx: spec.widthPx, heightPx: spec.heightPx, widthMm: spec.widthMm, heightMm: spec.heightMm,
      bitPackedRows: packMonochromeRows(ctx, spec.widthPx, spec.heightPx),
    };
  });

  const pdfBytes = buildMonochromeRasterPdf(pages).slice();
  const fileName = safeBase.toLowerCase().includes(spec.preset) ? `${safeBase}.pdf` : `${safeBase}-${spec.preset}.pdf`;
  return new File([pdfBytes], fileName, { type: 'application/pdf' });
}

export async function shareThermalPdfWithGesture(pdfFile: File, title: string): Promise<ThermalShareStatus> {
  if (typeof navigator === 'undefined') return 'unsupported';
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void>; canShare?: (d?: ShareData) => boolean };
  if (typeof nav.share !== 'function') return 'unsupported';
  try {
    if (nav.canShare?.({ files: [pdfFile] }) !== true) return 'unsupported';
  } catch {
    return 'unsupported';
  }
  try {
    await nav.share({ files: [pdfFile], title });
    return 'shared';
  } catch (err: unknown) {
    const name = typeof err === 'object' && err !== null && 'name' in err ? String((err as { name?: unknown }).name ?? '') : '';
    return name === 'AbortError' ? 'cancelled' : 'unsupported';
  }
}
