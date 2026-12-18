import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../../components/shared';
import { createInitialAloraState } from '../../data/seedIndex';
import { FinalQcButtoningSelector } from '../../features/produksi-wip/FinalQcButtoningSelector';
import { QcEvidencePhotoSection } from '../../features/produksi-wip/QcEvidenceThumbnails';
import {
  buildClearedGradeBDraftPatch, buildClearedZeroCategoryDraftPatch, EMPTY_FINAL_QC_DRAFT,
  QcGradeBAndRejectSection,
} from '../../features/produksi-wip/QcGradeBAndRejectSection';
import { computeResolvesReworkBySize, evaluateMatrixQcValidation } from '../../features/produksi-wip/qcMatrixSubmissionHelpers';
import { TabFinalQcSortir } from '../../features/produksi-wip/TabFinalQcSortir';
import { buildSpkMonitoringRows } from '../../features/spk-koordinator/spkMetricsHelper';
import { applyScanOutRollsToSpk } from '../../store/fabricActions';
import { applyRecordFgOutbound, applyScanInFgBatchOrUnits } from '../../store/fgActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import {
  applyAssignSewingWork, applyCreateMultiMotifSpk, applySaveCuttingBreakdown, applyWasteAndPermakHelpers,
} from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import type { ButtoningAssignment, FinishedGoodsBatch, QcInspection, SewingAssignment } from '../../types';
import * as qcEngine from '../qcSizeAndReworkEngine';
import { aggregateQcSizeMatrix, createEmptyQcSizeMatrix, getAssignmentOpenRework, validateReworkResolution } from '../qcSizeAndReworkEngine';
import { validateQcInspectionInput } from '../quotaGuards';
import { calculateFactoryValuation } from '../valuationEngine';
import { buildWarehouseDirectoryItems } from '../warehouseDirectoryEngine';
import { findButton, findNodes, fireChange, fireClick, fireSubmit, getTreeText, mountReactTree } from './reactTestHost';

const noop = () => undefined;
const ZERO_QC = { passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0 } as const;
const ZERO_EFF_GB = { cacatKainPcs: 0, habisBahanPcs: 0, reworkPcs: 0, kesalahanPenjahitPcs: 0, lainnyaPcs: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, totalGradeB: 0, primaryReason: 'cacat_kain_supplier' as const, activeReasons: [] };

function evalDrift(s: AloraDataset): number {
  return calculateFactoryValuation({
    models: s.models, motifs: s.fabricMotifs, rolls: s.fabricRolls,
    suratJalanReturs: s.suratJalanReturs, spks: s.spks, spkMotifs: s.spkMotifs,
    qcInspections: s.qcInspections, fgBatches: s.fgBatches, outboundLogs: s.outboundLogs,
    customerReturns: s.customerReturns, inventoryItems: s.inventoryItems,
    inventoryTransactions: s.inventoryTransactions, pieceRateLedger: s.pieceRateLedger,
    wasteLogs: s.wasteLogs,
  }).conservationDriftExactRp;
}

function buildFreshZipperSpk(cut: { ALL: number; S: number; M: number; L: number; XL: number }) {
  let state = createInitialAloraState();
  const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
  const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
  const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
  const spkRes = applyCreateMultiMotifSpk(state, koord, {
    modelId: 'mdl-lala', motifs: [{ motifId: 'mtf-crinkle-mocha', targetRolls: 1 }],
  }).data!;
  state = applyScanOutRollsToSpk(spkRes.next, gudang, spkRes.spk.id, ['ALR-R-000302']).data!.next;
  const sm0 = state.spkMotifs.find((m) => m.spkId === spkRes.spk.id)!;
  state = applySaveCuttingBreakdown(state, produksi, { spkMotifId: sm0.id, sizeCutBreakdown: cut }).data!;
  state = applyWasteAndPermakHelpers(state, produksi, { kind: 'permak', motifId: sm0.motifId, meters: 3, spkId: spkRes.spk.id }).data!.next;
  const tailor = state.workers.find((w) => w.isActive && w.workerType === 'penjahit_internal')!;
  return { state, produksi, gudang, spk: spkRes.spk, sm: state.spkMotifs.find((m) => m.id === sm0.id)!, tailor };
}

describe('R30: QC Rework Quota (A-13), Draft Reset (A-22), Buttoning/Evidence (A-45) & Partial FG (A-31)', () => {
  it('1. A-13: blocks phantom rework accumulation, handles simultaneous resolve+add, and keeps openReworkBySize honest', () => {
    const { state: base, produksi, spk, sm, tailor } = buildFreshZipperSpk({ ALL: 0, S: 5, M: 5, L: 0, XL: 0 });
    const sew = applyAssignSewingWork(base, produksi, {
      spkMotifId: sm.id, workerId: tailor.id, assignedPcs: 10, sizeBreakdown: { S: 5, M: 5 },
    }).data!;
    let state = sew.next;

    const m1 = createEmptyQcSizeMatrix();
    m1.S.rework = 4;
    const pass1 = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id, ...ZERO_QC, reworkSeamPcs: 4, sizeMatrix: m1,
    });
    expect(pass1.ok).toBe(true);
    state = pass1.data!.next;

    const guardBase = {
      assignment: sew.assignment, motifId: sm.motifId, titikKancing: spk.titikKancing,
      buttoningAssignments: [], qcInspections: state.qcInspections, remnantStocks: state.remnantPermakStocks,
      ...ZERO_QC,
    };
    expect(validateQcInspectionInput({ ...guardBase, reworkSeamPcs: 7 }).ok).toBe(false);
    expect(validateQcInspectionInput({ ...guardBase, reworkSeamPcs: 6 }).ok).toBe(true);
    expect(validateQcInspectionInput({ ...guardBase, passedGradeAPcs: 4, reworkSeamPcs: 3 }).ok).toBe(false);
    expect(validateQcInspectionInput({ ...guardBase, passedGradeAPcs: 1, resolvesReworkPcs: -1 }).ok).toBe(false);
    expect(validateQcInspectionInput({ ...guardBase, passedGradeAPcs: 2, reworkSeamPcs: 6, resolvesReworkPcs: 2 }).ok).toBe(true);
    expect(validateQcInspectionInput({ ...guardBase, passedGradeAPcs: 2, reworkSeamPcs: 7, resolvesReworkPcs: 2 }).ok).toBe(false);

    const phantomM = createEmptyQcSizeMatrix();
    phantomM.M.rework = 7;
    expect(applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id, ...ZERO_QC, reworkSeamPcs: 7, sizeMatrix: phantomM,
    }).ok).toBe(false);

    const simM = createEmptyQcSizeMatrix();
    simM.S = { gradeA: 2, gradeB: 0, rework: 1, reject: 0 };
    simM.M = { gradeA: 0, gradeB: 0, rework: 5, reject: 0 };
    const simSummary = aggregateQcSizeMatrix(simM);
    const valBase = {
      activeSa: sew.assignment, activeSm: sm, activeSpk: spk, summary: simSummary,
      draft: EMPTY_FINAL_QC_DRAFT, effGradeB: ZERO_EFF_GB, permakBalanceMeters: 3,
      buttoningAssignments: [], qcInspections: state.qcInspections, remnantPermakStocks: state.remnantPermakStocks,
    };
    expect(evaluateMatrixQcValidation({ ...valBase, resolvesReworkPcs: 0 })?.ok).toBe(false);
    expect(evaluateMatrixQcValidation({ ...valBase, resolvesReworkPcs: 2 })?.ok).toBe(true);

    const simOver = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id, ...ZERO_QC, passedGradeAPcs: 2, reworkSeamPcs: 7, resolvesReworkBySize: { S: 2 },
    });
    expect(simOver.ok).toBe(false);

    const simOk = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id, ...ZERO_QC, passedGradeAPcs: 2, reworkSeamPcs: 6,
      sizeMatrix: simM, resolvesReworkBySize: { S: 2 },
    });
    expect(simOk.ok).toBe(true);
    expect(getAssignmentOpenRework(sew.assignment, simOk.data!.next.qcInspections)).toEqual({
      openReworkPcs: 8, openReworkBySize: { S: 3, M: 5 },
    });

    // Unattributed legacy clamp must not greedily assign all open rework to S and drop M
    const sa10: SewingAssignment = { ...sew.assignment, id: 'sa-clamp', assignedPcs: 10, returnedUnsewnPcs: 0 };
    const qTyped: QcInspection = {
      id: 'q-c1', spkId: spk.id, spkMotifId: sm.id, sewingAssignmentId: sa10.id, ...ZERO_QC, reworkSeamPcs: 4,
      sizeMatrix: { S: { gradeA: 0, gradeB: 0, rework: 2, reject: 0 }, M: { gradeA: 0, gradeB: 0, rework: 2, reject: 0 } },
      inspectedAt: '2026-12-18T01:00:00Z',
    };
    const qLegacyFin: QcInspection = {
      id: 'q-c2', spkId: spk.id, spkMotifId: sm.id, sewingAssignmentId: sa10.id, ...ZERO_QC, passedGradeAPcs: 8,
      inspectedAt: '2026-12-18T02:00:00Z',
    };
    expect(getAssignmentOpenRework(sa10, [qTyped, qLegacyFin])).toEqual({ openReworkPcs: 2, openReworkBySize: {} });
    expect(validateReworkResolution({ assignment: sa10, qcInspections: [qTyped, qLegacyFin], resolvedTotal: 2, resolvedBySize: { M: 2 }, finalizedTotal: 2 }).ok).toBe(true);

    const qSkew: QcInspection = {
      ...qTyped,
      sizeMatrix: { S: { gradeA: 0, gradeB: 0, rework: 3, reject: 0 }, M: { gradeA: 0, gradeB: 0, rework: 1, reject: 0 } },
    };
    expect(getAssignmentOpenRework(sa10, [qSkew, qLegacyFin])).toEqual({ openReworkPcs: 2, openReworkBySize: { S: 1 } });
    expect(evalDrift(simOk.data!.next)).toBe(0);
  });

  it('2. A-13: computeResolvesReworkBySize respects typed openReworkBySize & untypedOpenSlack and matches validateReworkResolution', () => {
    const baseItem = {
      sewingAssignmentId: 'sa-1', spkId: 'spk-1', spkMotifId: 'sm-1', workerId: 'w-1',
      latestInspectedAt: '2026-12-18T00:00:00Z',
    };
    const sa: SewingAssignment = { id: 'sa-1', spkId: 'spk-1', spkMotifId: 'sm-1', workerId: 'w-1', assignedPcs: 10, returnedUnsewnPcs: 0, assignedAt: '2026-12-18T00:00:00Z' };

    const finS3 = createEmptyQcSizeMatrix();
    finS3.S.gradeA = 3;
    expect(computeResolvesReworkBySize({ ...baseItem, openReworkPcs: 2, openReworkBySize: { M: 2 } }, finS3, 3)).toBeUndefined();

    const finS2M1 = createEmptyQcSizeMatrix();
    finS2M1.S.gradeA = 2;
    finS2M1.M.gradeB = 1;
    expect(computeResolvesReworkBySize({ ...baseItem, openReworkPcs: 2, openReworkBySize: { M: 2 } }, finS2M1, 3)).toEqual({ M: 1 });

    // Mixed: M: 2 typed + 2 untyped slack -> S: 3 may only consume the 2 untyped slack
    const mixedOut = computeResolvesReworkBySize({ ...baseItem, openReworkPcs: 4, openReworkBySize: { M: 2 } }, finS3, 3);
    expect(mixedOut).toEqual({ S: 2 });
    const mixedQcs: QcInspection[] = [
      { id: 'qm1', spkId: 'spk-1', spkMotifId: 'sm-1', sewingAssignmentId: sa.id, ...ZERO_QC, reworkSeamPcs: 2, sizeMatrix: { M: { gradeA: 0, gradeB: 0, rework: 2, reject: 0 } }, inspectedAt: '2026-12-18T00:00:00Z' },
      { id: 'qm2', spkId: 'spk-1', spkMotifId: 'sm-1', sewingAssignmentId: sa.id, ...ZERO_QC, reworkSeamPcs: 2, inspectedAt: '2026-12-18T00:01:00Z' },
    ];
    expect(validateReworkResolution({ assignment: sa, qcInspections: mixedQcs, resolvedTotal: 2, resolvedBySize: mixedOut!, finalizedTotal: 3 }).ok).toBe(true);

    // Mixed: S: 1 + M: 2 typed + 1 untyped slack -> S: 3 consumes S: 1 + 1 slack = S: 2
    expect(computeResolvesReworkBySize({ ...baseItem, openReworkPcs: 4, openReworkBySize: { S: 1, M: 2 } }, finS3, 3)).toEqual({ S: 2 });

    // Pure legacy untyped
    const finS1M2 = createEmptyQcSizeMatrix();
    finS1M2.S.gradeA = 1;
    finS1M2.M.reject = 2;
    expect(computeResolvesReworkBySize({ ...baseItem, openReworkPcs: 2, openReworkBySize: {} }, finS1M2, 3)).toEqual({ S: 1, M: 1 });

    // Malformed sum(openReworkBySize) > openReworkPcs still capped at openReworkPcs
    const finS2M2 = createEmptyQcSizeMatrix();
    finS2M2.S.gradeA = 2;
    finS2M2.M.gradeA = 2;
    expect(computeResolvesReworkBySize({ ...baseItem, openReworkPcs: 2, openReworkBySize: { S: 2, M: 2 } }, finS2M2, 4)).toEqual({ S: 2 });
  });

  it('3. A-13 pre-confirm guard, A-22 draft note/permak reset, and A-45 active evidence hint in TabFinalQcSortir', () => {
    expect(buildClearedGradeBDraftPatch({
      ...EMPTY_FINAL_QC_DRAFT, gradeBKainPcs: 2, gradeBCustomReasonLabel: 'Noda', gradeBReasonNote: 'Catatan lama', gradeBSplitMode: true,
    })).toMatchObject({ gradeBReasonNote: '', gradeBCustomReasonLabel: '', gradeBSplitMode: false, gradeBKainPcs: 0 });
    expect(buildClearedZeroCategoryDraftPatch({
      ...EMPTY_FINAL_QC_DRAFT, gradeBReasonNote: 'B', rejectReasonNote: 'R', permakMetersUsed: 1.2,
    }, { totalGradeB: 0, totalRework: 0, totalReject: 0 })).toEqual({
      gradeBReasonNote: '', rejectReasonNote: '', permakMetersUsed: 0,
    });
    expect(buildClearedZeroCategoryDraftPatch(EMPTY_FINAL_QC_DRAFT, { totalGradeB: 0, totalRework: 0, totalReject: 0 })).toBeNull();

    const { state: base, produksi, sm, tailor } = buildFreshZipperSpk({ ALL: 0, S: 5, M: 5, L: 0, XL: 0 });
    const sew = applyAssignSewingWork(base, produksi, {
      spkMotifId: sm.id, workerId: tailor.id, assignedPcs: 10, sizeBreakdown: { S: 5, M: 5 },
    }).data!;
    const rwM = createEmptyQcSizeMatrix();
    rwM.M.rework = 2;
    const state = applyRecordQcInspection(sew.next, produksi, {
      sewingAssignmentId: sew.assignment.id, ...ZERO_QC, reworkSeamPcs: 2, sizeMatrix: rwM,
    }).data!.next;

    const feedback = vi.fn();
    const record = vi.fn(() => ({ ok: true, message: 'OK' }));
    const tree = mountReactTree(React.createElement(TabFinalQcSortir, {
      canWrite: true, spks: state.spks, spkMotifs: state.spkMotifs, models: state.models,
      fabricMotifs: state.fabricMotifs, workers: state.workers, sewingAssignments: [sew.assignment],
      buttoningAssignments: [], qcInspections: state.qcInspections, remnantPermakStocks: state.remnantPermakStocks,
      customerReturns: [], fgBatches: [], selectedSpkMotifId: sm.id,
      onRecordQcInspection: record, onResolveCustomerReturnQc: vi.fn(), onPrintThermalLabels: vi.fn(), onFeedback: feedback,
    }));

    // Enter rework mode & verify validateReworkResolution blocks ConfirmDialog pre-confirm on invalid result
    fireClick(findButton(tree.root, /Periksa|Rework/));
    const input = (id: string) => findNodes(tree.root, (n) => n.type === 'input' && n.props.id === id)[0];
    fireChange(input('final-qc-size-m-grade-a'), '2');
    const spy = vi.spyOn(qcEngine, 'validateReworkResolution').mockReturnValueOnce({ ok: false, message: 'Rincian ukuran rework tidak cocok.' });
    fireSubmit(findNodes(tree.root, (n) => n.type === 'form')[0]);
    expect(spy).toHaveBeenCalled();
    expect(findNodes(tree.root, (n) => n.type === ConfirmDialog && n.props.open === true)).toHaveLength(0);
    expect(feedback).toHaveBeenLastCalledWith({ ok: false, text: 'Rincian ukuran rework tidak cocok.' });
    spy.mockRestore();

    // Valid rework resolution opens ConfirmDialog
    fireSubmit(findNodes(tree.root, (n) => n.type === 'form')[0]);
    const dlg = findNodes(tree.root, (n) => n.type === ConfirmDialog && n.props.open === true)[0];
    expect(dlg).toBeDefined();
    expect(JSON.stringify(dlg.props.details)).toContain('Menyelesaikan Rework');
    (dlg.props.onCancel as () => void)();
    fireChange(input('final-qc-size-m-grade-a'), '0');

    // A-45: active inline evidence hint before submit & showMissingError resets once photo added
    fireChange(input('final-qc-size-s-rework'), '1');
    expect(getTreeText(tree.root)).toContain('Wajib lampirkan minimal 1 foto bukti');
    fireSubmit(findNodes(tree.root, (n) => n.type === 'form')[0]);
    expect(findNodes(tree.root, (n) => n.type === ConfirmDialog && n.props.open === true)).toHaveLength(0);
    const evSection = () => findNodes(tree.root, (n) => n.type === QcEvidencePhotoSection)[0];
    expect(evSection().props.showMissingError).toBe(true);
    (evSection().props.onChange as (next: string[]) => void)(['data:image/png;base64,AAA']);
    expect(evSection().props.showMissingError).toBe(false);
    expect(getTreeText(tree.root)).not.toContain('Wajib lampirkan minimal 1 foto bukti');
    (evSection().props.onChange as (next: string[]) => void)([]);
    expect(evSection().props.showMissingError).toBe(false);
    expect(getTreeText(tree.root)).toContain('Wajib lampirkan minimal 1 foto bukti');

    // A-22: Grade B note, Reject note, and permakMetersUsed clear when category qty drops to 0
    fireChange(input('final-qc-size-s-grade-b'), '1');
    fireChange(input('final-qc-gradeb-note'), 'Noda lama');
    fireChange(input('final-qc-size-s-reject'), '1');
    fireChange(input('final-qc-reject-note'), 'Sobek lama');
    fireChange(input('final-qc-permak-meters'), '0.8');

    fireChange(input('final-qc-size-s-grade-b'), '0');
    fireChange(input('final-qc-size-s-reject'), '0');
    fireChange(input('final-qc-size-s-rework'), '0');

    fireChange(input('final-qc-size-s-grade-b'), '1');
    fireChange(input('final-qc-size-s-reject'), '1');
    fireChange(input('final-qc-size-s-rework'), '1');
    expect(input('final-qc-gradeb-note').props.value).toBe('');
    expect(input('final-qc-reject-note').props.value).toBe('');
    expect(input('final-qc-permak-meters').props.value).toBe('0');
    tree.unmount();

    const silentPatch = vi.fn();
    const solo = mountReactTree(React.createElement(QcGradeBAndRejectSection, { canWrite: true, uninspectedCap: 5, draft: { ...EMPTY_FINAL_QC_DRAFT, gradeBReasonNote: 'Stale note' }, onPatchDraft: noop, onSilentPatchDraft: silentPatch, totalGradeBFromMatrix: 0, totalRejectFromMatrix: 0 }));
    expect(silentPatch).toHaveBeenCalledWith(expect.objectContaining({ gradeBReasonNote: '' }));
    solo.unmount();
  });

  it('4. A-45: renders shortagePcs amber warning in FinalQcButtoningSelector when >= 2 active batches', () => {
    const seed = createInitialAloraState();
    const w = seed.workers[0]!;
    const mkBtn = (id: string, qtyPcs: number, at: string): ButtoningAssignment => ({
      id, spkId: 'spk-x', spkMotifId: 'sm-x', mode: 'combined',
      lubangWorkerId: w.id, pasangWorkerId: w.id, qtyPcs, titikKancing: 5, createdAt: at,
    });
    const twoBatches = [mkBtn('b1', 3, '2026-12-18T01:00:00Z'), mkBtn('b2', 3, '2026-12-18T02:00:00Z')];

    const shortHtml = renderToStaticMarkup(React.createElement(FinalQcButtoningSelector, {
      titikKancing: 5, spkMotifId: 'sm-x', buttoningAssignments: twoBatches, qcInspections: [],
      workers: seed.workers, value: '', onChange: noop, uninspectedCap: 10,
    }));
    expect(shortHtml).toContain('Batch / Operator Proses Kancing');
    expect(shortHtml).toContain('bg-alora-warning-soft');
    expect(shortHtml).toContain('Sisa 4 Pcs belum dikancing dan belum bisa lolos Grade A.');

    const fullHtml = renderToStaticMarkup(React.createElement(FinalQcButtoningSelector, {
      titikKancing: 5, spkMotifId: 'sm-x', buttoningAssignments: twoBatches, qcInspections: [],
      workers: seed.workers, value: '', onChange: noop, uninspectedCap: 6,
    }));
    expect(fullHtml).toContain('Batch / Operator Proses Kancing');
    expect(fullHtml).not.toContain('belum dikancing dan belum bisa lolos Grade A.');

    const singleShortHtml = renderToStaticMarkup(React.createElement(FinalQcButtoningSelector, {
      titikKancing: 5, spkMotifId: 'sm-x', buttoningAssignments: [twoBatches[0]], qcInspections: [],
      workers: seed.workers, value: '', onChange: noop, uninspectedCap: 10,
    }));
    expect(singleShortHtml).toContain('Sisa 7 Pcs belum dikancing dan belum bisa lolos Grade A.');
  });

  it('5. A-31: partial per_pcs FG batch (10 -> scan 5 -> ship 5) displays 5 Pcs in directory and fgScannedIn=5 in spkMetrics', () => {
    const { state: base, produksi, gudang, spk, sm, tailor } = buildFreshZipperSpk({ ALL: 0, S: 20, M: 0, L: 0, XL: 0 });
    const sew = applyAssignSewingWork(base, produksi, {
      spkMotifId: sm.id, workerId: tailor.id, assignedPcs: 20, sizeBreakdown: { S: 20 },
    }).data!;
    let state = applyRecordQcInspection(sew.next, produksi, {
      sewingAssignmentId: sew.assignment.id, ...ZERO_QC, passedGradeAPcs: 20,
    }).data!.next;

    const steamA = applyRecordSteamHandover(state, produksi, {
      spkMotifId: sm.id, steamedPcs: 10, trackingMode: 'per_pcs', sizeLabel: 'S', rackLocation: 'BP-FG-A1',
    }).data!;
    const freshSteam = applyRecordSteamHandover(steamA.next, produksi, {
      spkMotifId: sm.id, steamedPcs: 10, trackingMode: 'per_pcs', sizeLabel: 'S', rackLocation: 'BP-FG-A1',
    }).data!;
    state = freshSteam.next;
    const firstFiveQrs = steamA.units.slice(0, 5).map((u) => u.unitQr);
    state = applyScanInFgBatchOrUnits(state, gudang, { batchId: steamA.batch.id, scannedQrs: firstFiveQrs, rackLocation: 'BP-FG-A1' }).data!.next;
    state = applyRecordFgOutbound(state, gudang, { batchId: steamA.batch.id, qtyPcs: 5, destination: 'Toko', scannedUnitQrs: firstFiveQrs }).data!.next;

    const partialBatch = state.fgBatches.find((b) => b.id === steamA.batch.id)!;
    expect(partialBatch).toMatchObject({ status: 'pending_scan_in', initialPcs: 10, inStockPcs: 0, shippedPcs: 5 });

    const dirBase = {
      fabricTypes: state.fabricTypes, fabricMotifs: state.fabricMotifs, fabricRolls: state.fabricRolls,
      remnantPermakStocks: [], fgBatches: state.fgBatches, inventoryItems: [],
      models: state.models, spks: state.spks, spkMotifs: state.spkMotifs,
    };
    const dirWithUnits = buildWarehouseDirectoryItems({ ...dirBase, fgUnits: state.fgUnits });
    expect(dirWithUnits.find((i) => i.entityId === partialBatch.id)).toMatchObject({
      readyQtyLabel: '5 Pcs', qtyLabel: '5 Pcs (Antre Scan Masuk)', sortQty: 5, isArchivedDepleted: false,
    });
    expect(dirWithUnits.find((i) => i.entityId === freshSteam.batch.id)).toMatchObject({ readyQtyLabel: '10 Pcs', sortQty: 10, isArchivedDepleted: false });

    const dirWithoutUnits = buildWarehouseDirectoryItems(dirBase);
    expect(dirWithoutUnits.find((i) => i.entityId === partialBatch.id)?.readyQtyLabel).toBe('5 Pcs');
    expect(dirWithoutUnits.find((i) => i.entityId === freshSteam.batch.id)?.readyQtyLabel).toBe('10 Pcs');

    const partialGradeB: FinishedGoodsBatch = {
      ...partialBatch, id: 'fgb-b-part', batchQr: 'ALR-B-99001', grade: 'B',
    };
    const row = buildSpkMonitoringRows({
      ...state, spks: [spk], fgBatches: [...state.fgBatches, partialGradeB],
    })[0];
    expect(row.motifs[0]).toMatchObject({ fgScannedInA: 5, fgScannedInB: 5 });
    expect(row.totals).toMatchObject({ fgScannedInA: 5, fgScannedInB: 5 });
    expect(evalDrift(state)).toBe(0);
  });

  it('6. preserves R28.2 exclusive All Size mode across rework quota, resolution, and mixed-size rejection', () => {
    const { state: base, produksi, sm, tailor } = buildFreshZipperSpk({ ALL: 10, S: 0, M: 0, L: 0, XL: 0 });
    const sew = applyAssignSewingWork(base, produksi, {
      spkMotifId: sm.id, workerId: tailor.id, assignedPcs: 10, sizeBreakdown: { ALL: 10 },
    }).data!;
    let state = sew.next;

    const rwAll = createEmptyQcSizeMatrix();
    rwAll.ALL.rework = 4;
    state = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id, ...ZERO_QC, reworkSeamPcs: 4, sizeMatrix: rwAll,
    }).data!.next;
    expect(getAssignmentOpenRework(sew.assignment, state.qcInspections)).toEqual({
      openReworkPcs: 4, openReworkBySize: { ALL: 4 },
    });

    const phantomAll = createEmptyQcSizeMatrix();
    phantomAll.ALL.rework = 7;
    expect(applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id, ...ZERO_QC, reworkSeamPcs: 7, sizeMatrix: phantomAll,
    }).ok).toBe(false);

    const mixedM = createEmptyQcSizeMatrix();
    mixedM.ALL.gradeA = 1;
    mixedM.S.gradeA = 1;
    expect(applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id, ...ZERO_QC, passedGradeAPcs: 2, sizeMatrix: mixedM,
    }).ok).toBe(false);

    const finAll = createEmptyQcSizeMatrix();
    finAll.ALL.gradeA = 3;
    expect(computeResolvesReworkBySize({
      sewingAssignmentId: sew.assignment.id, spkId: sm.spkId, spkMotifId: sm.id, workerId: tailor.id,
      openReworkPcs: 4, openReworkBySize: { ALL: 4 }, latestInspectedAt: '2026-12-18T00:00:00Z',
    }, finAll, 3)).toEqual({ ALL: 3 });

    const resolved = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id, ...ZERO_QC, passedGradeAPcs: 3, sizeMatrix: finAll, resolvesReworkBySize: { ALL: 3 },
    });
    expect(resolved.ok).toBe(true);
    expect(getAssignmentOpenRework(sew.assignment, resolved.data!.next.qcInspections)).toEqual({
      openReworkPcs: 1, openReworkBySize: { ALL: 1 },
    });
    expect(evalDrift(resolved.data!.next)).toBe(0);
  });
});
