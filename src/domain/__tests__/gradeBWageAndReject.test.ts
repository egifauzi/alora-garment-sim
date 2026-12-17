import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { ModelTariffEditorPanel } from '../../features/finance-hpp/ModelTariffEditorPanel';
import { SpkHppAccordion } from '../../features/finance-hpp/SpkHppAccordion';
import {
  getUncompensatedRejectQcs,
  PayrollGradeBAndRejectBanner,
} from '../../features/payroll-borongan/PayrollGradeBAndRejectBanner';
import { PayrollPrintModal } from '../../features/payroll-borongan/PayrollPrintModal';
import { PayrollWorkerDesktopTable } from '../../features/payroll-borongan/PayrollWorkerDesktopTable';
import { resolveRejectDeductionDraft } from '../../features/payroll-borongan/payrollPageHelpers';
import {
  applyPayrollPresetChip,
  isTailorFaultGradeBRow,
  WorkerMobileLedgerCards,
} from '../../features/payroll-borongan/WorkerMobileLedgerCards';
import {
  EMPTY_FINAL_QC_DRAFT,
  QcGradeBAndRejectSection,
  resolveAutoGradeBReason,
} from '../../features/produksi-wip/QcGradeBAndRejectSection';
import { QcInspectionHistoryTable } from '../../features/produksi-wip/QcQueueSidebar';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import { applyRecordQcInspection } from '../../store/qcAndSteamActions';
import {
  applyAssignButtoning,
  applyAssignSewingWork,
  applyCreateMultiMotifSpk,
  applySaveCuttingBreakdown,
} from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { GRADE_B_REASON_LABELS, type PieceRateLedgerRow, type QcInspection } from '../../types';
import { formatRp } from '../../utils/formatters';
import { buildPayrollRangeSummary } from '../payrollEngine';
import { getUninspectedAssignmentPcs, validateQcInspectionInput } from '../quotaGuards';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

function valOf(state: AloraDataset) {
  return calculateFactoryValuation({
    models: state.models, motifs: state.fabricMotifs, rolls: state.fabricRolls,
    spks: state.spks, spkMotifs: state.spkMotifs, qcInspections: state.qcInspections,
    fgBatches: state.fgBatches, outboundLogs: state.outboundLogs, customerReturns: state.customerReturns,
    inventoryItems: state.inventoryItems, inventoryTransactions: state.inventoryTransactions,
    pieceRateLedger: state.pieceRateLedger, wasteLogs: state.wasteLogs,
  });
}

function buildActiveFloorForQc() {
  let state = createInitialAloraState();
  const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
  const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
  const finance = state.users.find((u) => u.role === 'admin_finance')!;
  const owner = state.users.find((u) => u.role === 'owner')!;
  const spkRes = applyCreateMultiMotifSpk(state, koord, {
    modelId: 'mdl-melisa', titikKancing: 5, motifs: [{ motifId: 'mtf-polka-navy', targetRolls: 2 }],
  });
  state = spkRes.data!.next;
  const spk = spkRes.data!.spk;
  const sm = state.spkMotifs.find((m) => m.spkId === spk.id)!;
  state = applySaveCuttingBreakdown(state, produksi, {
    spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 10, M: 10, L: 10, XL: 10 },
  }).data!;
  const sew = applyAssignSewingWork(state, produksi, {
    spkMotifId: sm.id, workerId: 'wrk-asep', assignedPcs: 40, sizeBreakdown: { S: 10, M: 10, L: 10, XL: 10 },
  });
  state = sew.data!.next;
  const btn = applyAssignButtoning(state, produksi, {
    spkMotifId: sm.id, mode: 'combined', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-yani', qtyPcs: 40,
  });
  state = btn.data!.next;
  return { state, produksi, finance, owner, spk, sm, sa: sew.data!.assignment };
}

describe('Package 3 & 4.5 — Grade B Reason, Payroll Highlight, Reject Reminder, Audit & Autofill', () => {
  it('1. Regressions (6) & RBAC (#98): Grade B auto-adjustments by reason + Finance allowed ONLY on Grade B pct settings + Rp 0 drift', () => {
    const { state: base, produksi, finance, owner, sa } = buildActiveFloorForQc();
    const melisa = base.models.find((m) => m.id === 'mdl-melisa')!;

    const finRuleRes = applyAdminAndPayrollHelpers(base, finance, {
      kind: 'settings',
      patch: { gradeBTailorFaultReductionPct: 25, gradeBNonFaultReductionPct: 0, gradeBButtonReductionPct: 10 },
    });
    expect(finRuleRes.ok).toBe(true);
    expect(finRuleRes.data!.next.companySettings.gradeBTailorFaultReductionPct).toBe(25);

    expect(applyAdminAndPayrollHelpers(base, finance, {
      kind: 'settings', patch: { companyName: 'Unauthorized Name', gradeBTailorFaultReductionPct: 15 },
    }).ok).toBe(false);
    expect(applyAdminAndPayrollHelpers(base, finance, {
      kind: 'settings', patch: { enablePayrollModule: false },
    }).ok).toBe(false);
    expect(applyAdminAndPayrollHelpers(base, owner, {
      kind: 'settings', patch: { companyName: 'Alora Garment Atelier', gradeBTailorFaultReductionPct: 20 },
    }).ok).toBe(true);

    const qcFault = applyRecordQcInspection(base, produksi, {
      sewingAssignmentId: sa.id, passedGradeAPcs: 10, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 0, gradeBJahitPcs: 5, gradeBReason: 'kesalahan_penjahit', gradeBReasonNote: 'Jahitan kerah miring',
      idempotencyKey: 'qc-key-fault-1',
    });
    expect(qcFault.ok).toBe(true);
    let state = qcFault.data!.next;
    expect(valOf(state).conservationDriftExactRp).toBe(0);

    const dupRes = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sa.id, passedGradeAPcs: 1, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 0, gradeBJahitPcs: 0, idempotencyKey: 'qc-key-fault-1',
    });
    expect(dupRes.ok).toBe(false);

    const faultRow = state.pieceRateLedger.find(
      (r) => r.qcInspectionId === qcFault.data!.qc.id && r.roleCategory === 'sewing' && r.gradeAttributed === 'B'
    )!;
    const expectedBase = 5 * melisa.sewingRateRp;
    expect(faultRow.unitRateRp).toBe(melisa.sewingRateRp);
    expect(faultRow.adjustmentRp).toBe(-Math.round(expectedBase * 0.2));
    expect(faultRow.grossPayRp).toBe(expectedBase - Math.round(expectedBase * 0.2));
    expect(faultRow.needsTailorFaultAdjustment).toBe(true);
    expect(faultRow.gradeBReason).toBe('kesalahan_penjahit');

    const qcHabis = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sa.id, passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 4, gradeBJahitPcs: 0, gradeBReason: 'habis_bahan', gradeBReasonNote: 'Kain permak motif habis',
    });
    expect(qcHabis.ok).toBe(true);
    state = qcHabis.data!.next;
    expect(valOf(state).conservationDriftExactRp).toBe(0);

    const habisRow = state.pieceRateLedger.find(
      (r) => r.qcInspectionId === qcHabis.data!.qc.id && r.roleCategory === 'sewing' && r.gradeAttributed === 'B'
    )!;
    expect(habisRow.adjustmentRp).toBe(0);
    expect(habisRow.grossPayRp).toBe(4 * melisa.sewingRateRp);
    expect(habisRow.needsTailorFaultAdjustment).toBe(false);
    expect(habisRow.gradeBReason).toBe('habis_bahan');
  });

  it('2. Regression (7): Reject (Tanggung Jawab Penjahit) Rp 0 wage, 0 FG batch, Finance reminder banner, linked deduction & Rp 0 drift', () => {
    const { state: base, produksi, finance, spk, sm, sa } = buildActiveFloorForQc();
    const batchesBefore = base.fgBatches.length;

    const qcRej = applyRecordQcInspection(base, produksi, {
      sewingAssignmentId: sa.id, passedGradeAPcs: 10, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 0, gradeBJahitPcs: 0, rejectTailorPcs: 3, rejectReasonNote: 'Salah potong lengan fatal',
    });
    expect(qcRej.ok).toBe(true);
    let state = qcRej.data!.next;
    expect(valOf(state).conservationDriftExactRp).toBe(0);

    expect(state.fgBatches.length).toBe(batchesBefore);
    const sewRows = state.pieceRateLedger.filter(
      (r) => r.qcInspectionId === qcRej.data!.qc.id && r.roleCategory === 'sewing'
    );
    expect(sewRows).toHaveLength(1);
    expect(sewRows[0].qtyPcs).toBe(10);
    expect(getUninspectedAssignmentPcs(sa, state.qcInspections)).toBe(27);
    expect(state.auditLogs[0].summary).toContain('Reject 3 Pcs (Tanggung Jawab Penjahit');
    expect(getUncompensatedRejectQcs(state.qcInspections).map((q) => q.id)).toContain(qcRej.data!.qc.id);

    const bannerHtml = renderToStaticMarkup(
      React.createElement(PayrollGradeBAndRejectBanner, {
        companySettings: state.companySettings, qcInspections: state.qcInspections,
        sewingAssignments: state.sewingAssignments, workers: state.workers, spks: state.spks,
        spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs,
        pieceRateLedger: state.pieceRateLedger, canEditGradeBRules: true,
        onSaveGradeBRules: () => ({ ok: true, message: 'OK' }),
        onStartRejectDeduction: () => undefined, onFeedback: () => undefined,
      })
    );
    expect(bannerHtml).toContain('Pengingat Potongan Ganti Rugi Barang Reject');
    expect(bannerHtml).toContain('Aturan Penyesuaian Otomatis Grade B');
    expect(bannerHtml).toContain(spk.spkCode);
    expect(bannerHtml).toContain('Reject 3 Pcs');
    expect(bannerHtml).toContain('Salah potong lengan fatal');
    expect(bannerHtml).toContain('Catat Potongan di Slip');
    expect(bannerHtml).toMatch(/\d{2}:\d{2}:\d{2} WIB/);

    const draftRes = resolveRejectDeductionDraft({
      pieceRateLedger: state.pieceRateLedger, workerId: sa.workerId, qcId: qcRej.data!.qc.id,
      spkId: spk.id, spkMotifId: sm.id, suggestedDeductionRp: -20_000,
      suggestedNote: `Potongan ganti rugi Reject 3 Pcs (${spk.spkCode})`,
    });
    expect(draftRes).not.toBeNull();
    expect(draftRes!.draft.linkedRejectQcId).toBe(qcRej.data!.qc.id);
    expect(Number(draftRes!.draft.adjustmentRp)).toBe(-20_000);

    const adjRes = applyAdminAndPayrollHelpers(state, finance, {
      kind: 'adjust_ledger', rowId: draftRes!.draft.rowId, unitRateRp: Number(draftRes!.draft.unitRateRp),
      adjustmentRp: Number(draftRes!.draft.adjustmentRp), adjustmentNote: draftRes!.draft.adjustmentNote,
      linkedRejectQcId: draftRes!.draft.linkedRejectQcId,
    });
    expect(adjRes.ok).toBe(true);
    state = adjRes.data!.next;
    expect(valOf(state).conservationDriftExactRp).toBe(0);
    expect(getUncompensatedRejectQcs(state.qcInspections).some((q) => q.id === qcRej.data!.qc.id)).toBe(false);
    expect(state.qcInspections.find((q) => q.id === qcRej.data!.qc.id)?.rejectCompensatedLedgerRowId).toBe(
      draftRes!.draft.rowId
    );
  });

  it('3. Regression (8) & (14): Payroll desktop/mobile highlight distinction, preset chips, enriched audit trail & A4 Slip Grade B reason', () => {
    const { state: base, produksi, finance, spk, sa } = buildActiveFloorForQc();
    const afterFault = applyRecordQcInspection(base, produksi, {
      sewingAssignmentId: sa.id, passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 0, gradeBJahitPcs: 5, gradeBReason: 'kesalahan_penjahit', gradeBReasonNote: 'Jahitan obras loncat',
    }).data!.next;
    const afterHabis = applyRecordQcInspection(afterFault, produksi, {
      sewingAssignmentId: sa.id, passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 4, gradeBJahitPcs: 0, gradeBReason: 'habis_bahan',
    }).data!.next;

    const faultRow = afterHabis.pieceRateLedger.find(
      (r) => r.spkId === spk.id && r.roleCategory === 'sewing' && r.gradeBReason === 'kesalahan_penjahit'
    )!;
    const habisRow = afterHabis.pieceRateLedger.find(
      (r) => r.spkId === spk.id && r.roleCategory === 'sewing' && r.gradeBReason === 'habis_bahan'
    )!;
    expect(isTailorFaultGradeBRow(faultRow)).toBe(true);
    expect(isTailorFaultGradeBRow(habisRow)).toBe(false);

    const maps = {
      spkMap: new Map(afterHabis.spks.map((s) => [s.id, s])),
      spkMotifMap: new Map(afterHabis.spkMotifs.map((m) => [m.id, m])),
      modelMap: new Map(afterHabis.models.map((m) => [m.id, m])),
      motifMap: new Map(afterHabis.fabricMotifs.map((m) => [m.id, m])),
    };
    const renderBoth = (rows: PieceRateLedgerRow[], editingRowId?: string) => {
      const draft = editingRowId
        ? { rowId: editingRowId, unitRateRp: String(rows[0].unitRateRp), adjustmentRp: '0', adjustmentNote: '' }
        : null;
      const shared = {
        rows, isButtonSection: false, draft, ...maps, currentUser: finance,
        onBeginEdit: () => undefined, onChangeDraft: () => undefined, onSaveEdit: () => undefined,
      };
      return [
        renderToStaticMarkup(React.createElement(PayrollWorkerDesktopTable, shared)),
        renderToStaticMarkup(React.createElement(WorkerMobileLedgerCards, shared)),
      ];
    };

    const pendingFaultRow: PieceRateLedgerRow = { ...faultRow, adjustmentRp: 0, grossPayRp: 5 * faultRow.unitRateRp };
    for (const html of renderBoth([pendingFaultRow])) {
      expect(html).toContain('data-tailor-fault-highlight="true"');
      expect(html).toContain('Perlu penyesuaian — kesalahan penjahit');
      expect(html).toContain('bg-alora-warning-soft');
      expect(html).toContain('border-l-alora-danger');
    }
    for (const html of renderBoth([faultRow])) {
      expect(html).toContain('data-tailor-fault-adjusted="true"');
      expect(html).toContain('Sudah dikoreksi — kesalahan penjahit');
      expect(html).not.toContain('Perlu penyesuaian');
    }
    for (const html of renderBoth([habisRow])) {
      expect(html).not.toContain('data-tailor-fault-highlight="true"');
      expect(html).not.toContain('Perlu penyesuaian — kesalahan penjahit');
      expect(html).toContain(`Alasan Grade B: ${GRADE_B_REASON_LABELS.habis_bahan}`);
    }
    for (const html of renderBoth([faultRow], faultRow.id)) {
      expect(html).toContain('-10%');
      expect(html).toContain('-20%');
      expect(html).toContain('-30%');
      expect(html).toContain('+ Lembur');
    }

    const chip20 = applyPayrollPresetChip(
      faultRow,
      { rowId: faultRow.id, unitRateRp: '6500', adjustmentRp: '0', adjustmentNote: '' },
      '-20%'
    );
    expect(Number(chip20.adjustmentRp)).toBe(-Math.round(5 * 6500 * 0.2));
    expect(chip20.adjustmentNote).toContain('-20%');

    const manualAdj = applyAdminAndPayrollHelpers(afterHabis, finance, {
      kind: 'adjust_ledger', rowId: faultRow.id, unitRateRp: faultRow.unitRateRp,
      adjustmentRp: -10_000, adjustmentNote: 'Koreksi kesepakatan mandor',
    });
    expect(manualAdj.ok).toBe(true);
    const audit = manualAdj.data!.next.auditLogs[0];
    expect(audit.actionCode).toBe('ADJUST_PAYROLL_LEDGER');
    expect(audit.summary).toContain(spk.spkCode);
    expect(audit.summary).toContain(GRADE_B_REASON_LABELS.kesalahan_penjahit);
    expect(audit.summary).toContain('Koreksi kesepakatan mandor');
    expect(audit.summary).toContain(formatRp(faultRow.unitRateRp));

    const summary = buildPayrollRangeSummary({
      ledger: [faultRow, habisRow], workers: afterHabis.workers, fromDate: '2020-01-01', toDate: '2099-12-31',
    });
    const printHtml = renderToStaticMarkup(
      React.createElement(
        AloraStoreProvider,
        null,
        React.createElement(PayrollPrintModal, {
          open: true, mode: 'preview', documentCode: 'REKAP-TEST', subtitle: 'Uji Slip Grade B',
          summary, companySettings: afterHabis.companySettings, spks: afterHabis.spks,
          models: afterHabis.models, currentUser: finance, users: afterHabis.users, onClose: () => undefined,
        })
      )
    );
    expect(printHtml).toContain(`Alasan Grade B: ${GRADE_B_REASON_LABELS.habis_bahan}`);
    expect(printHtml).toContain(`Alasan Grade B: ${GRADE_B_REASON_LABELS.kesalahan_penjahit}`);
    expect(printHtml).toContain('[Grade B]');
  });

  it('4. Regression (13), 4.4, 4.5, 3.1 & (12): Final QC UI, HH:MM:SS history, rework guard, autofill off, HPP status & baselines', () => {
    const { state, spk, sm, sa, owner } = buildActiveFloorForQc();

    expect(resolveAutoGradeBReason({ currentReason: 'cacat_kain_supplier', reasonManuallyPicked: false, gradeBKainPcs: 2, gradeBJahitPcs: 0, routedFromPanelRework: true })).toBe('habis_bahan');
    expect(resolveAutoGradeBReason({ currentReason: 'cacat_kain_supplier', reasonManuallyPicked: false, gradeBKainPcs: 0, gradeBJahitPcs: 2 })).toBe('kesalahan_penjahit');
    expect(resolveAutoGradeBReason({ currentReason: 'habis_bahan', reasonManuallyPicked: false, gradeBKainPcs: 2, gradeBJahitPcs: 0 })).toBe('cacat_kain_supplier');
    expect(resolveAutoGradeBReason({ currentReason: 'rework', reasonManuallyPicked: true, gradeBKainPcs: 0, gradeBJahitPcs: 3 })).toBe('rework');

    expect(validateQcInspectionInput({
      assignment: sa, motifId: sm.motifId, titikKancing: spk.titikKancing,
      buttoningAssignments: state.buttoningAssignments, qcInspections: state.qcInspections,
      pieceRateLedger: state.pieceRateLedger, remnantStocks: state.remnantPermakStocks,
      passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 2, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
    }).ok).toBe(false);

    const sectionHtml = renderToStaticMarkup(
      React.createElement(QcGradeBAndRejectSection, {
        canWrite: true, uninspectedCap: 20,
        draft: { ...EMPTY_FINAL_QC_DRAFT, gradeBJahitPcs: 2, gradeBReason: 'kesalahan_penjahit', rejectTailorPcs: 1 },
        onPatchDraft: () => undefined,
      })
    );
    expect(sectionHtml).toContain('Alasan Grade B');
    expect(sectionHtml).toContain('id="final-qc-gradeb-note"');
    expect(sectionHtml).toContain('>Reject<');
    expect(sectionHtml).toContain('Barang tidak layak jual • Tidak masuk stok Gudang Jadi • Dicatat terpisah pada laporan QC.');
    expect(sectionHtml).not.toContain('Rp 0');
    expect(sectionHtml).not.toContain('Upah jahit');
    expect(sectionHtml).not.toContain('0%');
    expect(sectionHtml).not.toContain('Payroll');
    expect(sectionHtml).toContain('id="final-qc-reject-note"');

    const sampleQc: QcInspection = {
      id: 'qc-hist-1', spkId: spk.id, spkMotifId: sm.id, sewingAssignmentId: sa.id,
      passedGradeAPcs: 8, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
      gradeBKainPcs: 2, gradeBJahitPcs: 0, gradeBReason: 'habis_bahan', gradeBReasonNote: 'Permak habis',
      rejectTailorPcs: 1, rejectReasonNote: 'Sobek fatal', inspectedAt: '2026-12-06T03:05:09.000Z',
    };
    const histHtml = renderToStaticMarkup(
      React.createElement(QcInspectionHistoryTable, {
        qcInspections: [sampleQc], spks: state.spks, spkMotifs: state.spkMotifs, models: state.models,
        fabricMotifs: state.fabricMotifs, sewingAssignments: state.sewingAssignments, workers: state.workers,
      })
    );
    expect(histHtml).toContain(GRADE_B_REASON_LABELS.habis_bahan);
    expect(histHtml).toContain('Permak habis');
    expect(histHtml).toContain('Reject 1 Pcs');
    expect(histHtml).toContain('Sobek fatal');
    expect(histHtml).toContain('10:05:09 WIB');

    const melisa = state.models[0];
    const tariffHtml = renderToStaticMarkup(
      React.createElement(ModelTariffEditorPanel, {
        addingNew: false,
        draft: {
          id: melisa.id, modelCode: melisa.modelCode, modelName: melisa.modelName, category: melisa.category,
          closureType: melisa.closureType, titikKancing: melisa.titikKancing, sewingRateRp: melisa.sewingRateRp,
          cmtRateRp: melisa.cmtRateRp, lubangRatePerTitikRp: melisa.lubangRatePerTitikRp,
          pasangRatePerTitikRp: melisa.pasangRatePerTitikRp, sellingPriceEstimateRp: melisa.sellingPriceEstimateRp,
        },
        onChangeDraft: () => undefined, onSaveClick: () => undefined, onCancel: () => undefined,
      })
    );
    expect(tariffHtml).toContain('<form autoComplete="off"');
    expect((tariffHtml.match(/autoComplete="off"/g) ?? []).length).toBeGreaterThanOrEqual(4);
    expect(tariffHtml).not.toContain('Tarif Grade B');

    const pausedSpk = { ...state.spks[0], status: 'ditunda_kain_cacat' as const, pausedAt: '2026-12-05T08:00:00+07:00' };
    const cuttingSpk = { ...spk, status: 'cutting' as const };
    const hppHtml = renderToStaticMarkup(
      React.createElement(SpkHppAccordion, {
        models: state.models, fabricMotifs: state.fabricMotifs, spks: [pausedSpk, cuttingSpk],
        report: valOf({ ...state, spks: [pausedSpk, cuttingSpk] }), currentUser: owner,
      })
    );
    expect(hppHtml).toContain('Ditunda (Kain Cacat)');
    expect(hppHtml).toContain('Proses Cutting');

    for (const [preset, expectedAsset, expectedCut] of [
      [createInitialAloraState(), 18_074_200, 150],
      [createRichDemoAloraState(), RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS],
    ] as const) {
      const rep = valOf(preset);
      expect(getReconciledAssetDisplayBuckets(rep).totalFactoryAssetRp).toBe(expectedAsset);
      expect(rep.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(expectedCut);
      expect(rep.conservationDriftExactRp).toBe(0);
    }
  });
});
