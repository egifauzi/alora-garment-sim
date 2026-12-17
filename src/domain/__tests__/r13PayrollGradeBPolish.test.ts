import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPLASH_TRANSITION_EFFECT } from '../../components/splash/splashTransitionConfig';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { PayrollGradeBAndRejectBanner } from '../../features/payroll-borongan/PayrollGradeBAndRejectBanner';
import { PayrollPrintModal } from '../../features/payroll-borongan/PayrollPrintModal';
import { PayrollWorkerDesktopTable } from '../../features/payroll-borongan/PayrollWorkerDesktopTable';
import { isTailorFaultGradeBRow, WorkerMobileLedgerCards } from '../../features/payroll-borongan/WorkerMobileLedgerCards';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import { applyRecordQcInspection } from '../../store/qcAndSteamActions';
import {
  applyAssignButtoning, applyAssignSewingWork, applyCreateMultiMotifSpk, applySaveCuttingBreakdown,
} from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { PieceRateLedgerRow } from '../../types';
import { buildPayrollRangeSummary } from '../payrollEngine';
import {
  formatPayrollGradeBReasonNote, isTailorFaultAdjusted, isTailorFaultPendingAdjustment,
  parseGradeBPercentInput, validateGradeBRuleDrafts,
} from '../qcGradeBHelper';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

function valOf(state: AloraDataset) {
  return calculateFactoryValuation({
    models: state.models, motifs: state.fabricMotifs, rolls: state.fabricRolls,
    suratJalanReturs: state.suratJalanReturs, spks: state.spks, spkMotifs: state.spkMotifs,
    qcInspections: state.qcInspections, fgBatches: state.fgBatches, outboundLogs: state.outboundLogs,
    customerReturns: state.customerReturns, inventoryItems: state.inventoryItems,
    inventoryTransactions: state.inventoryTransactions, pieceRateLedger: state.pieceRateLedger,
    wasteLogs: state.wasteLogs,
  });
}

function renderLedgerSurfaces(dataset: AloraDataset, row: PieceRateLedgerRow) {
  const finance = dataset.users.find((u) => u.role === 'admin_finance')!;
  const shared = {
    rows: [row], isButtonSection: false, draft: null, currentUser: finance,
    companySettings: dataset.companySettings,
    spkMap: new Map(dataset.spks.map((s) => [s.id, s])),
    spkMotifMap: new Map(dataset.spkMotifs.map((m) => [m.id, m])),
    modelMap: new Map(dataset.models.map((m) => [m.id, m])),
    motifMap: new Map(dataset.fabricMotifs.map((m) => [m.id, m])),
    onBeginEdit: () => undefined, onChangeDraft: () => undefined, onSaveEdit: () => undefined,
  };
  const summary = buildPayrollRangeSummary({
    ledger: [row], workers: dataset.workers, fromDate: '2020-01-01', toDate: '2099-12-31', includePaid: true,
  });
  return {
    desktopHtml: renderToStaticMarkup(React.createElement(PayrollWorkerDesktopTable, shared)),
    mobileHtml: renderToStaticMarkup(React.createElement(WorkerMobileLedgerCards, shared)),
    printHtml: renderToStaticMarkup(
      React.createElement(
        AloraStoreProvider, null,
        React.createElement(PayrollPrintModal, {
          open: true, mode: 'preview', documentCode: 'REKAP-R13', subtitle: 'Uji R13 Grade B',
          summary, companySettings: dataset.companySettings, spks: dataset.spks,
          models: dataset.models, currentUser: finance, users: dataset.users, onClose: () => undefined,
        }),
      ),
    ),
  };
}

describe('R13 — Payroll Grade B Strict Validation & Resolved Tailor-Fault State', () => {
  it('1. Bug (1): rejects abc/20abc/empty/-10/150 across all 3 Grade B percent fields, guards store NaN/non-number, accepts 0/15/20/100/12,5', () => {
    for (const invalid of ['abc', '20abc', '', '   ', '-10', '150', '100.01', '20%']) {
      expect(parseGradeBPercentInput(invalid)).toBeNull();
    }
    expect([parseGradeBPercentInput('0'), parseGradeBPercentInput('15'), parseGradeBPercentInput('20'), parseGradeBPercentInput('100'), parseGradeBPercentInput('12,5'), parseGradeBPercentInput('12.567')]).toEqual([0, 15, 20, 100, 12.5, 12.57]);

    for (const tc of [
      { drafts: { tailorFault: 'abc', nonFault: '0', button: '10' }, key: 'tailorFault', label: '% Pengurangan Kesalahan Penjahit' },
      { drafts: { tailorFault: '20', nonFault: '20abc', button: '10' }, key: 'nonFault', label: '% Grade B Habis Bahan / Non-Penjahit' },
      { drafts: { tailorFault: '20', nonFault: '0', button: '-10' }, key: 'button', label: '% Grade B Operator Kancing' },
      { drafts: { tailorFault: '', nonFault: '150', button: 'abc' }, key: 'tailorFault', label: '% Pengurangan Kesalahan Penjahit' },
    ] as const) {
      const res = validateGradeBRuleDrafts(tc.drafts);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.invalidKeys).toContain(tc.key);
        expect(res.message).toContain(tc.label);
        expect(res.message).toContain('aturan sebelumnya tetap dipertahankan');
      }
    }

    expect(validateGradeBRuleDrafts({ tailorFault: '15', nonFault: '12,5', button: '100' })).toEqual({
      ok: true, invalidKeys: [],
      values: { gradeBTailorFaultReductionPct: 15, gradeBNonFaultReductionPct: 12.5, gradeBButtonReductionPct: 100 },
    });

    const ringkas = createInitialAloraState();
    const finance = ringkas.users.find((u) => u.role === 'admin_finance')!;
    const seeded = applyAdminAndPayrollHelpers(ringkas, finance, {
      kind: 'settings',
      patch: { gradeBTailorFaultReductionPct: 20, gradeBNonFaultReductionPct: 0, gradeBButtonReductionPct: 10 },
    }).data!.next;

    for (const patch of [
      { gradeBTailorFaultReductionPct: Number.NaN },
      { gradeBNonFaultReductionPct: 'abc' as unknown as number },
      { gradeBButtonReductionPct: -10 },
      { gradeBTailorFaultReductionPct: 150 },
      { gradeBButtonReductionPct: Number.POSITIVE_INFINITY },
    ]) {
      expect(applyAdminAndPayrollHelpers(seeded, finance, { kind: 'settings', patch }).ok).toBe(false);
    }
    expect([
      seeded.companySettings.gradeBTailorFaultReductionPct,
      seeded.companySettings.gradeBNonFaultReductionPct,
      seeded.companySettings.gradeBButtonReductionPct,
    ]).toEqual([20, 0, 10]);

    const bannerHtml = renderToStaticMarkup(
      React.createElement(PayrollGradeBAndRejectBanner, {
        companySettings: seeded.companySettings, qcInspections: seeded.qcInspections,
        sewingAssignments: seeded.sewingAssignments, workers: seeded.workers, spks: seeded.spks,
        spkMotifs: seeded.spkMotifs, models: seeded.models, fabricMotifs: seeded.fabricMotifs,
        pieceRateLedger: seeded.pieceRateLedger, canEditGradeBRules: true,
        onSaveGradeBRules: () => ({ ok: true, message: 'OK' }),
        onStartRejectDeduction: () => undefined, onFeedback: () => undefined,
      }),
    );
    for (const id of ['payroll-gradeb-tailor-fault', 'payroll-gradeb-non-fault', 'payroll-gradeb-button']) {
      expect(bannerHtml).toContain(`for="${id}"`);
      expect(bannerHtml).toContain(`id="${id}"`);
    }
    expect(bannerHtml).toMatch(/inputMode="decimal"/i);
    expect(bannerHtml).toContain('role="spinbutton"');
    expect(bannerHtml).toContain('aria-valuemin="0"');
    expect(bannerHtml).toContain('aria-valuemax="100"');
  });

  it('2. Bug (2): prl-002 (Mang Asep) & prl-k16 transition to Sudah dikoreksi across Desktop, Mobile & A4 Print Slip and reverse cleanly to 0', () => {
    const cases = [
      {
        dataset: createInitialAloraState(), rowId: 'prl-002', adjRp: -1300, note: 'Potongan -20% kesalahan penjahit',
        beforeSnippet: 'Jahitan miring 1 pcs (belum dikoreksi potongan)',
        afterSnippet: 'Jahitan miring 1 pcs (sudah dikoreksi potongan)',
      },
      {
        dataset: createRichDemoAloraState(), rowId: 'prl-k16', adjRp: -1600, note: 'Potongan -20% kelim miring',
        beforeSnippet: 'Kelim bawah miring perlu penyesuaian upah',
        afterSnippet: 'Kelim bawah miring sudah dikoreksi potongan',
      },
    ];

    for (const tc of cases) {
      const finance = tc.dataset.users.find((u) => u.role === 'admin_finance')!;
      const beforeRow = tc.dataset.pieceRateLedger.find((r) => r.id === tc.rowId)!;
      expect([isTailorFaultGradeBRow(beforeRow), isTailorFaultPendingAdjustment(beforeRow), isTailorFaultAdjusted(beforeRow)]).toEqual([true, true, false]);
      expect(formatPayrollGradeBReasonNote(beforeRow)).toBe(tc.beforeSnippet);

      const before = renderLedgerSurfaces(tc.dataset, beforeRow);
      for (const html of [before.desktopHtml, before.mobileHtml]) {
        expect(html).toContain('data-tailor-fault-highlight="true"');
        expect(html).toContain('Perlu penyesuaian — kesalahan penjahit');
        expect(html).toContain(tc.beforeSnippet);
        expect(html).not.toContain('Sudah dikoreksi — kesalahan penjahit');
      }
      expect(before.printHtml).toContain(tc.beforeSnippet);

      const adjRes = applyAdminAndPayrollHelpers(tc.dataset, finance, { kind: 'adjust_ledger', rowId: tc.rowId, unitRateRp: beforeRow.unitRateRp, adjustmentRp: tc.adjRp, adjustmentNote: tc.note });
      expect(adjRes.ok).toBe(true);
      const afterDataset = adjRes.data!.next;
      const afterRow = afterDataset.pieceRateLedger.find((r) => r.id === tc.rowId)!;
      expect(afterRow.grossPayRp).toBeGreaterThan(0);
      expect([isTailorFaultGradeBRow(afterRow), isTailorFaultPendingAdjustment(afterRow), isTailorFaultAdjusted(afterRow)]).toEqual([true, false, true]);
      expect(formatPayrollGradeBReasonNote(afterRow)).toBe(tc.afterSnippet);

      const after = renderLedgerSurfaces(afterDataset, afterRow);
      for (const html of [after.desktopHtml, after.mobileHtml]) {
        expect(html).toContain('data-tailor-fault-adjusted="true"');
        expect(html).toContain('Sudah dikoreksi — kesalahan penjahit');
        expect(html).toContain('bg-alora-success-badge');
        expect(html).toContain(tc.afterSnippet);
        for (const stale of ['data-tailor-fault-highlight="true"', 'Perlu penyesuaian — kesalahan penjahit', 'bg-alora-warning-soft', 'belum dikoreksi', 'perlu penyesuaian upah']) {
          expect(html).not.toContain(stale);
        }
      }
      expect(after.printHtml).toContain(tc.afterSnippet);
      expect(after.printHtml).not.toContain('belum dikoreksi');
      expect(after.printHtml).not.toContain('perlu penyesuaian upah');

      const revertRes = applyAdminAndPayrollHelpers(afterDataset, finance, { kind: 'adjust_ledger', rowId: tc.rowId, unitRateRp: beforeRow.unitRateRp, adjustmentRp: 0 });
      expect(revertRes.ok).toBe(true);
      const revertedRow = revertRes.data!.next.pieceRateLedger.find((r) => r.id === tc.rowId)!;
      expect([isTailorFaultPendingAdjustment(revertedRow), isTailorFaultAdjusted(revertedRow)]).toEqual([true, false]);
      const reverted = renderLedgerSurfaces(revertRes.data!.next, revertedRow);
      expect(reverted.desktopHtml).toContain('Perlu penyesuaian — kesalahan penjahit');
      expect(reverted.mobileHtml).toContain('Perlu penyesuaian — kesalahan penjahit');
      expect(reverted.printHtml).toContain(tc.beforeSnippet);
    }
  });

  it('3. Invariants: Grade B never Rp 0 (-20% sewing / -10% buttoning intact), exact Ringkas & Kaya baselines, bowed_silk_logo default', () => {
    let state = createInitialAloraState();
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
    const spkRes = applyCreateMultiMotifSpk(state, koord, {
      modelId: 'mdl-melisa', titikKancing: 5, motifs: [{ motifId: 'mtf-polka-navy', targetRolls: 2 }],
    }).data!;
    const sm = spkRes.next.spkMotifs.find((m) => m.spkId === spkRes.spk.id)!;
    state = applySaveCuttingBreakdown(spkRes.next, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 5, M: 5, L: 5, XL: 5 },
    }).data!;
    const sew = applyAssignSewingWork(state, produksi, { spkMotifId: sm.id, workerId: 'wrk-asep', assignedPcs: 20, sizeBreakdown: { S: 5, M: 5, L: 5, XL: 5 } }).data!;
    state = applyAssignButtoning(sew.next, produksi, {
      spkMotifId: sm.id, mode: 'combined', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-yani', qtyPcs: 20,
    }).data!.next;
    const qc = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.assignment.id, passedGradeAPcs: 5, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 5, gradeBReason: 'kesalahan_penjahit',
    }).data!;
    const gradeBRows = qc.next.pieceRateLedger.filter((r) => r.qcInspectionId === qc.qc.id && r.gradeAttributed === 'B');
    const sewB = gradeBRows.find((r) => r.roleCategory === 'sewing')!;
    const btnB = gradeBRows.find((r) => r.roleCategory !== 'sewing')!;
    expect(sewB.adjustmentRp).toBe(-Math.round(sewB.qtyPcs * sewB.unitRateRp * 0.2));
    expect(btnB.adjustmentRp).toBe(-Math.round(btnB.qtyPcs * btnB.titikKancing * btnB.unitRateRp * 0.1));
    expect(sewB.grossPayRp).toBeGreaterThan(0);
    expect(btnB.grossPayRp).toBeGreaterThan(0);
    expect(valOf(qc.next).conservationDriftExactRp).toBe(0);

    for (const [preset, expectedAsset, expectedCut] of [
      [createInitialAloraState(), 18_074_200, 150],
      [createRichDemoAloraState(), RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS],
    ] as const) {
      const rep = valOf(preset);
      expect(getReconciledAssetDisplayBuckets(rep).totalFactoryAssetRp).toBe(expectedAsset);
      expect(preset.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(expectedCut);
      expect(rep.conservationDriftExactRp).toBe(0);
    }
    expect(DEFAULT_SPLASH_TRANSITION_EFFECT).toBe('bowed_silk_logo');
  });
});
