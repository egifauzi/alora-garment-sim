import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { CreateSpkFormCard } from '../../features/spk-koordinator/CreateSpkFormCard';
import {
  PhysicalModelModal,
  resolvePhysicalModelFocusSelector,
} from '../../features/spk-koordinator/PhysicalModelModal';
import { SpkKoordinatorPage } from '../../features/spk-koordinator/SpkKoordinatorPage';
import { SpkMonitoringDesktopCards } from '../../features/spk-koordinator/SpkMonitoringDesktopCards';
import { SpkMonitoringTable } from '../../features/spk-koordinator/SpkMonitoringTable';
import { buildSpkMonitoringRows } from '../../features/spk-koordinator/spkMetricsHelper';
import { ButtoningTrackingTable } from '../../features/produksi-wip/ButtoningTrackingTable';
import { MasterPekerjaModal } from '../../features/produksi-wip/MasterPekerjaModal';
import {
  ProduksiWipPage,
  resolveButtoningAnchorElement,
} from '../../features/produksi-wip/ProduksiWipPage';
import { QcInProcessFormModal } from '../../features/produksi-wip/QcInProcessFormModal';
import { sortQcQueueRows } from '../../features/produksi-wip/QcQueueSidebar';
import {
  sortSteamQueueRows,
  type MotifSteamQueueRow,
} from '../../features/produksi-wip/SteamReadyQueueSidebar';
import { TabBagiGarapanKancing } from '../../features/produksi-wip/TabBagiGarapanKancing';
import { TabFinalQcSortir } from '../../features/produksi-wip/TabFinalQcSortir';
import { TabMejaGelarCutting } from '../../features/produksi-wip/TabMejaGelarCutting';
import { TabSteamSerahTerima } from '../../features/produksi-wip/TabSteamSerahTerima';
import { WasteMajunCard } from '../../features/produksi-wip/WasteMajunCard';
import { buildSpkThumbnailOptions } from '../../features/produksi-wip/produksiListHelpers';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type {
  ActionResult,
  ButtoningAssignment,
  FabricRoll,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  GarmentGrade,
  QcInspection,
  SewingAssignment,
  UserProfile,
  WasteLog,
} from '../../types';

const STORAGE_KEY = 'alora_garment_sim_v1';
const SESSION_STORAGE_KEY = 'alora_garment_user_v1';
const noopOk = (): ActionResult => ({ ok: true, message: 'OK' });
const noopFeedback = (): void => undefined;

function renderWithStoreUser(dataset: AloraDataset, user: UserProfile, element: React.ReactElement): string {
  const mem = new Map<string, string>([
    [STORAGE_KEY, JSON.stringify(dataset)],
    [SESSION_STORAGE_KEY, user.id],
  ]);
  const fakeStorage = {
    get length() { return mem.size; },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => { mem.clear(); },
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage, sessionStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, element));
}

function extractTriggerMarkup(html: string, marker: string): string {
  const idx = html.indexOf(marker);
  if (idx < 0) return '';
  const start = html.lastIndexOf('<button', idx);
  const end = html.indexOf('</button>', idx);
  return start >= 0 && end >= 0 ? html.slice(start, end + 9) : '';
}

describe('Wave 2 Pattern Sweep — spk-koordinator & produksi-wip (Family A + B + C)', () => {
  it('1. S01 + S02 + R16 #14: SpkKoordinatorPage keeps persistent toggle button, keeps AloraSubTabBar above CreateSpkFormCard on buat_spk, and includes Tutup Form control', () => {
    const kaya = createRichDemoAloraState();
    const koord = kaya.users.find((u) => u.role === 'koordinator_produksi')!;

    const listHtml = renderWithStoreUser(kaya, koord, React.createElement(SpkKoordinatorPage));
    expect(listHtml).toContain('aria-controls="alora-create-spk-panel"');
    expect(listHtml).toContain('aria-expanded="false"');
    expect(listHtml).toContain('Buat SPK Baru');
    expect(listHtml).toContain('scroll-mt-28');

    const buatHtml = renderWithStoreUser(
      kaya, koord, React.createElement(SpkKoordinatorPage, { initialSubTab: 'buat_spk' }),
    );
    expect(buatHtml).toContain('Tutup Form SPK');
    expect(buatHtml).toContain('aria-controls="alora-create-spk-panel"');
    expect(buatHtml).toContain('aria-expanded="true"');
    expect(buatHtml).toContain('id="alora-create-spk-panel"');
    expect(buatHtml).toContain('Buat SPK Baru — Cutting Multi-Motif');
    expect(buatHtml).toContain('Tutup Form');
    expect(buatHtml).not.toContain('order-first');

    const minStockIdx = buatHtml.indexOf('Peringatan Stok Minimum');
    const kpiIdx = buatHtml.indexOf('SPK Aktif');
    const subTabIdx = buatHtml.indexOf('alora-subtab-shell');
    const formIdx = buatHtml.indexOf('id="alora-create-spk-panel"');
    expect(minStockIdx).toBeGreaterThan(-1);
    expect(kpiIdx).toBeGreaterThan(minStockIdx);
    expect(subTabIdx).toBeGreaterThan(kpiIdx);
    expect(formIdx).toBeGreaterThan(subTabIdx);

    const cardHtml = renderToStaticMarkup(
      React.createElement(CreateSpkFormCard, {
        canWrite: true, models: kaya.models, fabricTypes: kaya.fabricTypes,
        fabricMotifs: kaya.fabricMotifs, fabricRolls: kaya.fabricRolls,
        onOpenNewModelModal: () => undefined, onCancel: () => undefined,
        onCreateSpk: () => ({ ok: false, message: 'noop' }), onFeedback: noopFeedback,
      }),
    );
    expect(cardHtml).toContain('Buat SPK Baru — Cutting Multi-Motif');
    expect(cardHtml).toContain('>Tutup Form</button>');
  });

  it('2. S02 + DEFECT-C6c: PhysicalModelModal exposes #modelCode / #modelName focus targets and collapsed SPK headers render motif swatch stack + fallbackSrc', () => {
    const seed = createInitialAloraState();
    const createModalHtml = renderToStaticMarkup(
      React.createElement(PhysicalModelModal, {
        open: true, canWrite: true, models: seed.models, initialEditModel: null,
        onUpsertModel: () => ({ ok: false, message: 'noop' }), onClose: () => undefined,
      }),
    );
    expect(createModalHtml).toContain('id="modelCode"');
    expect(createModalHtml).toContain('id="modelName"');
    expect(resolvePhysicalModelFocusSelector(null)).toBe('#modelCode');
    expect(resolvePhysicalModelFocusSelector(seed.models[0])).toBe('#modelName');

    const modelsNoSample = seed.models.map((m) => ({ ...m, samplePhotoUrl: '' }));
    const mobileAndDesktopHtml = renderToStaticMarkup(
      React.createElement(SpkMonitoringTable, {
        spks: [...seed.spks].reverse(), spkMotifs: seed.spkMotifs, models: modelsNoSample,
        fabricMotifs: seed.fabricMotifs, fabricRolls: seed.fabricRolls, sewingAssignments: seed.sewingAssignments,
        buttoningAssignments: seed.buttoningAssignments, qcInspections: seed.qcInspections,
        steamEntries: seed.steamEntries, fgBatches: seed.fgBatches,
      }),
    );
    const mobileCollapsedCard = mobileAndDesktopHtml.slice(
      mobileAndDesktopHtml.indexOf('data-spk-card="SPK-2612-001"'),
      mobileAndDesktopHtml.indexOf('hidden overflow-x-auto'),
    );
    expect(mobileCollapsedCard).toContain('aria-expanded="false"');
    expect(mobileCollapsedCard).toContain('data-motif-stack="2"');
    expect(mobileCollapsedCard).toContain('<img');

    const rows = buildSpkMonitoringRows({
      spks: seed.spks, spkMotifs: seed.spkMotifs, models: modelsNoSample, fabricMotifs: seed.fabricMotifs,
      fabricRolls: seed.fabricRolls, sewingAssignments: seed.sewingAssignments,
      buttoningAssignments: seed.buttoningAssignments, qcInspections: seed.qcInspections,
      steamEntries: seed.steamEntries, fgBatches: seed.fgBatches,
    });
    const desktopCollapsedHtml = renderToStaticMarkup(
      React.createElement(SpkMonitoringDesktopCards, {
        rows, expandedSpkIds: Object.fromEntries(seed.spks.map((s) => [s.id, false])), onToggleSpk: () => undefined,
      }),
    );
    expect(desktopCollapsedHtml).toContain('aria-expanded="false"');
    expect(desktopCollapsedHtml).toContain('data-motif-stack="2"');
    expect(desktopCollapsedHtml).toContain('<img');
  });

  it('3. S04 + S19 + TL-05.3: ButtoningTrackingTable exposes #alora-buttoning-tracking fallback and TabBagiGarapanKancing renders role-aware buttoning jump', () => {
    const seed = createInitialAloraState();
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const produksi = seed.users.find((u) => u.role === 'admin_produksi')!;

    const trackingHtml = renderToStaticMarkup(
      React.createElement(ButtoningTrackingTable, {
        canWrite: false, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
        fabricMotifs: seed.fabricMotifs, workers: seed.workers,
        buttoningAssignments: seed.buttoningAssignments, qcInspections: seed.qcInspections,
      }),
    );
    expect(trackingHtml).toContain('id="alora-buttoning-tracking"');

    const panelNode = { id: 'alora-buttoning-panel' } as unknown as HTMLElement;
    const trackingNode = { id: 'alora-buttoning-tracking' } as unknown as HTMLElement;
    expect(
      resolveButtoningAnchorElement({ getElementById: (id: string) => (id === 'alora-buttoning-panel' ? panelNode : trackingNode) }),
    ).toBe(panelNode);
    expect(
      resolveButtoningAnchorElement({ getElementById: (id: string) => (id === 'alora-buttoning-tracking' ? trackingNode : null) }),
    ).toBe(trackingNode);

    const baseBagiProps = {
      spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models, fabricMotifs: seed.fabricMotifs,
      workers: seed.workers, sewingAssignments: seed.sewingAssignments, buttoningAssignments: seed.buttoningAssignments,
      qcInProcessLogs: seed.qcInProcessLogs, qcInspections: seed.qcInspections, onOpenWorkerModal: () => undefined,
      onAssignSewing: (): ActionResult<SewingAssignment> => ({ ok: false, message: 'noop' }),
      onTransferSewing: noopOk,
      onAssignButtoning: (): ActionResult<ButtoningAssignment> => ({ ok: false, message: 'noop' }),
      onRecordQcInProcessLog: () => ({ ok: false, message: 'noop' }), onFeedback: noopFeedback,
    };
    const writeBagiHtml = renderToStaticMarkup(React.createElement(TabBagiGarapanKancing, { ...baseBagiProps, canWrite: true }));
    expect(writeBagiHtml).toContain('Ke Proses Kancing');

    const readBagiHtml = renderToStaticMarkup(React.createElement(TabBagiGarapanKancing, { ...baseBagiProps, canWrite: false }));
    expect(readBagiHtml).toContain('Ke Pantauan Kancing');
    expect(readBagiHtml).not.toContain('Ke Proses Kancing');

    const pageReadHtml = renderWithStoreUser(seed, koord, React.createElement(ProduksiWipPage, { initialSubTab: 'sewing_button' }));
    expect(pageReadHtml).toContain('id="alora-buttoning-tracking"');
    expect(pageReadHtml).toContain('scroll-mt-28');

    const pageWriteHtml = renderWithStoreUser(seed, produksi, React.createElement(ProduksiWipPage, { initialSubTab: 'sewing_button' }));
    expect(pageWriteHtml).toContain('id="alora-buttoning-panel"');
    expect(pageWriteHtml).toContain('id="alora-buttoning-tracking"');
  });

  it('4. S03 + ENH-B5 + DEFECT-C4: TabMejaGelarCutting places CuttingMatrixCard above CuttingSpkRollsCard, falls back SPK picker to motif photo, and renders WasteMajunCard thumbnails', () => {
    const seed = createInitialAloraState();
    const produksi = seed.users.find((u) => u.role === 'admin_produksi')!;
    const modelsNoPhoto = seed.models.map((m) => ({ ...m, samplePhotoUrl: '' }));

    const opts = buildSpkThumbnailOptions({
      spks: seed.spks, models: modelsNoPhoto, spkMotifs: seed.spkMotifs,
      fabricMotifs: seed.fabricMotifs, emptyLabel: '-- Pilih SPK --',
    });
    expect(opts[1]?.thumbnailSrc).toBeTruthy();

    const cuttingHtml = renderToStaticMarkup(
      React.createElement(TabMejaGelarCutting, {
        canWrite: true, currentUser: produksi, spks: seed.spks, spkMotifs: seed.spkMotifs,
        models: modelsNoPhoto, fabricMotifs: seed.fabricMotifs, fabricRolls: seed.fabricRolls,
        remnantPermakStocks: seed.remnantPermakStocks, wasteLogs: seed.wasteLogs,
        onFlagDefectiveRoll: (): ActionResult<FabricRoll> => ({ ok: false, message: 'noop' }),
        onSaveCuttingBreakdown: noopOk, onLogPermakManual: noopOk,
        onLogWasteMajun: (): ActionResult<WasteLog> => ({ ok: false, message: 'noop' }),
        onMarkWasteSold: noopOk, onFeedback: noopFeedback,
      }),
    );
    expect(cuttingHtml).not.toContain('order-first');
    expect(cuttingHtml).toContain('Matriks Cutting');
    expect(cuttingHtml).toContain('Roll SPK');
    expect(cuttingHtml).toContain('Permak &amp; Majun');
    expect(extractTriggerMarkup(cuttingHtml, 'aria-label="Pilih SPK Meja Gelar"')).toContain('<img');
    expect(cuttingHtml.indexOf('id="alora-cutting-matrix"')).toBeGreaterThan(-1);
    expect(cuttingHtml.indexOf('id="alora-cutting-rolls"')).toBeGreaterThan(
      cuttingHtml.indexOf('id="alora-cutting-matrix"'),
    );

    const mixedWaste: WasteLog[] = [
      ...seed.wasteLogs,
      { id: 'wst-unlinked', weightKg: 1.8, status: 'stored', soldAmountRp: 0, buyerNotes: 'Sapu Lantai Umum', createdAt: '2026-12-06T09:00:00+07:00' },
    ];
    const wasteHtml = renderToStaticMarkup(
      React.createElement(WasteMajunCard, {
        canWrite: true, currentUser: produksi, spks: seed.spks, models: seed.models,
        spkMotifs: seed.spkMotifs, fabricMotifs: seed.fabricMotifs, wasteLogs: mixedWaste,
        onLogWasteMajun: (): ActionResult<WasteLog> => ({ ok: false, message: 'noop' }),
        onMarkWasteSold: noopOk, onFeedback: noopFeedback,
      }),
    );
    const desktopSplit = wasteHtml.indexOf('hidden md:block');
    const mobileWaste = wasteHtml.slice(wasteHtml.indexOf('md:hidden'), desktopSplit);
    const desktopWaste = wasteHtml.slice(desktopSplit);
    expect(mobileWaste).toContain('<img');
    expect(mobileWaste).toContain('>MJN<');
    expect(desktopWaste).toContain('<img');
    expect(desktopWaste).toContain('>MJN<');
  });

  it('5. S05 + DEFECT-B1 + S06 + S07: MasterPekerjaModal edit state, QcInProcessFormModal assignment thumbnails, and QC/Steam queue active-first sorting + jump controls', () => {
    const seed = createInitialAloraState();

    const workerEditHtml = renderToStaticMarkup(
      React.createElement(MasterPekerjaModal, {
        open: true, canWrite: true, workers: seed.workers, initialEditingWorkerId: seed.workers[0].id,
        onUpsertWorker: () => ({ ok: false, message: 'noop' }), onFeedback: noopFeedback, onClose: () => undefined,
      }),
    );
    expect(workerEditHtml).toContain(`Ubah Pekerja: ${seed.workers[0].fullName}`);
    expect(workerEditHtml).toContain('Batal Edit');
    expect(workerEditHtml).toContain('id="worker-full-name"');

    const qcipHtml = renderToStaticMarkup(
      React.createElement(QcInProcessFormModal, {
        open: true, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
        fabricMotifs: seed.fabricMotifs, workers: seed.workers, sewingAssignments: seed.sewingAssignments,
        onRecordQcInProcessLog: () => ({ ok: false, message: 'noop' }), onFeedback: noopFeedback, onClose: () => undefined,
      }),
    );
    const assignTrigger = extractTriggerMarkup(qcipHtml, 'id="qcip-assignment"');
    expect(assignTrigger).toContain('<img');
    expect(assignTrigger).toContain('width="24"');

    const unsortedQc = [
      { assignment: { ...seed.sewingAssignments[0], id: 'sa-done' }, uninspectedPcs: 0 },
      { assignment: { ...seed.sewingAssignments[1], id: 'sa-active' }, uninspectedPcs: 18 },
    ];
    expect(sortQcQueueRows(unsortedQc).map((r) => r.assignment.id)).toEqual(['sa-active', 'sa-done']);

    const qcTabHtml = renderToStaticMarkup(
      React.createElement(TabFinalQcSortir, {
        canWrite: true, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models, fabricMotifs: seed.fabricMotifs,
        workers: [
          { ...seed.workers[0], id: 'w-done', fullName: 'Penjahit Selesai Nol' },
          { ...seed.workers[1], id: 'w-active', fullName: 'Penjahit Aktif Delapanbelas' },
        ],
        sewingAssignments: [
          { ...seed.sewingAssignments[0], id: 'sa-done', workerId: 'w-done', assignedPcs: 10, returnedUnsewnPcs: 0 },
          { ...seed.sewingAssignments[0], id: 'sa-active', workerId: 'w-active', assignedPcs: 18, returnedUnsewnPcs: 0 },
        ],
        buttoningAssignments: seed.buttoningAssignments,
        qcInspections: [{
          id: 'qci-done', spkId: seed.sewingAssignments[0].spkId, spkMotifId: seed.sewingAssignments[0].spkMotifId,
          sewingAssignmentId: 'sa-done', passedGradeAPcs: 10, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
          gradeBKainPcs: 0, gradeBJahitPcs: 0, inspectedAt: '2026-12-06T08:00:00+07:00',
        }],
        remnantPermakStocks: seed.remnantPermakStocks, customerReturns: [], fgBatches: [],
        onRecordQcInspection: (): ActionResult<QcInspection> => ({ ok: false, message: 'noop' }),
        onResolveCustomerReturnQc: (_p: { returnId: string; finalGrade: GarmentGrade }) => noopOk(),
        onPrintThermalLabels: () => undefined, onFeedback: noopFeedback,
      }),
    );
    expect(qcTabHtml).not.toContain('order-first');
    expect(qcTabHtml).toContain('Ke Form Input QC');
    expect(qcTabHtml).toContain('id="alora-qc-form"');
    expect(qcTabHtml.indexOf('Penjahit Aktif Delapanbelas')).toBeLessThan(qcTabHtml.indexOf('Penjahit Selesai Nol'));
    expect(qcTabHtml.indexOf('Pilih Garapan Penjahit')).toBeLessThan(qcTabHtml.indexOf('id="alora-qc-form"'));

    const unsortedSteam: MotifSteamQueueRow[] = [
      { spkMotif: { ...seed.spkMotifs[0], id: 'sm-0' }, passedA: 10, steamed: 10, available: 0 },
      { spkMotif: { ...seed.spkMotifs[1], id: 'sm-7' }, passedA: 12, steamed: 5, available: 7 },
    ];
    expect(sortSteamQueueRows(unsortedSteam).map((r) => r.spkMotif.id)).toEqual(['sm-7', 'sm-0']);

    const steamHtml = renderToStaticMarkup(
      React.createElement(TabSteamSerahTerima, {
        canWrite: true, spks: seed.spks, spkMotifs: seed.spkMotifs.slice(0, 2), models: seed.models, fabricMotifs: seed.fabricMotifs,
        qcInspections: [
          { id: 'q1', spkId: seed.spkMotifs[0].spkId, spkMotifId: seed.spkMotifs[0].id, sewingAssignmentId: 'sa-1', passedGradeAPcs: 10, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, inspectedAt: '2026-12-06T08:00:00+07:00' },
          { id: 'q2', spkId: seed.spkMotifs[1].spkId, spkMotifId: seed.spkMotifs[1].id, sewingAssignmentId: 'sa-2', passedGradeAPcs: 12, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, inspectedAt: '2026-12-06T08:00:00+07:00' },
        ],
        steamEntries: [
          { id: 'st1', spkId: seed.spkMotifs[0].spkId, spkMotifId: seed.spkMotifs[0].id, steamedGradeAPcs: 10, handedToFg: true, steamedAt: '2026-12-06T09:00:00+07:00' },
        ],
        fgBatches: [], fgUnits: [],
        onRecordSteamHandover: (): ActionResult<{ batch: FinishedGoodsBatch; units: FinishedGoodsUnit[] }> => ({ ok: false, message: 'noop' }),
        onPrintThermalLabels: () => undefined, onFeedback: noopFeedback,
      }),
    );
    expect(steamHtml).not.toContain('order-first');
    expect(steamHtml).toContain('Ke Form Label QC');
    expect(steamHtml).toContain('id="alora-steam-form"');
    expect(steamHtml.indexOf('Belum Label: 12')).toBeLessThan(steamHtml.indexOf('Belum Label: 0'));
    expect(steamHtml.indexOf('Antrean Label Hasil QC')).toBeLessThan(steamHtml.indexOf('id="alora-steam-form"'));
  });
});
