import type { ThermalLabelItem, ThermalLabelPreset } from '../components/shared/ThermalLabelModal';
import { normalizeQrPayload } from './formatters';
import { buildMonochromeRasterPdf, type MonochromeRasterPage } from './pdfBinaryWriter';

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

export const THERMAL_PDF_SPECS: Record<ThermalLabelPreset, ThermalPdfSpec> = {
  '50x30': { preset: '50x30', widthMm: 50, heightMm: 30, widthPx: 591, heightPx: 354 },
  '40x30': { preset: '40x30', widthMm: 40, heightMm: 30, widthPx: 472, heightPx: 354 },
  '60x40': { preset: '60x40', widthMm: 60, heightMm: 40, widthPx: 709, heightPx: 472 },
  '100x50': { preset: '100x50', widthMm: 100, heightMm: 50, widthPx: 1181, heightPx: 591 },
};

const LIGHT_FILLS = new Set(['', 'none', 'transparent', '#fff', '#ffffff', 'white', 'rgb(255, 255, 255)']);
const MONO_FONT = 'ui-monospace, Menlo, Consolas, monospace';
const SANS_FONT = 'system-ui, -apple-system, Helvetica, Arial, sans-serif';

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

function fitLine(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  const clean = text.trim();
  if (!clean || ctx.measureText(clean).width <= maxW) return clean;
  let end = clean.length;
  while (end > 1 && ctx.measureText(`${clean.slice(0, end)}...`).width > maxW) end -= 1;
  return `${clean.slice(0, end)}...`;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || maxLines <= 0) return [];
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(cand).width <= maxW) { cur = cand; continue; }
    if (cur) lines.push(cur);
    if (lines.length >= maxLines) break;
    cur = fitLine(ctx, w, maxW);
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines) lines[maxLines - 1] = fitLine(ctx, lines[maxLines - 1], maxW);
  return lines;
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
  const pad = Math.round(Math.min(w, h) * 0.045);
  const headerH = Math.round(h * 0.145);
  const ruleW = Math.max(2, Math.round(h * 0.006));
  const safeQr = normalizeQrPayload(item.qrCode);

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.textBaseline = 'top';

  const brandPx = Math.max(16, Math.round(headerH * 0.54));
  const metaPx = Math.max(14, Math.round(headerH * 0.48));
  const metaText = (item.metaRight ?? '').trim();
  let metaW = 0;
  if (metaText) {
    ctx.font = `700 ${metaPx}px ${MONO_FONT}`;
    metaW = Math.min(w * 0.38, ctx.measureText(metaText).width);
    ctx.textAlign = 'right';
    ctx.fillText(fitLine(ctx, metaText, metaW), w - pad, pad + Math.round((headerH - metaPx) * 0.4));
  }

  ctx.textAlign = 'left';
  ctx.font = `700 ${brandPx}px ${SANS_FONT}`;
  const brandMaxW = w - pad * 2 - (metaW > 0 ? metaW + pad : 0);
  ctx.fillText(fitLine(ctx, companyName.toUpperCase(), brandMaxW), pad, pad + Math.round((headerH - brandPx) * 0.35));
  ctx.fillRect(pad, pad + headerH, w - pad * 2, ruleW);

  const bodyTop = pad + headerH + ruleW + Math.round(h * 0.03);
  const bodyH = h - bodyTop - pad;
  const qrBox = Math.min(bodyH, Math.round(w * 0.42));
  const qrTop = bodyTop + Math.floor((bodyH - qrBox) / 2);
  const quiet = Math.max(8, Math.round(qrBox * 0.06));
  const qrInner = qrBox - quiet * 2;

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

  const textX = pad + qrBox + Math.round(w * 0.028);
  const textW = Math.max(40, w - textX - pad);
  const qrPx = Math.max(16, Math.round(bodyH * 0.125));
  const titlePx = Math.max(15, Math.round(bodyH * 0.11));
  const subPx = Math.max(13, Math.round(bodyH * 0.092));
  const limitY = bodyTop + bodyH;

  let y = bodyTop;
  ctx.font = `700 ${qrPx}px ${MONO_FONT}`;
  ctx.fillText(fitLine(ctx, safeQr, textW), textX, y);
  y += Math.round(qrPx * 1.3);

  ctx.font = `700 ${titlePx}px ${SANS_FONT}`;
  for (const line of wrapLines(ctx, item.title, textW, spec.preset === '40x30' ? 1 : 2)) {
    if (y + titlePx > limitY) break;
    ctx.fillText(line, textX, y);
    y += Math.round(titlePx * 1.26);
  }

  y += Math.round(h * 0.014);
  ctx.font = `600 ${subPx}px ${MONO_FONT}`;
  const maxSub = Math.max(0, Math.floor((limitY - y) / Math.round(subPx * 1.26)));
  for (const line of wrapLines(ctx, item.subtitle, textW, Math.min(3, maxSub))) {
    ctx.fillText(line, textX, y);
    y += Math.round(subPx * 1.26);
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
  } catch { return 'unsupported'; }
  try {
    await nav.share({ files: [pdfFile], title });
    return 'shared';
  } catch (err: unknown) {
    const name = typeof err === 'object' && err !== null && 'name' in err ? String((err as { name?: unknown }).name ?? '') : '';
    return name === 'AbortError' ? 'cancelled' : 'unsupported';
  }
}
