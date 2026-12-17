import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { ButtoningTrackingTable } from '../../features/produksi-wip/ButtoningTrackingTable';
import { CustomerReturnQcCard } from '../../features/produksi-wip/CustomerReturnQcCard';
import { GradeBBatchPrintCard } from '../../features/produksi-wip/GradeBBatchPrintCard';
import { MasterPekerjaModal } from '../../features/produksi-wip/MasterPekerjaModal';
import { PermakStockCard } from '../../features/produksi-wip/PermakStockCard';
import { QcInProcessSamplingCard } from '../../features/produksi-wip/QcInProcessSamplingCard';
import { QcInspectionHistoryTable, QcQueueSidebar } from '../../features/produksi-wip/QcQueueSidebar';
import { SewingAssignmentsCard } from '../../features/produksi-wip/SewingAssignmentsCard';
import { SteamBatchHistoryCard } from '../../features/produksi-wip/SteamBatchHistoryCard';
import { TabMejaGelarCutting } from '../../features/produksi-wip/TabMejaGelarCutting';
import { TabSteamSerahTerima } from '../../features/produksi-wip/TabSteamSerahTerima';
import { WasteMajunCard } from '../../features/produksi-wip/WasteMajunCard';
import {
  PRODUKSI_LIST_PAGE_STEP,
  buildSpkThumbnailOptions,
  reduceProduksiListState,
} from '../../features/produksi-wip/produksiListHelpers';
import { AloraSelect } from '../../components/shared';
import type {
  ActionResult,
  ButtoningAssignment,
  CustomerReturn,
  FabricMotif,
  FabricRoll,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  QcInProcessLog,
  QcInspection,
  SewingAssignment,
  SpkMotifItem,
  WasteLog,
  Worker,
} from '../../types';

const noopOk = (): ActionResult => ({ ok: true, message: 'OK' });
const noopFeedback = (): void => undefined;

function extractComboboxMarkup(html: string, ariaLabel: string): string {
  const idx = html.indexOf(`aria-label="${ariaLabel}"`);
  if (idx < 0) return '';
  const start = html.lastIndexOf('<button', idx);
  const end = html.indexOf('</button>', idx);
  return start >= 0 && end >= 0 ? html.slice(start, end + 9) : '';
}

function assertPinnedSearchAndScrollOrder(html: string, scrollClass: string, expectStickyThead: boolean): void {
  const searchIdx = html.indexOf('type="search"');
  const scrollIdx = html.indexOf(scrollClass);
  const loadMoreIdx = html.indexOf('Muat lebih banyak (+');
  expect(searchIdx).toBeGreaterThan(-1);
  expect(scrollIdx).toBeGreaterThan(searchIdx);
  expect(loadMoreIdx).toBeGreaterThan(scrollIdx);
  if (expectStickyThead) expect(html).toContain('sticky top-0 z-10 bg-alora-navy');
}

describe('Sepaket Produksi & QC Slice — B1 Thumbnails, B2 Search + 25/+25 Cap, B3 Mobile Caps & Group A', () => {
  it('1. B1: renders 24x24 trigger thumbnails & CSS monogram fallback on all 3 SPK AloraSelect pickers (TabMejaGelarCutting, PermakStockCard, WasteMajunCard)', () => {
    const seed = createInitialAloraState();
    const produksi = seed.users.find((u) => u.role === 'admin_produksi')!;
    const spk0 = seed.spks[0];
    const baseCuttingProps = {
      canWrite: true, currentUser: produksi, spks: seed.spks, spkMotifs: seed.spkMotifs,
      models: seed.models, fabricMotifs: seed.fabricMotifs, fabricRolls: seed.fabricRolls,
      remnantPermakStocks: seed.remnantPermakStocks, wasteLogs: seed.wasteLogs,
      onFlagDefectiveRoll: (): ActionResult<FabricRoll> => ({ ok: false, message: 'noop' }),
      onSaveCuttingBreakdown: noopOk, onLogPermakManual: noopOk,
      onLogWasteMajun: (): ActionResult<WasteLog> => ({ ok: false, message: 'noop' }),
      onMarkWasteSold: noopOk, onFeedback: noopFeedback,
    };

    const cuttingHtml = renderToStaticMarkup(React.createElement(TabMejaGelarCutting, baseCuttingProps));
    const cuttingSpkBtn = extractComboboxMarkup(cuttingHtml, 'Pilih SPK Meja Gelar');
    expect(cuttingSpkBtn).toContain('<img');
    expect(cuttingSpkBtn).toContain('h-6 w-6');
    const openSpkOptionsHtml = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: spk0.id, defaultOpen: true, showSelectedThumbnail: true, onChange: () => undefined,
        options: buildSpkThumbnailOptions({ spks: seed.spks, models: seed.models, emptyLabel: '-- Pilih SPK --' }),
      }),
    );
    expect(openSpkOptionsHtml).toContain('h-10 w-10');
    expect(openSpkOptionsHtml).toContain('width="28"');

    const modelsNoPhoto = seed.models.map((m) => ({ ...m, samplePhotoUrl: '' }));
    const cuttingFallbackHtml = renderToStaticMarkup(
      React.createElement(TabMejaGelarCutting, {
        ...baseCuttingProps,
        models: modelsNoPhoto,
        fabricMotifs: seed.fabricMotifs.map((f) => ({ ...f, photoUrl: '' })),
      }),
    );
    const cuttingFallbackBtn = extractComboboxMarkup(cuttingFallbackHtml, 'Pilih SPK Meja Gelar');
    expect(cuttingFallbackBtn).not.toContain('<img');
    expect(cuttingFallbackBtn).toContain('data-swatch-fallback="true"');

    const permakHtml = renderToStaticMarkup(
      React.createElement(PermakStockCard, {
        canWrite: true, spks: seed.spks, models: seed.models, fabricMotifs: seed.fabricMotifs,
        remnantPermakStocks: seed.remnantPermakStocks, defaultModalOpen: true, initialSpkId: spk0.id,
        onLogPermakManual: noopOk, onFeedback: noopFeedback,
      } as React.ComponentProps<typeof PermakStockCard>),
    );
    const permakSpkBtn = extractComboboxMarkup(permakHtml, 'SPK Opsional Cadangan Permak');
    expect(permakSpkBtn).toContain('<img');
    expect(permakSpkBtn).toContain('h-6 w-6');

    const wasteHtml = renderToStaticMarkup(
      React.createElement(WasteMajunCard, {
        canWrite: true, currentUser: produksi, spks: seed.spks, models: seed.models, wasteLogs: seed.wasteLogs,
        initialWasteSpkId: spk0.id, onLogWasteMajun: (): ActionResult<WasteLog> => ({ ok: false, message: 'noop' }),
        onMarkWasteSold: noopOk, onFeedback: noopFeedback,
      } as React.ComponentProps<typeof WasteMajunCard>),
    );
    const wasteSpkBtn = extractComboboxMarkup(wasteHtml, 'Pilih SPK untuk waste');
    expect(wasteSpkBtn).toContain('<img');
    expect(wasteSpkBtn).toContain('h-6 w-6');
  });

  it('2. B3 Mobile Violations #1 & #2: caps TabMejaGelarCutting spkRolls & PermakStockCard motifs with max-h-64 overflow-y-auto lg:max-h-80, sticky thead, search, and 25/+25 load-more', () => {
    const seed = createInitialAloraState();
    const produksi = seed.users.find((u) => u.role === 'admin_produksi')!;
    const spk0 = seed.spks[0];
    const bulkRolls: FabricRoll[] = Array.from({ length: 30 }, (_, idx) => ({
      ...seed.fabricRolls[0], id: `roll-b-${idx + 1}`,
      qrCode: `ALR-RBULK-${String(idx + 1).padStart(3, '0')}`, rollNumber: idx + 1, spkId: spk0.id, status: 'issued_to_cutting',
    }));
    const cuttingProps = {
      canWrite: true, currentUser: produksi, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
      fabricMotifs: seed.fabricMotifs, fabricRolls: bulkRolls, remnantPermakStocks: seed.remnantPermakStocks, wasteLogs: seed.wasteLogs,
      onFlagDefectiveRoll: (): ActionResult<FabricRoll> => ({ ok: false, message: 'noop' }),
      onSaveCuttingBreakdown: noopOk, onLogPermakManual: noopOk,
      onLogWasteMajun: (): ActionResult<WasteLog> => ({ ok: false, message: 'noop' }),
      onMarkWasteSold: noopOk, onFeedback: noopFeedback,
    };

    const cuttingHtml = renderToStaticMarkup(React.createElement(TabMejaGelarCutting, cuttingProps));
    assertPinnedSearchAndScrollOrder(cuttingHtml, 'max-h-64 overflow-y-auto lg:max-h-80', true);
    expect(cuttingHtml).toContain('ALR-RBULK-025');
    expect(cuttingHtml).not.toContain('ALR-RBULK-026');
    expect(cuttingHtml.indexOf('Hasil Cutting per Motif')).toBeLessThan(cuttingHtml.indexOf('Muat lebih banyak (+5)'));

    const queriedCuttingHtml = renderToStaticMarkup(
      React.createElement(TabMejaGelarCutting, { ...cuttingProps, initialRollQuery: 'ALR-RBULK-029' } as React.ComponentProps<typeof TabMejaGelarCutting>),
    );
    expect(queriedCuttingHtml).toContain('ALR-RBULK-029');
    expect(queriedCuttingHtml).not.toContain('ALR-RBULK-001');
    expect(queriedCuttingHtml).toContain('1 / 30 Roll');

    const bulkMotifs: FabricMotif[] = Array.from({ length: 30 }, (_, idx) => ({
      ...seed.fabricMotifs[0], id: `mtf-p-${idx + 1}`, motifCode: `MTF-PRM-${String(idx + 1).padStart(3, '0')}`,
      motifName: `Motif Permak ${idx + 1}`, colorVariant: idx === 28 ? 'Terracotta Khusus' : 'Deep Navy',
    }));
    const permakBulkHtml = renderToStaticMarkup(
      React.createElement(PermakStockCard, {
        canWrite: true, spks: seed.spks, fabricMotifs: bulkMotifs, remnantPermakStocks: seed.remnantPermakStocks,
        onLogPermakManual: noopOk, onFeedback: noopFeedback,
      }),
    );
    assertPinnedSearchAndScrollOrder(permakBulkHtml, 'max-h-64 overflow-y-auto lg:max-h-80', true);
    expect(permakBulkHtml).toContain('MTF-PRM-025');
    expect(permakBulkHtml).not.toContain('MTF-PRM-026');

    const permakQueriedHtml = renderToStaticMarkup(
      React.createElement(PermakStockCard, {
        canWrite: true, spks: seed.spks, fabricMotifs: bulkMotifs, remnantPermakStocks: seed.remnantPermakStocks,
        initialQuery: 'Terracotta Khusus', onLogPermakManual: noopOk, onFeedback: noopFeedback,
      } as React.ComponentProps<typeof PermakStockCard>),
    );
    expect(permakQueriedHtml).toContain('MTF-PRM-029');
    expect(permakQueriedHtml).not.toContain('MTF-PRM-001');
  });

  it('3. B2 & B3 Queues + Modal: enforces max-h-60 lg:max-h-[460px] on QcQueueSidebar & TabSteamSerahTerima and max-h-[60vh] on MasterPekerjaModal with 25/+25 & search', () => {
    const seed = createInitialAloraState();
    const bulkQueue = Array.from({ length: 30 }, (_, idx) => ({
      assignment: { ...seed.sewingAssignments[0], id: `sa-q-${idx + 1}` }, uninspectedPcs: idx + 1,
    }));
    const qcQueueHtml = renderToStaticMarkup(
      React.createElement(QcQueueSidebar, {
        canWrite: true, rows: bulkQueue, selectedId: 'sa-q-1', spks: seed.spks, spkMotifs: seed.spkMotifs,
        models: seed.models, fabricMotifs: seed.fabricMotifs, workers: seed.workers, onSelect: () => undefined,
      }),
    );
    assertPinnedSearchAndScrollOrder(qcQueueHtml, 'max-h-60 overflow-y-auto lg:max-h-[460px]', false);
    expect(qcQueueHtml).toContain('25 Pcs');
    expect(qcQueueHtml).not.toContain('26 Pcs');

    const bulkSteamMotifs: FabricMotif[] = Array.from({ length: 30 }, (_, idx) => ({
      ...seed.fabricMotifs[0], id: `mtf-st-${idx + 1}`, motifCode: `MTF-STM-${String(idx + 1).padStart(3, '0')}`,
      motifName: `Motif Uap ${String(idx + 1).padStart(3, '0')}`,
    }));
    const bulkSpkMotifs: SpkMotifItem[] = bulkSteamMotifs.map((mtf, idx) => ({
      ...seed.spkMotifs[0], id: `sm-st-${idx + 1}`, motifId: mtf.id,
    }));
    const steamHtml = renderToStaticMarkup(
      React.createElement(TabSteamSerahTerima, {
        canWrite: true, spks: seed.spks, spkMotifs: bulkSpkMotifs, models: seed.models, fabricMotifs: bulkSteamMotifs,
        qcInspections: [], steamEntries: [], fgBatches: [], fgUnits: [],
        onRecordSteamHandover: (): ActionResult<{ batch: FinishedGoodsBatch; units: FinishedGoodsUnit[] }> => ({ ok: false, message: 'noop' }),
        onPrintThermalLabels: () => undefined, onFeedback: noopFeedback,
      }),
    );
    assertPinnedSearchAndScrollOrder(steamHtml, 'max-h-60 overflow-y-auto lg:max-h-[460px]', false);
    expect(steamHtml).toContain('>Motif Uap 025 (');
    expect(steamHtml).not.toContain('>Motif Uap 026 (');

    const bulkWorkers: Worker[] = Array.from({ length: 30 }, (_, idx) => ({
      ...seed.workers[0], id: `wrk-b-${idx + 1}`, workerCode: `JHT-${String(idx + 1).padStart(3, '0')}`,
      fullName: `Penjahit Lini ${String(idx + 1).padStart(3, '0')}`,
    }));
    const workerModalHtml = renderToStaticMarkup(
      React.createElement(MasterPekerjaModal, {
        open: true, canWrite: true, workers: bulkWorkers,
        onUpsertWorker: () => ({ ok: false, message: 'noop' }), onFeedback: noopFeedback, onClose: () => undefined,
      }),
    );
    assertPinnedSearchAndScrollOrder(workerModalHtml, 'max-h-[60vh] overflow-y-auto', false);
    expect(workerModalHtml).toContain('JHT-025');
    expect(workerModalHtml).not.toContain('JHT-026');
  });

  it('4. B2 Tables & Reducer: enforces pinned search, max-h-[65vh], sticky thead, 25/+25 cap, query filter & query-change reset across all 8 produksi tables', () => {
    expect(PRODUKSI_LIST_PAGE_STEP).toBe(25);
    let listState = reduceProduksiListState({ query: '', visibleLimit: 25 }, { type: 'load_more' });
    expect(listState.visibleLimit).toBe(50);
    listState = reduceProduksiListState(listState, { type: 'query', query: 'SPK-2612' });
    expect(listState).toEqual({ query: 'SPK-2612', visibleLimit: 25 });
    listState = reduceProduksiListState({ query: 'abc', visibleLimit: 75 }, { type: 'reset' });
    expect(listState).toEqual({ query: '', visibleLimit: 25 });

    const seed = createInitialAloraState();
    const produksi = seed.users.find((u) => u.role === 'admin_produksi')!;
    const spk0 = seed.spks[0];
    const sm0 = seed.spkMotifs[0];
    const sa0 = seed.sewingAssignments[0];
    const b0 = seed.fgBatches[0];

    const bulkQcHist: QcInspection[] = Array.from({ length: 30 }, (_, i) => ({
      id: `qci-${i + 1}`, spkId: spk0.id, spkMotifId: sm0.id, sewingAssignmentId: sa0.id,
      passedGradeAPcs: 5, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 0, gradeBJahitPcs: 0, notes: `CatatanQC-${String(i + 1).padStart(3, '0')}`,
      inspectedAt: `2026-12-05T10:${String(59 - i).padStart(2, '0')}:00+07:00`,
    }));
    const qcHistHtml = renderToStaticMarkup(
      React.createElement(QcInspectionHistoryTable, {
        qcInspections: bulkQcHist, spks: seed.spks, spkMotifs: seed.spkMotifs,
        fabricMotifs: seed.fabricMotifs, sewingAssignments: seed.sewingAssignments, workers: seed.workers,
      }),
    );
    assertPinnedSearchAndScrollOrder(qcHistHtml, 'lg:max-h-[65vh] lg:overflow-y-auto', true);
    expect(qcHistHtml).not.toContain('CatatanQC-026');

    const bulkGradeB: FinishedGoodsBatch[] = Array.from({ length: 30 }, (_, i) => ({
      ...b0, id: `gb-${i + 1}`, batchQr: `ALR-GB-${String(i + 1).padStart(3, '0')}`, grade: 'B',
      createdAt: `2026-12-05T10:${String(59 - i).padStart(2, '0')}:00+07:00`,
    }));
    const gradeBHtml = renderToStaticMarkup(
      React.createElement(GradeBBatchPrintCard, {
        spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
        fabricMotifs: seed.fabricMotifs, fgBatches: bulkGradeB, onPrintThermalLabels: () => undefined,
      }),
    );
    assertPinnedSearchAndScrollOrder(gradeBHtml, 'lg:max-h-[65vh] lg:overflow-y-auto', true);
    expect(gradeBHtml).not.toContain('ALR-GB-026');

    const steamHistHtml = renderToStaticMarkup(
      React.createElement(SteamBatchHistoryCard, {
        spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
        fabricMotifs: seed.fabricMotifs, fgBatches: bulkGradeB, fgUnits: [], onPrintLabels: () => undefined,
      }),
    );
    assertPinnedSearchAndScrollOrder(steamHistHtml, 'lg:max-h-[65vh] lg:overflow-y-auto', true);
    expect(steamHistHtml).not.toContain('ALR-GB-026');

    const bulkWaste: WasteLog[] = Array.from({ length: 30 }, (_, i) => ({
      id: `wst-${i + 1}`, spkId: spk0.id, weightKg: 2.5, status: 'stored', soldAmountRp: 0,
      buyerNotes: `KarungMajun-${String(i + 1).padStart(3, '0')}`, createdAt: '2026-12-05T10:00:00+07:00',
    }));
    const wasteHtml = renderToStaticMarkup(
      React.createElement(WasteMajunCard, {
        canWrite: true, currentUser: produksi, spks: seed.spks, wasteLogs: bulkWaste,
        onLogWasteMajun: (): ActionResult<WasteLog> => ({ ok: false, message: 'noop' }),
        onMarkWasteSold: noopOk, onFeedback: noopFeedback,
      }),
    );
    expect(wasteHtml.indexOf('<form')).toBeLessThan(wasteHtml.indexOf('type="search"'));
    assertPinnedSearchAndScrollOrder(wasteHtml, 'lg:max-h-[65vh] lg:overflow-y-auto', true);
    expect(wasteHtml).not.toContain('KarungMajun-026');

    const bulkSew: SewingAssignment[] = Array.from({ length: 30 }, (_, i) => ({
      ...sa0, id: `sew-b-${i + 1}`, assignedPcs: 100 + i + 1, returnedUnsewnPcs: 0,
    }));
    const sewHtml = renderToStaticMarkup(
      React.createElement(SewingAssignmentsCard, {
        canWrite: true, spks: seed.spks, spkMotifs: seed.spkMotifs, fabricMotifs: seed.fabricMotifs,
        workers: seed.workers, sewingAssignments: bulkSew, qcInspections: [], onOpenTransfer: () => undefined,
      }),
    );
    assertPinnedSearchAndScrollOrder(sewHtml, 'md:max-h-[65vh] md:overflow-y-auto', true);
    expect(sewHtml).not.toContain('126 Pcs');

    const bulkBtn: ButtoningAssignment[] = Array.from({ length: 30 }, (_, i) => ({
      ...seed.buttoningAssignments[0], id: `btn-b-${i + 1}`, qtyPcs: 200 + i + 1,
    }));
    const btnHtml = renderToStaticMarkup(
      React.createElement(ButtoningTrackingTable, {
        canWrite: true, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
        fabricMotifs: seed.fabricMotifs, workers: seed.workers, buttoningAssignments: bulkBtn, qcInspections: [],
      }),
    );
    assertPinnedSearchAndScrollOrder(btnHtml, 'lg:max-h-[65vh] lg:overflow-y-auto', true);
    expect(btnHtml).not.toContain('226 Pcs');

    const bulkSampling: QcInProcessLog[] = Array.from({ length: 30 }, (_, i) => ({
      id: `smp-${i + 1}`, spkId: spk0.id, spkMotifId: sm0.id, sampledPcs: 5, passedPcs: 5, defectPcs: 0,
      actionNote: `SampelNote-${String(i + 1).padStart(3, '0')}`, loggedByName: 'Sinta Permata',
      loggedByRole: 'admin_produksi', inspectedAt: `2026-12-05T11:${String(59 - i).padStart(2, '0')}:00+07:00`,
    }));
    const smpHtml = renderToStaticMarkup(
      React.createElement(QcInProcessSamplingCard, {
        canWrite: true, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
        fabricMotifs: seed.fabricMotifs, workers: seed.workers, sewingAssignments: seed.sewingAssignments,
        qcInProcessLogs: bulkSampling, onRecordQcInProcessLog: () => ({ ok: false, message: 'noop' }), onFeedback: noopFeedback,
      }),
    );
    assertPinnedSearchAndScrollOrder(smpHtml, 'lg:max-h-[65vh] lg:overflow-y-auto', true);
    expect(smpHtml).not.toContain('SampelNote-026');

    const bulkRet: CustomerReturn[] = Array.from({ length: 30 }, (_, i) => ({
      id: `cr-${i + 1}`, batchId: b0.id, spkId: spk0.id, spkMotifId: sm0.id, originalGrade: 'A',
      qtyPcs: 1, status: 'pending_qc', reason: `AlasanRetur-${String(i + 1).padStart(3, '0')}`,
      returnedAt: '2026-12-05T12:00:00+07:00',
    }));
    const retHtml = renderToStaticMarkup(
      React.createElement(CustomerReturnQcCard, {
        canWrite: true, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
        fabricMotifs: seed.fabricMotifs, customerReturns: bulkRet, fgBatches: seed.fgBatches,
        onResolveCustomerReturnQc: () => noopOk(), onFeedback: noopFeedback,
      }),
    );
    assertPinnedSearchAndScrollOrder(retHtml, 'lg:max-h-[65vh] lg:overflow-y-auto', true);
    expect(retHtml).not.toContain('AlasanRetur-026');
  });

  it('5. Group A (A1, A4, A6): preserves QR print column gates, read-only MasterPekerjaModal, and role-aware Buttoning EmptyState alongside B2 search', () => {
    const seed = createInitialAloraState();
    const gradeBBatches: FinishedGoodsBatch[] = [{ ...seed.fgBatches[0], id: 'gb-a1', batchQr: 'ALR-B-99901', grade: 'B' }];

    const koordGradeBHtml = renderToStaticMarkup(
      React.createElement(GradeBBatchPrintCard, {
        canPrintQr: false, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
        fabricMotifs: seed.fabricMotifs, fgBatches: gradeBBatches, onPrintThermalLabels: () => undefined,
      }),
    );
    expect(koordGradeBHtml).toContain('Batch Grade B • Obral (1)');
    expect(koordGradeBHtml).not.toContain('Stiker QR');
    expect(koordGradeBHtml).not.toContain('Cetak QR Grade B');
    expect(koordGradeBHtml).toContain('type="search"');

    const koordSteamHistHtml = renderToStaticMarkup(
      React.createElement(SteamBatchHistoryCard, {
        canPrintQr: false, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
        fabricMotifs: seed.fabricMotifs, fgBatches: gradeBBatches, fgUnits: [], onPrintLabels: () => undefined,
      }),
    );
    expect(koordSteamHistHtml).not.toContain('Stiker QR');
    expect(koordSteamHistHtml).not.toContain('Cetak QR');
    expect(koordSteamHistHtml).toContain('type="search"');

    const readOnlyWorkersHtml = renderToStaticMarkup(
      React.createElement(MasterPekerjaModal, {
        open: true, canWrite: false, workers: seed.workers,
        onUpsertWorker: () => ({ ok: false, message: 'blocked' }), onFeedback: noopFeedback, onClose: () => undefined,
      }),
    );
    expect(readOnlyWorkersHtml).toContain(`Daftar Pekerja (${seed.workers.length})`);
    expect(readOnlyWorkersHtml).not.toContain('<form');
    expect(readOnlyWorkersHtml).not.toContain('>Edit<');
    expect(readOnlyWorkersHtml).toContain('type="search"');
    expect(readOnlyWorkersHtml).toContain('max-h-[60vh] overflow-y-auto');

    const emptyBtnReadHtml = renderToStaticMarkup(
      React.createElement(ButtoningTrackingTable, {
        canWrite: false, spks: seed.spks, spkMotifs: seed.spkMotifs,
        fabricMotifs: seed.fabricMotifs, workers: seed.workers, buttoningAssignments: [], qcInspections: [],
      }),
    );
    expect(emptyBtnReadHtml).not.toContain('panel Proses Kancing di atas');
    expect(emptyBtnReadHtml).toContain('Belum ada riwayat pekerjaan lubang dan pasang kancing yang tercatat.');
  });
});
