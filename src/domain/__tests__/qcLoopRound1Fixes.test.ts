import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { InventoryTxLogTable } from '../../features/aksesoris/InventoryTxLogTable';
import { PayrollPrintModal } from '../../features/payroll-borongan/PayrollPrintModal';
import { PayrollWorkerDesktopTable } from '../../features/payroll-borongan/PayrollWorkerDesktopTable';
import { WorkerMobileLedgerCards } from '../../features/payroll-borongan/WorkerMobileLedgerCards';
import { QcPanelReworkSection } from '../../features/produksi-wip/FinalQcButtoningSelector';
import {
  buildGradeBDraftPatch,
  EMPTY_FINAL_QC_DRAFT,
  QcGradeBAndRejectSection,
  resolveEffectiveGradeBDraftCounts,
} from '../../features/produksi-wip/QcGradeBAndRejectSection';
import { QcInspectionHistoryTable } from '../../features/produksi-wip/QcQueueSidebar';
import { applyRecordQcInspection } from '../../store/qcAndSteamActions';
import {
  applyAssignButtoning,
  applyAssignSewingWork,
  applyCreateMultiMotifSpk,
  applySaveCuttingBreakdown,
} from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { InventoryTransaction, PieceRateLedgerRow, UserRole } from '../../types';
import { buildPayrollRangeSummary } from '../payrollEngine';
import { formatQcGradeBBreakdownLabel } from '../qcGradeBHelper';
import { getUninspectedAssignmentPcs } from '../quotaGuards';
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

function renderWithSession(
  dataset: AloraDataset,
  role: UserRole,
  preset: 'ringkas' | 'kaya',
  el: React.ReactElement,
): string {
  const user = dataset.users.find((u) => u.role === role)!;
  const mem = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
    ['alora_garment_preset_v1', preset],
  ]);
  const fakeStorage = {
    get length() { return mem.size; },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => mem.clear(),
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage, sessionStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, el));
}

describe('QC Loop Round 1 Fix Package — Multi-Reason Grade B, 4-Input QC Camps, Payroll Readability & Stock Opname Wording', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('1. Mixed-batch Final QC wage fairness: splits Grade B ledger rows per reason (-20% ONLY on kesalahan_penjahit, 0% on non-tailor), pays rework ONCE, and keeps Rp 0 drift', () => {
    let state = createInitialAloraState();
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;

    const spkRes = applyCreateMultiMotifSpk(state, koord, {
      modelId: 'mdl-melisa', titikKancing: 5, motifs: [{ motifId: 'mtf-polka-navy', targetRolls: 2 }],
    });
    state = spkRes.data!.next;
    const spk = spkRes.data!.spk;
    const sm = state.spkMotifs.find((m) => m.spkId === spk.id)!;
    state = applySaveCuttingBreakdown(state, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 0, S: 10, M: 10, L: 10, XL: 10 },
    }).data!;
    const sewRes = applyAssignSewingWork(state, produksi, {
      spkMotifId: sm.id, workerId: 'wrk-asep', assignedPcs: 40, sizeBreakdown: { S: 10, M: 10, L: 10, XL: 10 },
    });
    state = sewRes.data!.next;
    const sa = sewRes.data!.assignment;
    state = applyAssignButtoning(state, produksi, {
      spkMotifId: sm.id, mode: 'combined', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-yani', qtyPcs: 40,
    }).data!.next;

    // Pass 1: 35 Grade A + 2 Rework (paid 0 now) + 1 cacat_kain_supplier + 1 kesalahan_penjahit + 1 Reject = 40 actioned, 2 remaining in rework
    const qc1Res = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sa.id,
      passedGradeAPcs: 35,
      reworkSeamPcs: 2,
      reworkPanelPcs: 0,
      permakMetersUsed: 0,
      gradeBKainPcs: 1,
      gradeBJahitPcs: 1,
      gradeBReasonBreakdown: { cacat_kain_supplier: 1, kesalahan_penjahit: 1 },
      gradeBReasonNote: '1 pcs serat kain, 1 pcs jahitan miring',
      rejectTailorPcs: 1,
      rejectReasonNote: 'Sobek fatal',
    });
    expect(qc1Res.ok).toBe(true);
    state = qc1Res.data!.next;
    const qc1 = qc1Res.data!.qc;
    expect(qc1.gradeBReasonBreakdown).toEqual({ cacat_kain_supplier: 1, kesalahan_penjahit: 1 });
    expect(formatQcGradeBBreakdownLabel(qc1)).toBe('Cacat kain dari supplier: 1 Pcs • Kesalahan penjahit: 1 Pcs');

    const qc1Rows = state.pieceRateLedger.filter((r) => r.qcInspectionId === qc1.id);
    const sewBRows = qc1Rows.filter((r) => r.roleCategory === 'sewing' && r.gradeAttributed === 'B');
    expect(sewBRows).toHaveLength(2);
    const supplierRow = sewBRows.find((r) => r.gradeBReason === 'cacat_kain_supplier')!;
    const tailorRow = sewBRows.find((r) => r.gradeBReason === 'kesalahan_penjahit')!;
    expect(supplierRow.qtyPcs).toBe(1);
    expect(supplierRow.adjustmentRp).toBe(0);
    expect(supplierRow.grossPayRp).toBe(6500);
    expect(supplierRow.needsTailorFaultAdjustment).toBe(false);
    expect(tailorRow.qtyPcs).toBe(1);
    expect(tailorRow.adjustmentRp).toBe(-1300);
    expect(tailorRow.grossPayRp).toBe(5200);
    expect(tailorRow.needsTailorFaultAdjustment).toBe(true);

    const btnBRows = qc1Rows.filter((r) => r.roleCategory === 'button_combined' && r.gradeAttributed === 'B');
    expect(btnBRows).toHaveLength(2);
    expect(btnBRows.map((r) => r.gradeBReason)).toEqual(['cacat_kain_supplier', 'kesalahan_penjahit']);
    expect(btnBRows.reduce((s, r) => s + r.qtyPcs, 0)).toBe(2);
    expect(btnBRows.every((r) => r.adjustmentRp === -60 && r.grossPayRp === 540)).toBe(true);

    const gradeBFgForSpk = state.fgBatches.filter((b) => b.spkId === spk.id && b.grade === 'B');
    expect(gradeBFgForSpk).toHaveLength(1);
    expect(gradeBFgForSpk[0].initialPcs).toBe(2);
    expect(getUninspectedAssignmentPcs(sa, state.qcInspections)).toBe(2);
    expect(valOf(state).conservationDriftExactRp).toBe(0);

    // Pass 2: Finalize the 2 rework pcs -> 1 Grade A + 1 Grade B (rework, 0% deduction). Paid ONCE total (35+1 + 1+1+1 = 39 paid pcs, 1 reject Rp 0)!
    const qc2Res = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sa.id,
      passedGradeAPcs: 1,
      reworkSeamPcs: 0,
      reworkPanelPcs: 0,
      permakMetersUsed: 0,
      gradeBKainPcs: 1,
      gradeBJahitPcs: 0,
      gradeBReasonBreakdown: { rework: 1 },
    });
    expect(qc2Res.ok).toBe(true);
    state = qc2Res.data!.next;
    expect(getUninspectedAssignmentPcs(sa, state.qcInspections)).toBe(0);
    const totalPaidSewPcs = state.pieceRateLedger
      .filter((r) => r.spkId === spk.id && r.roleCategory === 'sewing')
      .reduce((s, r) => s + r.qtyPcs, 0);
    expect(totalPaidSewPcs).toBe(39);
    const reworkRow = state.pieceRateLedger.find((r) => r.qcInspectionId === qc2Res.data!.qc.id && r.gradeAttributed === 'B' && r.roleCategory === 'sewing')!;
    expect(reworkRow.gradeBReason).toBe('rework');
    expect(reworkRow.adjustmentRp).toBe(0);
    expect(reworkRow.grossPayRp).toBe(6500);
    expect(valOf(state).conservationDriftExactRp).toBe(0);
  });

  it('2. Final QC Form: renders 4 explicit Grade B Pcs inputs in 2 camps at 0 Pcs, routes blocked permak cleanly, and formats multi-reason history', () => {
    const htmlAtZero = renderToStaticMarkup(
      React.createElement(QcGradeBAndRejectSection, {
        canWrite: true,
        uninspectedCap: 25,
        draft: EMPTY_FINAL_QC_DRAFT,
        onPatchDraft: () => {},
      }),
    );
    expect(htmlAtZero).toContain('Grade B — Bukan Kesalahan Penjahit');
    expect(htmlAtZero).toContain('Faktor bahan, sisa kain, atau hasil perbaikan');
    expect(htmlAtZero).toContain('Cacat Kain Supplier (Pcs)');
    expect(htmlAtZero).toContain('Habis Bahan / Permak Habis (Pcs)');
    expect(htmlAtZero).toContain('Hasil Rework (Pcs)');
    expect(htmlAtZero).toContain('Grade B — Tanggung Jawab Penjahit');
    expect(htmlAtZero).toContain('Dicatat sebagai temuan mutu jahitan pada laporan QC');
    expect(htmlAtZero).not.toContain('0%');
    expect(htmlAtZero).not.toContain('Payroll');
    expect(htmlAtZero).not.toContain('Rp 0');
    expect(htmlAtZero).toContain('Kesalahan Penjahit (Pcs)');
    expect(htmlAtZero).toContain('id="final-qc-gradeb-note"');
    expect(htmlAtZero).not.toContain('<select');
    expect(htmlAtZero).not.toContain('final-qc-gradeb-reason');

    const patch = buildGradeBDraftPatch(EMPTY_FINAL_QC_DRAFT, { cacatKainPcs: 2, habisBahanPcs: 1, kesalahanPenjahitPcs: 3 });
    const eff = resolveEffectiveGradeBDraftCounts({ ...EMPTY_FINAL_QC_DRAFT, ...patch });
    expect(eff.gradeBKainPcs).toBe(3);
    expect(eff.gradeBJahitPcs).toBe(3);
    expect(eff.totalGradeB).toBe(6);
    expect(eff.breakdown).toEqual({ cacat_kain_supplier: 2, habis_bahan: 1, kesalahan_penjahit: 3 });

    const reworkBlockedHtml = renderToStaticMarkup(
      React.createElement(QcPanelReworkSection, {
        canWrite: true, uninspectedCap: 20, reworkPanelPcs: 2, permakMetersUsed: 0, permakBalanceMeters: 0,
        panelReworkBlocked: true, onChangeReworkPanelPcs: () => {}, onChangePermakMetersUsed: () => {}, onRouteToGradeB: () => {},
      }),
    );
    expect(reworkBlockedHtml).toContain('Ke Grade B (Habis Bahan / Permak Habis)');
    expect(reworkBlockedHtml).toContain('Ke Grade B (Kesalahan Penjahit)');

    const ringkas = createInitialAloraState();
    const historyHtml = renderToStaticMarkup(
      React.createElement(QcInspectionHistoryTable, {
        qcInspections: ringkas.qcInspections, spks: ringkas.spks, spkMotifs: ringkas.spkMotifs,
        models: ringkas.models, fabricMotifs: ringkas.fabricMotifs,
        sewingAssignments: ringkas.sewingAssignments, workers: ringkas.workers,
      }),
    );
    expect(historyHtml).toContain('Cacat kain dari supplier: 1 Pcs • Kesalahan penjahit: 1 Pcs');
  });

  it('3, 4 & 5. Payroll Grade B readability: empty-reason fallback, inline Tarif/Koreksi benchmark hint above chips, mobile tailor-fault note & Ringkas captions', () => {
    const ringkas = createInitialAloraState();
    const finance = ringkas.users.find((u) => u.role === 'admin_finance')!;
    const spkMap = new Map(ringkas.spks.map((s) => [s.id, s]));
    const spkMotifMap = new Map(ringkas.spkMotifs.map((m) => [m.id, m]));
    const modelMap = new Map(ringkas.models.map((m) => [m.id, m]));
    const motifMap = new Map(ringkas.fabricMotifs.map((f) => [f.id, f]));

    const missingReasonRow: PieceRateLedgerRow = {
      ...ringkas.pieceRateLedger.find((r) => r.id === 'prl-002')!,
      id: 'prl-missing-reason',
      gradeBReason: undefined,
      gradeBReasonNote: undefined,
      needsTailorFaultAdjustment: false,
      adjustmentRp: 0,
    };
    const prl002 = ringkas.pieceRateLedger.find((r) => r.id === 'prl-002')!;
    const prl004 = ringkas.pieceRateLedger.find((r) => r.id === 'prl-004')!;
    expect(prl002.gradeBReason).toBe('kesalahan_penjahit');
    expect(prl002.needsTailorFaultAdjustment).toBe(true);
    expect(prl004.gradeBReason).toBe('cacat_kain_supplier');
    expect(prl004.needsTailorFaultAdjustment).toBe(false);

    // Non-editing Desktop & Mobile: Ringkas captions + mobile tailor-fault note + missing-reason fallback
    const rowsToCheck = [prl002, prl004, missingReasonRow];
    const desktopHtml = renderToStaticMarkup(
      React.createElement(PayrollWorkerDesktopTable, {
        rows: rowsToCheck, isButtonSection: false, draft: null, spkMap, spkMotifMap, modelMap, motifMap,
        currentUser: finance, companySettings: ringkas.companySettings,
        onBeginEdit: () => {}, onChangeDraft: () => {}, onSaveEdit: () => {},
      }),
    );
    const mobileHtml = renderToStaticMarkup(
      React.createElement(WorkerMobileLedgerCards, {
        rows: rowsToCheck, isButtonSection: false, draft: null, spkMap, spkMotifMap, modelMap, motifMap,
        currentUser: finance, companySettings: ringkas.companySettings,
        onBeginEdit: () => {}, onChangeDraft: () => {}, onSaveEdit: () => {},
      }),
    );
    for (const html of [desktopHtml, mobileHtml]) {
      expect(html).toContain('Perlu penyesuaian — kesalahan penjahit');
      expect(html).toContain('Jahitan miring 1 pcs (belum dikoreksi potongan)');
      expect(html).toContain('Belum ada potongan (Rp 0)');
      expect(html).toContain('Alasan Grade B: Cacat kain dari supplier — Serat kain dari supplier (tanpa potongan)');
      expect(html).toContain('Tanpa potongan (0%)');
      expect(html).toContain('Alasan belum tercatat');
      expect(html).toContain('Belum ada koreksi (Rp 0)');
    }

    // Print modal fallback when Grade B reason is missing
    const printSummary = buildPayrollRangeSummary({
      ledger: [missingReasonRow], workers: ringkas.workers, fromDate: '2026-11-01', toDate: '2026-12-31', includePaid: true,
    });
    const printHtml = renderToStaticMarkup(
      React.createElement(
        AloraStoreProvider,
        null,
        React.createElement(PayrollPrintModal, {
          open: true, mode: 'preview', documentCode: 'REKAP-FALLBACK', subtitle: 'Uji Fallback Grade B',
          summary: printSummary, companySettings: ringkas.companySettings, spks: ringkas.spks,
          models: ringkas.models, currentUser: finance, users: ringkas.users, onClose: () => {},
        }),
      ),
    );
    expect(printHtml).toContain('Grade B: Alasan belum tercatat');
    expect(printHtml).toContain('Alasan Grade B: Alasan belum tercatat');

    // Editing state: inline benchmark reminder rendered ABOVE preset chips (-10% / -20% / -30%)
    const editDraft = { rowId: prl002.id, unitRateRp: '6500', adjustmentRp: '0', adjustmentNote: '' };
    const editDesktopHtml = renderToStaticMarkup(
      React.createElement(PayrollWorkerDesktopTable, {
        rows: [prl002], isButtonSection: false, draft: editDraft, spkMap, spkMotifMap, modelMap, motifMap,
        currentUser: finance, companySettings: ringkas.companySettings,
        onBeginEdit: () => {}, onChangeDraft: () => {}, onSaveEdit: () => {},
      }),
    );
    const editMobileHtml = renderToStaticMarkup(
      React.createElement(WorkerMobileLedgerCards, {
        rows: [prl002], isButtonSection: false, draft: editDraft, spkMap, spkMotifMap, modelMap, motifMap,
        currentUser: finance, companySettings: ringkas.companySettings,
        onBeginEdit: () => {}, onChangeDraft: () => {}, onSaveEdit: () => {},
      }),
    );
    for (const html of [editDesktopHtml, editMobileHtml]) {
      const idxHint = html.indexOf('Patokan kesalahan penjahit -20% | Non-penjahit 0%');
      const idxChip = html.indexOf('>-10%<');
      expect(idxHint).toBeGreaterThan(-1);
      expect(idxChip).toBeGreaterThan(idxHint);
    }
  });

  it('6 & 7. Stock Opname Accessories exact wording (zero Jenis Mutasi) and exact Ringkas & Demo Kaya baselines', () => {
    const ringkas = createInitialAloraState();
    const emptyOpnameHtml = renderWithSession(
      ringkas,
      'admin_inventory',
      'ringkas',
      React.createElement(InventoryTxLogTable, { onlyOpname: true }),
    );
    expect(emptyOpnameHtml).toContain('Cari SKU, nama barang, pencatat, atau catatan opname...');
    expect(emptyOpnameHtml).toContain('Belum ada catatan hasil stock opname.');
    expect(emptyOpnameHtml).toContain('Klik Hitung Opname pada daftar barang di atas untuk mencatat hasil hitung fisik pertama.');
    expect(emptyOpnameHtml).toContain('Selisih (+/-)');
    expect(emptyOpnameHtml).not.toContain('Jenis Mutasi');

    const opnameTxs: InventoryTransaction[] = [
      { id: 'op-plus', itemId: 'inv-kancing-mutiara', txType: 'opname', allocationTarget: 'umum', qty: 5, unitPriceRp: 150, notes: 'Temuan laci', createdAt: '2026-12-03T10:00:00+07:00' },
      { id: 'op-minus', itemId: 'inv-resleting-jepang', txType: 'opname', allocationTarget: 'umum', qty: -3, unitPriceRp: 1800, notes: 'Kurang hitung', createdAt: '2026-12-03T10:05:00+07:00' },
      { id: 'op-zero', itemId: 'inv-hangtag-alora', txType: 'opname', allocationTarget: 'umum', qty: 0, unitPriceRp: 650, notes: 'Pas fisik', createdAt: '2026-12-03T10:10:00+07:00' },
    ];
    const withOpnameDataset: AloraDataset = {
      ...ringkas,
      inventoryTransactions: [...ringkas.inventoryTransactions, ...opnameTxs],
    };
    const populatedOpnameHtml = renderWithSession(
      withOpnameDataset,
      'admin_inventory',
      'ringkas',
      React.createElement(InventoryTxLogTable, { onlyOpname: true }),
    );
    expect(populatedOpnameHtml).toContain('Selisih +5 pcs');
    expect(populatedOpnameHtml).toContain('Selisih -3 pcs');
    expect(populatedOpnameHtml).toContain('Sesuai (0)');
    expect(populatedOpnameHtml).not.toContain('Jenis Mutasi');

    const filteredEmptyOpnameHtml = renderWithSession(
      withOpnameDataset,
      'admin_inventory',
      'ringkas',
      React.createElement(InventoryTxLogTable, { onlyOpname: true, initialSearch: 'ZZZ-TIDAK-COCOK' }),
    );
    expect(filteredEmptyOpnameHtml).toContain('Tidak ada hasil stock opname yang cocok.');
    expect(filteredEmptyOpnameHtml).toContain('Ubah atau bersihkan kata kunci pencarian untuk melihat semua catatan stock opname.');

    const regularMutasiHtml = renderWithSession(
      ringkas,
      'admin_inventory',
      'ringkas',
      React.createElement(InventoryTxLogTable, { onlyOpname: false }),
    );
    expect(regularMutasiHtml).toContain('Jenis Mutasi');

    // Exact Baselines Verification
    const repRingkas = valOf(ringkas);
    expect(getReconciledAssetDisplayBuckets(repRingkas).totalFactoryAssetRp).toBe(18_074_200);
    expect(ringkas.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(150);
    expect(repRingkas.conservationDriftExactRp).toBe(0);

    const kaya = createRichDemoAloraState();
    const repKaya = valOf(kaya);
    expect(getReconciledAssetDisplayBuckets(repKaya).totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
    expect(kaya.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(RICH_DEMO_TOTAL_CUT_PCS);
    expect(repKaya.conservationDriftExactRp).toBe(0);
  });
});
