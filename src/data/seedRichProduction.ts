import type {
  ButtoningAssignment,
  ProductionSpk,
  QcInProcessLog,
  QcInspection,
  RemnantPermakStock,
  RemnantPermakTx,
  SewingAssignment,
  SpkMotifItem,
  SteamEntry,
  WasteLog,
} from '../types';

export const RICH_SPKS: ProductionSpk[] = [
  {
    id: 'spk-kaya-001', spkCode: 'SPK-2611-001', modelId: 'mdl-melisa', titikKancing: 5,
    status: 'completed', notes: 'Seri Melisa November (Polkadot & Bunga Aster) — tuntas masuk Gudang Jadi',
    createdBy: 'Pak Amin', createdAt: '2026-11-17T07:30:00+07:00',
    updatedAt: '2026-11-23T15:00:00+07:00', completedAt: '2026-11-23T15:00:00+07:00',
  },
  {
    id: 'spk-kaya-002', spkCode: 'SPK-2611-002', modelId: 'mdl-lala', titikKancing: 0,
    status: 'completed', notes: 'Gamis Lala Busui Crinkle Mocha — tuntas & sebagian terkirim',
    createdBy: 'Pak Amin', createdAt: '2026-11-21T07:30:00+07:00',
    updatedAt: '2026-11-26T16:00:00+07:00', completedAt: '2026-11-26T16:00:00+07:00',
  },
  {
    id: 'spk-kaya-003', spkCode: 'SPK-2612-003', modelId: 'mdl-safira', titikKancing: 6,
    status: 'partial_warehouse', notes: 'Safira Gamis 2 motif Crinkle (Hitam & Dusty) — sebagian siap jual & kirim',
    createdBy: 'Pak Amin', createdAt: '2026-11-29T07:30:00+07:00',
    updatedAt: '2026-12-04T15:00:00+07:00',
  },
  {
    id: 'spk-kaya-004', spkCode: 'SPK-2612-004', modelId: 'mdl-nadine', titikKancing: 7,
    status: 'partial_warehouse', notes: 'Nadine Tunik Kotak Gingham - selesai cetak QR polybag menunggu Scan-In',
    createdBy: 'Pak Amin', createdAt: '2026-12-01T07:30:00+07:00',
    updatedAt: '2026-12-05T11:30:00+07:00',
  },
  {
    id: 'spk-kaya-005', spkCode: 'SPK-2612-005', modelId: 'mdl-zahra', titikKancing: 0,
    status: 'in_progress', notes: 'Zahra Abaya Shakila Champagne - lolos Final QC menunggu cetak label FG',
    createdBy: 'Pak Amin', createdAt: '2026-12-02T07:30:00+07:00',
    updatedAt: '2026-12-05T14:00:00+07:00',
  },
  {
    id: 'spk-kaya-006', spkCode: 'SPK-2612-006', modelId: 'mdl-kinan', titikKancing: 4,
    status: 'in_progress', notes: 'Kinan Blouse Linen Oat — sedang Proses Kancing siap masuk Final QC',
    createdBy: 'Pak Amin', createdAt: '2026-12-03T07:30:00+07:00',
    updatedAt: '2026-12-05T15:30:00+07:00',
  },
  {
    id: 'spk-kaya-007', spkCode: 'SPK-2612-007', modelId: 'mdl-arum', titikKancing: 0,
    status: 'in_progress', notes: 'Arum Kulot 2 motif — Salur sedang dijahit, Paisley menunggu gelar hari kedua',
    createdBy: 'Pak Amin', createdAt: '2026-12-04T07:30:00+07:00',
    updatedAt: '2026-12-05T16:00:00+07:00',
  },
  {
    id: 'spk-kaya-008', spkCode: 'SPK-2612-008', modelId: 'mdl-melisa', titikKancing: 5,
    status: 'cutting', notes: 'Repeat Melisa Desember — roll sudah keluar ke Meja Gelar & 1 roll klaim cacat',
    createdBy: 'Pak Amin', createdAt: '2026-12-05T08:00:00+07:00',
    updatedAt: '2026-12-05T09:45:00+07:00',
  },
  {
    id: 'spk-kaya-009', spkCode: 'SPK-2612-009', modelId: 'mdl-kinan', titikKancing: 4,
    status: 'planned', notes: 'SPK baru terbit pagi ini — menunggu pengeluaran roll dari Gudang Kain',
    createdBy: 'Pak Amin', createdAt: '2026-12-06T08:30:00+07:00',
    updatedAt: '2026-12-06T08:30:00+07:00',
  },
];

export const RICH_SPK_MOTIFS: SpkMotifItem[] = [
  { id: 'spkm-k001-polka', spkId: 'spk-kaya-001', motifId: 'mtf-polka-navy', targetRolls: 2, sizeCutBreakdown: { ALL: 0, S: 12, M: 22, L: 24, XL: 12 }, totalCutPcs: 70, cuttingCompletedAt: '2026-11-17T15:00:00+07:00' },
  { id: 'spkm-k001-floral', spkId: 'spk-kaya-001', motifId: 'mtf-floral-sage', targetRolls: 1, sizeCutBreakdown: { ALL: 0, S: 8, M: 12, L: 12, XL: 8 }, totalCutPcs: 40, cuttingCompletedAt: '2026-11-17T16:30:00+07:00' },
  { id: 'spkm-k002-mocha', spkId: 'spk-kaya-002', motifId: 'mtf-crinkle-mocha', targetRolls: 1, sizeCutBreakdown: { ALL: 50, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 50, cuttingCompletedAt: '2026-11-21T14:30:00+07:00' },
  { id: 'spkm-k003-hitam', spkId: 'spk-kaya-003', motifId: 'mtf-crinkle-hitam', targetRolls: 2, sizeCutBreakdown: { ALL: 0, S: 10, M: 20, L: 20, XL: 10 }, totalCutPcs: 60, cuttingCompletedAt: '2026-11-29T15:30:00+07:00' },
  { id: 'spkm-k003-dusty', spkId: 'spk-kaya-003', motifId: 'mtf-crinkle-dusty', targetRolls: 1, sizeCutBreakdown: { ALL: 0, S: 8, M: 12, L: 12, XL: 8 }, totalCutPcs: 40, cuttingCompletedAt: '2026-11-29T17:00:00+07:00' },
  { id: 'spkm-k004-kotak', spkId: 'spk-kaya-004', motifId: 'mtf-poplin-kotak', targetRolls: 1, sizeCutBreakdown: { ALL: 0, S: 10, M: 15, L: 15, XL: 10 }, totalCutPcs: 50, cuttingCompletedAt: '2026-12-01T15:00:00+07:00' },
  { id: 'spkm-k005-champagne', spkId: 'spk-kaya-005', motifId: 'mtf-shakila-champagne', targetRolls: 2, sizeCutBreakdown: { ALL: 40, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 40, cuttingCompletedAt: '2026-12-02T15:00:00+07:00' },
  { id: 'spkm-k006-oat', spkId: 'spk-kaya-006', motifId: 'mtf-linen-oat', targetRolls: 2, sizeCutBreakdown: { ALL: 0, S: 10, M: 15, L: 15, XL: 10 }, totalCutPcs: 50, cuttingCompletedAt: '2026-12-03T15:00:00+07:00' },
  { id: 'spkm-k007-salur', spkId: 'spk-kaya-007', motifId: 'mtf-salur-cream', targetRolls: 1, sizeCutBreakdown: { ALL: 45, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 45, cuttingCompletedAt: '2026-12-04T14:30:00+07:00' },
  { id: 'spkm-k007-paisley', spkId: 'spk-kaya-007', motifId: 'mtf-paisley-terracotta', targetRolls: 1, sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 0 },
  { id: 'spkm-k008-poplinsalur', spkId: 'spk-kaya-008', motifId: 'mtf-poplin-salur', targetRolls: 2, sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 0 },
  { id: 'spkm-k008-olive', spkId: 'spk-kaya-008', motifId: 'mtf-abstrak-olive', targetRolls: 2, sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 0 },
  { id: 'spkm-k009-espresso', spkId: 'spk-kaya-009', motifId: 'mtf-linen-espresso', targetRolls: 2, sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 0 },
  { id: 'spkm-k009-emerald', spkId: 'spk-kaya-009', motifId: 'mtf-shakila-emerald', targetRolls: 1, sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 0 },
];

export const RICH_REMNANT_STOCKS: RemnantPermakStock[] = [
  { motifId: 'mtf-polka-navy', balanceMeters: 2.2, updatedAt: '2026-11-21T14:00:00+07:00' },
  { motifId: 'mtf-floral-sage', balanceMeters: 1.6, updatedAt: '2026-11-17T16:35:00+07:00' },
  { motifId: 'mtf-crinkle-mocha', balanceMeters: 1.9, updatedAt: '2026-11-21T14:40:00+07:00' },
  { motifId: 'mtf-crinkle-hitam', balanceMeters: 1.8, updatedAt: '2026-12-02T14:00:00+07:00' },
  { motifId: 'mtf-poplin-kotak', balanceMeters: 2.4, updatedAt: '2026-12-01T15:10:00+07:00' },
  { motifId: 'mtf-linen-oat', balanceMeters: 1.5, updatedAt: '2026-12-03T15:15:00+07:00' },
];

export const RICH_REMNANT_TXS: RemnantPermakTx[] = [
  { id: 'rmtx-k01', motifId: 'mtf-polka-navy', spkId: 'spk-kaya-001', txType: 'in_from_cutting', meters: 2.8, notes: 'Sisa gelar potong Polkadot Navy', createdAt: '2026-11-17T15:05:00+07:00' },
  { id: 'rmtx-k02', motifId: 'mtf-polka-navy', spkId: 'spk-kaya-001', txType: 'used_in_qc_rework', meters: 0.6, notes: 'Ganti panel kerah 1 pcs saat QC', createdAt: '2026-11-21T14:00:00+07:00' },
  { id: 'rmtx-k03', motifId: 'mtf-floral-sage', spkId: 'spk-kaya-001', txType: 'in_from_cutting', meters: 1.6, notes: 'Sisa ujung roll Bunga Aster', createdAt: '2026-11-17T16:35:00+07:00' },
  { id: 'rmtx-k04', motifId: 'mtf-crinkle-mocha', spkId: 'spk-kaya-002', txType: 'in_from_cutting', meters: 1.9, notes: 'Sisa gelar Crinkle Mocha', createdAt: '2026-11-21T14:40:00+07:00' },
  { id: 'rmtx-k05', motifId: 'mtf-crinkle-hitam', spkId: 'spk-kaya-003', txType: 'in_from_cutting', meters: 2.5, notes: 'Sisa gelar Crinkle Hitam', createdAt: '2026-11-29T15:35:00+07:00' },
  { id: 'rmtx-k06', motifId: 'mtf-crinkle-hitam', spkId: 'spk-kaya-003', txType: 'used_in_qc_rework', meters: 0.7, notes: 'Ganti lengan kiri 1 pcs saat Final QC', createdAt: '2026-12-02T14:00:00+07:00' },
  { id: 'rmtx-k07', motifId: 'mtf-poplin-kotak', spkId: 'spk-kaya-004', txType: 'in_from_cutting', meters: 2.0, notes: 'Sisa gelar Poplin Kotak', createdAt: '2026-12-01T15:05:00+07:00' },
  { id: 'rmtx-k08', motifId: 'mtf-poplin-kotak', txType: 'adjustment', meters: 0.4, notes: 'Tambahan potongan sampel layak permak', createdAt: '2026-12-01T15:10:00+07:00' },
];

export const RICH_WASTE_LOGS: WasteLog[] = [
  { id: 'wst-k01', spkId: 'spk-kaya-001', weightKg: 22.5, status: 'sold', soldDate: '2026-11-25', soldAmountRp: 112500, buyerNotes: 'Pengepul Majun Kawalu', createdAt: '2026-11-18T16:30:00+07:00' },
  { id: 'wst-k02', spkId: 'spk-kaya-002', weightKg: 14.0, status: 'sold', soldDate: '2026-11-29', soldAmountRp: 70000, buyerNotes: 'UD Perca Singaparna', createdAt: '2026-11-22T16:30:00+07:00' },
  { id: 'wst-k03', spkId: 'spk-kaya-003', weightKg: 19.5, status: 'stored', soldAmountRp: 0, buyerNotes: 'Karung perca Crinkle Blok B', createdAt: '2026-11-30T16:00:00+07:00' },
  { id: 'wst-k04', spkId: 'spk-kaya-004', weightKg: 11.2, status: 'stored', soldAmountRp: 0, buyerNotes: 'Karung perca Poplin meja gelar 2', createdAt: '2026-12-01T17:00:00+07:00' },
  { id: 'wst-k05', spkId: 'spk-kaya-006', weightKg: 13.8, status: 'stored', soldAmountRp: 0, buyerNotes: 'Perca Linen Angel siap timbang jual', createdAt: '2026-12-03T16:30:00+07:00' },
];

export const RICH_SEWING_ASSIGNMENTS: SewingAssignment[] = [
  { id: 'sew-k01', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', workerId: 'wrk-asep', assignedPcs: 40, returnedUnsewnPcs: 0, sizeBreakdown: { S: 12, M: 22, L: 6 }, notes: 'Polkadot size S, M, L', assignedAt: '2026-11-18T08:00:00+07:00' },
  { id: 'sew-k02', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', workerId: 'wrk-elis', assignedPcs: 30, returnedUnsewnPcs: 0, sizeBreakdown: { L: 18, XL: 12 }, notes: 'Polkadot size L & XL', assignedAt: '2026-11-18T08:30:00+07:00' },
  { id: 'sew-k03', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-floral', workerId: 'wrk-cmt-berkah', assignedPcs: 40, returnedUnsewnPcs: 0, sizeBreakdown: { S: 8, M: 12, L: 12, XL: 8 }, notes: 'Maklon penuh Bunga Aster', assignedAt: '2026-11-18T09:00:00+07:00' },
  { id: 'sew-k04', spkId: 'spk-kaya-002', spkMotifId: 'spkm-k002-mocha', workerId: 'wrk-ujang', assignedPcs: 50, returnedUnsewnPcs: 0, sizeBreakdown: { ALL: 50 }, notes: 'Gamis Lala Resleting All Size', assignedAt: '2026-11-22T08:00:00+07:00' },
  { id: 'sew-k05', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-hitam', workerId: 'wrk-neneng', assignedPcs: 40, returnedUnsewnPcs: 0, sizeBreakdown: { S: 10, M: 16, L: 14 }, notes: 'Safira Hitam kloter 1', assignedAt: '2026-11-30T08:00:00+07:00' },
  { id: 'sew-k06', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-hitam', workerId: 'wrk-dadan', assignedPcs: 20, returnedUnsewnPcs: 0, sizeBreakdown: { M: 4, L: 6, XL: 10 }, notes: 'Safira Hitam kloter 2', assignedAt: '2026-12-01T08:00:00+07:00' },
  { id: 'sew-k07', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-dusty', workerId: 'wrk-ai', assignedPcs: 30, returnedUnsewnPcs: 0, sizeBreakdown: { S: 6, M: 10, L: 8, XL: 6 }, notes: 'Safira Dusty Rose (sisa 10 belum bagi)', assignedAt: '2026-11-30T09:00:00+07:00' },
  { id: 'sew-k08', spkId: 'spk-kaya-004', spkMotifId: 'spkm-k004-kotak', workerId: 'wrk-cmt-mandiri', assignedPcs: 35, returnedUnsewnPcs: 0, sizeBreakdown: { S: 7, M: 11, L: 10, XL: 7 }, notes: 'Tunik Nadine maklon Mangkubumi', assignedAt: '2026-12-02T08:00:00+07:00' },
  { id: 'sew-k09', spkId: 'spk-kaya-005', spkMotifId: 'spkm-k005-champagne', workerId: 'wrk-cecep', assignedPcs: 25, returnedUnsewnPcs: 0, sizeBreakdown: { ALL: 25 }, notes: 'Abaya Zahra manset kloter 1', assignedAt: '2026-12-03T08:00:00+07:00' },
  { id: 'sew-k09b', spkId: 'spk-kaya-005', spkMotifId: 'spkm-k005-champagne', workerId: 'wrk-neneng', assignedPcs: 15, returnedUnsewnPcs: 0, sizeBreakdown: { ALL: 15 }, notes: 'Abaya Zahra manset kloter 2', assignedAt: '2026-12-03T08:30:00+07:00' },
  { id: 'sew-k10', spkId: 'spk-kaya-006', spkMotifId: 'spkm-k006-oat', workerId: 'wrk-asep', assignedPcs: 30, returnedUnsewnPcs: 0, sizeBreakdown: { S: 10, M: 15, L: 5 }, notes: 'Blouse Kinan kerah Shanghai S-L', assignedAt: '2026-12-04T08:00:00+07:00' },
  { id: 'sew-k11', spkId: 'spk-kaya-006', spkMotifId: 'spkm-k006-oat', workerId: 'wrk-elis', assignedPcs: 20, returnedUnsewnPcs: 0, sizeBreakdown: { L: 10, XL: 10 }, notes: 'Blouse Kinan kerah Shanghai L-XL', assignedAt: '2026-12-04T08:30:00+07:00' },
  { id: 'sew-k12', spkId: 'spk-kaya-007', spkMotifId: 'spkm-k007-salur', workerId: 'wrk-dadan', assignedPcs: 30, returnedUnsewnPcs: 10, sizeBreakdown: { ALL: 30 }, returnedSizeBreakdown: { ALL: 10 }, notes: 'Kulot Arum (10 pcs dioper ke Kang Ujang)', assignedAt: '2026-12-05T08:00:00+07:00' },
  { id: 'sew-k13', spkId: 'spk-kaya-007', spkMotifId: 'spkm-k007-salur', workerId: 'wrk-ujang', assignedPcs: 10, returnedUnsewnPcs: 0, sizeBreakdown: { ALL: 10 }, transferredFromId: 'sew-k12', notes: 'Oper sisa 10 pcs dari Kang Dadan', assignedAt: '2026-12-05T13:30:00+07:00' },
];

export const RICH_BUTTONING_ASSIGNMENTS: ButtoningAssignment[] = [
  { id: 'btn-k01', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', sewingAssignmentId: 'sew-k01', mode: 'combined', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-yani', qtyPcs: 40, titikKancing: 5, completedAt: '2026-11-20T11:00:00+07:00', createdAt: '2026-11-20T08:00:00+07:00' },
  { id: 'btn-k02', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', sewingAssignmentId: 'sew-k02', mode: 'split', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-rudi', qtyPcs: 30, titikKancing: 5, completedAt: '2026-11-20T14:00:00+07:00', createdAt: '2026-11-20T09:00:00+07:00' },
  { id: 'btn-k03', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-floral', sewingAssignmentId: 'sew-k03', mode: 'combined', lubangWorkerId: 'wrk-knc-tati', pasangWorkerId: 'wrk-knc-tati', qtyPcs: 40, titikKancing: 5, completedAt: '2026-11-21T11:00:00+07:00', createdAt: '2026-11-21T08:00:00+07:00' },
  { id: 'btn-k04', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-hitam', sewingAssignmentId: 'sew-k05', mode: 'combined', lubangWorkerId: 'wrk-knc-rudi', pasangWorkerId: 'wrk-knc-rudi', qtyPcs: 40, titikKancing: 6, completedAt: '2026-12-02T11:00:00+07:00', createdAt: '2026-12-02T08:00:00+07:00' },
  { id: 'btn-k05', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-dusty', sewingAssignmentId: 'sew-k07', mode: 'split', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-tati', qtyPcs: 25, titikKancing: 6, completedAt: '2026-12-03T11:00:00+07:00', createdAt: '2026-12-03T08:00:00+07:00' },
  { id: 'btn-k06', spkId: 'spk-kaya-004', spkMotifId: 'spkm-k004-kotak', sewingAssignmentId: 'sew-k08', mode: 'split', lubangWorkerId: 'wrk-knc-rudi', pasangWorkerId: 'wrk-knc-tati', qtyPcs: 30, titikKancing: 7, completedAt: '2026-12-04T11:00:00+07:00', createdAt: '2026-12-04T08:00:00+07:00' },
  { id: 'btn-k07', spkId: 'spk-kaya-006', spkMotifId: 'spkm-k006-oat', sewingAssignmentId: 'sew-k10', mode: 'combined', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-yani', qtyPcs: 30, titikKancing: 4, completedAt: '2026-12-05T13:00:00+07:00', createdAt: '2026-12-05T08:30:00+07:00' },
  { id: 'btn-k08', spkId: 'spk-kaya-006', spkMotifId: 'spkm-k006-oat', sewingAssignmentId: 'sew-k11', mode: 'split', lubangWorkerId: 'wrk-knc-rudi', pasangWorkerId: 'wrk-knc-tati', qtyPcs: 15, titikKancing: 4, completedAt: '2026-12-05T15:00:00+07:00', createdAt: '2026-12-05T10:00:00+07:00' },
];

export const RICH_QC_INPROCESS_LOGS: QcInProcessLog[] = [
  { id: 'qcip-k01', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-hitam', sewingAssignmentId: 'sew-k06', workerId: 'wrk-dadan', sampledPcs: 8, passedPcs: 7, defectPcs: 1, actionNote: 'Setel ulang tegangan sekoci obras lengan', notes: 'Cek meja jahit Blok C pagi', loggedByName: 'Sinta Permata', loggedByRole: 'admin_produksi', inspectedAt: '2026-12-02T10:00:00+07:00' },
  { id: 'qcip-k02', spkId: 'spk-kaya-004', spkMotifId: 'spkm-k004-kotak', sewingAssignmentId: 'sew-k08', workerId: 'wrk-cmt-mandiri', sampledPcs: 10, passedPcs: 10, defectPcs: 0, actionNote: 'Jarak kancing & garis kotak simetris rapi', loggedByName: 'Pak Amin', loggedByRole: 'koordinator_produksi', inspectedAt: '2026-12-03T14:00:00+07:00' },
  { id: 'qcip-k03', spkId: 'spk-kaya-005', spkMotifId: 'spkm-k005-champagne', sewingAssignmentId: 'sew-k09', workerId: 'wrk-cecep', sampledPcs: 8, passedPcs: 7, defectPcs: 1, actionNote: 'Rapikan ujung resleting Jepang leher depan', loggedByName: 'Sinta Permata', loggedByRole: 'admin_produksi', inspectedAt: '2026-12-04T09:30:00+07:00' },
  { id: 'qcip-k04', spkId: 'spk-kaya-006', spkMotifId: 'spkm-k006-oat', sewingAssignmentId: 'sew-k10', workerId: 'wrk-asep', sampledPcs: 10, passedPcs: 10, defectPcs: 0, actionNote: 'Kerah Shanghai berdiri presisi sesuai master sampel', loggedByName: 'Sinta Permata', loggedByRole: 'admin_produksi', inspectedAt: '2026-12-04T15:00:00+07:00' },
  { id: 'qcip-k05', spkId: 'spk-kaya-007', spkMotifId: 'spkm-k007-salur', sewingAssignmentId: 'sew-k12', workerId: 'wrk-dadan', sampledPcs: 6, passedPcs: 5, defectPcs: 1, actionNote: 'Tarik karet pinggang lebih merata agar tidak melintir', loggedByName: 'Pak Amin', loggedByRole: 'koordinator_produksi', inspectedAt: '2026-12-05T10:30:00+07:00' },
];

export const RICH_QC_INSPECTIONS: QcInspection[] = [
  { id: 'qc-k01', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', sewingAssignmentId: 'sew-k01', buttoningAssignmentId: 'btn-k01', passedGradeAPcs: 38, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0.6, gradeBKainPcs: 1, gradeBJahitPcs: 1, gradeBReason: 'kesalahan_penjahit', gradeBReasonBreakdown: { cacat_kain_supplier: 1, kesalahan_penjahit: 1 }, gradeBReasonNote: '1 pcs cacat kain supplier, 1 pcs jahitan meleset', sizeMatrix: { S: { gradeA: 11, gradeB: 1, rework: 0, reject: 0 }, M: { gradeA: 21, gradeB: 1, rework: 0, reject: 0 }, L: { gradeA: 6, gradeB: 0, rework: 0, reject: 0 } }, notes: '38 lolos A (1 kerah sudah ganti permak), 2 Grade B', inspectedAt: '2026-11-21T14:00:00+07:00' },
  { id: 'qc-k02', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', sewingAssignmentId: 'sew-k02', buttoningAssignmentId: 'btn-k02', passedGradeAPcs: 28, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 2, gradeBJahitPcs: 0, gradeBReason: 'cacat_kain_supplier', gradeBReasonBreakdown: { cacat_kain_supplier: 2 }, gradeBReasonNote: '2 pcs bintik tenun kain dari supplier', sizeMatrix: { L: { gradeA: 17, gradeB: 1, rework: 0, reject: 0 }, XL: { gradeA: 11, gradeB: 1, rework: 0, reject: 0 } }, notes: '28 lolos A, 2 bintik tenun kain masuk Grade B', inspectedAt: '2026-11-21T16:00:00+07:00' },
  { id: 'qc-k03', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-floral', sewingAssignmentId: 'sew-k03', buttoningAssignmentId: 'btn-k03', passedGradeAPcs: 40, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, sizeMatrix: { S: { gradeA: 8, gradeB: 0, rework: 0, reject: 0 }, M: { gradeA: 12, gradeB: 0, rework: 0, reject: 0 }, L: { gradeA: 12, gradeB: 0, rework: 0, reject: 0 }, XL: { gradeA: 8, gradeB: 0, rework: 0, reject: 0 } }, notes: 'CMT Berkah lolos 100% Grade A mulus', inspectedAt: '2026-11-22T11:00:00+07:00' },
  { id: 'qc-k04', spkId: 'spk-kaya-002', spkMotifId: 'spkm-k002-mocha', sewingAssignmentId: 'sew-k04', passedGradeAPcs: 48, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 2, gradeBJahitPcs: 0, gradeBReason: 'cacat_kain_supplier', gradeBReasonBreakdown: { cacat_kain_supplier: 2 }, gradeBReasonNote: '2 pcs serat benang kain dari supplier', sizeMatrix: { ALL: { gradeA: 48, gradeB: 2, rework: 0, reject: 0 } }, notes: '48 lolos A, 2 serat benang kain masuk Grade B', inspectedAt: '2026-11-25T14:00:00+07:00' },
  { id: 'qc-k05', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-hitam', sewingAssignmentId: 'sew-k05', buttoningAssignmentId: 'btn-k04', passedGradeAPcs: 35, reworkSeamPcs: 2, reworkPanelPcs: 1, permakMetersUsed: 0.7, gradeBKainPcs: 1, gradeBJahitPcs: 1, gradeBReason: 'kesalahan_penjahit', gradeBReasonBreakdown: { cacat_kain_supplier: 1, kesalahan_penjahit: 1 }, gradeBReasonNote: 'Kelim bawah miring perlu penyesuaian upah', sizeMatrix: { S: { gradeA: 9, gradeB: 0, rework: 1, reject: 0 }, M: { gradeA: 14, gradeB: 1, rework: 1, reject: 0 }, L: { gradeA: 12, gradeB: 1, rework: 1, reject: 0 } }, notes: '35 lolos A, 3 sedang permak meja jahit, 2 Grade B', inspectedAt: '2026-12-02T14:00:00+07:00' },
  { id: 'qc-k06', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-dusty', sewingAssignmentId: 'sew-k07', buttoningAssignmentId: 'btn-k05', passedGradeAPcs: 22, reworkSeamPcs: 1, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 1, gradeBJahitPcs: 0, gradeBReason: 'cacat_kain_supplier', gradeBReasonBreakdown: { cacat_kain_supplier: 1 }, gradeBReasonNote: '1 pcs cacat serat kain supplier', sizeMatrix: { S: { gradeA: 6, gradeB: 0, rework: 0, reject: 0 }, M: { gradeA: 8, gradeB: 1, rework: 1, reject: 0 }, L: { gradeA: 8, gradeB: 0, rework: 0, reject: 0 } }, notes: '22 lolos A, 1 rapikan kelim bawah, 1 Grade B kain', inspectedAt: '2026-12-03T14:30:00+07:00' },
  { id: 'qc-k07', spkId: 'spk-kaya-004', spkMotifId: 'spkm-k004-kotak', sewingAssignmentId: 'sew-k08', buttoningAssignmentId: 'btn-k06', passedGradeAPcs: 24, reworkSeamPcs: 2, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 1, gradeBJahitPcs: 1, gradeBReason: 'kesalahan_penjahit', gradeBReasonBreakdown: { cacat_kain_supplier: 1, kesalahan_penjahit: 1 }, gradeBReasonNote: '1 pcs cacat kain supplier, 1 pcs jahitan kurang rapi', sizeMatrix: { S: { gradeA: 6, gradeB: 0, rework: 1, reject: 0 }, M: { gradeA: 9, gradeB: 1, rework: 1, reject: 0 }, L: { gradeA: 9, gradeB: 1, rework: 0, reject: 0 } }, notes: '24 lolos A siap label FG, 2 Grade B', inspectedAt: '2026-12-04T14:30:00+07:00' },
  { id: 'qc-k08', spkId: 'spk-kaya-005', spkMotifId: 'spkm-k005-champagne', sewingAssignmentId: 'sew-k09', passedGradeAPcs: 18, reworkSeamPcs: 2, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, sizeMatrix: { ALL: { gradeA: 18, gradeB: 0, rework: 2, reject: 0 } }, notes: '18 lolos A menunggu cetak label QR FG', inspectedAt: '2026-12-05T11:00:00+07:00' },
  { id: 'qc-k09', spkId: 'spk-kaya-005', spkMotifId: 'spkm-k005-champagne', sewingAssignmentId: 'sew-k09b', passedGradeAPcs: 10, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, sizeMatrix: { ALL: { gradeA: 10, gradeB: 0, rework: 0, reject: 0 } }, notes: '10 lolos A kloter kedua siap cetak label FG', inspectedAt: '2026-12-05T14:00:00+07:00' },
];

export const RICH_STEAM_ENTRIES: SteamEntry[] = [
  { id: 'stm-k01', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', steamedGradeAPcs: 66, handedToFg: true, steamedAt: '2026-11-22T14:00:00+07:00' },
  { id: 'stm-k02', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-floral', steamedGradeAPcs: 40, handedToFg: true, steamedAt: '2026-11-22T16:00:00+07:00' },
  { id: 'stm-k03', spkId: 'spk-kaya-002', spkMotifId: 'spkm-k002-mocha', steamedGradeAPcs: 48, handedToFg: true, steamedAt: '2026-11-25T16:30:00+07:00' },
  { id: 'stm-k04', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-hitam', steamedGradeAPcs: 30, handedToFg: true, steamedAt: '2026-12-03T11:00:00+07:00' },
  { id: 'stm-k05', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-dusty', steamedGradeAPcs: 20, handedToFg: true, steamedAt: '2026-12-04T10:30:00+07:00' },
  { id: 'stm-k06', spkId: 'spk-kaya-004', spkMotifId: 'spkm-k004-kotak', steamedGradeAPcs: 14, handedToFg: true, steamedAt: '2026-12-05T11:00:00+07:00' },
];
