import type { FlowNodeTone, FlowSvgEdge, UcGroup } from '../features/dashboard/wholeSystemFlowData';
import type { ResolvedFlowGuideDataset } from '../features/dashboard/wholeSystemFlowFilter';
import {
  A4_LANDSCAPE_H,
  A4_LANDSCAPE_W,
  PdfVectorPage,
  estimatePdfTextWidth,
} from './pdfVectorDocumentWriter';

export const FLOW_GUIDE_TOTAL_PAGES = 5;

const NODE_TONES: Record<FlowNodeTone, { fill: string; stroke: string; badgeBg: string; badgeText: string; title: string; sub: string; dashed?: boolean }> = {
  stage: { fill: '#FFFFFF', stroke: '#0B1D3A', badgeBg: '#0B1D3A', badgeText: '#D4AF7A', title: '#14171A', sub: '#334155' },
  external: { fill: '#F5F3EC', stroke: '#7A5326', badgeBg: '#F5EFE6', badgeText: '#7A5326', title: '#14171A', sub: '#334155', dashed: true },
  branch: { fill: '#F5EFE6', stroke: '#B5895A', badgeBg: '#B5895A', badgeText: '#FFFFFF', title: '#14171A', sub: '#5E3F12' },
  success: { fill: '#EFF4EE', stroke: '#3D6647', badgeBg: '#3D6647', badgeText: '#FFFFFF', title: '#24422C', sub: '#24422C' },
  warning: { fill: '#FBF5E8', stroke: '#946623', badgeBg: '#946623', badgeText: '#FFFFFF', title: '#5E3F12', sub: '#5E3F12' },
  danger: { fill: '#F9F1EE', stroke: '#9E3B2E', badgeBg: '#9E3B2E', badgeText: '#FFFFFF', title: '#6E2319', sub: '#6E2319' },
  support: { fill: '#EEF2F7', stroke: '#23436E', badgeBg: '#23436E', badgeText: '#FFFFFF', title: '#122642', sub: '#23436E' },
  finance: { fill: '#0B1D3A', stroke: '#D4AF7A', badgeBg: '#D4AF7A', badgeText: '#0B1D3A', title: '#FFFFFF', sub: '#E6DEC8' },
};

const EDGE_COLORS: Record<FlowSvgEdge['tone'], string> = {
  main: '#0B1D3A', success: '#3D6647', warning: '#946623', danger: '#9E3B2E', gold: '#B5895A', dashed: '#526071',
};

const FLOW_BANDS = [
  { label: 'FASE HULU KAIN (TAHAP 01 - 05)', x: 16, y: 14, w: 1128, h: 146, fill: '#F5F3EC', border: '#C8C1B2', ink: '#7A5326', lw: 0.7 },
  { label: 'FASE PRODUKSI, CABANG GELAR & FINAL QC (TAHAP 06 - 10)', x: 16, y: 192, w: 1128, h: 266, fill: '#FAF9F5', border: '#C8C1B2', ink: '#0B1D3A', lw: 0.7 },
  { label: 'FASE HILIR, UAP FLEKSIBEL & DISTRIBUSI (TAHAP 09 - 12)', x: 16, y: 498, w: 1128, h: 134, fill: '#F5F3EC', border: '#C8C1B2', ink: '#3D6647', lw: 0.7 },
  { label: 'JALUR PARALEL KEUANGAN, HPP & KONSERVASI BUKU BESAR (OWNER & ADMIN FINANCE)', x: 16, y: 662, w: 1128, h: 118, fill: '#EAE6DD', border: '#B5895A', ink: '#0B1D3A', lw: 1.0 },
] as const;

const UC_BANDS: ReadonlyArray<{ group: UcGroup; y: number; h: number; fill: string; stroke: string }> = [
  { group: 'hulu', y: 66, h: 186, fill: '#F5F3EC', stroke: '#DFDAD0' },
  { group: 'produksi', y: 255, h: 184, fill: '#FFFFFF', stroke: '#DFDAD0' },
  { group: 'hilir', y: 442, h: 120, fill: '#EFF4EE', stroke: '#C6D7C4' },
  { group: 'keuangan', y: 565, h: 124, fill: '#F5EFE6', stroke: '#DFCFAF' },
];

const UC_BADGE: Record<UcGroup, { bg: string; text: string }> = {
  hulu: { bg: '#0B1D3A', text: '#D4AF7A' },
  produksi: { bg: '#23436E', text: '#FFFFFF' },
  hilir: { bg: '#3D6647', text: '#FFFFFF' },
  keuangan: { bg: '#7A5326', text: '#FFFFFF' },
};

export function createFramedFlowPdfPage(pageNum: number, title: string, subtitle: string): PdfVectorPage {
  const page = new PdfVectorPage(A4_LANDSCAPE_W, A4_LANDSCAPE_H);
  page.rectFillStroke(0, 0, A4_LANDSCAPE_W, 46, { fill: '#0B1D3A' });
  page.rectFillStroke(0, 46, A4_LANDSCAPE_W, 2.5, { fill: '#B5895A' });
  page.text(title, 24, 21, { size: 12, bold: true, color: '#FFFFFF', maxWidth: 680 });
  page.text(subtitle, 24, 36, { size: 8.2, color: '#E6DEC8', maxWidth: 680 });
  page.text('SOP-SIM-ALORA-01', A4_LANDSCAPE_W - 24, 20, { size: 8.5, bold: true, color: '#D4AF7A', align: 'right' });
  page.text(`Halaman ${pageNum} / ${FLOW_GUIDE_TOTAL_PAGES}`, A4_LANDSCAPE_W - 24, 35, { size: 7.8, color: '#FFFFFF', align: 'right' });
  page.line(24, 571, A4_LANDSCAPE_W - 24, 571, { stroke: '#C8C1B2', lineWidth: 0.6 });
  page.text(
    `Alora Garment SIM \u2022 Zona Waktu Asia/Jakarta (WIB) \u2022 Konservasi Buku Besar Selisih Rp 0 \u2022 Hal ${pageNum} / ${FLOW_GUIDE_TOTAL_PAGES}`,
    A4_LANDSCAPE_W / 2,
    584,
    { size: 7.4, color: '#526071', align: 'center' },
  );
  return page;
}

function parseSvgPolyline(pathD: string): Array<readonly [number, number]> {
  const nums = pathD.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  const pts: Array<readonly [number, number]> = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
  return pts;
}

function drawStickFigure(page: PdfVectorPage, cx: number, cy: number, stroke: string, dashed = false): void {
  const dash = dashed ? [2, 1.5] : undefined;
  page.circle(cx, cy - 9, 3.8, { fill: dashed ? '#F5F3EC' : '#FFFFFF', stroke, lineWidth: 1.0, dash });
  page.line(cx, cy - 5.2, cx, cy + 3.2, { stroke, lineWidth: 1.0 });
  page.line(cx - 5.2, cy - 1.5, cx + 5.2, cy - 1.5, { stroke, lineWidth: 1.0 });
  page.line(cx, cy + 3.2, cx - 4.2, cy + 10, { stroke, lineWidth: 1.0 });
  page.line(cx, cy + 3.2, cx + 4.2, cy + 10, { stroke, lineWidth: 1.0 });
}

export function buildFlowDiagramPdfPage(data: ResolvedFlowGuideDataset): PdfVectorPage {
  const page = createFramedFlowPdfPage(
    1,
    'ALORA GARMENT - Panduan Alur Sistem Lengkap',
    'Diagram Alur Sistem 12 Tahap: Supplier Kain hingga Gudang Jadi, Marketplace & Konservasi Selisih Rp 0',
  );
  const ox = 26;
  const oy = 56;
  const sx = 0.68;
  const sy = 0.608;
  const tx = (x: number): number => ox + x * sx;
  const ty = (y: number): number => oy + y * sy;

  page.rectFillStroke(ox, oy, 1160 * sx, 796 * sy, { fill: '#FFFFFF', stroke: '#C8C1B2', lineWidth: 0.7, radius: 8 });
  for (const b of FLOW_BANDS) {
    page.rectFillStroke(tx(b.x), ty(b.y), b.w * sx, b.h * sy, { fill: b.fill, stroke: b.border, lineWidth: b.lw, radius: 6 });
    page.text(b.label, tx(b.x + 14), ty(b.y + 19), { size: 6.8, bold: true, color: b.ink });
  }

  for (const edge of data.flowEdges) {
    const pts = parseSvgPolyline(edge.path).map(([x, y]) => [tx(x), ty(y)] as const);
    page.polylineArrow(pts, {
      stroke: EDGE_COLORS[edge.tone], lineWidth: 1.05, dash: edge.dashed ? [3.2, 2.2] : undefined, arrowSize: 4.2,
    });
    if (edge.label && edge.labelX !== undefined && edge.labelY !== undefined) {
      const lx = tx(edge.labelX);
      const ly = ty(edge.labelY);
      const lw = estimatePdfTextWidth(edge.label, 5.8, true) + 6;
      page.rectFillStroke(lx - lw / 2, ly - 6.5, lw, 8.5, { fill: '#FFFFFF', radius: 2 });
      page.text(edge.label, lx, ly - 0.5, { size: 5.8, bold: true, color: '#334155', align: 'center' });
    }
  }

  for (const node of data.flowNodes) {
    const t = NODE_TONES[node.tone];
    const nx = tx(node.x);
    const ny = ty(node.y);
    const nw = node.w * sx;
    const nh = node.h * sy;
    const compact = node.h <= 70;
    page.rectFillStroke(nx, ny, nw, nh, { fill: t.fill, stroke: t.stroke, lineWidth: 0.9, dash: t.dashed ? [3, 2] : undefined, radius: 5 });
    const bw = Math.min(nw - 10, Math.max(20, estimatePdfTextWidth(node.badge, 5.4, true) + 8));
    page.rectFillStroke(nx + 5, ny + (compact ? 4 : 5), bw, 9.5, { fill: t.badgeBg, radius: 2.5 });
    page.text(node.badge, nx + 5 + bw / 2, ny + (compact ? 10.7 : 11.7), { size: 5.4, bold: true, color: t.badgeText, align: 'center' });
    const nextY = page.wrappedText(node.title, nx + 5, ny + (compact ? 22 : 23), nw - 10, { size: 6.6, bold: true, color: t.title, lineHeight: 7.6, maxLines: compact ? 1 : 2 });
    page.wrappedText(node.subtitle, nx + 5, nextY + 0.5, nw - 10, { size: 5.5, color: t.sub, lineHeight: 6.6, maxLines: compact ? 1 : 2 });
  }

  const legend: ReadonlyArray<readonly [string, string, string, boolean]> = [
    ['#FFFFFF', '#0B1D3A', 'Tahap SIM (Garis Solid)', false],
    ['#F5F3EC', '#7A5326', 'Mitra Non-User (Putus-Putus)', true],
    ['#3D6647', '#3D6647', 'Lulus Grade A', false],
    ['#946623', '#946623', 'Roll Utuh / Loop Rework', false],
    ['#9E3B2E', '#9E3B2E', 'Roll Cacat / Rak Retur & Area Reject', false],
    ['#0B1D3A', '#D4AF7A', 'Finance & Selisih Rp 0', false],
  ];
  let lx = 28;
  for (const [fill, stroke, label, dashed] of legend) {
    page.rectFillStroke(lx, 549, 8, 8, { fill, stroke, lineWidth: 0.8, dash: dashed ? [2, 1.5] : undefined, radius: 1.5 });
    page.text(label, lx + 11, 555.5, { size: 6.8, color: '#334155' });
    lx += estimatePdfTextWidth(label, 6.8) + 23;
  }
  return page;
}

export function buildUseCaseDiagramPdfPage(data: ResolvedFlowGuideDataset): PdfVectorPage {
  const page = createFramedFlowPdfPage(
    2,
    'ALORA GARMENT - Diagram Use Case Sistem',
    'Pemetaan 6 Aktor Login SIM (Privasi Nominal Rp), 10 Use Case Inti & 4 Mitra Fisik Non-User',
  );
  const ox = 27;
  const oy = 56;
  const sx = 0.703;
  const sy = 0.676;
  const tx = (x: number): number => ox + x * sx;
  const ty = (y: number): number => oy + y * sy;

  page.rectFillStroke(ox, oy, 1120 * sx, 716 * sy, { fill: '#FFFFFF', stroke: '#C8C1B2', lineWidth: 0.7, radius: 8 });
  page.text('6 AKTOR LOGIN (SIM)', tx(137), ty(40), { size: 7.5, bold: true, color: '#0B1D3A', align: 'center' });
  page.text('4 MITRA FISIK (NON-USER)', tx(983), ty(40), { size: 7.5, bold: true, color: '#7A5326', align: 'center' });

  page.rectFillStroke(tx(324), ty(16), 472 * sx, 684 * sy, { fill: '#FAF9F5', stroke: '#0B1D3A', lineWidth: 1.2, radius: 8 });
  page.rectFillStroke(tx(324), ty(16), 472 * sx, 38 * sy, { fill: '#0B1D3A', radius: 6 });
  page.text('SISTEM INFORMASI MANAJEMEN ALORA GARMENT', tx(560), ty(39), { size: 7.6, bold: true, color: '#D4AF7A', align: 'center' });

  for (const band of UC_BANDS) {
    page.rectFillStroke(tx(336), ty(band.y), 448 * sx, band.h * sy, { fill: band.fill, stroke: band.stroke, lineWidth: 0.6, radius: 5 });
  }

  const actorMap = new Map([...data.ucUserActors, ...data.ucNonUserActors].map((a) => [a.id, a]));
  const caseMap = new Map(data.ucCases.map((c) => [c.id, c]));
  for (const link of data.ucLinks) {
    const actor = actorMap.get(link.actorId);
    const uc = caseMap.get(link.caseId);
    if (!actor || !uc) continue;
    const isUser = link.kind === 'user';
    const x1 = tx(isUser ? 256 : 772);
    const y1 = ty(isUser ? actor.y + 44 : uc.y + 24);
    const x2 = tx(isUser ? 348 : 864);
    const y2 = ty(isUser ? uc.y + 24 : actor.y + 56);
    const cx = (x1 + x2) / 2;
    page.cubicCurve(x1, y1, cx, y1, cx, y2, x2, y2, { stroke: isUser ? '#526071' : '#7A5326', lineWidth: 0.85, dash: isUser ? undefined : [3.2, 2.2] });
  }

  for (const actor of data.ucUserActors) {
    const ax = tx(18);
    const ay = ty(actor.y);
    page.rectFillStroke(ax, ay, 238 * sx, 88 * sy, { fill: '#FFFFFF', stroke: actor.canSeeRp ? '#B5895A' : '#0B1D3A', lineWidth: 0.9, radius: 6 });
    drawStickFigure(page, tx(38), ty(actor.y + 44), actor.canSeeRp ? '#7A5326' : '#0B1D3A');
    page.text(actor.name, tx(58), ty(actor.y + 24), { size: 7.6, bold: true, color: '#14171A', maxWidth: 120 });
    const pw = actor.canSeeRp ? 42 : 48;
    page.rectFillStroke(tx(58), ty(actor.y + 30), pw, 10.5, { fill: actor.canSeeRp ? '#F5EFE6' : '#EEF2F7', stroke: actor.canSeeRp ? '#B5895A' : '#9BAEC5', lineWidth: 0.6, radius: 5 });
    page.text(actor.pill, tx(58) + pw / 2, ty(actor.y + 41.5), { size: 5.8, bold: true, color: actor.canSeeRp ? '#7A5326' : '#122642', align: 'center' });
    page.wrappedText(actor.subtitle, tx(58), ty(actor.y + 62), 124, { size: 6.1, color: '#334155', lineHeight: 7.4, maxLines: 2 });
    page.circle(tx(256), ty(actor.y + 44), 2, { fill: actor.canSeeRp ? '#B5895A' : '#0B1D3A' });
  }

  for (const uc of data.ucCases) {
    const ux = tx(348);
    const uy = ty(uc.y);
    const uw = 424 * sx;
    const uh = 48 * sy;
    const badge = UC_BADGE[uc.group];
    page.rectFillStroke(ux, uy, uw, uh, { fill: '#FFFFFF', stroke: '#928A7A', lineWidth: 0.85, radius: uh / 2 });
    page.rectFillStroke(ux + 8, uy + (uh - 13) / 2, 32, 13, { fill: badge.bg, radius: 6.5 });
    page.text(uc.code, ux + 24, uy + uh / 2 + 2.1, { size: 5.9, bold: true, color: badge.text, align: 'center' });
    page.text(uc.title, ux + 46, uy + uh / 2 + 2.3, { size: 7.2, bold: true, color: '#14171A', maxWidth: uw - 56 });
    page.circle(ux, uy + uh / 2, 1.8, { fill: '#0B1D3A' });
    page.circle(ux + uw, uy + uh / 2, 1.8, { fill: '#7A5326' });
  }

  for (const partner of data.ucNonUserActors) {
    const px = tx(864);
    const py = ty(partner.y);
    const ph = 112 * sy;
    page.rectFillStroke(px, py, 238 * sx, ph, { fill: '#F5F3EC', stroke: '#7A5326', lineWidth: 0.95, dash: [3.2, 2.2], radius: 6 });
    page.circle(px, py + ph / 2, 2, { fill: '#7A5326' });
    drawStickFigure(page, tx(885), ty(partner.y + 56), '#7A5326', true);
    page.rectFillStroke(tx(905), ty(partner.y + 12), 40, 10.5, { fill: '#F5EFE6', stroke: '#B5895A', lineWidth: 0.6, radius: 5 });
    page.text(partner.pill, tx(905) + 20, ty(partner.y + 23.5), { size: 5.8, bold: true, color: '#7A5326', align: 'center' });
    const nextY = page.wrappedText(partner.name, tx(905), ty(partner.y + 44), 124, { size: 7.4, bold: true, color: '#14171A', lineHeight: 8.6, maxLines: 2 });
    page.wrappedText(partner.subtitle, tx(905), nextY + 2, 124, { size: 6.1, color: '#334155', lineHeight: 7.4, maxLines: 2 });
  }

  page.text(
    'Garis solid kiri: interaksi akun login SIM | Garis putus-putus kanan: serah terima fisik Non-User | Pill Emas: 100% Rp | Admin Gudang bisa diberi akses tambahan Inventory',
    A4_LANDSCAPE_W / 2,
    556,
    { size: 6.7, color: '#334155', align: 'center' },
  );
  return page;
}
