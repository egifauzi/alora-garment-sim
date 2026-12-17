import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { computeAutoGradeBAdjustmentRp } from '../payrollEngine';
import { formatQcGradeBBreakdownLabel } from '../qcGradeBHelper';
import { createEmptyQcSizeMatrix } from '../qcSizeAndReworkEngine';
import { getNetAssignmentSizeBreakdown, getRemainingSewingQuotaBySize } from '../sewingSizeQuotaHelper';
import { calculateFactoryValuation } from '../valuationEngine';
import { applyScanOutRollsToSpk } from '../../store/fabricActions';
import { applyRecordQcInspection } from '../../store/qcAndSteamActions';
import {
  applyAssignSewingWork,
  applyCreateMultiMotifSpk,
  applySaveCuttingBreakdown,
  applyTransferSewingWork,
} from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import {
  computeCuttingMatrixWarnings,
  isCuttingDraftDirty,
} from '../../features/produksi-wip/cuttingMatrixHelpers';
import { CuttingMatrixCard } from '../../features/produksi-wip/CuttingMatrixCard';
import { FinalQcButtoningSelector } from '../../features/produksi-wip/FinalQcButtoningSelector';
import {
  buildSingleReasonGradeBPatch,
  EMPTY_FINAL_QC_DRAFT,
  evaluateMatrixQcValidation,
  QcGradeBAndRejectSection,
  resolveEffectiveGradeBDraftCounts,
} from '../../features/produksi-wip/QcGradeBAndRejectSection';
import { QcSizeMatrixSection } from '../../features/produksi-wip/QcSizeMatrixSection';
import { findButton, findNodes, fireClick, getTreeText, mountReactTree } from './reactTestHost';

function evalDrift(s: AloraDataset): number {
  return calculateFactoryValuation({
    models: s.models,
    motifs: s.fabricMotifs,
    rolls: s.fabricRolls,
    suratJalanReturs: s.suratJalanReturs,
    spks: s.spks,
    spkMotifs: s.spkMotifs,
    qcInspections: s.qcInspections,
    fgBatches: s.fgBatches,
    outboundLogs: s.outboundLogs,
    customerReturns: s.customerReturns,
    inventoryItems: s.inventoryItems,
    inventoryTransactions: s.inventoryTransactions,
    pieceRateLedger: s.pieceRateLedger,
    wasteLogs: s.wasteLogs,
  }).conservationDriftExactRp;
}

function buildFreshSizedCutState() {
  let state = createInitialAloraState();
  const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
  const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
  const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
  const spkRes = applyCreateMultiMotifSpk(state, koord, {
    modelId: 'mdl-lala',
    motifs: [{ motifId: 'mtf-crinkle-mocha', targetRolls: 1 }],
  }).data!;
  state = applyScanOutRollsToSpk(spkRes.next, gudang, spkRes.spk.id, ['ALR-R-000302']).data!.next;
  const sm = state.spkMotifs.find((m) => m.spkId === spkRes.spk.id)!;
  state = applySaveCuttingBreakdown(state, produksi, {
    spkMotifId: sm.id,
    sizeCutBreakdown: { ALL: 0, S: 5, M: 10, L: 8, XL: 2 },
  }).data!;
  const tailors = state.workers.filter((w) => w.isActive && w.workerType === 'penjahit_internal');
  return { state, produksi, spk: spkRes.spk, smId: sm.id, tailorA: tailors[0], tailorB: tailors[1] };
}

describe('R28: Per-Size Sewing/Oper, Cutting Auto-Lock, Per-Size QC Fill & Custom Grade B', () => {
  it('1. enforces per-size sewing assignment caps, legacy untyped mixing, and audit log sizes', () => {
    let { state, produksi, smId, tailorA, tailorB } = buildFreshSizedCutState();

    // Over-cap per size rejected (S only has 5)
    const overSz = applyAssignSewingWork(state, produksi, {
      spkMotifId: smId,
      workerId: tailorA.id,
      assignedPcs: 6,
      sizeBreakdown: { S: 6 },
    });
    expect(overSz.ok).toBe(false);

    // Exact per-size assign succeeds and records sizes in audit log
    const ok1 = applyAssignSewingWork(state, produksi, {
      spkMotifId: smId,
      workerId: tailorA.id,
      assignedPcs: 10,
      sizeBreakdown: { S: 5, M: 5 },
    });
    expect(ok1.ok).toBe(true);
    state = ok1.data!.next;
    expect(ok1.data!.assignment.sizeBreakdown).toEqual({ S: 5, M: 5 });
    expect(state.auditLogs[0].summary).toContain('S: 5');
    expect(state.auditLogs[0].summary).toContain('M: 5');

    // Untyped new assignment rejected; hydrated legacy untyped snapshot (8 pcs) lowers totalRemaining (25 - 10 - 8 = 7)
    expect(applyAssignSewingWork(state, produksi, { spkMotifId: smId, workerId: tailorB.id, assignedPcs: 8 }).ok).toBe(false);
    const spkIdForSm = state.spkMotifs.find((m) => m.id === smId)!.spkId;
    state = { ...state, sewingAssignments: [...state.sewingAssignments, { id: 'sew-leg-1', spkId: spkIdForSm, spkMotifId: smId, workerId: tailorB.id, assignedPcs: 8, returnedUnsewnPcs: 0, assignedAt: '2026-12-17T00:00:00Z' }] };
    const sm = state.spkMotifs.find((m) => m.id === smId)!;
    const quota = getRemainingSewingQuotaBySize(sm, state.sewingAssignments);
    expect(quota.untypedAssignedTotal).toBe(8);
    expect(quota.totalRemaining).toBe(7);
    expect(quota.bySize.S ?? 0).toBe(0);

    // Over totalRemaining rejected even though M=5, L=8 individually sum to 13
    const overTotal = applyAssignSewingWork(state, produksi, {
      spkMotifId: smId,
      workerId: tailorA.id,
      assignedPcs: 8,
      sizeBreakdown: { M: 4, L: 4 },
    });
    expect(overTotal.ok).toBe(false);

    // Exact totalRemaining (7) succeeds
    const ok2 = applyAssignSewingWork(state, produksi, {
      spkMotifId: smId,
      workerId: tailorA.id,
      assignedPcs: 7,
      sizeBreakdown: { M: 3, L: 4 },
    });
    expect(ok2.ok).toBe(true);
    expect(evalDrift(ok2.data!.next)).toBe(0);
  });

  it('2. handles typed & legacy untyped oper garapan with per-size caps', () => {
    let { state, produksi, smId, tailorA, tailorB } = buildFreshSizedCutState();
    const typed = applyAssignSewingWork(state, produksi, {
      spkMotifId: smId,
      workerId: tailorA.id,
      assignedPcs: 8,
      sizeBreakdown: { S: 3, M: 5 },
    }).data!;
    state = typed.next;

    // Over-transfer per size rejected (S only has 3)
    const badTransfer = applyTransferSewingWork(state, produksi, {
      sourceAssignmentId: typed.assignment.id,
      targetWorkerId: tailorB.id,
      transferPcs: 4,
      transferSizeBreakdown: { S: 4 },
    });
    expect(badTransfer.ok).toBe(false);

    // Valid typed transfer updates source returnedSizeBreakdown and target sizeBreakdown
    const goodTransfer = applyTransferSewingWork(state, produksi, {
      sourceAssignmentId: typed.assignment.id,
      targetWorkerId: tailorB.id,
      transferPcs: 4,
      transferSizeBreakdown: { S: 2, M: 2 },
    });
    expect(goodTransfer.ok).toBe(true);
    state = goodTransfer.data!;
    const srcAfter = state.sewingAssignments.find((s) => s.id === typed.assignment.id)!;
    const dst = state.sewingAssignments.find((s) => s.transferredFromId === typed.assignment.id)!;
    expect(srcAfter.returnedSizeBreakdown).toEqual({ S: 2, M: 2 });
    expect(getNetAssignmentSizeBreakdown(srcAfter)).toEqual({ S: 1, M: 3 });
    expect(dst.sizeBreakdown).toEqual({ S: 2, M: 2 });

    // Hydrated legacy untyped transfer creates typed target
    const legacyAssignment = { id: 'sew-leg-2', spkId: state.spkMotifs.find((m) => m.id === smId)!.spkId, spkMotifId: smId, workerId: tailorA.id, assignedPcs: 6, returnedUnsewnPcs: 0, assignedAt: '2026-12-17T00:00:00Z' };
    state = { ...state, sewingAssignments: [...state.sewingAssignments, legacyAssignment] };
    const legacyTransfer = applyTransferSewingWork(state, produksi, {
      sourceAssignmentId: legacyAssignment.id,
      targetWorkerId: tailorB.id,
      transferPcs: 4,
      transferSizeBreakdown: { L: 4 },
    });
    expect(legacyTransfer.ok).toBe(true);
    const legacyDst = legacyTransfer.data!.sewingAssignments.find((s) => s.transferredFromId === legacyAssignment.id)!;
    expect(legacyDst.sizeBreakdown).toEqual({ L: 4 });
  });

  it('3. enforces cutting shrink guard, dirty check, shrink warning & saved auto-lock UI', () => {
    let { state, produksi, spk, smId, tailorA } = buildFreshSizedCutState();
    state = applyAssignSewingWork(state, produksi, {
      spkMotifId: smId,
      workerId: tailorA.id,
      assignedPcs: 4,
      sizeBreakdown: { S: 4 },
    }).data!.next;
    const sm = state.spkMotifs.find((m) => m.id === smId)!;

    // Cannot shrink S below typed assigned qty (4)
    const shrinkRes = applySaveCuttingBreakdown(state, produksi, {
      spkMotifId: smId,
      sizeCutBreakdown: { ALL: 0, S: 3, M: 10, L: 8, XL: 2 },
    });
    expect(shrinkRes.ok).toBe(false);

    expect(isCuttingDraftDirty({ sizes: { ...sm.sizeCutBreakdown }, permakMetersAdded: 0 }, sm)).toBe(false);
    expect(isCuttingDraftDirty({ sizes: { ...sm.sizeCutBreakdown }, permakMetersAdded: 0.5 }, sm)).toBe(true);
    expect(isCuttingDraftDirty({ sizes: { ...sm.sizeCutBreakdown, M: 12 }, permakMetersAdded: 0 }, sm)).toBe(true);

    const warnings = computeCuttingMatrixWarnings({
      pendingConfirmMotif: sm,
      drafts: { [smId]: { sizes: { ALL: 0, S: 4, M: 5, L: 5, XL: 2 }, permakMetersAdded: 0 } },
      fabricRolls: state.fabricRolls,
      activeSpk: spk,
    });
    expect(warnings.some((w) => w.includes('lebih kecil dari total tersimpan sebelumnya'))).toBe(true);

    // Saved motif renders in locked mode with Ubah / Koreksi and no enabled Simpan button
    const tree = mountReactTree(
      React.createElement(CuttingMatrixCard, {
        canWrite: true,
        activeSpk: spk,
        motifsInSpk: [sm],
        fabricMotifs: state.fabricMotifs,
        fabricRolls: state.fabricRolls,
        remnantPermakStocks: state.remnantPermakStocks,
        onSaveCuttingBreakdown: () => ({ ok: true, message: 'OK' }),
        onFeedback: () => undefined,
      }),
    );
    expect(getTreeText(tree.root)).toContain(`Tersimpan: ${sm.totalCutPcs} Pcs`);
    expect(findNodes(tree.root, (n) => n.type === 'button' && getTreeText(n).includes('Simpan') && !n.props.disabled)).toHaveLength(0);
    const mInputLocked = findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-${sm.id}-M`)[0];
    expect(mInputLocked.props.disabled).toBe(true);

    fireClick(findButton(tree.root, 'Ubah / Koreksi'));
    const mInputUnlocked = findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-${sm.id}-M`)[0];
    expect(mInputUnlocked.props.disabled).toBe(false);
    expect(findNodes(tree.root, (n) => n.type === 'button' && getTreeText(n).includes('Batal')).length).toBeGreaterThan(0);
    expect(findButton(tree.root, 'Tersimpan').props.disabled).toBe(true);
    tree.unmount();
  });

  it('4. records custom Grade B lainnya (missing label rejected, fault vs non-fault, mixed, label & Rp 0 drift)', () => {
    let { state, produksi, smId, tailorA } = buildFreshSizedCutState();
    const sew = applyAssignSewingWork(state, produksi, {
      spkMotifId: smId,
      workerId: tailorA.id,
      assignedPcs: 10,
      sizeBreakdown: { M: 10 },
    }).data!;
    state = sew.next;

    // Missing custom label rejected
    const missingLabel = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id,
      passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 1, gradeBJahitPcs: 0,
      gradeBReason: 'lainnya', gradeBReasonBreakdown: { lainnya: 1 },
      gradeBCustomReasonLabel: '   ',
    });
    expect(missingLabel.ok).toBe(false);

    // Non-fault custom lainnya -> gradeBKainPcs & 0% adj
    const nonFault = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id,
      passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 1, gradeBJahitPcs: 0,
      gradeBReason: 'lainnya', gradeBReasonBreakdown: { lainnya: 1 },
      gradeBCustomReasonLabel: 'Noda tinta pabrik', gradeBCustomIsTailorFault: false,
    });
    expect(nonFault.ok).toBe(true);
    state = nonFault.data!.next;
    expect(nonFault.data!.qc.gradeBKainPcs).toBe(1);
    expect(nonFault.data!.qc.gradeBJahitPcs).toBe(0);
    const nfRow = state.pieceRateLedger.find((r) => r.qcInspectionId === nonFault.data!.qc.id && r.gradeAttributed === 'B')!;
    expect(nfRow.adjustmentRp).toBe(0);
    expect(nfRow.needsTailorFaultAdjustment).toBe(false);

    // Tailor-fault custom lainnya -> gradeBJahitPcs & -20% adj
    const fault = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id,
      passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 0, gradeBJahitPcs: 1,
      gradeBReason: 'lainnya', gradeBReasonBreakdown: { lainnya: 1 },
      gradeBCustomReasonLabel: 'Sablon miring', gradeBCustomIsTailorFault: true,
    });
    expect(fault.ok).toBe(true);
    state = fault.data!.next;
    expect(fault.data!.qc.gradeBKainPcs).toBe(0);
    expect(fault.data!.qc.gradeBJahitPcs).toBe(1);
    const fRow = state.pieceRateLedger.find((r) => r.qcInspectionId === fault.data!.qc.id && r.gradeAttributed === 'B')!;
    expect(fRow.adjustmentRp).toBe(-Math.round((fRow.unitRateRp * 20) / 100));
    expect(fRow.needsTailorFaultAdjustment).toBe(true);

    // Mixed cacat_kain_supplier + lainnya
    const mixed = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id,
      passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 1, gradeBJahitPcs: 1,
      gradeBReasonBreakdown: { cacat_kain_supplier: 1, lainnya: 1 },
      gradeBCustomReasonLabel: 'Kancing lepas', gradeBCustomIsTailorFault: true,
    });
    expect(mixed.ok).toBe(true);
    expect(formatQcGradeBBreakdownLabel(mixed.data!.qc)).toBe('Cacat kain dari supplier: 1 Pcs • Kancing lepas: 1 Pcs');
    expect(evalDrift(mixed.data!.next)).toBe(0);

    // Matrix validation blocks silent default when Grade B > 0 and no reason picked
    const sm = state.spkMotifs.find((m) => m.id === smId)!;
    const spk = state.spks.find((s) => s.id === sm.spkId)!;
    const val = evaluateMatrixQcValidation({
      activeSa: sew.assignment, activeSm: sm, activeSpk: spk,
      summary: { totalGradeA: 0, totalGradeB: 1, totalRework: 0, totalReject: 0, gradeABySize: {}, gradeBBySize: { M: 1 }, reworkBySize: {}, rejectBySize: {} },
      draft: EMPTY_FINAL_QC_DRAFT, effGradeB: resolveEffectiveGradeBDraftCounts(EMPTY_FINAL_QC_DRAFT),
      permakBalanceMeters: 0, buttoningAssignments: [], qcInspections: state.qcInspections, remnantPermakStocks: [],
    });
    expect(val?.ok).toBe(false);
    expect(val?.message).toBe('Pilih alasan Grade B terlebih dahulu.');
  });

  it('5. renders buttoning info banner (<=1 batch), per-size QC fill buttons, Grade B dropdown & payroll lainnya recalc', () => {
    const seed = createInitialAloraState();
    const bannerZero = renderToStaticMarkup(
      React.createElement(FinalQcButtoningSelector, {
        titikKancing: 5, spkMotifId: 'spkm-none', buttoningAssignments: [],
        qcInspections: [], workers: seed.workers, value: '', onChange: vi.fn(), uninspectedCap: 10,
      }),
    );
    expect(bannerZero).toContain('Sudah dikancing:');
    expect(bannerZero).toContain('belum ada kloter selesai');
    expect(bannerZero).toContain('Sisa 10 Pcs belum dikancing');

    const oneBatch = seed.buttoningAssignments.find((b) => b.id === 'btn-001')!;
    const bannerOne = renderToStaticMarkup(
      React.createElement(FinalQcButtoningSelector, {
        titikKancing: 5, spkMotifId: oneBatch.spkMotifId, buttoningAssignments: [oneBatch],
        qcInspections: [], workers: seed.workers, value: '', onChange: vi.fn(), uninspectedCap: 100,
      }),
    );
    expect(bannerOne).toContain('1 kloter');

    const emptyMatrix = createEmptyQcSizeMatrix();
    const commonMatrixProps = {
      canWrite: true, matrix: emptyMatrix, uninspectedCap: 12, fillableGradeA: 12,
      totalGradeA: 0, totalGradeB: 0, totalRework: 0, totalReject: 0,
      permakMetersUsed: 0, permakBalanceMeters: 2, fgTrackingMode: 'batch' as const,
      fgRackLocation: 'BP-FG-A1', gradeBRackLocation: 'BP-FG-GRADE-B',
      onChangeCell: vi.fn(), onFastFillGradeA: vi.fn(), onFillSizeGradeA: vi.fn(),
      onChangePermakMetersUsed: vi.fn(), onChangeFgTrackingMode: vi.fn(),
      onChangeFgRackLocation: vi.fn(), onChangeGradeBRackLocation: vi.fn(),
    };
    const multiHtml = renderToStaticMarkup(
      React.createElement(QcSizeMatrixSection, {
        ...commonMatrixProps, activeSizes: ['S', 'M'], tailorRemainingBySize: { S: 5, M: 7 },
      }),
    );
    expect(multiHtml).not.toContain('Isi Sisa ke Grade A');
    expect(multiHtml).toContain('+ Isi Sisa S (5 dr kuota 12)');
    expect(multiHtml).toContain('+ Isi Sisa M (7 dr kuota 12)');
    expect(multiHtml).toContain('Kuota Grade A bersama:');
    expect(multiHtml).toContain('Jatah penjahit (sisa QC):');

    const singleHtml = renderToStaticMarkup(
      React.createElement(QcSizeMatrixSection, {
        ...commonMatrixProps, activeSizes: ['ALL'], tailorRemainingBySize: { ALL: 12 },
      }),
    );
    expect(singleHtml).toContain('Isi Sisa ke Grade A (12)');
    expect(singleHtml).not.toContain('+ Isi Sisa (');

    // Grade B dropdown when targetGradeB === 1 (no 4 wrapped Isi cepat buttons, no split steppers)
    const gbOneHtml = renderToStaticMarkup(
      React.createElement(QcGradeBAndRejectSection, {
        canWrite: true, uninspectedCap: 10, draft: EMPTY_FINAL_QC_DRAFT,
        onPatchDraft: vi.fn(), totalGradeBFromMatrix: 1, totalRejectFromMatrix: 0,
      }),
    );
    expect(gbOneHtml).toContain('Pilih alasan Grade B...');
    expect(gbOneHtml).toContain('id="final-qc-gradeb-reason"');
    expect(gbOneHtml).not.toContain('Isi cepat');
    expect(gbOneHtml).not.toContain('Pecah ke beberapa alasan');
    expect(gbOneHtml).not.toContain('final-qc-gradeb-cacat-kain');

    // Picking lainnya shows custom label input + responsibility toggle pair
    const lainnyaDraft = { ...EMPTY_FINAL_QC_DRAFT, ...buildSingleReasonGradeBPatch(EMPTY_FINAL_QC_DRAFT, 'lainnya', 2) };
    const gbCustomHtml = renderToStaticMarkup(
      React.createElement(QcGradeBAndRejectSection, {
        canWrite: true, uninspectedCap: 10, draft: lainnyaDraft,
        onPatchDraft: vi.fn(), totalGradeBFromMatrix: 2, totalRejectFromMatrix: 0,
      }),
    );
    expect(gbCustomHtml).toContain('id="final-qc-gradeb-custom-label"');
    expect(gbCustomHtml).toContain('Bukan kesalahan penjahit');
    expect(gbCustomHtml).toContain('Kesalahan penjahit');
    expect(gbCustomHtml).toContain('Pecah ke beberapa alasan');

    // payrollEngine computeAutoGradeBAdjustmentRp for lainnya tailor-fault vs non-fault
    const baseRow = { gradeAttributed: 'B' as const, roleCategory: 'sewing' as const, gradeBReason: 'lainnya' as const, qtyPcs: 2, titikKancing: 0 };
    expect(computeAutoGradeBAdjustmentRp({ ...baseRow, needsTailorFaultAdjustment: true }, 10_000, { gradeBTailorFaultReductionPct: 25, gradeBNonFaultReductionPct: 0, gradeBButtonReductionPct: 10 })).toBe(-5_000);
    expect(computeAutoGradeBAdjustmentRp({ ...baseRow, needsTailorFaultAdjustment: false }, 10_000, { gradeBTailorFaultReductionPct: 25, gradeBNonFaultReductionPct: 5, gradeBButtonReductionPct: 10 })).toBe(-1_000);
  });
});
