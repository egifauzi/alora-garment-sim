import React, { useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AloraSelect, ConfirmDialog, NumericInput } from '../../components/shared';
import { createInitialAloraState } from '../../data/seedIndex';
import { FooterGuideButton } from '../../features/auth/FooterGuideButton';
import { TopNavGuideButton } from '../../features/auth/TopNavGuideButton';
import { computeReconciledSharePercents } from '../../features/dashboard/ExecutiveAssetBanner';
import { PayrollPrintModal } from '../../features/payroll-borongan/PayrollPrintModal';
import { PayrollWorkerDesktopTable } from '../../features/payroll-borongan/PayrollWorkerDesktopTable';
import { WorkerMobileLedgerCards } from '../../features/payroll-borongan/WorkerMobileLedgerCards';
import { CuttingMatrixCard } from '../../features/produksi-wip/CuttingMatrixCard';
import { OperGarapanModal } from '../../features/produksi-wip/OperGarapanModal';
import {
  buildSingleReasonGradeBPatch, EMPTY_FINAL_QC_DRAFT, QcGradeBAndRejectSection,
  resolveEffectiveGradeBDraftCounts, type FinalQcDraft,
} from '../../features/produksi-wip/QcGradeBAndRejectSection';
import { QcQueueSidebar } from '../../features/produksi-wip/QcQueueSidebar';
import { TabBagiGarapanKancing } from '../../features/produksi-wip/TabBagiGarapanKancing';
import { TabFinalQcSortir } from '../../features/produksi-wip/TabFinalQcSortir';
import { TabSteamSerahTerima } from '../../features/produksi-wip/TabSteamSerahTerima';
import { ModelCatalogPanel } from '../../features/spk-koordinator/ModelCatalogPanel';
import { applyScanOutRollsToSpk } from '../../store/fabricActions';
import { applyRecordQcInspection } from '../../store/qcAndSteamActions';
import {
  applyAssignSewingWork, applyCreateMultiMotifSpk, applySaveCuttingBreakdown, applyTransferSewingWork,
} from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { FinishedGoodsBatch, MasterModel, PieceRateLedgerRow, QcInspection, SewingAssignment, SpkMotifItem } from '../../types';
import { buildPayrollRangeSummary } from '../payrollEngine';
import { createEmptyQcSizeMatrix } from '../qcSizeAndReworkEngine';
import { getUntypedTransferCapsBySize } from '../sewingSizeQuotaHelper';
import { findButton, findNodes, fireChange, fireClick, fireSubmit, getTreeText, mountReactTree } from './reactTestHost';

interface NodeFs { readFileSync(p: string, e: 'utf8'): string; }
interface NodePath { dirname(p: string): string; resolve(...s: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }
const importBuiltin = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;
async function readSrc(rel: string): Promise<string> {
  const [fs, path, url] = await Promise.all([
    importBuiltin<NodeFs>('node:fs'), importBuiltin<NodePath>('node:path'), importBuiltin<NodeUrl>('node:url'),
  ]);
  return fs.readFileSync(path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..', rel), 'utf8');
}

function makeSizedState(sizes = { ALL: 0, S: 5, M: 5, L: 0, XL: 0 }) {
  let state: AloraDataset = createInitialAloraState();
  const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
  const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
  const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
  const spkRes = applyCreateMultiMotifSpk(state, koord, { modelId: 'mdl-lala', motifs: [{ motifId: 'mtf-crinkle-mocha', targetRolls: 1 }] }).data!;
  state = applyScanOutRollsToSpk(spkRes.next, gudang, spkRes.spk.id, ['ALR-R-000302']).data!.next;
  const sm = state.spkMotifs.find((m) => m.spkId === spkRes.spk.id)!;
  state = applySaveCuttingBreakdown(state, produksi, { spkMotifId: sm.id, sizeCutBreakdown: sizes }).data!;
  const tailors = state.workers.filter((w) => w.isActive && w.workerType === 'penjahit_internal');
  return { state, produksi, spk: spkRes.spk, smId: sm.id, tailorA: tailors[0], tailorB: tailors[1], tailorC: tailors[2] };
}

describe('R28 Review Fixes, Edge Cases & Shell Guards', () => {
  it('1. clears stale Grade B on N->0 transitions (1->0->1, 2->0->2, 3->1, 2->3), post-save QC summary & QcQueueSidebar remaining sizes', () => {
    let latestDraft: FinalQcDraft = EMPTY_FINAL_QC_DRAFT;
    let patchDraftFn: (p: Partial<FinalQcDraft>) => void = () => undefined;
    const Host: React.FC<{ target: number }> = ({ target }) => {
      const [draft, setDraft] = useState<FinalQcDraft>(EMPTY_FINAL_QC_DRAFT);
      latestDraft = draft;
      patchDraftFn = (p) => setDraft((prev) => ({ ...prev, ...p }));
      return React.createElement(QcGradeBAndRejectSection, {
        canWrite: true, uninspectedCap: 10, draft, onPatchDraft: patchDraftFn, totalGradeBFromMatrix: target, totalRejectFromMatrix: 0,
      });
    };

    const tree = mountReactTree(React.createElement(Host, { target: 1 }));
    patchDraftFn({ ...buildSingleReasonGradeBPatch(latestDraft, 'lainnya', 1), gradeBCustomReasonLabel: 'Noda tinta', gradeBCustomIsTailorFault: true });
    expect(resolveEffectiveGradeBDraftCounts(latestDraft).totalGradeB).toBe(1);
    tree.rerender(React.createElement(Host, { target: 0 }));
    expect(resolveEffectiveGradeBDraftCounts(latestDraft).totalGradeB).toBe(0);
    expect(latestDraft.gradeBCustomReasonLabel).toBe('');
    expect(latestDraft.gradeBCustomIsTailorFault).toBe(false);
    tree.rerender(React.createElement(Host, { target: 1 }));
    expect(findNodes(tree.root, (n) => n.type === AloraSelect && n.props.id === 'final-qc-gradeb-reason')[0].props.value).toBe('');

    tree.rerender(React.createElement(Host, { target: 2 }));
    patchDraftFn({ gradeBSplitMode: true, gradeBCacatKainPcs: 1, gradeBKesalahanPenjahitPcs: 1 });
    tree.rerender(React.createElement(Host, { target: 0 }));
    expect(latestDraft.gradeBSplitMode).toBe(false);
    tree.rerender(React.createElement(Host, { target: 2 }));
    expect(findNodes(tree.root, (n) => n.type === AloraSelect && n.props.id === 'final-qc-gradeb-reason')).toHaveLength(1);

    patchDraftFn(buildSingleReasonGradeBPatch(latestDraft, 'habis_bahan', 2));
    tree.rerender(React.createElement(Host, { target: 3 }));
    expect(resolveEffectiveGradeBDraftCounts(latestDraft).habisBahanPcs).toBe(3);
    tree.rerender(React.createElement(Host, { target: 1 }));
    expect(resolveEffectiveGradeBDraftCounts(latestDraft).habisBahanPcs).toBe(1);

    tree.rerender(React.createElement(Host, { target: 3 }));
    patchDraftFn({ gradeBSplitMode: true, gradeBCacatKainPcs: 2, gradeBKesalahanPenjahitPcs: 1, gradeBHabisBahanPcs: 0 });
    tree.rerender(React.createElement(Host, { target: 1 }));
    expect(latestDraft.gradeBSplitMode).toBe(false);
    expect(resolveEffectiveGradeBDraftCounts(latestDraft).totalGradeB).toBe(0);

    tree.rerender(React.createElement(Host, { target: 2 }));
    patchDraftFn({ gradeBSplitMode: true, gradeBCacatKainPcs: 1, gradeBKesalahanPenjahitPcs: 1 });
    tree.rerender(React.createElement(Host, { target: 3 }));
    expect(resolveEffectiveGradeBDraftCounts(latestDraft).totalGradeB).toBe(2);
    tree.unmount();

    let { state, produksi, spk, smId, tailorA } = makeSizedState();
    const sew = applyAssignSewingWork(state, produksi, { spkMotifId: smId, workerId: tailorA.id, assignedPcs: 10, sizeBreakdown: { S: 5, M: 5 } }).data!;
    state = sew.next;
    const qcTree = mountReactTree(React.createElement(TabFinalQcSortir, {
      canWrite: true, spks: state.spks, spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs,
      workers: state.workers, sewingAssignments: [sew.assignment], buttoningAssignments: state.buttoningAssignments,
      qcInspections: state.qcInspections, remnantPermakStocks: state.remnantPermakStocks, customerReturns: [],
      fgBatches: state.fgBatches, selectedSpkMotifId: smId,
      onRecordQcInspection: (payload) => {
        const res = applyRecordQcInspection(state, produksi, payload);
        if (res.ok && res.data) { state = res.data.next; return { ok: true, message: res.message, data: res.data.qc }; }
        return { ok: false, message: res.message };
      },
      onResolveCustomerReturnQc: () => ({ ok: true, message: 'OK' }),
      onPrintThermalLabels: () => undefined, onFeedback: () => undefined,
    }));
    fireChange(findNodes(qcTree.root, (n) => n.type === 'input' && n.props.id === 'final-qc-size-s-grade-b')[0], '1');
    const reasonSel = findNodes(qcTree.root, (n) => n.type === AloraSelect && n.props.id === 'final-qc-gradeb-reason')[0];
    (reasonSel.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: 'kesalahan_penjahit' } });
    fireChange(findNodes(qcTree.root, (n) => n.type === 'input' && n.props.id === 'final-qc-size-s-grade-b')[0], '0');
    fireChange(findNodes(qcTree.root, (n) => n.type === 'input' && n.props.id === 'final-qc-grade-a')[0], '5');
    fireSubmit(findNodes(qcTree.root, (n) => n.type === 'form')[0]);
    fireClick(findButton(findNodes(qcTree.root, (n) => n.type === ConfirmDialog && n.props.open === true)[0], 'Konfirmasi'));
    const text = getTreeText(qcTree.root);
    expect(text).toContain('Tersimpan: Lolos Grade A 5 Pcs • Sisa Belum QC: 5 Pcs');
    expect(text).not.toContain('Tersimpan: Lolos Grade A 5 Pcs, Grade B');
    qcTree.unmount();

    const partialQc: QcInspection = {
      id: 'qc-part', spkId: spk.id, spkMotifId: smId, sewingAssignmentId: sew.assignment.id,
      passedGradeAPcs: 4, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
      inspectedAt: '2026-12-17T08:00:00Z',
      sizeMatrix: { ...createEmptyQcSizeMatrix(), S: { gradeA: 4, gradeB: 0, rework: 0, reject: 0 } },
    };
    const sidebarHtml = renderToStaticMarkup(React.createElement(QcQueueSidebar, {
      canWrite: true, rows: [{ assignment: sew.assignment, uninspectedPcs: 6 }],
      spks: state.spks, spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs,
      workers: state.workers, qcInspections: [partialQc], onSelect: () => undefined,
    }));
    expect(sidebarHtml).toContain('S: 1 • M: 5');
    expect(sidebarHtml).not.toContain('S: 5');
  });

  it('2. rejects store-level 0/N matrix Grade B without reason', () => {
    const { state, produksi, smId, tailorA } = makeSizedState();
    const sew = applyAssignSewingWork(state, produksi, { spkMotifId: smId, workerId: tailorA.id, assignedPcs: 5, sizeBreakdown: { S: 5 } }).data!;
    const res = applyRecordQcInspection(sew.next, produksi, {
      sewingAssignmentId: sew.assignment.id, passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
      sizeMatrix: { ...createEmptyQcSizeMatrix(), S: { gradeA: 0, gradeB: 2, rework: 0, reject: 0 } },
    });
    expect(res.ok).toBe(false);
    expect(res.message).toBe('Pilih alasan Grade B terlebih dahulu.');
  });

  it('3. skips no-op SAVE_CUTTING log and blocks sync double-confirm & stale-confirm in CuttingMatrixCard', () => {
    const { state, produksi, spk, smId } = makeSizedState();
    const smBefore = state.spkMotifs.find((m) => m.id === smId)!;
    const noop = applySaveCuttingBreakdown(state, produksi, { spkMotifId: smId, sizeCutBreakdown: { ...smBefore.sizeCutBreakdown } });
    expect(noop.ok).toBe(true);
    expect(noop.message).toBe('Tidak ada perubahan pada realisasi potong.');
    expect(noop.data!.auditLogs.length).toBe(state.auditLogs.length);
    expect(noop.data!.spkMotifs.find((m) => m.id === smId)!.cuttingCompletedAt).toBe(smBefore.cuttingCompletedAt);

    const onSave = vi.fn(() => ({ ok: true, message: 'OK' }));
    const renderCard = (motifs: SpkMotifItem[]) => React.createElement(CuttingMatrixCard, {
      canWrite: true, activeSpk: spk, motifsInSpk: motifs, fabricMotifs: state.fabricMotifs,
      fabricRolls: state.fabricRolls, remnantPermakStocks: state.remnantPermakStocks,
      onSaveCuttingBreakdown: onSave, onFeedback: () => undefined,
    });
    const tree = mountReactTree(renderCard([smBefore]));
    fireClick(findButton(tree.root, 'Ubah / Koreksi'));
    fireChange(findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-permak-${smId}`)[0], '1.5');
    fireClick(findButton(tree.root, 'Simpan'));
    const confirmBtn = findButton(findNodes(tree.root, (n) => n.type === ConfirmDialog && n.props.open === true)[0], 'Konfirmasi');
    fireClick(confirmBtn);
    fireClick(confirmBtn);
    expect(onSave).toHaveBeenCalledTimes(1);

    onSave.mockClear();
    fireClick(findButton(tree.root, 'Ubah / Koreksi'));
    fireChange(findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-${smId}-M`)[0], '8');
    fireClick(findButton(tree.root, 'Simpan'));
    tree.rerender(renderCard([{ ...smBefore, sizeCutBreakdown: { ...smBefore.sizeCutBreakdown, M: 8 }, totalCutPcs: 13 }]));
    fireClick(findButton(findNodes(tree.root, (n) => n.type === ConfirmDialog && n.props.open === true)[0], 'Konfirmasi'));
    expect(onSave).not.toHaveBeenCalled();
    expect(findNodes(tree.root, (n) => n.type === ConfirmDialog && n.props.open === true)).toHaveLength(0);
    tree.unmount();
  });

  it('4. caps untyped Oper Garapan, rejects omitted breakdown on typed oper, hides mixed Isi Semua & keeps Oper draft', () => {
    let { state, produksi, smId, tailorA, tailorB, tailorC } = makeSizedState();
    const typedA = applyAssignSewingWork(state, produksi, { spkMotifId: smId, workerId: tailorA.id, assignedPcs: 5, sizeBreakdown: { S: 5 } }).data!;
    state = typedA.next;
    expect(applyAssignSewingWork(state, produksi, { spkMotifId: smId, workerId: tailorB.id, assignedPcs: 5 }).ok).toBe(false);
    const untypedAssignment: SewingAssignment = { id: 'sew-leg-b', spkId: state.spkMotifs.find((m) => m.id === smId)!.spkId, spkMotifId: smId, workerId: tailorB.id, assignedPcs: 5, returnedUnsewnPcs: 0, assignedAt: '2026-12-17T00:00:00Z' };
    state = { ...state, sewingAssignments: [...state.sewingAssignments, untypedAssignment] };
    const untypedB = { assignment: untypedAssignment };
    const sm = state.spkMotifs.find((m) => m.id === smId)!;
    expect(getUntypedTransferCapsBySize(sm, state.sewingAssignments, 5)).toEqual({ M: 5 });

    expect(applyTransferSewingWork(state, produksi, { sourceAssignmentId: untypedB.assignment.id, targetWorkerId: tailorC.id, transferPcs: 4, transferSizeBreakdown: { S: 4 } }).ok).toBe(false);
    expect(applyTransferSewingWork(state, produksi, { sourceAssignmentId: untypedB.assignment.id, targetWorkerId: tailorC.id, transferPcs: 4, transferSizeBreakdown: { XL: 4 } }).ok).toBe(false);
    const omitTyped = applyTransferSewingWork(state, produksi, { sourceAssignmentId: typedA.assignment.id, targetWorkerId: tailorC.id, transferPcs: 2 });
    expect(omitTyped.ok).toBe(false);
    expect(omitTyped.message).toContain('Rincian ukuran wajib diisi');

    const validM = applyTransferSewingWork(state, produksi, { sourceAssignmentId: untypedB.assignment.id, targetWorkerId: tailorC.id, transferPcs: 4, transferSizeBreakdown: { M: 4 } });
    expect(validM.ok).toBe(true);
    const cutEdit = applySaveCuttingBreakdown(validM.data!, produksi, { spkMotifId: smId, sizeCutBreakdown: { ALL: 0, S: 5, M: 6, L: 0, XL: 0 } });
    expect(cutEdit.ok).toBe(true);

    const bagiHtml = renderToStaticMarkup(React.createElement(TabBagiGarapanKancing, {
      canWrite: true, spks: state.spks, spkMotifs: cutEdit.data!.spkMotifs, models: state.models,
      fabricMotifs: state.fabricMotifs, workers: state.workers, sewingAssignments: cutEdit.data!.sewingAssignments,
      buttoningAssignments: [], qcInProcessLogs: [], qcInspections: [], selectedSpkMotifId: smId,
      onOpenWorkerModal: () => undefined, onAssignSewing: () => ({ ok: true, message: 'OK' }),
      onTransferSewing: () => ({ ok: true, message: 'OK' }), onAssignButtoning: () => ({ ok: true, message: 'OK' }),
      onRecordQcInProcessLog: () => ({ ok: true, message: 'OK' }), onFeedback: () => undefined,
    }));
    expect(bagiHtml).not.toContain('Isi Semua (');

    const renderOper = (workers: AloraDataset['workers'], src: SewingAssignment = untypedB.assignment) =>
      React.createElement(OperGarapanModal, {
        sourceAssignment: src, workers, spks: state.spks, spkMotifs: state.spkMotifs,
        fabricMotifs: state.fabricMotifs, sewingAssignments: state.sewingAssignments, qcInspections: [],
        onTransferSewing: () => ({ ok: true, message: 'OK' }), onFeedback: () => undefined, onClose: () => undefined,
      });
    const operTree = mountReactTree(renderOper(state.workers));
    fireChange(findNodes(operTree.root, (n) => n.type === 'input' && n.props.id === 'oper-transfer-size-m')[0], '2');
    operTree.rerender(renderOper([...state.workers, { ...tailorC, id: 'wrk-extra-99', workerCode: 'JHT-99', fullName: 'Penjahit Baru' }]));
    expect(findNodes(operTree.root, (n) => n.type === 'input' && n.props.id === 'oper-transfer-size-m')[0].props.value).toBe('2');
    operTree.unmount();
  });

  it('5. renders gradeBCustomReasonLabel in Payroll desktop table, mobile cards & A4 print modal', () => {
    const seed = createInitialAloraState();
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const worker = seed.workers.find((w) => w.workerType === 'penjahit_internal')!;
    const spk = seed.spks[0];
    const sm = seed.spkMotifs.find((m) => m.spkId === spk.id)!;
    const base = {
      qcInspectionId: 'qc-x', spkId: spk.id, spkMotifId: sm.id, modelId: spk.modelId, workerId: worker.id,
      roleCategory: 'sewing' as const, gradeAttributed: 'B' as const, qtyPcs: 2, titikKancing: 0,
      unitRateRp: 10_000, gradeBReason: 'lainnya' as const, status: 'unpaid' as const, earnedAt: '2026-12-17T08:00:00Z',
    };
    const rows: PieceRateLedgerRow[] = [
      { ...base, id: 'prl-nf', gradeBCustomReasonLabel: 'Noda tinta pabrik', needsTailorFaultAdjustment: false, adjustmentRp: 0, grossPayRp: 20_000 },
      { ...base, id: 'prl-fp', gradeBCustomReasonLabel: 'Sablon miring', needsTailorFaultAdjustment: true, adjustmentRp: 0, grossPayRp: 20_000 },
      { ...base, id: 'prl-fc', gradeBCustomReasonLabel: 'Jahitan melintir', needsTailorFaultAdjustment: true, adjustmentRp: -4_000, grossPayRp: 16_000 },
    ];
    const shared = {
      rows, isButtonSection: false, draft: null, currentUser: finance, companySettings: seed.companySettings,
      spkMap: new Map(seed.spks.map((s) => [s.id, s])), spkMotifMap: new Map(seed.spkMotifs.map((m) => [m.id, m])),
      modelMap: new Map(seed.models.map((m) => [m.id, m])), motifMap: new Map(seed.fabricMotifs.map((m) => [m.id, m])),
      onBeginEdit: () => undefined, onChangeDraft: () => undefined, onSaveEdit: () => undefined,
    };
    for (const html of [
      renderToStaticMarkup(React.createElement(PayrollWorkerDesktopTable, shared)),
      renderToStaticMarkup(React.createElement(WorkerMobileLedgerCards, shared)),
    ]) {
      for (const expected of ['Noda tinta pabrik', 'Sablon miring', 'Jahitan melintir', 'Perlu penyesuaian', 'Sudah dikoreksi']) {
        expect(html).toContain(expected);
      }
      expect(html).not.toContain('Alasan lainnya');
    }
    const summary = buildPayrollRangeSummary({ ledger: rows, workers: seed.workers, fromDate: '2026-12-01', toDate: '2026-12-31' });
    const printHtml = renderToStaticMarkup(React.createElement(AloraStoreProvider, null, React.createElement(PayrollPrintModal, {
      open: true, documentCode: 'REKAP-R28', subtitle: 'Uji Custom', summary, companySettings: seed.companySettings,
      spks: seed.spks, models: seed.models, currentUser: finance, users: seed.users, onClose: () => undefined,
    })));
    for (const lbl of ['Noda tinta pabrik', 'Sablon miring', 'Jahitan melintir']) {
      expect(printHtml.split(lbl).length - 1).toBeGreaterThanOrEqual(2);
    }
    expect(printHtml).not.toContain('Alasan lainnya');
  });

  it('6. verifies share percents, guide toggle, ModelCatalogPanel, Steam reset & shell/grid nits', async () => {
    const kaya = computeReconciledSharePercents([59_725_000, 11_394_000, 23_816_145, 9_085_374], 104_020_519);
    expect(kaya.reduce((s, p) => s + Number.parseInt(p, 10), 0)).toBe(100);
    expect(computeReconciledSharePercents([1, 1, 1], 3)).toEqual(['34%', '33%', '33%']);
    expect(computeReconciledSharePercents([0, 0, 0], 0)).toEqual(['0%', '0%', '0%']);
    expect(computeReconciledSharePercents([-50, Number.NaN, 100], 100)).toEqual(['0%', '0%', '100%']);
    expect(computeReconciledSharePercents([10, 20], -5)).toEqual(['0%', '0%']);

    const topBtnHtml = renderToStaticMarkup(React.createElement(TopNavGuideButton, { onClick: () => undefined }));
    const footBtnHtml = renderToStaticMarkup(React.createElement(FooterGuideButton, { onClick: () => undefined }));
    expect(topBtnHtml).toContain('hidden');
    expect(topBtnHtml).toContain('lg:inline-flex');
    expect(footBtnHtml).toContain('lg:hidden');

    const zeroBtnModel: MasterModel = { ...createInitialAloraState().models[0], id: 'mdl-z0', modelCode: 'Z0', closureType: 'zipper', titikKancing: 0 };
    const catHtml = renderToStaticMarkup(React.createElement(ModelCatalogPanel, {
      canWrite: false, models: [zeroBtnModel], onAddNew: () => undefined, onEditModel: () => undefined,
    }));
    expect(catHtml).not.toContain('0 Titik');
    expect(catHtml.toLowerCase()).not.toContain('(baca saja)');

    const [steamSrc, shellSrc, cssSrc, mobileCutSrc, qcMatrixSrc, qcGbSrc] = await Promise.all([
      readSrc('features/produksi-wip/TabSteamSerahTerima.tsx'),
      readSrc('features/auth/AppShell.tsx'),
      readSrc('index.css'),
      readSrc('features/produksi-wip/CuttingMatrixMobileCard.tsx'),
      readSrc('features/produksi-wip/QcSizeMatrixSection.tsx'),
      readSrc('features/produksi-wip/QcGradeBAndRejectSection.tsx'),
    ]);
    expect(steamSrc).toContain('setSteamedPcs(Math.max(0, prevAvailable - targetSteamedPcs))');
    expect(shellSrc).toContain('{companySettings.companyName} SIM');
    expect(cssSrc).toContain('@media (max-width: 1023px) and (max-height: 500px) and (orientation: landscape)');
    expect(mobileCutSrc).toContain('min-w-0 space-y-3');
    expect(mobileCutSrc).toContain('showStepper={!isSavedLocked}');
    expect(qcMatrixSrc).not.toContain('xl:grid');
    expect(qcMatrixSrc).not.toContain('xl:contents');
    expect(qcMatrixSrc).toContain('alora-odd-last-full-all');
    expect(qcGbSrc).toContain('alora-odd-last-full-all');

    const seed = createInitialAloraState();
    const spk = seed.spks[0];
    const sm = seed.spkMotifs.find((m) => m.spkId === spk.id)!;
    const qcDone: QcInspection = {
      id: 'qc-stm', spkId: spk.id, spkMotifId: sm.id, sewingAssignmentId: 'sew-stm',
      passedGradeAPcs: 10, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
      inspectedAt: '2026-12-17T08:00:00Z',
    };
    const dummyBatch: FinishedGoodsBatch = {
      id: 'fgb-t', batchQr: 'ALR-FG-T1', spkId: spk.id, spkMotifId: sm.id, grade: 'A',
      trackingMode: 'batch', sizeLabel: 'MIX', rackLocation: 'BP-FG-A1', initialPcs: 4,
      inStockPcs: 0, shippedPcs: 0, status: 'pending_scan_in', createdAt: '2026-12-17T08:00:00Z',
    };
    const steamTree = mountReactTree(React.createElement(TabSteamSerahTerima, {
      canWrite: true, spks: [spk], spkMotifs: [sm], models: seed.models, fabricMotifs: seed.fabricMotifs,
      qcInspections: [qcDone], steamEntries: [], fgBatches: [], fgUnits: [],
      onRecordSteamHandover: () => ({ ok: true, message: 'OK', data: { batch: dummyBatch, units: [] } }),
      onPrintThermalLabels: () => undefined, onFeedback: () => undefined,
    }));
    const numNode = () => findNodes(steamTree.root, (n) => n.type === NumericInput && n.props.id === 'steam-pcs')[0];
    const qtyInput = () => findNodes(steamTree.root, (n) => n.type === 'input' && n.props['aria-label'] === 'Jumlah Label Batch (Pcs)')[0];
    expect(numNode().props.value).toBe(10);
    fireChange(qtyInput(), '4');
    expect(numNode().props.value).toBe(4);
    fireSubmit(findNodes(steamTree.root, (n) => n.type === 'form')[0]);
    fireClick(findButton(findNodes(steamTree.root, (n) => n.type === ConfirmDialog && n.props.open === true)[0], 'Konfirmasi'));
    expect(numNode().props.value).toBe(6);
    expect(qtyInput().props.value).toBe('6');
    steamTree.unmount();
  });
});
