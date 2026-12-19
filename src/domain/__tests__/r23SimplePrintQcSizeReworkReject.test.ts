import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PrintA4Modal, ThermalLabelModal } from '../../components/shared';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP,
} from '../../data/seedIndex';
import { WholeSystemFlowModal } from '../../features/dashboard/WholeSystemFlowModal';
import { RejectQuarantineCard } from '../../features/produksi-wip/RejectQuarantineCard';
import { applyRecordQcInspection } from '../../store/qcAndSteamActions';
import { applyUpdateRejectDisposition } from '../../store/rejectDispositionActions';
import { hydrateAloraDatasetObject } from '../../store/storeHydration';
import { AloraStoreProvider } from '../../store/useAloraStore';
import {
  computeOpenReworkQueue,
  createEmptyQcSizeMatrix,
  getActiveSpkMotifSizes,
} from '../qcSizeAndReworkEngine';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

function checkZeroDrift(state: ReturnType<typeof createInitialAloraState>) {
  const report = calculateFactoryValuation({
    models: state.models,
    motifs: state.fabricMotifs,
    rolls: state.fabricRolls,
    suratJalanReturs: state.suratJalanReturs,
    spks: state.spks,
    spkMotifs: state.spkMotifs,
    qcInspections: state.qcInspections,
    fgBatches: state.fgBatches,
    outboundLogs: state.outboundLogs,
    customerReturns: state.customerReturns,
    inventoryItems: state.inventoryItems,
    inventoryTransactions: state.inventoryTransactions,
    pieceRateLedger: state.pieceRateLedger,
    wasteLogs: state.wasteLogs,
  });
  return { report, buckets: getReconciledAssetDisplayBuckets(report) };
}

describe('R23 Regression Suite: Simple Print, Per-Size QC, Rework Loop, Direct FG Batches, Reject Quarantine & Flow Guide', () => {
  it('1. Gelombang 1: ThermalLabelModal & PrintA4Modal render simple single-action footers with 4 presets and zero PDF/Share/Tanpa Uap clutter', () => {
    const thermalHtml = renderToStaticMarkup(
      React.createElement(ThermalLabelModal, {
        open: true,
        items: [
          { qrCode: 'ALR-B-00209', title: 'Safira Gamis', subtitle: 'SPK-2612-003 • 2 Pcs (M)', metaRight: 'GRADE B' },
        ],
        onClose: () => undefined,
      }),
    );
    expect(thermalHtml).toContain('Cetak Label');
    expect(thermalHtml).toContain('Tutup');
    expect(thermalHtml).toContain('50 x 30 mm');
    expect(thermalHtml).toContain('40 x 30 mm');
    expect(thermalHtml).toContain('60 x 40 mm');
    expect(thermalHtml).toContain('100 x 50 mm');
    expect(thermalHtml).not.toContain('TANPA UAP');
    expect(thermalHtml).not.toContain('tanpa uap');
    expect(thermalHtml).not.toContain('TEMPEL SETELAH UAP DINGIN');
    expect(thermalHtml).not.toContain('Bagikan');
    expect(thermalHtml).not.toContain('Salin Tautan');
    expect(thermalHtml).not.toContain('PDF 50');

    const a4Html = renderToStaticMarkup(
      React.createElement(
        AloraStoreProvider,
        null,
        React.createElement(PrintA4Modal, {
          open: true,
          documentTitle: 'Surat Jalan Uji',
          onClose: () => undefined,
          children: React.createElement('p', null, 'Isi A4'),
        }),
      ),
    );
    expect(a4Html).toContain('Cetak Dokumen A4');
    expect(a4Html).not.toContain('Bagikan / Cetak PDF A4');
    expect(a4Html).not.toContain('Salin Tautan');
  });

  it('2. Gelombang 2: Per-size QC creates 1 FG batch per (size, grade), tracks open Rework with 0m permak, resolves Rework without double pay, and tracks physical Reject with Rp 0 drift', () => {
    const initial = createInitialAloraState();
    const produksi = initial.users.find((u) => u.role === 'admin_produksi')!;
    const sa = initial.sewingAssignments.find((s) => s.id === 'sew-002')!;
    const sm = initial.spkMotifs.find((m) => m.id === sa.spkMotifId)!;
    expect(getActiveSpkMotifSizes(sm)).toEqual(['S', 'M', 'L', 'XL']);

    const matrix1 = createEmptyQcSizeMatrix();
    matrix1.S = { gradeA: 4, gradeB: 0, rework: 0, reject: 0 };
    matrix1.M = { gradeA: 6, gradeB: 0, rework: 2, reject: 0 };
    matrix1.L = { gradeA: 0, gradeB: 2, rework: 0, reject: 0 };
    matrix1.XL = { gradeA: 0, gradeB: 0, rework: 0, reject: 1 };

    const res1 = applyRecordQcInspection(initial, produksi, {
      sewingAssignmentId: sa.id,
      buttoningAssignmentId: 'btn-002',
      passedGradeAPcs: 10,
      reworkSeamPcs: 2,
      reworkPanelPcs: 0,
      permakMetersUsed: 0,
      gradeBKainPcs: 1,
      gradeBJahitPcs: 1,
      gradeBReasonBreakdown: { cacat_kain_supplier: 1, kesalahan_penjahit: 1 },
      rejectTailorPcs: 1,
      rejectReasonNote: 'Sobek fatal di ketiak',
      rejectStorageLocation: 'karantina-reject-b1',
      sizeMatrix: matrix1,
      fgTrackingMode: 'batch',
      fgRackLocation: 'fg-a2',
      gradeBRackLocation: 'fg-grade-b',
      autoCreateFgBatches: true,
    });
    expect(res1.ok).toBe(true);
    const state1 = res1.data!.next;
    expect(res1.data!.qc.generatedBatchIds).toHaveLength(3);

    const createdBatches = state1.fgBatches.filter((b) => res1.data!.qc.generatedBatchIds?.includes(b.id));
    expect(createdBatches.map((b) => `${b.grade}-${b.sizeLabel}-${b.initialPcs}`)).toEqual([
      'A-S-4',
      'A-M-6',
      'B-L-2',
    ]);
    expect(createdBatches.every((b) => b.status === 'pending_scan_in')).toBe(true);
    expect(checkZeroDrift(state1).report.conservationDriftExactRp).toBe(0);

    // Active rework queue has M: 2 pcs open
    const openRework1 = computeOpenReworkQueue({
      sewingAssignments: state1.sewingAssignments,
      qcInspections: state1.qcInspections,
    }).filter((r) => r.sewingAssignmentId === sa.id);
    expect(openRework1).toHaveLength(1);
    expect(openRework1[0].openReworkPcs).toBe(2);
    expect(openRework1[0].openReworkBySize).toEqual({ M: 2 });

    // Physical Reject record created with uppercased location
    expect(state1.rejectRecords).toHaveLength(1);
    const rej = state1.rejectRecords[0];
    expect(rej.storageLocation).toBe('KARANTINA-REJECT-B1');
    expect(rej.dispositionStatus).toBe('di_karantina');
    expect(rej.qtyPcs).toBe(1);
    expect(rej.sizeBreakdown).toEqual({ XL: 1 });

    // Resolve the 2 pcs Size M Rework: 1 -> Grade A, 1 -> Grade B (rework)
    const matrix2 = createEmptyQcSizeMatrix();
    matrix2.M = { gradeA: 1, gradeB: 1, rework: 0, reject: 0 };
    const res2 = applyRecordQcInspection(state1, produksi, {
      sewingAssignmentId: sa.id,
      buttoningAssignmentId: 'btn-002',
      passedGradeAPcs: 1,
      reworkSeamPcs: 0,
      reworkPanelPcs: 0,
      permakMetersUsed: 0,
      gradeBKainPcs: 1,
      gradeBJahitPcs: 0,
      gradeBReasonBreakdown: { rework: 1 },
      sizeMatrix: matrix2,
      resolvesReworkBySize: { M: 2 },
      fgTrackingMode: 'per_pcs',
      autoCreateFgBatches: true,
    });
    expect(res2.ok).toBe(true);
    const state2 = res2.data!.next;

    // Rework queue cleared for sew-002
    expect(
      computeOpenReworkQueue({
        sewingAssignments: state2.sewingAssignments,
        qcInspections: state2.qcInspections,
      }).filter((r) => r.sewingAssignmentId === sa.id),
    ).toHaveLength(0);

    // Per-pcs tracking created individual units with exact sizeLabel 'M'
    const newPerPcsBatches = state2.fgBatches.filter((b) => res2.data!.qc.generatedBatchIds?.includes(b.id));
    expect(newPerPcsBatches.map((b) => `${b.grade}-${b.sizeLabel}-${b.trackingMode}`)).toEqual([
      'A-M-per_pcs',
      'B-M-per_pcs',
    ]);
    const newUnits = state2.fgUnits.filter((u) => newPerPcsBatches.some((b) => b.id === u.batchId));
    expect(newUnits).toHaveLength(2);
    expect(newUnits.every((u) => u.sizeLabel === 'M')).toBe(true);

    // Update Reject disposition & physical location
    const dispRes = applyUpdateRejectDisposition(state2, produksi, {
      rejectId: rej.id,
      storageLocation: 'rak-bs-01',
      dispositionStatus: 'diambil_penjahit',
      dispositionNote: 'Diambil penjahit untuk tanggung jawab',
    });
    expect(dispRes.ok).toBe(true);
    const state3 = dispRes.data!.next;
    expect(state3.rejectRecords[0].storageLocation).toBe('RAK-BS-01');
    expect(state3.rejectRecords[0].dispositionStatus).toBe('diambil_penjahit');
    expect(checkZeroDrift(state3).report.conservationDriftExactRp).toBe(0);

    // RejectQuarantineCard renders cleanly
    const rejCardHtml = renderToStaticMarkup(
      React.createElement(RejectQuarantineCard, {
        canWrite: true,
        rejectRecords: state3.rejectRecords,
        spks: state3.spks,
        spkMotifs: state3.spkMotifs,
        models: state3.models,
        fabricMotifs: state3.fabricMotifs,
        workers: state3.workers,
        onUpdateRejectDisposition: () => ({ ok: true, message: 'OK' }),
        onFeedback: () => undefined,
      }),
    );
    expect(rejCardHtml).toContain('RAK-BS-01');
    expect(rejCardHtml).toContain('Diambil Penjahit');
  });

  it('3. preserves exact canonical baselines (Ringkas Rp 18.074.200 & Kaya Rp 77.145.819, Selisih Rp 0), legacy hydration & WholeSystemFlowModal', () => {
    const ringkas = createInitialAloraState();
    const kaya = createRichDemoAloraState();
    const rEval = checkZeroDrift(ringkas);
    const kEval = checkZeroDrift(kaya);
    expect(rEval.buckets.totalFactoryAssetRp).toBe(18_074_200);
    expect(rEval.report.conservationDriftExactRp).toBe(0);
    expect(kEval.buckets.totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
    expect(kEval.report.conservationDriftExactRp).toBe(0);
    expect(ringkas.qcInspections.every((q) => Boolean(q.sizeMatrix))).toBe(true);
    expect(kaya.qcInspections.every((q) => Boolean(q.sizeMatrix))).toBe(true);

    // Legacy JSON without rejectRecords hydrates safely
    const legacy = { ...ringkas } as Record<string, unknown>;
    delete legacy.rejectRecords;
    expect(hydrateAloraDatasetObject(legacy).rejectRecords).toEqual([]);

    // WholeSystemFlowModal renders 12 stages & user/non-user guide
    const flowHtml = renderToStaticMarkup(
      React.createElement(WholeSystemFlowModal, { open: true, onClose: () => undefined }),
    );
    expect(flowHtml).toContain('Alur 12 Tahap (Hulu - Hilir)');
    expect(flowHtml).toContain('6 Peran Login &amp; 4 Mitra Tanpa Akun Login');
    expect(flowHtml).toContain('5 Skenario Kasus Lapangan');
    expect(flowHtml).toContain('Final QC per Pcs &amp; Ukuran');
  });
});
