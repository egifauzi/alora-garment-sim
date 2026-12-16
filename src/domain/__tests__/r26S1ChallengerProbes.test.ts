import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState as _rawInit, createRichDemoAloraState as _rawRich } from '../../data/seedIndex';
const createInitialAloraState = () => { const s = _rawInit(); return { ...s, companySettings: { ...s.companySettings, enableMultiWarehouse: true } } as typeof s; }; const createRichDemoAloraState = () => { const s = _rawRich(); return { ...s, companySettings: { ...s.companySettings, enableMultiWarehouse: true } } as typeof s; };
import { cleanDecimalQty } from '../../data/seedWarehouses';
import { applyLogCustomerReturn, applyRecordFgOutbound, applyResolveCustomerReturnQc, applyScanInFgBatchOrUnits } from '../../store/fgActions';
import { applyInventoryTransaction, applySetInventoryItemPrice } from '../../store/inventoryActions';
import { applyRecordQcInspection } from '../../store/qcAndSteamActions';
import { hydrateAloraDatasetObject } from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { buildValuationInput } from '../../store/valuationMemoCache';
import { applyCancelWarehouseTransfer, applyCreateWarehouseTransfer, applyReceiveWarehouseTransfer, applyUpsertWarehouseSite } from '../../store/warehouseActions';
import { countWarehouseActiveAssets } from '../../store/warehouseTransferHelpers';
import { DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID, type UserProfile, type UserRole } from '../../types';
import { normalizeQrPayload } from '../../utils/formatters';
import { getSpkAccessoryReturnAllowance } from '../inventoryReturnAllowance';
import { createEmptyQcSizeMatrix, validateReworkResolution } from '../qcSizeAndReworkEngine';
import { calculateFactoryValuation } from '../valuationEngine';
import { computeWarehouseAssetBreakdown } from '../warehouseValuationSummary';

const pickUser = (state: AloraDataset, role: UserRole): UserProfile => state.users.find((u) => u.role === role)!;
const evalReport = (state: AloraDataset) => {
  const report = calculateFactoryValuation(buildValuationInput(state));
  return { report, breakdown: computeWarehouseAssetBreakdown(state, report) };
};
const qcZeroBase = { reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0 } as const;

describe('Gate 2 S1 Empirical Challenger Probes (F-01..F-10)', () => {
  it('Probe 1 (F-01): SJ-TRF 17-char & 19-char -001/-002/-010 & weird whitespace/punctuation QR payloads never collide', () => {
    let state = createRichDemoAloraState();
    const gudang = pickUser(state, 'admin_gudang');
    const rolls = state.fabricRolls.filter((r) => r.status === 'in_stock');
    const created: Array<{ id: string; sjNumber: string }> = [];
    for (let i = 0; i < 10; i++) {
      const res = applyCreateWarehouseTransfer(state, gudang, {
        fromWarehouseId: DEFAULT_WAREHOUSE_ID,
        toWarehouseId: SECONDARY_WAREHOUSE_ID,
        assetKind: 'fabric_roll',
        mode: 'two_step',
        rollIds: [rolls[i].id],
      });
      expect(res.ok).toBe(true);
      created.push({ id: res.data!.transfer.id, sjNumber: res.data!.transfer.sjNumber });
      state = res.data!.next;
    }

    const [t001, t002, t010] = [created[0], created[1], created[9]];
    expect(t001.sjNumber).toMatch(/^SJ-TRF-\d{6}-001$/);
    expect(t002.sjNumber).toMatch(/^SJ-TRF-\d{6}-002$/);
    expect(t010.sjNumber).toMatch(/^SJ-TRF-\d{6}-010$/);
    expect(t010.sjNumber).toHaveLength(17);

    // Reject cross-SJ & punctuation-mangled payloads on 17-char codes
    expect(applyReceiveWarehouseTransfer(state, gudang, { transferId: t001.id, scannedQr: t010.sjNumber }).ok).toBe(false);
    expect(applyReceiveWarehouseTransfer(state, gudang, { transferId: t001.id, scannedQr: '  !!!@@@###  ' }).ok).toBe(false);
    expect(applyReceiveWarehouseTransfer(state, gudang, { transferId: t001.id, scannedQr: `  ${t002.sjNumber.toLowerCase()}\r\n` }).ok).toBe(false);

    // 19-char legacy codes -001 vs -002 vs -010 with weird punctuation/whitespace
    const leg1 = 'SJ-TRF-20261216-001';
    const leg2 = 'SJ-TRF-20261216-002';
    const leg10 = 'SJ-TRF-20261216-010';
    const legacyState: AloraDataset = {
      ...state,
      warehouseTransfers: state.warehouseTransfers.map((t) =>
        t.id === t001.id ? { ...t, sjNumber: leg1 } : t.id === t002.id ? { ...t, sjNumber: leg2 } : t.id === t010.id ? { ...t, sjNumber: leg10 } : t,
      ),
    };
    expect(applyReceiveWarehouseTransfer(legacyState, gudang, { transferId: t001.id, scannedQr: leg2 }).ok).toBe(false);
    expect(applyReceiveWarehouseTransfer(legacyState, gudang, { transferId: t001.id, scannedQr: leg10 }).ok).toBe(false);
    expect(applyReceiveWarehouseTransfer(legacyState, gudang, { transferId: t001.id, scannedQr: ' !!sj-trf-20261216-010\t\n ' }).ok).toBe(false);
    expect(applyReceiveWarehouseTransfer(legacyState, gudang, { transferId: t001.id, scannedQr: '  sj-trf-20261216-001 \n' }).ok).toBe(true);

    fc.assert(
      fc.property(fc.integer({ min: 1, max: 999 }), fc.integer({ min: 1, max: 999 }), (a, b) => {
        if (a === b) return true;
        const c1 = `SJ-TRF-20261216-${String(a).padStart(3, '0')}`;
        const c2 = `SJ-TRF-20261216-${String(b).padStart(3, '0')}`;
        return normalizeQrPayload(` ${c1.toLowerCase()} `) !== normalizeQrPayload(`${c2}!`);
      }),
      { numRuns: 100 },
    );
  });

  it('Probe 2 (F-02): frozen pre-R25 snapshot hydrated & default switched twice preserves zero teleportation and Selisih Rp 0', () => {
    const rich = createRichDemoAloraState();
    const owner = pickUser(rich, 'owner');
    const frozen = {
      ...rich,
      warehouses: undefined,
      warehouseTransfers: undefined,
      rejectRecords: undefined,
      fabricRolls: rich.fabricRolls.map((r) => ({ ...r, warehouseId: undefined })),
      fgBatches: rich.fgBatches.map((b) => ({ ...b, warehouseId: undefined })),
      outboundLogs: rich.outboundLogs.map((o) => ({ ...o, warehouseId: undefined })),
      spks: rich.spks.map((s) => ({ ...s, warehouseId: undefined })),
      inventoryItems: rich.inventoryItems.map((i) => ({ ...i, stockByWarehouse: undefined })),
      inventoryTransactions: rich.inventoryTransactions.map((tx) => ({ ...tx, warehouseId: undefined })),
    };

    const hydrated = hydrateAloraDatasetObject(frozen);
    const heldBefore = countWarehouseActiveAssets(hydrated, DEFAULT_WAREHOUSE_ID);
    expect(heldBefore.rolls).toBeGreaterThan(0);
    expect(heldBefore.fgBatches).toBeGreaterThan(0);
    expect(heldBefore.accessorySkus).toBeGreaterThan(0);

    // Switch default #1: Bojong Parang -> Sambong
    const sambong = hydrated.warehouses.find((w) => w.id === SECONDARY_WAREHOUSE_ID)!;
    const afterSwitch1 = applyUpsertWarehouseSite(hydrated, owner, { ...sambong, isDefault: true }).data!.next;
    expect(countWarehouseActiveAssets(afterSwitch1, DEFAULT_WAREHOUSE_ID)).toEqual(heldBefore);
    expect(countWarehouseActiveAssets(afterSwitch1, SECONDARY_WAREHOUSE_ID)).toEqual({
      rolls: 0, fgBatches: 0, accessorySkus: 0, inTransitTransfers: 0,
    });

    // Switch default #2: Sambong -> new 3rd branch Cihideung (isDefault: true)
    const afterSwitch2 = applyUpsertWarehouseSite(afterSwitch1, owner, {
      code: 'WH-CHD', name: 'Cihideung', address: 'Tasikmalaya', isDefault: true,
      supportsRawFabric: true, supportsFinishedGoods: true, supportsAccessories: true, supportsProductionFloor: true,
    }).data!;
    expect(afterSwitch2.site.isDefault).toBe(true);
    expect(countWarehouseActiveAssets(afterSwitch2.next, DEFAULT_WAREHOUSE_ID)).toEqual(heldBefore);
    expect(countWarehouseActiveAssets(afterSwitch2.next, afterSwitch2.site.id)).toEqual({
      rolls: 0, fgBatches: 0, accessorySkus: 0, inTransitTransfers: 0,
    });

    // Bojong Parang still holds original assets -> deactivation blocked
    const bpAfter = afterSwitch2.next.warehouses.find((w) => w.id === DEFAULT_WAREHOUSE_ID)!;
    expect(applyUpsertWarehouseSite(afterSwitch2.next, owner, { ...bpAfter, isActive: false }).ok).toBe(false);

    const { report, breakdown } = evalReport(afterSwitch2.next);
    expect(report.conservationDriftExactRp).toBe(0);
    expect(breakdown.reconcilesWithReport).toBe(true);
    expect(breakdown.reconciliationDriftRp).toBe(0);
  });

  it('Probe 3 (F-07): 0.1+0.2 and 1/3 repeating decimal accessory transfers, partial receives, cancel, and warehouse deactivation', () => {
    let state = createInitialAloraState();
    const owner = pickUser(state, 'owner');
    const inv = pickUser(state, 'admin_inventory');
    const branchRes = applyUpsertWarehouseSite(state, owner, {
      code: 'WH-DEC', name: 'Gudang Desimal', address: 'Tasikmalaya',
      supportsRawFabric: true, supportsFinishedGoods: true, supportsAccessories: true, supportsProductionFloor: false,
    }).data!;
    state = branchRes.next;
    const whDecId = branchRes.site.id;

    // Seed an item solely at whDecId with exact qty 1 (will split by 1/3 + 0.1 + 0.2 + remainder)
    const baseSku = state.inventoryItems[0];
    const decSku = {
      ...baseSku,
      id: 'inv-dec-probe',
      skuCode: 'ACC-DEC-PROBE',
      currentStock: 1,
      unitPriceRp: 12_000,
      stockByWarehouse: { [whDecId]: 1 },
      inTransitQty: 0,
    };
    state = { ...state, inventoryItems: [...state.inventoryItems, decSku] };

    const tThird1 = applyCreateWarehouseTransfer(state, inv, {
      fromWarehouseId: whDecId, toWarehouseId: DEFAULT_WAREHOUSE_ID, assetKind: 'accessory', mode: 'two_step',
      inventoryItemId: decSku.id, accessoryQty: 1 / 3,
    }).data!;
    const tPoint1 = applyCreateWarehouseTransfer(tThird1.next, inv, {
      fromWarehouseId: whDecId, toWarehouseId: DEFAULT_WAREHOUSE_ID, assetKind: 'accessory', mode: 'two_step',
      inventoryItemId: decSku.id, accessoryQty: 0.1,
    }).data!;
    const tPoint2 = applyCreateWarehouseTransfer(tPoint1.next, inv, {
      fromWarehouseId: whDecId, toWarehouseId: DEFAULT_WAREHOUSE_ID, assetKind: 'accessory', mode: 'two_step',
      inventoryItemId: decSku.id, accessoryQty: 0.2,
    }).data!;
    state = tPoint2.next;

    // Partial receive of 0.1 and 1/3, then cancel 0.2 -> remaining at whDecId must be exact clean decimal
    state = applyReceiveWarehouseTransfer(state, inv, { transferId: tPoint1.transfer.id, scannedQr: tPoint1.transfer.sjNumber }).data!.next;
    state = applyReceiveWarehouseTransfer(state, inv, { transferId: tThird1.transfer.id, scannedQr: tThird1.transfer.sjNumber }).data!.next;
    state = applyCancelWarehouseTransfer(state, inv, { transferId: tPoint2.transfer.id, reason: 'Uji batal desimal' }).data!.next;

    const midItem = state.inventoryItems.find((i) => i.id === decSku.id)!;
    expect(midItem.inTransitQty).toBe(0);
    const remAtDec = midItem.stockByWarehouse?.[whDecId] ?? 0;
    expect(remAtDec).toBe(cleanDecimalQty(1 - 0.1 - cleanDecimalQty(1 / 3)));

    // Drain remaining stock from whDecId -> whDecId must have 0 active assets & deactivate cleanly
    const tDrain = applyCreateWarehouseTransfer(state, inv, {
      fromWarehouseId: whDecId, toWarehouseId: DEFAULT_WAREHOUSE_ID, assetKind: 'accessory', mode: 'two_step',
      inventoryItemId: decSku.id, accessoryQty: remAtDec,
    }).data!;
    state = applyReceiveWarehouseTransfer(tDrain.next, inv, { transferId: tDrain.transfer.id }).data!.next;

    const heldDec = countWarehouseActiveAssets(state, whDecId);
    expect(heldDec).toEqual({ rolls: 0, fgBatches: 0, accessorySkus: 0, inTransitTransfers: 0 });
    expect(applyUpsertWarehouseSite(state, owner, { ...branchRes.site, isActive: false }).ok).toBe(true);
    const { report, breakdown } = evalReport(state);
    expect(report.conservationDriftExactRp).toBe(0);
    expect(breakdown.reconcilesWithReport).toBe(true);
  });

  it('Probe 4 (F-04/F-06/F-07): per_pcs split -> second split -> cancel one -> Customer Return on shipped unit from in-transit batch keeps fgUnits & drift Rp 0', () => {
    let state = createInitialAloraState();
    const produksi = pickUser(state, 'admin_produksi');
    const gudang = pickUser(state, 'admin_gudang');
    const sa = state.sewingAssignments.find((s) => s.id === 'sew-002')!;
    const matrix = createEmptyQcSizeMatrix();
    matrix.S = { gradeA: 6, gradeB: 0, rework: 0, reject: 0 };

    state = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sa.id, buttoningAssignmentId: 'btn-002', passedGradeAPcs: 6,
      ...qcZeroBase, sizeMatrix: matrix, fgTrackingMode: 'per_pcs', autoCreateFgBatches: true,
    }).data!.next;

    const batch = state.fgBatches.find((b) => b.spkMotifId === sa.spkMotifId && b.grade === 'A' && b.trackingMode === 'per_pcs' && b.sizeLabel === 'S')!;
    const allUnitQrs = state.fgUnits.filter((u) => u.batchId === batch.id).map((u) => u.unitQr);
    expect(allUnitQrs).toHaveLength(6);

    state = applyScanInFgBatchOrUnits(state, gudang, { batchId: batch.id, scannedQrs: allUnitQrs }).data!.next;
    // Ship 2 units (U0, U1) so 4 remain in_stock
    state = applyRecordFgOutbound(state, gudang, {
      batchId: batch.id, qtyPcs: 2, destination: 'Toko Probe', scannedUnitQrs: allUnitQrs.slice(0, 2),
    }).data!.next;

    // Split #1: 2 units (U2, U3) -> childBatch C1 (in_transit_warehouse)
    const split1 = applyCreateWarehouseTransfer(state, gudang, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fg_batch',
      mode: 'two_step', fgBatchId: batch.id, fgQtyPcs: 2, fgUnitQrs: allUnitQrs.slice(2, 4),
    }).data!;
    // Split #2: remaining 2 units (U4, U5) -> parent batch itself becomes in_transit_warehouse
    const split2 = applyCreateWarehouseTransfer(split1.next, gudang, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fg_batch',
      mode: 'two_step', fgBatchId: batch.id, fgQtyPcs: 2, fgUnitQrs: allUnitQrs.slice(4, 6),
    }).data!;
    expect(split2.next.fgBatches.find((b) => b.id === batch.id)?.status).toBe('in_transit_warehouse');

    // Cancel split #1 while parent is in_transit_warehouse -> C1 reverts in-place to in_stock
    const childId = split1.transfer.items[0].childBatchId!;
    state = applyCancelWarehouseTransfer(split2.next, gudang, { transferId: split1.transfer.id, reason: 'Batal split 1' }).data!.next;
    expect(state.fgBatches.find((b) => b.id === childId)?.status).toBe('in_stock');
    expect(state.fgBatches.find((b) => b.id === batch.id)?.status).toBe('in_transit_warehouse');

    // Customer Return on shipped unit U0 from the in-transit parent batch
    const ret = applyLogCustomerReturn(state, gudang, { batchId: batch.id, qtyPcs: 1, reason: 'Retur saat transit' }).data!;
    state = applyResolveCustomerReturnQc(ret.next, produksi, { returnId: ret.customerReturn.id, finalGrade: 'A' }).data!;

    // Parent remains in_transit_warehouse with 2 in_stock units & shippedPcs decremented to 1; U0 restocked to in_stock batch
    const parentAfter = state.fgBatches.find((b) => b.id === batch.id)!;
    expect(parentAfter.status).toBe('in_transit_warehouse');
    expect(parentAfter.shippedPcs).toBe(1);
    const u0 = state.fgUnits.find((u) => u.unitQr === allUnitQrs[0])!;
    expect(u0.status).toBe('in_stock');
    expect(state.fgBatches.find((b) => b.id === u0.batchId)?.status).toBe('in_stock');

    // Verify per-batch fgUnits in_stock count matches batch.inStockPcs and valuation reconciles with Rp 0 drift
    for (const b of state.fgBatches.filter((x) => x.trackingMode === 'per_pcs' && (x.status === 'in_stock' || x.status === 'in_transit_warehouse'))) {
      const unitInStock = state.fgUnits.filter((u) => u.batchId === b.id && u.status === 'in_stock').length;
      expect(unitInStock).toBe(b.inStockPcs);
    }
    const { report, breakdown } = evalReport(state);
    expect(report.conservationDriftExactRp).toBe(0);
    expect(breakdown.reconcilesWithReport).toBe(true);
    expect(breakdown.reconciliationDriftRp).toBe(0);
  });

  it('Probe 5 (F-08): return_from_spk at Rp 0, changed catalog price, AND partial decimal return (0.3 -> 0.1 -> 0.2) conserve accessory + SPK Rp', () => {
    let state = createInitialAloraState();
    const owner = pickUser(state, 'owner');
    const finance = pickUser(state, 'admin_finance');
    const inv = pickUser(state, 'admin_inventory');
    const ownerInv: UserProfile = { ...owner, extraCapabilities: ['admin_inventory'] };
    const spk = state.spks.find((s) => s.status !== 'completed' && s.status !== 'cancelled')!;
    const template = state.inventoryItems[0];

    // 5a: Rp 0 issue -> catalog IN at Rp 1,500 -> return_from_spk at Rp 0 must dilute price & conserve Rp
    const zeroSku = {
      ...template, id: 'inv-probe-zero', skuCode: 'ACC-PROBE-ZERO', currentStock: 10, unitPriceRp: 0,
      stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 10 }, inTransitQty: 0,
    };
    state = { ...state, inventoryItems: [...state.inventoryItems, zeroSku] };
    expect(evalReport(state).report.conservationDriftExactRp).toBe(0);

    state = applyInventoryTransaction(state, inv, { itemId: zeroSku.id, txType: 'out', allocationTarget: 'spk', spkId: spk.id, qty: 4 }).data!;
    state = applyInventoryTransaction(state, ownerInv, { itemId: zeroSku.id, txType: 'in', qty: 6, unitPriceRp: 1500 }).data!;
    const afterInPool = evalReport(state).report;
    const poolBeforeZeroReturn = afterInPool.accessoriesInStockRp + afterInPool.netAllocatedSpkAccessoriesRp;

    state = applyInventoryTransaction(state, inv, { itemId: zeroSku.id, txType: 'return_from_spk', spkId: spk.id, qty: 4 }).data!;
    const afterRetZero = evalReport(state).report;
    expect(afterRetZero.accessoriesInStockRp + afterRetZero.netAllocatedSpkAccessoriesRp).toBeCloseTo(poolBeforeZeroReturn, 6);
    expect(afterRetZero.conservationDriftExactRp).toBe(0);

    // 5b: Issued at 1,000, catalog price changed to 2,000, then partial decimal returns 0.1 + 0.2 on 0.3 issued
    const decSku = {
      ...template, id: 'inv-probe-dec-ret', skuCode: 'ACC-PROBE-DEC', currentStock: 10, unitPriceRp: 1000,
      stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 10 }, inTransitQty: 0,
    };
    state = { ...state, inventoryItems: [...state.inventoryItems, decSku] };
    state = applyInventoryTransaction(state, inv, { itemId: decSku.id, txType: 'out', allocationTarget: 'spk', spkId: spk.id, qty: 0.3 }).data!;
    state = applySetInventoryItemPrice(state, finance, { itemId: decSku.id, unitPriceRp: 2000, reason: 'Naik harga' }).data!.next;

    const poolAfterPriceUp = evalReport(state).report;
    const targetPoolAfterPriceUp = poolAfterPriceUp.accessoriesInStockRp + poolAfterPriceUp.netAllocatedSpkAccessoriesRp;

    const ret1 = applyInventoryTransaction(state, inv, { itemId: decSku.id, txType: 'return_from_spk', spkId: spk.id, qty: 0.1 });
    expect(ret1.ok).toBe(true);
    state = ret1.data!;

    // CRITICAL DECIMAL PROBE: 0.3 - 0.1 in IEEE-754 is 0.19999999999999998; returning the remaining 0.2 must succeed!
    const ret2 = applyInventoryTransaction(state, inv, { itemId: decSku.id, txType: 'return_from_spk', spkId: spk.id, qty: 0.2 });
    expect(ret2.ok).toBe(true);
    state = ret2.data!;

    const poolFinal = evalReport(state).report;
    expect(poolFinal.accessoriesInStockRp + poolFinal.netAllocatedSpkAccessoriesRp).toBeCloseTo(targetPoolAfterPriceUp, 6);
    expect(poolFinal.conservationDriftExactRp).toBe(0);
    const fullRetAllowance = getSpkAccessoryReturnAllowance(state.inventoryTransactions, spk.id, decSku.id);
    expect(fullRetAllowance.netIssuedQty).toBe(0);
    expect(fullRetAllowance.netIssuedCostRp).toBe(0);
  });

  it('Probe 6 (F-09): validateReworkResolution rejects negative, float, NaN, and over-size while allowing legacy flat rework', () => {
    const state = createInitialAloraState();
    const sa = state.sewingAssignments.find((s) => s.id === 'sew-002')!;
    const baseQc = {
      id: 'qc-probe', spkId: sa.spkId, spkMotifId: sa.spkMotifId, sewingAssignmentId: sa.id,
      passedGradeAPcs: 2, reworkSeamPcs: 2, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 0, gradeBJahitPcs: 0, notes: 'Uji', inspectedAt: '2026-12-16T08:00:00+07:00',
    };
    const typedQc = {
      ...baseQc,
      sizeMatrix: { S: { gradeA: 2, gradeB: 0, rework: 2, reject: 0 } },
    };

    // Negative / float / NaN must be rejected by validateReworkResolution directly
    expect(validateReworkResolution({ assignment: sa, qcInspections: [typedQc], resolvedTotal: -1, resolvedBySize: {}, finalizedTotal: 2 }).ok).toBe(false);
    expect(validateReworkResolution({ assignment: sa, qcInspections: [typedQc], resolvedTotal: 1.5, resolvedBySize: {}, finalizedTotal: 2 }).ok).toBe(false);
    expect(validateReworkResolution({ assignment: sa, qcInspections: [typedQc], resolvedTotal: Number.NaN, resolvedBySize: {}, finalizedTotal: 2 }).ok).toBe(false);
    expect(validateReworkResolution({ assignment: sa, qcInspections: [typedQc], resolvedTotal: 1, resolvedBySize: { S: Number.NaN }, finalizedTotal: 2 }).ok).toBe(false);
    expect(validateReworkResolution({ assignment: sa, qcInspections: [typedQc], resolvedTotal: 0, resolvedBySize: { S: -1, M: 1 }, finalizedTotal: 2 }).ok).toBe(false);
    expect(validateReworkResolution({ assignment: sa, qcInspections: [typedQc], resolvedTotal: 0, resolvedBySize: { S: -1 }, finalizedTotal: 2 }).ok).toBe(false);
    expect(validateReworkResolution({ assignment: sa, qcInspections: [typedQc], resolvedTotal: 0, resolvedBySize: {}, finalizedTotal: Number.NaN }).ok).toBe(false);

    // Over-size must be rejected; exact size passes; legacy flat rework passes up to openReworkPcs
    expect(validateReworkResolution({ assignment: sa, qcInspections: [typedQc], resolvedTotal: 2, resolvedBySize: { M: 2 }, finalizedTotal: 2 }).ok).toBe(false);
    expect(validateReworkResolution({ assignment: sa, qcInspections: [typedQc], resolvedTotal: 2, resolvedBySize: { S: 2 }, finalizedTotal: 2 }).ok).toBe(true);
    expect(validateReworkResolution({ assignment: sa, qcInspections: [baseQc], resolvedTotal: 2, resolvedBySize: { M: 2 }, finalizedTotal: 2 }).ok).toBe(true);
    expect(validateReworkResolution({ assignment: sa, qcInspections: [baseQc], resolvedTotal: 3, resolvedBySize: { M: 3 }, finalizedTotal: 3 }).ok).toBe(false);

    // Sum of resolvedBySize > resolvedTotal (e.g., { S: 2, M: 2 } sum=4 vs resolvedTotal=2, or { S: 2 } vs resolvedTotal=0) must be rejected
    const multiSizeQc = {
      ...baseQc,
      reworkSeamPcs: 4,
      sizeMatrix: { S: { gradeA: 2, gradeB: 0, rework: 2, reject: 0 }, M: { gradeA: 0, gradeB: 0, rework: 2, reject: 0 } },
    };
    expect(validateReworkResolution({ assignment: sa, qcInspections: [multiSizeQc], resolvedTotal: 2, resolvedBySize: { S: 2, M: 2 }, finalizedTotal: 2 }).ok).toBe(false);
    expect(validateReworkResolution({ assignment: sa, qcInspections: [multiSizeQc], resolvedTotal: 0, resolvedBySize: { S: 2 }, finalizedTotal: 2 }).ok).toBe(false);
  });
});
