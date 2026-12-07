import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import type {
  CustomerReturn,
  FabricMotif,
  FabricRoll,
  FinishedGoodsBatch,
  InventoryTransaction,
  MasterModel,
  OutboundLog,
  PieceRateLedgerRow,
  ProductionSpk,
  QcInspection,
  SpkMotifItem,
} from '../../types';
import { calculateFactoryValuation } from '../valuationEngine';

const BASE_MODEL: MasterModel = {
  id: 'mdl-1',
  modelCode: 'MDL-MLS',
  modelName: 'Melisa Oneset',
  category: 'Oneset',
  samplePhotoUrl: '',
  closureType: 'button',
  titikKancing: 5,
  sewingRateRp: 6000,
  cmtRateRp: 7500,
  lubangRatePerTitikRp: 50,
  pasangRatePerTitikRp: 50,
  sellingPriceEstimateRp: 95000,
  isActive: true,
  createdAt: '2026-12-01T08:00:00+07:00',
  updatedAt: '2026-12-01T08:00:00+07:00',
};

describe('Zero-Drift Asset Valuation & HPP Engine', () => {
  it('conserves Rp 0.00 on the default Alora Garment Tasikmalaya seed dataset', () => {
    const seed = createInitialAloraState();
    const report = calculateFactoryValuation({
      models: seed.models,
      motifs: seed.fabricMotifs,
      rolls: seed.fabricRolls,
      spks: seed.spks,
      spkMotifs: seed.spkMotifs,
      qcInspections: seed.qcInspections,
      fgBatches: seed.fgBatches,
      outboundLogs: seed.outboundLogs,
      customerReturns: seed.customerReturns,
      inventoryItems: seed.inventoryItems,
      inventoryTransactions: seed.inventoryTransactions,
      pieceRateLedger: seed.pieceRateLedger,
      wasteLogs: seed.wasteLogs,
    });

    expect(Math.abs(report.conservationDriftExactRp)).toBeLessThan(1e-6);
    expect(report.removedDefectiveFabricRp).toBe(80 * 22000);
    expect(report.removedDefectiveRollsRp).toBe(80 * 22000);
    expect(report.bestSellerModels.length).toBeGreaterThan(0);
  });

  it('matches exact Rp 8.608.000 red-team multi-motif + partial retur + Grade B stress test', () => {
    const motifs: FabricMotif[] = [
      { id: 'm1', fabricTypeId: 'ft1', motifCode: 'M1', motifName: 'Motif 1', colorVariant: 'Navy', photoUrl: '', minStockYards: 100, isActive: true, createdAt: '2026-12-01' },
      { id: 'm2', fabricTypeId: 'ft1', motifCode: 'M2', motifName: 'Motif 2', colorVariant: 'Sage', photoUrl: '', minStockYards: 100, isActive: true, createdAt: '2026-12-01' },
    ];
    const spk: ProductionSpk = {
      id: 'spk-sr75',
      spkCode: 'SR-75',
      modelId: 'mdl-1',
      titikKancing: 5,
      status: 'in_progress',
      createdBy: 'Pak Amin',
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    };
    const spkMotifs: SpkMotifItem[] = [
      { id: 'sm1', spkId: 'spk-sr75', motifId: 'm1', targetRolls: 2, sizeCutBreakdown: { ALL: 60, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 60 },
      { id: 'sm2', spkId: 'spk-sr75', motifId: 'm2', targetRolls: 1, sizeCutBreakdown: { ALL: 40, S: 0, M: 0, L: 0, XL: 0 }, totalCutPcs: 40 },
    ];
    const rolls: FabricRoll[] = [
      { id: 'r1', qrCode: 'ALR-R-1', motifId: 'm1', rollNumber: 1, supplierName: 'Sup', rackLocation: 'A1', yardInitial: 130, yardUsedInSpk: 130, yardReturned: 0, pricePerYardRp: 20000, priceStatus: 'confirmed', status: 'consumed_in_spk', spkId: 'spk-sr75', receivedAt: '2026-12-01' },
      { id: 'r2', qrCode: 'ALR-R-2', motifId: 'm1', rollNumber: 2, supplierName: 'Sup', rackLocation: 'KAR', yardInitial: 130, yardUsedInSpk: 20, yardReturned: 110, pricePerYardRp: 20000, priceStatus: 'confirmed', status: 'karantina_retur', spkId: 'spk-sr75', receivedAt: '2026-12-01' },
      { id: 'r3', qrCode: 'ALR-R-3', motifId: 'm2', rollNumber: 1, supplierName: 'Sup', rackLocation: 'A2', yardInitial: 100, yardUsedInSpk: 100, yardReturned: 0, pricePerYardRp: 24000, priceStatus: 'confirmed', status: 'consumed_in_spk', spkId: 'spk-sr75', receivedAt: '2026-12-01' },
    ];
    const inventoryTransactions: InventoryTransaction[] = [
      { id: 'tx1', itemId: 'i1', txType: 'out', allocationTarget: 'spk', spkId: 'spk-sr75', qty: 100, unitPriceRp: 5000, createdAt: '2026-12-01' },
    ];
    const qcInspections: QcInspection[] = [
      { id: 'q1', spkId: 'spk-sr75', spkMotifId: 'sm1', sewingAssignmentId: 'sa1', passedGradeAPcs: 40, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0.8, gradeBKainPcs: 0, gradeBJahitPcs: 0, inspectedAt: '2026-12-01' },
      { id: 'q2', spkId: 'spk-sr75', spkMotifId: 'sm2', sewingAssignmentId: 'sa2', passedGradeAPcs: 36, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 2, gradeBJahitPcs: 2, inspectedAt: '2026-12-01' },
    ];
    const pieceRateLedger: PieceRateLedgerRow[] = [
      { id: 'l1', spkId: 'spk-sr75', spkMotifId: 'sm1', modelId: 'mdl-1', workerId: 'w1', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 40, titikKancing: 5, unitRateRp: 6500, adjustmentRp: 0, grossPayRp: 260000, status: 'unpaid', earnedAt: '2026-12-01' },
      { id: 'l2', spkId: 'spk-sr75', spkMotifId: 'sm2', modelId: 'mdl-1', workerId: 'w1', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 36, titikKancing: 5, unitRateRp: 6500, adjustmentRp: 0, grossPayRp: 234000, status: 'unpaid', earnedAt: '2026-12-01' },
      { id: 'l3', spkId: 'spk-sr75', spkMotifId: 'sm2', modelId: 'mdl-1', workerId: 'w1', roleCategory: 'sewing', gradeAttributed: 'B', qtyPcs: 4, titikKancing: 5, unitRateRp: 3500, adjustmentRp: 0, grossPayRp: 14000, status: 'unpaid', earnedAt: '2026-12-01' },
    ];
    const fgBatches: FinishedGoodsBatch[] = [
      { id: 'b1', batchQr: 'ALR-B-1', spkId: 'spk-sr75', spkMotifId: 'sm1', grade: 'A', trackingMode: 'batch', sizeLabel: 'MIX', rackLocation: 'FG', initialPcs: 30, inStockPcs: 12, shippedPcs: 18, status: 'in_stock', createdAt: '2026-12-01' },
      { id: 'b2', batchQr: 'ALR-B-2', spkId: 'spk-sr75', spkMotifId: 'sm2', grade: 'A', trackingMode: 'batch', sizeLabel: 'MIX', rackLocation: 'FG', initialPcs: 36, inStockPcs: 36, shippedPcs: 0, status: 'in_stock', createdAt: '2026-12-01' },
      { id: 'b3', batchQr: 'ALR-B-3', spkId: 'spk-sr75', spkMotifId: 'sm2', grade: 'B', trackingMode: 'batch', sizeLabel: 'MIX', rackLocation: 'FG', initialPcs: 2, inStockPcs: 2, shippedPcs: 0, status: 'in_stock', createdAt: '2026-12-01' },
    ];
    const outboundLogs: OutboundLog[] = [
      { id: 'o1', batchId: 'b1', spkId: 'spk-sr75', spkMotifId: 'sm1', grade: 'A', qtyPcs: 18, destination: 'Buyer', unitQrs: [], shippedAt: '2026-12-01' },
    ];

    const res = calculateFactoryValuation({
      models: [BASE_MODEL],
      motifs,
      rolls,
      spks: [spk],
      spkMotifs,
      qcInspections,
      fgBatches,
      outboundLogs,
      customerReturns: [],
      inventoryItems: [],
      inventoryTransactions,
      pieceRateLedger,
      wasteLogs: [],
    });

    expect(res.totalSpkInputsExactRp).toBe(6408000);
    expect(res.totalSpkAccountedExactRp).toBe(6408000);
    expect(Math.abs(res.conservationDriftExactRp)).toBeLessThan(1e-9);
    expect(res.removedDefectiveFabricRp).toBe(2200000);
    expect(res.removedDefectiveRollsRp).toBe(2200000);
    expect(res.netShippedCogsRp).toBe(1107000);
  });

  it('holds Rp 0.00 conservation drift across 600 random fast-check scenarios (multi-motif, prime cuts, partial retur, return_from_spk, Grade B, COD downgrade)', () => {
    const motifScenarioArb = fc.record({
      yardInitial: fc.integer({ min: 20, max: 200 }),
      returnRatio: fc.double({ min: 0, max: 1, noNaN: true }),
      pricePerYard: fc.integer({ min: 15000, max: 45000 }),
      cutPcs: fc.integer({ min: 0, max: 199 }), // includes 0 (staged cutting) & prime numbers (59, 97, 131)
      qaRatio: fc.double({ min: 0, max: 1, noNaN: true }),
      qbRatio: fc.double({ min: 0, max: 1, noNaN: true }),
      laborARp: fc.integer({ min: 0, max: 900000 }),
      laborBRp: fc.integer({ min: 0, max: 250000 }),
      readyARatio: fc.double({ min: 0, max: 1, noNaN: true }),
      shipARatio: fc.double({ min: 0, max: 1, noNaN: true }),
      downgradeCount: fc.integer({ min: 0, max: 10 }),
      shipBRatio: fc.double({ min: 0, max: 1, noNaN: true }),
    });

    const spkScenarioArb = fc.record({
      accOutRp: fc.integer({ min: 0, max: 1500000 }),
      accReturnRatio: fc.double({ min: 0, max: 1, noNaN: true }),
      motifs: fc.array(motifScenarioArb, { minLength: 1, maxLength: 5 }),
    });

    fc.assert(
      fc.property(spkScenarioArb, (scenario) => {
        const spk: ProductionSpk = {
          id: 'spk-fc',
          spkCode: 'SPK-FC',
          modelId: 'mdl-1',
          titikKancing: 5,
          status: 'in_progress',
          createdBy: 'Pak Amin',
          createdAt: '2026-12-01',
          updatedAt: '2026-12-01',
        };

        const motifs: FabricMotif[] = [];
        const spkMotifs: SpkMotifItem[] = [];
        const rolls: FabricRoll[] = [];
        const qcs: QcInspection[] = [];
        const ledger: PieceRateLedgerRow[] = [];
        const batches: FinishedGoodsBatch[] = [];
        const outbounds: OutboundLog[] = [];
        const returns: CustomerReturn[] = [];

        scenario.motifs.forEach((m, idx) => {
          const mId = `m-${idx}`;
          const smId = `sm-${idx}`;
          motifs.push({
            id: mId,
            fabricTypeId: 'ft1',
            motifCode: `MTF-${idx}`,
            motifName: `Motif ${idx}`,
            colorVariant: 'Std',
            photoUrl: '',
            minStockYards: 50,
            isActive: true,
            createdAt: '2026-12-01',
          });
          spkMotifs.push({
            id: smId,
            spkId: spk.id,
            motifId: mId,
            targetRolls: 1,
            sizeCutBreakdown: { ALL: m.cutPcs, S: 0, M: 0, L: 0, XL: 0 },
            totalCutPcs: m.cutPcs,
          });

          const yardReturned = Math.round(m.yardInitial * m.returnRatio);
          rolls.push({
            id: `r-${idx}`,
            qrCode: `ALR-R-${idx}`,
            motifId: mId,
            rollNumber: 1,
            supplierName: 'Sup',
            rackLocation: 'A1',
            yardInitial: m.yardInitial,
            yardUsedInSpk: m.yardInitial - yardReturned,
            yardReturned,
            pricePerYardRp: m.pricePerYard,
            priceStatus: 'confirmed',
            status: yardReturned > 0 ? 'karantina_retur' : 'consumed_in_spk',
            spkId: spk.id,
            receivedAt: '2026-12-01',
          });

          const qa = Math.floor(m.cutPcs * m.qaRatio);
          const qb = Math.floor((m.cutPcs - qa) * m.qbRatio);
          if (qa > 0 || qb > 0) {
            qcs.push({
              id: `qc-${idx}`,
              spkId: spk.id,
              spkMotifId: smId,
              sewingAssignmentId: `sa-${idx}`,
              passedGradeAPcs: qa,
              reworkSeamPcs: 0,
              reworkPanelPcs: 0,
              permakMetersUsed: 0,
              gradeBKainPcs: qb,
              gradeBJahitPcs: 0,
              inspectedAt: '2026-12-01',
            });
          }

          if (qa > 0 && m.laborARp > 0) {
            ledger.push({
              id: `la-${idx}`,
              spkId: spk.id,
              spkMotifId: smId,
              modelId: 'mdl-1',
              workerId: 'w1',
              roleCategory: 'sewing',
              gradeAttributed: 'A',
              qtyPcs: qa,
              titikKancing: 5,
              unitRateRp: m.laborARp / qa,
              adjustmentRp: 0,
              grossPayRp: m.laborARp,
              status: 'unpaid',
              earnedAt: '2026-12-01',
            });
          }
          if (qb > 0 && m.laborBRp > 0) {
            ledger.push({
              id: `lb-${idx}`,
              spkId: spk.id,
              spkMotifId: smId,
              modelId: 'mdl-1',
              workerId: 'w1',
              roleCategory: 'sewing',
              gradeAttributed: 'B',
              qtyPcs: qb,
              titikKancing: 5,
              unitRateRp: m.laborBRp / qb,
              adjustmentRp: 0,
              grossPayRp: m.laborBRp,
              status: 'unpaid',
              earnedAt: '2026-12-01',
            });
          }

          const shipA = Math.floor(qa * m.shipARatio);
          const down = Math.min(shipA, m.downgradeCount);
          const readyA = Math.floor((qa - shipA) * m.readyARatio);
          if (readyA > 0 || shipA > 0) {
            batches.push({
              id: `ba-${idx}`,
              batchQr: `ALR-BA-${idx}`,
              spkId: spk.id,
              spkMotifId: smId,
              grade: 'A',
              trackingMode: 'batch',
              sizeLabel: 'MIX',
              rackLocation: 'FG',
              initialPcs: readyA + shipA,
              inStockPcs: readyA,
              shippedPcs: shipA - down,
              status: 'in_stock',
              createdAt: '2026-12-01',
            });
          }
          if (shipA > 0) {
            outbounds.push({
              id: `oa-${idx}`,
              batchId: `ba-${idx}`,
              spkId: spk.id,
              spkMotifId: smId,
              grade: 'A',
              qtyPcs: shipA,
              destination: 'Buyer',
              unitQrs: [],
              shippedAt: '2026-12-01',
            });
          }
          if (down > 0) {
            returns.push({
              id: `ret-${idx}`,
              batchId: `ba-${idx}`,
              spkId: spk.id,
              spkMotifId: smId,
              originalGrade: 'A',
              finalGrade: 'B',
              qtyPcs: down,
              status: 'restocked',
              reason: 'COD downgrade',
              returnedAt: '2026-12-02',
            });
          }

          const totalB = qb + down;
          const shipB = Math.floor(totalB * m.shipBRatio);
          const readyB = totalB - shipB;
          if (totalB > 0) {
            batches.push({
              id: `bb-${idx}`,
              batchQr: `ALR-BB-${idx}`,
              spkId: spk.id,
              spkMotifId: smId,
              grade: 'B',
              trackingMode: 'batch',
              sizeLabel: 'MIX',
              rackLocation: 'FG-B',
              initialPcs: totalB,
              inStockPcs: readyB,
              shippedPcs: shipB,
              status: 'in_stock',
              createdAt: '2026-12-01',
            });
          }
          if (shipB > 0) {
            outbounds.push({
              id: `ob-${idx}`,
              batchId: `bb-${idx}`,
              spkId: spk.id,
              spkMotifId: smId,
              grade: 'B',
              qtyPcs: shipB,
              destination: 'Buyer B',
              unitQrs: [],
              shippedAt: '2026-12-02',
            });
          }
        });

        const accRetRp = Math.round(scenario.accOutRp * scenario.accReturnRatio);
        const invTxs: InventoryTransaction[] = [
          { id: 'tx-out', itemId: 'i1', txType: 'out', allocationTarget: 'spk', spkId: spk.id, qty: 1, unitPriceRp: scenario.accOutRp, createdAt: '2026-12-01' },
          { id: 'tx-ret', itemId: 'i1', txType: 'return_from_spk', allocationTarget: 'spk', spkId: spk.id, qty: 1, unitPriceRp: accRetRp, createdAt: '2026-12-02' },
        ];

        const report = calculateFactoryValuation({
          models: [BASE_MODEL],
          motifs,
          rolls,
          spks: [spk],
          spkMotifs,
          qcInspections: qcs,
          fgBatches: batches,
          outboundLogs: outbounds,
          customerReturns: returns,
          inventoryItems: [],
          inventoryTransactions: invTxs,
          pieceRateLedger: ledger,
          wasteLogs: [],
        });

        expect(Number.isNaN(report.totalSpkAccountedExactRp)).toBe(false);
        expect(Math.abs(report.conservationDriftExactRp)).toBeLessThan(1e-5);
      }),
      { numRuns: 600 }
    );
  });
});
