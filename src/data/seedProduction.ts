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

export const SEED_SPKS: ProductionSpk[] = [
  {
    id: 'spk-2026-001',
    spkCode: 'SPK-2612-001',
    modelId: 'mdl-melisa',
    titikKancing: 5,
    status: 'partial_warehouse',
    notes: 'Produksi reguler Melisa 2 motif (Polkadot & Bunga Aster)',
    createdBy: 'Pak Amin',
    createdAt: '2026-11-28T07:30:00+07:00',
    updatedAt: '2026-12-02T15:00:00+07:00',
  },
  {
    id: 'spk-2026-002',
    spkCode: 'SPK-2612-002',
    modelId: 'mdl-lala',
    titikKancing: 0,
    status: 'partial_warehouse',
    notes: 'Gamis Lala Resleting Crinkle Mocha',
    createdBy: 'Pak Amin',
    createdAt: '2026-11-29T07:45:00+07:00',
    updatedAt: '2026-12-02T16:00:00+07:00',
  },
];

export const SEED_SPK_MOTIFS: SpkMotifItem[] = [
  {
    id: 'spkm-001-polka',
    spkId: 'spk-2026-001',
    motifId: 'mtf-polka-navy',
    targetRolls: 2,
    sizeCutBreakdown: { ALL: 0, S: 10, M: 20, L: 20, XL: 10 },
    totalCutPcs: 60,
    cuttingCompletedAt: '2026-11-28T14:00:00+07:00',
  },
  {
    id: 'spkm-001-floral',
    spkId: 'spk-2026-001',
    motifId: 'mtf-floral-sage',
    targetRolls: 1,
    sizeCutBreakdown: { ALL: 0, S: 10, M: 15, L: 15, XL: 10 },
    totalCutPcs: 50,
    cuttingCompletedAt: '2026-11-28T15:30:00+07:00',
  },
  {
    id: 'spkm-002-mocha',
    spkId: 'spk-2026-002',
    motifId: 'mtf-crinkle-mocha',
    targetRolls: 1,
    sizeCutBreakdown: { ALL: 40, S: 0, M: 0, L: 0, XL: 0 },
    totalCutPcs: 40,
    cuttingCompletedAt: '2026-11-29T14:00:00+07:00',
  },
];

export const SEED_REMNANT_STOCKS: RemnantPermakStock[] = [
  { motifId: 'mtf-polka-navy', balanceMeters: 2.4, updatedAt: '2026-12-01T14:00:00+07:00' },
  { motifId: 'mtf-floral-sage', balanceMeters: 1.5, updatedAt: '2026-11-28T15:30:00+07:00' },
  { motifId: 'mtf-crinkle-mocha', balanceMeters: 0.8, updatedAt: '2026-11-29T14:00:00+07:00' },
];

export const SEED_REMNANT_TXS: RemnantPermakTx[] = [
  {
    id: 'rmtx-01',
    motifId: 'mtf-polka-navy',
    spkId: 'spk-2026-001',
    txType: 'in_from_cutting',
    meters: 3.0,
    notes: 'Sisa gelar potong Polkadot Navy',
    createdAt: '2026-11-28T14:05:00+07:00',
  },
  {
    id: 'rmtx-02',
    motifId: 'mtf-polka-navy',
    spkId: 'spk-2026-001',
    txType: 'used_in_qc_rework',
    meters: 0.6,
    notes: 'Ganti lengan 1 pcs saat QC',
    createdAt: '2026-12-01T14:00:00+07:00',
  },
];

export const SEED_WASTE_LOGS: WasteLog[] = [
  {
    id: 'wst-01',
    spkId: 'spk-2026-001',
    weightKg: 18.5,
    status: 'sold',
    soldDate: '2026-11-30',
    soldAmountRp: 92500,
    buyerNotes: 'Pengepul Majun Kawalu',
    createdAt: '2026-11-28T16:30:00+07:00',
  },
  {
    id: 'wst-02',
    spkId: 'spk-2026-002',
    weightKg: 12.0,
    status: 'stored',
    soldAmountRp: 0,
    buyerNotes: 'Karung perca Crinkle',
    createdAt: '2026-11-29T16:30:00+07:00',
  },
];

export const SEED_SEWING_ASSIGNMENTS: SewingAssignment[] = [
  {
    id: 'sew-001',
    spkId: 'spk-2026-001',
    spkMotifId: 'spkm-001-polka',
    workerId: 'wrk-asep',
    assignedPcs: 40,
    returnedUnsewnPcs: 0,
    sizeBreakdown: { S: 10, M: 17, L: 13 },
    notes: 'Size S, M, L',
    assignedAt: '2026-11-29T08:00:00+07:00',
  },
  {
    id: 'sew-002',
    spkId: 'spk-2026-001',
    spkMotifId: 'spkm-001-floral',
    workerId: 'wrk-elis',
    assignedPcs: 35,
    returnedUnsewnPcs: 0,
    sizeBreakdown: { S: 8, M: 12, L: 10, XL: 5 },
    notes: 'Bunga Aster batch 1',
    assignedAt: '2026-11-29T08:30:00+07:00',
  },
  {
    id: 'sew-003',
    spkId: 'spk-2026-002',
    spkMotifId: 'spkm-002-mocha',
    workerId: 'wrk-ujang',
    assignedPcs: 30,
    returnedUnsewnPcs: 0,
    sizeBreakdown: { ALL: 30 },
    notes: 'Lala Resleting All Size',
    assignedAt: '2026-11-30T08:00:00+07:00',
  },
];

export const SEED_BUTTONING_ASSIGNMENTS: ButtoningAssignment[] = [
  {
    id: 'btn-001',
    spkId: 'spk-2026-001',
    spkMotifId: 'spkm-001-polka',
    sewingAssignmentId: 'sew-001',
    mode: 'combined',
    lubangWorkerId: 'wrk-knc-yani',
    pasangWorkerId: 'wrk-knc-yani',
    qtyPcs: 40,
    titikKancing: 5,
    completedAt: '2026-12-01T11:00:00+07:00',
    createdAt: '2026-12-01T08:00:00+07:00',
  },
  {
    id: 'btn-002',
    spkId: 'spk-2026-001',
    spkMotifId: 'spkm-001-floral',
    sewingAssignmentId: 'sew-002',
    mode: 'split',
    lubangWorkerId: 'wrk-knc-yani',
    pasangWorkerId: 'wrk-knc-rudi',
    qtyPcs: 30,
    titikKancing: 5,
    completedAt: '2026-12-02T11:00:00+07:00',
    createdAt: '2026-12-02T08:00:00+07:00',
  },
];

export const SEED_QC_INSPECTIONS: QcInspection[] = [
  {
    id: 'qc-001',
    spkId: 'spk-2026-001',
    spkMotifId: 'spkm-001-polka',
    sewingAssignmentId: 'sew-001',
    buttoningAssignmentId: 'btn-001',
    passedGradeAPcs: 36,
    reworkSeamPcs: 1,
    reworkPanelPcs: 1,
    permakMetersUsed: 0.6,
    gradeBKainPcs: 1,
    gradeBJahitPcs: 1,
    gradeBReason: 'kesalahan_penjahit',
    gradeBReasonBreakdown: { cacat_kain_supplier: 1, kesalahan_penjahit: 1 },
    gradeBReasonNote: '1 pcs serat kain supplier, 1 pcs jahitan miring',
    sizeMatrix: {
      S: { gradeA: 9, gradeB: 1, rework: 0, reject: 0 },
      M: { gradeA: 15, gradeB: 1, rework: 1, reject: 0 },
      L: { gradeA: 12, gradeB: 0, rework: 1, reject: 0 },
    },
    notes: '36 lolos A, 1 serat kain (B), 1 jahit miring (B), 2 sedang permak',
    inspectedAt: '2026-12-01T14:00:00+07:00',
  },
  {
    id: 'qc-002',
    spkId: 'spk-2026-002',
    spkMotifId: 'spkm-002-mocha',
    sewingAssignmentId: 'sew-003',
    passedGradeAPcs: 25,
    reworkSeamPcs: 0,
    reworkPanelPcs: 0,
    permakMetersUsed: 0,
    gradeBKainPcs: 0,
    gradeBJahitPcs: 0,
    sizeMatrix: {
      ALL: { gradeA: 25, gradeB: 0, rework: 0, reject: 0 },
    },
    notes: 'Lolos QC mulus resleting',
    inspectedAt: '2026-12-02T13:30:00+07:00',
  },
];

export const SEED_STEAM_ENTRIES: SteamEntry[] = [
  {
    id: 'stm-001',
    spkId: 'spk-2026-001',
    spkMotifId: 'spkm-001-polka',
    steamedGradeAPcs: 30,
    handedToFg: true,
    steamedAt: '2026-12-01T16:30:00+07:00',
  },
  {
    id: 'stm-002',
    spkId: 'spk-2026-002',
    spkMotifId: 'spkm-002-mocha',
    steamedGradeAPcs: 5,
    handedToFg: true,
    steamedAt: '2026-12-02T15:30:00+07:00',
  },
];

export const SEED_QC_INPROCESS_LOGS: QcInProcessLog[] = [];
