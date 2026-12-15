const ADLER_MOD = 65521;
const MAX_STORED_BLOCK = 65535;
const A4_W_PT = 595.28;
const A4_H_PT = 841.89;
const encoder = new TextEncoder();
const enc = (s: string): Uint8Array => encoder.encode(s);

export interface MonochromeRasterPage {
  widthPx: number;
  heightPx: number;
  widthMm: number;
  heightMm: number;
  bitPackedRows: Uint8Array;
}

export function mmToPt(mm: number): number {
  return (mm * 72) / 25.4;
}

export function wrapZlibStoredDeflate(raw: Uint8Array): Uint8Array {
  const blockCount = Math.max(1, Math.ceil(raw.length / MAX_STORED_BLOCK));
  const out = new Uint8Array(2 + blockCount * 5 + raw.length + 4);
  out[0] = 0x78;
  out[1] = 0x01;

  let pos = 2;
  let offset = 0;
  for (let b = 0; b < blockCount; b += 1) {
    const len = Math.min(MAX_STORED_BLOCK, raw.length - offset);
    const nlen = (~len) & 0xffff;
    out[pos++] = b === blockCount - 1 ? 0x01 : 0x00;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    if (len > 0) {
      out.set(raw.subarray(offset, offset + len), pos);
      pos += len;
      offset += len;
    }
  }

  let s1 = 1;
  let s2 = 0;
  for (let i = 0; i < raw.length; i += 1) {
    s1 = (s1 + raw[i]) % ADLER_MOD;
    s2 = (s2 + s1) % ADLER_MOD;
  }
  out[pos++] = (s2 >>> 8) & 0xff;
  out[pos++] = s2 & 0xff;
  out[pos++] = (s1 >>> 8) & 0xff;
  out[pos] = s1 & 0xff;
  return out;
}

interface PdfObjectEntry {
  id: number;
  parts: readonly Uint8Array[];
}

function assemblePdf14(objects: readonly PdfObjectEntry[], rootId: number): Uint8Array {
  const chunks: Uint8Array[] = [];
  let byteOffset = 0;
  const push = (b: Uint8Array): void => {
    chunks.push(b);
    byteOffset += b.length;
  };

  push(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const sorted = [...objects].sort((a, b) => a.id - b.id);
  const maxId = sorted.length > 0 ? sorted[sorted.length - 1].id : rootId;
  const offsets = new Array<number>(maxId + 1).fill(0);

  for (const obj of sorted) {
    offsets[obj.id] = byteOffset;
    push(enc(`${obj.id} 0 obj\n`));
    for (const part of obj.parts) push(part);
    push(enc('\nendobj\n'));
  }

  const xrefOffset = byteOffset;
  const xrefLines = [`xref\n0 ${maxId + 1}\n0000000000 65535 f \n`];
  for (let id = 1; id <= maxId; id += 1) {
    const off = offsets[id];
    xrefLines.push(`${String(off).padStart(10, '0')} 00000 ${off > 0 ? 'n' : 'f'} \n`);
  }
  push(enc(xrefLines.join('')));
  push(enc(`trailer\n<< /Size ${maxId + 1} /Root ${rootId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`));

  const result = new Uint8Array(byteOffset);
  let cursor = 0;
  for (const chunk of chunks) {
    result.set(chunk, cursor);
    cursor += chunk.length;
  }
  return result;
}

export function buildMonochromeRasterPdf(pages: readonly MonochromeRasterPage[]): Uint8Array {
  const objects: PdfObjectEntry[] = [];
  const pageIds: number[] = [];

  for (let i = 0; i < pages.length; i += 1) {
    const p = pages[i];
    const imgId = 3 + i * 3;
    const contentId = 4 + i * 3;
    const pageId = 5 + i * 3;
    pageIds.push(pageId);

    const wPt = mmToPt(p.widthMm).toFixed(2);
    const hPt = mmToPt(p.heightMm).toFixed(2);
    const compressed = wrapZlibStoredDeflate(p.bitPackedRows);
    const content = enc(`q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im0 Do\nQ\n`);

    objects.push(
      {
        id: imgId,
        parts: [
          enc(`<< /Type /XObject /Subtype /Image /Width ${p.widthPx} /Height ${p.heightPx} /ColorSpace /DeviceGray /BitsPerComponent 1 /Decode [0 1] /Filter /FlateDecode /Length ${compressed.length} >>\nstream\n`),
          compressed,
          enc('\nendstream'),
        ],
      },
      { id: contentId, parts: [enc(`<< /Length ${content.length} >>\nstream\n`), content, enc('endstream')] },
      { id: pageId, parts: [enc(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`)] },
    );
  }

  objects.push(
    { id: 1, parts: [enc('<< /Type /Catalog /Pages 2 0 R >>')] },
    { id: 2, parts: [enc(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`)] },
  );
  return assemblePdf14(objects, 1);
}

interface VectorTextLine {
  text: string;
  fontSize: number;
  bold: boolean;
  gapBefore: number;
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'SVG', 'BUTTON', 'NOSCRIPT']);
const BLOCK_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'P', 'LI', 'TR', 'TABLE', 'DIV', 'SECTION', 'HEADER', 'FOOTER']);

function sanitizePdfText(raw: string): string {
  return raw
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2022/g, '*')
    .replace(/\u2026/g, '...')
    .replace(/\u00a0/g, ' ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const escapePdf = (s: string): string => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

function wrapText(text: string, fontSize: number, usableW: number): string[] {
  const maxChars = Math.max(20, Math.floor(usableW / (fontSize * 0.54)));
  if (text.length <= maxChars) return [text];
  const out: string[] = [];
  let cur = '';
  for (const w of text.split(' ')) {
    if (w.length > maxChars) {
      if (cur) { out.push(cur); cur = ''; }
      for (let i = 0; i < w.length; i += maxChars) out.push(w.slice(i, i + maxChars));
      continue;
    }
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= maxChars) cur = next;
    else { if (cur) out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  return out.length > 0 ? out : [''];
}

function extractDomLines(rootEl: HTMLElement | null, title: string): VectorTextLine[] {
  const lines: VectorTextLine[] = [];
  const safeTitle = sanitizePdfText(title);
  if (safeTitle) lines.push({ text: safeTitle, fontSize: 13, bold: true, gapBefore: 0 });
  if (!rootEl) return lines;

  const visit = (el: Element): void => {
    const tag = el.tagName.toUpperCase();
    if (SKIP_TAGS.has(tag) || el.getAttribute('aria-hidden') === 'true' || el.classList?.contains('print:hidden')) return;
    if (tag === 'TR') {
      const cells = Array.from(el.children).filter((c) => c.tagName.toUpperCase() === 'TH' || c.tagName.toUpperCase() === 'TD');
      const joined = cells.map((c) => sanitizePdfText(c.textContent ?? '')).filter(Boolean).join(' | ');
      if (joined) {
        const isHdr = cells.some((c) => c.tagName.toUpperCase() === 'TH');
        lines.push({ text: joined, fontSize: 8.5, bold: isHdr, gapBefore: isHdr ? 4 : 1 });
      }
      return;
    }
    if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4') {
      const txt = sanitizePdfText(el.textContent ?? '');
      if (txt && txt !== safeTitle) lines.push({ text: txt, fontSize: tag <= 'H2' ? 11.5 : 10, bold: true, gapBefore: 6 });
      return;
    }
    const children = Array.from(el.children);
    if (!children.some((c) => BLOCK_TAGS.has(c.tagName.toUpperCase()))) {
      const txt = sanitizePdfText(el.textContent ?? '');
      if (txt && txt !== safeTitle) lines.push({ text: txt, fontSize: tag === 'FOOTER' ? 8 : 9, bold: false, gapBefore: tag === 'FOOTER' ? 6 : 2 });
      return;
    }
    for (const child of children) visit(child);
  };
  visit(rootEl);
  return lines;
}

export function buildA4DomVectorPdf(params: { title: string; rootEl: HTMLElement | null }): Uint8Array {
  const marginX = 36;
  const usableW = A4_W_PT - marginX * 2;
  const pageOps: string[][] = [[]];
  let cursorY = A4_H_PT - 40;

  for (const item of extractDomLines(params.rootEl, params.title)) {
    const lineH = item.fontSize * 1.38;
    cursorY -= item.gapBefore;
    for (const seg of wrapText(item.text, item.fontSize, usableW)) {
      if (cursorY - lineH < 42) {
        pageOps.push([]);
        cursorY = A4_H_PT - 40;
      }
      const f = item.bold ? '/F2' : '/F1';
      pageOps[pageOps.length - 1].push(`BT ${f} ${item.fontSize} Tf ${marginX.toFixed(2)} ${cursorY.toFixed(2)} Td (${escapePdf(seg)}) Tj ET`);
      cursorY -= lineH;
    }
  }

  const objects: PdfObjectEntry[] = [
    { id: 1, parts: [enc('<< /Type /Catalog /Pages 2 0 R >>')] },
    { id: 3, parts: [enc('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')] },
    { id: 4, parts: [enc('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')] },
  ];
  const pageIds: number[] = [];
  for (let p = 0; p < pageOps.length; p += 1) {
    const contentId = 5 + p * 2;
    const pageId = 6 + p * 2;
    pageIds.push(pageId);
    const footer = `BT /F1 8 Tf ${marginX.toFixed(2)} 22.00 Td (Halaman ${p + 1} / ${pageOps.length}) Tj ET`;
    const stream = enc(`${[...pageOps[p], footer].join('\n')}\n`);
    objects.push(
      { id: contentId, parts: [enc(`<< /Length ${stream.length} >>\nstream\n`), stream, enc('endstream')] },
      { id: pageId, parts: [enc(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W_PT.toFixed(2)} ${A4_H_PT.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`)] },
    );
  }
  objects.push({ id: 2, parts: [enc(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`)] });
  return assemblePdf14(objects, 1);
}
