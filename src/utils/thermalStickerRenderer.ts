import type { ThermalLabelItem } from '../components/shared/ThermalLabelModal';
import { normalizeQrPayload } from './formatters';
import { buildMonochromeRasterPdf, type MonochromeRasterPage } from './pdfBinaryWriter';

export type ThermalLabelPreset = '50x30' | '40x30' | '60x40' | '100x50';

export interface ThermalPresetSpec {
  preset: ThermalLabelPreset;
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
  label: string;
  description: string;
}

export const THERMAL_PRESET_SPECS: Record<ThermalLabelPreset, ThermalPresetSpec> = {
  '50x30': { preset: '50x30', widthMm: 50, heightMm: 30, widthPx: 591, heightPx: 354, label: '50 x 30 mm', description: 'Standar roll stiker thermal (default)' },
  '40x30': { preset: '40x30', widthMm: 40, heightMm: 30, widthPx: 472, heightPx: 354, label: '40 x 30 mm', description: 'Stiker ringkas kain & potongan' },
  '60x40': { preset: '60x40', widthMm: 60, heightMm: 40, widthPx: 709, heightPx: 472, label: '60 x 40 mm', description: 'Stiker sedang polybag & dus' },
  '100x50': { preset: '100x50', widthMm: 100, heightMm: 50, widthPx: 1181, heightPx: 591, label: '100 x 50 mm', description: 'Stiker besar karton & pengiriman' },
};

export interface ThermalExportBundle {
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
  pdfFile: File;
  pngFiles: File[];
  pngDataUrls: string[];
}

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
): Map<string, { viewBoxSize: number; pathD: string }> {
  const map = new Map<string, { viewBoxSize: number; pathD: string }>();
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

function resolveHandling(item: ThermalLabelItem): 'steam_cooldown' | 'grade_b_direct' | 'none' {
  if (item.thermalHandling !== undefined) return item.thermalHandling;
  return item.isFinishedGoods ? 'steam_cooldown' : 'none';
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
    if (ctx.measureText(cand).width <= maxW) cur = cand;
    else {
      if (cur) lines.push(cur);
      if (lines.length >= maxLines) break;
      cur = fitLine(ctx, w, maxW);
    }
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
      if (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2] >= 160) packed[rowOff + (x >> 3)] |= 1 << (7 - (x & 7));
    }
  }
  return packed;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  if (!b64 || typeof atob !== 'function') return new Uint8Array(0);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function renderSticker(
  ctx: CanvasRenderingContext2D,
  spec: ThermalPresetSpec,
  item: ThermalLabelItem,
  companyName: string,
  qrEntry: { viewBoxSize: number; pathD: string } | undefined,
): void {
  const { widthPx: w, heightPx: h } = spec;
  const pad = Math.round(Math.min(w, h) * 0.045);
  const headerH = Math.round(h * 0.145);
  const ruleW = Math.max(2, Math.round(h * 0.006));
  const safeQr = normalizeQrPayload(item.qrCode);
  const handling = resolveHandling(item);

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
  const qrPx = Math.max(16, Math.round(bodyH * 0.115));
  const titlePx = Math.max(15, Math.round(bodyH * 0.105));
  const subPx = Math.max(13, Math.round(bodyH * 0.088));
  const badgePx = Math.max(11, Math.round(bodyH * 0.072));
  const badgeH = handling !== 'none' ? Math.round(badgePx * 1.9) : 0;
  const limitY = bodyTop + bodyH - (badgeH > 0 ? badgeH + Math.round(h * 0.025) : 0);

  let y = bodyTop;
  ctx.font = `700 ${qrPx}px ${MONO_FONT}`;
  ctx.fillText(fitLine(ctx, safeQr, textW), textX, y);
  y += Math.round(qrPx * 1.28);

  ctx.font = `700 ${titlePx}px ${SANS_FONT}`;
  for (const line of wrapLines(ctx, item.title, textW, spec.preset === '40x30' ? 1 : 2)) {
    if (y + titlePx > limitY) break;
    ctx.fillText(line, textX, y);
    y += Math.round(titlePx * 1.24);
  }

  y += Math.round(h * 0.012);
  ctx.font = `600 ${subPx}px ${MONO_FONT}`;
  const maxSub = Math.max(0, Math.floor((limitY - y) / Math.round(subPx * 1.24)));
  for (const line of wrapLines(ctx, item.subtitle, textW, Math.min(3, maxSub))) {
    ctx.fillText(line, textX, y);
    y += Math.round(subPx * 1.24);
  }

  if (handling !== 'none') {
    const badgeText = handling === 'grade_b_direct' ? 'GRADE B • TANPA UAP' : 'TEMPEL SETELAH UAP DINGIN';
    const badgeY = bodyTop + bodyH - badgeH;
    ctx.lineWidth = ruleW;
    ctx.strokeRect(textX, badgeY, textW, badgeH);
    ctx.font = `700 ${badgePx}px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(fitLine(ctx, badgeText, textW - 10), textX + textW / 2, badgeY + Math.round((badgeH - badgePx) * 0.42));
    ctx.textAlign = 'left';
  }
}

export function buildThermalExportBundleSync(params: {
  items: readonly ThermalLabelItem[];
  preset: ThermalLabelPreset;
  companyName: string;
  fileBaseName: string;
  qrPathsByCode?: ReadonlyMap<string, { viewBoxSize: number; pathD: string }>;
}): ThermalExportBundle | null {
  if (params.items.length === 0 || typeof document === 'undefined') return null;
  const spec = THERMAL_PRESET_SPECS[params.preset];
  const canvas = document.createElement('canvas');
  canvas.width = spec.widthPx;
  canvas.height = spec.heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const company = params.companyName.trim() || 'ALORA GARMENT';
  const safeBase = sanitizeFileBase(params.fileBaseName);
  const pages: MonochromeRasterPage[] = [];
  const pngFiles: File[] = [];
  const pngDataUrls: string[] = [];

  for (let i = 0; i < params.items.length; i += 1) {
    const item = params.items[i];
    renderSticker(ctx, spec, item, company, params.qrPathsByCode?.get(normalizeQrPayload(item.qrCode)));
    pages.push({ widthPx: spec.widthPx, heightPx: spec.heightPx, widthMm: spec.widthMm, heightMm: spec.heightMm, bitPackedRows: packMonochromeRows(ctx, spec.widthPx, spec.heightPx) });
    const dataUrl = canvas.toDataURL('image/png');
    pngDataUrls.push(dataUrl);
    const seq = String(i + 1).padStart(2, '0');
    pngFiles.push(new File([dataUrlToBytes(dataUrl).slice()], `${safeBase}-${params.preset}-${seq}.png`, { type: 'image/png' }));
  }

  const pdfFile = new File([buildMonochromeRasterPdf(pages).slice()], `${safeBase}-${params.preset}.pdf`, { type: 'application/pdf' });
  return { widthMm: spec.widthMm, heightMm: spec.heightMm, widthPx: spec.widthPx, heightPx: spec.heightPx, pdfFile, pngFiles, pngDataUrls };
}
