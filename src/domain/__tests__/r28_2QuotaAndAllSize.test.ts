import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../../components/shared';
import { createInitialAloraState } from '../../data/seedIndex';
import { FgStockDesktopTable } from '../../features/gudang-jadi/FgStockDesktopTable';
import { CuttingMatrixCard } from '../../features/produksi-wip/CuttingMatrixCard';
import { computeCuttingMatrixWarnings } from '../../features/produksi-wip/cuttingMatrixHelpers';
import { OperGarapanModal } from '../../features/produksi-wip/OperGarapanModal';
import { formatAssignmentQcRemainingLabel } from '../../features/produksi-wip/qcOversizeHelpers';
import { QcQueueSidebar } from '../../features/produksi-wip/QcQueueSidebar';
import { QcSizeMatrixSection } from '../../features/produksi-wip/QcSizeMatrixSection';
import { SewingSizeBreakdownInput } from '../../features/produksi-wip/SewingSizeBreakdownInput';
import { TabFinalQcSortir } from '../../features/produksi-wip/TabFinalQcSortir';
import { TabSteamSerahTerima } from '../../features/produksi-wip/TabSteamSerahTerima';
import { buildSpkMonitoringRows } from '../../features/spk-koordinator/spkMetricsHelper';
import { applyScanOutRollsToSpk } from '../../store/fabricActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import {
  applyAssignSewingWork, applyCreateMultiMotifSpk, applySaveCuttingBreakdown,
  applyTransferSewingWork, applyWasteAndPermakHelpers,
} from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import type { QcInspection, SewingAssignment } from '../../types';
import {
  formatCuttingSizeReference, formatGarmentSizeDisplay,
  hasMixedAllAndSizedBreakdown, isAllSizeOnlyBreakdown,
} from '../../utils/sizeBreakdownFormatters';
import {
  computeOpenReworkQueue, createEmptyQcSizeMatrix, formatSizeCountsCompact,
} from '../qcSizeAndReworkEngine';
import {
  getAssignmentQcRemainingSummary, getTransferableAssignmentSizeBreakdown,
  getUntypedTransferCapsBySize,
} from '../sewingSizeQuotaHelper';
import { calculateFactoryValuation } from '../valuationEngine';
import {
  findButton, findNodes, fireChange, fireClick, fireSubmit, getTreeText, mountReactTree,
} from './reactTestHost';

const noop = () => undefined;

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

function buildFreshSpkWithRoll() {
  let state = createInitialAloraState();
  const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
  const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
  const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
  const spkRes = applyCreateMultiMotifSpk(state, koord, {
    modelId: 'mdl-lala', motifs: [{ motifId: 'mtf-crinkle-mocha', targetRolls: 1 }],
  }).data!;
  state = applyScanOutRollsToSpk(spkRes.next, gudang, spkRes.spk.id, ['ALR-R-000302']).data!.next;
  const sm = state.spkMotifs.find((m) => m.spkId === spkRes.spk.id)!;
  const tailors = state.workers.filter((w) => w.isActive && w.workerType === 'penjahit_internal');
  return { state, produksi, spk: spkRes.spk, sm, tailorA: tailors[0], tailorB: tailors[1] };
}

function qcBaseMatrixProps(uninspectedCap: number) {
  return {
    canWrite: true, uninspectedCap, fillableGradeA: uninspectedCap,
    totalGradeA: 0, totalGradeB: 0, totalRework: 0, totalReject: 0,
    permakMetersUsed: 0, permakBalanceMeters: 0, fgTrackingMode: 'batch' as const,
    fgRackLocation: 'BP-FG-A1', gradeBRackLocation: 'BP-FG-GRADE-B',
    onChangeCell: vi.fn(), onFastFillGradeA: vi.fn(), onChangePermakMetersUsed: vi.fn(),
    onChangeFgTrackingMode: vi.fn(), onChangeFgRackLocation: vi.fn(), onChangeGradeBRackLocation: vi.fn(),
  };
}

describe('R28.2 Batch 1B: Quota Guards, A-02 Flexible QC, A-09/A-10 & Exclusive All Size', () => {
  it('1. formats All Size / MIX (Campur) cleanly and enforces exclusive mode in store & CuttingMatrixCard', () => {
    expect(formatGarmentSizeDisplay('ALL')).toBe('All Size');
    expect(formatGarmentSizeDisplay('MIX')).toBe('MIX (Campur)');
    expect(formatGarmentSizeDisplay('M')).toBe('M');
    expect(formatCuttingSizeReference({ ALL: 25, S: 0, M: 0, L: 0, XL: 0 })).toBe('All Size 25');
    expect(formatSizeCountsCompact({ ALL: 12 })).toBe('All Size: 12');
    expect(isAllSizeOnlyBreakdown({ ALL: 10, S: 0, M: 0, L: 0, XL: 0 })).toBe(true);
    expect(hasMixedAllAndSizedBreakdown({ ALL: 10, S: 1, M: 0, L: 0, XL: 0 })).toBe(true);

    const { state, produksi, spk, sm, tailorA } = buildFreshSpkWithRoll();
    const mixedRes = applySaveCuttingBreakdown(state, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 5, S: 5, M: 0, L: 0, XL: 0 },
    });
    expect(mixedRes.ok).toBe(false);
    expect(mixedRes.message).toContain('Tidak boleh mencampur');

    const tree = mountReactTree(React.createElement(CuttingMatrixCard, {
      canWrite: true, activeSpk: spk, motifsInSpk: [sm], fabricMotifs: state.fabricMotifs,
      fabricRolls: state.fabricRolls, remnantPermakStocks: state.remnantPermakStocks,
      onSaveCuttingBreakdown: () => ({ ok: true, message: 'OK' }), onFeedback: noop,
    }));
    const text = getTreeText(tree.root);
    expect(text).not.toContain('Tampilkan ALL');
    expect(text).not.toContain('Sembunyikan ALL');
    expect(text).toContain('Seri S–XL');
    expect(text).toContain('All Size (1 Ukuran)');

    fireClick(findButton(tree.root, 'All Size (1 Ukuran)'));
    expect(findNodes(tree.root, (n) => n.type === ConfirmDialog && n.props.open === true)).toHaveLength(0);
    expect(findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-${sm.id}-ALL`)).toHaveLength(1);
    expect(findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-${sm.id}-M`)).toHaveLength(0);
    expect(getTreeText(tree.root)).toContain('All Size — Satu Ukuran');
    expect(getTreeText(tree.root)).toContain('Satu ukuran standar, bukan campur S–XL');

    fireChange(findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-${sm.id}-ALL`)[0], '20');
    fireClick(findButton(tree.root, 'Seri S–XL'));
    const switchDlg = findNodes(tree.root, (n) => n.type === ConfirmDialog && n.props.open === true && n.props.title === 'Ganti Mode Ukuran Potong?')[0];
    expect(switchDlg).toBeDefined();
    fireClick(findButton(switchDlg, 'Ya, Ganti Mode'));
    expect(findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-${sm.id}-M`)).toHaveLength(1);
    expect(findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-${sm.id}-ALL`)).toHaveLength(0);
    tree.unmount();

    const cutState = applySaveCuttingBreakdown(state, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 15, S: 0, M: 0, L: 0, XL: 0 },
    }).data!;
    const assignedState = applyAssignSewingWork(cutState, produksi, {
      spkMotifId: sm.id, workerId: tailorA.id, assignedPcs: 5, sizeBreakdown: { ALL: 5 },
    }).data!.next;
    expect(applySaveCuttingBreakdown(assignedState, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 15, M: 0, L: 0, XL: 0 },
    }).ok).toBe(false);

    const savedSm = assignedState.spkMotifs.find((m) => m.id === sm.id)!;
    const lockedTree = mountReactTree(React.createElement(CuttingMatrixCard, {
      canWrite: true, activeSpk: assignedState.spks.find((s) => s.id === spk.id),
      motifsInSpk: [savedSm], fabricMotifs: assignedState.fabricMotifs,
      fabricRolls: assignedState.fabricRolls, remnantPermakStocks: assignedState.remnantPermakStocks,
      sewingAssignments: assignedState.sewingAssignments,
      onSaveCuttingBreakdown: () => ({ ok: true, message: 'OK' }), onFeedback: noop,
    }));
    expect(getTreeText(lockedTree.root)).toContain('All Size 15');
    expect(findButton(lockedTree.root, 'Seri S–XL').props.disabled).toBe(true);
    fireClick(findButton(lockedTree.root, 'Ubah / Koreksi'));
    expect(findButton(lockedTree.root, 'Seri S–XL').props.disabled).toBe(true);
    expect(getTreeText(lockedTree.root)).toContain('Mode ukuran terkunci');
    lockedTree.unmount();
  });

  it('2. flows All Size automatically through sewing, QC, steam handover, and FG/SPK views', () => {
    const { state, produksi, spk, sm, tailorA } = buildFreshSpkWithRoll();
    const cutState = applySaveCuttingBreakdown(state, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 12, S: 0, M: 0, L: 0, XL: 0 },
    }).data!;
    const allSm = cutState.spkMotifs.find((m) => m.id === sm.id)!;

    const sewHtml = renderToStaticMarkup(React.createElement(SewingSizeBreakdownInput, {
      idPrefix: 'sew-all', sizes: ['ALL'], capsBySize: { ALL: 12 }, totalCap: 12, value: { ALL: 6 }, onChange: vi.fn(),
    }));
    expect(sewHtml).toContain('All Size (1 Ukuran)');
    expect(sewHtml).toContain('Satu ukuran standar, bukan campur S–XL');

    const qcHtml = renderToStaticMarkup(React.createElement(QcSizeMatrixSection, {
      ...qcBaseMatrixProps(6), activeSizes: ['ALL'], sizeCutBreakdown: allSm.sizeCutBreakdown,
      tailorRemainingBySize: { ALL: 6 }, matrix: createEmptyQcSizeMatrix(),
    }));
    expect(qcHtml).toContain('Sortir QC — All Size (Satu Ukuran)');
    expect(qcHtml).toContain('Permak / Rework');
    expect(qcHtml).not.toContain('Grade A (ALL)');
    expect(qcHtml).not.toContain('Size ALL');

    const qcDone: QcInspection = {
      id: 'qc-all-1', spkId: spk.id, spkMotifId: allSm.id, sewingAssignmentId: 'sew-x',
      passedGradeAPcs: 6, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 0, gradeBJahitPcs: 0, inspectedAt: '2026-12-18T00:00:00Z',
    };
    const steamHtml = renderToStaticMarkup(React.createElement(TabSteamSerahTerima, {
      canWrite: true, spks: [spk], spkMotifs: [allSm], models: cutState.models,
      fabricMotifs: cutState.fabricMotifs, qcInspections: [qcDone], steamEntries: [],
      fgBatches: [], fgUnits: [], onRecordSteamHandover: vi.fn(), onPrintThermalLabels: vi.fn(), onFeedback: noop,
    }));
    expect(steamHtml).toContain('All Size (1 Ukuran)');
    expect(steamHtml).not.toContain('MIX (Campur)');
    expect(steamHtml).not.toContain('Size ALL');

    const sewRes = applyAssignSewingWork(cutState, produksi, {
      spkMotifId: allSm.id, workerId: tailorA.id, assignedPcs: 6, sizeBreakdown: { ALL: 6 },
    }).data!;
    const qcRes = applyRecordQcInspection(sewRes.next, produksi, {
      sewingAssignmentId: sewRes.assignment.id, passedGradeAPcs: 6, reworkSeamPcs: 0,
      reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
    }).data!;
    const steamRes = applyRecordSteamHandover(qcRes.next, produksi, {
      spkMotifId: allSm.id, steamedPcs: 6, trackingMode: 'batch',
    });
    expect(steamRes.ok).toBe(true);
    expect(steamRes.data!.batch.sizeLabel).toBe('ALL');

    const fgHtml = renderToStaticMarkup(React.createElement(FgStockDesktopTable, {
      viewMode: 'scan_in', batches: [steamRes.data!.batch], fgUnits: [], pendingUnitCountByBatch: new Map(),
      spkMap: new Map(cutState.spks.map((s) => [s.id, s])),
      spkMotifMap: new Map(cutState.spkMotifs.map((m) => [m.id, m])),
      modelMap: new Map(cutState.models.map((m) => [m.id, m])),
      motifMap: new Map(cutState.fabricMotifs.map((f) => [f.id, f])),
      canWrite: true, onPrintBatch: vi.fn(), onPrintUnits: vi.fn(), onToggleInspect: vi.fn(), onOpenScanIn: vi.fn(),
    }));
    expect(fgHtml).toContain('Ukuran All Size');
    expect(fgHtml).not.toContain('Ukuran ALL');
    const row = buildSpkMonitoringRows({ ...cutState, spks: [spk] })[0];
    expect(row.motifs[0].sizeSummary).toBe('All Size:12');
    expect(evalDrift(steamRes.data!.next)).toBe(0);
  });

  it('3. A-02: allows flexible per-size QC oversize with amber warning, optional reason & reconciled remaining display', () => {
    const { state: base, produksi, spk, sm, tailorA } = buildFreshSpkWithRoll();
    let state = applySaveCuttingBreakdown(base, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 5, M: 5, L: 5, XL: 0 },
    }).data!;
    const sew = applyAssignSewingWork(state, produksi, {
      spkMotifId: sm.id, workerId: tailorA.id, assignedPcs: 15, sizeBreakdown: { S: 5, M: 5, L: 5 },
    }).data!;
    state = sew.next;

    const mOverTotal = createEmptyQcSizeMatrix();
    mOverTotal.S.gradeA = 16;
    expect(applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id, passedGradeAPcs: 16, reworkSeamPcs: 0,
      reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, sizeMatrix: mOverTotal,
    }).ok).toBe(false);

    const mOverS = createEmptyQcSizeMatrix();
    mOverS.S.gradeA = 8;
    const warnHtml = renderToStaticMarkup(React.createElement(QcSizeMatrixSection, {
      ...qcBaseMatrixProps(15), totalGradeA: 8, activeSizes: ['S', 'M', 'L'],
      tailorRemainingBySize: { S: 5, M: 5, L: 5 }, matrix: mOverS,
    }));
    expect(warnHtml).toContain('bg-alora-warning-soft');
    expect(warnHtml).toContain('S: 8 pcs melebihi jatah 5 pcs');

    const qcTree = mountReactTree(React.createElement(TabFinalQcSortir, {
      canWrite: true, spks: state.spks, spkMotifs: state.spkMotifs, models: state.models,
      fabricMotifs: state.fabricMotifs, workers: state.workers, sewingAssignments: [sew.assignment],
      buttoningAssignments: [], qcInspections: state.qcInspections, remnantPermakStocks: [],
      customerReturns: [], fgBatches: state.fgBatches, selectedSpkMotifId: sm.id,
      onRecordQcInspection: (payload) => {
        const res = applyRecordQcInspection(state, produksi, payload);
        if (res.ok && res.data) { state = res.data.next; return { ok: true, message: res.message, data: res.data.qc }; }
        return { ok: false, message: res.message };
      },
      onResolveCustomerReturnQc: vi.fn(), onPrintThermalLabels: vi.fn(), onFeedback: noop,
    }));
    fireChange(findNodes(qcTree.root, (n) => n.type === 'input' && n.props.id === 'final-qc-grade-a')[0], '8');
    fireSubmit(findNodes(qcTree.root, (n) => n.type === 'form')[0]);
    const dlg = findNodes(qcTree.root, (n) => n.type === ConfirmDialog && n.props.open === true)[0];
    expect((dlg.props.warnings as string[])[0]).toContain('S: 8 pcs melebihi jatah 5 pcs');
    fireChange(findNodes(dlg, (n) => n.type === 'input' && n.props.id === 'final-qc-oversize-reason')[0], 'tukar bundel ukuran di meja jahit');
    const freshDlg = findNodes(qcTree.root, (n) => n.type === ConfirmDialog && n.props.open === true)[0];
    fireClick(findButton(freshDlg, 'Konfirmasi'));
    qcTree.unmount();

    expect(state.qcInspections[state.qcInspections.length - 1].notes).toContain('Alasan selisih ukuran: tukar bundel ukuran di meja jahit');
    const summary = getAssignmentQcRemainingSummary(sew.assignment, state.qcInspections);
    expect(summary).toMatchObject({ totalRemaining: 7, overshootBySize: { S: 3 }, remainingBySize: { M: 5, L: 5 }, hasReconciliationDrift: true });
    expect(formatAssignmentQcRemainingLabel(summary)).toBe('S: 0 (+3 lebih) • M: maks 5 • L: maks 5 (total sisa 7 Pcs)');

    const sidebarHtml = renderToStaticMarkup(React.createElement(QcQueueSidebar, {
      canWrite: true, rows: [{ assignment: sew.assignment, uninspectedPcs: 7 }],
      spks: [spk], spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs,
      workers: state.workers, qcInspections: state.qcInspections, onSelect: vi.fn(),
    }));
    expect(sidebarHtml).toContain('S: 0 (+3 lebih) • M: maks 5 • L: maks 5 (total sisa 7 Pcs)');
    expect(evalDrift(state)).toBe(0);
  });

  it('4. A-09: holds open rework on source tailor during oper and subtracts QC-d sizes from untyped caps', () => {
    const { state: base, produksi, spk, sm, tailorA, tailorB } = buildFreshSpkWithRoll();
    let state = applySaveCuttingBreakdown(base, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 5, M: 5, L: 0, XL: 0 },
    }).data!;
    const sew = applyAssignSewingWork(state, produksi, {
      spkMotifId: sm.id, workerId: tailorA.id, assignedPcs: 10, sizeBreakdown: { S: 5, M: 5 },
    }).data!;
    state = sew.next;
    const rwMatrix = createEmptyQcSizeMatrix();
    rwMatrix.S.rework = 3;
    state = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id, passedGradeAPcs: 0, reworkSeamPcs: 3,
      reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, sizeMatrix: rwMatrix,
    }).data!.next;

    expect(getTransferableAssignmentSizeBreakdown(sew.assignment, state.qcInspections))
      .toMatchObject({ totalTransferable: 7, heldReworkPcs: 3, bySize: { S: 2, M: 5 } });
    expect(applyTransferSewingWork(state, produksi, {
      sourceAssignmentId: sew.assignment.id, targetWorkerId: tailorB.id, transferPcs: 10, transferSizeBreakdown: { S: 5, M: 5 },
    }).ok).toBe(false);
    expect(applyTransferSewingWork(state, produksi, {
      sourceAssignmentId: sew.assignment.id, targetWorkerId: tailorB.id, transferPcs: 3, transferSizeBreakdown: { S: 3 },
    }).ok).toBe(false);

    const okTr = applyTransferSewingWork(state, produksi, {
      sourceAssignmentId: sew.assignment.id, targetWorkerId: tailorB.id, transferPcs: 7, transferSizeBreakdown: { S: 2, M: 5 },
    });
    expect(okTr.ok).toBe(true);
    const openQueue = computeOpenReworkQueue({ sewingAssignments: okTr.data!.sewingAssignments, qcInspections: okTr.data!.qcInspections });
    expect(openQueue.find((q) => q.sewingAssignmentId === sew.assignment.id)?.openReworkPcs).toBe(3);

    const operHtml = renderToStaticMarkup(React.createElement(OperGarapanModal, {
      sourceAssignment: sew.assignment, workers: state.workers, spks: [spk],
      spkMotifs: state.spkMotifs, fabricMotifs: state.fabricMotifs,
      sewingAssignments: state.sewingAssignments, qcInspections: state.qcInspections,
      onTransferSewing: vi.fn(), onFeedback: noop, onClose: noop,
    }));
    expect(operHtml).toContain('Maks 7 Pcs');
    expect(operHtml).toContain('sedang dalam antrean rework');

    const legacyState = applySaveCuttingBreakdown(base, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 10, M: 10, L: 0, XL: 0 },
    }).data!;
    const legacySa: SewingAssignment = {
      id: 'sew-legacy-1', spkId: spk.id, spkMotifId: sm.id, workerId: tailorA.id,
      assignedPcs: 20, returnedUnsewnPcs: 0, assignedAt: '2026-12-17T00:00:00Z',
    };
    const mS10 = createEmptyQcSizeMatrix();
    mS10.S.gradeA = 10;
    const legacyQc: QcInspection = {
      id: 'qc-legacy-1', spkId: spk.id, spkMotifId: sm.id, sewingAssignmentId: legacySa.id,
      passedGradeAPcs: 10, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 0, gradeBJahitPcs: 0, sizeMatrix: mS10, inspectedAt: '2026-12-17T05:00:00Z',
    };
    const legCutSm = legacyState.spkMotifs.find((m) => m.id === sm.id)!;
    expect(getUntypedTransferCapsBySize(legCutSm, [legacySa], 10, [legacyQc])).toEqual({ M: 10 });
    const legDs: AloraDataset = {
      ...legacyState, sewingAssignments: [...legacyState.sewingAssignments, legacySa],
      qcInspections: [...legacyState.qcInspections, legacyQc],
    };
    expect(applyTransferSewingWork(legDs, produksi, {
      sourceAssignmentId: legacySa.id, targetWorkerId: tailorB.id, transferPcs: 10, transferSizeBreakdown: { S: 10 },
    }).ok).toBe(false);
    expect(applyTransferSewingWork(legDs, produksi, {
      sourceAssignmentId: legacySa.id, targetWorkerId: tailorB.id, transferPcs: 10, transferSizeBreakdown: { M: 10 },
    }).ok).toBe(true);
  });

  it('5. A-10, Permak ganda guard & mandatory sizeBreakdown for new sewing assignments', () => {
    const { state: base, produksi, spk, sm, tailorA } = buildFreshSpkWithRoll();
    const cutState = applySaveCuttingBreakdown(base, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 10, M: 0, L: 0, XL: 0 },
    }).data!;
    expect(cutState.fabricRolls.find((r) => r.qrCode === 'ALR-R-000302')!.status).toBe('consumed_in_spk');

    const zeroed = applySaveCuttingBreakdown(cutState, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 },
    });
    expect(zeroed.ok).toBe(true);
    const unlockedRoll = zeroed.data!.fabricRolls.find((r) => r.qrCode === 'ALR-R-000302')!;
    expect(unlockedRoll.status).toBe('issued_to_cutting');
    expect(unlockedRoll.spkId).toBe(spk.id);
    expect(zeroed.data!.spkMotifs.find((m) => m.id === sm.id)!.cuttingCompletedAt).toBeUndefined();
    expect(zeroed.data!.spks.find((s) => s.id === spk.id)!.status).toBe('cutting');

    const withPermak = applyWasteAndPermakHelpers(cutState, produksi, {
      kind: 'permak', motifId: sm.motifId, meters: 1.5, spkId: spk.id,
    }).data!.next;
    expect(applySaveCuttingBreakdown(withPermak, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 },
    }).ok).toBe(false);
    const withWaste = applyWasteAndPermakHelpers(cutState, produksi, {
      kind: 'waste_add', weightKg: 2, spkId: spk.id,
    }).data!.next;
    expect(applySaveCuttingBreakdown(withWaste, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 },
    }).ok).toBe(false);

    const permakWarnings = computeCuttingMatrixWarnings({
      pendingConfirmMotif: withPermak.spkMotifs.find((m) => m.id === sm.id)!,
      drafts: { [sm.id]: { sizes: { ALL: 0, S: 10, M: 0, L: 0, XL: 0 }, permakMetersAdded: 0.5 } },
      fabricRolls: withPermak.fabricRolls, activeSpk: spk,
      remnantPermakStocks: withPermak.remnantPermakStocks,
    });
    expect(permakWarnings.some((w) => w.includes('Saldo saat ini') && w.includes('+ tambah'))).toBe(true);

    expect(applyAssignSewingWork(cutState, produksi, { spkMotifId: sm.id, workerId: tailorA.id, assignedPcs: 5 }).ok).toBe(false);
    expect(applyAssignSewingWork(cutState, produksi, { spkMotifId: sm.id, workerId: tailorA.id, assignedPcs: 5, sizeBreakdown: {} }).ok).toBe(false);
    expect(applyAssignSewingWork(cutState, produksi, { spkMotifId: sm.id, workerId: tailorA.id, assignedPcs: 5, sizeBreakdown: { ALL: 5 } }).ok).toBe(false);
    expect(applyAssignSewingWork(cutState, produksi, { spkMotifId: sm.id, workerId: tailorA.id, assignedPcs: 5, sizeBreakdown: { S: 5 } }).ok).toBe(true);
    expect(evalDrift(zeroed.data!)).toBe(0);
  });
});
