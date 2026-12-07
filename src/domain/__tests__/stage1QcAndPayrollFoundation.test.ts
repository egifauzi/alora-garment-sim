import { describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import { applyRecordQcInspection } from '../../store/qcAndSteamActions';
import type { AloraDataset } from '../../store/storeTypes';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { buildOperationalInsights } from '../operationalInsights';
import { calculateFactoryValuation } from '../valuationEngine';

function assertZeroDrift(state: AloraDataset) {
  const rep = calculateFactoryValuation({
    models: state.models,
    motifs: state.fabricMotifs,
    rolls: state.fabricRolls,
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
  expect(Math.abs(rep.conservationDriftExactRp)).toBeLessThan(1e-9);
  return rep;
}

describe('Stage 1 — Packages 3 & 4 Foundation (Grade B Auto % Reductions, Reject Tailor & Compensation Audit)', () => {
  it('enforces Grade B wages across tailor-fault vs non-fault reasons, buttoning -10%, Reject Tailor 0-wage/0-FG/0-drift, and compensation insight', () => {
    let state = createInitialAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const finance = state.users.find((u) => u.role === 'admin_finance')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;

    // SPK-001 / spkm-001-floral (mdl-melisa: sewingRateRp=6500, titikKancing=5, lubang=60, pasang=60; sew-002=35 pcs, btn-002=30 pcs split)
    // 1) QC slice 1: 16 Grade A + 3 Grade B (kesalahan_penjahit -> -20% sew, -10% button) + 2 Reject Tailor = 21 pcs
    const qc1 = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: 'sew-002',
      passedGradeAPcs: 16,
      reworkSeamPcs: 0,
      reworkPanelPcs: 0,
      permakMetersUsed: 0,
      gradeBKainPcs: 0,
      gradeBJahitPcs: 3,
      rejectTailorPcs: 2,
      rejectReasonNote: 'Gunting salah kerah',
      gradeBReason: 'kesalahan_penjahit',
      gradeBReasonNote: 'Kelim miring',
      idempotencyKey: 'stg1-qc-1',
    });
    expect(qc1.ok).toBe(true);
    expect(
      applyRecordQcInspection((state = qc1.data!.next), produksi, {
        sewingAssignmentId: 'sew-002',
        passedGradeAPcs: 1,
        reworkSeamPcs: 0,
        reworkPanelPcs: 0,
        permakMetersUsed: 0,
        gradeBKainPcs: 0,
        gradeBJahitPcs: 0,
        idempotencyKey: 'stg1-qc-1',
      }).ok
    ).toBe(false);

    const repAfterQc1 = assertZeroDrift(state);
    const mbFloral = repAfterQc1.motifBreakdowns.find((m) => m.spkMotifId === 'spkm-001-floral')!;
    expect(mbFloral.rejectTailorPcs).toBe(2);
    expect(state.auditLogs[0].summary).toContain(
      'Reject 2 Pcs (Tanggung Jawab Penjahit — pengingat potongan Finance)'
    );

    const qc1Ledger = state.pieceRateLedger.filter((r) => r.qcInspectionId === qc1.data!.qc.id);
    const sewBRow = qc1Ledger.find((r) => r.roleCategory === 'sewing' && r.gradeAttributed === 'B')!;
    expect(sewBRow.unitRateRp).toBe(6_500);
    expect(sewBRow.adjustmentRp).toBe(-Math.round((3 * 6_500 * 20) / 100));
    expect(sewBRow.grossPayRp).toBe(3 * 6_500 + sewBRow.adjustmentRp);
    expect(sewBRow.needsTailorFaultAdjustment).toBe(true);
    expect(sewBRow.adjustmentNote).toBe(
      'Ada penyesuaian karena ada hasil jahitan Grade B (Kesalahan penjahit — Kelim miring)'
    );

    const btnBRows = qc1Ledger.filter((r) => r.roleCategory !== 'sewing' && r.gradeAttributed === 'B');
    expect(btnBRows).toHaveLength(2);
    for (const br of btnBRows) {
      expect(br.grossPayRp).toBe(3 * 5 * 60 - Math.round((3 * 5 * 60 * 10) / 100));
    }

    // Grade B FG batch has ONLY 3 pcs (0 FG pcs for the 2 rejected garments!)
    const gradeBBatch1 = state.fgBatches.find((b) => b.spkMotifId === 'spkm-001-floral' && b.grade === 'B')!;
    expect(gradeBBatch1.initialPcs).toBe(3);

    // 2) QC slice 2: 5 Grade A + 4 Grade B with non-fault reason 'habis_bahan' -> 0% default reduction on sewing!
    const qc2 = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: 'sew-002',
      passedGradeAPcs: 5,
      reworkSeamPcs: 0,
      reworkPanelPcs: 0,
      permakMetersUsed: 0,
      gradeBKainPcs: 4,
      gradeBJahitPcs: 0,
      gradeBReason: 'habis_bahan',
    });
    expect(qc2.ok).toBe(true);
    state = qc2.data!.next;
    assertZeroDrift(state);
    const sewBNonFault = state.pieceRateLedger.find(
      (r) => r.qcInspectionId === qc2.data!.qc.id && r.roleCategory === 'sewing' && r.gradeAttributed === 'B'
    )!;
    expect(sewBNonFault.adjustmentRp).toBe(0);
    expect(sewBNonFault.grossPayRp).toBe(4 * 6_500);
    expect(sewBNonFault.needsTailorFaultAdjustment).toBe(false);
    expect(sewBNonFault.adjustmentNote).toBe(
      'Grade B — Habis bahan / kain permak habis (bukan kesalahan penjahit)'
    );

    // 3) Finance & Owner see 'ins-potongan-reject-penjahit' until compensated via linkedRejectQcId
    const finCardsBefore = buildOperationalInsights({
      viewer: finance,
      allowedTabs: getEffectiveAllowedTabs(finance, true),
      fabricRolls: state.fabricRolls.map((r) => ({ ...r, priceStatus: 'confirmed' })),
      spks: state.spks,
      spkMotifs: state.spkMotifs,
      models: state.models,
      sewingAssignments: state.sewingAssignments,
      buttoningAssignments: state.buttoningAssignments,
      qcInspections: state.qcInspections,
      steamEntries: state.steamEntries,
      fgBatches: state.fgBatches,
      minStockAlerts: [],
      pieceRateLedger: state.pieceRateLedger,
      enablePayrollModule: true,
    });
    expect(
      finCardsBefore.some(
        (c) => c.id === 'ins-potongan-reject-penjahit' && c.severity === 'warning' && c.isFinancial
      )
    ).toBe(true);

    const sewARow = qc1Ledger.find((r) => r.roleCategory === 'sewing' && r.gradeAttributed === 'A')!;
    const compRes = applyAdminAndPayrollHelpers(state, finance, {
      kind: 'adjust_ledger',
      rowId: sewARow.id,
      adjustmentRp: -35_000,
      adjustmentNote: 'Potongan ganti kain 2 pcs reject kerah',
      linkedRejectQcId: qc1.data!.qc.id,
    });
    expect(compRes.ok).toBe(true);
    state = compRes.data!.next;
    assertZeroDrift(state);
    expect(state.qcInspections.find((q) => q.id === qc1.data!.qc.id)?.rejectCompensatedLedgerRowId).toBe(
      sewARow.id
    );
    expect(state.auditLogs[0].actionCode).toBe('ADJUST_PAYROLL_LEDGER');
    expect(state.auditLogs[0].summary).toContain('SPK-2612-001');
    expect(state.auditLogs[0].summary).toContain('Potongan ganti kain 2 pcs reject kerah');

    const ownerCardsAfter = buildOperationalInsights({
      viewer: owner,
      allowedTabs: getEffectiveAllowedTabs(owner, true),
      fabricRolls: state.fabricRolls.map((r) => ({ ...r, priceStatus: 'confirmed' })),
      spks: state.spks,
      spkMotifs: state.spkMotifs,
      models: state.models,
      sewingAssignments: state.sewingAssignments,
      buttoningAssignments: state.buttoningAssignments,
      qcInspections: state.qcInspections,
      steamEntries: state.steamEntries,
      fgBatches: state.fgBatches,
      minStockAlerts: [],
      pieceRateLedger: state.pieceRateLedger,
      enablePayrollModule: true,
    });
    expect(ownerCardsAfter.some((c) => c.id === 'ins-potongan-reject-penjahit')).toBe(false);
  });
});
