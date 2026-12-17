import type { AuditLogEntry, PayrollRun, PieceRateLedgerRow } from '../types';

export const RICH_PIECE_RATE_LEDGER: PieceRateLedgerRow[] = [
  // Paid in prun-kaya-001 (2026-11-16..2026-11-23)
  { id: 'prl-k01', qcInspectionId: 'qc-k01', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', modelId: 'mdl-melisa', workerId: 'wrk-asep', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 38, titikKancing: 5, unitRateRp: 6500, adjustmentRp: 0, grossPayRp: 247000, status: 'paid', payrollRunId: 'prun-kaya-001', earnedAt: '2026-11-21T14:00:00+07:00', paidAt: '2026-11-23T17:00:00+07:00' },
  { id: 'prl-k02', qcInspectionId: 'qc-k01', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', modelId: 'mdl-melisa', workerId: 'wrk-asep', roleCategory: 'sewing', gradeAttributed: 'B', qtyPcs: 1, titikKancing: 5, unitRateRp: 6500, adjustmentRp: 0, grossPayRp: 6500, status: 'paid', payrollRunId: 'prun-kaya-001', earnedAt: '2026-11-21T14:00:00+07:00', paidAt: '2026-11-23T17:00:00+07:00' },
  { id: 'prl-k03', qcInspectionId: 'qc-k01', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', modelId: 'mdl-melisa', workerId: 'wrk-knc-yani', roleCategory: 'button_combined', gradeAttributed: 'A', qtyPcs: 38, titikKancing: 5, unitRateRp: 120, adjustmentRp: 0, grossPayRp: 22800, status: 'paid', payrollRunId: 'prun-kaya-001', earnedAt: '2026-11-21T14:00:00+07:00', paidAt: '2026-11-23T17:00:00+07:00' },
  { id: 'prl-k04', qcInspectionId: 'qc-k01', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', modelId: 'mdl-melisa', workerId: 'wrk-knc-yani', roleCategory: 'button_combined', gradeAttributed: 'B', qtyPcs: 2, titikKancing: 5, unitRateRp: 120, adjustmentRp: 0, grossPayRp: 1200, status: 'paid', payrollRunId: 'prun-kaya-001', earnedAt: '2026-11-21T14:00:00+07:00', paidAt: '2026-11-23T17:00:00+07:00' },
  { id: 'prl-k05', qcInspectionId: 'qc-k02', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', modelId: 'mdl-melisa', workerId: 'wrk-elis', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 28, titikKancing: 5, unitRateRp: 6500, adjustmentRp: 0, grossPayRp: 182000, status: 'paid', payrollRunId: 'prun-kaya-001', earnedAt: '2026-11-21T16:00:00+07:00', paidAt: '2026-11-23T17:00:00+07:00' },
  { id: 'prl-k06', qcInspectionId: 'qc-k02', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', modelId: 'mdl-melisa', workerId: 'wrk-elis', roleCategory: 'sewing', gradeAttributed: 'B', qtyPcs: 2, titikKancing: 5, unitRateRp: 6500, adjustmentRp: 0, grossPayRp: 13000, status: 'paid', payrollRunId: 'prun-kaya-001', earnedAt: '2026-11-21T16:00:00+07:00', paidAt: '2026-11-23T17:00:00+07:00' },
  { id: 'prl-k07', qcInspectionId: 'qc-k02', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', modelId: 'mdl-melisa', workerId: 'wrk-knc-yani', roleCategory: 'button_lubang', gradeAttributed: 'A', qtyPcs: 28, titikKancing: 5, unitRateRp: 60, adjustmentRp: 0, grossPayRp: 8400, status: 'paid', payrollRunId: 'prun-kaya-001', earnedAt: '2026-11-21T16:00:00+07:00', paidAt: '2026-11-23T17:00:00+07:00' },
  { id: 'prl-k08', qcInspectionId: 'qc-k02', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', modelId: 'mdl-melisa', workerId: 'wrk-knc-rudi', roleCategory: 'button_pasang', gradeAttributed: 'A', qtyPcs: 28, titikKancing: 5, unitRateRp: 60, adjustmentRp: 0, grossPayRp: 8400, status: 'paid', payrollRunId: 'prun-kaya-001', earnedAt: '2026-11-21T16:00:00+07:00', paidAt: '2026-11-23T17:00:00+07:00' },
  { id: 'prl-k09', qcInspectionId: 'qc-k02', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', modelId: 'mdl-melisa', workerId: 'wrk-knc-yani', roleCategory: 'button_lubang', gradeAttributed: 'B', qtyPcs: 2, titikKancing: 5, unitRateRp: 60, adjustmentRp: 0, grossPayRp: 600, status: 'paid', payrollRunId: 'prun-kaya-001', earnedAt: '2026-11-21T16:00:00+07:00', paidAt: '2026-11-23T17:00:00+07:00' },
  { id: 'prl-k10', qcInspectionId: 'qc-k02', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', modelId: 'mdl-melisa', workerId: 'wrk-knc-rudi', roleCategory: 'button_pasang', gradeAttributed: 'B', qtyPcs: 2, titikKancing: 5, unitRateRp: 60, adjustmentRp: 0, grossPayRp: 600, status: 'paid', payrollRunId: 'prun-kaya-001', earnedAt: '2026-11-21T16:00:00+07:00', paidAt: '2026-11-23T17:00:00+07:00' },
  { id: 'prl-k11', qcInspectionId: 'qc-k03', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-floral', modelId: 'mdl-melisa', workerId: 'wrk-cmt-berkah', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 40, titikKancing: 5, unitRateRp: 8000, adjustmentRp: 15000, adjustmentNote: 'Bonus ketepatan waktu kirim maklon', grossPayRp: 335000, status: 'paid', payrollRunId: 'prun-kaya-001', earnedAt: '2026-11-22T11:00:00+07:00', paidAt: '2026-11-23T17:00:00+07:00' },
  { id: 'prl-k12', qcInspectionId: 'qc-k03', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-floral', modelId: 'mdl-melisa', workerId: 'wrk-knc-tati', roleCategory: 'button_combined', gradeAttributed: 'A', qtyPcs: 40, titikKancing: 5, unitRateRp: 120, adjustmentRp: 0, grossPayRp: 24000, status: 'paid', payrollRunId: 'prun-kaya-001', earnedAt: '2026-11-22T11:00:00+07:00', paidAt: '2026-11-23T17:00:00+07:00' },
  // Paid in prun-kaya-002 (2026-11-24..2026-11-30)
  { id: 'prl-k13', qcInspectionId: 'qc-k04', spkId: 'spk-kaya-002', spkMotifId: 'spkm-k002-mocha', modelId: 'mdl-lala', workerId: 'wrk-ujang', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 48, titikKancing: 0, unitRateRp: 7500, adjustmentRp: 0, grossPayRp: 360000, status: 'paid', payrollRunId: 'prun-kaya-002', earnedAt: '2026-11-25T14:00:00+07:00', paidAt: '2026-11-30T17:00:00+07:00' },
  { id: 'prl-k14', qcInspectionId: 'qc-k04', spkId: 'spk-kaya-002', spkMotifId: 'spkm-k002-mocha', modelId: 'mdl-lala', workerId: 'wrk-ujang', roleCategory: 'sewing', gradeAttributed: 'B', qtyPcs: 2, titikKancing: 0, unitRateRp: 7500, adjustmentRp: 0, grossPayRp: 15000, status: 'paid', payrollRunId: 'prun-kaya-002', earnedAt: '2026-11-25T14:00:00+07:00', paidAt: '2026-11-30T17:00:00+07:00' },
  // Unpaid December rows (18 rows across tailors, CMT, and buttoners)
  { id: 'prl-k15', qcInspectionId: 'qc-k05', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-hitam', modelId: 'mdl-safira', workerId: 'wrk-neneng', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 35, titikKancing: 6, unitRateRp: 8000, adjustmentRp: 0, grossPayRp: 280000, status: 'unpaid', earnedAt: '2026-12-02T14:00:00+07:00' },
  { id: 'prl-k16', qcInspectionId: 'qc-k05', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-hitam', modelId: 'mdl-safira', workerId: 'wrk-neneng', roleCategory: 'sewing', gradeAttributed: 'B', qtyPcs: 1, titikKancing: 6, unitRateRp: 8000, adjustmentRp: 0, grossPayRp: 8000, status: 'unpaid', gradeBReason: 'kesalahan_penjahit', gradeBReasonNote: 'Kelim bawah miring perlu penyesuaian upah', needsTailorFaultAdjustment: true, earnedAt: '2026-12-02T14:00:00+07:00' },
  { id: 'prl-k17', qcInspectionId: 'qc-k05', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-hitam', modelId: 'mdl-safira', workerId: 'wrk-knc-rudi', roleCategory: 'button_combined', gradeAttributed: 'A', qtyPcs: 35, titikKancing: 6, unitRateRp: 120, adjustmentRp: 0, grossPayRp: 25200, status: 'unpaid', earnedAt: '2026-12-02T14:00:00+07:00' },
  { id: 'prl-k18', qcInspectionId: 'qc-k05', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-hitam', modelId: 'mdl-safira', workerId: 'wrk-knc-rudi', roleCategory: 'button_combined', gradeAttributed: 'B', qtyPcs: 2, titikKancing: 6, unitRateRp: 120, adjustmentRp: 0, grossPayRp: 1440, status: 'unpaid', earnedAt: '2026-12-02T14:00:00+07:00' },
  { id: 'prl-k19', qcInspectionId: 'qc-k06', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-dusty', modelId: 'mdl-safira', workerId: 'wrk-ai', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 22, titikKancing: 6, unitRateRp: 8000, adjustmentRp: 0, grossPayRp: 176000, status: 'unpaid', earnedAt: '2026-12-03T14:30:00+07:00' },
  { id: 'prl-k20', qcInspectionId: 'qc-k06', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-dusty', modelId: 'mdl-safira', workerId: 'wrk-ai', roleCategory: 'sewing', gradeAttributed: 'B', qtyPcs: 1, titikKancing: 6, unitRateRp: 8000, adjustmentRp: 0, grossPayRp: 8000, status: 'unpaid', earnedAt: '2026-12-03T14:30:00+07:00' },
  { id: 'prl-k21', qcInspectionId: 'qc-k06', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-dusty', modelId: 'mdl-safira', workerId: 'wrk-knc-yani', roleCategory: 'button_lubang', gradeAttributed: 'A', qtyPcs: 22, titikKancing: 6, unitRateRp: 60, adjustmentRp: 0, grossPayRp: 7920, status: 'unpaid', earnedAt: '2026-12-03T14:30:00+07:00' },
  { id: 'prl-k22', qcInspectionId: 'qc-k06', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-dusty', modelId: 'mdl-safira', workerId: 'wrk-knc-tati', roleCategory: 'button_pasang', gradeAttributed: 'A', qtyPcs: 22, titikKancing: 6, unitRateRp: 60, adjustmentRp: 0, grossPayRp: 7920, status: 'unpaid', earnedAt: '2026-12-03T14:30:00+07:00' },
  { id: 'prl-k23', qcInspectionId: 'qc-k06', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-dusty', modelId: 'mdl-safira', workerId: 'wrk-knc-yani', roleCategory: 'button_lubang', gradeAttributed: 'B', qtyPcs: 1, titikKancing: 6, unitRateRp: 60, adjustmentRp: 0, grossPayRp: 360, status: 'unpaid', earnedAt: '2026-12-03T14:30:00+07:00' },
  { id: 'prl-k24', qcInspectionId: 'qc-k06', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-dusty', modelId: 'mdl-safira', workerId: 'wrk-knc-tati', roleCategory: 'button_pasang', gradeAttributed: 'B', qtyPcs: 1, titikKancing: 6, unitRateRp: 60, adjustmentRp: 0, grossPayRp: 360, status: 'unpaid', earnedAt: '2026-12-03T14:30:00+07:00' },
  { id: 'prl-k25', qcInspectionId: 'qc-k07', spkId: 'spk-kaya-004', spkMotifId: 'spkm-k004-kotak', modelId: 'mdl-nadine', workerId: 'wrk-cmt-mandiri', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 24, titikKancing: 7, unitRateRp: 7500, adjustmentRp: 0, grossPayRp: 180000, status: 'unpaid', earnedAt: '2026-12-04T14:30:00+07:00' },
  { id: 'prl-k26', qcInspectionId: 'qc-k07', spkId: 'spk-kaya-004', spkMotifId: 'spkm-k004-kotak', modelId: 'mdl-nadine', workerId: 'wrk-cmt-mandiri', roleCategory: 'sewing', gradeAttributed: 'B', qtyPcs: 1, titikKancing: 7, unitRateRp: 7500, adjustmentRp: 0, grossPayRp: 7500, status: 'unpaid', earnedAt: '2026-12-04T14:30:00+07:00' },
  { id: 'prl-k27', qcInspectionId: 'qc-k07', spkId: 'spk-kaya-004', spkMotifId: 'spkm-k004-kotak', modelId: 'mdl-nadine', workerId: 'wrk-knc-rudi', roleCategory: 'button_lubang', gradeAttributed: 'A', qtyPcs: 24, titikKancing: 7, unitRateRp: 60, adjustmentRp: 0, grossPayRp: 10080, status: 'unpaid', earnedAt: '2026-12-04T14:30:00+07:00' },
  { id: 'prl-k28', qcInspectionId: 'qc-k07', spkId: 'spk-kaya-004', spkMotifId: 'spkm-k004-kotak', modelId: 'mdl-nadine', workerId: 'wrk-knc-tati', roleCategory: 'button_pasang', gradeAttributed: 'A', qtyPcs: 24, titikKancing: 7, unitRateRp: 60, adjustmentRp: 0, grossPayRp: 10080, status: 'unpaid', earnedAt: '2026-12-04T14:30:00+07:00' },
  { id: 'prl-k29', qcInspectionId: 'qc-k07', spkId: 'spk-kaya-004', spkMotifId: 'spkm-k004-kotak', modelId: 'mdl-nadine', workerId: 'wrk-knc-rudi', roleCategory: 'button_lubang', gradeAttributed: 'B', qtyPcs: 2, titikKancing: 7, unitRateRp: 60, adjustmentRp: 0, grossPayRp: 840, status: 'unpaid', earnedAt: '2026-12-04T14:30:00+07:00' },
  { id: 'prl-k30', qcInspectionId: 'qc-k07', spkId: 'spk-kaya-004', spkMotifId: 'spkm-k004-kotak', modelId: 'mdl-nadine', workerId: 'wrk-knc-tati', roleCategory: 'button_pasang', gradeAttributed: 'B', qtyPcs: 2, titikKancing: 7, unitRateRp: 60, adjustmentRp: 0, grossPayRp: 840, status: 'unpaid', earnedAt: '2026-12-04T14:30:00+07:00' },
  { id: 'prl-k31', qcInspectionId: 'qc-k08', spkId: 'spk-kaya-005', spkMotifId: 'spkm-k005-champagne', modelId: 'mdl-zahra', workerId: 'wrk-cecep', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 18, titikKancing: 0, unitRateRp: 8500, adjustmentRp: 0, grossPayRp: 153000, status: 'unpaid', earnedAt: '2026-12-05T11:00:00+07:00' },
  { id: 'prl-k32', qcInspectionId: 'qc-k09', spkId: 'spk-kaya-005', spkMotifId: 'spkm-k005-champagne', modelId: 'mdl-zahra', workerId: 'wrk-neneng', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 10, titikKancing: 0, unitRateRp: 8500, adjustmentRp: 0, grossPayRp: 85000, status: 'unpaid', earnedAt: '2026-12-05T14:00:00+07:00' },
];

function buildClosedPayrollRun(params: {
  id: string;
  runCode: string;
  startDate: string;
  endDate: string;
  paidAt: string;
  paidBy: string;
  notes: string;
}): PayrollRun {
  const rows = RICH_PIECE_RATE_LEDGER.filter((r) => r.payrollRunId === params.id);
  const totalTailorRp = rows.filter((r) => r.roleCategory === 'sewing').reduce((s, r) => s + r.grossPayRp, 0);
  const totalButtonRp = rows.filter((r) => r.roleCategory !== 'sewing').reduce((s, r) => s + r.grossPayRp, 0);
  const totalAdjustmentRp = rows.reduce((s, r) => s + r.adjustmentRp, 0);
  return {
    ...params,
    totalTailorRp,
    totalButtonRp,
    totalAdjustmentRp,
    grandTotalRp: totalTailorRp + totalButtonRp,
    ledgerRowIds: rows.map((r) => r.id),
  };
}

export const RICH_PAYROLL_RUNS: PayrollRun[] = [
  buildClosedPayrollRun({
    id: 'prun-kaya-001',
    runCode: 'PAY-20261123-001',
    startDate: '2026-11-16',
    endDate: '2026-11-23',
    paidAt: '2026-11-23T17:00:00+07:00',
    paidBy: 'Rina Rahmawati',
    notes: 'Rekap borongan minggu ke-3 November (SPK-2611-001 Melisa)',
  }),
  buildClosedPayrollRun({
    id: 'prun-kaya-002',
    runCode: 'PAY-20261130-002',
    startDate: '2026-11-24',
    endDate: '2026-11-30',
    paidAt: '2026-11-30T17:00:00+07:00',
    paidBy: 'Rina Rahmawati',
    notes: 'Rekap borongan akhir November (SPK-2611-002 Lala)',
  }),
];

export const RICH_AUDIT_LOGS: AuditLogEntry[] = [
  { id: 'aud-k10', actorName: 'Pak Amin', actorRole: 'koordinator_produksi', actionCode: 'CREATE_SPK', entityType: 'production_spk', entityId: 'spk-kaya-009', summary: 'Menerbitkan SPK-2612-009 (Kinan Blouse Kerah Shanghai, 2 motif)', createdAt: '2026-12-06T08:30:00+07:00' },
  { id: 'aud-k09', actorName: 'Dedi Kurniawan', actorRole: 'admin_gudang', actionCode: 'GRN_FABRIC_ROLLS', entityType: 'fabric_motifs', entityId: 'mtf-abstrak-olive', summary: 'Menerima 2 roll Abstrak Daun di AREA-TERIMA (harga menunggu konfirmasi Finance)', createdAt: '2026-12-06T08:15:00+07:00' },
  { id: 'aud-k08', actorName: 'Hendra Wijaya', actorRole: 'admin_inventory', actionCode: 'INV_OPNAME', entityType: 'inventory_items', entityId: 'inv-benang-poly', summary: 'Stock opname Benang Jahit Polyester 40/2: stok fisik 95 cones (+2)', createdAt: '2026-12-05T16:30:00+07:00' },
  { id: 'aud-k07', actorName: 'Sinta Permata', actorRole: 'admin_produksi', actionCode: 'QC_INSPECTION', entityType: 'qc_inspections', entityId: 'qc-k09', summary: 'Final QC SPK-2612-005 Zahra Abaya: 10 Pcs lolos Grade A siap cetak label FG', createdAt: '2026-12-05T14:00:00+07:00' },
  { id: 'aud-k06', actorName: 'Sinta Permata', actorRole: 'admin_produksi', actionCode: 'STEAM_TO_FG', entityType: 'finished_goods_batches', entityId: 'fgb-k10', summary: 'Serah terima QC -> Gudang Jadi 14 Pcs Per-Pcs (ALR-B-00210)', createdAt: '2026-12-05T11:05:00+07:00' },
  { id: 'aud-k05', actorName: 'Dedi Kurniawan', actorRole: 'admin_gudang', actionCode: 'SCAN_IN_RETUR_RACK', entityType: 'fabric_rolls', entityId: 'r-k18', summary: 'Terima roll cacat meja gelar ALR-R-001018: 90 yd masuk Rak Retur BP-RETUR-03', createdAt: '2026-12-05T09:40:00+07:00' },
  { id: 'aud-k04', actorName: 'Dedi Kurniawan', actorRole: 'admin_gudang', actionCode: 'OUTBOUND_FG', entityType: 'outbound_logs', entityId: 'out-k06', summary: 'Kirim 8 Pcs Safira Dusty Rose ke Toko Busana Siliwangi Cirebon', createdAt: '2026-12-04T16:20:00+07:00' },
  { id: 'aud-k03', actorName: 'Dedi Kurniawan', actorRole: 'admin_gudang', actionCode: 'SJ_RETUR_SHIPPED', entityType: 'surat_jalan_retur', entityId: 'sjr-kaya-002', summary: 'Tahap Gudang selesai dikirim: SJR-ALR-0002 -> Dikirim ke Supplier oleh Dedi Kurniawan', createdAt: '2026-12-03T11:15:00+07:00' },
  { id: 'aud-k02', actorName: 'Rina Rahmawati', actorRole: 'admin_finance', actionCode: 'PAYROLL_PAID', entityType: 'payroll_runs', entityId: 'prun-kaya-002', summary: 'Kunci pembayaran Payroll PAY-20261130-002 sebesar Rp 375.000', createdAt: '2026-11-30T17:00:00+07:00' },
  { id: 'aud-k01', actorName: 'Rina Rahmawati', actorRole: 'admin_finance', actionCode: 'SJ_RETUR_SETTLED', entityType: 'surat_jalan_retur', entityId: 'sjr-kaya-001', summary: 'Tahap Finance selesai penyelesaian: SJR-ALR-0001 -> Selesai Retur (Potong Faktur / Nota Kredit) oleh Rina Rahmawati', createdAt: '2026-11-21T14:30:00+07:00' },
];
