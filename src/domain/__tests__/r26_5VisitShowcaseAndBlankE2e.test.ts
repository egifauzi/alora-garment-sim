import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScannerModal } from '../../components/shared/ScannerModal';
import { createBlankAloraState, createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS } from '../../data/seedIndex';
import { SEED_WAREHOUSES, resolveEntityWarehouseId } from '../../data/seedWarehouses';
import aloraSubTabBarSrc from '../../components/shared/AloraSubTabBar.tsx?raw';
import atelierMicroLottieSrc from '../../components/shared/AtelierMicroLottie.tsx?raw';
import horizontalSliderSrc from '../../components/shared/HorizontalScrollSlider.tsx?raw';
import fgOutboundTabSrc from '../../features/gudang-jadi/FgOutboundTab.tsx?raw';
import useAloraStoreSrc from '../../store/useAloraStore.tsx?raw';
import { AksesorisPage } from '../../features/aksesoris/AksesorisPage';
import { DevFloatingPanel } from '../../features/auth/DevFloatingPanel';
import { resolveGlobalQrEntity } from '../../features/auth/globalQrLookupHelper';
import { GoLiveSecurityGateCard } from '../../features/auth/GoLiveSecurityGateCard';
import { PengaturanPage } from '../../features/auth/PengaturanPage';
import { AuditActivityPanel } from '../../features/dashboard/AuditActivityPanel';
import { DashboardPage } from '../../features/dashboard/DashboardPage';
import { ZeroDriftAssetTab } from '../../features/finance-hpp/ZeroDriftAssetTab';
import { buildRollThermalLabel } from '../../features/gudang-kain/fabricUiHelpers';
import { GudangKainPage } from '../../features/gudang-kain/GudangKainPage';
import { buildBatchThermalLabel, buildUnitThermalLabel } from '../../features/gudang-jadi/fgUiHelpers';
import { GudangJadiPage } from '../../features/gudang-jadi/GudangJadiPage';
import { PayrollBoronganPage } from '../../features/payroll-borongan/PayrollBoronganPage';
import { buildThermalLabelsForBatch } from '../../features/produksi-wip/SteamBatchHistoryCard';
import { clearSpkCreateDraft, readSpkCreateDraft, writeSpkCreateDraft } from '../../features/spk-koordinator/spkDraftCache';
import { isStrictlyFinancialAuditEntry } from '../../services/auditLogSync';
import { bindStoreActions } from '../../store/bindStoreActions';
import { hydrateAloraDatasetObject } from '../../store/storeHydration';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { AloraDataset } from '../../store/storeTypes';
import { applyCancelWarehouseTransfer, applyCreateWarehouseTransfer, applyReceiveWarehouseTransfer, applyUpsertWarehouseSite } from '../../store/warehouseActions';
import { MULTI_WAREHOUSE_DISABLED_MESSAGE, validateDisableMultiWarehouse } from '../../store/warehouseTransferHelpers';
import { DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID, isMultiWarehouseEnabled, type UserRole } from '../../types';
import { resolveActualFabricRollLocation } from '../actualLocationResolver';
import { computeOpenReworkQueue, createEmptyQcSizeMatrix } from '../qcSizeAndReworkEngine';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

const STORAGE_KEY = 'alora_garment_sim_v1';
const SESSION_KEY = 'alora_garment_user_v1';

function computeVal(state: AloraDataset) {
  const report = calculateFactoryValuation({
    models: state.models, motifs: state.fabricMotifs, rolls: state.fabricRolls,
    suratJalanReturs: state.suratJalanReturs, spks: state.spks, spkMotifs: state.spkMotifs,
    qcInspections: state.qcInspections, fgBatches: state.fgBatches, outboundLogs: state.outboundLogs,
    customerReturns: state.customerReturns, inventoryItems: state.inventoryItems,
    inventoryTransactions: state.inventoryTransactions, pieceRateLedger: state.pieceRateLedger,
    wasteLogs: state.wasteLogs,
  });
  const buckets = getReconciledAssetDisplayBuckets(report);
  expect(report.conservationDriftExactRp).toBe(0);
  expect(Math.abs(report.totalSpkInputsExactRp - report.totalSpkAccountedExactRp)).toBeLessThan(1e-9);
  expect(buckets.totalSpkInputsRp).toBe(buckets.totalSpkAccountedRp);
  return { report, buckets };
}

function assertUnitBalanced(state: AloraDataset): number {
  const { report } = computeVal(state);
  let cut = 0; let pre = 0; let tr = 0; let fg = 0; let sh = 0; let rej = 0;
  for (const mb of report.motifBreakdowns) {
    cut += mb.cutPcs; pre += mb.preQcPcs;
    tr += mb.transitGradeAPcs + mb.transitGradeBPcs + mb.returnPendingQcPcs;
    fg += mb.fgReadyGradeAPcs + mb.fgReadyGradeBPcs;
    sh += mb.netShippedGradeAPcs + mb.netShippedGradeBPcs;
    rej += mb.rejectTailorPcs ?? 0;
  }
  expect(cut).toBe(pre + tr + fg + sh + rej);
  return cut;
}

function renderWithRole(state: AloraDataset, role: UserRole, el: React.ReactElement, devSession = false): string {
  const user = state.users.find((u) => u.role === role && u.isActive)!;
  const mem = new Map<string, string>([[STORAGE_KEY, JSON.stringify(state)], [SESSION_KEY, user.id]]);
  if (devSession) mem.set('alora_garment_dev_v1', '1');
  const st = { get length() { return mem.size; }, key: (i: number) => Array.from(mem.keys())[i] ?? null, getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); }, clear: () => { mem.clear(); } };
  Object.defineProperty(globalThis, 'window', { value: { localStorage: st, sessionStorage: st }, configurable: true, writable: true });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, el));
}

function assertAllBpRacks(state: AloraDataset): void {
  const bad: string[] = [];
  for (const r of state.fabricRolls) {
    const isFloorPickup = r.status === 'menunggu_terima_retur' && r.rackLocation === 'RUANG-PRODUKSI';
    if (!isFloorPickup && r.rackLocation !== 'AREA-TERIMA' && !r.rackLocation.startsWith('BP-')) bad.push(`roll:${r.qrCode}:${r.rackLocation}`);
  }
  for (const b of state.fgBatches) if (!b.rackLocation.startsWith('BP-')) bad.push(`fg:${b.batchQr}:${b.rackLocation}`);
  for (const i of state.inventoryItems) if (i.rackLocation && !i.rackLocation.startsWith('BP-')) bad.push(`inv:${i.skuCode}:${i.rackLocation}`);
  for (const j of state.rejectRecords) if (!j.storageLocation.startsWith('BP-')) bad.push(`rej:${j.rejectCode}:${j.storageLocation}`);
  expect(bad).toEqual([]);
}

describe('R26.5 Visit Showcase Readiness, 1-Warehouse Mode, 7 Fixes & Blank E2E', () => {
  const originalWindow = globalThis.window;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-16T10:00:00+07:00'));
    clearSpkCreateDraft();
  });
  afterEach(() => {
    vi.useRealTimers();
    clearSpkCreateDraft();
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('1. defaults both Multi-Gudang and Payroll OFF, enforces BP-* racks, and preserves exact Ringkas & enriched Kaya invariants', () => {
    const ringkas = createInitialAloraState();
    const kaya = createRichDemoAloraState();
    const blank = createBlankAloraState();
    for (const ds of [ringkas, kaya, blank]) {
      expect(ds.companySettings.enableMultiWarehouse).toBe(false);
      expect(ds.companySettings.enablePayrollModule).toBe(false);
      expect(isMultiWarehouseEnabled(ds.companySettings)).toBe(false);
      expect(ds.warehouseTransfers).toEqual([]);
      assertAllBpRacks(ds);
      for (const r of ds.fabricRolls) expect(resolveEntityWarehouseId(r.warehouseId, ds.warehouses)).toBe(DEFAULT_WAREHOUSE_ID);
      for (const b of ds.fgBatches) expect(resolveEntityWarehouseId(b.warehouseId, ds.warehouses)).toBe(DEFAULT_WAREHOUSE_ID);
    }
    expect(computeVal(ringkas).buckets.totalFactoryAssetRp).toBe(18_074_200);
    expect(assertUnitBalanced(ringkas)).toBe(150);

    const kayaVal = computeVal(kaya);
    expect(kayaVal.buckets.totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
    expect(kayaVal.buckets.totalFactoryAssetRp).toBe(104_020_519);
    expect(assertUnitBalanced(kaya)).toBe(RICH_DEMO_TOTAL_CUT_PCS);
    expect(kaya.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(525);
    expect([...new Set(kaya.spks.map((s) => s.status))].sort()).toEqual([
      'completed', 'cutting', 'ditunda_kain_cacat', 'in_progress', 'partial_warehouse', 'planned',
    ]);
    expect([...new Set(kaya.fabricRolls.map((r) => r.status))].sort()).toEqual([
      'consumed_in_spk', 'dikirim_ke_supplier', 'in_stock',
      'issued_to_cutting', 'karantina_retur', 'menunggu_kembali_rak', 'menunggu_terima_retur', 'pending_scan_in', 'selesai_retur',
    ]);
    expect(kaya.suratJalanReturs.some((s) => s.settlementType === 'refund')).toBe(true);
    expect([...new Set(kaya.rejectRecords.map((r) => r.dispositionStatus))].sort()).toEqual(['di_karantina', 'dialihkan_majun_bs']);
    expect(['S', 'M', 'L', 'XL'].every((sz) => kaya.fgBatches.some((b) => b.sizeLabel === sz))).toBe(true);
    expect(kaya.inventoryItems.some((i) => i.skuCode === 'ACC-RND-MTR' && i.unit === 'meter' && i.currentStock === 12.5)).toBe(true);
    expect(kaya.inventoryItems.some((i) => i.skuCode === 'ACC-LBL-SZ' && i.unitPriceRp === 0)).toBe(true);

    const legacyHydrated = hydrateAloraDatasetObject({ ...ringkas, companySettings: { ...ringkas.companySettings, enableMultiWarehouse: undefined } });
    expect(legacyHydrated?.companySettings.enableMultiWarehouse).toBe(false);
    expect(resolveActualFabricRollLocation({ ...ringkas.fabricRolls[0], status: 'in_stock', rackLocation: 'RAK-A1' }).currentLocation).toBe('RAK-A1');
    expect(resolveActualFabricRollLocation({ ...ringkas.fabricRolls[0], status: 'in_stock', rackLocation: 'BP-A1' }).currentLocation).toBe('BP-A1');
    expect(resolveActualFabricRollLocation({ ...ringkas.fabricRolls[0], status: 'pending_scan_in', rackLocation: 'RAK-A1' }).historyLabel).toBe('Tujuan RAK-A1');
    expect(resolveActualFabricRollLocation({ ...ringkas.fabricRolls[0], status: 'pending_scan_in', rackLocation: 'BP-A1' }).historyLabel).toBe('Tujuan BP-A1');
    expect(resolveActualFabricRollLocation({ ...ringkas.fabricRolls[0], status: 'pending_scan_in', rackLocation: 'SMB-A1' }).historyLabel).toBe('Tujuan SMB-A1');
  });

  it('2. hides Multi-Gudang & Payroll UI across pages, collapses SQL guide in Pengaturan, exposes DEV switches, and omits [WH-BP] on thermal stickers', async () => {
    const kaya = createRichDemoAloraState();
    const owner = kaya.users.find((u) => u.role === 'owner')!;
    const { report } = computeVal(kaya);
    const noop = () => ({ ok: true as const, message: 'ok' });

    const pages = [
      renderWithRole(kaya, 'owner', React.createElement(PengaturanPage)),
      renderWithRole(kaya, 'owner', React.createElement(DashboardPage)),
      renderWithRole(kaya, 'admin_gudang', React.createElement(GudangKainPage)),
      renderWithRole(kaya, 'admin_gudang', React.createElement(GudangJadiPage)),
      renderWithRole(kaya, 'admin_inventory', React.createElement(AksesorisPage)),
      renderWithRole(kaya, 'owner', React.createElement(ZeroDriftAssetTab, {
        report, fabricRolls: kaya.fabricRolls, fabricMotifs: kaya.fabricMotifs, fabricTypes: kaya.fabricTypes,
        suratJalanReturs: kaya.suratJalanReturs, inventoryItems: kaya.inventoryItems, wasteLogs: kaya.wasteLogs,
        currentUser: owner, onSettleRollPrice: noop, onCorrectRollPrice: noop, onFeedback: () => undefined,
      })),
    ];
    for (const html of pages) {
      for (const forbidden of ['data-testid="directory-wh-all"', 'Transfer Antar Gudang', 'Sebaran Stok Gudang', 'WH-SMB', 'Sambong']) expect(html).not.toContain(forbidden);
    }
    expect(pages[0]).not.toContain('Akses Gudang');
    expect(pages[0]).not.toContain('set_go_live_security_mode');

    const standaloneGate = renderToStaticMarkup(React.createElement(GoLiveSecurityGateCard, {
      users: kaya.users, companySettings: kaya.companySettings, isCloudLedgerActive: true,
      onUpdateCompanySettings: noop, onJumpToUsers: () => undefined, onFeedback: () => undefined,
    }));
    expect(standaloneGate).toContain('set_go_live_security_mode');

    const payrollGate = renderWithRole(kaya, 'owner', React.createElement(PayrollBoronganPage));
    expect(payrollGate).toContain('Modul Payroll Borongan Sedang Disembunyikan');
    expect(payrollGate).toContain('Kembali ke Dashboard');

    const devHtml = renderWithRole(kaya, 'owner', React.createElement(DevFloatingPanel, { defaultOpen: true }), true);
    expect(devHtml).toContain('Multi-Gudang (Bojong &amp; Sambong)');
    expect(devHtml).toContain('Payroll Borongan');
    expect(devHtml).toContain('>Mati<');

    const fsSpec = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsSpec)) as { readFileSync(p: URL, enc: 'utf8'): string };
    const indexCssSrc = fsMod.readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
    const chevronBlock = indexCssSrc.match(/\.alora-subtab-chevron\s*\{[^}]*\}/)?.[0] ?? '';
    expect(indexCssSrc).toMatch(/\.alora-subtab-shell\s*\{[^}]*isolation:\s*isolate;/);
    expect([chevronBlock.includes('position: relative;'), !chevronBlock.includes('position: absolute'), !chevronBlock.includes('z-index: 30')]).toEqual([true, true, true]);
    expect(horizontalSliderSrc).toContain('isolate relative flex min-w-0 items-center');
    expect(aloraSubTabBarSrc).toContain('alora-subtab-shell isolate relative');
    const guardIdx = atelierMicroLottieSrc.indexOf('if (settledRef.current) return;');
    expect(guardIdx).toBeGreaterThan(-1);
    expect(atelierMicroLottieSrc.indexOf('settleHandle(lottieRef.current)', guardIdx)).toBeGreaterThan(guardIdx);

    const transfer = {
      id: 'trf-1', sjNumber: 'SJ-TRF-2612-001', assetKind: 'fabric_roll' as const, mode: 'two_step' as const,
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID,
      status: 'in_transit' as const, items: [{ kind: 'fabric_roll' as const, refId: kaya.fabricRolls[0].id, code: kaya.fabricRolls[0].qrCode, label: 'Roll', qty: 1, unit: 'roll' }],
      createdAt: '2026-12-16T10:00:00+07:00', createdBy: owner.fullName,
    };
    const qrBase = {
      rawCode: 'SJ-TRF-2612-001', currentUser: owner, warehouses: kaya.warehouses,
      warehouseTransfers: [transfer], fabricRolls: kaya.fabricRolls, fabricMotifs: kaya.fabricMotifs,
      fgBatches: kaya.fgBatches, fgUnits: kaya.fgUnits, spks: kaya.spks, spkMotifs: kaya.spkMotifs,
      models: kaya.models, inventoryItems: kaya.inventoryItems,
    };
    expect(resolveGlobalQrEntity({ ...qrBase, includeWarehouseMeta: false })).toBeNull();
    expect(resolveGlobalQrEntity({ ...qrBase, includeWarehouseMeta: true })?.code).toBe('SJ-TRF-2612-001');
    const rollQrSingle = resolveGlobalQrEntity({ ...qrBase, rawCode: kaya.fabricRolls[0].qrCode, includeWarehouseMeta: false });
    expect(rollQrSingle?.warehouseLabel).toBeUndefined();

    const roll = kaya.fabricRolls[0];
    const motif = kaya.fabricMotifs.find((m) => m.id === roll.motifId);
    const ft = kaya.fabricTypes.find((t) => t.id === motif?.fabricTypeId);
    expect(buildRollThermalLabel(roll, motif, ft, '').subtitle).not.toContain('[WH-BP]');
    expect(buildRollThermalLabel(roll, motif, ft, SEED_WAREHOUSES).subtitle).toContain('[WH-BP]');

    const batch = kaya.fgBatches.find((b) => b.trackingMode === 'per_pcs')!;
    const unit = kaya.fgUnits.find((u) => u.batchId === batch.id)!;
    const spk = kaya.spks.find((s) => s.id === batch.spkId);
    const model = kaya.models.find((m) => m.id === spk?.modelId);
    expect(buildBatchThermalLabel(batch, spk, model, motif, '').subtitle).not.toContain('[WH-BP]');
    expect(buildBatchThermalLabel(batch, spk, model, motif, SEED_WAREHOUSES).subtitle).toContain('[WH-BP]');
    expect(buildUnitThermalLabel(unit, batch, spk, model, motif, '').subtitle).not.toContain('[WH-BP]');
    expect(buildUnitThermalLabel(unit, batch, spk, model, motif, SEED_WAREHOUSES).subtitle).toContain('[WH-BP]');
    const steamOff = buildThermalLabelsForBatch({ batch, units: [unit], spks: kaya.spks, spkMotifs: kaya.spkMotifs, models: kaya.models, fabricMotifs: kaya.fabricMotifs, warehouses: kaya.warehouses, warehouseCode: '' });
    const steamOn = buildThermalLabelsForBatch({ batch, units: [unit], spks: kaya.spks, spkMotifs: kaya.spkMotifs, models: kaya.models, fabricMotifs: kaya.fabricMotifs, warehouses: kaya.warehouses, warehouseCode: 'WH-BP' });
    expect(steamOff[0].subtitle).not.toContain('[WH-BP]');
    expect(steamOn[0].subtitle).toContain('[WH-BP]');
  });

  it('3. blocks warehouse site/transfer mutations when disabled and prevents disabling with non-default stock or in-transit transfers', () => {
    const base = createInitialAloraState();
    const owner = base.users.find((u) => u.role === 'owner')!;
    const gudang = base.users.find((u) => u.role === 'admin_gudang')!;
    expect(applyUpsertWarehouseSite(base, owner, { code: 'WH-NEW', name: 'Baru', address: 'X' })).toEqual({ ok: false, message: MULTI_WAREHOUSE_DISABLED_MESSAGE });
    expect(applyCreateWarehouseTransfer(base, gudang, { assetKind: 'fabric_roll', mode: 'two_step', fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, rollIds: [base.fabricRolls[0].id] })).toEqual({ ok: false, message: MULTI_WAREHOUSE_DISABLED_MESSAGE });
    expect(applyReceiveWarehouseTransfer(base, gudang, { transferId: 't1', targetRackLocation: 'SMB-A1' })).toEqual({ ok: false, message: MULTI_WAREHOUSE_DISABLED_MESSAGE });
    expect(applyCancelWarehouseTransfer(base, gudang, { transferId: 't1' })).toEqual({ ok: false, message: MULTI_WAREHOUSE_DISABLED_MESSAGE });

    expect(validateDisableMultiWarehouse(base).ok).toBe(true);
    const rollSmb = { ...base, fabricRolls: base.fabricRolls.map((r, i) => (i === 0 ? { ...r, status: 'in_stock' as const, warehouseId: SECONDARY_WAREHOUSE_ID } : r)) };
    expect(validateDisableMultiWarehouse(rollSmb).ok).toBe(false);
    const fgSmb = { ...base, fgBatches: base.fgBatches.map((b, i) => (i === 0 ? { ...b, inStockPcs: 2, warehouseId: SECONDARY_WAREHOUSE_ID } : b)) };
    expect(validateDisableMultiWarehouse(fgSmb).ok).toBe(false);
    const accSmb = { ...base, inventoryItems: base.inventoryItems.map((it, i) => (i === 0 ? { ...it, currentStock: 5, stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 3, [SECONDARY_WAREHOUSE_ID]: 2 } } : it)) };
    expect(validateDisableMultiWarehouse(accSmb).ok).toBe(false);
    const spkSmb = { ...base, spks: base.spks.map((s, i) => (i === 0 ? { ...s, status: 'in_progress' as const, warehouseId: SECONDARY_WAREHOUSE_ID } : s)) };
    expect(validateDisableMultiWarehouse(spkSmb).ok).toBe(false);
    const inTr = {
      ...base,
      warehouseTransfers: [{
        id: 't1', sjNumber: 'SJ-TRF-1', assetKind: 'fabric_roll' as const, mode: 'two_step' as const,
        fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID,
        status: 'in_transit' as const, items: [], createdAt: '2026-12-16T10:00:00+07:00', createdBy: owner.fullName,
      }],
    };
    expect(validateDisableMultiWarehouse(inTr).ok).toBe(false);

    let st: AloraDataset = { ...rollSmb, companySettings: { ...rollSmb.companySettings, enableMultiWarehouse: true } };
    const actions = bindStoreActions(st, owner, (n) => { st = n; });
    expect(actions.updateCompanySettings({ enableMultiWarehouse: false }).ok).toBe(false);
    let cleanSt: AloraDataset = { ...base, companySettings: { ...base.companySettings, enableMultiWarehouse: true } };
    const cleanActions = bindStoreActions(cleanSt, owner, (n) => { cleanSt = n; });
    expect(cleanActions.updateCompanySettings({ enableMultiWarehouse: false }).ok).toBe(true);
    expect(cleanSt.companySettings.enableMultiWarehouse).toBe(false);
  });

  it('4. verifies 7 must-fix guards: ScannerModal alert, frozen FgOutboundTab snapshot, session cleanup, SETTLE_ROLL_PRICE redaction, and decimal accessory math', () => {
    const scanErrHtml = renderToStaticMarkup(React.createElement(ScannerModal, {
      open: true, title: 'Scan Uji', submitError: 'Konflik versi server', onCommitBatch: () => undefined, onClose: () => undefined,
    }));
    expect(scanErrHtml).toContain('role="alert"');
    expect(scanErrHtml).toContain('Konflik versi server');
    const scanOkHtml = renderToStaticMarkup(React.createElement(ScannerModal, {
      open: true, title: 'Scan Uji', submitError: null, onCommitBatch: () => undefined, onClose: () => undefined,
    }));
    expect(scanOkHtml).not.toContain('Konflik versi server');

    expect(fgOutboundTabSrc).toContain('interface OutboundConfirmTarget');
    expect(fgOutboundTabSrc).toContain('const target = outboundConfirmTarget');

    for (const tok of ['resetSessionTransientState', 'clearSpkCreateDraft()', 'clearAuditSyncQueue()', 'dismissAuditSyncError()', 'dismissCloudNotice()', 'resetOnUserSwitch']) {
      expect(useAloraStoreSrc).toContain(tok);
    }
    writeSpkCreateDraft({ datasetEpoch: 1, modelId: 'm1', titikKancing: 5, notes: 'Uji', motifRows: [] });
    expect(readSpkCreateDraft(1)?.notes).toBe('Uji');
    clearSpkCreateDraft();
    expect(readSpkCreateDraft(1)).toBeNull();

    const settleLog = {
      id: 'aud-settle', actorName: 'Rina', actorRole: 'admin_finance' as const,
      actionCode: 'SETTLE_ROLL_PRICE', entityType: 'fabric_roll', entityId: 'r-1',
      summary: 'Finalisasi harga roll Rp 24.000/yd', createdAt: '2026-12-16T10:00:00+07:00',
    };
    expect(isStrictlyFinancialAuditEntry(settleLog)).toBe(true);
    expect(renderToStaticMarkup(React.createElement(AuditActivityPanel, { auditLogs: [settleLog], showFinancials: false }))).not.toContain('24.000');
    expect(renderToStaticMarkup(React.createElement(AuditActivityPanel, { auditLogs: [settleLog], showFinancials: true }))).toContain('24.000');

    let st = createInitialAloraState();
    const run = (role: UserRole) => bindStoreActions(st, st.users.find((u) => u.role === role)!, (n) => { st = n; computeVal(st); });
    const sku = run('admin_inventory').addInventoryItem({ skuCode: 'RND-DEC', name: 'Renda Uji', category: 'aksesoris', unit: 'meter', minStock: 1 }).data!;
    expect(run('admin_finance').setInventoryItemUnitPrice({ itemId: sku.id, unitPriceRp: 10_000 }).ok).toBe(true);
    expect(run('admin_inventory').recordInventoryTransaction({ itemId: sku.id, txType: 'in', qty: 2.5, unitPriceRp: 10_000 }).ok).toBe(true);
    expect(run('admin_inventory').recordInventoryTransaction({ itemId: sku.id, txType: 'out', allocationTarget: 'spk', spkId: st.spks[0].id, qty: 1.25 }).ok).toBe(true);
    expect(run('admin_inventory').recordInventoryTransaction({ itemId: sku.id, txType: 'return_from_spk', spkId: st.spks[0].id, qty: 0.5 }).ok).toBe(true);
    expect(st.inventoryItems.find((i) => i.id === sku.id)?.currentStock).toBe(1.75);
    expect(run('admin_inventory').recordInventoryTransaction({ itemId: sku.id, txType: 'opname', qty: 1.5, notes: 'Selisih ukur' }).ok).toBe(true);
    expect(st.inventoryItems.find((i) => i.id === sku.id)?.currentStock).toBe(1.5);
  });

  it('5. Showcase 2 (Dataset Kosong): full end-to-end production flow from 0 maintains Selisih Rp 0 & unit balance at every step', () => {
    let st = createBlankAloraState();
    let steps = 0;
    computeVal(st);
    const asRole = (role: UserRole) => bindStoreActions(st, st.users.find((u) => u.role === role)!, (n) => {
      st = n;
      steps += 1;
      computeVal(st);
      vi.advanceTimersByTime(100);
    });

    const ft = asRole('admin_gudang').addFabricType('RTWL', 'Rayon Twill', 'Test').data!;
    const grn = asRole('admin_gudang').receiveFabricRolls({
      fabricTypeId: ft.id, motifName: 'Polka Demo', colorVariant: 'Navy', supplierName: 'PT Tekstil Demo',
      rackLocation: 'AREA-TERIMA', rollCount: 1, yardPerRoll: 100, pricePerYardRp: 0, priceStatus: 'pending_finance',
    }).data!;
    expect(buildRollThermalLabel(grn.rolls[0], grn.motif, ft, '').subtitle).not.toContain('[WH-BP]');
    expect(asRole('admin_gudang').scanInFabricRolls([grn.rolls[0].qrCode], 'BP-A1').ok).toBe(true);

    const acc = asRole('admin_inventory').addInventoryItem({ skuCode: 'RND-01', name: 'Renda Katun', category: 'aksesoris', unit: 'meter', minStock: 5 }).data!;
    expect(asRole('admin_inventory').recordInventoryTransaction({ itemId: acc.id, txType: 'in', qty: 10.5 }).ok).toBe(true);

    expect(asRole('admin_finance').settleRollFinancePrice([grn.rolls[0].id], 20_000).ok).toBe(true);
    expect(asRole('admin_finance').setInventoryItemUnitPrice({ itemId: acc.id, unitPriceRp: 4_000 }).ok).toBe(true);

    const model = asRole('admin_finance').upsertMasterModel({
      modelCode: 'MDL-D1', modelName: 'Setelan Demo', category: 'Oneset', closureType: 'button', titikKancing: 5,
      sewingRateRp: 6_000, cmtRateRp: 7_500, lubangRatePerTitikRp: 60, pasangRatePerTitikRp: 60, sellingPriceEstimateRp: 95_000,
    }).data!;
    const t1 = asRole('admin_produksi').upsertWorker({ workerCode: 'JH-1', fullName: 'Penjahit Satu', workerType: 'penjahit_internal', mandorGroup: 'A', phone: '0811' }).data!;
    const t2 = asRole('admin_produksi').upsertWorker({ workerCode: 'JH-2', fullName: 'Penjahit Dua', workerType: 'penjahit_internal', mandorGroup: 'A', phone: '0812' }).data!;
    const kb = asRole('admin_produksi').upsertWorker({ workerCode: 'KN-1', fullName: 'Operator Kancing', workerType: 'operator_kancing', mandorGroup: 'B', phone: '0813' }).data!;

    const spk = asRole('koordinator_produksi').createMultiMotifSpk({ modelId: model.id, motifs: [{ motifId: grn.motif.id, targetRolls: 1 }] }).data!;
    const sm = st.spkMotifs.find((m) => m.spkId === spk.id)!;
    expect(asRole('admin_gudang').scanOutRollsToSpk(spk.id, [grn.rolls[0].qrCode]).ok).toBe(true);
    expect(asRole('admin_produksi').saveSpkCuttingBreakdown({ spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 4, M: 8, L: 4, XL: 0 }, permakMetersAdded: 1.5 }).ok).toBe(true);
    expect(asRole('admin_produksi').logWasteMajun({ weightKg: 2.2, spkId: spk.id }).ok).toBe(true);
    expect(asRole('admin_inventory').recordInventoryTransaction({ itemId: acc.id, txType: 'out', allocationTarget: 'spk', spkId: spk.id, qty: 2.5 }).ok).toBe(true);

    const sew1 = asRole('admin_produksi').assignSewingWork({ spkMotifId: sm.id, workerId: t1.id, assignedPcs: 16, sizeBreakdown: { S: 4, M: 8, L: 4 } }).data!;
    expect(asRole('admin_produksi').transferSewingWork({ sourceAssignmentId: sew1.id, targetWorkerId: t2.id, transferPcs: 4, transferSizeBreakdown: { L: 4 }, notes: 'Oper' }).ok).toBe(true);
    const btn = asRole('admin_produksi').assignButtoningWork({ spkMotifId: sm.id, sewingAssignmentId: sew1.id, mode: 'combined', lubangWorkerId: kb.id, pasangWorkerId: kb.id, qtyPcs: 12 }).data!;
    expect(asRole('admin_produksi').recordQcInProcessLog({ spkMotifId: sm.id, sewingAssignmentId: sew1.id, workerId: t1.id, sampledPcs: 4, passedPcs: 4, defectPcs: 0, actionNote: 'Rapi' }).ok).toBe(true);

    const m1 = createEmptyQcSizeMatrix();
    m1.S = { gradeA: 4, gradeB: 0, rework: 0, reject: 0 };
    m1.M = { gradeA: 4, gradeB: 2, rework: 1, reject: 1 };
    const qc1 = asRole('admin_produksi').recordQcInspection({
      sewingAssignmentId: sew1.id, buttoningAssignmentId: btn.id,
      passedGradeAPcs: 8, reworkSeamPcs: 1, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 1, gradeBJahitPcs: 1, gradeBReasonBreakdown: { cacat_kain_supplier: 1, kesalahan_penjahit: 1 },
      rejectTailorPcs: 1, rejectReasonNote: 'Sobek', rejectStorageLocation: 'BP-REJECT-01',
      sizeMatrix: m1, fgTrackingMode: 'batch', fgRackLocation: 'BP-FG-A1', gradeBRackLocation: 'BP-FG-GRADE-B', autoCreateFgBatches: true,
    });
    expect(qc1.ok).toBe(true);
    expect(computeOpenReworkQueue({ sewingAssignments: st.sewingAssignments, qcInspections: st.qcInspections })).toHaveLength(1);

    const m2 = createEmptyQcSizeMatrix();
    m2.M = { gradeA: 1, gradeB: 0, rework: 0, reject: 0 };
    const qc2 = asRole('admin_produksi').recordQcInspection({
      sewingAssignmentId: sew1.id, buttoningAssignmentId: btn.id,
      passedGradeAPcs: 1, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 0, gradeBJahitPcs: 0, sizeMatrix: m2, resolvesReworkBySize: { M: 1 },
      fgTrackingMode: 'batch', fgRackLocation: 'BP-FG-A1', autoCreateFgBatches: true,
    });
    expect(qc2.ok).toBe(true);
    expect(computeOpenReworkQueue({ sewingAssignments: st.sewingAssignments, qcInspections: st.qcInspections })).toHaveLength(0);

    const batchA = st.fgBatches.find((b) => b.grade === 'A' && b.sizeLabel === 'S')!;
    expect(asRole('admin_gudang').scanInFgBatchOrUnits({ batchId: batchA.id, scannedQrs: [batchA.batchQr], rackLocation: 'BP-FG-A1' }).ok).toBe(true);
    expect(asRole('admin_gudang').recordFgOutbound({ batchId: batchA.id, qtyPcs: 2, destination: 'Shopee' }).ok).toBe(true);

    expect(steps).toBeGreaterThanOrEqual(20);
    expect(assertUnitBalanced(st)).toBe(16);
    assertAllBpRacks(st);
  });
});
