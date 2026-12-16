export const A4_LANDSCAPE_W = 841.89;
export const A4_LANDSCAPE_H = 595.28;

const KAPPA = 0.55228475;
const encoder = new TextEncoder();
const enc = (s: string): Uint8Array => encoder.encode(s);
const fmt = (v: number): string => Number(v.toFixed(2)).toString();

export interface StrokeStyle { stroke?: string; lineWidth?: number; dash?: readonly number[]; }
export interface RectStyle extends StrokeStyle { fill?: string; radius?: number; }
export interface ArrowStyle extends StrokeStyle { arrowSize?: number; }
export interface TextStyle { size?: number; bold?: boolean; color?: string; align?: 'left' | 'center' | 'right'; maxWidth?: number; }
export interface WrappedTextStyle extends Omit<TextStyle, 'maxWidth'> { lineHeight?: number; maxLines?: number; }

export function normalizePdfAscii(raw: string): string {
  return raw.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2014\u2013]/g, '-')
    .replace(/\u2022/g, '|').replace(/\u2192/g, '->').replace(/\u2190/g, '<-').replace(/\u2194/g, '<->')
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ');
}

export function escapePdfString(raw: string): string {
  return normalizePdfAscii(raw).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function hexToRgb(hex: string): string {
  const h = hex.replace(/^#/, '');
  const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
  const n = Number.parseInt(full, 16);
  if (!Number.isFinite(n)) return '0 0 0';
  return `${(((n >> 16) & 255) / 255).toFixed(3)} ${(((n >> 8) & 255) / 255).toFixed(3)} ${((n & 255) / 255).toFixed(3)}`;
}

export function estimatePdfTextWidth(text: string, size: number, bold = false): number {
  const clean = normalizePdfAscii(text);
  let units = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === ' ') units += 0.28;
    else if ('ilI1.,:;\'|!tfrj()[]'.includes(ch)) units += 0.29;
    else if ('WMmw@%&'.includes(ch)) units += 0.82;
    else if (ch >= 'A' && ch <= 'Z') units += 0.66;
    else units += 0.54;
  }
  return units * size * (bold ? 1.05 : 1);
}

function truncateToWidth(text: string, size: number, bold: boolean, maxWidth: number): string {
  const clean = normalizePdfAscii(text).trim();
  if (estimatePdfTextWidth(clean, size, bold) <= maxWidth) return clean;
  let end = clean.length;
  while (end > 1 && estimatePdfTextWidth(`${clean.slice(0, end)}...`, size, bold) > maxWidth) end -= 1;
  return `${clean.slice(0, end).trimEnd()}...`;
}

export class PdfVectorPage {
  readonly width: number;
  readonly height: number;
  private readonly ops: string[] = [];

  constructor(width = A4_LANDSCAPE_W, height = A4_LANDSCAPE_H) {
    this.width = width;
    this.height = height;
  }

  private py(y: number): number { return this.height - y; }

  private strokeCmd(opts?: StrokeStyle): string {
    const parts = ['1 J 1 j'];
    if (opts?.stroke) parts.push(`${hexToRgb(opts.stroke)} RG`);
    if (opts?.lineWidth !== undefined) parts.push(`${fmt(opts.lineWidth)} w`);
    if (opts?.dash?.length) parts.push(`[${opts.dash.map(fmt).join(' ')}] 0 d`);
    return parts.join(' ');
  }

  rectFillStroke(x: number, y: number, w: number, h: number, opts: RectStyle = {}): void {
    const { fill, stroke, radius = 0 } = opts;
    if (!fill && !stroke) return;
    const by = this.height - y - h;
    const ty = this.height - y;
    const cmd = ['q'];
    if (fill) cmd.push(`${hexToRgb(fill)} rg`);
    if (stroke) cmd.push(this.strokeCmd(opts));
    if (radius > 0) {
      const r = Math.min(radius, w / 2, h / 2);
      const k = r * KAPPA;
      cmd.push(
        `${fmt(x + r)} ${fmt(by)} m ${fmt(x + w - r)} ${fmt(by)} l`,
        `${fmt(x + w - r + k)} ${fmt(by)} ${fmt(x + w)} ${fmt(by + r - k)} ${fmt(x + w)} ${fmt(by + r)} c ${fmt(x + w)} ${fmt(ty - r)} l`,
        `${fmt(x + w)} ${fmt(ty - r + k)} ${fmt(x + w - r + k)} ${fmt(ty)} ${fmt(x + w - r)} ${fmt(ty)} c ${fmt(x + r)} ${fmt(ty)} l`,
        `${fmt(x + r - k)} ${fmt(ty)} ${fmt(x)} ${fmt(ty - r + k)} ${fmt(x)} ${fmt(ty - r)} c ${fmt(x)} ${fmt(by + r)} l`,
        `${fmt(x)} ${fmt(by + r - k)} ${fmt(x + r - k)} ${fmt(by)} ${fmt(x + r)} ${fmt(by)} c h`,
      );
    } else {
      cmd.push(`${fmt(x)} ${fmt(by)} ${fmt(w)} ${fmt(h)} re`);
    }
    cmd.push(fill && stroke ? 'B' : fill ? 'f' : 'S', 'Q');
    this.ops.push(cmd.join(' '));
  }

  line(x1: number, y1: number, x2: number, y2: number, opts: StrokeStyle = {}): void {
    const stroke = opts.stroke ?? '#0B1D3A';
    this.ops.push(`q ${this.strokeCmd({ ...opts, stroke })} ${fmt(x1)} ${fmt(this.py(y1))} m ${fmt(x2)} ${fmt(this.py(y2))} l S Q`);
  }

  cubicCurve(x1: number, y1: number, cx1: number, cy1: number, cx2: number, cy2: number, x2: number, y2: number, opts: StrokeStyle = {}): void {
    const stroke = opts.stroke ?? '#526071';
    this.ops.push(`q ${this.strokeCmd({ ...opts, stroke })} ${fmt(x1)} ${fmt(this.py(y1))} m ${fmt(cx1)} ${fmt(this.py(cy1))} ${fmt(cx2)} ${fmt(this.py(cy2))} ${fmt(x2)} ${fmt(this.py(y2))} c S Q`);
  }

  polylineArrow(points: ReadonlyArray<readonly [number, number]>, opts: ArrowStyle = {}): void {
    if (points.length < 2) return;
    const stroke = opts.stroke ?? '#0B1D3A';
    const arrowSize = opts.arrowSize ?? 4.6;
    const pts = points.map(([x, y]) => [x, this.py(y)] as const);
    const last = pts.length - 1;
    let prev = last - 1;
    while (prev > 0 && Math.hypot(pts[last][0] - pts[prev][0], pts[last][1] - pts[prev][1]) < 0.01) prev -= 1;
    const [tx, ty] = pts[last];
    const [px, py] = pts[prev];
    const dist = Math.hypot(tx - px, ty - py) || 1;
    const ux = (tx - px) / dist;
    const uy = (ty - py) / dist;
    const trim = Math.min(arrowSize * 0.6, dist * 0.45);
    const segs = [`${fmt(pts[0][0])} ${fmt(pts[0][1])} m`];
    for (let i = 1; i < last; i += 1) segs.push(`${fmt(pts[i][0])} ${fmt(pts[i][1])} l`);
    segs.push(`${fmt(tx - ux * trim)} ${fmt(ty - uy * trim)} l S`);
    this.ops.push(`q ${this.strokeCmd({ ...opts, stroke })} ${segs.join(' ')} Q`);
    const hw = arrowSize * 0.46;
    const bx = tx - ux * arrowSize;
    const by = ty - uy * arrowSize;
    this.ops.push(`q ${hexToRgb(stroke)} rg ${fmt(tx)} ${fmt(ty)} m ${fmt(bx - uy * hw)} ${fmt(by + ux * hw)} l ${fmt(bx + uy * hw)} ${fmt(by - ux * hw)} l h f Q`);
  }

  circle(cx: number, cy: number, r: number, opts: Omit<RectStyle, 'radius'> = {}): void {
    const { fill, stroke } = opts;
    if (!fill && !stroke) return;
    const pcy = this.py(cy);
    const k = r * KAPPA;
    const cmd = ['q'];
    if (fill) cmd.push(`${hexToRgb(fill)} rg`);
    if (stroke) cmd.push(this.strokeCmd(opts));
    cmd.push(
      `${fmt(cx + r)} ${fmt(pcy)} m ${fmt(cx + r)} ${fmt(pcy + k)} ${fmt(cx + k)} ${fmt(pcy + r)} ${fmt(cx)} ${fmt(pcy + r)} c`,
      `${fmt(cx - k)} ${fmt(pcy + r)} ${fmt(cx - r)} ${fmt(pcy + k)} ${fmt(cx - r)} ${fmt(pcy)} c`,
      `${fmt(cx - r)} ${fmt(pcy - k)} ${fmt(cx - k)} ${fmt(pcy - r)} ${fmt(cx)} ${fmt(pcy - r)} c`,
      `${fmt(cx + k)} ${fmt(pcy - r)} ${fmt(cx + r)} ${fmt(pcy - k)} ${fmt(cx + r)} ${fmt(pcy)} c h`,
      fill && stroke ? 'B' : fill ? 'f' : 'S', 'Q',
    );
    this.ops.push(cmd.join(' '));
  }

  text(str: string, x: number, y: number, opts: TextStyle = {}): void {
    const size = opts.size ?? 9;
    const bold = opts.bold ?? false;
    const fitted = opts.maxWidth !== undefined ? truncateToWidth(str, size, bold, opts.maxWidth) : normalizePdfAscii(str).trim();
    if (!fitted) return;
    const w = estimatePdfTextWidth(fitted, size, bold);
    const dx = opts.align === 'center' ? x - w / 2 : opts.align === 'right' ? x - w : x;
    this.ops.push(`q ${hexToRgb(opts.color ?? '#14171A')} rg BT /${bold ? 'F2' : 'F1'} ${fmt(size)} Tf 1 0 0 1 ${fmt(dx)} ${fmt(this.py(y))} Tm (${escapePdfString(fitted)}) Tj ET Q`);
  }

  wrappedText(str: string, x: number, y: number, maxWidth: number, opts: WrappedTextStyle = {}): number {
    const size = opts.size ?? 8;
    const bold = opts.bold ?? false;
    const lh = opts.lineHeight ?? size * 1.28;
    const maxLines = opts.maxLines ?? 12;
    const words = normalizePdfAscii(str).trim().split(' ').filter(Boolean);
    if (words.length === 0 || maxLines <= 0) return y;
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const cand = cur ? `${cur} ${w}` : w;
      if (estimatePdfTextWidth(cand, size, bold) <= maxWidth) cur = cand;
      else if (lines.length < maxLines - 1) { if (cur) lines.push(cur); cur = w; }
      else cur = cand;
    }
    if (cur) lines.push(cur);
    const visible = lines.slice(0, maxLines);
    visible.forEach((s, i) => {
      this.text(s, x, y + i * lh, { size, bold, color: opts.color, align: opts.align, maxWidth: i === visible.length - 1 ? maxWidth : undefined });
    });
    return y + visible.length * lh;
  }

  toContentStream(): string { return `${this.ops.join('\n')}\n`; }
}

export function buildVectorPdf14(pages: readonly PdfVectorPage[], docTitle = 'Alora Garment Document'): Uint8Array {
  const objects: Array<{ id: number; body: Uint8Array }> = [
    { id: 1, body: enc('<< /Type /Catalog /Pages 2 0 R >>') },
    { id: 3, body: enc('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>') },
    { id: 4, body: enc('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>') },
  ];
  const pageIds: number[] = [];
  pages.forEach((page, i) => {
    const pageId = 5 + i * 2;
    const contentId = 6 + i * 2;
    pageIds.push(pageId);
    const stream = enc(page.toContentStream());
    const head = enc(`<< /Length ${stream.length} >>\nstream\n`);
    const tail = enc('\nendstream');
    const body = new Uint8Array(head.length + stream.length + tail.length);
    body.set(head, 0);
    body.set(stream, head.length);
    body.set(tail, head.length + stream.length);
    objects.push(
      { id: pageId, body: enc(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(page.width)} ${fmt(page.height)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`) },
      { id: contentId, body },
    );
  });
  const infoId = 5 + pages.length * 2;
  objects.push(
    { id: 2, body: enc(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`) },
    { id: infoId, body: enc(`<< /Title (${escapePdfString(docTitle)}) /Author (Alora Garment SIM) /Creator (Alora Garment Vector PDF Writer) >>`) },
  );
  objects.sort((a, b) => a.id - b.id);
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const push = (b: Uint8Array): void => { chunks.push(b); offset += b.length; };
  push(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const offsets = new Array<number>(infoId + 1).fill(0);
  for (const obj of objects) {
    offsets[obj.id] = offset;
    push(enc(`${obj.id} 0 obj\n`)); push(obj.body); push(enc('\nendobj\n'));
  }
  const xrefOffset = offset;
  const xref = [`xref\n0 ${infoId + 1}\n0000000000 65535 f \n`];
  for (let id = 1; id <= infoId; id += 1) xref.push(`${String(offsets[id]).padStart(10, '0')} 00000 ${offsets[id] > 0 ? 'n' : 'f'} \n`);
  push(enc(`${xref.join('')}trailer\n<< /Size ${infoId + 1} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`));
  const out = new Uint8Array(offset);
  let cur = 0;
  for (const c of chunks) { out.set(c, cur); cur += c.length; }
  return out;
}
