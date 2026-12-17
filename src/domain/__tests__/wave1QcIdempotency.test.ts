import { describe, expect, it } from 'vitest';
import { createBlankAloraState } from '../../data/seedIndex';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import {
  applyAddFabricType,
  applyReceiveFabricRolls,
  applyScanInFabricRolls,
  applyScanOutRollsToSpk,
} from '../../store/fabricActions';
import { applyRecordQcInspection } from '../../store/qcAndSteamActions';
import {
  applyAssignButtoning,
  applyAssignSewingWork,
  applyCreateMultiMotifSpk,
  applySaveCuttingBreakdown,
} from '../../store/spkAndSewingActions';
import { getUninspectedAssignmentPcs } from '../quotaGuards';

function buildReadyForQcFixture() {
  let state = createBlankAloraState();
  const owner = state.users.find((u) => u.role === 'owner')!;
  const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
  const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
  const produksi = state.users.find((u) => u.role === 'admin_produksi')!;

  const modelRes = applyAdminAndPayrollHelpers(state, owner, {
    kind: 'upsert_model',
    payload: {
      modelCode: 'MDL-QC1',
      modelName: 'Setelan Uji QC',
      category: 'Setelan Rayon',
      closureType: 'button',
      titikKancing: 4,
      sewingRateRp: 6000,
      cmtRateRp: 7500,
      lubangRatePerTitikRp: 50,
      pasangRatePerTitikRp: 50,
      sellingPriceEstimateRp: 95000,
    },
  });
  expect(modelRes.ok).toBe(true);
  state = modelRes.data!.next;
  const model = modelRes.data!.model!;

  const tailorRes = applyAdminAndPayrollHelpers(state, produksi, {
    kind: 'upsert_worker',
    workerCode: 'JHT-001',
    fullName: 'Penjahit Uji',
    workerType: 'penjahit_internal',
    mandorGroup: 'Tim A',
    phone: '08120000001',
  });
  expect(tailorRes.ok).toBe(true);
  state = tailorRes.data!.next;
  const tailor = tailorRes.data!.worker!;

  const btnRes = applyAdminAndPayrollHelpers(state, produksi, {
    kind: 'upsert_worker',
    workerCode: 'KNC-001',
    fullName: 'Operator Kancing Uji',
    workerType: 'operator_kancing',
    mandorGroup: 'Tim Kancing',
    phone: '08120000002',
  });
  expect(btnRes.ok).toBe(true);
  state = btnRes.data!.next;
  const btnWorker = btnRes.data!.worker!;

  const ftRes = applyAddFabricType(state, 'RTWL', 'Rayon Twill Uji');
  expect(ftRes.ok).toBe(true);
  state = ftRes.data!.next;

  const grn = applyReceiveFabricRolls(state, gudang, {
    fabricTypeId: ftRes.data!.fabricType.id,
    motifName: 'Bunga Uji',
    colorVariant: 'Navy',
    supplierName: 'PT Tekstil Uji',
    rackLocation: 'RAK-A1',
    rollCount: 1,
    yardPerRoll: 100,
    pricePerYardRp: 20000,
  });
  expect(grn.ok).toBe(true);
  state = grn.data!.next;
  const motif = grn.data!.motif;
  const roll = grn.data!.rolls[0];

  const scanIn = applyScanInFabricRolls(state, gudang, [roll.qrCode], 'RAK-A1');
  expect(scanIn.ok).toBe(true);
  state = scanIn.data!.next;

  const spkRes = applyCreateMultiMotifSpk(state, koord, {
    modelId: model.id,
    titikKancing: 4,
    motifs: [{ motifId: motif.id, targetRolls: 1 }],
  });
  expect(spkRes.ok).toBe(true);
  state = spkRes.data!.next;
  const spk = spkRes.data!.spk;
  const spkMotif = state.spkMotifs.find((sm) => sm.spkId === spk.id)!;

  const scanOut = applyScanOutRollsToSpk(state, gudang, spk.id, [roll.qrCode]);
  expect(scanOut.ok).toBe(true);
  state = scanOut.data!.next;

  const cutRes = applySaveCuttingBreakdown(state, produksi, {
    spkMotifId: spkMotif.id,
    sizeCutBreakdown: { ALL: 80, S: 0, M: 0, L: 0, XL: 0 },
    permakMetersAdded: 5,
  });
  expect(cutRes.ok).toBe(true);
  state = cutRes.data!;

  const sewRes = applyAssignSewingWork(state, produksi, {
    spkMotifId: spkMotif.id,
    workerId: tailor.id,
    assignedPcs: 80,
    sizeBreakdown: { ALL: 80 },
  });
  expect(sewRes.ok).toBe(true);
  state = sewRes.data!.next;
  const assignment = sewRes.data!.assignment;

  const btnAssignRes = applyAssignButtoning(state, produksi, {
    spkMotifId: spkMotif.id,
    sewingAssignmentId: assignment.id,
    mode: 'combined',
    lubangWorkerId: btnWorker.id,
    pasangWorkerId: btnWorker.id,
    qtyPcs: 80,
  });
  expect(btnAssignRes.ok).toBe(true);
  state = btnAssignRes.data!.next;

  return {
    state,
    produksi,
    motif,
    assignment,
    buttoningAssignment: btnAssignRes.data!.buttoning,
  };
}

describe('Wave 1 — Final QC Idempotency Guard (F-1)', () => {
  it('rejects duplicate idempotencyKey without duplicating QC, payroll ledger, permak deduction, or Grade B FG batches', () => {
    const { state: initial, produksi, motif, assignment, buttoningAssignment } = buildReadyForQcFixture();

    const key = `qc-draft-${assignment.id}-1`;
    const first = applyRecordQcInspection(initial, produksi, {
      sewingAssignmentId: assignment.id,
      buttoningAssignmentId: buttoningAssignment.id,
      passedGradeAPcs: 20,
      reworkSeamPcs: 0,
      reworkPanelPcs: 2,
      permakMetersUsed: 1.5,
      gradeBKainPcs: 3,
      gradeBJahitPcs: 2,
      idempotencyKey: key,
      notes: 'Setoran pertama',
    });
    expect(first.ok).toBe(true);
    expect(first.data!.qc.idempotencyKey).toBe(key);

    const afterFirst = first.data!.next;
    const permakAfterFirst = afterFirst.remnantPermakStocks.find((r) => r.motifId === motif.id)!.balanceMeters;
    expect(permakAfterFirst).toBeCloseTo(3.5, 5);
    expect(afterFirst.qcInspections).toHaveLength(1);
    expect(afterFirst.fgBatches).toHaveLength(1);
    expect(afterFirst.pieceRateLedger.length).toBeGreaterThan(0);

    // Replay with identical idempotencyKey (even with whitespace padding)
    const duplicate = applyRecordQcInspection(afterFirst, produksi, {
      sewingAssignmentId: assignment.id,
      buttoningAssignmentId: buttoningAssignment.id,
      passedGradeAPcs: 20,
      reworkSeamPcs: 0,
      reworkPanelPcs: 2,
      permakMetersUsed: 1.5,
      gradeBKainPcs: 3,
      gradeBJahitPcs: 2,
      idempotencyKey: `  ${key}  `,
      notes: 'Setoran pertama',
    });

    expect(duplicate.ok).toBe(false);
    expect(duplicate.message).toContain('cegah simpan ganda');
    expect(duplicate.data).toBeUndefined();

    // State collections remain untouched
    expect(afterFirst.qcInspections).toHaveLength(1);
    expect(afterFirst.fgBatches).toHaveLength(1);
    expect(afterFirst.remnantPermakTxs.filter((tx) => tx.txType === 'used_in_qc_rework')).toHaveLength(1);
    expect(afterFirst.remnantPermakStocks.find((r) => r.motifId === motif.id)!.balanceMeters).toBeCloseTo(3.5, 5);
  });

  it('allows two legitimate partial QC submissions with identical quantities when idempotencyKeys differ', () => {
    const { state: initial, produksi, assignment, buttoningAssignment } = buildReadyForQcFixture();

    const morning = applyRecordQcInspection(initial, produksi, {
      sewingAssignmentId: assignment.id,
      buttoningAssignmentId: buttoningAssignment.id,
      passedGradeAPcs: 30,
      reworkSeamPcs: 0,
      reworkPanelPcs: 0,
      permakMetersUsed: 0,
      gradeBKainPcs: 0,
      gradeBJahitPcs: 0,
      idempotencyKey: `qc-draft-${assignment.id}-1`,
      notes: 'Setor pagi',
    });
    expect(morning.ok).toBe(true);
    const afterMorning = morning.data!.next;

    const afternoon = applyRecordQcInspection(afterMorning, produksi, {
      sewingAssignmentId: assignment.id,
      buttoningAssignmentId: buttoningAssignment.id,
      passedGradeAPcs: 30,
      reworkSeamPcs: 0,
      reworkPanelPcs: 0,
      permakMetersUsed: 0,
      gradeBKainPcs: 0,
      gradeBJahitPcs: 0,
      idempotencyKey: `qc-draft-${assignment.id}-2`,
      notes: 'Setor sore',
    });
    expect(afternoon.ok).toBe(true);
    const afterAfternoon = afternoon.data!.next;

    expect(afterAfternoon.qcInspections).toHaveLength(2);
    expect(getUninspectedAssignmentPcs(assignment, afterAfternoon.qcInspections)).toBe(20);
    const sewingLedgerPcs = afterAfternoon.pieceRateLedger
      .filter((r) => r.roleCategory === 'sewing')
      .reduce((s, r) => s + r.qtyPcs, 0);
    expect(sewingLedgerPcs).toBe(60);
  });

  it('remains backward-compatible when idempotencyKey is omitted', () => {
    const { state: initial, produksi, assignment, buttoningAssignment } = buildReadyForQcFixture();

    const first = applyRecordQcInspection(initial, produksi, {
      sewingAssignmentId: assignment.id,
      buttoningAssignmentId: buttoningAssignment.id,
      passedGradeAPcs: 25,
      reworkSeamPcs: 0,
      reworkPanelPcs: 0,
      permakMetersUsed: 0,
      gradeBKainPcs: 0,
      gradeBJahitPcs: 0,
    });
    expect(first.ok).toBe(true);
    expect(first.data!.qc.idempotencyKey).toBeUndefined();

    const second = applyRecordQcInspection(first.data!.next, produksi, {
      sewingAssignmentId: assignment.id,
      buttoningAssignmentId: buttoningAssignment.id,
      passedGradeAPcs: 25,
      reworkSeamPcs: 0,
      reworkPanelPcs: 0,
      permakMetersUsed: 0,
      gradeBKainPcs: 0,
      gradeBJahitPcs: 0,
    });
    expect(second.ok).toBe(true);
    expect(second.data!.next.qcInspections).toHaveLength(2);
    expect(getUninspectedAssignmentPcs(assignment, second.data!.next.qcInspections)).toBe(30);
  });
});
