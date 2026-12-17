import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBlankAloraState } from '../../data/seedIndex';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import {
  applyAddFabricType,
  applyCreateSuratJalanRetur,
  applyReceiveFabricRolls,
  applyScanInFabricRolls,
  applyScanOutRollsToSpk,
  applyUpdateSuratJalanStatus,
} from '../../store/fabricActions';
import {
  applyLogCustomerReturn,
  applyRecordFgOutbound,
  applyResolveCustomerReturnQc,
  applyScanInFgBatchOrUnits,
} from '../../store/fgActions';
import { applyAddInventoryItem, applyInventoryTransaction } from '../../store/inventoryActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import {
  applyAssignButtoning,
  applyAssignSewingWork,
  applyCreateMultiMotifSpk,
  applyFlagDefectiveRollAtCutting,
  applySaveCuttingBreakdown,
  applyTransferSewingWork,
  applyWasteAndPermakHelpers,
} from '../../store/spkAndSewingActions';
import { toWibDateKey } from '../../utils/formatters';
import { buildPayrollRangeSummary } from '../payrollEngine';
import { calculateFactoryValuation } from '../valuationEngine';

describe('Full 12-Stage Factory Lifecycle E2E from 0 Data to Locked Payroll', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T09:00:00+07:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('drives Blank State -> Multi-Roll GRN -> Multi-Motif SPK -> Partial Reject Retur -> Cutting/Permak/Waste -> Sewing/Buttoning/QC/Steam -> Per-Pcs Return Re-Ship -> Inventory -> Rp 0 Drift -> Anti-Double-Pay Payroll', () => {
    let state = createBlankAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
    const invAdmin = state.users.find((u) => u.role === 'admin_inventory')!;
    const finance = state.users.find((u) => u.role === 'admin_finance')!;

    // 1. Upsert Master Model (5 titik kancing)
    const modelRes = applyAdminAndPayrollHelpers(state, owner, {
      kind: 'upsert_model',
      payload: {
        modelCode: 'MDL-MLS',
        modelName: 'Melisa Setelan Kancing',
        category: 'Setelan Rayon',
        closureType: 'button',
        titikKancing: 5,
        sewingRateRp: 6500,
        cmtRateRp: 8000,
        lubangRatePerTitikRp: 60,
        pasangRatePerTitikRp: 60,
        sellingPriceEstimateRp: 98000,
      },
    });
    expect(modelRes.ok).toBe(true);
    state = modelRes.data!.next;
    const model = modelRes.data!.model!;

    // 2. Multi-roll `rollYards` GRN + Repeat-Order Motif continuation
    const ftRes = applyAddFabricType(state, 'RTWL', 'Rayon Twill Premium');
    expect(ftRes.ok).toBe(true);
    state = ftRes.data!.next;
    const fabricTypeId = ftRes.data!.fabricType.id;
    const grn1 = applyReceiveFabricRolls(state, gudang, {
      fabricTypeId,
      motifName: 'Polkadot Klasik',
      colorVariant: 'Navy',
      supplierName: 'PT Tekstil Jaya',
      rackLocation: 'RAK-A1',
      rollCount: 2,
      yardPerRoll: 100,
      rollYards: [95, 110],
      pricePerYardRp: 22000,
    });
    expect(grn1.ok).toBe(true);
    expect(grn1.data!.rolls.map((r) => r.yardInitial)).toEqual([95, 110]);
    expect(grn1.data!.rolls.map((r) => r.rollNumber)).toEqual([1, 2]);
    state = grn1.data!.next;
    const motif1 = grn1.data!.motif;

    const grn1Repeat = applyReceiveFabricRolls(state, gudang, {
      fabricTypeId,
      motifName: 'Polkadot Klasik',
      colorVariant: 'Navy',
      supplierName: 'PT Tekstil Jaya',
      rackLocation: 'RAK-A1',
      rollCount: 1,
      yardPerRoll: 105,
      rollYards: [105],
      pricePerYardRp: 22500,
    });
    expect(grn1Repeat.ok).toBe(true);
    expect(grn1Repeat.data!.motif.id).toBe(motif1.id);
    expect(grn1Repeat.data!.rolls[0].rollNumber).toBe(3);
    state = grn1Repeat.data!.next;

    const grn2 = applyReceiveFabricRolls(state, gudang, {
      fabricTypeId,
      motifName: 'Bunga Aster',
      colorVariant: 'Sage',
      supplierName: 'CV Sandang Makmur',
      rackLocation: 'RAK-A2',
      rollCount: 1,
      yardPerRoll: 100,
      rollYards: [100],
      pricePerYardRp: 23000,
    });
    expect(grn2.ok).toBe(true);
    state = grn2.data!.next;
    const motif2 = grn2.data!.motif;

    // 3. Scan-In all 4 rolls
    const allRollQrs = state.fabricRolls.map((r) => r.qrCode);
    expect(new Set(allRollQrs).size).toBe(4);
    const scanInRes = applyScanInFabricRolls(state, gudang, allRollQrs, 'RAK-UTAMA');
    expect(scanInRes.ok).toBe(true);
    state = scanInRes.data!.next;

    // 4. Create Multi-Motif SPK
    const spkRes = applyCreateMultiMotifSpk(state, koord, {
      modelId: model.id,
      motifs: [
        { motifId: motif1.id, targetRolls: 2 },
        { motifId: motif2.id, targetRolls: 1 },
      ],
    });
    expect(spkRes.ok).toBe(true);
    state = spkRes.data!.next;
    const spk = spkRes.data!.spk;
    const [sm1, sm2] = state.spkMotifs.filter((m) => m.spkId === spk.id);

    // 5. Scan-Out 2 rolls of Motif 1 + 1 roll of Motif 2 to SPK
    const m1Rolls = state.fabricRolls.filter((r) => r.motifId === motif1.id).slice(0, 2);
    const m2Roll = state.fabricRolls.find((r) => r.motifId === motif2.id)!;
    const scanOutRes = applyScanOutRollsToSpk(state, gudang, spk.id, [
      m1Rolls[0].qrCode,
      m1Rolls[1].qrCode,
      m2Roll.qrCode,
    ]);
    expect(scanOutRes.ok).toBe(true);
    state = scanOutRes.data!.next;

    // 6. Exception-Scan Partial Reject Roll at Cutting (25 yd cut, 85 yd returned) -> Scan 2 BP-RETUR-01 -> SJ Retur -> Selesai Retur
    const rejectRes = applyFlagDefectiveRollAtCutting(state, produksi, {
      qrCode: m1Rolls[1].qrCode,
      yardReturned: 85,
      defectReason: 'Belang warna tengah roll',
    });
    expect(rejectRes.ok).toBe(true);
    expect(rejectRes.data!.roll.yardUsedInSpk).toBe(25);
    expect(rejectRes.data!.roll.status).toBe('menunggu_terima_retur');
    state = rejectRes.data!.next;

    const returInRes = applyScanInFabricRolls(state, gudang, [m1Rolls[1].qrCode], 'BP-RETUR-01', {
      entryType: 'return_defective_gelar',
    });
    expect(returInRes.ok).toBe(true);
    state = returInRes.data!.next;

    const sjRes = applyCreateSuratJalanRetur(state, gudang, {
      supplierName: 'PT Tekstil Jaya',
      rollIds: [m1Rolls[1].id],
      notes: 'Klaim belang 85 yard',
    });
    expect(sjRes.ok).toBe(true);
    state = sjRes.data!.next;

    const sjShip = applyUpdateSuratJalanStatus(state, gudang, {
      sjId: sjRes.data!.sj.id,
      status: 'dikirim_ke_supplier',
    });
    expect(sjShip.ok).toBe(true);
    state = sjShip.data!;

    const sjSettle = applyUpdateSuratJalanStatus(state, finance, {
      sjId: sjRes.data!.sj.id,
      status: 'selesai_retur',
      settlementType: 'credit_note',
      settlementAmountRp: 85 * 22000,
    });
    expect(sjSettle.ok).toBe(true);
    state = sjSettle.data!;

    // 7. Cutting Breakdown + Cadangan Permak + Flexible-Date Waste Sale
    state = applySaveCuttingBreakdown(state, produksi, {
      spkMotifId: sm1.id,
      sizeCutBreakdown: { ALL: 0, S: 10, M: 15, L: 15, XL: 10 },
      permakMetersAdded: 2.5,
    }).data!;
    state = applySaveCuttingBreakdown(state, produksi, {
      spkMotifId: sm2.id,
      sizeCutBreakdown: { ALL: 40, S: 0, M: 0, L: 0, XL: 0 },
      permakMetersAdded: 1.2,
    }).data!;

    const wasteAdd = applyWasteAndPermakHelpers(state, produksi, {
      kind: 'waste_add',
      spkId: spk.id,
      weightKg: 14.5,
      buyerNotes: 'Karung perca Polkadot & Aster',
    });
    expect(wasteAdd.ok).toBe(true);
    state = wasteAdd.data!.next;
    expect(state.auditLogs[0]?.actionCode).toBe('WASTE_ADDED');

    const rejectedFinanceWaste = applyWasteAndPermakHelpers(state, finance, {
      kind: 'waste_sold',
      wasteId: wasteAdd.data!.waste!.id,
      soldDate: '2026-12-03',
      soldAmountRp: 72500,
    });
    expect(rejectedFinanceWaste.ok).toBe(false);

    const wasteSold = applyWasteAndPermakHelpers(state, produksi, {
      kind: 'waste_sold',
      wasteId: wasteAdd.data!.waste!.id,
      soldDate: '2026-12-03',
      soldAmountRp: 72500,
    });
    expect(wasteSold.ok).toBe(true);
    state = wasteSold.data!.next;

    // 8. Upsert Tailor 1, Tailor 2, and Button Operator
    const w1 = applyAdminAndPayrollHelpers(state, produksi, { kind: 'upsert_worker', workerCode: 'JHT-01', fullName: 'Mang Asep', workerType: 'penjahit_internal', mandorGroup: 'Blok A', phone: '0811' });
    state = w1.data!.next;
    vi.advanceTimersByTime(10);
    const w2 = applyAdminAndPayrollHelpers(state, produksi, { kind: 'upsert_worker', workerCode: 'JHT-02', fullName: 'Teh Elis', workerType: 'penjahit_internal', mandorGroup: 'Blok A', phone: '0812' });
    state = w2.data!.next;
    vi.advanceTimersByTime(10);
    const wBtn = applyAdminAndPayrollHelpers(state, produksi, { kind: 'upsert_worker', workerCode: 'KNC-01', fullName: 'Bi Yani', workerType: 'operator_kancing', mandorGroup: 'Kancing', phone: '0813' });
    state = wBtn.data!.next;
    vi.advanceTimersByTime(10);

    // 9. Assign Sewing, Transfer Unsewn Work, & Assign Buttoning
    const sew1 = applyAssignSewingWork(state, produksi, { spkMotifId: sm1.id, workerId: w1.data!.worker!.id, assignedPcs: 30, sizeBreakdown: { S: 10, M: 15, L: 5 } });
    state = sew1.data!.next;
    vi.advanceTimersByTime(10);

    const xfer = applyTransferSewingWork(state, produksi, { sourceAssignmentId: sew1.data!.assignment.id, targetWorkerId: w2.data!.worker!.id, transferPcs: 10, transferSizeBreakdown: { M: 5, L: 5 } });
    expect(xfer.ok).toBe(true);
    state = xfer.data!;
    vi.advanceTimersByTime(10);

    const sew2Motif2 = applyAssignSewingWork(state, produksi, { spkMotifId: sm2.id, workerId: w2.data!.worker!.id, assignedPcs: 25, sizeBreakdown: { ALL: 25 } });
    state = sew2Motif2.data!.next;
    vi.advanceTimersByTime(10);

    const btn1 = applyAssignButtoning(state, produksi, { spkMotifId: sm1.id, sewingAssignmentId: sew1.data!.assignment.id, mode: 'combined', lubangWorkerId: wBtn.data!.worker!.id, pasangWorkerId: wBtn.data!.worker!.id, qtyPcs: 16 });
    state = btn1.data!.next;
    vi.advanceTimersByTime(10);

    const btn2 = applyAssignButtoning(state, produksi, { spkMotifId: sm2.id, sewingAssignmentId: sew2Motif2.data!.assignment.id, mode: 'combined', lubangWorkerId: wBtn.data!.worker!.id, pasangWorkerId: wBtn.data!.worker!.id, qtyPcs: 20 });
    state = btn2.data!.next;
    vi.advanceTimersByTime(10);

    // 10. Final QC (Grade A + Rework Panel deducting Permak meters + Grade B button cap check)
    const qc1 = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew1.data!.assignment.id,
      buttoningAssignmentId: btn1.data!.buttoning.id,
      passedGradeAPcs: 15,
      reworkSeamPcs: 0,
      reworkPanelPcs: 2,
      permakMetersUsed: 0.8,
      gradeBKainPcs: 1,
      gradeBJahitPcs: 1,
    });
    expect(qc1.ok).toBe(true);
    state = qc1.data!.next;
    expect(state.remnantPermakStocks.find((r) => r.motifId === motif1.id)?.balanceMeters).toBeCloseTo(1.7, 5);
    const gradeBBtnRows = state.pieceRateLedger.filter(
      (lr) => lr.spkMotifId === sm1.id && lr.roleCategory === 'button_combined' && lr.gradeAttributed === 'B'
    );
    expect(gradeBBtnRows).toHaveLength(1);
    expect(gradeBBtnRows[0].qtyPcs).toBe(1);

    const qc2 = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew2Motif2.data!.assignment.id,
      buttoningAssignmentId: btn2.data!.buttoning.id,
      passedGradeAPcs: 20,
      reworkSeamPcs: 0,
      reworkPanelPcs: 0,
      permakMetersUsed: 0,
      gradeBKainPcs: 0,
      gradeBJahitPcs: 0,
    });
    expect(qc2.ok).toBe(true);
    state = qc2.data!.next;

    // 11. Steam Handover (`per_pcs` & `batch`) -> FG Scan-In -> Outbound -> Customer Return & Re-Ship
    const steamPcs = applyRecordSteamHandover(state, produksi, { spkMotifId: sm1.id, steamedPcs: 5, trackingMode: 'per_pcs', sizeLabel: 'M' });
    state = steamPcs.data!.next;
    const perPcsBatch = steamPcs.data!.batch;
    const unitQrs = steamPcs.data!.units.map((u) => u.unitQr);

    const steamBatch = applyRecordSteamHandover(state, produksi, { spkMotifId: sm2.id, steamedPcs: 12, trackingMode: 'batch', sizeLabel: 'ALL' });
    state = steamBatch.data!.next;

    state = applyScanInFgBatchOrUnits(state, gudang, { batchId: perPcsBatch.id, scannedQrs: unitQrs }).data!.next;
    state = applyScanInFgBatchOrUnits(state, gudang, { batchId: steamBatch.data!.batch.id, scannedQrs: [steamBatch.data!.batch.batchQr] }).data!.next;

    const out1 = applyRecordFgOutbound(state, gudang, { batchId: perPcsBatch.id, qtyPcs: 2, destination: 'Shopee Official', scannedUnitQrs: [unitQrs[0], unitQrs[1]] });
    expect(out1.ok).toBe(true);
    state = out1.data!.next;

    const ret1 = applyLogCustomerReturn(state, gudang, { batchId: perPcsBatch.id, outboundId: out1.data!.outbound.id, qtyPcs: 1, reason: 'Tukar warna' });
    state = ret1.data!.next;

    const resRet1 = applyResolveCustomerReturnQc(state, produksi, { returnId: ret1.data!.customerReturn.id, finalGrade: 'A' });
    expect(resRet1.ok).toBe(true);
    state = resRet1.data!;

    const restockedUnit = state.fgUnits.find((u) => (u.unitQr === unitQrs[0] || u.unitQr === unitQrs[1]) && u.status === 'in_stock');
    expect(restockedUnit).toBeDefined();
    const reShip = applyRecordFgOutbound(state, gudang, { batchId: perPcsBatch.id, qtyPcs: 1, destination: 'Order Pengganti', scannedUnitQrs: [restockedUnit!.unitQr] });
    expect(reShip.ok).toBe(true);
    state = reShip.data!.next;

    // 12. Inventory In/Out/Return/Opname + Valuation Drift === 0 + Locked Payroll
    const addAcc = applyAddInventoryItem(state, { skuCode: 'ACC-KNC-NVY', name: 'Kancing Kemeja Navy', category: 'aksesoris', unit: 'pcs', minStock: 200, unitPriceRp: 150 });
    state = addAcc.data!.next;
    const accItem = addAcc.data!.item;

    state = applyInventoryTransaction(state, invAdmin, { itemId: accItem.id, txType: 'in', qty: 1000, unitPriceRp: 150 }).data!;
    state = applyInventoryTransaction(state, invAdmin, { itemId: accItem.id, txType: 'out', allocationTarget: 'spk', spkId: spk.id, qty: 500 }).data!;
    state = applyInventoryTransaction(state, invAdmin, { itemId: accItem.id, txType: 'return_from_spk', spkId: spk.id, qty: 50 }).data!;
    state = applyInventoryTransaction(state, invAdmin, { itemId: accItem.id, txType: 'opname', qty: 545 }).data!;

    const valuation = calculateFactoryValuation({
      models: state.models,
      motifs: state.fabricMotifs,
      rolls: state.fabricRolls,
      spks: state.spks,
      spkMotifs: state.spkMotifs,
      qcInspections: state.qcInspections,
      fgBatches: state.fgBatches,
      outboundLogs: state.outboundLogs,
      customerReturns: state.customerReturns,
      inventoryItems: state.inventoryItems,
      inventoryTransactions: state.inventoryTransactions,
      pieceRateLedger: state.pieceRateLedger,
      wasteLogs: state.wasteLogs,
    });
    expect(Math.abs(valuation.conservationDriftExactRp)).toBeLessThan(1e-9);
    expect(valuation.removedDefectiveFabricRp).toBe(85 * 22000);
    expect(valuation.removedDefectiveRollsRp).toBe(85 * 22000);

    const todayWib = toWibDateKey(new Date());
    const preSummary = buildPayrollRangeSummary({ ledger: state.pieceRateLedger, workers: state.workers, fromDate: todayWib, toDate: todayWib });
    expect(preSummary.grandTotalRp).toBeGreaterThan(0);

    const payCommit1 = applyAdminAndPayrollHelpers(state, finance, { kind: 'commit_payroll', fromDate: todayWib, toDate: todayWib, notes: 'Pembayaran borongan perdana' });
    expect(payCommit1.ok).toBe(true);
    state = payCommit1.data!.next;

    const payCommit2 = applyAdminAndPayrollHelpers(state, finance, { kind: 'commit_payroll', fromDate: todayWib, toDate: todayWib });
    expect(payCommit2.ok).toBe(false);
  });
});
