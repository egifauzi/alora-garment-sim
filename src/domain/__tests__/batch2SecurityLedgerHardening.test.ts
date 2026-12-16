import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { UserRoleAccessTable } from '../../features/auth/UserRoleAccessTable';
import { AuditActivityPanel } from '../../features/dashboard/AuditActivityPanel';
import { PendingAccessoryPricePanel } from '../../features/finance-hpp/PendingAccessoryPricePanel';
import { FabricGrnPanel } from '../../features/gudang-kain/FabricGrnPanel';
import { resolveFgBatchDisplayStatus } from '../../features/gudang-jadi/fgUiHelpers';
import { PayrollGradeBAndRejectBanner } from '../../features/payroll-borongan/PayrollGradeBAndRejectBanner';
import { SteamBatchHistoryCard } from '../../features/produksi-wip/SteamBatchHistoryCard';
import { isStrictlyFinancialAuditEntry, redactFinancialAuditSummary } from '../../services/auditLogSync';
import { createDemoLedgerSession } from '../../services/demoLedgerSync';
import type { DemoLedgerTransport } from '../../services/demoLedgerTypes';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import { getCloudLoginBlockReason, resolveActiveSessionGuard } from '../../store/authSessionHelpers';
import { bindStoreActions } from '../../store/bindStoreActions';
import { applyReceiveFabricRolls } from '../../store/fabricActions';
import { applyRecordFgOutbound, applyScanInFgBatchOrUnits } from '../../store/fgActions';
import { applyAddInventoryItem, applyInventoryTransaction, applySetInventoryItemPrice } from '../../store/inventoryActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import { SESSION_USER_KEY, STORAGE_KEY } from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { AuditLogEntry, PieceRateLedgerRow } from '../../types';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { allocateNextRollQrs } from '../../utils/idGenerator';
import { resolveActualFgBatchLocation } from '../actualLocationResolver';
import { getSpkAccessoryReturnAllowance } from '../inventoryReturnAllowance';
import { buildOperationalInsights } from '../operationalInsights';
import { computePieceRateGrossRp, markPayrollRangePaid, recalculateUnpaidLedgerForModel } from '../payrollEngine';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

function setMemoryWindow(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries));
  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: {
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => { map.set(k, v); },
        removeItem: (k: string) => { map.delete(k); },
        clear: () => { map.clear(); },
        key: (idx: number) => Array.from(map.keys())[idx] ?? null,
        get length() { return map.size; },
      },
      scrollTo: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    },
    configurable: true,
    writable: true,
  });
}

function evalValuation(d: AloraDataset) {
  const report = calculateFactoryValuation({
    models: d.models, motifs: d.fabricMotifs, rolls: d.fabricRolls, suratJalanReturs: d.suratJalanReturs,
    spks: d.spks, spkMotifs: d.spkMotifs, qcInspections: d.qcInspections, fgBatches: d.fgBatches,
    outboundLogs: d.outboundLogs, customerReturns: d.customerReturns, inventoryItems: d.inventoryItems,
    inventoryTransactions: d.inventoryTransactions, pieceRateLedger: d.pieceRateLedger, wasteLogs: d.wasteLogs,
  });
  return { report, buckets: getReconciledAssetDisplayBuckets(report) };
}

describe('Batch 2 — Security, Session, Financial Privacy & Zero-Leak Ledger Hardening', () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'document', { value: originalDocument, configurable: true, writable: true });
  });

  it('NEW-01: caps return_from_spk to active SPK net-issued qty and values returns at exact rational weighted cost', () => {
    let state = createRichDemoAloraState();
    const invAdmin = state.users.find((u) => u.role === 'admin_inventory')!;
    const owner = state.users.find((u) => u.role === 'owner')!;
    const completedSpk = state.spks.find((s) => s.status === 'completed')!;
    const item = state.inventoryItems.find((i) => i.skuCode === 'ACC-KNC-14')!;
    const activeSpk = state.spks.find(
      (s) => s.status !== 'completed' && s.status !== 'cancelled' &&
        getSpkAccessoryReturnAllowance(state.inventoryTransactions, s.id, item.id).netIssuedQty === 0
    )!;

    expect(applyInventoryTransaction(state, invAdmin, { itemId: item.id, txType: 'return_from_spk', spkId: activeSpk.id, qty: 1 }).ok).toBe(false);
    expect(applyInventoryTransaction(state, invAdmin, { itemId: item.id, txType: 'return_from_spk', spkId: completedSpk.id, qty: 1 }).ok).toBe(false);

    // Issue 20 @ Rp 150 -> owner raises catalog to Rp 450 -> issue 10 @ Rp 450 (weighted avg = 7500 / 30 = 250)
    state = applyInventoryTransaction(state, invAdmin, { itemId: item.id, txType: 'out', allocationTarget: 'spk', spkId: activeSpk.id, qty: 20 }).data!;
    state = applySetInventoryItemPrice(state, owner, { itemId: item.id, unitPriceRp: 450 }).data!.next;
    state = applyInventoryTransaction(state, invAdmin, { itemId: item.id, txType: 'out', allocationTarget: 'spk', spkId: activeSpk.id, qty: 10 }).data!;
    expect(applyInventoryTransaction(state, invAdmin, { itemId: item.id, txType: 'return_from_spk', spkId: activeSpk.id, qty: 31 }).ok).toBe(false);

    const beforeReturnItem = state.inventoryItems.find((i) => i.id === item.id)!;
    const beforeAccInStockRp = evalValuation(state).report.accessoriesInStockRp;
    state = applyInventoryTransaction(state, invAdmin, { itemId: item.id, txType: 'return_from_spk', spkId: activeSpk.id, qty: 10 }).data!;
    expect(state.inventoryTransactions[0].unitPriceRp).toBeCloseTo(250, 6);
    const expectedMwaAfterPartial =
      (beforeReturnItem.currentStock * beforeReturnItem.unitPriceRp + 10 * 250) /
      (beforeReturnItem.currentStock + 10);
    expect(state.inventoryItems.find((i) => i.id === item.id)!.unitPriceRp).toBeCloseTo(expectedMwaAfterPartial, 6);
    expect(evalValuation(state).report.accessoriesInStockRp - beforeAccInStockRp).toBeCloseTo(2500, 6);

    state = applyInventoryTransaction(state, invAdmin, { itemId: item.id, txType: 'return_from_spk', spkId: activeSpk.id, qty: 20 }).data!;
    const afterAll = getSpkAccessoryReturnAllowance(state.inventoryTransactions, activeSpk.id, item.id);
    expect([afterAll.netIssuedQty, afterAll.netIssuedCostRp, evalValuation(state).report.conservationDriftExactRp]).toEqual([0, 0, 0]);
  });

  it('NEW-02: prevents premature depleted status on partial per_pcs scan-in + outbound and keeps ins-scan-fg alert active', () => {
    let state = createInitialAloraState();
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;

    const steamRes = applyRecordSteamHandover(state, produksi, {
      spkMotifId: 'spkm-001-polka', steamedPcs: 2, trackingMode: 'per_pcs', sizeLabel: 'M', rackLocation: 'FG-A9',
    });
    expect(steamRes.ok).toBe(true);
    state = steamRes.data!.next;
    const batch = steamRes.data!.batch;
    const [u1, u2] = steamRes.data!.units;

    state = applyScanInFgBatchOrUnits(state, gudang, { batchId: batch.id, scannedQrs: [u1.unitQr], rackLocation: 'FG-A9' }).data!.next;
    const partialInsights = buildOperationalInsights({
      viewer: gudang, allowedTabs: getEffectiveAllowedTabs(gudang, true),
      fabricRolls: state.fabricRolls, spks: state.spks, spkMotifs: state.spkMotifs, models: state.models,
      sewingAssignments: state.sewingAssignments, buttoningAssignments: state.buttoningAssignments,
      qcInspections: state.qcInspections, steamEntries: state.steamEntries,
      fgBatches: state.fgBatches, fgUnits: state.fgUnits,
      minStockAlerts: [], pieceRateLedger: state.pieceRateLedger, enablePayrollModule: true,
    });
    const scanFgCard = partialInsights.find((c) => c.id === 'ins-scan-fg');
    expect(scanFgCard).toBeDefined();
    expect(/rp/i.test(JSON.stringify(scanFgCard))).toBe(false);

    state = applyRecordFgOutbound(state, gudang, { batchId: batch.id, qtyPcs: 1, destination: 'Shopee', scannedUnitQrs: [u1.unitQr] }).data!.next;
    const afterPartialShip = state.fgBatches.find((b) => b.id === batch.id)!;
    expect(afterPartialShip.status).toBe('pending_scan_in');
    expect(resolveFgBatchDisplayStatus(afterPartialShip, 1).label).toBe('Menunggu Scan Masuk');
    expect(resolveActualFgBatchLocation({ status: 'depleted', rackLocation: 'FG-A9' }, 1).currentLocation).toBe('Transit QC');

    const steamHtml = renderToStaticMarkup(React.createElement(SteamBatchHistoryCard, {
      spks: state.spks, spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs,
      fgBatches: [afterPartialShip], fgUnits: state.fgUnits, onPrintLabels: () => undefined,
    }));
    expect(steamHtml).toContain('Sebagian Scan-In');
    expect(steamHtml).not.toContain('>Habis<');

    state = applyScanInFgBatchOrUnits(state, gudang, { batchId: batch.id, scannedQrs: [u2.unitQr], rackLocation: 'FG-A9' }).data!.next;
    state = applyRecordFgOutbound(state, gudang, { batchId: batch.id, qtyPcs: 1, destination: 'Shopee', scannedUnitQrs: [u2.unitQr] }).data!.next;
    expect(state.fgBatches.find((b) => b.id === batch.id)!.status).toBe('depleted');
    expect(evalValuation(state).report.conservationDriftExactRp).toBe(0);
  });

  it('NEW-04 & NEW-35: blocks unhydrated offline cloud boot/login and evicts deactivated user immediately despite form focus or conflict', async () => {
    const seed = createInitialAloraState();
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;

    expect(resolveActiveSessionGuard({
      currentUserId: gudang.id, users: seed.users, isCloudLedgerActive: true, cloudStatus: 'offline_error', cloudHydrated: false,
    }).activeUser).toBeNull();
    expect(getCloudLoginBlockReason({ isCloudLedgerActive: true, cloudStatus: 'booting', cloudVersion: 0 })).toBeTruthy();
    expect(getCloudLoginBlockReason({ isCloudLedgerActive: true, cloudStatus: 'offline_error', cloudVersion: 0 })).toBeTruthy();
    expect(getCloudLoginBlockReason({ isCloudLedgerActive: true, cloudStatus: 'synced', cloudVersion: 1 })).toBeNull();

    const fakeInput = { tagName: 'INPUT' };
    Object.defineProperty(globalThis, 'document', {
      value: {
        visibilityState: 'visible',
        activeElement: fakeInput,
        getElementById: (id: string) => (id === 'alora-main-content' ? { contains: (el: unknown) => el === fakeInput } : null),
      },
      configurable: true,
      writable: true,
    });

    const deactivatedRemote: AloraDataset = {
      ...seed,
      users: seed.users.map((u) => (u.id === gudang.id ? { ...u, isActive: false } : u)),
    };
    let remoteVersion = 1;
    let remoteDataset = seed;
    const transport: DemoLedgerTransport = {
      getLedger: async () => ({
        initialized: true, dataset: remoteDataset, preset: 'ringkas', version: remoteVersion,
        resetEpoch: 1, updatedByName: 'Pak Salas', updatedByRole: 'owner', lastActionLabel: 'UPDATE_USER_ACCESS', updatedAt: new Date().toISOString(),
      }),
      getMeta: async () => ({
        initialized: true, preset: 'ringkas', version: remoteVersion,
        resetEpoch: 1, updatedByName: 'Pak Salas', updatedByRole: 'owner', lastActionLabel: 'UPDATE_USER_ACCESS', updatedAt: new Date().toISOString(),
      }),
      initIfEmpty: async (d, p) => ({
        initialized: true, dataset: d, preset: p === 'kosong' ? null : p, version: 1, resetEpoch: 1,
        updatedByName: 'Seed', updatedByRole: 'owner', lastActionLabel: 'INIT', updatedAt: new Date().toISOString(),
      }),
      saveLedger: async () => ({
        ok: false, code: 'VERSION_CONFLICT', currentVersion: remoteVersion, currentResetEpoch: 1, updatedByName: 'Pak Salas',
      }),
      resetLedger: async () => ({ ok: false, code: 'INVALID_RESET_KEY' }),
    };

    let applied: AloraDataset = seed;
    const session = createDemoLedgerSession({
      transport, initialDataset: seed, getCurrentUserId: () => gudang.id,
      onStateChange: () => undefined,
      onApplyRemoteSnapshot: ({ dataset }) => { applied = dataset; },
      onApplyDatasetOnly: (d) => { applied = d; },
    });
    await session.boot();

    remoteVersion = 2;
    remoteDataset = deactivatedRemote;
    await session.checkRemoteMeta();
    expect(applied.users.find((u) => u.id === gudang.id)?.isActive).toBe(false);

    applied = seed;
    remoteVersion = 3;
    const res = await session.commitMutation(seed, { name: gudang.fullName, role: gudang.role }, 'TEST', 'Uji konflik');
    expect(res.confirmed).toBe(false);
    expect(applied.users.find((u) => u.id === gudang.id)?.isActive).toBe(false);
  });

  it('NEW-05 & NEW-06: fails closed on null actor add, lets Finance confirm Rp 0 accessory prices with 0 drift, and locks Gudang GRN price', () => {
    let state = createInitialAloraState();
    const invAdmin = state.users.find((u) => u.role === 'admin_inventory')!;
    const finance = state.users.find((u) => u.role === 'admin_finance')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
    const activeSpk = state.spks.find((s) => s.status !== 'completed' && s.status !== 'cancelled')!;

    expect(applyAddInventoryItem(state, { skuCode: 'ACC-NULL-01', name: 'Null Block', category: 'aksesoris', unit: 'pcs', minStock: 10, unitPriceRp: 999 }, null).ok).toBe(false);
    const added = applyAddInventoryItem(state, { skuCode: 'ACC-BARU-01', name: 'Kancing Mutiara 12mm', category: 'aksesoris', unit: 'pcs', minStock: 50, unitPriceRp: 999 }, invAdmin);
    expect([added.ok, added.data!.item.unitPriceRp]).toEqual([true, 0]);
    state = added.data!.next;

    state = applyInventoryTransaction(state, invAdmin, { itemId: added.data!.item.id, txType: 'in', qty: 100 }).data!;
    state = applyInventoryTransaction(state, invAdmin, { itemId: added.data!.item.id, txType: 'out', allocationTarget: 'spk', spkId: activeSpk.id, qty: 40 }).data!;
    expect(applySetInventoryItemPrice(state, invAdmin, { itemId: added.data!.item.id, unitPriceRp: 250 }).ok).toBe(false);

    const priced = applySetInventoryItemPrice(state, finance, { itemId: added.data!.item.id, unitPriceRp: 250 });
    expect(priced.ok).toBe(true);
    state = priced.data!.next;
    expect(state.inventoryItems.find((i) => i.id === added.data!.item.id)!.unitPriceRp).toBe(250);
    expect(getSpkAccessoryReturnAllowance(state.inventoryTransactions, activeSpk.id, added.data!.item.id).netIssuedCostRp).toBe(10_000);
    expect(evalValuation(state).report.conservationDriftExactRp).toBe(0);

    const panelHtml = renderToStaticMarkup(React.createElement(PendingAccessoryPricePanel, {
      inventoryItems: [added.data!.item, ...state.inventoryItems.slice(0, 1)], currentUser: finance,
      onSetInventoryItemPrice: () => ({ ok: true, message: 'ok' }), onFeedback: () => undefined,
    }));
    expect(panelHtml).toContain('Konfirmasi Harga Satuan Aksesoris &amp; Part Baru');
    expect(panelHtml).toContain('1 Barang Menunggu Harga');

    setMemoryWindow({ [STORAGE_KEY]: JSON.stringify(state), [SESSION_USER_KEY]: gudang.id });
    const gudangGrnHtml = renderToStaticMarkup(React.createElement(AloraStoreProvider, {
      demoLedgerTransport: null, auditRpcTransport: null,
      children: React.createElement(FabricGrnPanel, { onNotify: () => undefined, onPrintRolls: () => undefined }),
    }));
    expect(gudangGrnHtml).not.toContain('id="grn-price-per-yard"');
    expect(gudangGrnHtml).not.toContain('id="grn-pending-finance"');
    expect(gudangGrnHtml).toContain('Menunggu Konfirmasi Finance');

    const boundGudang = bindStoreActions(state, gudang, (next) => { state = next; });
    const grnRes = boundGudang.receiveFabricRolls({
      fabricTypeId: state.fabricTypes[0].id, motifName: 'Uji Guard Harga', colorVariant: 'Navy',
      supplierName: 'PT Uji', rackLocation: 'AREA-TERIMA', rollCount: 1, yardPerRoll: 80,
      pricePerYardRp: 42_000, priceStatus: 'confirmed',
    });
    expect([grnRes.ok, grnRes.data!.rolls[0].pricePerYardRp, grnRes.data!.rolls[0].priceStatus]).toEqual([true, 0, 'pending_finance']);
    expect(applyReceiveFabricRolls(state, gudang, {
      fabricTypeId: state.fabricTypes[0].id, motifName: 'Uji Guard Direct', colorVariant: 'Navy',
      supplierName: 'PT Uji', rackLocation: 'AREA-TERIMA', rollCount: 1, yardPerRoll: 50,
      pricePerYardRp: 35_000, priceStatus: 'pending_finance',
    }).data!.rolls[0].pricePerYardRp).toBe(0);
  });

  it('NEW-07, NEW-08, NEW-36, NEW-37, NEW-38, NEW-39 & Baselines: audit redaction, Grade B recalc, CMT rate, roll QR regex & Rp 0 baselines', () => {
    const seed = createInitialAloraState();
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const produksi = seed.users.find((u) => u.role === 'admin_produksi')!;
    const owner = seed.users.find((u) => u.role === 'owner')!;

    const logs: AuditLogEntry[] = [
      { id: 'l1', actorName: 'Rina', actorRole: 'admin_finance', actionCode: 'COMMIT_PAYROLL', entityType: 'payroll_runs', entityId: 'p1', summary: 'Payroll PAY-1 total Rp 985.000', createdAt: '2026-12-10T10:00:00+07:00' },
      { id: 'l2', actorName: 'Rina', actorRole: 'admin_finance', actionCode: 'ADJUST_PAYROLL_LEDGER', entityType: 'piece_rate_ledger', entityId: 'r1', summary: 'Koreksi -Rp 3.900 -> -Rp 5.000 | Alasan: Jahitan miring', createdAt: '2026-12-10T10:01:00+07:00' },
      { id: 'l3', actorName: 'Rina', actorRole: 'admin_finance', actionCode: 'UPDATE_COMPANY_SETTINGS', entityType: 'company_settings', entityId: 'c1', summary: 'Perbarui aturan penyesuaian Grade B (Kesalahan Penjahit 20%, Op. Kancing 10%)', createdAt: '2026-12-10T10:02:00+07:00' },
      { id: 'l4', actorName: 'Rina', actorRole: 'admin_finance', actionCode: 'SETTLE_ROLL_PRICE', entityType: 'fabric_rolls', entityId: 'r-1', summary: 'Konfirmasi harga faktur 2 roll @ Rp 25.000/yard', createdAt: '2026-12-10T10:03:00+07:00' },
      { id: 'l5', actorName: 'Dedi', actorRole: 'admin_gudang', actionCode: 'GRN_FABRIC_ROLLS', entityType: 'fabric_rolls', entityId: 'r-2', summary: 'Terima 2 roll kain @ Rp 25.000/yard', createdAt: '2026-12-10T10:04:00+07:00' },
    ];
    expect(logs.filter((l) => isStrictlyFinancialAuditEntry(l)).map((l) => l.id)).toEqual(['l1', 'l2', 'l3', 'l4']);
    expect(redactFinancialAuditSummary('Koreksi -Rp 3.900 (20%) | Alasan: Jahit', false)).not.toMatch(/Rp|%|Alasan|-/);
    const nonFinAuditHtml = renderToStaticMarkup(React.createElement(AuditActivityPanel, { auditLogs: logs, showFinancials: false }));
    expect(nonFinAuditHtml).toContain('[Nominal Disembunyikan]');
    expect(nonFinAuditHtml).toContain('1 Catatan');
    expect(nonFinAuditHtml).not.toContain('Payroll PAY-1');
    expect(nonFinAuditHtml).not.toContain('20%');

    const model = seed.models[0];
    const autoGradeBRow: PieceRateLedgerRow = {
      id: 'prl-auto-b', spkId: 'spk-2026-001', spkMotifId: 'spkm-001-polka', modelId: model.id,
      workerId: 'wrk-asep', roleCategory: 'sewing', gradeAttributed: 'B', gradeBReason: 'kesalahan_penjahit',
      qtyPcs: 2, titikKancing: 5, unitRateRp: 0, adjustmentRp: 0, grossPayRp: 0, status: 'unpaid', earnedAt: '2026-12-10T09:00:00+07:00',
    };
    const manualGradeBRow: PieceRateLedgerRow = {
      ...autoGradeBRow, id: 'prl-manual-b', unitRateRp: 6_500, adjustmentRp: -4_000,
      grossPayRp: computePieceRateGrossRp({ roleCategory: 'sewing', qtyPcs: 2, titikKancing: 5, unitRateRp: 6_500, adjustmentRp: -4_000 }),
      isManualAdjustmentOverride: true,
    };
    const recalced = recalculateUnpaidLedgerForModel({
      ledger: [autoGradeBRow, manualGradeBRow], model: { ...model, sewingRateRp: 10_000 },
      workers: seed.workers, companySettings: seed.companySettings,
    });
    expect([recalced[0].adjustmentRp, recalced[0].grossPayRp, recalced[1].adjustmentRp]).toEqual([-4_000, 16_000, -4_000]);

    const adjState: AloraDataset = { ...seed, pieceRateLedger: [autoGradeBRow, { ...autoGradeBRow, id: 'prl-auto-b2', unitRateRp: model.sewingRateRp, adjustmentRp: -Math.round((2 * model.sewingRateRp * 20) / 100) }] };
    const manualAdjRes = applyAdminAndPayrollHelpers(adjState, finance, { kind: 'adjust_ledger', rowId: 'prl-auto-b2', adjustmentRp: -3_333, adjustmentNote: 'Koreksi manual' });
    expect(manualAdjRes.data!.next.pieceRateLedger.find((r) => r.id === 'prl-auto-b2')?.isManualAdjustmentOverride).toBe(true);
    const modelUpsertRes = applyAdminAndPayrollHelpers(manualAdjRes.data!.next, finance, {
      kind: 'upsert_model',
      payload: {
        id: model.id, modelCode: model.modelCode, modelName: model.modelName, category: model.category,
        closureType: model.closureType, titikKancing: model.titikKancing, sewingRateRp: 10_000,
        cmtRateRp: model.cmtRateRp, lubangRatePerTitikRp: model.lubangRatePerTitikRp,
        pasangRatePerTitikRp: model.pasangRatePerTitikRp, sellingPriceEstimateRp: model.sellingPriceEstimateRp,
      },
    });
    expect(modelUpsertRes.data!.next.pieceRateLedger.find((r) => r.id === 'prl-auto-b')?.adjustmentRp).toBe(-4_000);
    expect(modelUpsertRes.data!.next.pieceRateLedger.find((r) => r.id === 'prl-auto-b2')?.adjustmentRp).toBe(-3_333);

    const paidRes = markPayrollRangePaid({
      ledger: [{ ...autoGradeBRow, id: 'prl-clamped', unitRateRp: 1_000, adjustmentRp: -5_000, grossPayRp: 0 }],
      existingRuns: [], workers: seed.workers, fromDate: '2026-12-01', toDate: '2026-12-31', paidBy: finance.fullName,
    });
    expect([paidRes.ok, paidRes.data!.payrollRun.totalAdjustmentRp]).toEqual([true, -2_000]);

    const cmtWorker = { ...seed.workers[0], id: 'wrk-cmt-test', workerType: 'cmt_maklon' as const, fullName: 'CMT Priangan' };
    const cmtSa = { ...seed.sewingAssignments[0], id: 'sa-cmt-test', workerId: cmtWorker.id };
    const cmtQc = {
      id: 'qc-cmt-rej', spkId: cmtSa.spkId, spkMotifId: cmtSa.spkMotifId, sewingAssignmentId: cmtSa.id,
      passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 0, gradeBJahitPcs: 0, rejectTailorPcs: 2, rejectReasonNote: 'Sobek', inspectedAt: '2026-12-10T10:00:00+07:00',
    };
    expect(renderToStaticMarkup(React.createElement(PayrollGradeBAndRejectBanner, {
      companySettings: seed.companySettings, qcInspections: [cmtQc], sewingAssignments: [cmtSa],
      workers: [cmtWorker], spks: seed.spks, spkMotifs: seed.spkMotifs, models: [{ ...model, sewingRateRp: 6_000, cmtRateRp: 9_500 }],
      fabricMotifs: seed.fabricMotifs, pieceRateLedger: [], canEditGradeBRules: true,
      onSaveGradeBRules: () => ({ ok: true, message: 'ok' }), onStartRejectDeduction: () => undefined, onFeedback: () => undefined,
    }))).toContain('CMT Priangan');

    const nextRollQrs = allocateNextRollQrs([{ qrCode: 'ROLL-20261215-999999999' }, { qrCode: 'ALR-R-000105' }], 2);
    expect(nextRollQrs).toEqual(['ALR-R-000106', 'ALR-R-000107']);
    expect(nextRollQrs.every((q) => q.length <= 18)).toBe(true);

    const qcRej = applyRecordQcInspection(seed, produksi, {
      sewingAssignmentId: 'sew-002', passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, rejectTailorPcs: 2, rejectReasonNote: 'Sobek',
    });
    const valRej = evalValuation(qcRej.data!.next);
    expect(valRej.report.scrappedRejectMaterialRp).toBeGreaterThan(0);
    expect(valRej.report.conservationDriftExactRp).toBe(0);

    const gudangWithFin = { ...seed.users.find((u) => u.role === 'admin_gudang')!, extraCapabilities: ['admin_finance' as const] };
    expect(getEffectiveAllowedTabs(gudangWithFin, true)).not.toContain('pengaturan');
    const accessHtml = renderToStaticMarkup(React.createElement(UserRoleAccessTable, {
      users: [owner, gudangWithFin], currentUser: owner, companySettings: seed.companySettings,
      onUpdateUser: () => ({ ok: true, message: 'ok' }), onCreateUser: () => ({ ok: false, message: 'no' }),
      onUpdateIdentity: () => ({ ok: false, message: 'no' }), onResetPin: () => ({ ok: true, message: 'ok' }), onFeedback: () => undefined,
    }));
    expect(accessHtml.match(/Akses Finansial/g)).toHaveLength(2);

    const ringkasVal = evalValuation(createInitialAloraState());
    expect([ringkasVal.buckets.totalFactoryAssetRp, createInitialAloraState().spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0), ringkasVal.report.conservationDriftExactRp])
      .toEqual([18_074_200, 150, 0]);
    const kayaVal = evalValuation(createRichDemoAloraState());
    expect([kayaVal.buckets.totalFactoryAssetRp, createRichDemoAloraState().spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0), kayaVal.report.conservationDriftExactRp])
      .toEqual([RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS, 0]);
  });
});
