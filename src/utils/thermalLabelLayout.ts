import { normalizeQrPayload } from './formatters';

export type ThermalLabelPreset = '50x30' | '40x30' | '60x40' | '100x50';
export type ThermalHandlingMode = 'steam_cooldown' | 'grade_b_direct' | 'none';
export type ThermalFontStyle = 'mono-bold' | 'sans-bold' | 'mono-semi';
export type ThermalTextMeasureFn = (text: string, fontSize: number, style: ThermalFontStyle) => number;

export interface ThermalLabelItem {
  qrCode: string;
  title: string;
  subtitle: string;
  lines?: readonly string[];
  metaRight?: string;
  isFinishedGoods?: boolean;
  thermalHandling?: ThermalHandlingMode;
}

export interface ThermalPresetSpec {
  preset: ThermalLabelPreset;
  widthMm: number;
  heightMm: number;
  choiceLabel: string;
  padYmm: number;
  padXmm: number;
  headerReserveMm: number;
  gapMm: number;
  qrStartMm: number;
  qrMinMm: number;
  metaStartPt: number;
  metaMinPt: number;
  codeStartPt: number;
  titleStartPt: number;
  subStartPt: number;
  codeMinPt: number;
  titleMinPt: number;
  subMinPt: number;
}

export interface ThermalPreviewScale {
  scale: number;
  stickerWidthPx: number;
  stickerHeightPx: number;
  scaledWidthPx: number;
  scaledHeightPx: number;
}

export interface AutoFitThermalTextParams {
  safeQr: string;
  title: string;
  subtitleParagraphs: readonly string[];
  bodyWidth: number;
  bodyHeight: number;
  qrStart: number;
  qrMin: number;
  gap: number;
  codeStart: number;
  titleStart: number;
  subStart: number;
  codeMin: number;
  titleMin: number;
  subMin: number;
  hardMinFont: number;
  sectionGap: number;
  paragraphGap?: number;
  measure: ThermalTextMeasureFn;
}

export interface AutoFitThermalTextResult {
  qrSize: number;
  textWidth: number;
  codeSize: number;
  titleSize: number;
  subSize: number;
  lineHeight: number;
  sectionGap: number;
  qrLines: string[];
  titleLines: string[];
  subLines: string[];
  totalHeight: number;
  fits: boolean;
  hitMinFloor: boolean;
}

export interface ComputedThermalItemLayout {
  safeQr: string;
  presetSpec: ThermalPresetSpec;
  qrMm: number;
  qrPx: number;
  metaRightPt: number;
  wordmarkPt: number;
  headerReserveMm: number;
  codePt: number;
  titlePt: number;
  subPt: number;
  lineHeight: number;
  sectionGapPt: number;
  subtitleParagraphs: string[];
  hitMinFloor: boolean;
  showCompact40x30Note: boolean;
}

export const CSS_PX_PER_MM = 96 / 25.4;
export const PT_PER_MM = 72 / 25.4;

export const COMPACT_40X30_NOTICE =
  'Teks label panjang — huruf diperkecil otomatis agar utuh. Untuk hasil paling tajam, disarankan ukuran 50×30 atau 60×40 mm.';

export const THERMAL_PRESET_SPECS: Record<ThermalLabelPreset, ThermalPresetSpec> = {
  '40x30': {
    preset: '40x30', widthMm: 40, heightMm: 30, choiceLabel: '40 x 30 mm',
    padYmm: 1.0, padXmm: 1.2, headerReserveMm: 6.5, gapMm: 1.0,
    qrStartMm: 12.4, qrMinMm: 10.0, metaStartPt: 5.2, metaMinPt: 3.9,
    codeStartPt: 5.8, titleStartPt: 5.3, subStartPt: 4.8,
    codeMinPt: 4.8, titleMinPt: 5.1, subMinPt: 4.65,
  },
  '50x30': {
    preset: '50x30', widthMm: 50, heightMm: 30, choiceLabel: '50 x 30 mm',
    padYmm: 1.4, padXmm: 1.8, headerReserveMm: 6.5, gapMm: 1.5,
    qrStartMm: 15.8, qrMinMm: 12.2, metaStartPt: 5.8, metaMinPt: 4.2,
    codeStartPt: 6.4, titleStartPt: 5.8, subStartPt: 5.2,
    codeMinPt: 4.6, titleMinPt: 4.6, subMinPt: 4.3,
  },
  '60x40': {
    preset: '60x40', widthMm: 60, heightMm: 40, choiceLabel: '60 x 40 mm',
    padYmm: 1.8, padXmm: 2.2, headerReserveMm: 6.6, gapMm: 2.0,
    qrStartMm: 21.0, qrMinMm: 16.0, metaStartPt: 6.8, metaMinPt: 4.8,
    codeStartPt: 7.6, titleStartPt: 6.9, subStartPt: 6.1,
    codeMinPt: 4.8, titleMinPt: 4.6, subMinPt: 4.3,
  },
  '100x50': {
    preset: '100x50', widthMm: 100, heightMm: 50, choiceLabel: '100 x 50 mm',
    padYmm: 2.4, padXmm: 3.0, headerReserveMm: 6.8, gapMm: 3.0,
    qrStartMm: 28.5, qrMinMm: 22.0, metaStartPt: 8.2, metaMinPt: 5.6,
    codeStartPt: 9.8, titleStartPt: 8.9, subStartPt: 7.8,
    codeMinPt: 5.5, titleMinPt: 5.0, subMinPt: 4.5,
  },
};

export function formatMotifWithColor(motifName: string, colorVariant?: string): string {
  const name = motifName.trim();
  const color = (colorVariant ?? '').trim();
  if (!name) return color;
  if (!color || name.toLowerCase().includes(color.toLowerCase())) return name;
  return `${name} (${color})`;
}

export function formatThermalSizeLabel(
  sizeLabel: string,
  style: 'subtitle' | 'compact' | 'inline' = 'subtitle',
): string {
  const raw = sizeLabel.trim();
  const upper = raw.toUpperCase();
  if (upper === 'ALL') return style === 'compact' ? 'ALL SIZE' : 'All Size';
  if (upper === 'MIX') {
    if (style === 'compact') return 'MIX';
    return style === 'inline' ? 'MIX • Campur' : 'Ukuran MIX (Campur)';
  }
  if (style === 'compact') return upper;
  return style === 'inline' ? raw : `Ukuran ${raw}`;
}

export function joinThermalParts(
  parts: readonly (string | undefined | null)[],
  warehouseCode?: string,
  separator = ' • ',
): string {
  const body = parts.map((p) => (p ?? '').trim()).filter(Boolean).join(separator);
  const wh = (warehouseCode ?? '').trim();
  if (!wh) return body;
  return body ? `${body} [${wh}]` : `[${wh}]`;
}

export function resolveThermalSubtitleParagraphs(item: Pick<ThermalLabelItem, 'subtitle' | 'lines'>): string[] {
  if (item.lines && item.lines.length > 0) {
    return item.lines.map((line) => line.trim()).filter(Boolean);
  }
  return item.subtitle.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export function computeThermalPreviewScale(
  widthMm: number,
  heightMm: number,
  availableWidthPx: number,
): ThermalPreviewScale {
  const stickerWidthPx = widthMm * CSS_PX_PER_MM;
  const stickerHeightPx = heightMm * CSS_PX_PER_MM;
  const safeAvail = Number.isFinite(availableWidthPx) && availableWidthPx > 0 ? availableWidthPx : stickerWidthPx;
  const rawScale = safeAvail < stickerWidthPx ? Math.max(0.25, safeAvail / stickerWidthPx) : 1;
  const scale = Math.round(rawScale * 10000) / 10000;
  return {
    scale,
    stickerWidthPx,
    stickerHeightPx,
    scaledWidthPx: Math.round(stickerWidthPx * scale * 100) / 100,
    scaledHeightPx: Math.round(stickerHeightPx * scale * 100) / 100,
  };
}

const NARROW_CHARS = new Set([...'iltfrj1I.,:;|()\'`!']);
const WIDE_CHARS = new Set([...'MWmw@%&']);

export function estimateThermalTextWidth(text: string, fontSize: number, style: ThermalFontStyle): number {
  if (!text) return 0;
  if (style === 'mono-bold' || style === 'mono-semi') {
    return text.length * fontSize * (style === 'mono-bold' ? 0.68 : 0.66);
  }
  let units = 0;
  for (const ch of text) {
    if (ch === ' ') units += 0.31;
    else if (NARROW_CHARS.has(ch)) units += 0.35;
    else if (WIDE_CHARS.has(ch)) units += 0.86;
    else if (ch >= 'A' && ch <= 'Z') units += 0.7;
    else units += 0.6;
  }
  return units * fontSize;
}

function splitLongTokenWithoutEllipsis(
  token: string,
  maxWidth: number,
  measure: (segment: string) => number,
): string[] {
  if (!token || maxWidth <= 0) return token ? [token] : [];
  const chunks: string[] = [];
  let rest = token;
  while (rest.length > 0) {
    if (measure(rest) <= maxWidth || rest.length === 1) {
      chunks.push(rest);
      break;
    }
    let end = 1;
    while (end < rest.length && measure(rest.slice(0, end + 1)) <= maxWidth) end += 1;
    let breakAt = end;
    const minPrefer = Math.max(2, Math.floor(end * 0.4));
    for (let i = end - 1; i >= minPrefer; i -= 1) {
      if (rest[i] === '-' || rest[i] === '/' || rest[i] === '_') {
        breakAt = i + 1;
        break;
      }
    }
    chunks.push(rest.slice(0, breakAt));
    rest = rest.slice(breakAt);
  }
  return chunks;
}

export function wrapTextWithoutEllipsis(
  text: string,
  maxWidth: number,
  measure: (segment: string) => number,
): string[] {
  const safeMax = Math.max(1, maxWidth);
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measure(candidate) <= safeMax) {
        current = candidate;
        continue;
      }
      if (current) {
        lines.push(current);
        current = '';
      }
      if (measure(word) <= safeMax) {
        current = word;
      } else {
        const parts = splitLongTokenWithoutEllipsis(word, safeMax, measure);
        for (let i = 0; i < parts.length - 1; i += 1) lines.push(parts[i]);
        current = parts[parts.length - 1] ?? '';
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export function fitSingleLineFontSize(
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  style: ThermalFontStyle,
  measure: ThermalTextMeasureFn,
): number {
  const clean = text.trim();
  if (!clean || maxWidth <= 0) return startSize;
  let size = startSize;
  while (size > minSize && measure(clean, size, style) > maxWidth) {
    size = Math.max(minSize, size * 0.94);
  }
  return Math.round(size * 100) / 100;
}

const SCALE_STEPS: readonly number[] = (() => {
  const out: number[] = [];
  for (let s = 1.0; s >= 0.4; s -= 0.04) out.push(Math.round(s * 1000) / 1000);
  for (let s = 0.36; s >= 0.14; s -= 0.03) out.push(Math.round(s * 1000) / 1000);
  return out;
})();

export function autoFitThermalTextLayout(params: AutoFitThermalTextParams): AutoFitThermalTextResult {
  const {
    safeQr, title, subtitleParagraphs, bodyWidth, bodyHeight,
    qrStart, qrMin, gap, codeStart, titleStart, subStart,
    codeMin, titleMin, subMin, hardMinFont, sectionGap, measure,
  } = params;
  const cleanTitle = title.trim();
  const absoluteFloor = Math.max(1, hardMinFont * 0.45);
  let best: AutoFitThermalTextResult | null = null;

  for (const s of SCALE_STEPS) {
    const shrinkT = s >= 0.96 ? 0 : Math.min(1, (0.96 - s) / 0.28);
    const qrSize = Math.round((qrStart - (qrStart - qrMin) * shrinkT) * 100) / 100;
    const textWidth = Math.max(1, bodyWidth - qrSize - gap);
    const floorNow = s >= 0.4 ? hardMinFont : absoluteFloor;
    const titleSize = Math.round(Math.max(floorNow, titleStart * s) * 100) / 100;
    const subSize = Math.round(Math.max(floorNow, subStart * s) * 100) / 100;
    const codeSize = fitSingleLineFontSize(safeQr, textWidth, Math.max(floorNow, codeStart * s), floorNow, 'mono-bold', measure);
    const lineHeight = s >= 0.86 ? 1.18 : s >= 0.72 ? 1.14 : 1.1;
    const sGap = Math.round(Math.max(sectionGap * 0.5, sectionGap * s) * 100) / 100;

    const qrLines = safeQr ? wrapTextWithoutEllipsis(safeQr, textWidth, (seg) => measure(seg, codeSize, 'mono-bold')) : [];
    const titleLines = cleanTitle ? wrapTextWithoutEllipsis(cleanTitle, textWidth, (seg) => measure(seg, titleSize, 'sans-bold')) : [];
    const subParaLines = subtitleParagraphs.map((para) =>
      wrapTextWithoutEllipsis(para, textWidth, (seg) => measure(seg, subSize, 'mono-semi')),
    );
    const subLines = subParaLines.flat();
    const paraGapH = Math.max(0, subParaLines.filter((l) => l.length > 0).length - 1) * (params.paragraphGap ?? 0);

    const qrH = qrLines.length * codeSize * lineHeight;
    const titleH = titleLines.length > 0 ? (qrH > 0 ? sGap : 0) + titleLines.length * titleSize * lineHeight : 0;
    const subH = subLines.length > 0 ? (qrH + titleH > 0 ? sGap : 0) + subLines.length * subSize * lineHeight + paraGapH : 0;
    const totalHeight = qrH + titleH + subH;
    const fits = totalHeight <= bodyHeight;
    const hitMinFloor = subSize < subMin || titleSize < titleMin || codeSize < codeMin;
    best = {
      qrSize, textWidth, codeSize, titleSize, subSize, lineHeight, sectionGap: sGap,
      qrLines, titleLines, subLines, totalHeight, fits, hitMinFloor,
    };
    if (fits) return best;
  }
  return best!;
}

export function computeThermalItemLayout(
  item: ThermalLabelItem,
  preset: ThermalLabelPreset,
  companyName = 'ALORA GARMENT',
): ComputedThermalItemLayout {
  const presetSpec = THERMAL_PRESET_SPECS[preset] ?? THERMAL_PRESET_SPECS['50x30'];
  const safeQr = normalizeQrPayload(item.qrCode);
  const subtitleParagraphs = resolveThermalSubtitleParagraphs(item);
  const innerWidthPt = (presetSpec.widthMm - presetSpec.padXmm * 2) * PT_PER_MM;
  const metaText = (item.metaRight ?? '').trim();
  const metaMaxW = innerWidthPt * 0.44;
  const metaRightPt = metaText
    ? fitSingleLineFontSize(metaText, metaMaxW, presetSpec.metaStartPt, presetSpec.metaMinPt, 'mono-bold', estimateThermalTextWidth)
    : presetSpec.metaStartPt;
  const metaRenderedPt = metaText ? Math.min(metaMaxW, estimateThermalTextWidth(metaText, metaRightPt, 'mono-bold')) : 0;
  const brandText = (companyName.trim() || 'ALORA GARMENT').toUpperCase();
  const brandMaxPt = Math.max(24, innerWidthPt - 16.5 - (metaRenderedPt > 0 ? metaRenderedPt + 3 : 0));
  const measureBrand: ThermalTextMeasureFn = (seg, sz) => estimateThermalTextWidth(seg, sz, 'sans-bold') * 1.18;
  const wordmarkPt = fitSingleLineFontSize(brandText, brandMaxPt, 6, preset === '40x30' ? 3.2 : 3.6, 'sans-bold', measureBrand);
  const brandLines = wrapTextWithoutEllipsis(brandText, brandMaxPt, (seg) => measureBrand(seg, wordmarkPt, 'sans-bold')).length;
  const headerReserveMm = Math.round(Math.max(presetSpec.headerReserveMm, Math.min(presetSpec.heightMm * 0.36, (Math.max(13.5, brandLines * wordmarkPt * 1.25) + 4) / PT_PER_MM)) * 100) / 100;
  const bodyHeightPt = (presetSpec.heightMm - presetSpec.padYmm * 2 - headerReserveMm) * PT_PER_MM * 0.9;

  const fit = autoFitThermalTextLayout({
    safeQr, title: item.title, subtitleParagraphs, bodyWidth: innerWidthPt * 0.95, bodyHeight: bodyHeightPt,
    qrStart: presetSpec.qrStartMm * PT_PER_MM, qrMin: presetSpec.qrMinMm * PT_PER_MM, gap: presetSpec.gapMm * PT_PER_MM,
    codeStart: presetSpec.codeStartPt, titleStart: presetSpec.titleStartPt, subStart: presetSpec.subStartPt,
    codeMin: presetSpec.codeMinPt, titleMin: presetSpec.titleMinPt, subMin: presetSpec.subMinPt,
    hardMinFont: 3.1, sectionGap: preset === '100x50' ? 2.4 : preset === '60x40' ? 1.8 : 1.3, paragraphGap: 0.4, measure: estimateThermalTextWidth,
  });

  const qrMm = Math.round((fit.qrSize / PT_PER_MM) * 100) / 100;
  return {
    safeQr, presetSpec, qrMm, qrPx: Math.max(32, Math.round(qrMm * CSS_PX_PER_MM)),
    metaRightPt, wordmarkPt, headerReserveMm, codePt: fit.codeSize, titlePt: fit.titleSize, subPt: fit.subSize,
    lineHeight: fit.lineHeight, sectionGapPt: fit.sectionGap, subtitleParagraphs,
    hitMinFloor: fit.hitMinFloor, showCompact40x30Note: preset === '40x30' && fit.hitMinFloor,
  };
}
