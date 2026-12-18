import { detectIosStandaloneWebApp } from '../components/shared/AloraPrintPortal';
import {
  resolveFlowGuideDataset,
  type FlowGuideFeatureFlags,
  type ResolvedFlowGuideDataset,
} from '../features/dashboard/wholeSystemFlowFilter';
import {
  buildFlowDiagramPdfPage,
  buildUseCaseDiagramPdfPage,
  createFramedFlowPdfPage,
} from './flowGuidePdfDiagramPages';
import {
  PdfVectorPage,
  buildVectorPdf14,
  estimatePdfTextWidth,
} from './pdfVectorDocumentWriter';

export const FLOW_GUIDE_PDF_FILENAME = 'Panduan_Alur_Sistem_Alora_Garment.pdf';

function buildPage3StagesDetail(data: ResolvedFlowGuideDataset): PdfVectorPage {
  const page = createFramedFlowPdfPage(
    3,
    'ALORA GARMENT - Rincian Operasional 12 Tahap',
    data.stage3PdfSubtitle,
  );
  const colW = 391;
  const colGap = 12;
  const rowH = 79.5;
  const rowGap = 5.5;
  const startX = 24;
  const startY = 56;

  data.stages.forEach(([num, , phaseLabel, title, actor, input, output, branch], idx) => {
    const col = idx < 6 ? 0 : 1;
    const row = idx % 6;
    const x = startX + col * (colW + colGap);
    const y = startY + row * (rowH + rowGap);

    page.rectFillStroke(x, y, colW, rowH, { fill: '#FFFFFF', stroke: '#C8C1B2', lineWidth: 0.7, radius: 5 });
    page.rectFillStroke(x, y, colW, 16, { fill: '#F5F3EC', stroke: '#C8C1B2', lineWidth: 0.5, radius: 4 });
    page.rectFillStroke(x + 5, y + 2.5, 19, 11, { fill: '#0B1D3A', radius: 3 });
    page.text(num, x + 14.5, y + 10, { size: 6.6, bold: true, color: '#D4AF7A', align: 'center' });
    page.text(title, x + 29, y + 10.5, { size: 7.6, bold: true, color: '#14171A', maxWidth: 270 });
    page.text(phaseLabel, x + colW - 6, y + 10.2, { size: 6.3, bold: true, color: '#7A5326', align: 'right' });

    let cy = y + 24.5;
    const rows: ReadonlyArray<readonly [string, string, string, number]> = [
      ['Pelaku:', actor, '#14171A', 1],
      ['Input:', input, '#334155', 2],
      ['Output:', output, '#334155', 2],
      ['Cabang:', branch, '#7A5326', 2],
    ];
    for (const [label, body, color, maxLines] of rows) {
      page.text(label, x + 6, cy, { size: 6.2, bold: true, color: label === 'Cabang:' ? '#7A5326' : '#0B1D3A' });
      const nextY = page.wrappedText(body, x + 41, cy, colW - 47, { size: 6.1, color, lineHeight: 7.2, maxLines });
      cy = Math.min(y + rowH - 5, nextY + 0.8);
    }
  });
  return page;
}

function buildPage4RolesAndPartners(data: ResolvedFlowGuideDataset): PdfVectorPage {
  const page = createFramedFlowPdfPage(
    4,
    'ALORA GARMENT - Matriks 6 Peran Pengguna & 4 Mitra Fisik',
    'Pemisahan Hak Akses Modul, Privasi Nominal Rupiah (RBAC) & Jalur Serah Terima Mitra Non-Pengguna',
  );
  const colW = 391;
  const colGap = 12;
  const startX = 24;

  page.text('1. Enam Peran Pengguna Sistem (Akun Login SIM & Privasi Nominal Rupiah)', startX, 68, { size: 9, bold: true, color: '#0B1D3A' });
  data.roles.forEach(([role, canSeeRp, rpLabel, modules, scope], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = startX + col * (colW + colGap);
    const y = 76 + row * 85;
    page.rectFillStroke(x, y, colW, 79, { fill: '#FFFFFF', stroke: canSeeRp ? '#B5895A' : '#C8C1B2', lineWidth: 0.85, radius: 5 });
    page.text(role, x + 8, y + 15, { size: 8.6, bold: true, color: '#0B1D3A' });
    const pw = estimatePdfTextWidth(rpLabel, 6.4, true) + 12;
    page.rectFillStroke(x + colW - pw - 8, y + 5.5, pw, 12.5, {
      fill: canSeeRp ? '#F5EFE6' : '#EEF2F7', stroke: canSeeRp ? '#B5895A' : '#9BAEC5', lineWidth: 0.6, radius: 6,
    });
    page.text(rpLabel, x + colW - pw / 2 - 8, y + 13.7, { size: 6.4, bold: true, color: canSeeRp ? '#7A5326' : '#122642', align: 'center' });
    page.rectFillStroke(x + 8, y + 22, colW - 16, 17, { fill: '#F5F3EC', stroke: '#DFDAD0', lineWidth: 0.5, radius: 3 });
    page.text('Modul:', x + 12, y + 32.5, { size: 6.6, bold: true, color: '#526071' });
    page.text(modules, x + 40, y + 32.5, { size: 6.6, color: '#14171A', maxWidth: colW - 52 });
    page.wrappedText(scope, x + 8, y + 50, colW - 16, { size: 7.0, color: '#334155', lineHeight: 9.0, maxLines: 3 });
  });

  page.text('2. Empat Mitra Fisik Non-Pengguna (Tanpa Login - Dicatat Penghubung SIM)', startX, 349, { size: 9, bold: true, color: '#7A5326' });
  data.nonUserParties.forEach(([party, bridge, interaction, evidence], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = startX + col * (colW + colGap);
    const y = 357 + row * 102;
    page.rectFillStroke(x, y, colW, 95, { fill: '#F5F3EC', stroke: '#7A5326', lineWidth: 0.85, dash: [3.2, 2.2], radius: 5 });
    page.text(party, x + 8, y + 15, { size: 8.5, bold: true, color: '#0B1D3A', maxWidth: 310 });
    page.rectFillStroke(x + colW - 52, y + 5.5, 44, 12, { fill: '#F5EFE6', stroke: '#B5895A', lineWidth: 0.6, radius: 6 });
    page.text('Non-User', x + colW - 30, y + 13.5, { size: 6.2, bold: true, color: '#7A5326', align: 'center' });
    page.text(`Penghubung: ${bridge}`, x + 8, y + 29, { size: 6.9, bold: true, color: '#7A5326', maxWidth: colW - 16 });
    page.wrappedText(interaction, x + 8, y + 42, colW - 16, { size: 6.9, color: '#14171A', lineHeight: 8.8, maxLines: 3 });
    page.rectFillStroke(x + 8, y + 71, colW - 16, 17, { fill: '#FFFFFF', stroke: '#C8C1B2', lineWidth: 0.5, radius: 3 });
    page.text(`Bukti Fisik: ${evidence}`, x + 12, y + 81.5, { size: 6.6, color: '#334155', maxWidth: colW - 24 });
  });
  return page;
}

function buildPage5FieldCases(data: ResolvedFlowGuideDataset): PdfVectorPage {
  const page = createFramedFlowPdfPage(
    5,
    'ALORA GARMENT - 5 Skenario Kasus Lapangan & Konservasi Selisih Rp 0',
    'Contoh Alur Kejadian Nyata Lantai Pabrik beserta Langkah Sistem & Hasil Konservasi Buku Besar',
  );
  const startX = 24;
  const cardW = 794;
  const cardH = 95;
  const gap = 6.5;

  data.fieldCases.forEach(([num, tag, title, situation, steps, outcome], idx) => {
    const y = 56 + idx * (cardH + gap);
    page.rectFillStroke(startX, y, cardW, cardH, { fill: '#FFFFFF', stroke: '#C8C1B2', lineWidth: 0.8, radius: 5 });
    page.rectFillStroke(startX, y, cardW, 18, { fill: '#F5F3EC', stroke: '#C8C1B2', lineWidth: 0.5, radius: 4 });
    page.rectFillStroke(startX + 6, y + 3, 42, 12, { fill: '#0B1D3A', radius: 3 });
    page.text(`Kasus ${num}`, startX + 27, y + 11.2, { size: 6.5, bold: true, color: '#D4AF7A', align: 'center' });
    page.text(title, startX + 54, y + 11.8, { size: 8.0, bold: true, color: '#14171A', maxWidth: 615 });
    const tw = estimatePdfTextWidth(tag, 6.4, true) + 12;
    page.rectFillStroke(startX + cardW - tw - 6, y + 3, tw, 12, { fill: '#F5EFE6', stroke: '#B5895A', lineWidth: 0.6, radius: 6 });
    page.text(tag, startX + cardW - tw / 2 - 6, y + 11.2, { size: 6.4, bold: true, color: '#7A5326', align: 'center' });

    const leftW = 306;
    const rightX = startX + leftW + 22;
    const rightW = cardW - leftW - 30;

    page.text('Situasi Lapangan:', startX + 8, y + 28.5, { size: 6.6, bold: true, color: '#0B1D3A' });
    page.wrappedText(situation, startX + 8, y + 37.5, leftW, { size: 6.6, color: '#334155', lineHeight: 8.1, maxLines: 2 });

    page.rectFillStroke(startX + 8, y + 54, leftW, 35, { fill: '#EFF4EE', stroke: '#3D6647', lineWidth: 0.65, radius: 3.5 });
    page.text('Hasil Stok & Buku Besar:', startX + 12, y + 63, { size: 6.4, bold: true, color: '#24422C' });
    page.wrappedText(outcome, startX + 12, y + 71.5, leftW - 8, { size: 6.4, color: '#24422C', lineHeight: 7.9, maxLines: 3 });

    page.line(startX + leftW + 14, y + 22, startX + leftW + 14, y + cardH - 6, { stroke: '#DFDAD0', lineWidth: 0.6 });
    page.text('Langkah Operasional di SIM:', rightX, y + 28.5, { size: 6.6, bold: true, color: '#0B1D3A' });
    let sy = y + 38;
    steps.forEach((step, sIdx) => {
      sy = page.wrappedText(`${sIdx + 1}. ${step}`, rightX, sy, rightW, { size: 6.6, color: '#14171A', lineHeight: 8.1, maxLines: 2 }) + 2;
    });
  });
  return page;
}

export function buildWholeSystemFlowGuidePdfBytes(flags?: FlowGuideFeatureFlags): Uint8Array {
  const data = resolveFlowGuideDataset(flags);
  return buildVectorPdf14(
    [
      buildFlowDiagramPdfPage(data),
      buildUseCaseDiagramPdfPage(data),
      buildPage3StagesDetail(data),
      buildPage4RolesAndPartners(data),
      buildPage5FieldCases(data),
    ],
    'ALORA GARMENT - Panduan Alur Sistem Lengkap',
  );
}

export type FlowGuidePdfResultMethod = 'download' | 'share' | 'cancelled';

export async function downloadFlowGuidePdfDocument(flags?: FlowGuideFeatureFlags): Promise<{ method: FlowGuidePdfResultMethod; filename: string }> {
  const bytes = buildWholeSystemFlowGuidePdfBytes(flags);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const filename = FLOW_GUIDE_PDF_FILENAME;

  if (detectIosStandaloneWebApp() && typeof navigator !== 'undefined' && typeof File !== 'undefined') {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void>; canShare?: (d?: ShareData) => boolean };
    const file = new File([copy], filename, { type: 'application/pdf' });
    let canShare = false;
    try { canShare = typeof nav.share === 'function' && nav.canShare?.({ files: [file] }) === true; } catch { canShare = false; }
    if (canShare && typeof nav.share === 'function') {
      try {
        await nav.share({ files: [file], title: 'Panduan Alur Sistem Alora Garment' });
        return { method: 'share', filename };
      } catch (err: unknown) {
        const name = typeof err === 'object' && err !== null && 'name' in err ? String((err as { name?: unknown }).name ?? '') : '';
        if (name === 'AbortError') return { method: 'cancelled', filename };
      }
    }
  }

  if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof Blob !== 'undefined') {
    const blob = new Blob([copy], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  return { method: 'download', filename };
}
