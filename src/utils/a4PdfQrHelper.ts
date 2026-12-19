import { normalizeQrPayload } from './formatters';
import type { PdfVectorPage } from './pdfVectorDocumentWriter';
import { extractQrSvgForegroundPaths, type QrSvgPathEntry } from './thermalPdfShare';

export interface QrModuleRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface A4QrGraphic extends QrSvgPathEntry {
  displaySizePt: number;
}

export const THERMAL_PDF_DOWNLOADED_NOTICE =
  'File PDF stiker diunduh. Buka file PDF lalu pilih Cetak / Bagikan.';

const LIGHT_FILLS = new Set(['', 'none', 'transparent', '#fff', '#ffffff', 'white', 'rgb(255, 255, 255)']);
const EPS = 1e-6;
const HEADING_OR_TABLE_TAGS = new Set(['table', 'h1', 'h2', 'h3', 'h4']);

export function getClassTokens(el: Element | null | undefined): string[] {
  const raw = el?.getAttribute?.('class') ?? '';
  return raw ? raw.trim().split(/\s+/).filter(Boolean) : [];
}

export function isHiddenFromPrint(el: Element | null | undefined): boolean {
  if (!el) return false;
  const tokens = getClassTokens(el);
  return tokens.includes('sr-only') || tokens.includes('no-print');
}

export function isTwoColGridElement(el: Element | null | undefined): boolean {
  if (!el) return false;
  const tokens = getClassTokens(el);
  return tokens.includes('grid-cols-2') || tokens.includes('sm:grid-cols-2');
}

function someVisibleDescendant(root: Element, predicate: (el: Element) => boolean): boolean {
  const stack = Array.from(root.children ?? []);
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (isHiddenFromPrint(cur)) continue;
    if (predicate(cur)) return true;
    for (const child of Array.from(cur.children ?? [])) stack.push(child);
  }
  return false;
}

export function hasTwoColGridDescendant(el: Element): boolean {
  return someVisibleDescendant(el, isTwoColGridElement);
}

export function hasGridBlockerDescendant(el: Element): boolean {
  return someVisibleDescendant(
    el,
    (node) => node.tagName.toLowerCase() === 'table' || getClassTokens(node).includes('border-dashed'),
  );
}

export function hasBoxBlockerDescendant(el: Element): boolean {
  return someVisibleDescendant(
    el,
    (node) => HEADING_OR_TABLE_TAGS.has(node.tagName.toLowerCase()) || isTwoColGridElement(node),
  );
}

const NO_SPACE_AFTER_RE = /[\s([{\u2018\u201c/-]$/;
const NO_SPACE_BEFORE_RE = /^[\s)\]},.;:!?\u2019\u201d/]|^-(?!\d)/;

function pushVisibleChunk(chunk: string, state: { out: string[]; pendingSpace: boolean }): void {
  if (!chunk) return;
  if (
    state.pendingSpace &&
    state.out.length > 0 &&
    !NO_SPACE_BEFORE_RE.test(chunk) &&
    !NO_SPACE_AFTER_RE.test(state.out[state.out.length - 1])
  ) {
    state.out.push(' ');
  }
  state.pendingSpace = false;
  state.out.push(chunk);
}

function collectVisibleNodeText(el: Element, state: { out: string[]; pendingSpace: boolean }): void {
  const tag = el.tagName.toLowerCase();
  if (isHiddenFromPrint(el) || tag === 'svg') return;
  if (tag === 'br') { state.pendingSpace = state.out.length > 0; return; }
  const childNodes = el.childNodes;
  if (childNodes && childNodes.length > 0) {
    for (const node of Array.from(childNodes)) {
      if (node.nodeType === 3) {
        if (node.textContent) pushVisibleChunk(node.textContent, state);
      } else if (node.nodeType === 1) {
        const beforeLen = state.out.length;
        if (beforeLen > 0) state.pendingSpace = true;
        collectVisibleNodeText(node as Element, state);
        if (state.out.length > beforeLen) state.pendingSpace = true;
      }
    }
    return;
  }
  const children = Array.from(el.children ?? []);
  if (children.length === 0) { pushVisibleChunk(el.textContent ?? '', state); return; }
  for (const child of children) {
    const beforeLen = state.out.length;
    if (beforeLen > 0) state.pendingSpace = true;
    collectVisibleNodeText(child, state);
    if (state.out.length > beforeLen) state.pendingSpace = true;
  }
}

export function cleanVisibleText(el: Element | null | undefined): string {
  if (!el) return '';
  const state = { out: [] as string[], pendingSpace: false };
  collectVisibleNodeText(el, state);
  return state.out.join('').replace(/\s+/g, ' ').trim();
}

function subpathToRect(rawPts: ReadonlyArray<readonly [number, number]>): QrModuleRect | null {
  const pts: Array<readonly [number, number]> = [];
  for (const p of rawPts) {
    const prev = pts[pts.length - 1];
    if (!prev || Math.abs(prev[0] - p[0]) > EPS || Math.abs(prev[1] - p[1]) > EPS) pts.push(p);
  }
  if (pts.length > 1) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.abs(first[0] - last[0]) <= EPS && Math.abs(first[1] - last[1]) <= EPS) pts.pop();
  }
  if (pts.length !== 4) return null;
  for (let i = 0; i < 4; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    const horizontal = Math.abs(a[1] - b[1]) <= EPS;
    const vertical = Math.abs(a[0] - b[0]) <= EPS;
    if (!horizontal && !vertical) return null;
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const w = maxX - minX;
  const h = maxY - minY;
  return w > EPS && h > EPS ? { x: minX, y: minY, w, h } : null;
}

export function parseQrSvgRects(pathD: string): QrModuleRect[] {
  const tokens = pathD.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens || tokens.length === 0) return [];
  const rects: QrModuleRect[] = [];
  let idx = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let pts: Array<readonly [number, number]> = [];
  const isCmd = (t: string | undefined): boolean => Boolean(t && /^[a-zA-Z]$/.test(t));
  const readNum = (): number => Number(tokens[idx++]);
  const flush = (): void => {
    const rect = subpathToRect(pts);
    if (rect) rects.push(rect);
    pts = [];
  };

  while (idx < tokens.length) {
    if (isCmd(tokens[idx])) cmd = tokens[idx++];
    if (!cmd) return [];
    if (cmd === 'Z' || cmd === 'z') {
      flush();
      cx = sx;
      cy = sy;
      cmd = '';
    } else if (cmd === 'M' || cmd === 'm') {
      if (pts.length > 0) flush();
      const x = readNum();
      const y = readNum();
      if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
      cx = cmd === 'M' ? x : cx + x;
      cy = cmd === 'M' ? y : cy + y;
      sx = cx;
      sy = cy;
      pts = [[cx, cy]];
      cmd = cmd === 'M' ? 'L' : 'l';
    } else if (cmd === 'L' || cmd === 'l') {
      const x = readNum();
      const y = readNum();
      if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
      cx = cmd === 'L' ? x : cx + x;
      cy = cmd === 'L' ? y : cy + y;
      pts.push([cx, cy]);
    } else if (cmd === 'H' || cmd === 'h') {
      const x = readNum();
      if (!Number.isFinite(x)) return [];
      cx = cmd === 'H' ? x : cx + x;
      pts.push([cx, cy]);
    } else if (cmd === 'V' || cmd === 'v') {
      const y = readNum();
      if (!Number.isFinite(y)) return [];
      cy = cmd === 'V' ? y : cy + y;
      pts.push([cx, cy]);
    } else {
      return [];
    }
  }
  if (pts.length > 0) flush();
  return rects;
}

function readSquareViewBoxSize(svg: Element, widthPx: number, heightPx: number): number {
  const vb = svg.getAttribute?.('viewBox');
  if (vb) {
    const parts = vb.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
      return Math.abs(parts[2] - parts[3]) < 0.01 ? parts[2] : 0;
    }
    return 0;
  }
  if (widthPx > 0 && heightPx > 0 && Math.abs(widthPx - heightPx) < 0.01) return widthPx;
  return 0;
}

export function extractQrSvgGraphic(svg: Element | null | undefined): A4QrGraphic | null {
  if (!svg || svg.tagName.toLowerCase() !== 'svg' || isHiddenFromPrint(svg)) return null;
  if (getClassTokens(svg).includes('lucide')) return null;

  const widthPx = Number(svg.getAttribute?.('width') ?? '');
  const heightPx = Number(svg.getAttribute?.('height') ?? '');
  const safeW = Number.isFinite(widthPx) && widthPx > 0 ? widthPx : 0;
  const safeH = Number.isFinite(heightPx) && heightPx > 0 ? heightPx : 0;
  const viewBoxSize = readSquareViewBoxSize(svg, safeW, safeH);
  if (viewBoxSize <= 0) return null;

  const parentEl = svg.parentElement ?? null;
  const selfThermal = svg.getAttribute?.('data-thermal-qr-code') ?? '';
  const parentThermal = parentEl?.getAttribute?.('data-thermal-qr-code') ?? '';
  const hasDataQr = Boolean(
    selfThermal || parentThermal ||
    svg.getAttribute?.('data-qr-code') != null ||
    parentEl?.getAttribute?.('data-qr-code') != null ||
    svg.closest?.('[data-qr-code], [data-thermal-qr-code]'),
  );

  let chosenD = '';
  let resolvedViewBox = viewBoxSize;
  const thermalScope = selfThermal ? parentEl : parentThermal ? (parentEl?.parentElement ?? null) : null;
  if (thermalScope && typeof thermalScope.querySelectorAll === 'function') {
    const targetCode = normalizeQrPayload(selfThermal || parentThermal);
    const entry = targetCode ? extractQrSvgForegroundPaths(thermalScope).get(targetCode) : undefined;
    if (entry?.pathD) {
      chosenD = entry.pathD;
      resolvedViewBox = entry.viewBoxSize;
    }
  }

  let hasCrispEdges = (svg.getAttribute?.('shape-rendering') ?? '').toLowerCase() === 'crispedges';
  const paths = typeof svg.querySelectorAll === 'function' ? Array.from(svg.querySelectorAll('path')) : [];
  if (!chosenD) {
    for (const p of paths) {
      const fill = (p.getAttribute?.('fill') ?? '').trim().toLowerCase();
      const d = (p.getAttribute?.('d') ?? '').trim();
      if (!d || LIGHT_FILLS.has(fill)) continue;
      if ((p.getAttribute?.('shape-rendering') ?? '').toLowerCase() === 'crispedges') hasCrispEdges = true;
      if (d.length > chosenD.length) chosenD = d;
    }
  } else {
    hasCrispEdges = hasCrispEdges || paths.some((p) => (p.getAttribute?.('shape-rendering') ?? '').toLowerCase() === 'crispedges');
  }

  const isRoleImgLarge = (svg.getAttribute?.('role') ?? '') === 'img' && safeW >= 48 && safeH >= 48;
  if (!chosenD || (!hasDataQr && !hasCrispEdges && !isRoleImgLarge)) return null;

  const rects = parseQrSvgRects(chosenD);
  if (rects.length === 0) return null;
  if (rects.length === 1 && !hasDataQr && Math.abs(rects[0].w - resolvedViewBox) < 0.01 && Math.abs(rects[0].h - resolvedViewBox) < 0.01) {
    return null;
  }

  const px = safeW > 0 ? safeW : (safeH > 0 ? safeH : 48);
  return { viewBoxSize: resolvedViewBox, pathD: chosenD, displaySizePt: Math.round(px * 0.75 * 100) / 100 };
}

export function findQrGraphicsInElement(el: Element | null | undefined): A4QrGraphic[] {
  const found: A4QrGraphic[] = [];
  if (!el || isHiddenFromPrint(el)) return found;
  const visit = (node: Element): void => {
    if (isHiddenFromPrint(node)) return;
    if (node.tagName.toLowerCase() === 'svg') {
      const qr = extractQrSvgGraphic(node);
      if (qr) found.push(qr);
      return;
    }
    for (const child of Array.from(node.children ?? [])) visit(child);
  };
  visit(el);
  return found;
}

export function drawQrGraphic(
  page: PdfVectorPage,
  qr: A4QrGraphic,
  x: number,
  y: number,
  sizePt: number,
): boolean {
  const rects = parseQrSvgRects(qr.pathD);
  if (rects.length === 0 || qr.viewBoxSize <= 0 || sizePt <= 0) return false;
  const quiet = Math.min(2, sizePt * 0.05);
  const inner = Math.max(4, sizePt - quiet * 2);
  const scale = inner / qr.viewBoxSize;
  const seamPad = 0.01;
  page.rectFillStroke(x, y, sizePt, sizePt, { fill: '#FFFFFF' });
  for (const r of rects) {
    page.rectFillStroke(
      x + quiet + r.x * scale,
      y + quiet + r.y * scale,
      r.w * scale + seamPad,
      r.h * scale + seamPad,
      { fill: '#000000' },
    );
  }
  return true;
}

const joinPair = (parts: string[]): string =>
  (parts.length === 2 && parts[0].endsWith(':') ? `${parts[0]} ${parts[1]}` : parts.join(' : '));

export function collectBoxLines(el: Element): string[] {
  if (isHiddenFromPrint(el) || el.tagName.toLowerCase() === 'svg') return [];
  const lines: string[] = [];
  const elCls = el.getAttribute('class') ?? '';
  const children = Array.from(el.children ?? []).filter((c) => !isHiddenFromPrint(c) && c.tagName.toLowerCase() !== 'svg');
  if (children.length === 0) { const t = cleanVisibleText(el); if (t) lines.push(t); return lines; }
  if (elCls.includes('justify-between') && children.length === 2 && !el.querySelector?.('table')) {
    const parts = children.map((c) => cleanVisibleText(c)).filter(Boolean);
    if (parts.length === 2) { lines.push(joinPair(parts)); return lines; }
  }
  for (const child of children) {
    const cls = child.getAttribute('class') ?? '';
    const childKids = Array.from(child.children ?? []);
    if (cls.includes('justify-between') && childKids.length >= 2) {
      const parts = childKids.map((c) => cleanVisibleText(c)).filter(Boolean);
      if (parts.length >= 2) { lines.push(joinPair(parts)); continue; }
    }
    if (!child.querySelector?.('table') && !hasTwoColGridDescendant(child) && childKids.length > 0 && !cls.includes('flex')) {
      lines.push(...collectBoxLines(child));
    } else {
      const t = cleanVisibleText(child);
      if (t) lines.push(t);
    }
  }
  return lines;
}

export function drawStandaloneQrBlock(
  getPage: () => PdfVectorPage,
  qr: A4QrGraphic,
  captionLines: readonly string[],
  marginX: number,
  contentW: number,
  ensureSpace: (neededH: number) => void,
  getY: () => number,
): number {
  const qrSize = Math.min(64, Math.max(32, qr.displaySizePt));
  const textH = captionLines.length * 10;
  const boxH = Math.max(qrSize, textH) + 12;
  ensureSpace(boxH);
  const page = getPage();
  const drawY = getY();
  if (captionLines.length > 0) {
    page.rectFillStroke(marginX, drawY, contentW, boxH, { fill: '#FFFFFF', stroke: '#14171A', lineWidth: 0.6, radius: 3 });
  }
  const qrX = marginX + (captionLines.length > 0 ? 8 : 0);
  const qrY = drawY + (boxH - qrSize) / 2;
  drawQrGraphic(page, qr, qrX, qrY, qrSize);
  const textStartY = drawY + (boxH - textH) / 2 + 8;
  captionLines.forEach((ln, idx) => {
    page.text(ln, qrX + qrSize + 10, textStartY + idx * 10, { size: 7.4, color: '#14171A' });
  });
  return drawY + boxH + 6;
}
