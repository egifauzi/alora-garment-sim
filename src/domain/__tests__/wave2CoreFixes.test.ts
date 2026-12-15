import { describe, expect, it } from 'vitest';
import { createBlankAloraState } from '../../data/seedIndex';
import { buildUnitThermalLabel } from '../../features/gudang-jadi/fgUiHelpers';
import { buildThermalLabelsForBatch } from '../../features/produksi-wip/SteamBatchHistoryCard';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import { applyAddFabricType } from '../../store/fabricActions';
import { applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import type { Worker } from '../../types';
import {
  calculateFactoryValuation,
  getReconciledAssetDisplayBuckets,
} from '../valuationEngine';
import { suggestNextWorkerCode } from '../workerCodeHelper';

const NOW = '2026-12-04T09:00:00.000Z';

function makeWorker(id: string, workerCode: string, workerType: Worker['workerType']): Worker {
  return { id, workerCode, fullName: `Pekerja ${workerCode}`, workerType, mandorGroup: 'Blok A', phone: '0812000', isActive: true, createdAt: NOW };
}

describe('Wave 2 Core Fixes', () => {
  describe('F-2: suggestNextWorkerCode', () => {
    it('suggests 001 per prefix on empty list', () => {
      expect(suggestNextWorkerCode([], 'penjahit_internal')).toBe('JHT-001');
      expect(suggestNextWorkerCode([], 'cmt_maklon')).toBe('CMT-001');
      expect(suggestNextWorkerCode([], 'operator_kancing')).toBe('KNC-001');
    });

    it('supports 2-digit legacy seed codes and returns MAX + 1 per prefix', () => {
      const existing: Worker[] = [
        makeWorker('w1', 'JHT-001', 'penjahit_internal'),
        makeWorker('w2', 'jht-005', 'penjahit_internal'),
        makeWorker('w3', 'CMT-01', 'cmt_maklon'),
        makeWorker('w4', 'KNC-02', 'operator_kancing'),
      ];
      expect(suggestNextWorkerCode(existing, 'penjahit_internal')).toBe('JHT-006');
      expect(suggestNextWorkerCode(existing, 'cmt_maklon')).toBe('CMT-002');
      expect(suggestNextWorkerCode(existing, 'operator_kancing')).toBe('KNC-003');
    });
  });

  describe('F-2: Case-insensitive unique validation for workerCode and modelCode', () => {
    it('rejects duplicate workerCode case-insensitively and allows editing same id', () => {
      const state0 = createBlankAloraState();
      const owner = state0.users.find((u) => u.role === 'owner')!;
      const r1 = applyAdminAndPayrollHelpers(state0, owner, {
        kind: 'upsert_worker', workerCode: 'JHT-001', fullName: 'Siti Penjahit',
        workerType: 'penjahit_internal', mandorGroup: 'Blok A', phone: '081111',
      });
      expect(r1.ok).toBe(true);
      const state1 = r1.data!.next;
      const saved = r1.data!.worker!;

      const dup = applyAdminAndPayrollHelpers(state1, owner, {
        kind: 'upsert_worker', workerCode: '  jht-001  ', fullName: 'Duplikat Siti',
        workerType: 'penjahit_internal', mandorGroup: 'Blok B', phone: '082222',
      });
      expect(dup.ok).toBe(false);

      const editSelf = applyAdminAndPayrollHelpers(state1, owner, {
        kind: 'upsert_worker', id: saved.id, workerCode: 'jht-001', fullName: 'Siti Updated',
        workerType: 'penjahit_internal', mandorGroup: 'Blok A', phone: '081111',
      });
      expect(editSelf.ok).toBe(true);
      expect(editSelf.data!.worker!.fullName).toBe('Siti Updated');
    });

    it('rejects duplicate modelCode case-insensitively and allows editing same id', () => {
      const state0 = createBlankAloraState();
      const owner = state0.users.find((u) => u.role === 'owner')!;
      const base = {
        modelCode: 'MDL-01', modelName: 'Gamis Rayon', category: 'Gamis',
        closureType: 'zipper' as const, titikKancing: 0, sewingRateRp: 7000, cmtRateRp: 8500,
        lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0, sellingPriceEstimateRp: 120000,
      };
      const r1 = applyAdminAndPayrollHelpers(state0, owner, { kind: 'upsert_model', payload: base });
      expect(r1.ok).toBe(true);
      const state1 = r1.data!.next;
      const saved = r1.data!.model!;

      const dup = applyAdminAndPayrollHelpers(state1, owner, {
        kind: 'upsert_model', payload: { ...base, modelCode: ' mdl-01 ', modelName: 'Duplikat' },
      });
      expect(dup.ok).toBe(false);

      const editSelf = applyAdminAndPayrollHelpers(state1, owner, {
        kind: 'upsert_model', payload: { ...base, id: saved.id, modelCode: 'mdl-01', modelName: 'Gamis V2' },
      });
      expect(editSelf.ok).toBe(true);
      expect(editSelf.data!.model!.modelName).toBe('Gamis V2');
    });
  });

  describe('6(b): getReconciledAssetDisplayBuckets zero Rp 1 display drift (59 pcs prime cut)', () => {
    it('reconciles all display buckets across Dashboard, Finance, and Gudang Jadi with Rp 0 drift', () => {
      const report = calculateFactoryValuation({
        models: [{
          id: 'mdl-1', modelCode: 'MDL-59', modelName: 'Tunik Prime 59', category: 'Tunik',
          samplePhotoUrl: '', closureType: 'zipper', titikKancing: 0, sewingRateRp: 6500,
          cmtRateRp: 8000, lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0,
          sellingPriceEstimateRp: 95000, isActive: true, createdAt: NOW, updatedAt: NOW,
        }],
        motifs: [{
          id: 'mtf-1', fabricTypeId: 'ft-1', motifCode: 'MTF-59', motifName: 'Floral 59',
          colorVariant: 'Sage', photoUrl: '', minStockYards: 50, isActive: true, createdAt: NOW,
        }],
        rolls: [
          { id: 'rol-stock', qrCode: 'ALR-R-0001', motifId: 'mtf-1', rollNumber: 1, supplierName: 'PT Tekstil', yardInitial: 33.33, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 31750, priceStatus: 'confirmed', rackLocation: 'RAK-A1', status: 'in_stock', receivedAt: NOW },
          { id: 'rol-spk', qrCode: 'ALR-R-0002', motifId: 'mtf-1', rollNumber: 2, supplierName: 'PT Tekstil', yardInitial: 100, yardUsedInSpk: 97.25, yardReturned: 2.75, pricePerYardRp: 33333, priceStatus: 'confirmed', rackLocation: 'RAK-A1', status: 'consumed_in_spk', spkId: 'spk-1', receivedAt: NOW },
        ],
        spks: [{ id: 'spk-1', spkCode: 'SPK-2612-059', modelId: 'mdl-1', titikKancing: 0, status: 'in_progress', createdBy: 'Owner', createdAt: NOW, updatedAt: NOW }],
        spkMotifs: [{ id: 'sm-1', spkId: 'spk-1', motifId: 'mtf-1', targetRolls: 1, sizeCutBreakdown: { ALL: 0, S: 11, M: 17, L: 19, XL: 12 }, totalCutPcs: 59 }],
        qcInspections: [{ id: 'qc-1', spkId: 'spk-1', spkMotifId: 'sm-1', sewingAssignmentId: 'sa-1', passedGradeAPcs: 37, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 7, gradeBJahitPcs: 4, inspectedAt: NOW }],
        fgBatches: [
          { id: 'fgb-a', batchQr: 'ALR-B-00101', spkId: 'spk-1', spkMotifId: 'sm-1', grade: 'A', trackingMode: 'batch', sizeLabel: 'MIX', rackLocation: 'FG-A1', initialPcs: 19, inStockPcs: 19, shippedPcs: 0, status: 'in_stock', createdAt: NOW, scannedInAt: NOW },
          { id: 'fgb-b', batchQr: 'ALR-B-00102', spkId: 'spk-1', spkMotifId: 'sm-1', grade: 'B', trackingMode: 'batch', sizeLabel: 'MIX', rackLocation: 'FG-B1', initialPcs: 7, inStockPcs: 7, shippedPcs: 0, status: 'in_stock', createdAt: NOW, scannedInAt: NOW },
        ],
        outboundLogs: [{ id: 'out-1', batchId: 'fgb-a', spkId: 'spk-1', spkMotifId: 'sm-1', grade: 'A', qtyPcs: 11, destination: 'Shopee', unitQrs: [], shippedAt: NOW }],
        customerReturns: [],
        inventoryItems: [{ id: 'inv-1', skuCode: 'ACC-01', name: 'Resleting', category: 'aksesoris', unit: 'pcs', currentStock: 100, minStock: 20, unitPriceRp: 1333, updatedAt: NOW }],
        inventoryTransactions: [{ id: 'itx-1', itemId: 'inv-1', txType: 'out', allocationTarget: 'spk', spkId: 'spk-1', qty: 59, unitPriceRp: 1333, createdAt: NOW }],
        pieceRateLedger: [
          { id: 'prl-1', workerId: 'w-1', spkId: 'spk-1', spkMotifId: 'sm-1', modelId: 'mdl-1', qcInspectionId: 'qc-1', roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 37, titikKancing: 0, unitRateRp: 6500, adjustmentRp: 0, grossPayRp: 37 * 6500, status: 'unpaid', earnedAt: NOW },
          { id: 'prl-2', workerId: 'w-1', spkId: 'spk-1', spkMotifId: 'sm-1', modelId: 'mdl-1', qcInspectionId: 'qc-1', roleCategory: 'sewing', gradeAttributed: 'B', qtyPcs: 7, titikKancing: 0, unitRateRp: 6500, adjustmentRp: 0, grossPayRp: 7 * 6500, status: 'unpaid', earnedAt: NOW },
        ],
        wasteLogs: [],
      });

      const buckets = getReconciledAssetDisplayBuckets(report);

      expect(buckets.inGrossKainRp - buckets.removedDefectiveKainRp).toBe(buckets.inNetKainRp);
      expect(buckets.inNetKainRp + buckets.inNetAccRp + buckets.inLaborRp).toBe(buckets.totalSpkInputsRp);
      expect(
        buckets.preQcWipRp + buckets.postQcTransitRp +
        buckets.fgReadyGradeARp + buckets.fgReadyGradeBRp + buckets.shippedCogsRp
      ).toBe(buckets.totalSpkAccountedRp);
      expect(buckets.totalSpkInputsRp).toBe(buckets.totalSpkAccountedRp);
      expect(buckets.fgAssetRp).toBe(buckets.fgReadyGradeARp + buckets.fgReadyGradeBRp);
      expect(buckets.totalFactoryAssetRp).toBe(
        buckets.fabricAssetRp + buckets.accAssetRp + buckets.wipAssetRp + buckets.fgAssetRp
      );
    });
  });

  describe('6(c): Per-pcs steam handover with sizeLabel MIX', () => {
    it('stores sizeLabel MIX on fgUnits and prints MIX (never Size ALL) on thermal labels', () => {
      const ftRes = applyAddFabricType(createBlankAloraState(), 'RTWL', 'Rayon Twill');
      expect(ftRes.ok).toBe(true);
      const state0 = ftRes.data!.next;
      const produksi = state0.users.find((u) => u.role === 'admin_produksi')!;
      const stateWithQc = {
        ...state0,
        models: [{
          id: 'mdl-1', modelCode: 'MDL-MIX', modelName: 'Blouse Mix', category: 'Blouse',
          samplePhotoUrl: '', closureType: 'zipper' as const, titikKancing: 0, sewingRateRp: 6000,
          cmtRateRp: 7500, lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0,
          sellingPriceEstimateRp: 90000, isActive: true, createdAt: NOW, updatedAt: NOW,
        }],
        fabricMotifs: [{
          id: 'mtf-1', fabricTypeId: ftRes.data!.fabricType.id, motifCode: 'MTF-MIX',
          motifName: 'Polkadot Navy', colorVariant: 'Navy', photoUrl: '', minStockYards: 50, isActive: true, createdAt: NOW,
        }],
        spks: [{ id: 'spk-1', spkCode: 'SPK-2612-MIX', modelId: 'mdl-1', titikKancing: 0, status: 'in_progress' as const, createdBy: 'Owner', createdAt: NOW, updatedAt: NOW }],
        spkMotifs: [{ id: 'sm-1', spkId: 'spk-1', motifId: 'mtf-1', targetRolls: 1, sizeCutBreakdown: { ALL: 0, S: 1, M: 2, L: 0, XL: 0 }, totalCutPcs: 3 }],
        qcInspections: [{ id: 'qc-1', spkId: 'spk-1', spkMotifId: 'sm-1', sewingAssignmentId: 'sa-1', passedGradeAPcs: 3, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, inspectedAt: NOW }],
      };

      const res = applyRecordSteamHandover(stateWithQc, produksi, {
        spkMotifId: 'sm-1', steamedPcs: 3, trackingMode: 'per_pcs', sizeLabel: 'MIX', rackLocation: 'FG-A1',
      });
      expect(res.ok).toBe(true);
      const { batch, units, next } = res.data!;
      expect(units).toHaveLength(3);
      expect(units.every((u) => u.sizeLabel === 'MIX')).toBe(true);

      const steamLabels = buildThermalLabelsForBatch({
        batch, units, spks: next.spks, spkMotifs: next.spkMotifs, models: next.models, fabricMotifs: next.fabricMotifs,
      });
      expect(steamLabels).toHaveLength(3);
      for (const lbl of steamLabels) {
        expect(lbl.subtitle).toContain('Ukuran MIX');
        expect(lbl.subtitle).not.toContain('Size ALL');
        expect(lbl.metaRight).toBe('MIX • GRD-A');
      }

      const unitLabel = buildUnitThermalLabel(units[0], batch, next.spks[0], next.models[0], next.fabricMotifs[0]);
      expect(unitLabel.subtitle).toContain('Ukuran MIX');
      expect(unitLabel.subtitle).not.toContain('Size ALL');
    });
  });
});
