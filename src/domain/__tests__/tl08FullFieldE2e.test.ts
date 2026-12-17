import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { buildBatchThermalLabel, filterFgBatches } from '../../features/gudang-jadi/fgUiHelpers';
import { PayrollPrintModal } from '../../features/payroll-borongan/PayrollPrintModal';
import { computeInitialPayrollDates, syncPayrollDateRangeOnLedgerChange } from '../../features/payroll-borongan/payrollPageHelpers';
import { bindStoreActions } from '../../store/bindStoreActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { FactoryValuationReport, GarmentSize, PayrollRangeSummary, UserProfile, UserRole } from '../../types';
import { formatRp, toWibDateKey } from '../../utils/formatters';
import { computeButtoningBatchFifoStatuses, getUnbuttonedGradeBPcsOnMotif } from '../buttoningFifoEngine';
import {
  buildPayrollRangeSummary, computeEffectiveRowAdjustmentRp, recalculateUnpaidLedgerForModel, resolveWorkerEffectiveAdjustmentRp,
} from '../payrollEngine';
import { getRemainingButtoningQuota } from '../quotaGuards';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

export function computeValuationSnapshot(state: AloraDataset): FactoryValuationReport {
  return calculateFactoryValuation({
    models: state.models, motifs: state.fabricMotifs, rolls: state.fabricRolls,
    spks: state.spks, spkMotifs: state.spkMotifs, qcInspections: state.qcInspections,
    fgBatches: state.fgBatches, outboundLogs: state.outboundLogs, customerReturns: state.customerReturns,
    inventoryItems: state.inventoryItems, inventoryTransactions: state.inventoryTransactions,
    pieceRateLedger: state.pieceRateLedger, wasteLogs: state.wasteLogs,
  });
}

function assertZeroDriftStep(state: AloraDataset): FactoryValuationReport {
  const snapshot = computeValuationSnapshot(state);
  expect(snapshot.conservationDriftExactRp).toBe(0);
  expect(Math.abs(snapshot.totalSpkInputsExactRp - snapshot.totalSpkAccountedExactRp)).toBeLessThan(1e-9);
  const display = getReconciledAssetDisplayBuckets(snapshot);
  expect(display.totalSpkInputsRp).toBe(display.totalSpkAccountedRp);
  return snapshot;
}

function createFieldStoreHarness(initialState: AloraDataset = createInitialAloraState()) {
  let state = initialState;
  let verifiedStepCount = 0;
  assertZeroDriftStep(state);
  const asRole = (role: UserRole) => {
    const actor = state.users.find((u) => u.role === role && u.isActive) ?? null;
    expect(actor).not.toBeNull();
    return bindStoreActions(state, actor, (next) => {
      state = next;
      verifiedStepCount += 1;
      assertZeroDriftStep(state);
      vi.advanceTimersByTime(25);
    });
  };
  return {
    get state() { return state; },
    get verifiedStepCount() { return verifiedStepCount; },
    asRole,
    snapshot: () => assertZeroDriftStep(state),
    remainingButtonQuota: (spkMotifId: string) =>
      getRemainingButtoningQuota({
        spkMotifId, sewingAssignments: state.sewingAssignments, buttoningAssignments: state.buttoningAssignments,
        qcInspections: state.qcInspections, pieceRateLedger: state.pieceRateLedger,
      }),
  };
}

function renderPayrollSlipHtml(dataset: AloraDataset, user: UserProfile, summary: PayrollRangeSummary, subtitle: string): string {
  const mem = new Map<string, string>([['alora_garment_sim_v1', JSON.stringify(dataset)], ['alora_garment_user_v1', user.id]]);
  const fakeStorage = {
    get length() { return mem.size; }, key: (idx: number) => Array.from(mem.keys())[idx] ?? null,
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); }, clear: () => { mem.clear(); },
  };
  Object.defineProperty(globalThis, 'window', { value: { localStorage: fakeStorage, sessionStorage: fakeStorage }, configurable: true, writable: true });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, React.createElement(PayrollPrintModal, {
    open: true, mode: 'preview', documentCode: 'REKAP-20261207', subtitle, summary,
    companySettings: dataset.companySettings, spks: dataset.spks, models: dataset.models,
    currentUser: user, users: dataset.users, onClose: () => undefined,
  })));
}

describe('TL-08 Full Field E2E Verification & Regression Suite', () => {
  const originalWindow = globalThis.window;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-07T09:00:00+07:00'));
  });
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('Scenario 1: Multi-Model Buttoning (5-pt Combined FIFO + Preference + Cap + Unbuttoned B, 8-pt Split, 0-pt Zipper) -> 7 Hari Payroll -> A4 Slip -> Lock Paid with 0 Rp drift at every step', () => {
    const store = createFieldStoreHarness();
    expect(store.state.companySettings.enablePayrollModule).toBe(false);

    const ownerId = store.state.users.find((u) => u.role === 'owner')!.id;
    const koordId = store.state.users.find((u) => u.role === 'koordinator_produksi')!.id;
    const finId = store.state.users.find((u) => u.role === 'admin_finance')!.id;
    expect(store.asRole('owner').updateUserIdentity({ userId: ownerId, fullName: 'Ibu Ratna Kusuma', identifier: 'ratna' }).ok).toBe(true);
    expect(store.asRole('owner').updateUserIdentity({ userId: koordId, fullName: 'Kang Hendra Saputra', identifier: 'hendra.k' }).ok).toBe(true);
    expect(store.asRole('owner').updateUserIdentity({ userId: finId, fullName: 'Teh Nadia Putri', identifier: 'nadia.fin' }).ok).toBe(true);
    expect(store.asRole('owner').updateCompanySettings({ companyName: 'Alora Garment Atelier', enablePayrollModule: true }).ok).toBe(true);

    // Lock seed rows (2026-12-01..2026-12-02 = Rp 450.800) inside the 7-day window (2026-12-01..2026-12-07)
    const priorSeedLock = store.asRole('admin_finance').commitPayrollRun({ fromDate: '2026-12-01', toDate: '2026-12-02', notes: 'Pelunasan awal minggu' });
    expect(priorSeedLock.ok).toBe(true);
    const paidArchiveTotalRp = priorSeedLock.data!.grandTotalRp;
    expect(paidArchiveTotalRp).toBe(450_800);

    const op1 = store.asRole('admin_produksi').upsertWorker({ workerCode: 'KNC-TL1', fullName: 'Teh Sari Kancing', workerType: 'operator_kancing', mandorGroup: 'Finishing 1', phone: '08130001' }).data!;
    const op2 = store.asRole('admin_produksi').upsertWorker({ workerCode: 'KNC-TL2', fullName: 'Bi Nining Kancing', workerType: 'operator_kancing', mandorGroup: 'Finishing 1', phone: '08130002' }).data!;
    const opLubang = store.asRole('admin_produksi').upsertWorker({ workerCode: 'KNC-TL3', fullName: 'Kang Dede Lubang', workerType: 'operator_kancing', mandorGroup: 'Finishing 2', phone: '08130003' }).data!;
    const opPasang = store.asRole('admin_produksi').upsertWorker({ workerCode: 'KNC-TL4', fullName: 'Teh Wulan Pasang', workerType: 'operator_kancing', mandorGroup: 'Finishing 2', phone: '08130004' }).data!;

    const modelA = store.asRole('admin_finance').upsertMasterModel({
      modelCode: 'MDL-TL8-A5', modelName: 'Setelan Kancing Lima', category: 'Oneset Rayon', closureType: 'button', titikKancing: 5,
      sewingRateRp: 6_500, cmtRateRp: 8_000, lubangRatePerTitikRp: 65, pasangRatePerTitikRp: 75, sellingPriceEstimateRp: 99_000, effectiveFromDate: '2026-12-07',
    }).data!;
    const modelB = store.asRole('admin_finance').upsertMasterModel({
      modelCode: 'MDL-TL8-B8', modelName: 'Tunik Kancing Delapan', category: 'Tunik Poplin', closureType: 'button', titikKancing: 8,
      sewingRateRp: 7_200, cmtRateRp: 8_800, lubangRatePerTitikRp: 55, pasangRatePerTitikRp: 85, sellingPriceEstimateRp: 112_000, effectiveFromDate: '2026-12-07',
    }).data!;
    const modelC = store.asRole('admin_finance').upsertMasterModel({
      modelCode: 'MDL-TL8-CZ', modelName: 'Gamis Busui Zipper', category: 'Gamis Crinkle', closureType: 'zipper', titikKancing: 0,
      sewingRateRp: 7_800, cmtRateRp: 9_200, lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0, sellingPriceEstimateRp: 118_000, effectiveFromDate: '2026-12-07',
    }).data!;

    const grnA = store.asRole('admin_gudang').receiveFabricRolls({
      fabricTypeId: 'ft-rayon-twill', motifName: 'abstrak senja', colorVariant: 'Navy', supplierName: 'PT Sandang Nusantara',
      rackLocation: 'RAK-TL1', rollCount: 2, yardPerRoll: 120, rollYards: [120, 90], pricePerYardRp: 22_000,
    }).data!;
    const grnB = store.asRole('admin_gudang').receiveFabricRolls({
      fabricTypeId: 'ft-poplin', motifName: 'salur embun', colorVariant: 'Ivory', supplierName: 'PT Sandang Nusantara',
      rackLocation: 'RAK-TL2', rollCount: 1, yardPerRoll: 80, rollYards: [80], pricePerYardRp: 24_500,
    }).data!;
    const grnC = store.asRole('admin_gudang').receiveFabricRolls({
      fabricTypeId: 'ft-crinkle', motifName: 'polos sage', colorVariant: 'Sage', supplierName: 'PT Sandang Nusantara',
      rackLocation: 'RAK-TL3', rollCount: 1, yardPerRoll: 75, rollYards: [75], pricePerYardRp: 25_000,
    }).data!;
    expect(store.asRole('admin_gudang').scanInFabricRolls([...grnA.rolls, ...grnB.rolls, ...grnC.rolls].map((r) => r.qrCode), 'RAK-UTAMA').ok).toBe(true);

    // Model A: Motif 1 tests FIFO 25+20=45, overflow 30->25+5, Grade B cap & unbuttoned B quota; Motif 2 tests buttoningAssignmentId preference
    const spkA = store.asRole('koordinator_produksi').createMultiMotifSpk({
      modelId: modelA.id, motifs: [{ motifId: grnA.motif.id, targetRolls: 1 }, { motifId: 'mtf-polka-navy', targetRolls: 1 }],
    }).data!;
    const [smA1, smA2] = store.state.spkMotifs.filter((m) => m.spkId === spkA.id);
    expect(store.asRole('admin_gudang').scanOutRollsToSpk(spkA.id, [grnA.rolls[0].qrCode, 'ALR-R-000103']).ok).toBe(true);
    expect(store.asRole('admin_produksi').saveSpkCuttingBreakdown({ spkMotifId: smA1.id, sizeCutBreakdown: { ALL: 0, S: 15, M: 15, L: 15, XL: 15 } }).ok).toBe(true);
    expect(store.asRole('admin_produksi').saveSpkCuttingBreakdown({ spkMotifId: smA2.id, sizeCutBreakdown: { ALL: 30, S: 0, M: 0, L: 0, XL: 0 } }).ok).toBe(true);

    const sewA1 = store.asRole('admin_produksi').assignSewingWork({ spkMotifId: smA1.id, workerId: 'wrk-asep', assignedPcs: 60, sizeBreakdown: { S: 15, M: 15, L: 15, XL: 15 } }).data!;
    expect(store.asRole('admin_produksi').recordQcInspection({
      sewingAssignmentId: sewA1.id, passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 3, gradeBJahitPcs: 2,
    }).ok).toBe(true);
    expect([getUnbuttonedGradeBPcsOnMotif(smA1.id, store.state.qcInspections, store.state.pieceRateLedger), store.remainingButtonQuota(smA1.id)]).toEqual([5, 55]);
    expect(store.asRole('admin_produksi').assignButtoningWork({ spkMotifId: smA1.id, mode: 'combined', lubangWorkerId: op1.id, pasangWorkerId: op1.id, qtyPcs: 56 }).ok).toBe(false);

    const btnA1Op1 = store.asRole('admin_produksi').assignButtoningWork({ spkMotifId: smA1.id, mode: 'combined', lubangWorkerId: op1.id, pasangWorkerId: op1.id, qtyPcs: 25 }).data!;
    const btnA1Op2 = store.asRole('admin_produksi').assignButtoningWork({ spkMotifId: smA1.id, mode: 'combined', lubangWorkerId: op2.id, pasangWorkerId: op2.id, qtyPcs: 20 }).data!;
    const qcA1Slice1 = store.asRole('admin_produksi').recordQcInspection({
      sewingAssignmentId: sewA1.id, passedGradeAPcs: 30, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
    }).data!;
    const slice1BtnRows = store.state.pieceRateLedger.filter((r) => r.qcInspectionId === qcA1Slice1.id && r.roleCategory === 'button_combined');
    expect(slice1BtnRows.map((r) => ({ workerId: r.workerId, qtyPcs: r.qtyPcs, grossPayRp: r.grossPayRp }))).toEqual([
      { workerId: op1.id, qtyPcs: 25, grossPayRp: 25 * 5 * 140 }, { workerId: op2.id, qtyPcs: 5, grossPayRp: 5 * 5 * 140 },
    ]);

    expect(store.asRole('admin_produksi').recordQcInspection({
      sewingAssignmentId: sewA1.id, passedGradeAPcs: 16, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
    }).ok).toBe(false);
    expect(store.asRole('admin_produksi').recordQcInspection({
      sewingAssignmentId: sewA1.id, passedGradeAPcs: 10, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 5, gradeBJahitPcs: 3,
    }).ok).toBe(true);
    expect(store.state.pieceRateLedger.filter((r) => r.spkMotifId === smA1.id && r.roleCategory !== 'sewing').reduce((s, r) => s + r.qtyPcs, 0)).toBe(45);
    expect(store.remainingButtonQuota(smA1.id)).toBe(7);
    const fifoMapA1 = computeButtoningBatchFifoStatuses({
      buttoningAssignments: store.state.buttoningAssignments, qcInspections: store.state.qcInspections, pieceRateLedger: store.state.pieceRateLedger,
    });
    expect([fifoMapA1.get(btnA1Op1.id)?.remainingPcs, fifoMapA1.get(btnA1Op2.id)?.remainingPcs]).toEqual([0, 0]);

    const sewA2 = store.asRole('admin_produksi').assignSewingWork({ spkMotifId: smA2.id, workerId: 'wrk-asep', assignedPcs: 30, sizeBreakdown: { ALL: 30 } }).data!;
    store.asRole('admin_produksi').assignButtoningWork({ spkMotifId: smA2.id, mode: 'combined', lubangWorkerId: op1.id, pasangWorkerId: op1.id, qtyPcs: 15 });
    const btnA2Op2Pref = store.asRole('admin_produksi').assignButtoningWork({ spkMotifId: smA2.id, mode: 'combined', lubangWorkerId: op2.id, pasangWorkerId: op2.id, qtyPcs: 15 }).data!;
    const qcA2Pref = store.asRole('admin_produksi').recordQcInspection({
      sewingAssignmentId: sewA2.id, buttoningAssignmentId: btnA2Op2Pref.id,
      passedGradeAPcs: 18, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
    }).data!;
    expect(store.state.pieceRateLedger.filter((r) => r.qcInspectionId === qcA2Pref.id && r.roleCategory === 'button_combined')
      .map((r) => ({ workerId: r.workerId, qtyPcs: r.qtyPcs }))).toEqual([{ workerId: op2.id, qtyPcs: 15 }, { workerId: op1.id, qtyPcs: 3 }]);

    // Model B (button, 8 titik): 2 split operators (lubang + pasang) -> exact lubangRatePerTitikRp * 8 & pasangRatePerTitikRp * 8
    const spkB = store.asRole('koordinator_produksi').createMultiMotifSpk({ modelId: modelB.id, motifs: [{ motifId: grnB.motif.id, targetRolls: 1 }] }).data!;
    const smB = store.state.spkMotifs.find((m) => m.spkId === spkB.id)!;
    expect(store.asRole('admin_gudang').scanOutRollsToSpk(spkB.id, [grnB.rolls[0].qrCode]).ok).toBe(true);
    expect(store.asRole('admin_produksi').saveSpkCuttingBreakdown({ spkMotifId: smB.id, sizeCutBreakdown: { ALL: 30, S: 0, M: 0, L: 0, XL: 0 } }).ok).toBe(true);
    const sewB = store.asRole('admin_produksi').assignSewingWork({ spkMotifId: smB.id, workerId: 'wrk-elis', assignedPcs: 30, sizeBreakdown: { ALL: 30 } }).data!;
    expect(store.asRole('admin_produksi').assignButtoningWork({ spkMotifId: smB.id, mode: 'split', lubangWorkerId: opLubang.id, pasangWorkerId: opPasang.id, qtyPcs: 24 }).ok).toBe(true);
    const qcB = store.asRole('admin_produksi').recordQcInspection({
      sewingAssignmentId: sewB.id, passedGradeAPcs: 20, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 2, gradeBJahitPcs: 2,
    }).data!;
    const rowsB = store.state.pieceRateLedger.filter((r) => r.qcInspectionId === qcB.id);
    const lubangRows = rowsB.filter((r) => r.workerId === opLubang.id && r.roleCategory === 'button_lubang');
    const pasangRows = rowsB.filter((r) => r.workerId === opPasang.id && r.roleCategory === 'button_pasang');
    const expectedBtnRowPay = (r: (typeof rowsB)[number], perTitikRp: number) => {
      const base = r.qtyPcs * perTitikRp * 8;
      return r.gradeAttributed === 'B' ? base - Math.round((base * 10) / 100) : base;
    };
    expect(lubangRows.every((r) => r.grossPayRp === expectedBtnRowPay(r, modelB.lubangRatePerTitikRp))).toBe(true);
    expect(pasangRows.every((r) => r.grossPayRp === expectedBtnRowPay(r, modelB.pasangRatePerTitikRp))).toBe(true);
    expect([lubangRows.reduce((s, r) => s + r.grossPayRp, 0), pasangRows.reduce((s, r) => s + r.grossPayRp, 0)]).toEqual([
      20 * 55 * 8 + (4 * 55 * 8 - Math.round((4 * 55 * 8 * 10) / 100)),
      20 * 85 * 8 + (4 * 85 * 8 - Math.round((4 * 85 * 8 * 10) / 100)),
    ]);

    // Model C (zipper, 0 titik): buttoning rejected by store guard; goes straight from sewing to Final QC with 0 buttoning rows
    const spkC = store.asRole('koordinator_produksi').createMultiMotifSpk({ modelId: modelC.id, titikKancing: 5, motifs: [{ motifId: grnC.motif.id, targetRolls: 1 }] }).data!;
    expect(spkC.titikKancing).toBe(0);
    const smC = store.state.spkMotifs.find((m) => m.spkId === spkC.id)!;
    expect(store.asRole('admin_gudang').scanOutRollsToSpk(spkC.id, [grnC.rolls[0].qrCode]).ok).toBe(true);
    expect(store.asRole('admin_produksi').saveSpkCuttingBreakdown({ spkMotifId: smC.id, sizeCutBreakdown: { ALL: 25, S: 0, M: 0, L: 0, XL: 0 } }).ok).toBe(true);
    const sewC = store.asRole('admin_produksi').assignSewingWork({ spkMotifId: smC.id, workerId: 'wrk-ujang', assignedPcs: 25, sizeBreakdown: { ALL: 25 } }).data!;
    expect(store.asRole('admin_produksi').assignButtoningWork({ spkMotifId: smC.id, mode: 'combined', lubangWorkerId: op1.id, pasangWorkerId: op1.id, qtyPcs: 10 }).ok).toBe(false);
    const qcC = store.asRole('admin_produksi').recordQcInspection({
      sewingAssignmentId: sewC.id, passedGradeAPcs: 22, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 2, gradeBJahitPcs: 1,
    }).data!;
    expect(store.state.pieceRateLedger.filter((r) => r.spkId === spkC.id && r.roleCategory !== 'sewing')).toHaveLength(0);
    expect(store.state.pieceRateLedger.filter((r) => r.qcInspectionId === qcC.id && r.roleCategory === 'sewing')).toHaveLength(3);

    // Apply bonus + standard negative deduction + clamped negative deduction (Rp 880 base + -Rp 5.000 -> Rp 0)
    const elisRow = store.state.pieceRateLedger.find((r) => r.qcInspectionId === qcB.id && r.workerId === 'wrk-elis' && r.gradeAttributed === 'A')!;
    const ujangRow = store.state.pieceRateLedger.find((r) => r.qcInspectionId === qcC.id && r.workerId === 'wrk-ujang' && r.gradeAttributed === 'A')!;
    const lubangSmallRow = lubangRows.find((r) => r.gradeAttributed === 'B')!;
    expect(store.asRole('admin_finance').adjustPieceRateLedgerRow({ rowId: ujangRow.id, adjustmentRp: 4_000, adjustmentNote: 'Bonus jahit rapi' }).ok).toBe(true);
    expect(store.asRole('admin_finance').adjustPieceRateLedgerRow({ rowId: elisRow.id, adjustmentRp: -5_000, adjustmentNote: 'Potongan jarum patah' }).ok).toBe(true);
    expect(store.asRole('admin_finance').adjustPieceRateLedgerRow({ rowId: lubangSmallRow.id, adjustmentRp: -5_000, adjustmentNote: 'Potongan kasbon kancing' }).ok).toBe(true);
    const updatedClampedRow = store.state.pieceRateLedger.find((r) => r.id === lubangSmallRow.id)!;
    expect([updatedClampedRow.grossPayRp, computeEffectiveRowAdjustmentRp(updatedClampedRow)]).toEqual([0, -880]);

    // Verify '7 Hari' preset (2026-12-01..2026-12-07) stability across ledger updates
    const [sevenDayFrom, sevenDayTo] = [toWibDateKey(new Date(Date.now() - 6 * 86_400_000)), toWibDateKey(new Date())];
    const autoInitial = computeInitialPayrollDates(store.state.pieceRateLedger, new Date());
    expect(autoInitial).toEqual({ from: '2026-12-07', to: '2026-12-07' });
    expect(syncPayrollDateRangeOnLedgerChange({
      pieceRateLedgerCount: store.state.pieceRateLedger.length, dateRangeCustomized: true,
      currentFromDate: sevenDayFrom, currentToDate: sevenDayTo, initialDates: autoInitial,
    })).toEqual({ fromDate: '2026-12-01', toDate: '2026-12-07', resetCustomized: false });

    // Reconcile effectiveAdjustmentRp & render PayrollPrintModal (unpaid slip + includePaid preview)
    const unpaid7d = buildPayrollRangeSummary({ ledger: store.state.pieceRateLedger, workers: store.state.workers, fromDate: sevenDayFrom, toDate: sevenDayTo, includePaid: false });
    for (const w of [...unpaid7d.tailors, ...unpaid7d.buttoners]) {
      expect(w.basePayRp + resolveWorkerEffectiveAdjustmentRp(w)).toBe(w.netPayRp);
    }
    const lubangSummary = unpaid7d.buttoners.find((b) => b.workerId === opLubang.id)!;
    expect({ base: lubangSummary.basePayRp, rawAdj: lubangSummary.adjustmentRp, effAdj: resolveWorkerEffectiveAdjustmentRp(lubangSummary), net: lubangSummary.netPayRp })
      .toEqual({ base: 10_560, rawAdj: -5_088, effAdj: -968, net: 9_592 });

    const activeFinanceUser = store.state.users.find((u) => u.id === finId)!;
    const unpaidSlipHtml = renderPayrollSlipHtml(store.state, activeFinanceUser, unpaid7d, 'Pratinjau Belum Dibayar');
    expect(unpaidSlipHtml).toContain('TOTAL DITERIMA:');
    expect(unpaidSlipHtml).toContain(`(klaim -${formatRp(5_000)})`);

    const includePaid7d = buildPayrollRangeSummary({ ledger: store.state.pieceRateLedger, workers: store.state.workers, fromDate: sevenDayFrom, toDate: sevenDayTo, includePaid: true });
    const previewPaidHtml = renderPayrollSlipHtml(store.state, activeFinanceUser, includePaid7d, 'Pratinjau Termasuk Lunas');
    for (const expectedText of [
      '+ Koreksi: Bonus jahit rapi', '- Potongan: Potongan jarum patah', '- Potongan: Potongan kasbon kancing',
      `(klaim -${formatRp(5_000)})`, '[Sudah Lunas]', 'Total Tagihan Baru Periode Ini (Belum Lunas)',
      formatRp(unpaid7d.grandTotalRp), 'Arsip Baris Sudah Lunas di Rentang Ini (Tidak Ditagihkan Ulang)',
      formatRp(paidArchiveTotalRp), 'Teh Nadia Putri', 'Kang Hendra Saputra', 'Ibu Ratna Kusuma',
      'Disetujui Oleh (Owner — Alora Garment Atelier)',
    ]) {
      expect(previewPaidHtml).toContain(expectedText);
    }
    expect(previewPaidHtml).not.toContain('Pak Amin');
    expect(previewPaidHtml).not.toContain('Pak Salas');

    // Lock remaining 7d payroll paid -> verify status === 'paid', 0 double-pay, and locked-row immutability under tariff bumps
    const lockRun2 = store.asRole('admin_finance').commitPayrollRun({ fromDate: sevenDayFrom, toDate: sevenDayTo, notes: 'Pelunasan Mingguan 7 Hari' });
    expect([lockRun2.ok, lockRun2.data?.grandTotalRp]).toEqual([true, unpaid7d.grandTotalRp]);
    expect(store.state.pieceRateLedger.every((r) => r.status === 'paid')).toBe(true);
    expect(store.snapshot().unpaidPayrollLiabilityRp).toBe(0);

    const lockedRowsSnapshot = structuredClone(store.state.pieceRateLedger);
    expect(store.asRole('admin_finance').upsertMasterModel({
      id: modelA.id, modelCode: modelA.modelCode, modelName: modelA.modelName, category: modelA.category, closureType: 'button', titikKancing: 5,
      sewingRateRp: 11_000, cmtRateRp: 13_000, lubangRatePerTitikRp: 110, pasangRatePerTitikRp: 120, sellingPriceEstimateRp: 125_000,
    }).ok).toBe(true);
    expect(recalculateUnpaidLedgerForModel({
      ledger: store.state.pieceRateLedger, model: store.state.models.find((m) => m.id === modelA.id)!, workers: store.state.workers,
    })).toEqual(lockedRowsSnapshot);
    expect(store.asRole('admin_finance').adjustPieceRateLedgerRow({ rowId: elisRow.id, adjustmentRp: 1_000, adjustmentNote: 'Ubah baris lunas' }).ok).toBe(false);
    expect(store.asRole('admin_finance').commitPayrollRun({ fromDate: sevenDayFrom, toDate: sevenDayTo }).ok).toBe(false);
    expect(store.verifiedStepCount).toBeGreaterThanOrEqual(30);
    expect(store.snapshot().conservationDriftExactRp).toBe(0);
  });

  it('Scenario 2: Partial batch-mode FG outbound on Grade A (30/100 size L) & Grade B + distinct per-size S/M/XL batch preservation with 0 Rp drift at every step', () => {
    const store = createFieldStoreHarness();
    const grnBatch = store.asRole('admin_gudang').receiveFabricRolls({
      fabricTypeId: 'ft-rayon-twill', motifName: 'kembang melati', colorVariant: 'Dusty Blue', supplierName: 'CV Tekstil Priangan',
      rackLocation: 'RAK-FG1', rollCount: 2, yardPerRoll: 150, rollYards: [163, 97], pricePerYardRp: 23_500,
    }).data!;
    expect(store.asRole('admin_gudang').scanInFabricRolls(grnBatch.rolls.map((r) => r.qrCode), 'RAK-FG1').ok).toBe(true);

    const spkFg = store.asRole('koordinator_produksi').createMultiMotifSpk({
      modelId: 'mdl-melisa', motifs: [{ motifId: grnBatch.motif.id, targetRolls: 1 }, { motifId: 'mtf-crinkle-mocha', targetRolls: 1 }],
    }).data!;
    const [smBatchL, smSizes] = store.state.spkMotifs.filter((m) => m.spkId === spkFg.id);
    expect(store.asRole('admin_gudang').scanOutRollsToSpk(spkFg.id, [grnBatch.rolls[0].qrCode, 'ALR-R-000302']).ok).toBe(true);
    expect(store.asRole('admin_inventory').recordInventoryTransaction({ itemId: 'inv-hangtag-alora', txType: 'out', allocationTarget: 'spk', spkId: spkFg.id, qty: 175 }).ok).toBe(true);

    expect(store.asRole('admin_produksi').saveSpkCuttingBreakdown({ spkMotifId: smBatchL.id, sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 115, XL: 0 } }).ok).toBe(true);
    expect(store.asRole('admin_produksi').saveSpkCuttingBreakdown({ spkMotifId: smSizes.id, sizeCutBreakdown: { ALL: 0, S: 15, M: 25, L: 0, XL: 20 } }).ok).toBe(true);

    const sewL = store.asRole('admin_produksi').assignSewingWork({ spkMotifId: smBatchL.id, workerId: 'wrk-asep', assignedPcs: 115, sizeBreakdown: { L: 115 } }).data!;
    const sewSz = store.asRole('admin_produksi').assignSewingWork({ spkMotifId: smSizes.id, workerId: 'wrk-elis', assignedPcs: 60, sizeBreakdown: { S: 15, M: 25, XL: 20 } }).data!;
    expect(store.asRole('admin_produksi').assignButtoningWork({ spkMotifId: smBatchL.id, mode: 'combined', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-yani', qtyPcs: 115 }).ok).toBe(true);
    expect(store.asRole('admin_produksi').assignButtoningWork({ spkMotifId: smSizes.id, mode: 'combined', lubangWorkerId: 'wrk-knc-rudi', pasangWorkerId: 'wrk-knc-rudi', qtyPcs: 60 }).ok).toBe(true);
    expect(store.asRole('admin_produksi').recordQcInspection({
      sewingAssignmentId: sewL.id, passedGradeAPcs: 100, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 9, gradeBJahitPcs: 6,
    }).ok).toBe(true);
    expect(store.asRole('admin_produksi').recordQcInspection({
      sewingAssignmentId: sewSz.id, passedGradeAPcs: 60, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
    }).ok).toBe(true);

    // 1) Steam -> FG 100 pcs Grade A ('batch', sizeLabel: 'L') -> Scan-In -> ship 30 of 100 pcs
    const steamBatchL = store.asRole('admin_produksi').recordSteamHandover({
      spkMotifId: smBatchL.id, steamedPcs: 100, trackingMode: 'batch', sizeLabel: 'L', rackLocation: 'FG-L-01',
    }).data!;
    expect(steamBatchL.units).toHaveLength(0);
    expect(store.asRole('admin_gudang').scanInFgBatchOrUnits({ batchId: steamBatchL.batch.id, scannedQrs: [steamBatchL.batch.batchQr], rackLocation: 'FG-L-01' }).ok).toBe(true);
    expect(store.state.fgBatches.find((b) => b.id === steamBatchL.batch.id)).toMatchObject({ status: 'in_stock', initialPcs: 100, inStockPcs: 100, shippedPcs: 0, sizeLabel: 'L', trackingMode: 'batch' });

    const snapBeforeShipA = store.snapshot();
    const poolGradeARp = snapBeforeShipA.motifBreakdowns.find((m) => m.spkMotifId === smBatchL.id)!.fgReadyGradeARp;
    expect(store.asRole('admin_gudang').recordFgOutbound({ batchId: steamBatchL.batch.id, qtyPcs: 30, destination: 'Grosir Tanah Abang Blok B' }).ok).toBe(true);
    expect(store.state.fgBatches.find((b) => b.id === steamBatchL.batch.id)).toMatchObject({ status: 'in_stock', initialPcs: 100, inStockPcs: 70, shippedPcs: 30, sizeLabel: 'L', trackingMode: 'batch' });
    expect(store.state.outboundLogs[0]).toMatchObject({ batchId: steamBatchL.batch.id, grade: 'A', qtyPcs: 30, unitQrs: [] });

    const snapAfterShipA = store.snapshot();
    const mbAfterA = snapAfterShipA.motifBreakdowns.find((m) => m.spkMotifId === smBatchL.id)!;
    expect(snapAfterShipA.netShippedCogsRp - snapBeforeShipA.netShippedCogsRp).toBeCloseTo((poolGradeARp * 30) / 100, 9);
    expect(mbAfterA.fgReadyGradeARp).toBeCloseTo((poolGradeARp * 70) / 100, 9);
    expect(snapAfterShipA.fgReadyGradeARp - (snapBeforeShipA.fgReadyGradeARp - poolGradeARp)).toBeCloseTo((poolGradeARp * 70) / 100, 9);

    // 2) Per-size 'batch' handovers ('S', 'M', 'XL') preserve distinct sizeLabel across Scan-In, outbound, thermal labels & search
    const sizeSpecs: Array<{ size: GarmentSize; qty: number }> = [{ size: 'S', qty: 15 }, { size: 'M', qty: 25 }, { size: 'XL', qty: 20 }];
    const createdSizeBatchIds = sizeSpecs.map((spec) => {
      const handed = store.asRole('admin_produksi').recordSteamHandover({
        spkMotifId: smSizes.id, steamedPcs: spec.qty, trackingMode: 'batch', sizeLabel: spec.size, rackLocation: `FG-SZ-${spec.size}`,
      }).data!;
      expect(store.asRole('admin_gudang').scanInFgBatchOrUnits({ batchId: handed.batch.id, scannedQrs: [handed.batch.batchQr] }).ok).toBe(true);
      return handed.batch.id;
    });
    expect(store.asRole('admin_gudang').recordFgOutbound({ batchId: createdSizeBatchIds[1], qtyPcs: 10, destination: 'Agen Bandung Size M' }).ok).toBe(true);

    const sizeBatches = createdSizeBatchIds.map((id) => store.state.fgBatches.find((b) => b.id === id)!);
    expect(sizeBatches.map((b) => ({ sizeLabel: b.sizeLabel, inStockPcs: b.inStockPcs, status: b.status }))).toEqual([
      { sizeLabel: 'S', inStockPcs: 15, status: 'in_stock' }, { sizeLabel: 'M', inStockPcs: 15, status: 'in_stock' }, { sizeLabel: 'XL', inStockPcs: 20, status: 'in_stock' },
    ]);
    expect(sizeBatches.map((b) => buildBatchThermalLabel(b, spkFg).subtitle)).toEqual([
      expect.stringContaining('Ukuran S'), expect.stringContaining('Ukuran M'), expect.stringContaining('Ukuran XL'),
    ]);
    const xlFiltered = filterFgBatches({
      fgBatches: sizeBatches, pendingUnitCountByBatch: new Map(), viewMode: 'ready_stock', gradeFilter: 'A', modeFilter: 'batch', search: 'xl',
      spkMap: new Map([[spkFg.id, spkFg]]), modelMap: new Map(store.state.models.map((m) => [m.id, m])),
      spkMotifMap: new Map(store.state.spkMotifs.map((m) => [m.id, m])), motifMap: new Map(store.state.fabricMotifs.map((m) => [m.id, m])),
    });
    expect(xlFiltered.filteredBatches.map((b) => b.sizeLabel)).toEqual(['XL']);

    // 3) Partial 'batch'-mode FG outbound on Grade B (15 pcs Grade B -> Scan-In -> ship 6 pcs -> 9 pcs stay 'in_stock')
    const gradeBBatch = store.state.fgBatches.find((b) => b.spkMotifId === smBatchL.id && b.grade === 'B')!;
    expect(store.asRole('admin_gudang').scanInFgBatchOrUnits({ batchId: gradeBBatch.id, scannedQrs: [gradeBBatch.batchQr], rackLocation: 'FG-OBRAL-B1' }).ok).toBe(true);
    const snapBeforeShipB = store.snapshot();
    const poolGradeBRp = snapBeforeShipB.motifBreakdowns.find((m) => m.spkMotifId === smBatchL.id)!.fgReadyGradeBRp;
    expect(poolGradeBRp).toBeGreaterThan(0);

    expect(store.asRole('admin_gudang').recordFgOutbound({ batchId: gradeBBatch.id, qtyPcs: 6, destination: 'Obral Pasar Cikurubuk' }).ok).toBe(true);
    expect(store.state.fgBatches.find((b) => b.id === gradeBBatch.id)).toMatchObject({ grade: 'B', trackingMode: 'batch', initialPcs: 15, inStockPcs: 9, shippedPcs: 6, status: 'in_stock' });
    const snapAfterShipB = store.snapshot();
    const mbAfterB = snapAfterShipB.motifBreakdowns.find((m) => m.spkMotifId === smBatchL.id)!;
    expect(snapAfterShipB.netShippedCogsRp - snapBeforeShipB.netShippedCogsRp).toBeCloseTo((poolGradeBRp * 6) / 15, 9);
    expect(mbAfterB.fgReadyGradeBRp).toBeCloseTo((poolGradeBRp * 9) / 15, 9);
    expect(snapAfterShipB.fgReadyGradeBRp + snapAfterShipB.netShippedCogsRp).toBeCloseTo(snapBeforeShipB.fgReadyGradeBRp + snapBeforeShipB.netShippedCogsRp, 9);
    expect(snapAfterShipB.conservationDriftExactRp).toBe(0);
  });

  it('Baseline Guard: preserves Ringkas (Rp 18.074.200 / 150 pcs) & Demo Kaya (Rp 77.145.819 / 445 pcs) with Rp 0 conservation drift', () => {
    for (const [dataset, expectedAssetRp, expectedCutPcs] of [
      [createInitialAloraState(), 18_074_200, 150],
      [createRichDemoAloraState(), RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS],
    ] as const) {
      const snap = assertZeroDriftStep(dataset);
      expect(getReconciledAssetDisplayBuckets(snap).totalFactoryAssetRp).toBe(expectedAssetRp);
      expect(snap.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(expectedCutPcs);
    }
  });
});
