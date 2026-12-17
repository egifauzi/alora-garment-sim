import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  createBlankAloraState, createInitialAloraState, createRichDemoAloraState,
  parseStrictBooleanFlag, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { SEED_USERS } from '../../data/seedMasterAndFabric';
import { computeReconciledSharePercents } from '../../features/dashboard/ExecutiveAssetBanner';
import { PayrollPrintModal } from '../../features/payroll-borongan/PayrollPrintModal';
import { createDemoLedgerSession } from '../../services/demoLedgerSync';
import type { DemoLedgerTransport } from '../../services/demoLedgerTypes';
import { applyScanInFabricRolls } from '../../store/fabricActions';
import { applyDatasetSwapTransition, hydrateAloraDatasetObject } from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { FabricRollStatus, GarmentSize } from '../../types';
import { buildPayrollRangeSummary, computePieceRateGrossRp } from '../payrollEngine';
import { GARMENT_SIZE_ORDER } from '../qcSizeAndReworkEngine';
import {
  getNetAssignmentSizeBreakdown, getRemainingSewingQuotaBySize, hasPositiveSizeBreakdown,
} from '../sewingSizeQuotaHelper';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';
import { computeWarehouseAssetBreakdown } from '../warehouseValuationSummary';

const RAW_STOCK_STATUSES: readonly FabricRollStatus[] = [
  'in_stock', 'pending_scan_in', 'menunggu_kembali_rak', 'ditahan_meja_gelar', 'in_transit_warehouse',
];
const STANDARD_SIZES: readonly GarmentSize[] = ['S', 'M', 'L', 'XL'];

function evalDataset(ds: AloraDataset) {
  const report = calculateFactoryValuation({
    models: ds.models, motifs: ds.fabricMotifs, rolls: ds.fabricRolls,
    suratJalanReturs: ds.suratJalanReturs, spks: ds.spks, spkMotifs: ds.spkMotifs,
    qcInspections: ds.qcInspections, fgBatches: ds.fgBatches, outboundLogs: ds.outboundLogs,
    customerReturns: ds.customerReturns, inventoryItems: ds.inventoryItems,
    inventoryTransactions: ds.inventoryTransactions, pieceRateLedger: ds.pieceRateLedger,
    wasteLogs: ds.wasteLogs,
  });
  return { report, buckets: getReconciledAssetDisplayBuckets(report), warehouse: computeWarehouseAssetBreakdown(ds, report) };
}

const sumSizeMap = (map?: Partial<Record<GarmentSize, number>>): number =>
  map ? GARMENT_SIZE_ORDER.reduce((sum, sz) => sum + (map[sz] ?? 0), 0) : 0;

describe('R28.2 Batch 1A — Seed Integrity, Valuation Guards & A-17 Reset', () => {
  const presets = [
    { name: 'blank', create: () => createBlankAloraState(), expectedAsset: 0, expectedCut: 0 },
    { name: 'ringkas', create: () => createInitialAloraState(), expectedAsset: 18_074_200, expectedCut: 150 },
    { name: 'kaya', create: () => createRichDemoAloraState(), expectedAsset: RICH_DEMO_TOTAL_ASSET_RP, expectedCut: RICH_DEMO_TOTAL_CUT_PCS },
  ] as const;

  it('A-01: keeps Selisih Rp 0, zero stray spkId on raw-stock rolls, and invariant total after scan-in from Meja Gelar', () => {
    expect(RICH_DEMO_TOTAL_ASSET_RP).toBe(104_020_519);

    for (const preset of presets) {
      const ds = preset.create();
      const { report, buckets, warehouse } = evalDataset(ds);
      expect(report.conservationDriftExactRp, preset.name).toBe(0);
      expect(buckets.totalFactoryAssetRp, preset.name).toBe(preset.expectedAsset);
      expect(warehouse.reconcilesWithReport, preset.name).toBe(true);
      expect(ds.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0), preset.name).toBe(preset.expectedCut);

      const shares = computeReconciledSharePercents(
        [buckets.fabricAssetRp, buckets.accAssetRp, buckets.wipAssetRp, buckets.fgAssetRp],
        buckets.totalFactoryAssetRp,
      );
      expect(shares.reduce((s, p) => s + Number.parseInt(p, 10), 0), preset.name).toBe(preset.expectedAsset > 0 ? 100 : 0);

      for (const roll of ds.fabricRolls) {
        if (RAW_STOCK_STATUSES.includes(roll.status)) {
          expect(roll.spkId?.trim() || '', `${preset.name}:${roll.id}`).toBe('');
        }
      }

      const gudang = ds.users.find((u) => u.role === 'admin_gudang')!;
      for (const retRoll of ds.fabricRolls.filter((r) => r.status === 'menunggu_kembali_rak')) {
        const res = applyScanInFabricRolls(ds, gudang, [retRoll.qrCode], 'BP-A1', { entryType: 'return_from_gelar' });
        expect(res.ok, `${preset.name}:${retRoll.qrCode}`).toBe(true);
        const after = evalDataset(res.data!.next);
        expect(after.report.conservationDriftExactRp, `${preset.name}:${retRoll.qrCode}`).toBe(0);
        expect(after.buckets.totalFactoryAssetRp, `${preset.name}:${retRoll.qrCode}`).toBe(preset.expectedAsset);
      }
    }
  });

  it('A-01 guard: never double-counts a legacy snapshot roll with raw-stock status + stray spkId', () => {
    const clean = createRichDemoAloraState();
    const cleanEval = evalDataset(clean);
    const rk37 = clean.fabricRolls.find((r) => r.id === 'r-k37')!;
    expect(rk37.status).toBe('menunggu_kembali_rak');
    expect(rk37.spkId).toBeUndefined();

    for (const rawStatus of RAW_STOCK_STATUSES) {
      const legacy: AloraDataset = {
        ...clean,
        fabricRolls: clean.fabricRolls.map((r) => (r.id === 'r-k37' ? { ...r, status: rawStatus, spkId: 'spk-kaya-010' } : r)),
      };
      const legacyEval = evalDataset(legacy);
      expect(legacyEval.report.conservationDriftExactRp, rawStatus).toBe(0);
      expect(legacyEval.report.grossFabricIssuedToSpkRp, rawStatus).toBe(cleanEval.report.grossFabricIssuedToSpkRp);
      expect(legacyEval.report.preQcWipRp, rawStatus).toBe(cleanEval.report.preQcWipRp);
      expect(legacyEval.report.rawFabricInStockRp, rawStatus).toBe(cleanEval.report.rawFabricInStockRp);
      expect(legacyEval.buckets.totalFactoryAssetRp, rawStatus).toBe(cleanEval.buckets.totalFactoryAssetRp);
    }
  });

  it('A-08: keeps zero rolls stuck at issued_to_cutting once their SPK motif has totalCutPcs > 0', () => {
    for (const preset of presets) {
      const ds = preset.create();
      for (const roll of ds.fabricRolls) {
        if (roll.status !== 'issued_to_cutting' || !roll.spkId) continue;
        const motif = ds.spkMotifs.find((sm) => sm.spkId === roll.spkId && sm.motifId === roll.motifId);
        expect(motif?.totalCutPcs ?? 0, `${preset.name}:${roll.id}`).toBe(0);
      }
    }
    const kaya = createRichDemoAloraState();
    for (const id of ['r-k09', 'r-k11', 'r-k13', 'r-k40']) {
      expect(kaya.fabricRolls.find((r) => r.id === id)?.status, id).toBe('consumed_in_spk');
    }
    for (const id of ['r-k14', 'r-k15', 'r-k16', 'r-k17']) {
      expect(kaya.fabricRolls.find((r) => r.id === id)?.status, id).toBe('issued_to_cutting');
    }
  });

  it('enforces exclusive ALL vs S-XL motifs, typed sewing sizeBreakdown, QC bounds, and ALL FG labels (never MIX)', () => {
    for (const preset of presets) {
      const ds = preset.create();
      const motifById = new Map(ds.spkMotifs.map((sm) => [sm.id, sm]));

      for (const sm of ds.spkMotifs) {
        const allQty = sm.sizeCutBreakdown.ALL ?? 0;
        const stdQty = STANDARD_SIZES.reduce((s, sz) => s + (sm.sizeCutBreakdown[sz] ?? 0), 0);
        expect(allQty + stdQty, `${preset.name}:${sm.id}`).toBe(sm.totalCutPcs);
        if (sm.totalCutPcs > 0) expect(allQty > 0 && stdQty > 0, `${preset.name}:${sm.id} mixed`).toBe(false);
        expect(getRemainingSewingQuotaBySize(sm, ds.sewingAssignments).untypedAssignedTotal, `${preset.name}:${sm.id}`).toBe(0);

        if (sm.totalCutPcs > 0 && allQty > 0) {
          for (const batch of ds.fgBatches.filter((b) => b.spkMotifId === sm.id)) {
            expect(batch.sizeLabel, `${preset.name}:${batch.id}`).toBe('ALL');
            for (const unit of ds.fgUnits.filter((u) => u.batchId === batch.id)) {
              expect(unit.sizeLabel, `${preset.name}:${unit.id}`).toBe('ALL');
            }
          }
        }
      }

      const netByMotifSize = new Map<string, number>();
      for (const sa of ds.sewingAssignments) {
        const sm = motifById.get(sa.spkMotifId)!;
        expect(sm, `${preset.name}:${sa.id}`).toBeDefined();
        expect(hasPositiveSizeBreakdown(sa.sizeBreakdown), `${preset.name}:${sa.id}`).toBe(true);
        expect(sumSizeMap(sa.sizeBreakdown), `${preset.name}:${sa.id}`).toBe(sa.assignedPcs);
        expect(sumSizeMap(sa.returnedSizeBreakdown), `${preset.name}:${sa.id} ret`).toBe(sa.returnedUnsewnPcs);

        const net = getNetAssignmentSizeBreakdown(sa)!;
        const netTotal = sa.assignedPcs - sa.returnedUnsewnPcs;
        expect(sumSizeMap(net), `${preset.name}:${sa.id} net`).toBe(netTotal);

        const motifIsAll = (sm.sizeCutBreakdown.ALL ?? 0) > 0;
        for (const sz of GARMENT_SIZE_ORDER) {
          const assignedSz = sa.sizeBreakdown?.[sz] ?? 0;
          expect(sa.returnedSizeBreakdown?.[sz] ?? 0, `${preset.name}:${sa.id}:${sz}`).toBeLessThanOrEqual(assignedSz);
          if (assignedSz > 0) expect(motifIsAll ? sz === 'ALL' : sz !== 'ALL', `${preset.name}:${sa.id}:${sz}`).toBe(true);
          const key = `${sm.id}::${sz}`;
          netByMotifSize.set(key, (netByMotifSize.get(key) ?? 0) + (net[sz] ?? 0));
        }

        let totalQc = 0;
        const qcBySize: Partial<Record<GarmentSize, number>> = {};
        for (const qc of ds.qcInspections.filter((q) => q.sewingAssignmentId === sa.id)) {
          const qcSum = qc.passedGradeAPcs + qc.gradeBKainPcs + qc.gradeBJahitPcs + qc.reworkSeamPcs + qc.reworkPanelPcs + (qc.rejectTailorPcs ?? 0);
          totalQc += qcSum;
          if (qc.sizeMatrix) {
            let matrixSum = 0;
            for (const sz of GARMENT_SIZE_ORDER) {
              const cell = qc.sizeMatrix[sz];
              if (!cell) continue;
              const cellSum = cell.gradeA + cell.gradeB + cell.rework + cell.reject;
              matrixSum += cellSum;
              qcBySize[sz] = (qcBySize[sz] ?? 0) + cellSum;
            }
            expect(matrixSum, `${preset.name}:${qc.id} matrix`).toBe(qcSum);
          }
        }
        expect(totalQc, `${preset.name}:${sa.id} qc total`).toBeLessThanOrEqual(netTotal);
        for (const sz of GARMENT_SIZE_ORDER) {
          expect(qcBySize[sz] ?? 0, `${preset.name}:${sa.id}:${sz} qc`).toBeLessThanOrEqual(net[sz] ?? 0);
        }
      }

      for (const sm of ds.spkMotifs) {
        for (const sz of GARMENT_SIZE_ORDER) {
          expect(netByMotifSize.get(`${sm.id}::${sz}`) ?? 0, `${preset.name}:${sm.id}:${sz}`).toBeLessThanOrEqual(sm.sizeCutBreakdown[sz] ?? 0);
        }
      }
    }

    const kaya = createRichDemoAloraState();
    const allOnlyMotifs = kaya.spkMotifs.filter((sm) => sm.totalCutPcs > 0 && sm.sizeCutBreakdown.ALL === sm.totalCutPcs);
    expect(allOnlyMotifs.length).toBeGreaterThanOrEqual(1);
    expect(allOnlyMotifs.some((sm) => kaya.fgBatches.some((b) => b.spkMotifId === sm.id && b.sizeLabel === 'ALL'))).toBe(true);
  });

  it('A-28: populates gradeBReason across all Grade B QC/payroll rows, credits all Kaya gradeBKainPcs, and avoids Karantina copy', () => {
    for (const preset of presets.slice(1)) {
      const ds = preset.create();
      for (const qc of ds.qcInspections) {
        const totalB = qc.gradeBKainPcs + qc.gradeBJahitPcs;
        if (totalB <= 0) continue;
        expect(qc.gradeBReason, `${preset.name}:${qc.id}`).toBeTruthy();
        expect(qc.gradeBReasonBreakdown, `${preset.name}:${qc.id}`).toBeDefined();
        expect(Object.values(qc.gradeBReasonBreakdown ?? {}).reduce((s, v) => s + (v ?? 0), 0), `${preset.name}:${qc.id}`).toBe(totalB);
      }
      for (const row of ds.pieceRateLedger) {
        expect(row.grossPayRp, `${preset.name}:${row.id}`).toBe(computePieceRateGrossRp(row));
        if (row.gradeAttributed === 'B') expect(row.gradeBReason, `${preset.name}:${row.id}`).toBeTruthy();
      }

      const finance = ds.users.find((u) => u.role === 'admin_finance')!;
      for (const includePaid of [false, true]) {
        const summary = buildPayrollRangeSummary({
          ledger: ds.pieceRateLedger, workers: ds.workers, fromDate: '2026-11-01', toDate: '2026-12-31', includePaid,
        });
        const html = renderToStaticMarkup(React.createElement(AloraStoreProvider, null, React.createElement(PayrollPrintModal, {
          open: true, mode: 'preview', documentCode: `TEST-${preset.name.toUpperCase()}`, subtitle: 'Audit A-28',
          summary, companySettings: ds.companySettings, spks: ds.spks, models: ds.models,
          currentUser: finance, users: ds.users, onClose: () => undefined,
        })));
        expect(html, `${preset.name}:includePaid=${includePaid}`).not.toContain('Alasan belum tercatat');
      }

      const texts: Array<string | undefined> = [
        ...ds.spks.flatMap((s) => [s.notes, s.pauseReason]),
        ...ds.fabricRolls.flatMap((r) => [r.defectReason, r.returnToRackReason]),
        ...ds.suratJalanReturs.map((sj) => sj.notes),
        ...ds.sewingAssignments.map((sa) => sa.notes),
        ...ds.qcInProcessLogs.flatMap((l) => [l.actionNote, l.notes]),
        ...ds.qcInspections.flatMap((q) => [q.notes, q.gradeBReasonNote, q.rejectReasonNote]),
        ...ds.rejectRecords.flatMap((r) => [r.reasonNote, r.dispositionNote]),
        ...ds.pieceRateLedger.flatMap((l) => [l.adjustmentNote, l.gradeBReasonNote]),
        ...ds.auditLogs.map((a) => a.summary),
      ];
      for (const text of texts) expect((text ?? '').toLowerCase(), `${preset.name}:${text}`).not.toContain('karantina');
    }

    const kaya = createRichDemoAloraState();
    for (const qc of kaya.qcInspections) {
      if (qc.gradeBKainPcs + qc.gradeBJahitPcs <= 0) continue;
      const sewBRows = kaya.pieceRateLedger.filter((r) => r.qcInspectionId === qc.id && r.roleCategory === 'sewing' && r.gradeAttributed === 'B');
      expect(sewBRows.filter((r) => r.gradeBReason !== 'kesalahan_penjahit').reduce((s, r) => s + r.qtyPcs, 0), qc.id).toBe(qc.gradeBKainPcs);
      expect(sewBRows.filter((r) => r.gradeBReason === 'kesalahan_penjahit').reduce((s, r) => s + r.qtyPcs, 0), qc.id).toBe(qc.gradeBJahitPcs);
    }
    expect(kaya.pieceRateLedger.find((r) => r.id === 'prl-k36b')).toMatchObject({
      qcInspectionId: 'qc-k11', qtyPcs: 2, grossPayRp: 17_000, gradeBReason: 'cacat_kain_supplier',
    });
  });

  it('A-17: parses showcase flags strictly and resets enableMultiWarehouse & enablePayrollModule on Kosong reset', async () => {
    expect(parseStrictBooleanFlag(true)).toBe(true);
    expect(parseStrictBooleanFlag('true')).toBe(true);
    for (const bad of [false, 'false', 'FALSE', 'True', '', '0', '1', 'yes', 0, 1, null, undefined, {}, []]) {
      expect(parseStrictBooleanFlag(bad), String(bad)).toBe(false);
    }

    const ringkas = createInitialAloraState();
    const hydratedFalse = hydrateAloraDatasetObject({
      ...ringkas,
      companySettings: { ...ringkas.companySettings, enableMultiWarehouse: 'false' as unknown as boolean, enablePayrollModule: 'false' as unknown as boolean },
    });
    expect(hydratedFalse.companySettings.enableMultiWarehouse).toBe(false);
    expect(hydratedFalse.companySettings.enablePayrollModule).toBe(false);

    const hydratedTrue = hydrateAloraDatasetObject({
      ...ringkas,
      companySettings: { ...ringkas.companySettings, enableMultiWarehouse: 'true' as unknown as boolean, enablePayrollModule: 'true' as unknown as boolean },
    });
    expect(hydratedTrue.companySettings.enableMultiWarehouse).toBe(true);
    expect(hydratedTrue.companySettings.enablePayrollModule).toBe(true);

    const enabledState: AloraDataset = {
      ...ringkas,
      companySettings: { ...ringkas.companySettings, companyName: 'Alora Atelier Khusus', enableMultiWarehouse: true, enablePayrollModule: true },
    };

    const blankDirect = createBlankAloraState(enabledState.companySettings, enabledState.users, enabledState.warehouses);
    expect([blankDirect.companySettings.companyName, blankDirect.companySettings.enableMultiWarehouse, blankDirect.companySettings.enablePayrollModule])
      .toEqual(['Alora Atelier Khusus', false, false]);

    const swapped = applyDatasetSwapTransition({ dataset: enabledState, simulationPreset: 'ringkas', datasetEpoch: 1 }, { kind: 'clear' });
    expect([swapped.dataset.companySettings.companyName, swapped.dataset.companySettings.enableMultiWarehouse, swapped.dataset.companySettings.enablePayrollModule])
      .toEqual(['Alora Atelier Khusus', false, false]);

    let sentDataset: AloraDataset | undefined;
    let appliedDataset: AloraDataset | undefined;
    const transport: DemoLedgerTransport = {
      getLedger: async () => ({ initialized: false }),
      getMeta: async () => ({ initialized: false }),
      initIfEmpty: async (dataset) => ({
        initialized: true, preset: 'ringkas', version: 1, resetEpoch: 1,
        updatedByName: 'Sys', updatedByRole: 'owner', lastActionLabel: 'INIT', updatedAt: new Date().toISOString(), dataset,
      }),
      saveLedger: async () => ({ ok: true, code: 'SAVED', version: 2, resetEpoch: 1, preset: null, updatedAt: new Date().toISOString() }),
      resetLedger: async (p) => {
        sentDataset = p.dataset;
        return { ok: true, code: 'RESET_OK', version: 1, resetEpoch: 2, preset: null, updatedAt: new Date().toISOString() };
      },
    };
    const session = createDemoLedgerSession({
      transport, initialDataset: enabledState, onStateChange: () => undefined,
      onApplyRemoteSnapshot: ({ dataset }) => { appliedDataset = dataset; }, onApplyDatasetOnly: () => undefined,
    });
    expect((await session.requestReset('kosong', 'KEY', 'Pak Salas')).ok).toBe(true);
    expect(sentDataset?.companySettings).toMatchObject({ companyName: 'Alora Atelier Khusus', enableMultiWarehouse: false, enablePayrollModule: false });
    expect(sentDataset?.users).toHaveLength(SEED_USERS.length);
    expect(appliedDataset?.companySettings).toMatchObject({ enableMultiWarehouse: false, enablePayrollModule: false });
  });
});
