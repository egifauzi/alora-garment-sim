import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type {
  FabricMotif,
  FabricRoll,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  PieceRateLedgerRow,
  SewingAssignment,
  SpkMotifItem,
  Worker,
} from '../../types';
import {
  buildPayrollRangeSummary,
  markPayrollRangePaid,
  recalculateUnpaidLedgerForModel,
} from '../payrollEngine';
import {
  resolveRepeatOrderMotif,
  validateButtoningQuota,
  validateFgOutbound,
  validateQcInspectionInput,
  validateSewingAssignment,
  validateSteamInput,
} from '../quotaGuards';

const SAMPLE_WORKERS: Worker[] = [
  { id: 'w-sew', workerCode: 'JHT-01', fullName: 'Penjahit A', workerType: 'penjahit_internal', mandorGroup: 'A', phone: '081', isActive: true, createdAt: '2026-12-01' },
  { id: 'w-btn', workerCode: 'KNC-01', fullName: 'Operator Kancing B', workerType: 'operator_kancing', mandorGroup: 'K', phone: '082', isActive: true, createdAt: '2026-12-01' },
];

describe('Repeat-Order Motif Coding & Production Stage Quota Guards', () => {
  it('forces new motif code R01..Rn when active stock is 0, and continues MAX(roll)+1 when stock > 0', () => {
    const motif: FabricMotif = {
      id: 'm1',
      fabricTypeId: 'ft1',
      motifCode: 'MTF-RTWL-001',
      motifName: 'Polkadot Klasik',
      colorVariant: 'Navy',
      photoUrl: '',
      minStockYards: 100,
      isActive: true,
      createdAt: '2026-11-01',
    };

    const depletedRolls: FabricRoll[] = [
      { id: 'r1', qrCode: 'ALR-R-1', motifId: 'm1', rollNumber: 1, supplierName: 'S', rackLocation: 'A', yardInitial: 100, yardUsedInSpk: 100, yardReturned: 0, pricePerYardRp: 20000, priceStatus: 'confirmed', status: 'consumed_in_spk', receivedAt: '2026-11-01' },
      { id: 'r2', qrCode: 'ALR-R-2', motifId: 'm1', rollNumber: 2, supplierName: 'S', rackLocation: 'A', yardInitial: 100, yardUsedInSpk: 0, yardReturned: 100, pricePerYardRp: 20000, priceStatus: 'confirmed', status: 'selesai_retur', receivedAt: '2026-11-01' },
    ];

    const resDepleted = resolveRepeatOrderMotif({
      motifName: 'Polkadot Klasik',
      fabricTypeCode: 'RTWL',
      incomingRollCount: 4,
      existingMotifs: [motif],
      existingRolls: depletedRolls,
    });
    expect(resDepleted.mode).toBe('new_motif_code');
    expect(resDepleted.motifCode).toBe('MTF-RTWL-002');
    expect(resDepleted.startRollNumber).toBe(1);
    expect(resDepleted.endRollNumber).toBe(4);

    const activeRolls: FabricRoll[] = [
      ...depletedRolls,
      { id: 'r3', qrCode: 'ALR-R-3', motifId: 'm1', rollNumber: 5, supplierName: 'S', rackLocation: 'A', yardInitial: 100, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 21000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-11-10' },
    ];
    const resContinue = resolveRepeatOrderMotif({
      motifName: 'Polkadot Klasik',
      fabricTypeCode: 'RTWL',
      incomingRollCount: 3,
      existingMotifs: [motif],
      existingRolls: activeRolls,
    });
    expect(resContinue.mode).toBe('continue_existing_code');
    expect(resContinue.motifCode).toBe('MTF-RTWL-001');
    expect(resContinue.startRollNumber).toBe(6);
    expect(resContinue.endRollNumber).toBe(8);

    const resForceNewLot = resolveRepeatOrderMotif({
      motifName: 'Polkadot Klasik',
      fabricTypeCode: 'RTWL',
      incomingRollCount: 2,
      existingMotifs: [motif],
      existingRolls: activeRolls,
      forceNewLot: true,
    });
    expect(resForceNewLot.mode).toBe('new_motif_code');
    expect(resForceNewLot.startRollNumber).toBe(1);
    expect(resForceNewLot.hasActiveMatch).toBe(true);
    expect(resForceNewLot.activeRollCount).toBe(1);
  });

  it('strictly matches (fabricTypeId, motifName, colorVariant) for repeat-order continuation', () => {
    const motif: FabricMotif = {
      id: 'm1',
      fabricTypeId: 'ft-rtwl',
      motifCode: 'MTF-RTWL-001',
      motifName: 'Polkadot Klasik',
      colorVariant: 'Navy',
      photoUrl: '',
      minStockYards: 100,
      isActive: true,
      createdAt: '2026-11-01',
    };
    const activeRolls: FabricRoll[] = [
      { id: 'r1', qrCode: 'ALR-R-000001', motifId: 'm1', rollNumber: 2, supplierName: 'S', rackLocation: 'A', yardInitial: 100, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 21000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-11-10' },
    ];

    const diffColor = resolveRepeatOrderMotif({
      motifName: 'Polkadot Klasik',
      fabricTypeCode: 'RTWL',
      fabricTypeId: 'ft-rtwl',
      colorVariant: 'Sage',
      incomingRollCount: 2,
      existingMotifs: [motif],
      existingRolls: activeRolls,
    });
    expect(diffColor.mode).toBe('new_motif_code');
    expect(diffColor.hasActiveMatch).toBe(false);
    expect(diffColor.activeRollCount).toBe(0);

    const diffType = resolveRepeatOrderMotif({
      motifName: 'Polkadot Klasik',
      fabricTypeCode: 'CRKL',
      fabricTypeId: 'ft-crkl',
      colorVariant: 'Navy',
      incomingRollCount: 2,
      existingMotifs: [motif],
      existingRolls: activeRolls,
    });
    expect(diffType.mode).toBe('new_motif_code');
    expect(diffType.hasActiveMatch).toBe(false);

    const sameTrio = resolveRepeatOrderMotif({
      motifName: '  polkadot klasik ',
      fabricTypeCode: 'RTWL',
      fabricTypeId: 'ft-rtwl',
      colorVariant: ' navy ',
      incomingRollCount: 2,
      existingMotifs: [motif],
      existingRolls: activeRolls,
    });
    expect(sameTrio.mode).toBe('continue_existing_code');
    expect(sameTrio.motifCode).toBe('MTF-RTWL-001');
    expect(sameTrio.startRollNumber).toBe(3);
    expect(sameTrio.endRollNumber).toBe(4);
    expect(sameTrio.hasActiveMatch).toBe(true);
    expect(sameTrio.activeRollCount).toBe(1);
  });

  it('strictly enforces Cutting -> Sewing -> Buttoning -> QC (+Cadangan Permak) -> Steam -> Per-Pcs Outbound caps', () => {
    const spkMotif: SpkMotifItem = {
      id: 'sm1',
      spkId: 'spk1',
      motifId: 'm1',
      targetRolls: 2,
      sizeCutBreakdown: { ALL: 50, S: 0, M: 0, L: 0, XL: 0 },
      totalCutPcs: 50,
    };
    const existingSewing: SewingAssignment[] = [
      { id: 'sa1', spkId: 'spk1', spkMotifId: 'sm1', workerId: 'w-sew', assignedPcs: 35, returnedUnsewnPcs: 5, assignedAt: '2026-12-01' },
    ];

    // Remaining sewing quota is 50 - (35 - 5) = 20
    expect(validateSewingAssignment({ spkMotif, sewingAssignments: existingSewing, requestedPcs: 21 }).ok).toBe(false);
    expect(validateSewingAssignment({ spkMotif, sewingAssignments: existingSewing, requestedPcs: 20 }).ok).toBe(true);

    // Buttoning capped at net sewn (30) and disallowed if titikKancing === 0
    expect(
      validateButtoningQuota({ titikKancing: 0, spkMotifId: 'sm1', sewingAssignments: existingSewing, buttoningAssignments: [], requestedPcs: 10 }).ok
    ).toBe(false);
    expect(
      validateButtoningQuota({ titikKancing: 5, spkMotifId: 'sm1', sewingAssignments: existingSewing, buttoningAssignments: [], requestedPcs: 31 }).ok
    ).toBe(false);

    // QC Rework Panel fails if Cadangan Permak meters insufficient
    const qcFailPermak = validateQcInspectionInput({
      assignment: existingSewing[0],
      motifId: 'm1',
      titikKancing: 0,
      buttoningAssignments: [],
      qcInspections: [],
      remnantStocks: [{ motifId: 'm1', balanceMeters: 0.4, updatedAt: '2026-12-01' }],
      passedGradeAPcs: 10,
      reworkSeamPcs: 0,
      reworkPanelPcs: 2,
      permakMetersUsed: 1.0,
      gradeBKainPcs: 0,
      gradeBJahitPcs: 0,
    });
    expect(qcFailPermak.ok).toBe(false);

    // Steam capped at passedGradeAPcs
    expect(
      validateSteamInput({
        spkMotifId: 'sm1',
        qcInspections: [{ id: 'q1', spkId: 'spk1', spkMotifId: 'sm1', sewingAssignmentId: 'sa1', passedGradeAPcs: 15, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, inspectedAt: '2026-12-01' }],
        steamEntries: [{ id: 'st1', spkId: 'spk1', spkMotifId: 'sm1', steamedGradeAPcs: 10, handedToFg: true, steamedAt: '2026-12-01' }],
        steamedPcs: 6,
      }).ok
    ).toBe(false);

    // Dual-Mode Per-Pcs Outbound anti-double-scan & mandatory unit QR check
    const batchPerPcs: FinishedGoodsBatch = {
      id: 'b-pcs',
      batchQr: 'ALR-B-900',
      spkId: 'spk1',
      spkMotifId: 'sm1',
      grade: 'A',
      trackingMode: 'per_pcs',
      sizeLabel: 'ALL',
      rackLocation: 'FG-A1',
      initialPcs: 3,
      inStockPcs: 3,
      shippedPcs: 0,
      status: 'in_stock',
      createdAt: '2026-12-01',
    };
    const units: FinishedGoodsUnit[] = [
      { id: 'u1', unitQr: 'ALR-U-001', batchId: 'b-pcs', sizeLabel: 'ALL', status: 'in_stock' },
      { id: 'u2', unitQr: 'ALR-U-002', batchId: 'b-pcs', sizeLabel: 'ALL', status: 'in_stock' },
      { id: 'u3', unitQr: 'ALR-U-003', batchId: 'b-pcs', sizeLabel: 'ALL', status: 'shipped' },
    ];

    expect(validateFgOutbound({ batch: batchPerPcs, allUnits: units, qtyPcs: 2, scannedUnitQrs: [] }).ok).toBe(false);
    expect(validateFgOutbound({ batch: batchPerPcs, allUnits: units, qtyPcs: 2, scannedUnitQrs: ['ALR-U-001', 'ALR-U-001'] }).ok).toBe(false);
    expect(validateFgOutbound({ batch: batchPerPcs, allUnits: units, qtyPcs: 2, scannedUnitQrs: ['ALR-U-001', 'ALR-U-003'] }).ok).toBe(false);
    expect(validateFgOutbound({ batch: batchPerPcs, allUnits: units, qtyPcs: 2, scannedUnitQrs: ['ALR-U-001', 'ALR-U-002'] }).ok).toBe(true);
  });
});

describe('Flexible Date-Range Payroll Borongan & Anti-Double-Pay Invariants', () => {
  it('handles Asia/Jakarta WIB midnight boundaries accurately and locks paid rows against tariff edits & double-pay', () => {
    // 2026-12-03T18:30:00Z === 2026-12-04T01:30:00+07:00 (Friday Dec 4 in WIB, though still Dec 3 in UTC!)
    const ledger: PieceRateLedgerRow[] = [
      {
        id: 'row-wib-dec4',
        spkId: 'spk1',
        spkMotifId: 'sm1',
        modelId: 'mdl-1',
        workerId: 'w-sew',
        roleCategory: 'sewing',
        gradeAttributed: 'A',
        qtyPcs: 20,
        titikKancing: 5,
        unitRateRp: 6000,
        adjustmentRp: 0,
        grossPayRp: 120000,
        status: 'unpaid',
        earnedAt: '2026-12-03T18:30:00.000Z',
      },
      {
        id: 'row-btn-dec4',
        spkId: 'spk1',
        spkMotifId: 'sm1',
        modelId: 'mdl-1',
        workerId: 'w-btn',
        roleCategory: 'button_combined',
        gradeAttributed: 'A',
        qtyPcs: 20,
        titikKancing: 5,
        unitRateRp: 100,
        adjustmentRp: 5000,
        grossPayRp: 15000,
        status: 'unpaid',
        earnedAt: '2026-12-04T02:00:00.000Z',
      },
    ];

    // Querying Dec 1..Dec 3 WIB should NOT pick up the 01:30 WIB Dec 4 row
    const dec3Summary = buildPayrollRangeSummary({
      ledger,
      workers: SAMPLE_WORKERS,
      fromDate: '2026-12-01',
      toDate: '2026-12-03',
    });
    expect(dec3Summary.rowIds).toHaveLength(0);

    // Querying Dec 4 WIB picks up both Tailor (120k) + Buttoner (20*5*100 + 5k = 15k) = 135k
    const run1 = markPayrollRangePaid({
      ledger,
      existingRuns: [],
      workers: SAMPLE_WORKERS,
      fromDate: '2026-12-04',
      toDate: '2026-12-04',
      paidBy: 'Finance',
    });
    expect(run1.ok).toBe(true);
    expect(run1.data!.payrollRun.grandTotalRp).toBe(135000);

    // Re-running overlapping range Dec 1..Dec 10 yields 0 unpaid items (0% double-pay!)
    const run2 = markPayrollRangePaid({
      ledger: run1.data!.updatedLedger,
      existingRuns: [run1.data!.payrollRun],
      workers: SAMPLE_WORKERS,
      fromDate: '2026-12-01',
      toDate: '2026-12-10',
      paidBy: 'Finance',
    });
    expect(run2.ok).toBe(false);

    // Updating MasterModel tariff does NOT mutate already paid rows
    const afterTariffChange = recalculateUnpaidLedgerForModel({
      ledger: run1.data!.updatedLedger,
      workers: SAMPLE_WORKERS,
      model: {
        id: 'mdl-1',
        modelCode: 'MDL-1',
        modelName: 'Melisa',
        category: 'Oneset',
        samplePhotoUrl: '',
        closureType: 'button',
        titikKancing: 5,
        sewingRateRp: 9999,
        cmtRateRp: 9999,
        lubangRatePerTitikRp: 99,
        pasangRatePerTitikRp: 99,
        sellingPriceEstimateRp: 100000,
        isActive: true,
        createdAt: '2026-12-01',
        updatedAt: '2026-12-05',
      },
    });
    expect(afterTariffChange[0].grossPayRp).toBe(120000);
  });

  it('guarantees 0% double-pay across arbitrary overlapping payroll runs (fast-check)', () => {
    const rowArb = fc.record({
      day: fc.integer({ min: 1, max: 28 }),
      qty: fc.integer({ min: 1, max: 100 }),
      rate: fc.integer({ min: 1000, max: 10000 }),
    });
    const rangeArb = fc
      .tuple(fc.integer({ min: 1, max: 28 }), fc.integer({ min: 1, max: 28 }))
      .map(([a, b]) => ({
        from: `2026-12-${String(Math.min(a, b)).padStart(2, '0')}`,
        to: `2026-12-${String(Math.max(a, b)).padStart(2, '0')}`,
      }));

    fc.assert(
      fc.property(
        fc.array(rowArb, { minLength: 1, maxLength: 25 }),
        fc.array(rangeArb, { minLength: 1, maxLength: 8 }),
        (rawRows, ranges) => {
          let currentLedger: PieceRateLedgerRow[] = rawRows.map((r, i) => ({
            id: `r-${i}`,
            spkId: 's1',
            spkMotifId: 'sm1',
            modelId: 'mdl-1',
            workerId: 'w-sew',
            roleCategory: 'sewing',
            gradeAttributed: 'A',
            qtyPcs: r.qty,
            titikKancing: 0,
            unitRateRp: r.rate,
            adjustmentRp: 0,
            grossPayRp: r.qty * r.rate,
            status: 'unpaid',
            earnedAt: `2026-12-${String(r.day).padStart(2, '0')}T10:00:00+07:00`,
          }));

          const totalEarned = currentLedger.reduce((s, r) => s + r.grossPayRp, 0);
          let totalDisbursedAcrossRuns = 0;
          const runs = [];

          for (const rg of ranges) {
            const res = markPayrollRangePaid({
              ledger: currentLedger,
              existingRuns: runs,
              workers: SAMPLE_WORKERS,
              fromDate: rg.from,
              toDate: rg.to,
              paidBy: 'Finance',
            });
            if (res.ok && res.data) {
              currentLedger = res.data.updatedLedger;
              runs.push(res.data.payrollRun);
              totalDisbursedAcrossRuns += res.data.payrollRun.grandTotalRp;
            }
          }

          const remainingUnpaid = currentLedger
            .filter((r) => r.status === 'unpaid')
            .reduce((s, r) => s + r.grossPayRp, 0);

          expect(totalDisbursedAcrossRuns + remainingUnpaid).toBe(totalEarned);
        }
      ),
      { numRuns: 250 }
    );
  });
});
