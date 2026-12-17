import type {
  AuditLogEntry,
  ButtoningAssignment,
  FabricMotif,
  FabricRoll,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  InventoryItem,
  InventoryTransaction,
  MasterModel,
  OutboundLog,
  PieceRateLedgerRow,
  ProductionSpk,
  QcInProcessLog,
  QcInspection,
  RejectInventoryRecord,
  SewingAssignment,
  SpkMotifItem,
  SteamEntry,
  SuratJalanRetur,
} from '../types';
import {
  RICH_INVENTORY_SWATCHES,
  RICH_MODEL_SWATCHES,
  RICH_MOTIF_SWATCHES,
} from './seedRichSwatches';

export const RICH_EXT_MODELS: MasterModel[] = [
  {
    id: 'mdl-kamila', modelCode: 'MDL-KML', modelName: 'Kamila Tunik Plisket Kancing',
    category: 'Tunik Poplin', samplePhotoUrl: RICH_MODEL_SWATCHES['MDL-KML'],
    closureType: 'button', titikKancing: 5, sewingRateRp: 6500, cmtRateRp: 8000,
    lubangRatePerTitikRp: 60, pasangRatePerTitikRp: 60, sellingPriceEstimateRp: 105000,
    isActive: true, createdAt: '2026-11-18T08:00:00+07:00', updatedAt: '2026-12-04T09:00:00+07:00',
  },
  {
    id: 'mdl-rania', modelCode: 'MDL-RNI', modelName: 'Rania Dress Ceruti Lapis',
    category: 'Dress Crinkle', samplePhotoUrl: RICH_MODEL_SWATCHES['MDL-RNI'],
    closureType: 'zipper', titikKancing: 0, sewingRateRp: 8500, cmtRateRp: 10000,
    lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0, sellingPriceEstimateRp: 142000,
    isActive: true, createdAt: '2026-11-19T08:00:00+07:00', updatedAt: '2026-12-04T09:30:00+07:00',
  },
];

export const RICH_EXT_FABRIC_MOTIFS: FabricMotif[] = [
  { id: 'mtf-poplin-floral', fabricTypeId: 'ft-poplin', motifCode: 'MTF-PPLN-003', motifName: 'Sakura Mini', colorVariant: 'Ivory Navy', photoUrl: RICH_MOTIF_SWATCHES['mtf-poplin-floral'], minStockYards: 120, isActive: true, createdAt: '2026-11-18T08:30:00+07:00' },
  { id: 'mtf-linen-terracotta', fabricTypeId: 'ft-linen-angel', motifCode: 'MTF-LNAG-003', motifName: 'Tenun Natural Bata', colorVariant: 'Terracotta', photoUrl: RICH_MOTIF_SWATCHES['mtf-linen-terracotta'], minStockYards: 120, isActive: true, createdAt: '2026-11-18T09:00:00+07:00' },
  { id: 'mtf-crinkle-sage', fabricTypeId: 'ft-crinkle', motifCode: 'MTF-CRKL-004', motifName: 'Polos Airflow Sage', colorVariant: 'Soft Sage', photoUrl: RICH_MOTIF_SWATCHES['mtf-crinkle-sage'], minStockYards: 140, isActive: true, createdAt: '2026-11-19T08:30:00+07:00' },
  { id: 'mtf-shakila-navy', fabricTypeId: 'ft-shakila', motifCode: 'MTF-SHKL-003', motifName: 'Polos Jatuh Midnight', colorVariant: 'Midnight Navy', photoUrl: RICH_MOTIF_SWATCHES['mtf-shakila-navy'], minStockYards: 120, isActive: true, createdAt: '2026-11-19T09:00:00+07:00' },
];

export const RICH_EXT_FABRIC_ROLLS: FabricRoll[] = [
  // SPK-010 (ditunda_kain_cacat): 1 menunggu_terima_retur, 2 menunggu_kembali_rak
  { id: 'r-k35', qrCode: 'ALR-R-001035', motifId: 'mtf-poplin-floral', rollNumber: 1, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'RUANG-PRODUKSI', yardInitial: 100, yardUsedInSpk: 0, yardReturned: 100, pricePerYardRp: 22000, priceStatus: 'confirmed', status: 'menunggu_terima_retur', spkId: 'spk-kaya-010', defectReason: 'Noda cetak luntur di 50 yard pertama', receivedAt: '2026-12-03T08:00:00+07:00', scannedInAt: '2026-12-03T08:30:00+07:00', issuedAt: '2026-12-04T08:00:00+07:00', returnedAt: '2026-12-04T10:00:00+07:00' },
  { id: 'r-k36', qrCode: 'ALR-R-001036', motifId: 'mtf-linen-terracotta', rollNumber: 1, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'BP-C3', yardInitial: 95, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 27000, priceStatus: 'confirmed', status: 'menunggu_kembali_rak', previousSpkIdBeforeReturn: 'spk-kaya-010', returnToRackReason: 'Dikembalikan sementara karena motif pasangan cacat', receivedAt: '2026-12-03T08:30:00+07:00', scannedInAt: '2026-12-03T09:00:00+07:00', issuedAt: '2026-12-04T08:00:00+07:00' },
  { id: 'r-k37', qrCode: 'ALR-R-001037', motifId: 'mtf-linen-terracotta', rollNumber: 2, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'BP-C3', yardInitial: 90, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 27000, priceStatus: 'confirmed', status: 'menunggu_kembali_rak', previousSpkIdBeforeReturn: 'spk-kaya-010', returnToRackReason: 'Dikembalikan ke rak gudang menunggu roll pengganti', receivedAt: '2026-12-03T08:30:00+07:00', scannedInAt: '2026-12-03T09:00:00+07:00', issuedAt: '2026-12-04T08:10:00+07:00' },
  // SPK-011 (partial_warehouse): 1 consumed + 1 selesai_retur refund
  { id: 'r-k38', qrCode: 'ALR-R-001038', motifId: 'mtf-crinkle-sage', rollNumber: 1, supplierName: 'PT Sandang Priangan Abadi', rackLocation: 'BP-B3', yardInitial: 100, yardUsedInSpk: 100, yardReturned: 0, pricePerYardRp: 25000, priceStatus: 'confirmed', status: 'consumed_in_spk', spkId: 'spk-kaya-011', receivedAt: '2026-11-29T08:00:00+07:00', scannedInAt: '2026-11-29T08:30:00+07:00', issuedAt: '2026-11-30T08:00:00+07:00' },
  { id: 'r-k39', qrCode: 'ALR-R-001039', motifId: 'mtf-crinkle-sage', rollNumber: 2, supplierName: 'PT Sandang Priangan Abadi', rackLocation: 'BP-RETUR-01', yardInitial: 100, yardUsedInSpk: 20, yardReturned: 80, pricePerYardRp: 25000, priceStatus: 'confirmed', status: 'selesai_retur', spkId: 'spk-kaya-011', sjReturId: 'sjr-kaya-004', defectReason: 'Belang warna gulungan akhir 80 yard', receivedAt: '2026-11-29T08:00:00+07:00', scannedInAt: '2026-11-29T08:30:00+07:00', issuedAt: '2026-11-30T08:00:00+07:00', returnedAt: '2026-11-30T11:20:00+07:00' },
  // SPK-012 (in_progress): 1 consumed_in_spk (already cut 40 pcs)
  { id: 'r-k40', qrCode: 'ALR-R-001040', motifId: 'mtf-shakila-navy', rollNumber: 1, supplierName: 'PT Mulia Tenun Rancaekek', rackLocation: 'BP-D3', yardInitial: 100, yardUsedInSpk: 100, yardReturned: 0, pricePerYardRp: 26000, priceStatus: 'confirmed', status: 'consumed_in_spk', spkId: 'spk-kaya-012', receivedAt: '2026-12-03T08:00:00+07:00', scannedInAt: '2026-12-03T08:30:00+07:00', issuedAt: '2026-12-04T08:00:00+07:00' },
  // Extra in_stock & pending_scan_in rolls
  { id: 'r-k41', qrCode: 'ALR-R-001041', motifId: 'mtf-poplin-floral', rollNumber: 2, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'BP-C1', yardInitial: 140, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 22000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-12-05T08:00:00+07:00', scannedInAt: '2026-12-05T08:30:00+07:00' },
  { id: 'r-k42', qrCode: 'ALR-R-001042', motifId: 'mtf-linen-terracotta', rollNumber: 3, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'BP-C3', yardInitial: 130, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 27000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-12-05T08:30:00+07:00', scannedInAt: '2026-12-05T09:00:00+07:00' },
  { id: 'r-k43', qrCode: 'ALR-R-001043', motifId: 'mtf-crinkle-sage', rollNumber: 3, supplierName: 'PT Sandang Priangan Abadi', rackLocation: 'BP-B3', yardInitial: 150, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 25000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-12-05T09:00:00+07:00', scannedInAt: '2026-12-05T09:30:00+07:00' },
  { id: 'r-k44', qrCode: 'ALR-R-001044', motifId: 'mtf-shakila-navy', rollNumber: 2, supplierName: 'PT Mulia Tenun Rancaekek', rackLocation: 'BP-D3', yardInitial: 125, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 26000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-12-05T10:00:00+07:00', scannedInAt: '2026-12-05T10:30:00+07:00' },
  { id: 'r-k45', qrCode: 'ALR-R-001045', motifId: 'mtf-poplin-floral', rollNumber: 3, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'AREA-TERIMA', yardInitial: 110, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 22000, priceStatus: 'confirmed', status: 'pending_scan_in', receivedAt: '2026-12-06T08:25:00+07:00' },
  { id: 'r-k46', qrCode: 'ALR-R-001046', motifId: 'mtf-shakila-navy', rollNumber: 3, supplierName: 'PT Mulia Tenun Rancaekek', rackLocation: 'AREA-TERIMA', yardInitial: 105, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 0, priceStatus: 'pending_finance', status: 'pending_scan_in', receivedAt: '2026-12-06T08:30:00+07:00' },
];

export const RICH_EXT_SURAT_JALAN_RETURS: SuratJalanRetur[] = [
  {
    id: 'sjr-kaya-004',
    sjNumber: 'SJR-ALR-0004',
    supplierName: 'PT Sandang Priangan Abadi',
    status: 'selesai_retur',
    settlementType: 'refund',
    settlementAmountRp: 2_000_000,
    rollIds: ['r-k39'],
    notes: 'Pengembalian dana transfer bank untuk 80 yard Airflow Sage belang',
    shippedAt: '2026-12-01T09:30:00+07:00',
    shippedBy: 'Dedi Kurniawan',
    settledAt: '2026-12-04T15:00:00+07:00',
    settledBy: 'Rina Rahmawati',
    createdAt: '2026-11-30T14:00:00+07:00',
  },
];

export const RICH_EXT_SPKS: ProductionSpk[] = [
  {
    id: 'spk-kaya-010', spkCode: 'SPK-2612-010', modelId: 'mdl-kamila', titikKancing: 5,
    status: 'ditunda_kain_cacat', notes: 'Ditunda karena roll Sakura Mini luntur (menunggu dijemput retur); 2 roll pasangan menunggu kembali ke rak',
    pausedAt: '2026-12-04T10:15:00+07:00', pauseReason: 'Noda cetak luntur pada motif Sakura Mini',
    createdBy: 'Pak Amin', createdAt: '2026-12-04T07:30:00+07:00', updatedAt: '2026-12-04T10:15:00+07:00',
  },
  {
    id: 'spk-kaya-011', spkCode: 'SPK-2612-011', modelId: 'mdl-rania', titikKancing: 0,
    status: 'partial_warehouse', notes: 'Rania Dress Airflow Sage — batch FG per ukuran S/M/L/XL & 2 pcs reject tercatat',
    createdBy: 'Pak Amin', createdAt: '2026-11-30T07:30:00+07:00', updatedAt: '2026-12-05T15:00:00+07:00',
  },
  {
    id: 'spk-kaya-012', spkCode: 'SPK-2612-012', modelId: 'mdl-kamila', titikKancing: 5,
    status: 'in_progress', notes: 'Kamila Tunik Shakila Navy — oper jahit antar penjahit & antrean rework QC aktif',
    createdBy: 'Pak Amin', createdAt: '2026-12-04T07:45:00+07:00', updatedAt: '2026-12-05T16:15:00+07:00',
  },
];

export const RICH_EXT_SPK_MOTIFS: SpkMotifItem[] = [
  { id: 'spkm-k010-sakura', spkId: 'spk-kaya-010', motifId: 'mtf-poplin-floral', targetRolls: 1, sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 0 },
  { id: 'spkm-k010-bata', spkId: 'spk-kaya-010', motifId: 'mtf-linen-terracotta', targetRolls: 2, sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 0 },
  { id: 'spkm-k011-sage', spkId: 'spk-kaya-011', motifId: 'mtf-crinkle-sage', targetRolls: 2, sizeCutBreakdown: { ALL: 0, S: 8, M: 12, L: 12, XL: 8 }, totalCutPcs: 40, cuttingCompletedAt: '2026-11-30T15:00:00+07:00' },
  { id: 'spkm-k012-navy', spkId: 'spk-kaya-012', motifId: 'mtf-shakila-navy', targetRolls: 1, sizeCutBreakdown: { ALL: 0, S: 10, M: 10, L: 10, XL: 10 }, totalCutPcs: 40, cuttingCompletedAt: '2026-12-04T15:00:00+07:00' },
];

export const RICH_EXT_SEWING_ASSIGNMENTS: SewingAssignment[] = [
  { id: 'sew-k14', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', workerId: 'wrk-siti', assignedPcs: 20, returnedUnsewnPcs: 0, sizeBreakdown: { S: 8, M: 12 }, notes: 'Rania Sage size S & M', assignedAt: '2026-12-01T08:00:00+07:00' },
  { id: 'sew-k15', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', workerId: 'wrk-iwan', assignedPcs: 20, returnedUnsewnPcs: 0, sizeBreakdown: { L: 12, XL: 8 }, notes: 'Rania Sage size L & XL', assignedAt: '2026-12-01T08:30:00+07:00' },
  { id: 'sew-k16', spkId: 'spk-kaya-012', spkMotifId: 'spkm-k012-navy', workerId: 'wrk-dewi', assignedPcs: 30, returnedUnsewnPcs: 10, sizeBreakdown: { S: 10, M: 10, L: 10 }, returnedSizeBreakdown: { L: 10 }, notes: 'Tunik Kamila (10 pcs dioper ke Mang Endang)', assignedAt: '2026-12-05T08:00:00+07:00' },
  { id: 'sew-k17', spkId: 'spk-kaya-012', spkMotifId: 'spkm-k012-navy', workerId: 'wrk-endang', assignedPcs: 10, returnedUnsewnPcs: 0, sizeBreakdown: { L: 10 }, transferredFromId: 'sew-k16', notes: 'Oper 10 pcs dari Teh Dewi', assignedAt: '2026-12-05T11:30:00+07:00' },
];

export const RICH_EXT_BUTTONING_ASSIGNMENTS: ButtoningAssignment[] = [
  { id: 'btn-k09', spkId: 'spk-kaya-012', spkMotifId: 'spkm-k012-navy', sewingAssignmentId: 'sew-k16', mode: 'combined', lubangWorkerId: 'wrk-knc-wati', pasangWorkerId: 'wrk-knc-wati', qtyPcs: 10, titikKancing: 5, completedAt: '2026-12-05T14:00:00+07:00', createdAt: '2026-12-05T10:30:00+07:00' },
];

export const RICH_EXT_QC_INPROCESS_LOGS: QcInProcessLog[] = [
  { id: 'qcip-k06', spkId: 'spk-kaya-012', spkMotifId: 'spkm-k012-navy', sewingAssignmentId: 'sew-k16', workerId: 'wrk-dewi', sampledPcs: 6, passedPcs: 4, defectPcs: 2, actionNote: 'Rapikan lipatan plisket bahu kiri sebelum lanjut kancing', loggedByName: 'Sinta Permata', loggedByRole: 'admin_produksi', inspectedAt: '2026-12-05T13:00:00+07:00' },
];

export const RICH_EXT_QC_INSPECTIONS: QcInspection[] = [
  {
    id: 'qc-k10', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', sewingAssignmentId: 'sew-k14',
    passedGradeAPcs: 16, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
    gradeBKainPcs: 3, gradeBJahitPcs: 0, rejectTailorPcs: 1,
    gradeBReason: 'cacat_kain_supplier', gradeBReasonBreakdown: { cacat_kain_supplier: 3 }, gradeBReasonNote: '3 pcs noda/serat kain dari supplier',
    rejectReasonNote: 'Sobek gunting di dekat resleting depan', generatedRejectId: 'rej-k01',
    sizeMatrix: { S: { gradeA: 8, gradeB: 0, rework: 0, reject: 0 }, M: { gradeA: 8, gradeB: 3, rework: 0, reject: 1 } },
    fgTrackingMode: 'batch', generatedBatchIds: ['fgb-k12', 'fgb-k13', 'fgb-k16'],
    notes: '16 lolos A, 3 Grade B kain, 1 reject di area reject', inspectedAt: '2026-12-03T15:00:00+07:00',
  },
  {
    id: 'qc-k11', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', sewingAssignmentId: 'sew-k15',
    passedGradeAPcs: 16, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
    gradeBKainPcs: 2, gradeBJahitPcs: 1, rejectTailorPcs: 1,
    gradeBReason: 'kesalahan_penjahit', gradeBReasonBreakdown: { cacat_kain_supplier: 2, kesalahan_penjahit: 1 }, gradeBReasonNote: 'Jahitan samping mengerut',
    rejectReasonNote: 'Kerah miring parah tidak bisa dipermak', generatedRejectId: 'rej-k02',
    sizeMatrix: { L: { gradeA: 8, gradeB: 3, rework: 0, reject: 1 }, XL: { gradeA: 8, gradeB: 0, rework: 0, reject: 0 } },
    fgTrackingMode: 'batch', generatedBatchIds: ['fgb-k14', 'fgb-k15', 'fgb-k17'],
    notes: '16 lolos A, 3 Grade B, 1 reject dialihkan ke majun BS', inspectedAt: '2026-12-03T16:30:00+07:00',
  },
  {
    id: 'qc-k12', spkId: 'spk-kaya-012', spkMotifId: 'spkm-k012-navy', sewingAssignmentId: 'sew-k16',
    passedGradeAPcs: 0, reworkSeamPcs: 3, reworkPanelPcs: 0, permakMetersUsed: 0,
    gradeBKainPcs: 0, gradeBJahitPcs: 0,
    sizeMatrix: { S: { gradeA: 0, gradeB: 0, rework: 1, reject: 0 }, M: { gradeA: 0, gradeB: 0, rework: 2, reject: 0 } },
    notes: '3 pcs dikembalikan ke Teh Dewi untuk perbaikan jahitan plisket', inspectedAt: '2026-12-05T16:00:00+07:00',
  },
];

export const RICH_EXT_REJECT_RECORDS: RejectInventoryRecord[] = [
  {
    id: 'rej-k01', rejectCode: 'REJ-00001', qcInspectionId: 'qc-k10',
    spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', sewingAssignmentId: 'sew-k14', workerId: 'wrk-siti',
    qtyPcs: 1, sizeBreakdown: { M: 1 }, storageLocation: 'BP-REJECT-01', dispositionStatus: 'di_karantina',
    reasonNote: 'Sobek gunting di dekat resleting depan',
    createdAt: '2026-12-03T15:00:00+07:00', updatedAt: '2026-12-03T15:00:00+07:00', updatedBy: 'Sinta Permata',
  },
  {
    id: 'rej-k02', rejectCode: 'REJ-00002', qcInspectionId: 'qc-k11',
    spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', sewingAssignmentId: 'sew-k15', workerId: 'wrk-iwan',
    qtyPcs: 1, sizeBreakdown: { L: 1 }, storageLocation: 'BP-REJECT-01', dispositionStatus: 'dialihkan_majun_bs',
    reasonNote: 'Kerah miring parah tidak bisa dipermak', dispositionNote: 'Dialihkan ke karung majun BS',
    createdAt: '2026-12-03T16:30:00+07:00', updatedAt: '2026-12-04T09:00:00+07:00', updatedBy: 'Sinta Permata',
  },
];

export const RICH_EXT_STEAM_ENTRIES: SteamEntry[] = [
  { id: 'stm-k07', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', steamedGradeAPcs: 32, handedToFg: true, steamedAt: '2026-12-04T09:00:00+07:00' },
];

export const RICH_EXT_FG_BATCHES: FinishedGoodsBatch[] = [
  { id: 'fgb-k12', batchQr: 'ALR-B-00212', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', grade: 'A', trackingMode: 'batch', sizeLabel: 'S', rackLocation: 'BP-FG-A3', initialPcs: 8, inStockPcs: 4, shippedPcs: 4, status: 'in_stock', createdAt: '2026-12-04T09:05:00+07:00', scannedInAt: '2026-12-04T11:00:00+07:00' },
  { id: 'fgb-k13', batchQr: 'ALR-B-00213', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', grade: 'A', trackingMode: 'per_pcs', sizeLabel: 'M', rackLocation: 'BP-FG-A3', initialPcs: 8, inStockPcs: 4, shippedPcs: 4, status: 'in_stock', createdAt: '2026-12-04T09:06:00+07:00', scannedInAt: '2026-12-04T11:05:00+07:00' },
  { id: 'fgb-k14', batchQr: 'ALR-B-00214', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', grade: 'A', trackingMode: 'batch', sizeLabel: 'L', rackLocation: 'BP-FG-A3', initialPcs: 8, inStockPcs: 0, shippedPcs: 0, status: 'pending_scan_in', createdAt: '2026-12-04T09:07:00+07:00' },
  { id: 'fgb-k15', batchQr: 'ALR-B-00215', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', grade: 'A', trackingMode: 'batch', sizeLabel: 'XL', rackLocation: 'BP-FG-A3', initialPcs: 8, inStockPcs: 8, shippedPcs: 0, status: 'in_stock', createdAt: '2026-12-04T09:08:00+07:00', scannedInAt: '2026-12-04T11:10:00+07:00' },
  { id: 'fgb-k16', batchQr: 'ALR-B-00216', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', grade: 'B', trackingMode: 'batch', sizeLabel: 'M', rackLocation: 'BP-FG-GRADE-B', initialPcs: 3, inStockPcs: 3, shippedPcs: 0, status: 'in_stock', createdAt: '2026-12-04T09:09:00+07:00', scannedInAt: '2026-12-04T11:15:00+07:00' },
  { id: 'fgb-k17', batchQr: 'ALR-B-00217', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', grade: 'B', trackingMode: 'batch', sizeLabel: 'L', rackLocation: 'BP-FG-GRADE-B', initialPcs: 3, inStockPcs: 0, shippedPcs: 0, status: 'pending_scan_in', createdAt: '2026-12-04T09:10:00+07:00' },
];

export const RICH_EXT_FG_UNITS: FinishedGoodsUnit[] = Array.from({ length: 8 }, (_, idx) => {
  const i = idx + 1;
  const isShipped = i <= 4;
  return {
    id: `fgu-k13-${String(i).padStart(3, '0')}`,
    unitQr: `ALR-U-213${String(i).padStart(4, '0')}`,
    batchId: 'fgb-k13',
    sizeLabel: 'M',
    status: isShipped ? 'shipped' : 'in_stock',
    scannedInAt: '2026-12-04T11:05:00+07:00',
    ...(isShipped ? { shippedAt: '2026-12-05T14:30:00+07:00' } : {}),
  };
});

export const RICH_EXT_OUTBOUND_LOGS: OutboundLog[] = [
  { id: 'out-k07', batchId: 'fgb-k12', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', grade: 'A', qtyPcs: 4, destination: 'Shopee — Resi SPX-ALR-261201', unitQrs: [], shippedAt: '2026-12-05T10:20:00+07:00' },
  { id: 'out-k08', batchId: 'fgb-k13', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', grade: 'A', qtyPcs: 4, destination: 'TikTok Shop — Resi JNT-ALR-261202', unitQrs: ['ALR-U-2130001', 'ALR-U-2130002', 'ALR-U-2130003', 'ALR-U-2130004'], shippedAt: '2026-12-05T14:30:00+07:00' },
];

export const RICH_EXT_INVENTORY_ITEMS: InventoryItem[] = [
  { id: 'inv-renda-meter', skuCode: 'ACC-RND-MTR', name: 'Renda Brokat Tepi (Meteran)', category: 'aksesoris', unit: 'meter', currentStock: 12.5, minStock: 10, unitPriceRp: 18000, rackLocation: 'BP-ACC-02', photoUrl: RICH_INVENTORY_SWATCHES['ACC-RND-MTR'], updatedAt: '2026-12-04T15:00:00+07:00' },
  { id: 'inv-size-label', skuCode: 'ACC-LBL-SZ', name: 'Label Ukuran Woven S-XL', category: 'aksesoris', unit: 'roll', currentStock: 15, minStock: 8, unitPriceRp: 0, rackLocation: 'BP-ACC-02', photoUrl: RICH_INVENTORY_SWATCHES['ACC-LBL-SZ'], updatedAt: '2026-12-05T11:00:00+07:00' },
  { id: 'inv-stiker-thermal', skuCode: 'KEM-STG-ALR', name: 'Kertas Stiker Thermal 50x30mm', category: 'kemasan', unit: 'roll', currentStock: 18, minStock: 10, unitPriceRp: 14500, rackLocation: 'BP-KMS-02', photoUrl: RICH_INVENTORY_SWATCHES['KEM-STG-ALR'], updatedAt: '2026-12-05T12:00:00+07:00' },
];

export const RICH_EXT_INVENTORY_TXS: InventoryTransaction[] = [
  { id: 'itx-k42', itemId: 'inv-renda-meter', txType: 'in', allocationTarget: 'umum', qty: 20, unitPriceRp: 18000, notes: 'Belanja renda brokat tepi meteran', createdAt: '2026-11-28T09:00:00+07:00' },
  { id: 'itx-k43', itemId: 'inv-renda-meter', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-011', qty: 8.5, unitPriceRp: 18000, notes: 'Alokasi renda brokat SPK-2612-011 Rania', createdAt: '2026-12-01T09:00:00+07:00' },
  { id: 'itx-k44', itemId: 'inv-renda-meter', txType: 'return_from_spk', allocationTarget: 'spk', spkId: 'spk-kaya-011', qty: 1, unitPriceRp: 18000, notes: 'Pengembalian sisa 1 meter renda SPK-2612-011', createdAt: '2026-12-04T15:00:00+07:00' },
  { id: 'itx-k45', itemId: 'inv-size-label', txType: 'in', allocationTarget: 'umum', qty: 15, unitPriceRp: 0, notes: 'Barang baru masuk, menunggu faktur Finance', createdAt: '2026-12-05T11:00:00+07:00' },
  { id: 'itx-k46', itemId: 'inv-stiker-thermal', txType: 'in', allocationTarget: 'umum', qty: 20, unitPriceRp: 14500, notes: 'Stok awal stiker thermal QR 50x30mm', createdAt: '2026-11-20T09:00:00+07:00' },
  { id: 'itx-k47', itemId: 'inv-stiker-thermal', txType: 'out', allocationTarget: 'umum', qty: 2, unitPriceRp: 14500, notes: 'Pemakaian cetak label thermal meja QC & Gudang', createdAt: '2026-12-05T12:00:00+07:00' },
];

export const RICH_EXT_PIECE_RATE_LEDGER: PieceRateLedgerRow[] = [
  { id: 'prl-k33', qcInspectionId: 'qc-k10', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', modelId: 'mdl-rania', workerId: 'wrk-siti', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 16, titikKancing: 0, unitRateRp: 8500, adjustmentRp: 0, grossPayRp: 136000, status: 'unpaid', earnedAt: '2026-12-03T15:00:00+07:00' },
  { id: 'prl-k34', qcInspectionId: 'qc-k10', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', modelId: 'mdl-rania', workerId: 'wrk-siti', roleCategory: 'sewing', gradeAttributed: 'B', qtyPcs: 3, titikKancing: 0, unitRateRp: 8500, adjustmentRp: 0, grossPayRp: 25500, status: 'unpaid', gradeBReason: 'cacat_kain_supplier', gradeBReasonNote: 'Noda/serat kain dari supplier (tanpa potongan)', needsTailorFaultAdjustment: false, earnedAt: '2026-12-03T15:00:00+07:00' },
  { id: 'prl-k35', qcInspectionId: 'qc-k11', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', modelId: 'mdl-rania', workerId: 'wrk-iwan', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 16, titikKancing: 0, unitRateRp: 8500, adjustmentRp: 0, grossPayRp: 136000, status: 'unpaid', earnedAt: '2026-12-03T16:30:00+07:00' },
  { id: 'prl-k36', qcInspectionId: 'qc-k11', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', modelId: 'mdl-rania', workerId: 'wrk-iwan', roleCategory: 'sewing', gradeAttributed: 'B', qtyPcs: 1, titikKancing: 0, unitRateRp: 8500, adjustmentRp: 0, grossPayRp: 8500, status: 'unpaid', gradeBReason: 'kesalahan_penjahit', gradeBReasonNote: 'Jahitan samping mengerut', needsTailorFaultAdjustment: true, earnedAt: '2026-12-03T16:30:00+07:00' },
  { id: 'prl-k36b', qcInspectionId: 'qc-k11', spkId: 'spk-kaya-011', spkMotifId: 'spkm-k011-sage', modelId: 'mdl-rania', workerId: 'wrk-iwan', roleCategory: 'sewing', gradeAttributed: 'B', qtyPcs: 2, titikKancing: 0, unitRateRp: 8500, adjustmentRp: 0, grossPayRp: 17000, status: 'unpaid', gradeBReason: 'cacat_kain_supplier', gradeBReasonNote: '2 pcs cacat kain supplier (tanpa potongan)', needsTailorFaultAdjustment: false, earnedAt: '2026-12-03T16:30:00+07:00' },
];

export const RICH_EXT_AUDIT_LOGS: AuditLogEntry[] = [
  { id: 'aud-k14', actorName: 'Dedi Kurniawan', actorRole: 'admin_gudang', actionCode: 'GRN_FABRIC_ROLLS', entityType: 'fabric_motifs', entityId: 'mtf-shakila-navy', summary: 'Menerima 1 roll Polos Jatuh Midnight di AREA-TERIMA (harga menunggu konfirmasi Finance)', createdAt: '2026-12-06T08:30:00+07:00' },
  { id: 'aud-k13', actorName: 'Sinta Permata', actorRole: 'admin_produksi', actionCode: 'QC_INSPECTION', entityType: 'qc_inspections', entityId: 'qc-k12', summary: 'Final QC SPK-2612-012 Kamila Tunik: 3 Pcs masuk antrean rework ke Teh Dewi', createdAt: '2026-12-05T16:00:00+07:00' },
  { id: 'aud-k12', actorName: 'Dedi Kurniawan', actorRole: 'admin_gudang', actionCode: 'OUTBOUND_FG', entityType: 'outbound_logs', entityId: 'out-k08', summary: 'Kirim 4 Pcs Rania Dress Sage Size M (per-pcs) via TikTok Shop', createdAt: '2026-12-05T14:30:00+07:00' },
  { id: 'aud-k11', actorName: 'Rina Rahmawati', actorRole: 'admin_finance', actionCode: 'SJ_RETUR_SETTLED', entityType: 'surat_jalan_retur', entityId: 'sjr-kaya-004', summary: 'Tahap Finance selesai penyelesaian: SJR-ALR-0004 -> Selesai Retur (Pengembalian Dana) oleh Rina Rahmawati', createdAt: '2026-12-04T15:00:00+07:00' },
];
