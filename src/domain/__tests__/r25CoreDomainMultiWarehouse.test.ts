import { describe, expect, it } from 'vitest';
import goLiveSql from '../../../supabase/migrations/20261216113000_go_live_security_gate.sql?raw';
import {
  auditGoLiveSecurityReadiness,
  resolveEffectiveDevToolsEnabled,
  WEAK_DEMO_PINS,
} from '../../config/runtimeMode';
import {
  createBlankAloraState,
  createInitialAloraState as _rawInit,
  createRichDemoAloraState as _rawRich, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
const createInitialAloraState = () => { const s = _rawInit(); return { ...s, companySettings: { ...s.companySettings, enableMultiWarehouse: true } } as typeof s; }; const createRichDemoAloraState = () => { const s = _rawRich(); return { ...s, companySettings: { ...s.companySettings, enableMultiWarehouse: true } } as typeof s; };
import {
  getWarehouseNameById,
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
  resolveEntityWarehouseId,
  SEED_WAREHOUSES,
} from '../../data/seedWarehouses';
import {
  resolveActualFabricRollLocation,
  resolveActualFgBatchLocation,
} from '../actualLocationResolver';
import {
  calculateFactoryValuation,
  getReconciledAssetDisplayBuckets,
} from '../valuationEngine';
import { computeWarehouseAssetBreakdown } from '../warehouseValuationSummary';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import { applyRecordFgOutbound } from '../../store/fgActions';
import {
  applyInventoryTransaction,
  applySetInventoryItemPrice,
} from '../../store/inventoryActions';
import { hydrateAloraDatasetObject } from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { buildValuationInput } from '../../store/valuationMemoCache';
import {
  applyCreateWarehouseTransfer,
  applyReceiveWarehouseTransfer,
  applyUpsertWarehouseSite,
} from '../../store/warehouseActions';
import { DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID } from '../../types';

function evalLedger(state: AloraDataset) {
  const report = calculateFactoryValuation(buildValuationInput(state));
  const buckets = getReconciledAssetDisplayBuckets(report);
  const breakdown = computeWarehouseAssetBreakdown(state, report);
  return { report, buckets, breakdown };
}

describe('R25 Wave 1 — Multi-Warehouse Core Domain, Price Adjustment & Go-Live Gate', () => {
  it('preserves Ringkas & Kaya exact baselines and reconciles warehouse asset breakdowns with Rp 0 drift', () => {
    const ringkas = createInitialAloraState();
    const rEval = evalLedger(ringkas);
    expect(rEval.buckets.totalFactoryAssetRp).toBe(18_074_200);
    expect(ringkas.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(150);
    expect(rEval.report.conservationDriftExactRp).toBe(0);
    expect(rEval.breakdown.reconcilesWithReport).toBe(true);
    expect(rEval.breakdown.reconciliationDriftRp).toBe(0);
    expect(ringkas.warehouses).toHaveLength(2);
    expect(resolveDefaultWarehouseId(ringkas.warehouses)).toBe(DEFAULT_WAREHOUSE_ID);
    expect(getWarehouseNameById(SECONDARY_WAREHOUSE_ID, ringkas.warehouses)).toBe('Sambong');

    const kaya = createRichDemoAloraState();
    const kEval = evalLedger(kaya);
    expect(kEval.buckets.totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
    expect(kaya.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(RICH_DEMO_TOTAL_CUT_PCS);
    expect(kEval.report.conservationDriftExactRp).toBe(0);
    expect(kEval.breakdown.reconcilesWithReport).toBe(true);
    expect(kEval.breakdown.reconciliationDriftRp).toBe(0);

    // Legacy hydration backfills default warehouses & transfers cleanly
    const legacy = { ...ringkas, warehouses: undefined, warehouseTransfers: undefined };
    const hydrated = hydrateAloraDatasetObject(legacy);
    expect(hydrated.warehouses.map((w) => w.id)).toEqual(SEED_WAREHOUSES.map((w) => w.id));
    expect(hydrated.warehouseTransfers).toEqual([]);

    // Blank state preserves passed custom warehouses
    const customWh = [...SEED_WAREHOUSES, { ...SEED_WAREHOUSES[1], id: 'wh-cibeureum', code: 'WH-CBR', name: 'Cibeureum' }];
    const blank = createBlankAloraState(ringkas.companySettings, ringkas.users, customWh);
    expect(blank.warehouses).toHaveLength(3);

    // normalizeInventoryStockByWarehouse invariant: sum(available) + inTransit === currentStock
    const norm = normalizeInventoryStockByWarehouse(
      { currentStock: 100, stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 60, [SECONDARY_WAREHOUSE_ID]: 25 }, inTransitQty: 15 },
      DEFAULT_WAREHOUSE_ID,
    );
    expect(Object.values(norm).reduce((s, v) => s + v, 0) + 15).toBe(100);
    expect(resolveEntityWarehouseId(undefined, ringkas.warehouses)).toBe(DEFAULT_WAREHOUSE_ID);
  });

  it('enforces Owner-only warehouse management, uniqueness, default-switch, and active-asset deactivation guards', () => {
    let state = createInitialAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;

    expect(
      applyUpsertWarehouseSite(state, gudang, { code: 'WH-NEW', name: 'Gudang Baru', address: 'Tasik' }).ok,
    ).toBe(false);

    const added = applyUpsertWarehouseSite(state, owner, {
      code: 'wh-cbr',
      name: 'Gudang Cibeureum',
      address: 'Cibeureum, Tasikmalaya',
      supportsRawFabric: true,
      supportsFinishedGoods: true,
      supportsAccessories: false,
      supportsProductionFloor: false,
    });
    expect(added.ok).toBe(true);
    expect(added.data!.site.code).toBe('WH-CBR');
    state = added.data!.next;

    // Duplicate code or name blocked
    expect(applyUpsertWarehouseSite(state, owner, { code: 'WH-CBR', name: 'Lain', address: 'X' }).ok).toBe(false);
    expect(applyUpsertWarehouseSite(state, owner, { code: 'WH-X', name: 'gudang cibeureum', address: 'X' }).ok).toBe(false);

    // Default warehouse cannot be deactivated
    expect(
      applyUpsertWarehouseSite(state, owner, {
        id: DEFAULT_WAREHOUSE_ID, code: 'WH-BP', name: 'Bojong Parang', address: 'BP', isActive: false,
      }).ok,
    ).toBe(false);

    // Empty non-default warehouse can be deactivated
    const deact = applyUpsertWarehouseSite(state, owner, {
      id: added.data!.site.id, code: 'WH-CBR', name: 'Gudang Cibeureum', address: 'Cibeureum', isActive: false,
    });
    expect(deact.ok).toBe(true);
    expect(deact.data!.site.isActive).toBe(false);
  });

  it('handles Fabric Roll & FG Batch (full & partial per_pcs split) transfers with Rp 0 conservation drift', () => {
    let state = createRichDemoAloraState();
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
    const invAdmin = state.users.find((u) => u.role === 'admin_inventory')!;
    const initialEval = evalLedger(state);

    // 1. Fabric Roll two-step transfer Bojong Parang -> Sambong
    const inStockRoll = state.fabricRolls.find((r) => r.status === 'in_stock')!;
    expect(
      applyCreateWarehouseTransfer(state, invAdmin, {
        fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID,
        assetKind: 'fabric_roll', mode: 'two_step', rollIds: [inStockRoll.id],
      }).ok,
    ).toBe(false);

    const rollXfer = applyCreateWarehouseTransfer(state, gudang, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID,
      assetKind: 'fabric_roll', mode: 'two_step', targetRackLocation: 'SMB-R1', rollIds: [inStockRoll.id],
    });
    expect(rollXfer.ok).toBe(true);
    expect(rollXfer.data!.transfer.sjNumber).toMatch(/^SJ-TRF-\d{6}-\d{3}$/);
    state = rollXfer.data!.next;

    const transitRoll = state.fabricRolls.find((r) => r.id === inStockRoll.id)!;
    expect(transitRoll.status).toBe('in_transit_warehouse');
    expect(resolveActualFabricRollLocation(transitRoll).currentLocation).toBe('Transit Antar Gudang');
    const midRollEval = evalLedger(state);
    expect(midRollEval.report.rawFabricInStockRp).toBe(initialEval.report.rawFabricInStockRp);
    expect(midRollEval.report.conservationDriftExactRp).toBe(0);
    expect(midRollEval.breakdown.inTransit.rawFabricRollCount).toBe(1);
    expect(midRollEval.breakdown.reconcilesWithReport).toBe(true);

    // Wrong QR rejected; SJ number accepted
    expect(
      applyReceiveWarehouseTransfer(state, gudang, { transferId: rollXfer.data!.transfer.id, scannedQr: 'WRONG-QR' }).ok,
    ).toBe(false);
    const recvRoll = applyReceiveWarehouseTransfer(state, gudang, {
      transferId: rollXfer.data!.transfer.id, scannedQr: rollXfer.data!.transfer.sjNumber, targetRackLocation: 'SMB-R2',
    });
    expect(recvRoll.ok).toBe(true);
    state = recvRoll.data!.next;
    const arrivedRoll = state.fabricRolls.find((r) => r.id === inStockRoll.id)!;
    expect([arrivedRoll.status, arrivedRoll.warehouseId, arrivedRoll.rackLocation]).toEqual([
      'in_stock', SECONDARY_WAREHOUSE_ID, 'SMB-R2',
    ]);
    expect(evalLedger(state).report.conservationDriftExactRp).toBe(0);

    // 2. Partial FG Batch transfer (per_pcs split) two-step -> receive -> outbound at Sambong
    const perPcsBatch = state.fgBatches.find(
      (b) => b.status === 'in_stock' && b.trackingMode === 'per_pcs' && b.inStockPcs >= 4,
    )!;
    const availUnits = state.fgUnits.filter((u) => u.batchId === perPcsBatch.id && u.status === 'in_stock');
    const pickedQrs = availUnits.slice(0, 2).map((u) => u.unitQr);
    const origPcs = perPcsBatch.inStockPcs;

    const fgXfer = applyCreateWarehouseTransfer(state, gudang, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID,
      assetKind: 'fg_batch', mode: 'two_step', fgBatchId: perPcsBatch.id,
      fgQtyPcs: 2, fgUnitQrs: pickedQrs, targetRackLocation: 'FG-SMB-01',
    });
    expect(fgXfer.ok).toBe(true);
    const childBatchId = fgXfer.data!.transfer.items[0].childBatchId!;
    expect(childBatchId).toBeTruthy();
    state = fgXfer.data!.next;

    const parentAfter = state.fgBatches.find((b) => b.id === perPcsBatch.id)!;
    const childTransit = state.fgBatches.find((b) => b.id === childBatchId)!;
    expect(parentAfter.inStockPcs).toBe(origPcs - 2);
    expect([childTransit.status, childTransit.inStockPcs, childTransit.parentBatchId]).toEqual([
      'in_transit_warehouse', 2, perPcsBatch.id,
    ]);
    expect(resolveActualFgBatchLocation(childTransit).currentLocation).toBe('Transit Antar Gudang');
    expect(state.fgUnits.filter((u) => u.batchId === childBatchId)).toHaveLength(2);

    const midFgEval = evalLedger(state);
    expect(midFgEval.report.conservationDriftExactRp).toBe(0);
    expect(midFgEval.breakdown.inTransit.fgPcs).toBe(2);
    expect(midFgEval.breakdown.reconcilesWithReport).toBe(true);

    const recvFg = applyReceiveWarehouseTransfer(state, gudang, {
      transferId: fgXfer.data!.transfer.id, scannedQr: childTransit.batchQr,
    });
    expect(recvFg.ok).toBe(true);
    state = recvFg.data!.next;
    const childReady = state.fgBatches.find((b) => b.id === childBatchId)!;
    expect([childReady.status, childReady.warehouseId]).toEqual(['in_stock', SECONDARY_WAREHOUSE_ID]);
    const finalFgEval = evalLedger(state);
    expect(finalFgEval.report.conservationDriftExactRp).toBe(0);
    expect(finalFgEval.breakdown.reconcilesWithReport).toBe(true);
    expect(finalFgEval.breakdown.sites.find((s) => s.warehouseId === SECONDARY_WAREHOUSE_ID)?.fgReadyPcs).toBe(2);

    // Outbound from Sambong stamps warehouseId
    const outRes = applyRecordFgOutbound(state, gudang, {
      batchId: childBatchId, qtyPcs: 1, destination: 'Agen Tasik', scannedUnitQrs: [pickedQrs[0]],
    });
    expect(outRes.ok).toBe(true);
    expect(outRes.data!.outbound.warehouseId).toBe(SECONDARY_WAREHOUSE_ID);
    expect(evalLedger(outRes.data!.next).report.conservationDriftExactRp).toBe(0);
  });

  it('handles Accessory multi-warehouse transfers, Moving Weighted Average, and confirmed price adjustments with Rp 0 drift', () => {
    let state = createInitialAloraState();
    const invAdmin = state.users.find((u) => u.role === 'admin_inventory')!;
    const owner = state.users.find((u) => u.role === 'owner')!;
    const ownerWithInv = { ...owner, extraCapabilities: ['admin_inventory' as const] };
    const kancing = state.inventoryItems.find((i) => i.skuCode === 'ACC-KNC-14')!;
    const startStock = kancing.currentStock;
    const startPrice = kancing.unitPriceRp;

    // Two-step accessory transfer keeps total currentStock & Rp 0 drift constant
    const accXfer = applyCreateWarehouseTransfer(state, invAdmin, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID,
      assetKind: 'accessory', mode: 'two_step', inventoryItemId: kancing.id, accessoryQty: 50,
    });
    expect(accXfer.ok).toBe(true);
    state = accXfer.data!.next;
    const midItem = state.inventoryItems.find((i) => i.id === kancing.id)!;
    expect(midItem.currentStock).toBe(startStock);
    expect(midItem.inTransitQty).toBe(50);
    expect(state.inventoryTransactions[0].txType).toBe('transfer');
    expect(evalLedger(state).breakdown.inTransit.accessoryUnits).toBe(50);
    expect(evalLedger(state).breakdown.reconcilesWithReport).toBe(true);

    // Deactivating Sambong blocked while transfer in transit
    expect(
      applyUpsertWarehouseSite(state, owner, {
        id: SECONDARY_WAREHOUSE_ID, code: 'WH-SMB', name: 'Sambong', address: 'Sambong', isActive: false,
      }).ok,
    ).toBe(false);

    // Receive accessory at Sambong
    const recvAcc = applyReceiveWarehouseTransfer(state, invAdmin, { transferId: accXfer.data!.transfer.id });
    expect(recvAcc.ok).toBe(true);
    state = recvAcc.data!.next;
    const arrivedItem = state.inventoryItems.find((i) => i.id === kancing.id)!;
    expect(arrivedItem.currentStock).toBe(startStock);
    expect(arrivedItem.inTransitQty).toBe(0);
    expect(arrivedItem.stockByWarehouse?.[SECONDARY_WAREHOUSE_ID]).toBe(50);

    // Moving Weighted Average on incoming purchase with new price
    const inQty = startStock; // equal qty -> exact midpoint average
    const newPurchasePrice = startPrice + 100;
    const mwaRes = applyInventoryTransaction(state, ownerWithInv, {
      itemId: kancing.id, txType: 'in', qty: inQty, unitPriceRp: newPurchasePrice, warehouseId: SECONDARY_WAREHOUSE_ID,
    });
    expect(mwaRes.ok).toBe(true);
    state = mwaRes.data!;
    const afterMwa = state.inventoryItems.find((i) => i.id === kancing.id)!;
    expect(afterMwa.unitPriceRp).toBe(Math.round((startStock * startPrice + inQty * newPurchasePrice) / (startStock + inQty)));
    expect(state.inventoryTransactions[0].unitPriceRp).toBe(newPurchasePrice);
    expect(evalLedger(state).report.conservationDriftExactRp).toBe(0);

    // Confirmed item price adjustment logs diff & preserves historical SPK tx prices
    const spkTxsBefore = state.inventoryTransactions
      .filter((t) => t.itemId === kancing.id && t.allocationTarget === 'spk')
      .map((t) => ({ id: t.id, unitPriceRp: t.unitPriceRp }));
    const adjRes = applySetInventoryItemPrice(state, owner, {
      itemId: kancing.id, unitPriceRp: 320, reason: 'Kenaikan harga supplier Q4', applyToPendingOnly: false,
    });
    expect(adjRes.ok).toBe(true);
    state = adjRes.data!.next;
    expect(state.auditLogs[0].actionCode).toBe('ADJUST_INVENTORY_ITEM_PRICE');
    expect(state.auditLogs[0].summary).toContain('->');
    const spkTxsAfter = state.inventoryTransactions
      .filter((t) => t.itemId === kancing.id && t.allocationTarget === 'spk')
      .map((t) => ({ id: t.id, unitPriceRp: t.unitPriceRp }));
    expect(spkTxsAfter).toEqual(spkTxsBefore);
    expect(evalLedger(state).report.conservationDriftExactRp).toBe(0);
  });

  it('audits Go-Live security readiness, locks runtime DEV tools, and ships idempotent SQL security gate migration', () => {
    let state = createInitialAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;

    expect(resolveEffectiveDevToolsEnabled(true, false)).toBe(true);
    expect(resolveEffectiveDevToolsEnabled(true, true)).toBe(false);
    expect(resolveEffectiveDevToolsEnabled(false, false)).toBe(false);
    expect(WEAK_DEMO_PINS.has('1234')).toBe(true);

    const beforeAudit = auditGoLiveSecurityReadiness({
      users: state.users,
      companySettings: state.companySettings,
      buildDevFlag: true,
      isCloudLedgerActive: false,
    });
    expect(beforeAudit.readyForGoLive).toBe(false);
    expect(beforeAudit.devPanelActive).toBe(true);
    expect(beforeAudit.weakPinUsers.length).toBeGreaterThan(0);

    // Harden all active user PINs and activate Go-Live lockdown
    const hardenedUsers = state.users.map((u, idx) => ({ ...u, pinCode: `74${String(idx + 12).padStart(2, '0')}9` }));
    const lockRes = applyAdminAndPayrollHelpers(
      { ...state, users: hardenedUsers },
      owner,
      { kind: 'settings', patch: { goLiveLockdown: true } },
    );
    expect(lockRes.ok).toBe(true);
    state = lockRes.data!.next;
    expect(state.companySettings.goLiveLockdown).toBe(true);
    expect(state.companySettings.goLiveActivatedAt).toBeTruthy();

    const afterAudit = auditGoLiveSecurityReadiness({
      users: state.users,
      companySettings: state.companySettings,
      buildDevFlag: true,
      isCloudLedgerActive: true,
    });
    expect(afterAudit.isProductionLocked).toBe(true);
    expect(afterAudit.devPanelActive).toBe(false);
    expect(afterAudit.weakPinUsers).toEqual([]);
    expect(afterAudit.readyForGoLive).toBe(true);

    // Static check on SQL migration artifacts
    expect(goLiveSql).toContain('CREATE TABLE IF NOT EXISTS alora_demo.security_gate');
    expect(goLiveSql).toContain('public.get_security_gate_status()');
    expect(goLiveSql).toContain('alora_demo.set_go_live_security_mode');
    expect(goLiveSql).toContain('GO_LIVE_LOCKED');
    expect(goLiveSql).toContain('GO_LIVE_AUTH_REQUIRED');
    expect(goLiveSql).toContain('public.profiles');
    expect(goLiveSql).toContain('REVOKE ALL ON FUNCTION alora_demo.set_go_live_security_mode');
  });
});
