import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState as _rawInit, createRichDemoAloraState as _rawRich } from '../../data/seedIndex';
const createInitialAloraState = () => { const s = _rawInit(); return { ...s, companySettings: { ...s.companySettings, enableMultiWarehouse: true } } as typeof s; }; const createRichDemoAloraState = () => { const s = _rawRich(); return { ...s, companySettings: { ...s.companySettings, enableMultiWarehouse: true } } as typeof s; };
import { SEED_WAREHOUSES, cleanDecimalQty } from '../../data/seedWarehouses';
import { buildPendingFinanceGroups } from '../../features/finance-hpp/GrnPrintA4Modal';
import { getActiveMotifYards } from '../../features/gudang-kain/fabricUiHelpers';
import { CustomerReturnQcCard } from '../../features/produksi-wip/CustomerReturnQcCard';
import { GradeBBatchPrintCard } from '../../features/produksi-wip/GradeBBatchPrintCard';
import { buildThermalLabelsForBatch } from '../../features/produksi-wip/SteamBatchHistoryCard';
import { assertZeroConservationDrift, createDemoLedgerSession } from '../../services/demoLedgerSync';
import type { DemoLedgerTransport } from '../../services/demoLedgerTypes';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import { bindStoreActions } from '../../store/bindStoreActions';
import { applyReceiveFabricRolls, applyScanInFabricRolls, applyScanOutRollsToSpk } from '../../store/fabricActions';
import { applyLogCustomerReturn, applyRecordFgOutbound, applyResolveCustomerReturnQc, applyScanInFgBatchOrUnits } from '../../store/fgActions';
import { applyFlagDefectiveRollWithPause, applySubmitGelarBatchInspection } from '../../store/gelarDefectActions';
import { applyEditInventoryItem, applyInventoryTransaction, applySetInventoryItemPrice } from '../../store/inventoryActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import { applyCreateMultiMotifSpk, applySaveCuttingBreakdown } from '../../store/spkAndSewingActions';
import { hydrateAloraDatasetObject } from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { buildValuationInput } from '../../store/valuationMemoCache';
import { applyCancelWarehouseTransfer, applyCreateWarehouseTransfer, applyReceiveWarehouseTransfer, applyUpsertWarehouseSite } from '../../store/warehouseActions';
import { buildFgBatchTransferMutation } from '../../store/warehouseFgTransferHelper';
import { countWarehouseActiveAssets } from '../../store/warehouseTransferHelpers';
import { DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID, type UserProfile, type UserRole } from '../../types';
import { normalizeQrPayload } from '../../utils/formatters';
import { createEmptyQcSizeMatrix } from '../qcSizeAndReworkEngine';
import { resolveRepeatOrderMotif } from '../repeatOrderMotif';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';
import { buildWarehouseDirectoryItems } from '../warehouseDirectoryEngine';
import { computeWarehouseAssetBreakdown } from '../warehouseValuationSummary';

const pickUser = (state: AloraDataset, role: UserRole): UserProfile => state.users.find((u) => u.role === role)!;
const evalAll = (state: AloraDataset) => {
  const report = calculateFactoryValuation(buildValuationInput(state));
  return { report, buckets: getReconciledAssetDisplayBuckets(report), breakdown: computeWarehouseAssetBreakdown(state, report) };
};
const qcZeroBase = { reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0 } as const;

describe('S1 Acceptance & Regression — Core Data Integrity, Conservation Math & Custody Safety (F-01..F-10)', () => {
  it('F-01: generates 17-char SJ-TRF-YYMMDD-001/002, keeps 24-char QR comparison, and rejects cross-SJ scans', () => {
    let state = createRichDemoAloraState();
    const gudang = pickUser(state, 'admin_gudang');
    const rolls = state.fabricRolls.filter((r) => r.status === 'in_stock');
    const t1 = applyCreateWarehouseTransfer(state, gudang, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fabric_roll', mode: 'two_step', rollIds: [rolls[0].id],
    }).data!;
    const t2 = applyCreateWarehouseTransfer(t1.next, gudang, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fabric_roll', mode: 'two_step', rollIds: [rolls[1].id],
    }).data!;
    state = t2.next;
    expect(t1.transfer.sjNumber).toMatch(/^SJ-TRF-\d{6}-001$/);
    expect(t2.transfer.sjNumber).toMatch(/^SJ-TRF-\d{6}-002$/);
    expect(t1.transfer.sjNumber).toHaveLength(17);
    expect(applyReceiveWarehouseTransfer(state, gudang, { transferId: t1.transfer.id, scannedQr: t2.transfer.sjNumber }).ok).toBe(false);

    const [legacy1, legacy2] = ['SJ-TRF-20261216-001', 'SJ-TRF-20261216-002'];
    expect(normalizeQrPayload(legacy1)).toBe(legacy1);
    expect(normalizeQrPayload(legacy1)).not.toBe(normalizeQrPayload(legacy2));
    const withLegacy: AloraDataset = {
      ...state,
      warehouseTransfers: state.warehouseTransfers.map((t) => (t.id === t1.transfer.id ? { ...t, sjNumber: legacy1 } : t)),
    };
    expect(applyReceiveWarehouseTransfer(withLegacy, gudang, { transferId: t1.transfer.id, scannedQr: legacy2 }).ok).toBe(false);
    expect(applyReceiveWarehouseTransfer(withLegacy, gudang, { transferId: t1.transfer.id, scannedQr: legacy1 }).ok).toBe(true);
  });

  it('F-02: stamps frozen pre-R25 snapshots to Bojong Parang, survives default-switch to Sambong, and preserves Rp 0 drift', () => {
    const rich = createRichDemoAloraState();
    const owner = pickUser(rich, 'owner');
    const hydrated = hydrateAloraDatasetObject({
      ...rich, warehouses: undefined, warehouseTransfers: undefined,
      fabricRolls: rich.fabricRolls.map((r) => ({ ...r, warehouseId: undefined })),
      fgBatches: rich.fgBatches.map((b) => ({ ...b, warehouseId: undefined })),
      outboundLogs: rich.outboundLogs.map((o) => ({ ...o, warehouseId: undefined })),
      spks: rich.spks.map((s) => ({ ...s, warehouseId: undefined })),
      inventoryItems: rich.inventoryItems.map((i) => ({ ...i, stockByWarehouse: undefined })),
      inventoryTransactions: rich.inventoryTransactions.map((tx) => ({ ...tx, warehouseId: undefined })),
    });
    expect(hydrated.fabricRolls.every((r) => r.warehouseId === DEFAULT_WAREHOUSE_ID)).toBe(true);
    expect(hydrated.fgBatches.every((b) => b.warehouseId === DEFAULT_WAREHOUSE_ID)).toBe(true);
    expect(hydrated.spks.every((s) => s.warehouseId === DEFAULT_WAREHOUSE_ID)).toBe(true);
    const beforeHeld = countWarehouseActiveAssets(hydrated, DEFAULT_WAREHOUSE_ID);
    expect(beforeHeld.rolls).toBeGreaterThan(0);

    const sambong = hydrated.warehouses.find((w) => w.id === SECONDARY_WAREHOUSE_ID)!;
    const afterState = applyUpsertWarehouseSite(hydrated, owner, { ...sambong, isDefault: true }).data!.next;
    expect(afterState.warehouses.find((w) => w.id === SECONDARY_WAREHOUSE_ID)?.isDefault).toBe(true);
    expect(countWarehouseActiveAssets(afterState, DEFAULT_WAREHOUSE_ID)).toEqual(beforeHeld);
    expect(applyUpsertWarehouseSite(afterState, owner, { ...afterState.warehouses.find((w) => w.id === DEFAULT_WAREHOUSE_ID)!, isActive: false }).ok).toBe(false);
    const ev = evalAll(afterState);
    expect(ev.report.conservationDriftExactRp).toBe(0);
    expect(ev.breakdown.reconcilesWithReport).toBe(true);
  });

  it('F-03: rejects NaN, Infinity, and negative inputs across floor/GRN mutations and prevents Rp NaN in valuation', () => {
    const state = createInitialAloraState();
    const produksi = pickUser(state, 'admin_produksi');
    const koord = pickUser(state, 'koordinator_produksi');
    const gudang = pickUser(state, 'admin_gudang');
    const spk = state.spks.find((s) => s.status !== 'completed' && s.status !== 'cancelled')!;
    const sm = state.spkMotifs.find((m) => m.spkId === spk.id)!;
    const stockRoll = state.fabricRolls.find((r) => r.status === 'in_stock' && r.motifId === sm.motifId)!;
    const scanOut = applyScanOutRollsToSpk(state, gudang, spk.id, [stockRoll.qrCode], { allowOverTarget: true, overTargetReason: 'Uji NaN' });
    const issuedState = scanOut.ok && scanOut.data ? scanOut.data.next : state;
    const issuedRoll = issuedState.fabricRolls.find((r) => r.spkId === spk.id && r.status === 'issued_to_cutting')!;
    const baseGrn = {
      fabricTypeId: state.fabricTypes[0].id, motifName: 'Test Bad', colorVariant: 'Navy',
      supplierName: 'Sup', rackLocation: 'A1', rollCount: 1, yardPerRoll: 50, pricePerYardRp: 25000,
    };

    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1, 0]) {
      expect(applyFlagDefectiveRollWithPause(issuedState, produksi, { qrCode: issuedRoll.qrCode, yardReturned: bad, defectReason: 'Cacat' }).ok).toBe(false);
      expect(applySubmitGelarBatchInspection(issuedState, produksi, { spkId: spk.id, items: [{ rollId: issuedRoll.id, disposition: 'defective_return_supplier', yardReturned: bad }] }).ok).toBe(false);
      expect(applyCreateMultiMotifSpk(state, koord, { modelId: state.models[0].id, motifs: [{ motifId: sm.motifId, targetRolls: bad }] }).ok).toBe(false);
      expect(applyReceiveFabricRolls(state, gudang, { ...baseGrn, rollCount: bad }).ok).toBe(false);
    }
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -2]) {
      expect(applySaveCuttingBreakdown(state, produksi, { spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: bad, M: 10, L: 0, XL: 0 } }).ok).toBe(false);
      expect(applySaveCuttingBreakdown(state, produksi, { spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 5, M: 10, L: 0, XL: 0 }, permakMetersAdded: bad }).ok).toBe(false);
      expect(applyReceiveFabricRolls(state, gudang, { ...baseGrn, minStockYards: bad }).ok).toBe(false);
    }
    expect(applyReceiveFabricRolls(state, gudang, { ...baseGrn, pricePerYardRp: 0, priceStatus: 'confirmed' }).ok).toBe(false);

    const corrupted: AloraDataset = { ...state, fabricRolls: state.fabricRolls.map((r, i) => (i === 0 ? { ...r, yardInitial: Number.NaN } : r)) };
    expect(Number.isFinite(calculateFactoryValuation(buildValuationInput(corrupted)).conservationDriftExactRp)).toBe(true);
    expect(assertZeroConservationDrift(corrupted).ok).toBe(false);
  });

  it('F-04: keeps FG Rp in fgReadyTotalRp (not wipAssetRp) during FG transit and reconciles roll counts', () => {
    let state = createRichDemoAloraState();
    const gudang = pickUser(state, 'admin_gudang');
    const before = evalAll(state);
    const batch = state.fgBatches.find((b) => b.status === 'in_stock' && b.trackingMode === 'batch' && b.inStockPcs > 0)!;
    const roll = state.fabricRolls.find((r) => r.status === 'in_stock')!;

    state = applyCreateWarehouseTransfer(state, gudang, { fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fg_batch', mode: 'two_step', fgBatchId: batch.id }).data!.next;
    state = applyCreateWarehouseTransfer(state, gudang, { fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fabric_roll', mode: 'two_step', rollIds: [roll.id] }).data!.next;

    const mid = evalAll(state);
    expect(mid.report.fgReadyTotalRp).toBeCloseTo(before.report.fgReadyTotalRp, 6);
    expect(mid.buckets.wipAssetRp).toBe(before.buckets.wipAssetRp);
    expect(mid.report.rawFabricInStockRp).toBe(before.report.rawFabricInStockRp);
    expect(mid.breakdown.totalRawFabricRp).toBeCloseTo(mid.report.rawFabricInStockRp, 6);
    expect(mid.breakdown.reconcilesWithReport).toBe(true);
    expect(mid.breakdown.reconciliationDriftRp).toBe(0);
    expect(mid.breakdown.inTransit.fgPcs).toBe(batch.inStockPcs);
    expect(mid.breakdown.inTransit.rawFabricRollCount).toBe(1);
  });

  it('F-05 & F-06: prints ALR-U labels for Grade B per_pcs, stamps QC warehouseId, blocks B->A upgrade, and protects transit/matching batches', () => {
    let state = createInitialAloraState();
    const produksi = pickUser(state, 'admin_produksi');
    const gudang = pickUser(state, 'admin_gudang');
    const sa = state.sewingAssignments.find((s) => s.id === 'sew-002')!;
    const matrix = createEmptyQcSizeMatrix();
    matrix.S = { gradeA: 4, gradeB: 0, rework: 0, reject: 0 };
    matrix.M = { gradeA: 4, gradeB: 2, rework: 0, reject: 0 };

    state = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sa.id, buttoningAssignmentId: 'btn-002', passedGradeAPcs: 8,
      ...qcZeroBase, gradeBKainPcs: 2, gradeBReasonBreakdown: { cacat_kain_supplier: 2 },
      sizeMatrix: matrix, fgTrackingMode: 'per_pcs', autoCreateFgBatches: true,
    }).data!.next;

    const gradeBBatch = state.fgBatches.find((b) => b.grade === 'B' && b.trackingMode === 'per_pcs')!;
    const gradeBUnits = state.fgUnits.filter((u) => u.batchId === gradeBBatch.id);
    expect(gradeBBatch.warehouseId).toBe(DEFAULT_WAREHOUSE_ID);
    expect(gradeBUnits.every((u) => u.unitQr.startsWith('ALR-U-'))).toBe(true);

    const cardHtml = renderToStaticMarkup(React.createElement(GradeBBatchPrintCard, {
      spks: state.spks, spkMotifs: state.spkMotifs, models: state.models,
      fabricMotifs: state.fabricMotifs, fgBatches: state.fgBatches, fgUnits: state.fgUnits, onPrintThermalLabels: () => undefined,
    }));
    expect(cardHtml).toContain(gradeBBatch.batchQr);
    expect(buildThermalLabelsForBatch({
      batch: gradeBBatch, units: gradeBUnits, spks: state.spks, spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs,
    }).map((l) => l.qrCode)).toEqual(gradeBUnits.map((u) => u.unitQr));

    const gradeABatch = state.fgBatches.find((b) => b.grade === 'A' && b.trackingMode === 'per_pcs' && b.sizeLabel === 'S')!;
    const uQrsB = gradeBUnits.map((u) => u.unitQr);
    const uQrsA = state.fgUnits.filter((u) => u.batchId === gradeABatch.id).map((u) => u.unitQr);
    state = applyScanInFgBatchOrUnits(state, gudang, { batchId: gradeBBatch.id, scannedQrs: uQrsB }).data!.next;
    state = applyScanInFgBatchOrUnits(state, gudang, { batchId: gradeABatch.id, scannedQrs: uQrsA }).data!.next;
    state = applyRecordFgOutbound(state, gudang, { batchId: gradeBBatch.id, qtyPcs: 1, destination: 'Toko B', scannedUnitQrs: [uQrsB[0]] }).data!.next;
    state = applyRecordFgOutbound(state, gudang, { batchId: gradeABatch.id, qtyPcs: 1, destination: 'Toko A', scannedUnitQrs: [uQrsA[0]] }).data!.next;

    const retB = applyLogCustomerReturn(state, gudang, { batchId: gradeBBatch.id, qtyPcs: 1, reason: 'Retur B' }).data!;
    const retA = applyLogCustomerReturn(retB.next, gudang, { batchId: gradeABatch.id, qtyPcs: 1, reason: 'Retur A' }).data!;
    state = retA.next;

    expect(applyResolveCustomerReturnQc(state, produksi, { returnId: retB.customerReturn.id, finalGrade: 'A' }).ok).toBe(false);
    const retBHtml = renderToStaticMarkup(React.createElement(CustomerReturnQcCard, {
      canWrite: true, spks: state.spks, spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs,
      customerReturns: [retB.customerReturn], fgBatches: state.fgBatches, onResolveCustomerReturnQc: () => ({ ok: true, message: 'OK' }), onFeedback: () => undefined,
    }));
    expect(retBHtml).not.toContain('Layak Grade A');

    state = applyCreateWarehouseTransfer(state, gudang, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fg_batch', mode: 'two_step', fgBatchId: gradeABatch.id, fgUnitQrs: uQrsA.slice(1),
    }).data!.next;
    state = applyResolveCustomerReturnQc(state, produksi, { returnId: retA.customerReturn.id, finalGrade: 'A' }).data!;
    expect(state.fgBatches.find((b) => b.id === gradeABatch.id)?.status).toBe('in_transit_warehouse');
    const restockedUnit = state.fgUnits.find((u) => u.unitQr === uQrsA[0])!;
    expect(restockedUnit.status).toBe('in_stock');
    const targetBatch = state.fgBatches.find((b) => b.id === restockedUnit.batchId)!;
    expect([targetBatch.warehouseId, targetBatch.rackLocation]).toEqual([DEFAULT_WAREHOUSE_ID, 'BP-FG-A1']);

    const retA2 = applyLogCustomerReturn(state, gudang, { batchId: gradeABatch.id, qtyPcs: 1, reason: 'Downgrade B' });
    if (retA2.ok && retA2.data) {
      const movedB = { ...retA2.data.next, fgBatches: retA2.data.next.fgBatches.map((b) => (b.id === gradeBBatch.id ? { ...b, warehouseId: SECONDARY_WAREHOUSE_ID } : b)) };
      const createdRetB = applyResolveCustomerReturnQc(movedB, produksi, { returnId: retA2.data.customerReturn.id, finalGrade: 'B' }).data!.fgBatches.find((b) => b.id.startsWith('fgb-ret'));
      expect([createdRetB?.warehouseId, createdRetB?.trackingMode]).toEqual([DEFAULT_WAREHOUSE_ID, 'per_pcs']);
    }

    const desynced: AloraDataset = { ...state, fgBatches: state.fgBatches.map((b) => (b.id === gradeBBatch.id ? { ...b, inStockPcs: 5 } : b)) };
    expect(buildFgBatchTransferMutation(desynced, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fg_batch', mode: 'two_step', fgBatchId: gradeBBatch.id,
    }, SEED_WAREHOUSES[0], SEED_WAREHOUSES[1], 'wtrf-test', new Date().toISOString()).ok).toBe(false);
  });

  it('F-07: cancelWarehouseTransfer restores rolls, split/double-transit per_pcs FG, and 0.1+0.2 decimal accessories cleanly', () => {
    let state = createRichDemoAloraState();
    const gudang = pickUser(state, 'admin_gudang');
    const inv = pickUser(state, 'admin_inventory');
    const owner = pickUser(state, 'owner');

    const roll = state.fabricRolls.find((r) => r.status === 'in_stock')!;
    const rXfer = applyCreateWarehouseTransfer(state, gudang, { fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fabric_roll', mode: 'two_step', rollIds: [roll.id] }).data!;
    state = applyCancelWarehouseTransfer(rXfer.next, gudang, { transferId: rXfer.transfer.id, reason: 'Batal uji' }).data!.next;
    expect(state.fabricRolls.find((r) => r.id === roll.id)?.status).toBe('in_stock');
    expect(state.fabricRolls.find((r) => r.id === roll.id)?.rollHistory?.at(-1)?.action).toBe('transfer_cancel_warehouse');

    const perPcs = state.fgBatches.find((b) => b.status === 'in_stock' && b.trackingMode === 'per_pcs' && b.inStockPcs >= 4)!;
    const uQrs = state.fgUnits.filter((u) => u.batchId === perPcs.id && u.status === 'in_stock').map((u) => u.unitQr);
    const childXfer = applyCreateWarehouseTransfer(state, gudang, { fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fg_batch', mode: 'two_step', fgBatchId: perPcs.id, fgQtyPcs: 2, fgUnitQrs: uQrs.slice(0, 2) }).data!;
    state = applyCreateWarehouseTransfer(childXfer.next, gudang, { fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fg_batch', mode: 'two_step', fgBatchId: perPcs.id, fgUnitQrs: uQrs.slice(2) }).data!.next;
    state = applyCancelWarehouseTransfer(state, gudang, { transferId: childXfer.transfer.id }).data!.next;
    expect(state.fgBatches.find((b) => b.id === childXfer.transfer.items[0].childBatchId)?.status).toBe('in_stock');
    expect(state.fgBatches.find((b) => b.id === perPcs.id)?.status).toBe('in_transit_warehouse');

    const acc = state.inventoryItems[0];
    const x1 = applyCreateWarehouseTransfer(state, inv, { fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'accessory', mode: 'two_step', inventoryItemId: acc.id, accessoryQty: 0.1 }).data!;
    const x2 = applyCreateWarehouseTransfer(x1.next, inv, { fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'accessory', mode: 'two_step', inventoryItemId: acc.id, accessoryQty: 0.2 }).data!;
    expect(cleanDecimalQty(x2.next.inventoryItems.find((i) => i.id === acc.id)!.inTransitQty ?? 0)).toBe(0.3);
    state = applyCancelWarehouseTransfer(x2.next, inv, { transferId: x1.transfer.id }).data!.next;
    state = applyCancelWarehouseTransfer(state, inv, { transferId: x2.transfer.id }).data!.next;
    expect(state.inventoryItems.find((i) => i.id === acc.id)?.inTransitQty).toBe(0);
    expect(state.inventoryItems.find((i) => i.id === acc.id)?.stockByWarehouse?.[DEFAULT_WAREHOUSE_ID]).toBe(acc.currentStock);

    const emptyBranch = applyUpsertWarehouseSite(state, owner, { code: 'WH-EMP', name: 'Cabang Kosong', address: 'Tasik' }).data!;
    expect(applyUpsertWarehouseSite(emptyBranch.next, owner, { ...emptyBranch.site, isActive: false }).ok).toBe(true);
    expect(evalAll(state).report.conservationDriftExactRp).toBe(0);
  });

  it('F-08: conserves Rp on return_from_spk & rational MWA, guards 0-price edit, separates GRNs, and syncs rollHistory', () => {
    let state = createInitialAloraState();
    const inv = pickUser(state, 'admin_inventory');
    const owner = pickUser(state, 'owner');
    const finance = pickUser(state, 'admin_finance');
    const ownerInv: UserProfile = { ...owner, extraCapabilities: ['admin_inventory'] };
    const spk = state.spks.find((s) => s.status !== 'completed' && s.status !== 'cancelled')!;
    const item = state.inventoryItems.find((i) => i.skuCode === 'ACC-KNC-14')!;

    let mwaState: AloraDataset = { ...state, inventoryItems: state.inventoryItems.map((i) => (i.id === item.id ? { ...i, currentStock: 0, unitPriceRp: 0, stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 0 }, inTransitQty: 0 } : i)) };
    mwaState = applyInventoryTransaction(mwaState, ownerInv, { itemId: item.id, txType: 'in', qty: 50_000, unitPriceRp: 154 }).data!;
    mwaState = applyInventoryTransaction(mwaState, ownerInv, { itemId: item.id, txType: 'in', qty: 100_000, unitPriceRp: 150 }).data!;
    const afterMwa = mwaState.inventoryItems.find((i) => i.id === item.id)!;
    expect(Math.round(afterMwa.currentStock * afterMwa.unitPriceRp)).toBe(22_700_000);
    expect(evalAll(mwaState).report.conservationDriftExactRp).toBe(0);

    const zeroSku = { ...item, id: 'inv-zero-ret', skuCode: 'ACC-ZERO', currentStock: 10, unitPriceRp: 0, stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 10 }, inTransitQty: 0 };
    state = { ...state, inventoryItems: [...state.inventoryItems, zeroSku] };
    state = applyInventoryTransaction(state, inv, { itemId: zeroSku.id, txType: 'out', allocationTarget: 'spk', spkId: spk.id, qty: 4 }).data!;
    state = applyInventoryTransaction(state, ownerInv, { itemId: zeroSku.id, txType: 'in', qty: 10, unitPriceRp: 1000 }).data!;
    state = applyInventoryTransaction(state, inv, { itemId: zeroSku.id, txType: 'return_from_spk', spkId: spk.id, qty: 4 }).data!;
    expect(state.inventoryItems.find((i) => i.id === zeroSku.id)?.unitPriceRp).toBe(800);
    expect(evalAll(state).report.conservationDriftExactRp).toBe(0);

    state = applyInventoryTransaction(state, inv, { itemId: item.id, txType: 'out', allocationTarget: 'spk', spkId: spk.id, qty: 5 }).data!;
    state = applySetInventoryItemPrice(state, finance, { itemId: item.id, unitPriceRp: item.unitPriceRp + 200, reason: 'Naik' }).data!.next;
    state = applyInventoryTransaction(state, inv, { itemId: item.id, txType: 'return_from_spk', spkId: spk.id, qty: 5 }).data!;
    expect(evalAll(state).report.conservationDriftExactRp).toBe(0);
    expect(applyEditInventoryItem(state, ownerInv, { itemId: item.id, skuCode: item.skuCode, name: item.name, category: item.category, unit: item.unit, minStock: item.minStock, unitPriceRp: 0 }).ok).toBe(false);

    const gudang = pickUser(state, 'admin_gudang');
    const grn1 = applyReceiveFabricRolls(state, gudang, { fabricTypeId: state.fabricTypes[0].id, motifName: 'Split Grn', colorVariant: 'Cream', supplierName: 'Sup A', rackLocation: 'A1', rollCount: 1, yardPerRoll: 50, pricePerYardRp: 0, priceStatus: 'pending_finance' }).data!;
    const r1 = { ...grn1.rolls[0], receivedAt: '2026-12-16T08:00:00+07:00', yardReturned: 10, rollHistory: [{ at: '2026-12-16T08:00:00+07:00', actorName: 'Sinta', action: 'gelar_defective' as const, yardRemoved: 10, removedValueRp: 0 }] };
    const r2 = { ...grn1.rolls[0], id: 'roll-grn-2', qrCode: 'ALR-R-99992', rollNumber: 2, receivedAt: '2026-12-16T09:00:00+07:00' };
    expect(buildPendingFinanceGroups([r1, r2], new Map([[grn1.motif.id, grn1.motif]]))).toHaveLength(2);

    const rollState: AloraDataset = { ...state, fabricRolls: [...state.fabricRolls, r1] };
    expect(applyAdminAndPayrollHelpers(rollState, finance, { kind: 'settle_roll_price', rollIds: [r1.id, 'missing'], pricePerYardRp: 30000 }).ok).toBe(false);
    const settled = applyAdminAndPayrollHelpers(rollState, finance, { kind: 'settle_roll_price', rollIds: [r1.id], pricePerYardRp: 30000 }).data!.next;
    expect(settled.fabricRolls.find((r) => r.id === r1.id)?.rollHistory?.[0].removedValueRp).toBe(300_000);
    expect(applyAdminAndPayrollHelpers(settled, finance, { kind: 'settle_roll_price', rollIds: [r1.id], pricePerYardRp: 31000 }).ok).toBe(false);
    const corrected = applyAdminAndPayrollHelpers(settled, finance, { kind: 'correct_roll_price', rollIds: [r1.id], newPricePerYardRp: 32000, reason: 'Revisi' }).data!.next;
    expect(corrected.fabricRolls.find((r) => r.id === r1.id)?.rollHistory?.[0].removedValueRp).toBe(320_000);
  });

  it('F-09: keeps repeat-order & low-stock aware of transit rolls, blocks closed-SPK mutations, and caps per-size rework resolution', () => {
    let state = createInitialAloraState();
    const produksi = pickUser(state, 'admin_produksi');
    const motif = state.fabricMotifs[0];
    const transitOnly = state.fabricRolls.filter((r) => r.motifId === motif.id).map((r) => ({ ...r, status: 'in_transit_warehouse' as const }));
    expect(resolveRepeatOrderMotif({ motifName: motif.motifName, fabricTypeCode: 'CTN', fabricTypeId: motif.fabricTypeId, colorVariant: motif.colorVariant, incomingRollCount: 1, existingMotifs: state.fabricMotifs, existingRolls: transitOnly }).mode).toBe('continue_existing_code');
    expect(getActiveMotifYards(motif.id, transitOnly).rollCount).toBe(transitOnly.length);
    expect(buildWarehouseDirectoryItems({ fabricTypes: state.fabricTypes, fabricMotifs: [motif], fabricRolls: transitOnly, remnantPermakStocks: [], fgBatches: [], inventoryItems: [], models: [], spks: [], spkMotifs: [] })[0].isLowStock).toBe(transitOnly.reduce((s, r) => s + r.yardInitial, 0) < motif.minStockYards);

    const sa = state.sewingAssignments.find((s) => s.id === 'sew-002')!;
    const spk = state.spks.find((s) => s.id === sa.spkId)!;
    const roll = state.fabricRolls.find((r) => r.spkId === spk.id && (r.status === 'issued_to_cutting' || r.status === 'consumed_in_spk'))!;
    const closed: AloraDataset = { ...state, spks: state.spks.map((s) => (s.id === spk.id ? { ...s, status: 'completed' } : s)) };
    expect(applyFlagDefectiveRollWithPause(closed, produksi, { qrCode: roll.qrCode, yardReturned: 5, defectReason: 'Cacat' }).ok).toBe(false);
    expect(applyRecordQcInspection(closed, produksi, { sewingAssignmentId: sa.id, passedGradeAPcs: 1, ...qcZeroBase }).ok).toBe(false);
    expect(applyRecordSteamHandover(closed, produksi, { spkMotifId: sa.spkMotifId, steamedPcs: 1, trackingMode: 'batch' }).ok).toBe(false);

    const m1 = createEmptyQcSizeMatrix();
    m1.S = { gradeA: 5, gradeB: 0, rework: 2, reject: 0 };
    state = applyRecordQcInspection(state, produksi, { sewingAssignmentId: sa.id, buttoningAssignmentId: 'btn-002', passedGradeAPcs: 5, ...qcZeroBase, reworkSeamPcs: 2, sizeMatrix: m1 }).data!.next;
    const overMatrix = createEmptyQcSizeMatrix();
    overMatrix.M = { gradeA: 3, gradeB: 0, rework: 0, reject: 0 };
    expect(applyRecordQcInspection(state, produksi, { sewingAssignmentId: sa.id, buttoningAssignmentId: 'btn-002', passedGradeAPcs: 3, ...qcZeroBase, sizeMatrix: overMatrix, resolvesReworkBySize: { M: 3 } }).ok).toBe(false);

    const legacyQc = applyRecordQcInspection(createInitialAloraState(), produksi, { sewingAssignmentId: sa.id, buttoningAssignmentId: 'btn-002', passedGradeAPcs: 4, ...qcZeroBase, reworkSeamPcs: 2 }).data!.next;
    expect(applyRecordQcInspection(legacyQc, produksi, { sewingAssignmentId: sa.id, buttoningAssignmentId: 'btn-002', passedGradeAPcs: 2, ...qcZeroBase, resolvesReworkBySize: { S: 2 } }).ok).toBe(true);
  });

  it('F-10: enforces active/capable warehouse guards, cross-site scan-out block, partial per_pcs lock, cloud blank warehouses & drift check', async () => {
    let state = createInitialAloraState();
    const [owner, gudang, koord, produksi, inv] = [pickUser(state, 'owner'), pickUser(state, 'admin_gudang'), pickUser(state, 'koordinator_produksi'), pickUser(state, 'admin_produksi'), pickUser(state, 'admin_inventory')];
    const inactiveWh = { ...SEED_WAREHOUSES[1], id: 'wh-off', code: 'WH-OFF', name: 'Off', isActive: false };
    state = { ...state, warehouses: [...state.warehouses, inactiveWh] };

    expect(applyReceiveFabricRolls(state, gudang, { fabricTypeId: state.fabricTypes[0].id, motifName: 'Test Off', colorVariant: 'Blue', supplierName: 'Sup', rackLocation: 'A1', rollCount: 1, yardPerRoll: 50, pricePerYardRp: 20000, warehouseId: inactiveWh.id }).ok).toBe(false);
    expect(applyCreateMultiMotifSpk(state, koord, { modelId: state.models[0].id, warehouseId: SECONDARY_WAREHOUSE_ID, motifs: [{ motifId: state.fabricMotifs[0].id, targetRolls: 1 }] }).ok).toBe(false);
    const safeSpk = applyCreateMultiMotifSpk(state, { ...koord, defaultWarehouseId: SECONDARY_WAREHOUSE_ID }, { modelId: state.models[0].id, motifs: [{ motifId: state.fabricMotifs[0].id, targetRolls: 1 }] });
    expect(safeSpk.ok).toBe(true);
    expect(safeSpk.data!.spk.warehouseId).toBe(DEFAULT_WAREHOUSE_ID);

    const grnSmb = applyReceiveFabricRolls(state, gudang, { fabricTypeId: state.fabricTypes[0].id, motifName: state.fabricMotifs[0].motifName, colorVariant: state.fabricMotifs[0].colorVariant, supplierName: 'Sup', rackLocation: 'SMB-A1', rollCount: 1, yardPerRoll: 50, pricePerYardRp: 20000, warehouseId: SECONDARY_WAREHOUSE_ID }).data!;
    state = applyScanInFabricRolls(grnSmb.next, gudang, [grnSmb.rolls[0].qrCode], 'SMB-A1', { warehouseId: SECONDARY_WAREHOUSE_ID }).data!.next;
    expect(applyScanOutRollsToSpk(state, gudang, safeSpk.data!.spk.id, [grnSmb.rolls[0].qrCode]).ok).toBe(false);
    expect(applyInventoryTransaction(state, inv, { itemId: state.inventoryItems[0].id, txType: 'out', qty: 1, warehouseId: inactiveWh.id }).ok).toBe(false);

    const steam = applyRecordSteamHandover(state, produksi, { spkMotifId: state.spkMotifs[0].id, steamedPcs: 2, trackingMode: 'per_pcs', warehouseId: DEFAULT_WAREHOUSE_ID }).data!;
    state = applyScanInFgBatchOrUnits(steam.next, gudang, { batchId: steam.batch.id, scannedQrs: [steam.units[0].unitQr], warehouseId: DEFAULT_WAREHOUSE_ID }).data!.next;
    expect(applyScanInFgBatchOrUnits(state, gudang, { batchId: steam.batch.id, scannedQrs: [steam.units[1].unitQr], warehouseId: SECONDARY_WAREHOUSE_ID }).ok).toBe(false);

    let resetPayload: AloraDataset | undefined;
    const transport: DemoLedgerTransport = {
      getLedger: async () => ({ initialized: false }), getMeta: async () => ({ initialized: false }),
      initIfEmpty: async (d) => ({ initialized: true, preset: 'ringkas', version: 1, resetEpoch: 1, updatedByName: 'Sys', updatedByRole: 'owner', lastActionLabel: 'INIT', updatedAt: new Date().toISOString(), dataset: d }),
      saveLedger: async () => ({ ok: true, code: 'SAVED', version: 2, resetEpoch: 1, preset: null, updatedAt: new Date().toISOString() }),
      resetLedger: async (p) => { resetPayload = p.dataset; return { ok: true, code: 'RESET_OK', version: 3, resetEpoch: 2, preset: null, updatedAt: new Date().toISOString() }; },
    };
    const session = createDemoLedgerSession({ transport, initialDataset: state, onStateChange: () => undefined, onApplyRemoteSnapshot: () => undefined, onApplyDatasetOnly: () => undefined });
    expect((await session.requestReset('kosong', 'KEY', 'Owner')).ok).toBe(true);
    expect(resetPayload?.warehouses.some((w) => w.id === inactiveWh.id)).toBe(true);

    let committed = false;
    const drifted: AloraDataset = { ...state, fabricRolls: state.fabricRolls.map((r, i) => (i === 0 ? { ...r, yardInitial: Number.NaN } : r)) };
    expect(bindStoreActions(drifted, owner, () => { committed = true; }).updateCompanySettings({ companyName: 'Test Drift' }).ok).toBe(false);
    expect(committed).toBe(false);
  });
});
