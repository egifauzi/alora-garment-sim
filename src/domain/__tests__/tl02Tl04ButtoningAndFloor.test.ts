import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import {
  allocateButtoningQcSlices,
  buildButtonMotifSelectOptions,
  computeButtoningBatchFifoStatuses,
  getUnbuttonedGradeBPcsOnMotif,
} from '../buttoningFifoEngine';
import { getRemainingButtoningQuota, validateQcInspectionInput } from '../quotaGuards';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';
import { ButtoningProcessPanel } from '../../features/produksi-wip/ButtoningProcessPanel';
import { ButtoningTrackingTable } from '../../features/produksi-wip/ButtoningTrackingTable';
import { FinalQcButtoningSelector } from '../../features/produksi-wip/FinalQcButtoningSelector';
import { TabFinalQcSortir } from '../../features/produksi-wip/TabFinalQcSortir';
import { CreateSpkFormCard } from '../../features/spk-koordinator/CreateSpkFormCard';
import { applyRecordQcInspection } from '../../store/qcAndSteamActions';
import {
  applyAssignButtoning,
  applyAssignSewingWork,
  applyCreateMultiMotifSpk,
  applySaveCuttingBreakdown,
  applyTransferSewingWork,
} from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import type { ActionResult, ButtoningAssignment, GarmentGrade, ProductionSpk, QcInspection } from '../../types';

function expectZeroConservationDrift(state: AloraDataset): void {
  const report = calculateFactoryValuation({
    models: state.models, motifs: state.fabricMotifs, rolls: state.fabricRolls,
    spks: state.spks, spkMotifs: state.spkMotifs, qcInspections: state.qcInspections,
    fgBatches: state.fgBatches, outboundLogs: state.outboundLogs, customerReturns: state.customerReturns,
    inventoryItems: state.inventoryItems, inventoryTransactions: state.inventoryTransactions,
    pieceRateLedger: state.pieceRateLedger, wasteLogs: state.wasteLogs,
  });
  expect(report.conservationDriftExactRp).toBe(0);
}

function buildMultiOpButtoningFloor() {
  let state = createInitialAloraState();
  const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
  const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
  state = {
    ...state,
    workers: [
      ...state.workers,
      {
        id: 'wrk-knc-tati', workerCode: 'KNC-03', fullName: 'Teh Tati',
        workerType: 'operator_kancing', mandorGroup: 'Kancing', phone: '081234567899',
        isActive: true, createdAt: '2026-11-01T08:00:00+07:00',
      },
    ],
  };

  const spkRes = applyCreateMultiMotifSpk(state, koord, {
    modelId: 'mdl-melisa', titikKancing: 8, motifs: [{ motifId: 'mtf-polka-navy', targetRolls: 2 }],
  });
  expect(spkRes.ok).toBe(true);
  state = spkRes.data!.next;
  const spkId = spkRes.data!.spk.id;
  const sm = state.spkMotifs.find((m) => m.spkId === spkId)!;

  state = applySaveCuttingBreakdown(state, produksi, {
    spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 25, M: 25, L: 25, XL: 25 },
  }).data!;

  const sew1 = applyAssignSewingWork(state, produksi, { spkMotifId: sm.id, workerId: 'wrk-asep', assignedPcs: 50, sizeBreakdown: { S: 25, M: 25 } });
  const sew2 = applyAssignSewingWork(sew1.data!.next, produksi, { spkMotifId: sm.id, workerId: 'wrk-elis', assignedPcs: 50, sizeBreakdown: { L: 25, XL: 25 } });
  state = sew2.data!.next;

  const btn1 = applyAssignButtoning(state, produksi, {
    spkMotifId: sm.id, mode: 'combined', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-yani', qtyPcs: 40,
  });
  expect(btn1.ok).toBe(true);
  expect(btn1.data!.buttoning.completedAt).toBeUndefined();
  state = {
    ...btn1.data!.next,
    buttoningAssignments: btn1.data!.next.buttoningAssignments.map((b) =>
      b.id === btn1.data!.buttoning.id ? { ...b, createdAt: '2026-12-03T08:00:00+07:00' } : b,
    ),
  };

  const btn2 = applyAssignButtoning(state, produksi, {
    spkMotifId: sm.id, mode: 'split', lubangWorkerId: 'wrk-knc-tati', pasangWorkerId: 'wrk-knc-rudi', qtyPcs: 60,
  });
  expect(btn2.ok).toBe(true);
  state = {
    ...btn2.data!.next,
    buttoningAssignments: btn2.data!.next.buttoningAssignments.map((b) =>
      b.id === btn2.data!.buttoning.id ? { ...b, createdAt: '2026-12-03T09:00:00+07:00' } : b,
    ),
  };

  return {
    state, spkId, spkMotifId: sm.id,
    sew1Id: sew1.data!.assignment.id, sew2Id: sew2.data!.assignment.id,
    btnYaniId: btn1.data!.buttoning.id, btnTatiSplitId: btn2.data!.buttoning.id,
  };
}

describe('TL-02, TL-04 & TL-05.1 — Multi-Operator Buttoning FIFO, Floor Guards & Status Visibility', () => {
  it('1. TL-02 FIFO multi-operator combined + split attribution across single & cross-batch QC with conservationDriftExactRp === 0', () => {
    const { state: initial, spkMotifId, sew1Id, sew2Id, btnYaniId, btnTatiSplitId } = buildMultiOpButtoningFloor();
    const produksi = initial.users.find((u) => u.role === 'admin_produksi')!;

    // QC #1: 25 Grade A -> consumes 25 of Bi Yani's 40 pcs
    const qc1 = applyRecordQcInspection(initial, produksi, {
      sewingAssignmentId: sew1Id, passedGradeAPcs: 25, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
    });
    expect(qc1.ok).toBe(true);
    let state = qc1.data!.next;
    expectZeroConservationDrift(state);

    const qc1BtnRows = state.pieceRateLedger.filter(
      (r) => r.qcInspectionId === qc1.data!.qc.id && r.roleCategory !== 'sewing',
    );
    expect(qc1BtnRows).toHaveLength(1);
    expect(qc1BtnRows[0]).toMatchObject({
      buttoningAssignmentId: btnYaniId, workerId: 'wrk-knc-yani',
      roleCategory: 'button_combined', gradeAttributed: 'A', qtyPcs: 25, titikKancing: 8,
    });

    // QC #2 (cross-batch overflow!): 20 Grade A + 5 Grade B -> 15 A on Yani + 5 A & 5 B on Tati/Rudi split
    const qc2 = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew1Id, passedGradeAPcs: 20, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 3, gradeBJahitPcs: 2,
    });
    expect(qc2.ok).toBe(true);
    state = qc2.data!.next;
    expectZeroConservationDrift(state);

    const motifBtnRows = state.pieceRateLedger.filter(
      (r) => r.spkMotifId === spkMotifId && r.roleCategory !== 'sewing',
    );
    const sumBy = (baId: string, cat: string) =>
      motifBtnRows.filter((r) => r.buttoningAssignmentId === baId && r.roleCategory === cat).reduce((s, r) => s + r.qtyPcs, 0);
    expect(sumBy(btnYaniId, 'button_combined')).toBe(40);
    expect(sumBy(btnTatiSplitId, 'button_lubang')).toBe(10);
    expect(sumBy(btnTatiSplitId, 'button_pasang')).toBe(10);

    // QC #3: remaining 50 pcs on sew2 -> consumes exact remaining 50 pcs of btnTatiSplitId
    const qc3 = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew2Id, passedGradeAPcs: 50, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
    });
    expect(qc3.ok).toBe(true);
    state = qc3.data!.next;
    expectZeroConservationDrift(state);

    const finalStatuses = computeButtoningBatchFifoStatuses({
      buttoningAssignments: state.buttoningAssignments,
      qcInspections: state.qcInspections,
      pieceRateLedger: state.pieceRateLedger,
    });
    expect(finalStatuses.get(btnYaniId)?.remainingPcs).toBe(0);
    expect(finalStatuses.get(btnTatiSplitId)?.remainingPcs).toBe(0);
  });

  it('2. TL-02 explicit buttoningAssignmentId picker & hard Grade A + Grade B physical buttoning cap', () => {
    const { state: initial, spkMotifId, sew1Id, sew2Id, btnYaniId, btnTatiSplitId } = buildMultiOpButtoningFloor();
    const produksi = initial.users.find((u) => u.role === 'admin_produksi')!;

    const slices = allocateButtoningQcSlices({
      buttoningAssignments: initial.buttoningAssignments, pieceRateLedger: initial.pieceRateLedger,
      spkMotifId, preferredButtoningAssignmentId: btnTatiSplitId, passedGradeAPcs: 65, gradeBTotalPcs: 5,
    });
    expect(slices).toEqual([
      { assignment: expect.objectContaining({ id: btnTatiSplitId }), grade: 'A', qtyPcs: 60 },
      { assignment: expect.objectContaining({ id: btnYaniId }), grade: 'A', qtyPcs: 5 },
      { assignment: expect.objectContaining({ id: btnYaniId }), grade: 'B', qtyPcs: 5 },
    ]);

    const cappedState: AloraDataset = {
      ...initial,
      buttoningAssignments: initial.buttoningAssignments
        .filter((b) => b.id !== btnTatiSplitId)
        .map((b) => (b.id === btnYaniId ? { ...b, qtyPcs: 30 } : b)),
    };
    const afterB = applyRecordQcInspection(cappedState, produksi, {
      sewingAssignmentId: sew1Id, passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 6, gradeBJahitPcs: 4,
    }).data!.next;

    // Only 20 buttoned pcs remain unconsumed (30 - 10 = 20): trying to pass 25 Grade A MUST fail!
    expect(
      validateQcInspectionInput({
        assignment: afterB.sewingAssignments.find((s) => s.id === sew2Id)!,
        motifId: 'mtf-polka-navy', titikKancing: 8,
        buttoningAssignments: afterB.buttoningAssignments, qcInspections: afterB.qcInspections,
        pieceRateLedger: afterB.pieceRateLedger, remnantStocks: afterB.remnantPermakStocks,
        passedGradeAPcs: 25, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
      }).ok,
    ).toBe(false);

    const qcExactCap = applyRecordQcInspection(afterB, produksi, {
      sewingAssignmentId: sew2Id, passedGradeAPcs: 20, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 10, gradeBJahitPcs: 5,
    });
    expect(qcExactCap.ok).toBe(true);
    expectZeroConservationDrift(qcExactCap.data!.next);
    const totalCredited = qcExactCap.data!.next.pieceRateLedger
      .filter((r) => r.spkMotifId === spkMotifId && r.roleCategory === 'button_combined')
      .reduce((s, r) => s + r.qtyPcs, 0);
    expect(totalCredited).toBe(30);
  });

  it('3. TL-02 subtracts unbuttoned straight-to-Grade-B garments from ready-to-button quota', () => {
    const { state: base, spkMotifId, sew1Id, btnYaniId, btnTatiSplitId } = buildMultiOpButtoningFloor();
    const produksi = base.users.find((u) => u.role === 'admin_produksi')!;
    const noBtnState: AloraDataset = {
      ...base,
      buttoningAssignments: base.buttoningAssignments.filter((b) => b.id !== btnYaniId && b.id !== btnTatiSplitId),
    };

    const stateAfterStraightB = applyRecordQcInspection(noBtnState, produksi, {
      sewingAssignmentId: sew1Id, passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 4, gradeBJahitPcs: 3,
    }).data!.next;
    expectZeroConservationDrift(stateAfterStraightB);

    expect(
      getUnbuttonedGradeBPcsOnMotif(spkMotifId, stateAfterStraightB.qcInspections, stateAfterStraightB.pieceRateLedger),
    ).toBe(7);
    expect(
      getRemainingButtoningQuota({
        spkMotifId, sewingAssignments: stateAfterStraightB.sewingAssignments,
        buttoningAssignments: stateAfterStraightB.buttoningAssignments,
        qcInspections: stateAfterStraightB.qcInspections, pieceRateLedger: stateAfterStraightB.pieceRateLedger,
      }),
    ).toBe(93);

    expect(
      applyAssignButtoning(stateAfterStraightB, produksi, {
        spkMotifId, mode: 'combined', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-yani', qtyPcs: 94,
      }).ok,
    ).toBe(false);
    expect(
      applyAssignButtoning(stateAfterStraightB, produksi, {
        spkMotifId, mode: 'combined', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-yani', qtyPcs: 93,
      }).ok,
    ).toBe(true);
  });

  it('4. TL-02 & TL-04 enforces worker.isActive + workerType guards and titikKancing >= 1 floor on button SPKs', () => {
    const seed = createInitialAloraState();
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const produksi = seed.users.find((u) => u.role === 'admin_produksi')!;
    const stateWithInactive: AloraDataset = {
      ...seed,
      workers: seed.workers.map((w) =>
        w.id === 'wrk-elis' || w.id === 'wrk-knc-rudi' ? { ...w, isActive: false } : w,
      ),
    };

    expect(applyAssignSewingWork(stateWithInactive, produksi, { spkMotifId: 'spkm-001-floral', workerId: 'wrk-elis', assignedPcs: 5 }).ok).toBe(false);
    expect(applyAssignSewingWork(seed, produksi, { spkMotifId: 'spkm-001-floral', workerId: 'wrk-knc-yani', assignedPcs: 5 }).ok).toBe(false);
    expect(applyTransferSewingWork(stateWithInactive, produksi, { sourceAssignmentId: 'sew-001', targetWorkerId: 'wrk-elis', transferPcs: 2 }).ok).toBe(false);
    expect(applyTransferSewingWork(seed, produksi, { sourceAssignmentId: 'sew-001', targetWorkerId: 'wrk-knc-yani', transferPcs: 2 }).ok).toBe(false);
    expect(applyAssignButtoning(stateWithInactive, produksi, { spkMotifId: 'spkm-001-floral', mode: 'split', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-rudi', qtyPcs: 2 }).ok).toBe(false);
    expect(applyAssignButtoning(seed, produksi, { spkMotifId: 'spkm-001-floral', mode: 'combined', lubangWorkerId: 'wrk-asep', pasangWorkerId: 'wrk-asep', qtyPcs: 2 }).ok).toBe(false);

    for (const badTitik of [0, -3, Number.NaN]) {
      const badSpk = applyCreateMultiMotifSpk(seed, koord, {
        modelId: 'mdl-melisa', titikKancing: badTitik, motifs: [{ motifId: 'mtf-polka-navy', targetRolls: 1 }],
      });
      expect(badSpk.ok).toBe(false);
      expect(badSpk.message).toBe('Model berkancing wajib memiliki minimal 1 titik kancing pada SPK.');
    }
    const zipperSpk = applyCreateMultiMotifSpk(seed, koord, {
      modelId: 'mdl-lala', titikKancing: 6, motifs: [{ motifId: 'mtf-crinkle-mocha', targetRolls: 1 }],
    });
    expect(zipperSpk.ok).toBe(true);
    expect(zipperSpk.data!.spk.titikKancing).toBe(0);

    const spkFormHtml = renderToStaticMarkup(
      React.createElement(CreateSpkFormCard, {
        canWrite: true,
        models: seed.models.map((m) => (m.id === 'mdl-melisa' ? { ...m, titikKancing: 0 } : m)),
        fabricTypes: seed.fabricTypes, fabricMotifs: seed.fabricMotifs, fabricRolls: seed.fabricRolls,
        onOpenNewModelModal: () => undefined,
        onCreateSpk: (): ActionResult<ProductionSpk> => ({ ok: false, message: 'noop' }),
        onFeedback: () => undefined,
      }),
    );
    expect(spkFormHtml).toContain('value="1"');
  });

  it('5. TL-02 & TL-05.1 UI: ButtoningProcessPanel spk.titikKancing badge, FinalQcButtoningSelector, ButtoningTrackingTable cumulative FIFO, and untouched Ringkas/Kaya baselines', () => {
    const { state, spkId, spkMotifId, btnYaniId, btnTatiSplitId } = buildMultiOpButtoningFloor();
    const spkSub = state.spks.filter((s) => s.id === spkId);
    const motifSub = state.spkMotifs.filter((m) => m.id === spkMotifId);

    // ButtoningProcessPanel dropdown option badge uses spk.titikKancing (8 ttk), NOT mdl.titikKancing (5 ttk)
    const opts = buildButtonMotifSelectOptions(motifSub, spkSub, state.fabricMotifs, state.models);
    expect(opts[0]?.badge).toBe('8 ttk');
    const btnPanelHtml = renderToStaticMarkup(
      React.createElement(ButtoningProcessPanel, {
        canWrite: true, spks: spkSub, spkMotifs: motifSub, models: state.models, fabricMotifs: state.fabricMotifs,
        workers: state.workers, sewingAssignments: state.sewingAssignments, buttoningAssignments: state.buttoningAssignments,
        onAssignButtoning: (): ActionResult<ButtoningAssignment> => ({ ok: false, message: 'noop' }),
        onFeedback: () => undefined,
      }),
    );
    expect(btnPanelHtml).toContain('8 Titik');

    // FinalQcButtoningSelector renders Otomatis Urut FIFO + remaining pcs badges when >1 active batch exists
    const selectorOpenHtml = renderToStaticMarkup(
      React.createElement(FinalQcButtoningSelector, {
        titikKancing: 8, spkMotifId, buttoningAssignments: state.buttoningAssignments,
        qcInspections: state.qcInspections, pieceRateLedger: state.pieceRateLedger,
        workers: state.workers, value: '', onChange: () => undefined, defaultOpen: true,
      }),
    );
    expect(selectorOpenHtml).toContain('Otomatis Urut FIFO (Disarankan)');
    expect(selectorOpenHtml).toContain('Sisa 40 Pcs');
    expect(selectorOpenHtml).toContain('Sisa 60 Pcs');

    const qcTabHtml = renderToStaticMarkup(
      React.createElement(TabFinalQcSortir, {
        canWrite: true, spks: spkSub, spkMotifs: motifSub, models: state.models, fabricMotifs: state.fabricMotifs,
        workers: state.workers, sewingAssignments: state.sewingAssignments.filter((s) => s.spkMotifId === spkMotifId),
        buttoningAssignments: state.buttoningAssignments.filter((b) => b.spkMotifId === spkMotifId),
        qcInspections: [], remnantPermakStocks: state.remnantPermakStocks, customerReturns: [], fgBatches: [],
        onRecordQcInspection: (): ActionResult<QcInspection> => ({ ok: false, message: 'noop' }),
        onResolveCustomerReturnQc: (_p: { returnId: string; finalGrade: GarmentGrade }): ActionResult => ({ ok: true, message: 'ok' }),
        onPrintThermalLabels: () => undefined, onFeedback: () => undefined,
      }),
    );
    expect(qcTabHtml).toContain('Otomatis Urut FIFO (Disarankan)');

    // ButtoningTrackingTable cumulative FIFO: 2x30 pcs batches
    const twoThirtyBatches: ButtoningAssignment[] = [
      { ...state.buttoningAssignments.find((b) => b.id === btnYaniId)!, qtyPcs: 30 },
      { ...state.buttoningAssignments.find((b) => b.id === btnTatiSplitId)!, qtyPcs: 30 },
    ];
    const makeQc = (passedA: number): QcInspection[] => [{
      id: 'qc-fifo-test', spkId, spkMotifId, sewingAssignmentId: 'sew-1', passedGradeAPcs: passedA,
      reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
      inspectedAt: '2026-12-03T15:00:00+07:00',
    }];

    const html30 = renderToStaticMarkup(
      React.createElement(ButtoningTrackingTable, {
        canWrite: true, spks: state.spks, spkMotifs: state.spkMotifs, models: state.models,
        fabricMotifs: state.fabricMotifs, workers: state.workers, buttoningAssignments: twoThirtyBatches, qcInspections: makeQc(30),
      }),
    );
    expect(html30.match(/Selesai Lanjut QC/g) ?? []).toHaveLength(2);
    expect(html30.match(/Menunggu QC: 30 Pcs/g) ?? []).toHaveLength(2);

    const html45 = renderToStaticMarkup(
      React.createElement(ButtoningTrackingTable, {
        canWrite: true, spks: state.spks, spkMotifs: state.spkMotifs, models: state.models,
        fabricMotifs: state.fabricMotifs, workers: state.workers, buttoningAssignments: twoThirtyBatches, qcInspections: makeQc(45),
      }),
    );
    expect(html45.match(/Selesai Lanjut QC/g) ?? []).toHaveLength(2);
    expect(html45.match(/Menunggu QC: 15 \/ 30 Pcs/g) ?? []).toHaveLength(2);

    for (const [preset, expectedAsset, expectedCut] of [
      [createInitialAloraState(), 18_074_200, 150],
      [createRichDemoAloraState(), RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS],
    ] as const) {
      const val = calculateFactoryValuation({
        models: preset.models, motifs: preset.fabricMotifs, rolls: preset.fabricRolls,
        spks: preset.spks, spkMotifs: preset.spkMotifs, qcInspections: preset.qcInspections,
        fgBatches: preset.fgBatches, outboundLogs: preset.outboundLogs, customerReturns: preset.customerReturns,
        inventoryItems: preset.inventoryItems, inventoryTransactions: preset.inventoryTransactions,
        pieceRateLedger: preset.pieceRateLedger, wasteLogs: preset.wasteLogs,
      });
      expect(getReconciledAssetDisplayBuckets(val).totalFactoryAssetRp).toBe(expectedAsset);
      expect(val.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(expectedCut);
      expect(val.conservationDriftExactRp).toBe(0);
    }
  });
});
