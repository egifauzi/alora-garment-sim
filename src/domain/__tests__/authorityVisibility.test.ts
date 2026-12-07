import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { FgStockDesktopTable } from '../../features/gudang-jadi/FgStockDesktopTable';
import { KarantinaMobileList } from '../../features/gudang-kain/FabricReturMobileCards';
import { FabricScanInPanel } from '../../features/gudang-kain/FabricScanInPanel';
import { ButtoningProcessPanel } from '../../features/produksi-wip/ButtoningProcessPanel';
import { CuttingMatrixCard } from '../../features/produksi-wip/CuttingMatrixCard';
import { getUninspectedAssignmentPcs } from '../quotaGuards';
import { QcQueueSidebar } from '../../features/produksi-wip/QcQueueSidebar';
import { SewingAssignmentsCard } from '../../features/produksi-wip/SewingAssignmentsCard';
import { TabBagiGarapanKancing } from '../../features/produksi-wip/TabBagiGarapanKancing';
import { TabFinalQcSortir } from '../../features/produksi-wip/TabFinalQcSortir';
import { TabMejaGelarCutting } from '../../features/produksi-wip/TabMejaGelarCutting';
import { TabSteamSerahTerima } from '../../features/produksi-wip/TabSteamSerahTerima';
import { WasteMajunCard } from '../../features/produksi-wip/WasteMajunCard';
import { applyLogCustomerReturn } from '../../store/fgActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import type { ActionResult, FabricRoll, GarmentGrade, QcInspection, SewingAssignment, ButtoningAssignment, WasteLog, FinishedGoodsBatch, FinishedGoodsUnit } from '../../types';
import { hasRoleCapability } from '../../utils/formatters';

const noopOk = (): ActionResult => ({ ok: true, message: 'OK' });
const noopFeedback = (): void => undefined;

describe('Visibilitas Berbasis Wewenang — Unauthorized Roles See Zero Dummy/Disabled Input Containers', () => {
  it('P0#1 & P0#2: TabBagiGarapanKancing & ButtoningProcessPanel hide all forms/inputs for owner & koordinator_produksi while preserving Daftar Pekerja & monitoring tables', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;

    for (const reader of [owner, koord]) {
      const canWrite = hasRoleCapability(reader, 'admin_produksi');
      expect(canWrite).toBe(false);

      const btnHtml = renderToStaticMarkup(
        React.createElement(ButtoningProcessPanel, {
          canWrite,
          spks: seed.spks,
          spkMotifs: seed.spkMotifs,
          models: seed.models,
          fabricMotifs: seed.fabricMotifs,
          workers: seed.workers,
          sewingAssignments: seed.sewingAssignments,
          buttoningAssignments: seed.buttoningAssignments,
          onAssignButtoning: (): ActionResult<ButtoningAssignment> => ({ ok: false, message: 'blocked' }),
          onFeedback: noopFeedback,
        })
      );
      expect(btnHtml).toBe('');

      const tabHtml = renderToStaticMarkup(
        React.createElement(TabBagiGarapanKancing, {
          canWrite,
          spks: seed.spks,
          spkMotifs: seed.spkMotifs,
          models: seed.models,
          fabricMotifs: seed.fabricMotifs,
          workers: seed.workers,
          sewingAssignments: seed.sewingAssignments,
          buttoningAssignments: seed.buttoningAssignments,
          qcInProcessLogs: seed.qcInProcessLogs,
          qcInspections: seed.qcInspections,
          onOpenWorkerModal: () => undefined,
          onAssignSewing: (): ActionResult<SewingAssignment> => ({ ok: false, message: 'blocked' }),
          onTransferSewing: noopOk,
          onAssignButtoning: (): ActionResult<ButtoningAssignment> => ({ ok: false, message: 'blocked' }),
          onRecordQcInProcessLog: () => ({ ok: false, message: 'blocked' }),
          onFeedback: noopFeedback,
        })
      );

      expect(tabHtml).not.toContain('Bagi Garapan Jahit');
      expect(tabHtml).not.toContain('Bagikan Garapan Jahit');
      expect(tabHtml).not.toContain('>Proses Kancing</h3>');
      expect(tabHtml).not.toContain('id="alora-buttoning-panel"');
      expect(tabHtml).not.toContain('Catat Proses Kancing');
      expect(tabHtml).not.toContain('1 Operator Gabungan');
      expect(tabHtml).not.toContain('2 Operator');
      expect(tabHtml).not.toContain('<form');
      expect(tabHtml.replace(/<input type="search"[^>]*>/g, '')).not.toContain('<input');

      expect(tabHtml).toContain(`Daftar Pekerja (${seed.workers.length})`);
      expect(tabHtml).toContain('Garapan Penjahit Aktif');
      expect(tabHtml).toContain('Riwayat Proses Kancing');
    }

    const emptySewHtml = renderToStaticMarkup(
      React.createElement(SewingAssignmentsCard, {
        canWrite: false,
        spks: seed.spks,
        spkMotifs: seed.spkMotifs,
        fabricMotifs: seed.fabricMotifs,
        workers: seed.workers,
        sewingAssignments: [],
        qcInspections: [],
        onOpenTransfer: () => undefined,
      })
    );
    expect(emptySewHtml).toContain('Belum ada distribusi garapan jahit yang tercatat untuk SPK aktif.');
    expect(emptySewHtml).not.toContain('form Bagi Garapan');
  });

  it('P0#5, P0#6 & P1: TabMejaGelarCutting, CuttingMatrixCard & WasteMajunCard hide reject scan, <input>s, and + Sisa Permak (m) for monitoring roles', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const spk = seed.spks[0];
    const motifsInSpk = seed.spkMotifs.filter((sm) => sm.spkId === spk.id);

    for (const reader of [owner, koord]) {
      const canWrite = hasRoleCapability(reader, 'admin_produksi');
      expect(canWrite).toBe(false);

      const tabHtml = renderToStaticMarkup(
        React.createElement(TabMejaGelarCutting, {
          canWrite,
          currentUser: reader,
          spks: seed.spks,
          spkMotifs: seed.spkMotifs,
          models: seed.models,
          fabricMotifs: seed.fabricMotifs,
          fabricRolls: seed.fabricRolls,
          remnantPermakStocks: seed.remnantPermakStocks,
          wasteLogs: seed.wasteLogs,
          onFlagDefectiveRoll: (): ActionResult<FabricRoll> => ({ ok: false, message: 'blocked' }),
          onSaveCuttingBreakdown: noopOk,
          onLogPermakManual: noopOk,
          onLogWasteMajun: (): ActionResult<WasteLog> => ({ ok: false, message: 'blocked' }),
          onMarkWasteSold: noopOk,
          onFeedback: noopFeedback,
        })
      );
      expect(tabHtml).not.toContain('Scan Kain Reject / Cacat');
      expect(tabHtml).not.toContain('Retur Cacat');
      expect(tabHtml).toContain('Pilih SPK Meja Gelar');
      expect(tabHtml).toContain('ALR-R-000101');

      const matrixHtml = renderToStaticMarkup(
        React.createElement(CuttingMatrixCard, {
          canWrite,
          activeSpk: spk,
          motifsInSpk,
          fabricMotifs: seed.fabricMotifs,
          fabricRolls: seed.fabricRolls,
          remnantPermakStocks: seed.remnantPermakStocks,
          onSaveCuttingBreakdown: noopOk,
          onFeedback: noopFeedback,
        })
      );
      expect(matrixHtml).not.toContain('<input');
      expect(matrixHtml).not.toContain('<button');
      expect(matrixHtml).not.toContain('+ Sisa Permak (m)');
      expect(matrixHtml).not.toContain('Catat realisasi potong');
      expect(matrixHtml).toContain('Realisasi potong per ukuran dan motif untuk SPK terpilih.');
      expect(matrixHtml).toContain(`${motifsInSpk[0].totalCutPcs} Pcs`);
    }

    const emptyWasteHtml = renderToStaticMarkup(
      React.createElement(WasteMajunCard, {
        canWrite: false,
        currentUser: owner,
        spks: seed.spks,
        wasteLogs: [],
        onLogWasteMajun: (): ActionResult<WasteLog> => ({ ok: false, message: 'blocked' }),
        onMarkWasteSold: noopOk,
        onFeedback: noopFeedback,
      })
    );
    expect(emptyWasteHtml).toContain('Belum ada pencatatan sisa potongan kain (majun) dari lantai produksi.');
    expect(emptyWasteHtml).not.toContain('pada form di atas');
  });

  it('P0#3: TabFinalQcSortir & QcQueueSidebar hide Sortir form and render full-width non-button queue while keeping Grade B QR (PT-1) & CustomerReturnQcCard list', () => {
    let state = createInitialAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;

    const qcRes = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: 'sew-002', buttoningAssignmentId: 'btn-002', passedGradeAPcs: 28,
      reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 1, gradeBJahitPcs: 1,
    });
    expect(qcRes.ok).toBe(true);
    state = qcRes.data!.next;

    const retRes = applyLogCustomerReturn(state, gudang, {
      batchId: 'fgb-001', outboundId: 'out-001', qtyPcs: 2, reason: 'Kancing lepas saat pengiriman kurir',
    });
    expect(retRes.ok).toBe(true);
    state = retRes.data!.next;

    const inspectableRows = state.sewingAssignments.map((sa) => ({
      assignment: sa,
      uninspectedPcs: getUninspectedAssignmentPcs(sa, state.qcInspections),
    }));

    for (const reader of [owner, koord]) {
      const canWrite = hasRoleCapability(reader, 'admin_produksi');
      expect(canWrite).toBe(false);

      const sidebarHtml = renderToStaticMarkup(
        React.createElement(QcQueueSidebar, {
          canWrite,
          rows: inspectableRows,
          selectedId: inspectableRows[0]?.assignment.id,
          spks: state.spks,
          spkMotifs: state.spkMotifs,
          models: state.models,
          fabricMotifs: state.fabricMotifs,
          workers: state.workers,
          onSelect: () => undefined,
        })
      );
      expect(sidebarHtml).toContain('Antrean Garapan Menunggu Final QC');
      expect(sidebarHtml).toContain('lg:col-span-12');
      expect(sidebarHtml).not.toContain('lg:col-span-5');
      expect(sidebarHtml).not.toContain('<button');

      const canPrintFloorQr = canWrite || hasRoleCapability(reader, 'owner');
      const qcTabHtml = renderToStaticMarkup(
        React.createElement(TabFinalQcSortir, {
          canWrite,
          canPrintQr: canPrintFloorQr,
          spks: state.spks,
          spkMotifs: state.spkMotifs,
          models: state.models,
          fabricMotifs: state.fabricMotifs,
          workers: state.workers,
          sewingAssignments: state.sewingAssignments,
          buttoningAssignments: state.buttoningAssignments,
          qcInspections: state.qcInspections,
          remnantPermakStocks: state.remnantPermakStocks,
          customerReturns: state.customerReturns,
          fgBatches: state.fgBatches,
          onRecordQcInspection: (): ActionResult<QcInspection> => ({ ok: false, message: 'blocked' }),
          onResolveCustomerReturnQc: (_p: { returnId: string; finalGrade: GarmentGrade }) => noopOk(),
          onPrintThermalLabels: () => undefined,
          onFeedback: noopFeedback,
        })
      );
      expect(qcTabHtml).not.toContain('Sortir Grade A / B');
      expect(qcTabHtml).not.toContain('<form');
      expect(qcTabHtml.replace(/<input type="search"[^>]*>/g, '')).not.toContain('<input');
      expect(qcTabHtml).not.toContain('Layak Grade A');
      expect(qcTabHtml).not.toContain('Turun Grade B');
      if (canPrintFloorQr) expect(qcTabHtml).toContain('Cetak QR Grade B');
      else expect(qcTabHtml).not.toContain('Cetak QR Grade B');
      expect(qcTabHtml).toContain('Kancing lepas saat pengiriman kurir');
      expect(qcTabHtml).toContain('Riwayat Pemeriksaan QC');
    }
  });

  it('P0#4: TabSteamSerahTerima hides handover form & mode toggles, renders full-width non-button queue, and keeps SteamBatchHistoryCard QR untouched', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;

    for (const reader of [owner, koord]) {
      const canWrite = hasRoleCapability(reader, 'admin_produksi');
      expect(canWrite).toBe(false);

      const canPrintFloorQr = canWrite || hasRoleCapability(reader, 'owner');
      const steamHtml = renderToStaticMarkup(
        React.createElement(TabSteamSerahTerima, {
          canWrite,
          canPrintQr: canPrintFloorQr,
          spks: seed.spks,
          spkMotifs: seed.spkMotifs,
          models: seed.models,
          fabricMotifs: seed.fabricMotifs,
          qcInspections: seed.qcInspections,
          steamEntries: seed.steamEntries,
          fgBatches: seed.fgBatches,
          fgUnits: seed.fgUnits,
          onRecordSteamHandover: (): ActionResult<{ batch: FinishedGoodsBatch; units: FinishedGoodsUnit[] }> => ({
            ok: false, message: 'blocked',
          }),
          onPrintThermalLabels: () => undefined,
          onFeedback: noopFeedback,
        })
      );

      expect(steamHtml).not.toContain('>Serah Terima Gudang Jadi</h2>');
      expect(steamHtml).not.toContain('Serah Terima ke Gudang Jadi');
      expect(steamHtml).not.toContain('Per-Batch (Karung / PO)');
      expect(steamHtml).not.toContain('Per-Pcs (Polybag)');
      expect(steamHtml).not.toContain('<form');
      expect(steamHtml.replace(/<input type="search"[^>]*>/g, '')).not.toContain('<input');
      expect(steamHtml).toContain('Antrean Grade A Siap Uap');
      expect(steamHtml).toContain('lg:col-span-12');

      const historySplitIdx = steamHtml.indexOf('Batch Serah Terima Gudang Jadi');
      expect(historySplitIdx).toBeGreaterThan(0);
      const queueOnlyMarkup = steamHtml.slice(0, historySplitIdx);
      expect(queueOnlyMarkup).not.toContain('<button');

      const historyMarkup = steamHtml.slice(historySplitIdx);
      if (canPrintFloorQr) {
        expect(historyMarkup).toContain('Label QR');
        expect(historyMarkup).toContain('Cetak QR');
      } else {
        expect(historyMarkup).not.toContain('Label QR');
        expect(historyMarkup).not.toContain('Cetak QR');
      }
    }
  });

  it('P0#7 & P1: FabricScanInPanel, KarantinaMobileList & FgStockDesktopTable hide inputs/orphan labels for owner, admin_finance & koordinator_produksi', () => {
    let state = createInitialAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const finance = state.users.find((u) => u.role === 'admin_finance')!;
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;

    const steamRes = applyRecordSteamHandover(state, produksi, {
      spkMotifId: 'spkm-001-polka',
      steamedPcs: 5,
      trackingMode: 'batch',
      sizeLabel: 'MIX',
      rackLocation: 'FG-A1',
    });
    expect(steamRes.ok).toBe(true);
    state = steamRes.data!.next;

    const motifMap = new Map(state.fabricMotifs.map((m) => [m.id, m]));
    const spkMap = new Map(state.spks.map((s) => [s.id, s]));
    const spkMotifMap = new Map(state.spkMotifs.map((sm) => [sm.id, sm]));
    const modelMap = new Map(state.models.map((m) => [m.id, m]));
    const pendingRolls = state.fabricRolls.filter((r) => r.status === 'pending_scan_in');
    const karantinaRolls = state.fabricRolls.filter((r) => r.status === 'karantina_retur');
    expect(pendingRolls.length).toBeGreaterThan(0);
    expect(karantinaRolls.length).toBeGreaterThan(0);

    for (const reader of [owner, finance, koord]) {
      const canWrite = hasRoleCapability(reader, 'admin_gudang');
      expect(canWrite).toBe(false);

      const scanInHtml = renderToStaticMarkup(
        React.createElement(FabricScanInPanel, {
          canWrite,
          rackTarget: 'RAK-A1',
          rackInputRef: { current: null },
          pendingScanInRolls: pendingRolls,
          motifMap,
          onChangeRackTarget: () => undefined,
          onOpenScanIn: () => undefined,
        })
      );
      expect(scanInHtml).not.toContain('Lokasi Rak Tujuan');
      expect(scanInHtml).not.toContain('Scan Masuk ke Rak');
      expect(scanInHtml.replace(/<input type="search"[^>]*>/g, '')).not.toContain('<input');
      expect(
        scanInHtml.replace(/<label for="alora-search-[^"]*" class="sr-only">[^<]*<\/label>/g, '')
      ).not.toContain('<label');
      expect(scanInHtml).toContain('Antrean Roll Menunggu Scan Masuk');
      expect(scanInHtml).toContain(pendingRolls[0].qrCode);

      const karantinaHtml = renderToStaticMarkup(
        React.createElement(KarantinaMobileList, {
          rolls: karantinaRolls,
          motifMap,
          canWrite,
          showFinancials: reader.role === 'owner' || reader.role === 'admin_finance',
          currentUser: reader,
          selectedRollIds: [],
          lockedSupplier: null,
          onToggleRoll: () => undefined,
        })
      );
      expect(karantinaHtml).not.toContain('<label');
      expect(karantinaHtml).not.toContain('<input');
      expect(karantinaHtml).toContain(karantinaRolls[0].qrCode);

      const canPrintFgQr = canWrite || hasRoleCapability(reader, 'owner');
      const fgDesktopHtml = renderToStaticMarkup(
        React.createElement(FgStockDesktopTable, {
          viewMode: 'scan_in', batches: state.fgBatches, fgUnits: state.fgUnits, pendingUnitCountByBatch: new Map(),
          spkMap, spkMotifMap, modelMap, motifMap, canWrite, canPrintQr: canPrintFgQr,
          onPrintBatch: () => undefined, onPrintUnits: () => undefined, onToggleInspect: () => undefined, onOpenScanIn: () => undefined,
        })
      );
      expect(fgDesktopHtml).not.toContain('Label QR &amp; Scan Masuk');
      expect(fgDesktopHtml).not.toContain('<span>Scan Masuk</span>');
      if (canPrintFgQr) {
        expect(fgDesktopHtml).toContain('Label QR &amp; Rincian');
        expect(fgDesktopHtml).toContain('Cetak QR');
      } else {
        expect(fgDesktopHtml).toContain('Rincian Unit');
        expect(fgDesktopHtml).not.toContain('Cetak QR');
      }
    }
  });
});
