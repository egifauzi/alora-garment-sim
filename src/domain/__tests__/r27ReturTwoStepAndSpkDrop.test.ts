import { describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { evaluateSpkMotifDropEligibility } from '../spkMotifEditGuards';
import {
  isRejectRackCode,
  isReturRackCode,
  resolveDefaultReturRackCode,
} from '../spkRollAndQuarantineMetrics';
import { calculateFactoryValuation } from '../valuationEngine';
import {
  applyCreateSuratJalanRetur,
  applyReceiveFabricRolls,
  applyScanInFabricRolls,
  applyScanOutRollsToSpk,
} from '../../store/fabricActions';
import { applySubmitGelarBatchInspection } from '../../store/gelarDefectActions';
import {
  applyAssignButtoning,
  applyAssignSewingWork,
  applyCreateMultiMotifSpk,
  applyFlagDefectiveRollAtCutting,
  applySaveCuttingBreakdown,
} from '../../store/spkAndSewingActions';
import { applyDropReturnedSpkMotif } from '../../store/spkMotifDropAction';
import { applyScanInFgBatchOrUnits } from '../../store/fgActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import type { AloraDataset } from '../../store/storeTypes';

function assertZeroDrift(state: AloraDataset) {
  const report = calculateFactoryValuation({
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
  expect(Math.abs(report.conservationDriftExactRp)).toBeLessThan(1e-9);
  return report;
}

function setupTwoMotifFactory() {
  let state = createInitialAloraState();
  const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
  const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
  const produksi = state.users.find((u) => u.role === 'admin_produksi')!;

  const grnA = applyReceiveFabricRolls(state, gudang, {
    fabricTypeId: state.fabricTypes[0].id,
    motifName: 'R27 Motif Alpha',
    colorVariant: 'Navy',
    supplierName: 'PT Tekstil Uji R27',
    rackLocation: 'BP-A1',
    rollCount: 3,
    yardPerRoll: 100,
    pricePerYardRp: 25_000,
  }).data!;
  state = applyScanInFabricRolls(grnA.next, gudang, grnA.rolls.map((r) => r.qrCode), 'BP-A1').data!.next;

  const grnB = applyReceiveFabricRolls(state, gudang, {
    fabricTypeId: state.fabricTypes[0].id,
    motifName: 'R27 Motif Beta',
    colorVariant: 'Sage',
    supplierName: 'PT Tekstil Uji R27',
    rackLocation: 'BP-A2',
    rollCount: 2,
    yardPerRoll: 100,
    pricePerYardRp: 24_000,
  }).data!;
  state = applyScanInFabricRolls(grnB.next, gudang, grnB.rolls.map((r) => r.qrCode), 'BP-A2').data!.next;

  const created = applyCreateMultiMotifSpk(state, koord, {
    modelId: 'mdl-melisa',
    motifs: [
      { motifId: grnA.motif.id, targetRolls: 2 },
      { motifId: grnB.motif.id, targetRolls: 1 },
    ],
  }).data!;
  state = created.next;
  const smA = state.spkMotifs.find((m) => m.spkId === created.spk.id && m.motifId === grnA.motif.id)!;
  const smB = state.spkMotifs.find((m) => m.spkId === created.spk.id && m.motifId === grnB.motif.id)!;
  assertZeroDrift(state);
  return { state, koord, gudang, produksi, spk: created.spk, smA, smB, rollsA: grnA.rolls, rollsB: grnB.rolls };
}

describe('R27 — Two-Step Retur Scan, Anti-Mix Rack Guards, Q1=A & D4 Drop Motif', () => {
  it('1. Scan 1 defective (issued_to_cutting & consumed_in_spk) -> menunggu_terima_retur, Rp 0 drift, blocks SJ before Scan 2', () => {
    let { state, gudang, produksi, spk, smA, rollsA, rollsB } = setupTwoMotifFactory();
    state = applyScanOutRollsToSpk(state, gudang, spk.id, [
      rollsA[0].qrCode,
      rollsA[1].qrCode,
      rollsB[0].qrCode,
    ]).data!.next;
    assertZeroDrift(state);

    // Partial cut on Motif A marks rollsA[0] & rollsA[1] as consumed_in_spk
    state = applySaveCuttingBreakdown(state, produksi, {
      spkMotifId: smA.id,
      sizeCutBreakdown: { ALL: 30, S: 0, M: 0, L: 0, XL: 0 },
    }).data!;
    expect(state.fabricRolls.find((r) => r.id === rollsA[1].id)?.status).toBe('consumed_in_spk');

    // Consumed roll cannot be booked as 100% retur (only 0 < yardReturned < yardInitial allowed)
    expect(
      applySubmitGelarBatchInspection(state, produksi, {
        spkId: spk.id,
        items: [
          {
            rollId: rollsA[1].id,
            disposition: 'defective_return_supplier',
            yardReturned: rollsA[1].yardInitial,
            defectReason: 'Retur penuh padahal sudah dipotong',
          },
        ],
      }).ok
    ).toBe(false);

    // Scan 1 full defective on issued_to_cutting (rollsB[0]) & partial defective on consumed_in_spk (rollsA[1])
    const scan1 = applySubmitGelarBatchInspection(state, produksi, {
      spkId: spk.id,
      items: [
        { rollId: rollsB[0].id, disposition: 'defective_return_supplier', defectReason: 'Sobek tepi' },
        {
          rollId: rollsA[1].id,
          disposition: 'defective_return_supplier',
          yardReturned: 60,
          defectReason: 'Belang sisa gulungan',
        },
      ],
    });
    expect(scan1.ok).toBe(true);
    state = scan1.data!.next;
    assertZeroDrift(state);

    const rollB = state.fabricRolls.find((r) => r.id === rollsB[0].id)!;
    const rollA1 = state.fabricRolls.find((r) => r.id === rollsA[1].id)!;
    expect(rollB).toMatchObject({ status: 'menunggu_terima_retur', rackLocation: 'RUANG-PRODUKSI', yardReturned: 100 });
    expect(rollA1).toMatchObject({
      status: 'menunggu_terima_retur',
      rackLocation: 'RUANG-PRODUKSI',
      yardReturned: 60,
      yardUsedInSpk: 40,
    });

    // Cannot create SJ Retur before Scan 2 into Rak Retur
    const prematureSj = applyCreateSuratJalanRetur(state, gudang, {
      supplierName: 'PT Tekstil Uji R27',
      rollIds: [rollB.id],
    });
    expect(prematureSj.ok).toBe(false);
  });

  it('2. Scan 2 enforces dedicated Rak Retur (rejects BP-A1 & stock-occupied rack), allows SJR-ALR-* after Scan 2, and blocks good rolls from BP-RETUR/REJECT', () => {
    let { state, gudang, produksi, spk, rollsA, rollsB } = setupTwoMotifFactory();
    expect(isReturRackCode('BP-RETUR-01')).toBe(true);
    expect(isReturRackCode('BP-A1')).toBe(false);
    expect(isRejectRackCode('BP-REJECT-01')).toBe(true);
    expect(resolveDefaultReturRackCode(undefined, state.warehouses)).toBe('BP-RETUR-01');

    state = applyScanOutRollsToSpk(state, gudang, spk.id, [rollsA[0].qrCode, rollsB[0].qrCode]).data!.next;
    state = applyFlagDefectiveRollAtCutting(state, produksi, {
      qrCode: rollsB[0].qrCode,
      yardReturned: 100,
      defectReason: 'Noda oli',
    }).data!.next;

    // Non-gudang blocked from Scan 2
    expect(
      applyScanInFabricRolls(state, produksi, [rollsB[0].qrCode], 'BP-RETUR-01', { entryType: 'return_defective_gelar' }).ok
    ).toBe(false);
    // Stock rack BP-A1 & area reject BP-REJECT-01 rejected for defective roll Scan 2
    expect(
      applyScanInFabricRolls(state, gudang, [rollsB[0].qrCode], 'BP-A1', { entryType: 'return_defective_gelar' }).ok
    ).toBe(false);
    expect(
      applyScanInFabricRolls(state, gudang, [rollsB[0].qrCode], 'BP-REJECT-01', { entryType: 'return_defective_gelar' }).ok
    ).toBe(false);
    // Rack containing in_stock roll rejected even if named with RETUR
    const occupiedState: AloraDataset = {
      ...state,
      fabricRolls: state.fabricRolls.map((r) =>
        r.id === rollsA[2].id ? { ...r, status: 'in_stock', rackLocation: 'BP-RETUR-99' } : r
      ),
    };
    expect(
      applyScanInFabricRolls(occupiedState, gudang, [rollsB[0].qrCode], 'BP-RETUR-99', { entryType: 'return_defective_gelar' }).ok
    ).toBe(false);

    // Scan 2 into BP-RETUR-01 succeeds
    const scan2 = applyScanInFabricRolls(state, gudang, [rollsB[0].qrCode], 'BP-RETUR-01', {
      entryType: 'return_defective_gelar',
    });
    expect(scan2.ok).toBe(true);
    state = scan2.data!.next;
    assertZeroDrift(state);

    const received = state.fabricRolls.find((r) => r.id === rollsB[0].id)!;
    expect(received.status).toBe('karantina_retur');
    expect(received.rackLocation).toBe('BP-RETUR-01');
    expect(received.returReceivedAt).toBeTruthy();
    expect(received.returReceivedBy).toBe(gudang.fullName);
    expect(received.rollHistory?.at(-1)?.action).toBe('scan_in_retur_rack');

    // Now SJR-ALR-* creation succeeds
    const sjRes = applyCreateSuratJalanRetur(state, gudang, {
      supplierName: 'PT Tekstil Uji R27',
      rollIds: [received.id],
    });
    expect(sjRes.ok).toBe(true);
    expect(sjRes.data!.sj.sjNumber).toMatch(/^SJR-ALR-/);
    state = sjRes.data!.next;
    assertZeroDrift(state);

    // Anti-mix: good rolls (supplier_receipt & return_from_gelar) rejected into BP-RETUR-01 or BP-REJECT-01
    const pendingGrn = applyReceiveFabricRolls(state, gudang, {
      fabricTypeId: state.fabricTypes[0].id,
      motifName: 'R27 Kain Bagus',
      colorVariant: 'Hitam',
      supplierName: 'PT Tekstil Uji R27',
      rackLocation: 'BP-A3',
      rollCount: 1,
      yardPerRoll: 80,
      pricePerYardRp: 20_000,
    }).data!;
    expect(applyScanInFabricRolls(pendingGrn.next, gudang, [pendingGrn.rolls[0].qrCode], 'BP-RETUR-01').ok).toBe(false);
    expect(applyScanInFabricRolls(pendingGrn.next, gudang, [pendingGrn.rolls[0].qrCode], 'BP-REJECT-01').ok).toBe(false);

    const retGelar = applySubmitGelarBatchInspection(state, produksi, {
      spkId: spk.id,
      items: [{ rollId: rollsA[0].id, disposition: 'return_to_rack', returnReason: 'Kembali rak' }],
    }).data!.next;
    expect(
      applyScanInFabricRolls(retGelar, gudang, [rollsA[0].qrCode], 'BP-RETUR-01', { entryType: 'return_from_gelar' }).ok
    ).toBe(false);
    expect(
      applyScanInFabricRolls(retGelar, gudang, [rollsA[0].qrCode], 'BP-REJECT-01', { entryType: 'return_from_gelar' }).ok
    ).toBe(false);
  });

  it('3. Q1=A rejects hold_on_floor & redirect_to_spk while legacy ditahan_meja_gelar snapshot stays Rp 0 drift', () => {
    let { state, gudang, produksi, spk, rollsA } = setupTwoMotifFactory();
    const spk2 = applyCreateMultiMotifSpk(state, state.users.find((u) => u.role === 'koordinator_produksi')!, {
      modelId: 'mdl-lala',
      motifs: [{ motifId: rollsA[0].motifId, targetRolls: 1 }],
    }).data!.spk;
    state = applyScanOutRollsToSpk(state, gudang, spk.id, [rollsA[0].qrCode]).data!.next;

    expect(
      applySubmitGelarBatchInspection(state, produksi, {
        spkId: spk.id,
        items: [{ rollId: rollsA[0].id, disposition: 'hold_on_floor', holdReason: 'Tahan' }],
      }).ok
    ).toBe(false);
    expect(
      applySubmitGelarBatchInspection(state, produksi, {
        spkId: spk.id,
        items: [{ rollId: rollsA[0].id, disposition: 'redirect_to_spk', targetSpkId: spk2.id, reason: 'Alih' }],
      }).ok
    ).toBe(false);

    // Legacy snapshot with ditahan_meja_gelar preserves Rp 0 drift
    const legacySnapshot: AloraDataset = {
      ...state,
      fabricRolls: state.fabricRolls.map((r) =>
        r.id === rollsA[0].id ? { ...r, status: 'ditahan_meja_gelar' as const } : r
      ),
    };
    assertZeroDrift(legacySnapshot);
  });

  it('4. D4: dropping full-returned motif completes SPK when remaining motif finishes, and Motif A scan-out does not clear pause when Motif B has 0 rolls', () => {
    let { state, koord, gudang, produksi, spk, smA, smB, rollsA, rollsB } = setupTwoMotifFactory();
    state = applyScanOutRollsToSpk(state, gudang, spk.id, [rollsA[0].qrCode, rollsB[0].qrCode]).data!.next;

    // Defective rollsA[0] & rollsB[0] -> both motifs now have 0 usable rolls and SPK is ditunda_kain_cacat
    state = applySubmitGelarBatchInspection(state, produksi, {
      spkId: spk.id,
      items: [
        { rollId: rollsA[0].id, disposition: 'defective_return_supplier', defectReason: 'Belang A' },
        { rollId: rollsB[0].id, disposition: 'defective_return_supplier', defectReason: 'Bolong B' },
      ],
    }).data!.next;
    expect(state.spks.find((s) => s.id === spk.id)?.status).toBe('ditunda_kain_cacat');

    // D4 auto-resume fix: scanning out replacement only for Motif A keeps ditunda_kain_cacat because Motif B still has 0 rolls
    state = applyScanOutRollsToSpk(state, gudang, spk.id, [rollsA[1].qrCode]).data!.next;
    expect(state.spks.find((s) => s.id === spk.id)?.status).toBe('ditunda_kain_cacat');

    // Eligibility checks: non-koordinator blocked; cut > 0 or downstream sewing/QC blocks drop; Motif B can drop
    expect(applyDropReturnedSpkMotif(state, produksi, { spkId: spk.id, spkMotifId: smB.id }).ok).toBe(false);
    const stateWithCutOnB: AloraDataset = {
      ...state,
      spkMotifs: state.spkMotifs.map((m) => (m.id === smB.id ? { ...m, totalCutPcs: 5 } : m)),
    };
    expect(applyDropReturnedSpkMotif(stateWithCutOnB, koord, { spkId: spk.id, spkMotifId: smB.id }).ok).toBe(false);
    const stateWithDownstreamOnB: AloraDataset = {
      ...state,
      sewingAssignments: [
        ...state.sewingAssignments,
        {
          id: 'sa-drop-block',
          spkId: spk.id,
          spkMotifId: smB.id,
          workerId: state.workers[0].id,
          assignedPcs: 4,
          returnedUnsewnPcs: 0,
          assignedAt: '2026-12-17T08:00:00+07:00',
        },
      ],
    };
    expect(applyDropReturnedSpkMotif(stateWithDownstreamOnB, koord, { spkId: spk.id, spkMotifId: smB.id }).ok).toBe(false);
    expect(evaluateSpkMotifDropEligibility(state, spk.id, smB.id).canDrop).toBe(true);

    const dropped = applyDropReturnedSpkMotif(state, koord, {
      spkId: spk.id,
      spkMotifId: smB.id,
      reason: 'Kain motif Beta habis retur supplier',
    });
    expect(dropped.ok).toBe(true);
    state = dropped.data!.next;
    assertZeroDrift(state);
    expect(state.spkMotifs.find((m) => m.id === smB.id)?.droppedAt).toBeTruthy();
    // Dropping Motif B leaves only Motif A (which already has rollsA[1]) -> auto-resumes to cutting!
    expect(state.spks.find((s) => s.id === spk.id)?.status).toBe('cutting');

    // Cannot drop the last active motif (Motif A)
    expect(evaluateSpkMotifDropEligibility(state, spk.id, smA.id).canDrop).toBe(false);

    // Finish Motif A end-to-end -> SPK reaches completed even with Motif B dropped!
    state = applySaveCuttingBreakdown(state, produksi, {
      spkMotifId: smA.id,
      sizeCutBreakdown: { ALL: 0, S: 10, M: 0, L: 0, XL: 0 },
    }).data!;
    const tailor = state.workers.find((w) => w.workerType === 'penjahit_internal' && w.isActive)!;
    const buttoner = state.workers.find((w) => w.workerType === 'operator_kancing' && w.isActive)!;
    const sewRes = applyAssignSewingWork(state, produksi, {
      spkMotifId: smA.id, workerId: tailor.id, assignedPcs: 10, sizeBreakdown: { S: 10 },
    });
    state = sewRes.data!.next;
    const btnRes = applyAssignButtoning(state, produksi, {
      spkMotifId: smA.id, sewingAssignmentId: sewRes.data!.assignment.id,
      mode: 'combined', lubangWorkerId: buttoner.id, pasangWorkerId: buttoner.id, qtyPcs: 10,
    });
    state = btnRes.data!.next;
    state = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sewRes.data!.assignment.id,
      buttoningAssignmentId: btnRes.data!.buttoning.id,
      passedGradeAPcs: 10, gradeBKainPcs: 0, gradeBJahitPcs: 0,
      reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, rejectTailorPcs: 0,
    }).data!.next;
    const steamRes = applyRecordSteamHandover(state, produksi, {
      spkMotifId: smA.id, steamedPcs: 10, trackingMode: 'batch', sizeLabel: 'S',
    });
    state = applyScanInFgBatchOrUnits(steamRes.data!.next, gudang, {
      batchId: steamRes.data!.batch.id,
      scannedQrs: [steamRes.data!.batch.batchQr],
    }).data!.next;

    expect(state.spks.find((s) => s.id === spk.id)?.status).toBe('completed');
    assertZeroDrift(state);
  });
});
