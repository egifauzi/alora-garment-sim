import {
  A4_LANDSCAPE_H,
  A4_LANDSCAPE_W,
  PdfVectorPage,
  buildVectorPdf14,
  estimatePdfTextWidth,
  normalizePdfAscii,
} from './pdfVectorDocumentWriter';

export const A4_PORTRAIT_W = 595.28;
export const A4_PORTRAIT_H = 841.89;

export type A4PdfOrientation = 'portrait' | 'landscape';
export type A4PdfShareResult = 'shared' | 'downloaded' | 'cancelled' | 'error';
export interface A4SignatureColumn { roleTitle: string; personName?: string; }
export interface A4TableCell { text: string; colSpan?: number; align?: 'left' | 'right'; }

export type A4PdfBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'paragraph'; text: string; boxed?: boolean; bold?: boolean }
  | { kind: 'keyValueGrid'; leftLines: string[]; rightLines: string[] }
  | { kind: 'table'; headers: string[]; rows: A4TableCell[][]; footerRows?: A4TableCell[][]; rightAlignCols?: number[] };

export interface A4PdfDocumentMeta {
  companyName: string;
  address?: string;
  phone?: string;
  documentTitle: string;
  documentCode?: string;
  subtitle?: string;
  printedAtLabel: string;
  orientation?: A4PdfOrientation;
  signatures?: readonly A4SignatureColumn[];
}

export interface A4PdfDocumentSpec extends A4PdfDocumentMeta {
  blocks: readonly A4PdfBlock[];
}

export const A4_SHARE_STATUS_MESSAGES = {
  shared: 'Dokumen PDF siap dibagikan untuk cetak.',
  downloaded: 'Dokumen PDF diunduh. Buka file unduhan untuk mencetak atau membagikan.',
  error: 'Gagal menyiapkan dokumen PDF. Silakan coba lagi atau buka halaman di Safari.',
} as const;

function sanitizeFileBase(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'alora-dokumen-a4';
}

function wrapLineList(text: string, maxWidth: number, size: number, bold = false): string[] {
  const words = normalizePdfAscii(text).trim().split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (estimatePdfTextWidth(cand, size, bold) <= maxWidth) cur = cand;
    else { if (cur) lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawA4Header(page: PdfVectorPage, meta: A4PdfDocumentMeta, marginX: number, contentW: number, isFirst: boolean): number {
  const company = (meta.companyName || 'ALORA GARMENT').trim().toUpperCase();
  if (!isFirst) {
    page.text(`${company} - ${meta.documentTitle}${meta.documentCode ? ` (${meta.documentCode})` : ''}`, marginX, 26, {
      size: 7.5, bold: true, color: '#0B1D3A', maxWidth: contentW,
    });
    page.line(marginX, 32, marginX + contentW, 32, { stroke: '#C8C1B2', lineWidth: 0.7 });
    return 44;
  }

  const leftW = contentW * 0.5;
  const rightW = contentW * 0.48;
  page.text(company, marginX, 36, { size: 11.5, bold: true, color: '#0B1D3A', maxWidth: leftW });
  let leftY = 48;
  if (meta.address?.trim()) {
    leftY = page.wrappedText(meta.address.trim(), marginX, leftY, leftW, { size: 7.6, color: '#334155', lineHeight: 9.8, maxLines: 2 });
  }
  if (meta.phone?.trim()) {
    page.text(`Telp: ${meta.phone.trim()}`, marginX, leftY, { size: 7.6, color: '#334155', maxWidth: leftW });
    leftY += 10;
  }

  const rx = marginX + contentW;
  page.text(meta.documentTitle.toUpperCase(), rx, 36, { size: 9.8, bold: true, color: '#0B1D3A', align: 'right', maxWidth: rightW });
  let rightY = 47;
  if (meta.documentCode?.trim()) {
    page.text(meta.documentCode.trim(), rx, rightY, { size: 8.2, bold: true, color: '#7A5326', align: 'right', maxWidth: rightW });
    rightY += 10.5;
  }
  page.text(`Tgl Cetak: ${meta.printedAtLabel} WIB`, rx, rightY, { size: 7.5, color: '#334155', align: 'right', maxWidth: rightW });
  rightY += 10;
  if (meta.subtitle?.trim()) {
    rightY = page.wrappedText(meta.subtitle.trim(), rx, rightY, rightW, { size: 7.5, color: '#334155', align: 'right', lineHeight: 9.6, maxLines: 2 });
  }

  const ruleY = Math.max(leftY, rightY, 64) + 3;
  page.line(marginX, ruleY, marginX + contentW, ruleY, { stroke: '#0B1D3A', lineWidth: 1.3 });
  return ruleY + 13;
}

function computeTableColWidths(headers: string[], rows: A4TableCell[][], contentW: number): number[] {
  const weights = headers.map((h, idx) => {
    let maxW = Math.max(24, estimatePdfTextWidth(h, 7.3, true) + 12);
    for (const r of rows.slice(0, 30)) {
      const cell = r[idx];
      if (cell && (cell.colSpan ?? 1) === 1) {
        maxW = Math.max(maxW, Math.min(180, estimatePdfTextWidth(cell.text, 7.1, false) + 10));
      }
    }
    return maxW;
  });
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  return weights.map((w) => (w / sum) * contentW);
}

export function buildA4DocumentPdf(spec: A4PdfDocumentSpec): Uint8Array {
  const isLandscape = spec.orientation === 'landscape';
  const pageW = isLandscape ? A4_LANDSCAPE_W : A4_PORTRAIT_W;
  const pageH = isLandscape ? A4_LANDSCAPE_H : A4_PORTRAIT_H;
  const marginX = 34;
  const contentW = pageW - marginX * 2;
  const maxY = pageH - 40;

  const pages: PdfVectorPage[] = [];
  let page = new PdfVectorPage(pageW, pageH);
  pages.push(page);
  let y = drawA4Header(page, spec, marginX, contentW, true);

  const nextPage = (): void => {
    page = new PdfVectorPage(pageW, pageH);
    pages.push(page);
    y = drawA4Header(page, spec, marginX, contentW, false);
  };
  const ensureSpace = (neededH: number): void => {
    if (y + neededH > maxY && y > 60) nextPage();
  };

  for (const block of spec.blocks) {
    if (block.kind === 'heading') {
      ensureSpace(22);
      page.text(block.text, marginX, y + 8, { size: 8.8, bold: true, color: '#0B1D3A', maxWidth: contentW });
      page.line(marginX, y + 12, marginX + contentW, y + 12, { stroke: '#C8C1B2', lineWidth: 0.6 });
      y += 20;
    } else if (block.kind === 'paragraph') {
      const pad = block.boxed ? 8 : 0;
      const lines = block.text.split('\n').flatMap((ln) => wrapLineList(ln, contentW - pad * 2, 7.6, Boolean(block.bold)));
      if (lines.length === 0) continue;
      let cursor = 0;
      while (cursor < lines.length) {
        const topPad = block.boxed ? 11 : 8;
        if (y + topPad + 10.2 > maxY) { nextPage(); continue; }
        const availLines = Math.max(1, Math.floor((maxY - y - topPad - 4) / 10.2));
        const chunk = lines.slice(cursor, cursor + availLines);
        const boxH = chunk.length * 10.2 + (block.boxed ? 11 : 4);
        if (block.boxed) page.rectFillStroke(marginX, y, contentW, boxH, { fill: '#F5F3EC', stroke: '#0B1D3A', lineWidth: 0.6, radius: 3 });
        chunk.forEach((ln, idx) => page.text(ln, marginX + pad, y + topPad + idx * 10.2, { size: 7.6, bold: Boolean(block.bold), color: '#14171A' }));
        y += boxH + 6;
        cursor += chunk.length;
        if (cursor < lines.length) nextPage();
      }
    } else if (block.kind === 'keyValueGrid') {
      const halfW = contentW / 2 - 12;
      const leftWrapped = block.leftLines.flatMap((ln) => wrapLineList(ln, halfW, 7.4, false));
      const rightWrapped = block.rightLines.flatMap((ln) => wrapLineList(ln, halfW, 7.4, false));
      const boxH = Math.max(1, leftWrapped.length, rightWrapped.length) * 10.4 + 12;
      ensureSpace(boxH);
      page.rectFillStroke(marginX, y, contentW, boxH, { fill: '#FFFFFF', stroke: '#14171A', lineWidth: 0.7, radius: 3 });
      leftWrapped.forEach((ln, i) => page.text(ln, marginX + 8, y + 12 + i * 10.4, { size: 7.4, color: '#14171A' }));
      rightWrapped.forEach((ln, i) => page.text(ln, marginX + contentW - 8, y + 12 + i * 10.4, { size: 7.4, color: '#14171A', align: 'right' }));
      y += boxH + 8;
    } else if (block.kind === 'table') {
      const colWidths = computeTableColWidths(block.headers, block.rows, contentW);
      const rightSet = new Set(block.rightAlignCols ?? []);
      const drawTableHeader = (): void => {
        const headerWrapped = block.headers.map((h, i) => wrapLineList(h, Math.max(18, colWidths[i] - 8), 7.2, true));
        const hh = Math.max(1, ...headerWrapped.map((l) => l.length)) * 9.5 + 8;
        ensureSpace(hh + 18);
        let cx = marginX;
        block.headers.forEach((_, idx) => {
          const cw = colWidths[idx];
          const alignRight = rightSet.has(idx);
          page.rectFillStroke(cx, y, cw, hh, { fill: '#F5F3EC', stroke: '#14171A', lineWidth: 0.6 });
          headerWrapped[idx].forEach((ln, li) => page.text(ln, alignRight ? cx + cw - 4 : cx + 4, y + 10.5 + li * 9.5, {
            size: 7.2, bold: true, color: '#0B1D3A', align: alignRight ? 'right' : 'left',
          }));
          cx += cw;
        });
        y += hh;
      };
      const drawRows = (rowList: A4TableCell[][], isFooter: boolean): void => {
        for (const row of rowList) {
          let colIdx = 0;
          const prepared = row.map((cell) => {
            const span = Math.max(1, Math.min(colWidths.length - colIdx, cell.colSpan ?? 1));
            const spanW = colWidths.slice(colIdx, colIdx + span).reduce((a, b) => a + b, 0);
            const isRight = cell.align === 'right' || (span === 1 && rightSet.has(colIdx));
            const wrapped = wrapLineList(cell.text || '-', Math.max(18, spanW - 8), 7.1, isFooter);
            colIdx += span;
            return { spanW, isRight, wrapped: wrapped.length > 0 ? wrapped : [' '] };
          });
          const rh = Math.max(1, ...prepared.map((p) => p.wrapped.length)) * 9.4 + 7;
          if (y + rh > maxY && y > 60) { nextPage(); if (!isFooter) drawTableHeader(); }
          let cx = marginX;
          for (const cell of prepared) {
            page.rectFillStroke(cx, y, cell.spanW, rh, { fill: isFooter ? '#F5F3EC' : '#FFFFFF', stroke: '#14171A', lineWidth: 0.5 });
            cell.wrapped.forEach((ln, li) => page.text(ln, cell.isRight ? cx + cell.spanW - 4 : cx + 4, y + 10 + li * 9.4, {
              size: 7.1, bold: isFooter, color: '#14171A', align: cell.isRight ? 'right' : 'left',
            }));
            cx += cell.spanW;
          }
          y += rh;
        }
      };
      drawTableHeader();
      drawRows(block.rows, false);
      if (block.footerRows?.length) drawRows(block.footerRows, true);
      y += 8;
    }
  }

  const signatures = spec.signatures ?? [];
  if (signatures.length > 0) {
    ensureSpace(64);
    const sigY = y + 10;
    const gap = 14;
    const sigW = (contentW - gap * (signatures.length - 1)) / signatures.length;
    signatures.forEach((sig, idx) => {
      const sx = marginX + idx * (sigW + gap);
      const center = sx + sigW / 2;
      page.text(sig.roleTitle, center, sigY + 8, { size: 7.4, color: '#334155', align: 'center', maxWidth: sigW });
      page.line(sx + 8, sigY + 46, sx + sigW - 8, sigY + 46, { stroke: '#14171A', lineWidth: 0.7 });
      page.text(sig.personName?.trim() || '( ................................. )', center, sigY + 56, {
        size: 7.5, bold: true, color: '#14171A', align: 'center', maxWidth: sigW,
      });
    });
  }

  const footerCompany = (spec.companyName || 'Alora Garment').trim();
  pages.forEach((p, idx) => {
    p.line(marginX, pageH - 28, marginX + contentW, pageH - 28, { stroke: '#DFDAD0', lineWidth: 0.5 });
    p.text(`${footerCompany} - Dokumen A4 Resmi`, marginX, pageH - 18, { size: 6.8, color: '#526071' });
    p.text(`Halaman ${idx + 1} / ${pages.length}`, marginX + contentW, pageH - 18, { size: 6.8, color: '#526071', align: 'right' });
  });

  return buildVectorPdf14(pages, `${spec.companyName} - ${spec.documentTitle}`);
}

const cleanText = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const joinPair = (parts: string[]): string => (parts.length === 2 && parts[0].endsWith(':') ? `${parts[0]} ${parts[1]}` : parts.join(' : '));

function extractTableBlock(tableEl: HTMLTableElement): Extract<A4PdfBlock, { kind: 'table' }> {
  const headerCells = Array.from(tableEl.querySelectorAll('thead tr th, thead tr td'));
  const bodyRowsEls = Array.from(tableEl.querySelectorAll('tbody tr'));
  const footRowsEls = Array.from(tableEl.querySelectorAll('tfoot tr'));
  const headers = headerCells.length > 0
    ? headerCells.map((c) => cleanText(c))
    : Array.from(bodyRowsEls[0]?.children ?? []).map((_, idx) => `Kolom ${idx + 1}`);
  const rightAlignCols: number[] = [];
  headerCells.forEach((th, idx) => {
    if ((th.getAttribute('class') ?? '').includes('text-right')) rightAlignCols.push(idx);
  });
  const parseRows = (trEls: Element[]): A4TableCell[][] =>
    trEls.map((tr) =>
      Array.from(tr.children).map((td) => {
        const cls = td.getAttribute('class') ?? '';
        const colSpan = Number(td.getAttribute('colspan') ?? td.getAttribute('colSpan') ?? '1');
        return { text: cleanText(td), colSpan: Number.isFinite(colSpan) && colSpan > 1 ? colSpan : undefined, align: cls.includes('text-right') ? 'right' : 'left' };
      }),
    );
  return {
    kind: 'table',
    headers,
    rows: parseRows(bodyRowsEls),
    footerRows: footRowsEls.length > 0 ? parseRows(footRowsEls) : undefined,
    rightAlignCols,
  };
}

function collectBoxLines(el: Element): string[] {
  const lines: string[] = [];
  const elCls = el.getAttribute('class') ?? '';
  const children = Array.from(el.children);
  if (children.length === 0) { const t = cleanText(el); if (t) lines.push(t); return lines; }
  if (elCls.includes('justify-between') && children.length === 2 && !el.querySelector('table')) {
    const parts = children.map((c) => cleanText(c)).filter(Boolean);
    if (parts.length > 0) { lines.push(joinPair(parts)); return lines; }
  }
  for (const child of children) {
    if (child.tagName === 'SVG') continue;
    const cls = child.getAttribute('class') ?? '';
    if (cls.includes('justify-between') && child.children.length >= 2) {
      const parts = Array.from(child.children).map((c) => cleanText(c)).filter(Boolean);
      if (parts.length > 0) lines.push(joinPair(parts));
    } else if (!child.querySelector('table, .grid-cols-2') && child.children.length > 0 && !cls.includes('flex')) {
      lines.push(...collectBoxLines(child));
    } else {
      const t = cleanText(child);
      if (t) lines.push(t);
    }
  }
  return lines;
}

export function extractA4PdfSpecFromContainer(sheetEl: HTMLElement | null, meta: A4PdfDocumentMeta): A4PdfDocumentSpec {
  const blocks: A4PdfBlock[] = [];
  const bodyEl = sheetEl?.querySelector<HTMLElement>('[data-a4-pdf-body="true"]') ?? sheetEl;
  const walk = (el: Element): void => {
    const tag = el.tagName;
    const cls = el.getAttribute('class') ?? '';
    if (tag === 'SVG' || tag === 'CAPTION' || cls.includes('sr-only')) return;
    if (tag === 'TABLE') { blocks.push(extractTableBlock(el as HTMLTableElement)); return; }
    if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4') {
      const txt = cleanText(el); if (txt) blocks.push({ kind: 'heading', text: txt }); return;
    }
    if (cls.split(/\s+/).includes('grid-cols-2') && el.children.length === 2 && !el.querySelector('table, .border-dashed')) {
      const [leftEl, rightEl] = Array.from(el.children);
      blocks.push({ kind: 'keyValueGrid', leftLines: collectBoxLines(leftEl), rightLines: collectBoxLines(rightEl) });
      return;
    }
    if (cls.includes('border') && !el.querySelector('table, h1, h2, h3, h4, .grid-cols-2')) {
      const lines = collectBoxLines(el);
      if (lines.length > 0) blocks.push({ kind: 'paragraph', text: lines.join('\n'), boxed: true });
      return;
    }
    if (el.children.length === 0 || tag === 'P' || tag === 'LI') {
      const txt = cleanText(el); if (txt) blocks.push({ kind: 'paragraph', text: txt }); return;
    }
    for (const child of Array.from(el.children)) walk(child);
  };
  if (bodyEl) walk(bodyEl);
  if (blocks.length === 0) blocks.push({ kind: 'paragraph', text: meta.subtitle?.trim() || meta.documentTitle, boxed: true });
  return { ...meta, blocks };
}

export function buildA4PdfFileFromSpec(spec: A4PdfDocumentSpec, fileBaseName?: string): File | null {
  if (typeof File === 'undefined') return null;
  const bytes = buildA4DocumentPdf(spec).slice();
  const base = sanitizeFileBase(fileBaseName ?? `${spec.companyName}-${spec.documentCode || spec.documentTitle}`);
  return new File([bytes], `${base}.pdf`, { type: 'application/pdf' });
}

export function triggerA4PdfDownload(file: File): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
  try {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  } catch { return false; }
}

export async function shareA4PdfWithGesture(
  fileOrBuilder: File | (() => File | null),
  title: string,
): Promise<A4PdfShareResult> {
  let file: File | null = null;
  try { file = typeof fileOrBuilder === 'function' ? fileOrBuilder() : fileOrBuilder; } catch { return 'error'; }
  if (!file) return 'error';

  const nav = typeof navigator !== 'undefined'
    ? (navigator as Navigator & { share?: (d: ShareData) => Promise<void>; canShare?: (d?: ShareData) => boolean })
    : undefined;
  let canShareFiles = false;
  if (nav && typeof nav.share === 'function') {
    try { canShareFiles = typeof nav.canShare === 'function' ? nav.canShare({ files: [file] }) === true : true; } catch { canShareFiles = false; }
  }
  if (canShareFiles && nav && typeof nav.share === 'function') {
    try {
      await nav.share({ files: [file], title });
      return 'shared';
    } catch (err: unknown) {
      const name = typeof err === 'object' && err !== null && 'name' in err ? String((err as { name?: unknown }).name ?? '') : '';
      if (name === 'AbortError') return 'cancelled';
    }
  }
  return triggerA4PdfDownload(file) ? 'downloaded' : 'error';
}
