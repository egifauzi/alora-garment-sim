import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { SuratJalanTransferPrintModal } from '../../components/warehouse/SuratJalanTransferPrintModal';
import { WarehouseSiteFilterBar } from '../../components/warehouse/WarehouseSiteFilterBar';
import { WarehouseTransferHistoryDrawer } from '../../components/warehouse/WarehouseTransferHistoryDrawer';
import { WarehouseTransferModal } from '../../components/warehouse/WarehouseTransferModal';
import { buildTransferConfirmationDraft, createInitialTransferDraft } from '../../components/warehouse/WarehouseTransferScannerBar';
import { createRichDemoAloraState as _rawRich } from '../../data/seedIndex';
const createRichDemoAloraState = () => { const s = _rawRich(); return { ...s, companySettings: { ...s.companySettings, enableMultiWarehouse: true } } as typeof s; };
import { SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { AksesorisPage } from '../../features/aksesoris/AksesorisPage';
import { computeAksesorisScopedMetrics, getAccessoryBranchQty } from '../../features/aksesoris/aksesorisWarehouseKpi';
import { InventoryMasterTableCard } from '../../features/aksesoris/InventoryMasterTableCard';
import { resolveGlobalQrEntity } from '../../features/auth/globalQrLookupHelper';
import { FgOutboundFormCard } from '../../features/gudang-jadi/FgOutboundFormCard';
import { FgStockScanInTab } from '../../features/gudang-jadi/FgStockScanInTab';
import { buildBatchThermalLabel, buildUnitThermalLabel } from '../../features/gudang-jadi/fgUiHelpers';
import { computeGudangJadiScopedSummary, resolveDefaultFgScanInWarehouseId } from '../../features/gudang-jadi/gudangJadiScopeHelpers';
import { buildRollThermalLabel } from '../../features/gudang-kain/fabricUiHelpers';
import { computeGudangKainScopedStats } from '../../features/gudang-kain/gudangKainScopeHelpers';
import { buildThermalLabelsForBatch, resolveSteamBatchWarehouseStatus } from '../../features/produksi-wip/SteamBatchHistoryCard';
import { CreateSpkFormCard } from '../../features/spk-koordinator/CreateSpkFormCard';
import { computePerWarehouseMotifRollBreakdown } from '../../features/spk-koordinator/spkCreateWarehouseHelper';
import { applyScanInFabricRolls, applyUpdateSuratJalanStatus } from '../../store/fabricActions';
import { applyResolveCustomerReturnQc } from '../../store/fgActions';
import { applyInventoryTransaction } from '../../store/inventoryActions';
import { applyAssignButtoning, applyAssignSewingWork, applySaveCuttingBreakdown, applyTransferSewingWork, applyWasteAndPermakHelpers } from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { getCachedFactoryValuation } from '../../store/valuationMemoCache';
import { applyCreateWarehouseTransfer } from '../../store/warehouseActions';
import { DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID, type UserProfile, type UserRole, type WarehouseTransferRecord } from '../../types';

import aksesorisPageSrc from '../../features/aksesoris/AksesorisPage.tsx?raw';
import filterBarSrc from '../../components/warehouse/WarehouseSiteFilterBar.tsx?raw';
import historyDrawerSrc from '../../components/warehouse/WarehouseTransferHistoryDrawer.tsx?raw';
import transferModalSrc from '../../components/warehouse/WarehouseTransferModal.tsx?raw';
import sjTransferSrc from '../../components/warehouse/SuratJalanTransferPrintModal.tsx?raw';
import globalQrModalSrc from '../../features/auth/GlobalQrQuickModal.tsx?raw';

const origWindow = (globalThis as { window?: unknown }).window;
const noop = () => undefined;

function renderWithStoreUser(dataset: AloraDataset, user: UserProfile, el: React.ReactElement): string {
  const mem = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
  ]);
  const storage = {
    get length() { return mem.size; },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => { mem.clear(); },
  };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: storage, sessionStorage: storage, matchMedia: () => ({ matches: false }) },
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, el));
}

function pickUser(state: AloraDataset, role: UserRole): UserProfile {
  return state.users.find((u) => u.role === role)!;
}

afterEach(() => {
  if (origWindow === undefined) delete (globalThis as { window?: unknown }).window;
  else Object.defineProperty(globalThis, 'window', { configurable: true, value: origWindow });
});

describe('S2 Acceptance & Regression Part 2 — Unified Transfer/History (F-11/12), QR/SJ (F-14) & Floor Scoping (F-15)', () => {
  it('F-11 & F-12: unifies AksesorisPage, validates decimal 2.5 transfer, scopes branch KPIs, and renders History Drawer ConfirmDialogs', () => {
    const rich = createRichDemoAloraState();
    const owner = pickUser(rich, 'owner');
    const invUser = pickUser(rich, 'admin_inventory');
    const item = rich.inventoryItems[0];

    expect(aksesorisPageSrc).not.toContain('AccessoryWarehouseFilterBar');
    expect(aksesorisPageSrc).not.toContain('AccessoryWarehouseTransferModal');
    expect(aksesorisPageSrc).toContain('WarehouseSiteFilterBar');
    expect(aksesorisPageSrc).toContain('WarehouseTransferModal');
    expect(aksesorisPageSrc).toContain('SuratJalanTransferPrintModal');

    // ConfirmDialog mounted unconditionally outside list loops
    expect(historyDrawerSrc).toMatch(/filteredTransfers\.map[\s\S]*<ConfirmDialog/);
    expect(filterBarSrc).toMatch(/inTransitTransfers\.map[\s\S]*<ConfirmDialog/);

    const aksHtml = renderWithStoreUser(rich, owner, React.createElement(AksesorisPage));
    expect(aksHtml).toContain('Riwayat &amp; SJ Transfer');

    const withSambongAcc = applyInventoryTransaction(rich, invUser, {
      itemId: item.id, txType: 'in', qty: 5.5, warehouseId: SECONDARY_WAREHOUSE_ID,
    }).data!;
    const sambongItem = withSambongAcc.inventoryItems.find((i) => i.id === item.id)!;
    expect(getAccessoryBranchQty(sambongItem, SECONDARY_WAREHOUSE_ID, DEFAULT_WAREHOUSE_ID)).toBe(5.5);

    const branchMetrics = computeAksesorisScopedMetrics({
      items: withSambongAcc.inventoryItems,
      transactions: withSambongAcc.inventoryTransactions,
      warehouses: withSambongAcc.warehouses,
      warehouseFilter: SECONDARY_WAREHOUSE_ID,
      globalValuationRp: getCachedFactoryValuation(withSambongAcc).accessoriesInStockRp,
    });
    expect(branchMetrics.isBranchScoped).toBe(true);
    expect(branchMetrics.displayedItemCount).toBe(1);
    expect(branchMetrics.valuationRp).toBe(Math.round(5.5 * sambongItem.unitPriceRp));

    const tableHtml = renderToStaticMarkup(React.createElement(InventoryMasterTableCard, {
      items: [sambongItem], search: '', onChangeSearch: noop, catFilter: 'ALL', onChangeCatFilter: noop,
      warehouses: withSambongAcc.warehouses, warehouseFilter: SECONDARY_WAREHOUSE_ID,
      criticalOnly: false, onChangeCriticalOnly: noop, criticalCount: 0,
      canWrite: true, showFinancials: true, currentUser: owner, opnameFocus: false, onOpenModal: noop,
    }));
    expect(tableHtml).toContain('Total Global');
    expect(tableHtml).toContain('5.5');

    const draftOk = buildTransferConfirmationDraft({
      draft: { ...createInitialTransferDraft(SECONDARY_WAREHOUSE_ID, DEFAULT_WAREHOUSE_ID), selectedItemId: sambongItem.id, accessoryQty: 2.5 },
      assetKind: 'accessory', canUseInstant: true, allRollsAtFrom: [], selectedBatch: null,
      selectedAcc: { item: sambongItem, avail: 5.5 },
    });
    expect(draftOk.ok).toBe(true);
    if (draftOk.ok) expect(draftOk.payload.accessoryQty).toBe(2.5);

    const draftTooHigh = buildTransferConfirmationDraft({
      draft: { ...createInitialTransferDraft(SECONDARY_WAREHOUSE_ID, DEFAULT_WAREHOUSE_ID), selectedItemId: sambongItem.id, accessoryQty: 6.25 },
      assetKind: 'accessory', canUseInstant: true, allRollsAtFrom: [], selectedBatch: null,
      selectedAcc: { item: sambongItem, avail: 5.5 },
    });
    expect(draftTooHigh.ok).toBe(false);

    const draftBlockedInstant = buildTransferConfirmationDraft({
      draft: { ...createInitialTransferDraft(SECONDARY_WAREHOUSE_ID, DEFAULT_WAREHOUSE_ID), mode: 'instant', selectedItemId: sambongItem.id, accessoryQty: 1 },
      assetKind: 'accessory', canUseInstant: false, allRollsAtFrom: [], selectedBatch: null,
      selectedAcc: { item: sambongItem, avail: 5.5 },
    });
    expect(draftBlockedInstant.ok).toBe(false);
    if (!draftBlockedInstant.ok) {
      expect(draftBlockedInstant.error).toContain('Transfer langsung hanya tersedia jika Anda memiliki akses ke gudang tujuan');
    }
    expect(transferModalSrc).toContain('allowDecimal');
    expect(transferModalSrc).toContain('<ConfirmDialog');
    expect(transferModalSrc).toContain('Transfer langsung hanya tersedia jika Anda memiliki akses ke gudang tujuan');

    const transferModalHtml = renderWithStoreUser(
      withSambongAcc,
      { ...invUser, assignedWarehouseIds: [SECONDARY_WAREHOUSE_ID], defaultWarehouseId: SECONDARY_WAREHOUSE_ID },
      React.createElement(WarehouseTransferModal, { open: true, assetKind: 'accessory', onClose: noop }),
    );
    expect(transferModalHtml).toContain('Transfer Aksesoris Antar Gudang');

    const trfTransit: WarehouseTransferRecord = {
      id: 'wtrf-hist-1', sjNumber: 'SJ-TRF-261216-101', fromWarehouseId: DEFAULT_WAREHOUSE_ID,
      toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fabric_roll', mode: 'two_step', status: 'in_transit',
      items: [{ kind: 'fabric_roll', refId: 'r1', code: 'ALR-R-000101', label: 'Motif A', qty: 50, unit: 'Yard' }],
      createdBy: 'Gudang Pusat', createdAt: '2026-12-16T09:00:00+07:00',
    };
    const trfRecv: WarehouseTransferRecord = { ...trfTransit, id: 'wtrf-hist-2', sjNumber: 'SJ-TRF-261216-102', status: 'received', receivedBy: 'Gudang Sambong', receivedAt: '2026-12-16T10:00:00+07:00' };
    const trfCancel: WarehouseTransferRecord = { ...trfTransit, id: 'wtrf-hist-3', sjNumber: 'SJ-TRF-261216-103', status: 'cancelled', cancelReason: 'Salah kirim', cancelledBy: 'Gudang Pusat', cancelledAt: '2026-12-16T10:30:00+07:00' };

    const histDataset: AloraDataset = { ...rich, warehouseTransfers: [trfTransit, trfRecv, trfCancel] };
    const histHtml = renderWithStoreUser(histDataset, pickUser(rich, 'admin_gudang'), React.createElement(WarehouseTransferHistoryDrawer, {
      open: true, assetKind: 'fabric_roll', selectedWarehouseId: 'ALL', onClose: noop, onPrintTransfer: noop,
    }));
    expect(histHtml).toContain('SJ-TRF-261216-101');
    expect(histHtml).toContain('SJ-TRF-261216-102');
    expect(histHtml).toContain('SJ-TRF-261216-103');
    expect(histHtml).toContain('Dalam Perjalanan');
    expect(histHtml).toContain('Sudah Diterima');
    expect(histHtml).toContain('Dibatalkan');
    expect(histHtml).toContain('Cetak SJ A4');
    expect(histHtml).toContain('Terima Kiriman');
    expect(histHtml).toContain('Scan QR Terima');
    expect(histHtml).toContain('Batalkan Transfer');

    const singleWhDataset: AloraDataset = {
      ...histDataset,
      users: histDataset.users.map((u) =>
        u.role === 'admin_gudang'
          ? { ...u, assignedWarehouseIds: [SECONDARY_WAREHOUSE_ID], defaultWarehouseId: SECONDARY_WAREHOUSE_ID }
          : u,
      ),
    };
    const singleWhBarHtml = renderWithStoreUser(
      singleWhDataset,
      pickUser(singleWhDataset, 'admin_gudang'),
      React.createElement(WarehouseSiteFilterBar, { assetKind: 'fabric_roll', selectedWarehouseId: SECONDARY_WAREHOUSE_ID, onSelectWarehouse: noop }),
    );
    expect(singleWhBarHtml).not.toContain('Semua Gudang');
    expect(singleWhBarHtml).toContain('Sambong');
    expect(singleWhBarHtml).toContain('Riwayat &amp; SJ Transfer');
  });

  it('F-14: renders SJ-TRF header QR + all >6 polybag unitQrs untruncated and resolves SJ-TRF & in_transit polybags in GlobalQrLookup', () => {
    expect(sjTransferSrc).not.toContain('.slice(0, 4)');
    expect(globalQrModalSrc).toContain('deferSingleSuccessTone');
    expect(globalQrModalSrc).toContain("playScanTone('scan_inspect')");
    expect(globalQrModalSrc).toContain("playScanTone('invalid_qr')");

    const polybags = Array.from({ length: 8 }, (_, i) => `ALR-U-00990-${String(i + 1).padStart(2, '0')}`);
    const fgTransfer: WarehouseTransferRecord = {
      id: 'wtrf-fg-8', sjNumber: 'SJ-TRF-261216-205', fromWarehouseId: DEFAULT_WAREHOUSE_ID,
      toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fg_batch', mode: 'two_step', status: 'in_transit',
      items: [{ kind: 'fg_batch', refId: 'fgb-8', code: 'ALR-B-00990', label: 'Safira Gamis • 8 Pcs', qty: 8, unit: 'Pcs', unitQrs: polybags, targetRackLocation: 'SMB-FG-1' }],
      createdBy: 'Admin Gudang', createdAt: '2026-12-16T11:00:00+07:00',
    };
    const sjHtml = renderToStaticMarkup(React.createElement(AloraStoreProvider, null, React.createElement(SuratJalanTransferPrintModal, {
      transfer: fgTransfer, warehouses: SEED_WAREHOUSES, onClose: noop,
    })));
    expect(sjHtml).toContain('<svg');
    expect(sjHtml).toContain('SJ-TRF-261216-205');
    for (const qr of polybags) expect(sjHtml).toContain(qr);

    const rich = createRichDemoAloraState();
    const gudangSambong = { ...pickUser(rich, 'admin_gudang'), assignedWarehouseIds: [SECONDARY_WAREHOUSE_ID], defaultWarehouseId: SECONDARY_WAREHOUSE_ID };
    const perPcsBatch = rich.fgBatches.find((b) => b.trackingMode === 'per_pcs' && b.status === 'in_stock' && b.inStockPcs >= 2)!;
    const perPcsUnit = rich.fgUnits.find((u) => u.batchId === perPcsBatch.id && u.status === 'in_stock')!;
    const trfRes = applyCreateWarehouseTransfer(rich, pickUser(rich, 'admin_gudang'), {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fg_batch',
      mode: 'two_step', fgBatchId: perPcsBatch.id, fgQtyPcs: 1, fgUnitQrs: [perPcsUnit.unitQr],
    });
    expect(trfRes.ok).toBe(true);
    const afterTrf = trfRes.data!.next;

    const lookupFor = (ds: AloraDataset, rawCode: string, user: UserProfile) => resolveGlobalQrEntity({
      rawCode, currentUser: user, warehouses: ds.warehouses, warehouseTransfers: ds.warehouseTransfers,
      fabricRolls: ds.fabricRolls, fabricMotifs: ds.fabricMotifs, fgBatches: ds.fgBatches, fgUnits: ds.fgUnits,
      spks: ds.spks, spkMotifs: ds.spkMotifs, models: ds.models, inventoryItems: ds.inventoryItems,
    });
    const sjLookup = lookupFor(afterTrf, trfRes.data!.transfer.sjNumber, gudangSambong);
    expect(sjLookup?.statusLabel).toBe('Dalam Perjalanan');
    expect(sjLookup?.transferReceiveAction?.canReceive).toBe(true);

    const unitLookup = lookupFor(afterTrf, perPcsUnit.unitQr, gudangSambong);
    expect(unitLookup?.statusLabel).toContain('Transit Antar Gudang');
    expect(unitLookup?.statusLabel).not.toContain('Siap Jual');
    expect(unitLookup?.warehouseLabel).toContain('Bojong Parang (WH-BP)');
    expect(unitLookup?.warehouseLabel).toContain('Sambong (WH-SMB)');

    const rollLookup = lookupFor(afterTrf, afterTrf.fabricRolls[0].qrCode, gudangSambong);
    expect(rollLookup?.warehouseLabel).toContain('WH-BP');
  });

  it('F-15: fixes SteamBatchHistoryCard in_transit_warehouse, embeds [WH-*] in thermal subtitle, and scopes SPK/Kain/FG branches', () => {
    const rich = createRichDemoAloraState();
    expect(resolveSteamBatchWarehouseStatus({ status: 'in_transit_warehouse', inStockPcs: 4, shippedPcs: 0 }, 0)).toEqual({ label: 'Transit Gudang', tone: 'info' });

    const rollSambong = { ...rich.fabricRolls[0], warehouseId: SECONDARY_WAREHOUSE_ID };
    const motif = rich.fabricMotifs.find((m) => m.id === rollSambong.motifId);
    const ft = motif ? rich.fabricTypes.find((f) => f.id === motif.fabricTypeId) : undefined;
    const rollLbl = buildRollThermalLabel(rollSambong, motif, ft, SEED_WAREHOUSES);
    expect(rollLbl.subtitle).toContain('[WH-SMB]');
    expect(rollLbl.metaRight).toMatch(/^R\d{2}$/);

    const batchA = { ...rich.fgBatches[0], grade: 'A' as const, warehouseId: SECONDARY_WAREHOUSE_ID };
    const batchB = { ...rich.fgBatches[0], grade: 'B' as const, warehouseId: DEFAULT_WAREHOUSE_ID };
    const spk = rich.spks.find((s) => s.id === batchA.spkId);
    const model = spk ? rich.models.find((m) => m.id === spk.modelId) : undefined;
    const sm = rich.spkMotifs.find((m) => m.id === batchA.spkMotifId);
    const batchMotif = sm ? rich.fabricMotifs.find((m) => m.id === sm.motifId) : undefined;
    expect(buildBatchThermalLabel(batchA, spk, model, batchMotif, SEED_WAREHOUSES)).toMatchObject({ subtitle: expect.stringContaining('[WH-SMB]'), metaRight: 'GRADE A' });
    expect(buildBatchThermalLabel(batchB, spk, model, batchMotif, SEED_WAREHOUSES)).toMatchObject({ subtitle: expect.stringContaining('[WH-BP]'), metaRight: 'GRADE B' });

    const sampleUnit = { id: 'fgu-t1', unitQr: 'ALR-U-0001-01', batchId: batchA.id, sizeLabel: 'M' as const, status: 'in_stock' as const };
    expect(buildUnitThermalLabel(sampleUnit, batchA, spk, model, batchMotif, SEED_WAREHOUSES)).toMatchObject({ subtitle: expect.stringContaining('[WH-SMB]'), metaRight: 'M • GRD-A' });
    const steamBatchLabels = buildThermalLabelsForBatch({
      batch: { ...batchA, trackingMode: 'per_pcs' }, units: [sampleUnit], spks: rich.spks, spkMotifs: rich.spkMotifs,
      models: rich.models, fabricMotifs: rich.fabricMotifs, warehouses: SEED_WAREHOUSES,
    });
    expect(steamBatchLabels[0]).toMatchObject({ subtitle: expect.stringContaining('[WH-SMB]'), metaRight: 'M • GRD-A' });

    const targetMotif = rich.fabricMotifs[0];
    const mixedRolls = [
      { ...rich.fabricRolls[0], id: 'mr-1', motifId: targetMotif.id, status: 'in_stock' as const, warehouseId: DEFAULT_WAREHOUSE_ID },
      { ...rich.fabricRolls[0], id: 'mr-2', motifId: targetMotif.id, status: 'in_stock' as const, warehouseId: DEFAULT_WAREHOUSE_ID },
      { ...rich.fabricRolls[0], id: 'mr-3', motifId: targetMotif.id, status: 'in_stock' as const, warehouseId: SECONDARY_WAREHOUSE_ID },
    ];
    const breakdown = computePerWarehouseMotifRollBreakdown({ motifId: targetMotif.id, fabricRolls: mixedRolls, warehouses: SEED_WAREHOUSES });
    expect(breakdown.totalInStockRolls).toBe(3);
    expect(breakdown.perWarehouse.find((w) => w.warehouseId === DEFAULT_WAREHOUSE_ID)?.inStockRolls).toBe(2);
    expect(breakdown.perWarehouse.find((w) => w.warehouseId === SECONDARY_WAREHOUSE_ID)?.inStockRolls).toBe(1);
    expect(breakdown.summaryText).toContain('Bojong Parang: 2 | Sambong: 1');

    expect(computeGudangKainScopedStats({
      warehouses: SEED_WAREHOUSES, fabricMotifs: rich.fabricMotifs, fabricRolls: mixedRolls, spks: rich.spks,
      spkMotifs: rich.spkMotifs, minStockAlerts: [], selectedWarehouseId: SECONDARY_WAREHOUSE_ID, valuationRawFabricRp: 999_999,
    }).stats.inStockCount).toBe(1);
    expect(computeGudangJadiScopedSummary({
      warehouses: SEED_WAREHOUSES, fgBatches: rich.fgBatches, fgUnits: rich.fgUnits, outboundLogs: rich.outboundLogs,
      customerReturns: rich.customerReturns, selectedWarehouseId: SECONDARY_WAREHOUSE_ID, valuationReport: getCachedFactoryValuation(rich),
    }).scopedFgAssetRp).toBe(0);
    expect(resolveDefaultFgScanInWarehouseId({ warehouseFilter: SECONDARY_WAREHOUSE_ID, currentUser: pickUser(rich, 'admin_gudang'), warehouses: SEED_WAREHOUSES })).toBe(SECONDARY_WAREHOUSE_ID);

    const pendingBatch = rich.fgBatches.find((b) => b.status === 'pending_scan_in') ?? {
      ...rich.fgBatches[0], id: 'fgb-pend-catch22', batchQr: 'ALR-B-99999', status: 'pending_scan_in' as const, warehouseId: DEFAULT_WAREHOUSE_ID, inStockPcs: 0,
    };
    const catch22Dataset: AloraDataset = { ...rich, fgBatches: rich.fgBatches.some((b) => b.status === 'pending_scan_in') ? rich.fgBatches : [pendingBatch, ...rich.fgBatches] };
    const scanInHtml = renderWithStoreUser(
      catch22Dataset,
      { ...pickUser(rich, 'admin_gudang'), assignedWarehouseIds: [SECONDARY_WAREHOUSE_ID], defaultWarehouseId: SECONDARY_WAREHOUSE_ID },
      React.createElement(FgStockScanInTab, { viewMode: 'scan_in', canWrite: true, warehouseFilter: SECONDARY_WAREHOUSE_ID, onNotify: noop, onPrintBatch: noop, onPrintUnits: noop }),
    );
    expect(scanInHtml).toContain(pendingBatch.batchQr);
    expect(scanInHtml).toContain('Simpan ke Gudang');

    const readyBatches = rich.fgBatches.filter((b) => b.status === 'in_stock');
    const selectedBatch = readyBatches[0] ?? null;
    const outboundHtml = renderToStaticMarkup(React.createElement(FgOutboundFormCard, {
      readyBatches, warehouses: SEED_WAREHOUSES, selectedBatchId: selectedBatch?.id ?? '', selectedBatch,
      spkMap: new Map(rich.spks.map((s) => [s.id, s])),
      spkMotifMap: new Map(rich.spkMotifs.map((m) => [m.id, m])),
      modelMap: new Map(rich.models.map((m) => [m.id, m])),
      motifMap: new Map(rich.fabricMotifs.map((m) => [m.id, m])),
      channel: 'Shopee', channelNote: '', batchQty: 1, inStockUnitsForSelected: [],
      onSelectBatch: noop, onChangeChannel: noop, onChangeChannelNote: noop, onChangeBatchQty: noop,
      onSubmitBatch: noop, onOpenScanner: noop, onFullRemainingClearance: noop,
    }));
    expect(outboundHtml).toContain('[WH-BP]');

    const createSpkHtml = renderWithStoreUser(rich, pickUser(rich, 'koordinator_produksi'), React.createElement(CreateSpkFormCard, {
      canWrite: true, models: rich.models, fabricMotifs: rich.fabricMotifs,
      fabricRolls: mixedRolls, fabricTypes: rich.fabricTypes, warehouses: SEED_WAREHOUSES,
      currentUser: pickUser(rich, 'koordinator_produksi'),
      onOpenNewModelModal: noop, onFeedback: noop, onCreateSpk: () => ({ ok: true, message: 'OK' }),
    }));
    expect(createSpkHtml).toContain('Lokasi Produksi SPK');
    expect(createSpkHtml).toContain('Bojong Parang: 2 | Sambong: 1');
  });

  it('F-13 Repair: rejects Sambong-restricted actors across cutting/permak/waste/sewing/buttoning, return QC, SJ retur status & return_from_gelar', () => {
    const rich = createRichDemoAloraState();
    const scoped = (role: UserRole): UserProfile => ({
      ...pickUser(rich, role), assignedWarehouseIds: [SECONDARY_WAREHOUSE_ID], defaultWarehouseId: SECONDARY_WAREHOUSE_ID,
    });
    const spkPusat = rich.spks.find((s) => s.status !== 'completed' && s.status !== 'cancelled' && (s.warehouseId ?? DEFAULT_WAREHOUSE_ID) === DEFAULT_WAREHOUSE_ID)!;
    const smPusat = rich.spkMotifs.find((m) => m.spkId === spkPusat.id)!;
    const saPusat = rich.sewingAssignments.find((s) => s.spkId === spkPusat.id)!;
    const sewWorker = rich.workers.find((w) => w.isActive && (w.workerType === 'penjahit_internal' || w.workerType === 'cmt_maklon') && w.id !== saPusat.workerId)!;
    const btnWorker = rich.workers.find((w) => w.isActive && w.workerType === 'operator_kancing')!;
    const sjRoll = { ...rich.fabricRolls[1], id: 'roll-sjr-test', qrCode: 'ALR-R-999002', status: 'karantina_retur' as const, warehouseId: DEFAULT_WAREHOUSE_ID };
    const sjPusat = {
      id: 'sjr-test-pusat', sjNumber: 'SJR-ALR-9901', supplierName: sjRoll.supplierName,
      status: 'karantina_retur' as const, settlementType: 'pending' as const, settlementAmountRp: 0,
      rollIds: [sjRoll.id], createdAt: '2026-12-16T08:00:00+07:00',
    };
    const crPusat = {
      id: 'cret-test-pusat', batchId: rich.fgBatches[0].id, spkId: rich.fgBatches[0].spkId, spkMotifId: rich.fgBatches[0].spkMotifId,
      originalGrade: 'A' as const, qtyPcs: 1, status: 'pending_qc' as const, reason: 'Uji', returnedAt: '2026-12-16T08:00:00+07:00',
    };
    const returnGelarRoll = { ...rich.fabricRolls[0], id: 'roll-gelar-test', qrCode: 'ALR-R-999001', status: 'menunggu_kembali_rak' as const, warehouseId: DEFAULT_WAREHOUSE_ID };
    const ds: AloraDataset = {
      ...rich,
      suratJalanReturs: [sjPusat, ...rich.suratJalanReturs],
      customerReturns: [crPusat, ...rich.customerReturns],
      fabricRolls: [returnGelarRoll, sjRoll, ...rich.fabricRolls],
    };

    const blocked = [
      applySaveCuttingBreakdown(ds, scoped('admin_produksi'), { spkMotifId: smPusat.id, sizeCutBreakdown: { ...smPusat.sizeCutBreakdown, M: smPusat.sizeCutBreakdown.M + 2 } }),
      applyWasteAndPermakHelpers(ds, scoped('admin_produksi'), { kind: 'permak', motifId: smPusat.motifId, meters: 1.5, spkId: spkPusat.id }),
      applyWasteAndPermakHelpers(ds, scoped('admin_produksi'), { kind: 'waste_add', weightKg: 2, spkId: spkPusat.id }),
      applyAssignSewingWork(ds, scoped('admin_produksi'), { spkMotifId: smPusat.id, workerId: sewWorker.id, assignedPcs: 1 }),
      applyTransferSewingWork(ds, scoped('admin_produksi'), { sourceAssignmentId: saPusat.id, targetWorkerId: sewWorker.id, transferPcs: 1 }),
      applyAssignButtoning(ds, scoped('admin_produksi'), { spkMotifId: smPusat.id, mode: 'combined', lubangWorkerId: btnWorker.id, pasangWorkerId: btnWorker.id, qtyPcs: 1 }),
      applyResolveCustomerReturnQc(ds, scoped('admin_produksi'), { returnId: crPusat.id, finalGrade: 'A' }),
      applyUpdateSuratJalanStatus(ds, scoped('admin_gudang'), { sjId: sjPusat.id, status: 'dikirim_ke_supplier' }),
      applyScanInFabricRolls(ds, scoped('admin_gudang'), [returnGelarRoll.qrCode], 'A1', { entryType: 'return_from_gelar' }),
      applyScanInFabricRolls(ds, pickUser(ds, 'admin_gudang'), [returnGelarRoll.qrCode], 'SMB-1', { entryType: 'return_from_gelar', warehouseId: SECONDARY_WAREHOUSE_ID }),
    ];
    for (const res of blocked.slice(0, 9)) {
      expect(res.ok).toBe(false);
      expect(res.message).toMatch(/ditolak|dibatasi/i);
    }
    expect(blocked[9].ok).toBe(false);
    expect(blocked[9].message).toContain('Transfer Antar Gudang');
  });
});
