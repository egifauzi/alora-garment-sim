import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { InventoryMasterTableCard } from '../../features/aksesoris/InventoryMasterTableCard';
import { ModelTariffEditorPanel } from '../../features/finance-hpp/ModelTariffEditorPanel';
import { FgStockDesktopTable } from '../../features/gudang-jadi/FgStockDesktopTable';
import { KarantinaMobileList } from '../../features/gudang-kain/FabricReturMobileCards';
import { FabricScanInPanel } from '../../features/gudang-kain/FabricScanInPanel';
import { ButtoningProcessPanel } from '../../features/produksi-wip/ButtoningProcessPanel';
import { CuttingMatrixCard } from '../../features/produksi-wip/CuttingMatrixCard';
import { QcQueueSidebar } from '../../features/produksi-wip/QcQueueSidebar';
import { TabBagiGarapanKancing } from '../../features/produksi-wip/TabBagiGarapanKancing';
import { TabFinalQcSortir } from '../../features/produksi-wip/TabFinalQcSortir';
import { TabMejaGelarCutting } from '../../features/produksi-wip/TabMejaGelarCutting';
import { TabSteamSerahTerima } from '../../features/produksi-wip/TabSteamSerahTerima';
import { CreateSpkFormCard } from '../../features/spk-koordinator/CreateSpkFormCard';
import { ModelCatalogPanel } from '../../features/spk-koordinator/ModelCatalogPanel';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import { applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import type { AloraDataset } from '../../store/storeTypes';
import type {
  ActionResult,
  ButtoningAssignment,
  FabricRoll,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  GarmentGrade,
  ProductionSpk,
  QcInspection,
  SewingAssignment,
  UserProfile,
  WasteLog,
} from '../../types';
import { ROLE_PERMISSIONS, getEffectiveAllowedTabs, hasRoleCapability } from '../../utils/formatters';
import { getUninspectedAssignmentPcs } from '../quotaGuards';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

const noopOk = (): ActionResult => ({ ok: true, message: 'OK' });
const noopFeedback = (): void => undefined;

function renderFloorBundle(state: AloraDataset, user: UserProfile) {
  const canWrite = hasRoleCapability(user, 'admin_produksi');
  const spk = state.spks[0];
  const motifsInSpk = state.spkMotifs.filter((sm) => sm.spkId === spk.id);
  const inspectableRows = state.sewingAssignments.map((sa) => ({
    assignment: sa,
    uninspectedPcs: getUninspectedAssignmentPcs(sa, state.qcInspections),
  }));

  const bagiHtml = renderToStaticMarkup(
    React.createElement(TabBagiGarapanKancing, {
      canWrite, spks: state.spks, spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs,
      workers: state.workers, sewingAssignments: state.sewingAssignments, buttoningAssignments: state.buttoningAssignments,
      qcInProcessLogs: state.qcInProcessLogs, qcInspections: state.qcInspections, onOpenWorkerModal: () => undefined,
      onAssignSewing: (): ActionResult<SewingAssignment> => ({ ok: false, message: 'noop' }),
      onTransferSewing: noopOk,
      onAssignButtoning: (): ActionResult<ButtoningAssignment> => ({ ok: false, message: 'noop' }),
      onRecordQcInProcessLog: () => ({ ok: false, message: 'noop' }), onFeedback: noopFeedback,
    })
  );
  const btnPanelHtml = renderToStaticMarkup(
    React.createElement(ButtoningProcessPanel, {
      canWrite, spks: state.spks, spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs,
      workers: state.workers, sewingAssignments: state.sewingAssignments, buttoningAssignments: state.buttoningAssignments,
      onAssignButtoning: (): ActionResult<ButtoningAssignment> => ({ ok: false, message: 'noop' }), onFeedback: noopFeedback,
    })
  );
  const cuttingTabHtml = renderToStaticMarkup(
    React.createElement(TabMejaGelarCutting, {
      canWrite, currentUser: user, spks: state.spks, spkMotifs: state.spkMotifs, models: state.models,
      fabricMotifs: state.fabricMotifs, fabricRolls: state.fabricRolls, remnantPermakStocks: state.remnantPermakStocks,
      wasteLogs: state.wasteLogs, onFlagDefectiveRoll: (): ActionResult<FabricRoll> => ({ ok: false, message: 'noop' }),
      onSubmitGelarBatchInspection: () => ({ ok: false, message: 'noop' }),
      onSaveCuttingBreakdown: noopOk, onLogPermakManual: noopOk,
      onLogWasteMajun: (): ActionResult<WasteLog> => ({ ok: false, message: 'noop' }),
      onMarkWasteSold: noopOk, onFeedback: noopFeedback,
    })
  );
  const matrixHtml = renderToStaticMarkup(
    React.createElement(CuttingMatrixCard, {
      canWrite, activeSpk: spk, motifsInSpk, fabricMotifs: state.fabricMotifs,
      fabricRolls: state.fabricRolls, remnantPermakStocks: state.remnantPermakStocks,
      onSaveCuttingBreakdown: noopOk, onFeedback: noopFeedback,
    })
  );
  const qcSidebarHtml = renderToStaticMarkup(
    React.createElement(QcQueueSidebar, {
      canWrite, rows: inspectableRows, selectedId: inspectableRows[0]?.assignment.id, spks: state.spks,
      spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs, workers: state.workers,
      onSelect: () => undefined,
    })
  );
  const qcTabHtml = renderToStaticMarkup(
    React.createElement(TabFinalQcSortir, {
      canWrite, spks: state.spks, spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs,
      workers: state.workers, sewingAssignments: state.sewingAssignments, buttoningAssignments: state.buttoningAssignments,
      qcInspections: state.qcInspections, remnantPermakStocks: state.remnantPermakStocks,
      customerReturns: state.customerReturns, fgBatches: state.fgBatches,
      onRecordQcInspection: (): ActionResult<QcInspection> => ({ ok: false, message: 'noop' }),
      onResolveCustomerReturnQc: (_p: { returnId: string; finalGrade: GarmentGrade }) => noopOk(),
      onPrintThermalLabels: () => undefined, onFeedback: noopFeedback,
    })
  );
  const steamHtml = renderToStaticMarkup(
    React.createElement(TabSteamSerahTerima, {
      canWrite, spks: state.spks, spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs,
      qcInspections: state.qcInspections, steamEntries: state.steamEntries, fgBatches: state.fgBatches, fgUnits: state.fgUnits,
      onRecordSteamHandover: (): ActionResult<{ batch: FinishedGoodsBatch; units: FinishedGoodsUnit[] }> => ({
        ok: false, message: 'noop',
      }),
      onPrintThermalLabels: () => undefined, onFeedback: noopFeedback,
    })
  );
  return { bagiHtml, btnPanelHtml, cuttingTabHtml, matrixHtml, qcSidebarHtml, qcTabHtml, steamHtml };
}

describe('Visibilitas Berbasis Wewenang — Authorized Feature Preservation & Dynamic extraCapabilities', () => {
  it('Feature Preservation (b): admin_produksi, admin_gudang, koordinator_produksi, admin_inventory, owner & admin_finance retain 100% of authorized controls', () => {
    let state = createInitialAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const finance = state.users.find((u) => u.role === 'admin_finance')!;
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
    const inventory = state.users.find((u) => u.role === 'admin_inventory')!;

    state = applyRecordSteamHandover(state, produksi, {
      spkMotifId: 'spkm-001-polka', steamedPcs: 5, trackingMode: 'batch', sizeLabel: 'MIX', rackLocation: 'FG-A1',
    }).data!.next;

    const floor = renderFloorBundle(state, produksi);
    expect(floor.bagiHtml).toContain('Bagi Garapan Jahit');
    expect(floor.bagiHtml).toContain('Bagikan Garapan Jahit');
    expect(floor.bagiHtml).toContain(`Master Pekerja (${state.workers.length})`);
    expect(floor.bagiHtml).toContain('<form');
    expect(floor.bagiHtml).toContain('<input');
    expect(floor.btnPanelHtml).toContain('id="alora-buttoning-panel"');
    expect(floor.btnPanelHtml).toContain('Proses Kancing');
    expect(floor.btnPanelHtml).toContain('1 Operator Gabungan');
    expect(floor.btnPanelHtml).toContain('2 Operator (Lubang &amp; Pasang)');
    expect(floor.btnPanelHtml).toContain('Catat Proses Kancing');
    expect(floor.cuttingTabHtml).toContain('Catat Kain Cacat / Kembalikan Roll');
    expect(floor.cuttingTabHtml).toContain('Pilih SPK Meja Gelar');
    expect(floor.matrixHtml).toContain('+ Sisa Permak (m)');
    expect(floor.matrixHtml).toContain('<input');
    expect(floor.matrixHtml).toContain('Ubah / Koreksi');
    expect(floor.qcSidebarHtml).toContain('Pilih Garapan Penjahit');
    expect(floor.qcSidebarHtml).toContain('lg:col-span-5');
    expect(floor.qcSidebarHtml).toContain('<button');
    expect(floor.qcTabHtml).toContain('Sortir Grade A / B, Rework &amp; Reject');
    expect(floor.qcTabHtml).toContain('Simpan Hasil QC');
    expect(floor.qcTabHtml).toContain('<form');
    expect(floor.steamHtml).toContain('Terbitkan Label Hasil QC');
    expect(floor.steamHtml).toContain('Per-Batch (Karung / PO)');
    expect(floor.steamHtml).toContain('Per-Pcs (Polybag)');
    expect(floor.steamHtml).toContain('Terbitkan Label &amp; Antrean FG');

    const canWriteGudang = hasRoleCapability(gudang, 'admin_gudang');
    expect(canWriteGudang).toBe(true);
    const motifMap = new Map(state.fabricMotifs.map((m) => [m.id, m]));
    const scanInHtml = renderToStaticMarkup(
      React.createElement(FabricScanInPanel, {
        canWrite: canWriteGudang, rackTarget: 'RAK-A1', rackInputRef: { current: null },
        pendingScanInRolls: state.fabricRolls.filter((r) => r.status === 'pending_scan_in'),
        motifMap, onChangeRackTarget: () => undefined, onOpenScanIn: () => undefined,
      })
    );
    expect(scanInHtml).toContain('Scan Masuk Roll ke Rak');
    expect(scanInHtml).toContain('Lokasi Rak Tujuan');
    expect(scanInHtml).toContain('Scan Masuk ke Rak');
    expect(scanInHtml).toContain('<input');

    const karantinaHtml = renderToStaticMarkup(
      React.createElement(KarantinaMobileList, {
        rolls: state.fabricRolls.filter((r) => r.status === 'karantina_retur'),
        motifMap, canWrite: canWriteGudang, showFinancials: false, currentUser: gudang,
        selectedRollIds: [], lockedSupplier: null, onToggleRoll: () => undefined,
      })
    );
    expect(karantinaHtml).toContain('<label');
    expect(karantinaHtml).toContain('type="checkbox"');

    const fgHtml = renderToStaticMarkup(
      React.createElement(FgStockDesktopTable, {
        viewMode: 'scan_in', batches: state.fgBatches, fgUnits: state.fgUnits, pendingUnitCountByBatch: new Map(),
        spkMap: new Map(state.spks.map((s) => [s.id, s])), spkMotifMap: new Map(state.spkMotifs.map((sm) => [sm.id, sm])),
        modelMap: new Map(state.models.map((m) => [m.id, m])), motifMap, canWrite: canWriteGudang,
        onPrintBatch: () => undefined, onPrintUnits: () => undefined,
        onToggleInspect: () => undefined, onOpenScanIn: () => undefined,
      })
    );
    expect(fgHtml).toContain('Cetak QR &amp; Scan Masuk');
    expect(fgHtml).toContain('<span>Scan Masuk</span>');

    const canWriteSpk = hasRoleCapability(koord, 'koordinator_produksi');
    expect(canWriteSpk).toBe(true);
    const spkFormHtml = renderToStaticMarkup(
      React.createElement(CreateSpkFormCard, {
        canWrite: canWriteSpk, models: state.models, fabricTypes: state.fabricTypes,
        fabricMotifs: state.fabricMotifs, fabricRolls: state.fabricRolls,
        onOpenNewModelModal: () => undefined,
        onCreateSpk: (): ActionResult<ProductionSpk> => ({ ok: false, message: 'noop' }),
        onFeedback: noopFeedback,
      })
    );
    expect(spkFormHtml).toContain('<form');
    expect(spkFormHtml).toContain('Model Baru');
    expect(spkFormHtml).toContain('Terbitkan SPK');

    const catalogHtml = renderToStaticMarkup(
      React.createElement(ModelCatalogPanel, {
        canWrite: canWriteSpk, currentUser: koord, models: state.models,
        onAddNew: () => undefined, onEditModel: () => undefined,
      })
    );
    expect(catalogHtml).toContain('Tambah Model');
    expect(catalogHtml).not.toContain('Rp');

    const invHtml = renderToStaticMarkup(
      React.createElement(InventoryMasterTableCard, {
        items: state.inventoryItems, search: '', onChangeSearch: () => undefined, catFilter: 'ALL',
        onChangeCatFilter: () => undefined, criticalOnly: false, onChangeCriticalOnly: () => undefined,
        criticalCount: 1, canWrite: hasRoleCapability(inventory, 'admin_inventory'), showFinancials: false,
        currentUser: inventory, opnameFocus: false, onOpenModal: () => undefined,
      })
    );
    expect(invHtml).toContain('Masuk');
    expect(invHtml).toContain('Keluar');

    expect(ROLE_PERMISSIONS[owner.role].canEditTariffs).toBe(true);
    expect(ROLE_PERMISSIONS[finance.role].canEditTariffs).toBe(true);
    expect(ROLE_PERMISSIONS[owner.role].canManagePayroll).toBe(true);
    expect(ROLE_PERMISSIONS[finance.role].canManagePayroll).toBe(true);

    const m0 = state.models[0];
    const tariffHtml = renderToStaticMarkup(
      React.createElement(ModelTariffEditorPanel, {
        addingNew: false,
        draft: {
          id: m0.id, modelCode: m0.modelCode, modelName: m0.modelName, category: m0.category,
          closureType: m0.closureType, titikKancing: m0.titikKancing, sewingRateRp: m0.sewingRateRp,
          cmtRateRp: m0.cmtRateRp, lubangRatePerTitikRp: m0.lubangRatePerTitikRp,
          pasangRatePerTitikRp: m0.pasangRatePerTitikRp, sellingPriceEstimateRp: m0.sellingPriceEstimateRp,
        },
        onChangeDraft: () => undefined, onSaveClick: () => undefined, onCancel: () => undefined,
      })
    );
    expect(tariffHtml).toContain('Ubah Tarif:');
    expect(tariffHtml).toContain('<input');
  });

  it('Dynamic Delegation (c): granting & revoking extraCapabilities via applyAdminAndPayrollHelpers immediately toggles floor & warehouse forms while preserving Zero-Leak baseline', () => {
    const canonical = createInitialAloraState();
    const canonicalVal = calculateFactoryValuation({
      models: canonical.models, motifs: canonical.fabricMotifs, rolls: canonical.fabricRolls,
      spks: canonical.spks, spkMotifs: canonical.spkMotifs, qcInspections: canonical.qcInspections,
      fgBatches: canonical.fgBatches, outboundLogs: canonical.outboundLogs, customerReturns: canonical.customerReturns,
      inventoryItems: canonical.inventoryItems, inventoryTransactions: canonical.inventoryTransactions,
      pieceRateLedger: canonical.pieceRateLedger, wasteLogs: canonical.wasteLogs,
    });
    expect(getReconciledAssetDisplayBuckets(canonicalVal).totalFactoryAssetRp).toBe(18_074_200);
    expect(Math.abs(canonicalVal.conservationDriftExactRp)).toBeLessThan(1e-9);

    let state = canonical;
    const owner = state.users.find((u) => u.role === 'owner')!;
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;

    for (const target of [owner, koord]) {
      expect(hasRoleCapability(target, 'admin_produksi')).toBe(false);
      expect(renderFloorBundle(state, target).btnPanelHtml).toBe('');

      const grantRes = applyAdminAndPayrollHelpers(state, owner, {
        kind: 'update_user', userId: target.id, role: target.role, extraCapabilities: ['admin_produksi'], isActive: true,
      });
      expect(grantRes.ok).toBe(true);
      state = grantRes.data!.next;
      const delegated = state.users.find((u) => u.id === target.id)!;
      expect(hasRoleCapability(delegated, 'admin_produksi')).toBe(true);
      expect(getEffectiveAllowedTabs(delegated, true)).toContain('produksi_cutting_jahit');

      const grantedFloor = renderFloorBundle(state, delegated);
      expect(grantedFloor.bagiHtml).toContain('Bagi Garapan Jahit');
      expect(grantedFloor.bagiHtml).toContain('<form');
      expect(grantedFloor.btnPanelHtml).toContain('id="alora-buttoning-panel"');
      expect(grantedFloor.matrixHtml).toContain('+ Sisa Permak (m)');
      expect(grantedFloor.matrixHtml).toContain('<input');
      expect(grantedFloor.qcTabHtml).toContain('Sortir Grade A / B, Rework &amp; Reject');
      expect(grantedFloor.steamHtml).toContain('Terbitkan Label Hasil QC');

      state = applyAdminAndPayrollHelpers(state, owner, {
        kind: 'update_user', userId: target.id, role: target.role, extraCapabilities: [], isActive: true,
      }).data!.next;
      const revoked = state.users.find((u) => u.id === target.id)!;
      expect(hasRoleCapability(revoked, 'admin_produksi')).toBe(false);
      const revokedFloor = renderFloorBundle(state, revoked);
      expect(revokedFloor.bagiHtml).not.toContain('<form');
      expect(revokedFloor.btnPanelHtml).toBe('');
      expect(revokedFloor.matrixHtml).not.toContain('<input');
      expect(revokedFloor.qcTabHtml).not.toContain('<form');
      expect(revokedFloor.steamHtml).not.toContain('<form');
    }

    const motifMap = new Map(state.fabricMotifs.map((m) => [m.id, m]));
    const pendingRolls = state.fabricRolls.filter((r) => r.status === 'pending_scan_in');
    state = applyAdminAndPayrollHelpers(state, owner, {
      kind: 'update_user', userId: koord.id, role: koord.role, extraCapabilities: ['admin_gudang'], isActive: true,
    }).data!.next;
    const koordWithGudang = state.users.find((u) => u.id === koord.id)!;
    expect(hasRoleCapability(koordWithGudang, 'admin_gudang')).toBe(true);

    const grantedScanHtml = renderToStaticMarkup(
      React.createElement(FabricScanInPanel, {
        canWrite: hasRoleCapability(koordWithGudang, 'admin_gudang'), rackTarget: 'RAK-A1',
        rackInputRef: { current: null }, pendingScanInRolls: pendingRolls, motifMap,
        onChangeRackTarget: () => undefined, onOpenScanIn: () => undefined,
      })
    );
    expect(grantedScanHtml).toContain('Lokasi Rak Tujuan');
    expect(grantedScanHtml).toContain('Scan Masuk ke Rak');
    expect(grantedScanHtml).toContain('Contoh: BP-A1');

    state = applyAdminAndPayrollHelpers(state, owner, {
      kind: 'update_user', userId: koord.id, role: koord.role, extraCapabilities: [], isActive: true,
    }).data!.next;
    const koordRevoked = state.users.find((u) => u.id === koord.id)!;
    expect(hasRoleCapability(koordRevoked, 'admin_gudang')).toBe(false);
    const revokedScanHtml = renderToStaticMarkup(
      React.createElement(FabricScanInPanel, {
        canWrite: hasRoleCapability(koordRevoked, 'admin_gudang'), rackTarget: 'RAK-A1',
        rackInputRef: { current: null }, pendingScanInRolls: pendingRolls, motifMap,
        onChangeRackTarget: () => undefined, onOpenScanIn: () => undefined,
      })
    );
    expect(revokedScanHtml).not.toContain('Lokasi Rak Tujuan');
    expect(revokedScanHtml.replace(/<input type="search"[^>]*>/g, '')).not.toContain('<input');
  });
});
