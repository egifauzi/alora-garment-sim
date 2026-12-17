import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createInitialAloraState,
  createRichDemoAloraState,
  RICH_DEMO_TOTAL_ASSET_RP,
  RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { DevFloatingPanel } from '../../features/auth/DevFloatingPanel';
import { DashboardPage } from '../../features/dashboard/DashboardPage';
import type { AloraDataset } from '../../store/storeTypes';
import {
  AloraStoreProvider,
  resolveSimulationDataset,
} from '../../store/useAloraStore';
import { formatRp } from '../../utils/formatters';
import { deriveSpkStatus } from '../spkStatusDerivation';
import {
  calculateFactoryValuation,
  getReconciledAssetDisplayBuckets,
} from '../valuationEngine';

function evaluateDataset(state: AloraDataset) {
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
  const buckets = getReconciledAssetDisplayBuckets(report);

  let cutPcs = 0;
  let preQcPcs = 0;
  let transitPcs = 0;
  let readyFgPcs = 0;
  let shippedPcs = 0;
  let rejectPcs = 0;
  for (const mb of report.motifBreakdowns) {
    cutPcs += mb.cutPcs;
    preQcPcs += mb.preQcPcs;
    transitPcs +=
      mb.transitGradeAPcs + mb.transitGradeBPcs + mb.returnPendingQcPcs;
    readyFgPcs += mb.fgReadyGradeAPcs + mb.fgReadyGradeBPcs;
    shippedPcs += mb.netShippedGradeAPcs + mb.netShippedGradeBPcs;
    rejectPcs += mb.rejectTailorPcs ?? 0;
  }

  const readyBatches = state.fgBatches.filter((b) => b.status === 'in_stock');
  const fgGradeA = readyBatches
    .filter((b) => b.grade === 'A')
    .reduce((s, b) => s + b.inStockPcs, 0);
  const fgGradeB = readyBatches
    .filter((b) => b.grade === 'B')
    .reduce((s, b) => s + b.inStockPcs, 0);

  return {
    report,
    buckets,
    units: {
      cutPcs,
      preQcPcs,
      transitPcs,
      readyFgPcs,
      fgGradeA,
      fgGradeB,
      fgTotalPcs: fgGradeA + fgGradeB,
      shippedPcs,
      rejectPcs,
      unitBalanced:
        cutPcs === preQcPcs + transitPcs + readyFgPcs + shippedPcs + rejectPcs &&
        fgGradeA + fgGradeB === readyFgPcs,
    },
  };
}

function renderWithDevSession(
  dataset: AloraDataset,
  preset: 'ringkas' | 'kaya',
  element: React.ReactElement
): string {
  const owner = dataset.users.find((u) => u.role === 'owner')!;
  const store = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', owner.id],
    ['alora_garment_dev_v1', '1'],
    ['alora_garment_preset_v1', preset],
  ]);
  const fakeStorage = {
    get length() {
      return store.size;
    },
    key: (idx: number) => Array.from(store.keys())[idx] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(
    React.createElement(AloraStoreProvider, null, element)
  );
}

describe('Paket Sepaket B4 — Dataset Ringkas & Dataset Demo Kaya', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('(a) preserves Compact Dataset Ringkas K-14 baseline (Rp 18.074.200 / 150 = 87+28+23+12 / Selisih Rp 0)', () => {
    const ringkas = createInitialAloraState();
    const { report, buckets, units } = evaluateDataset(ringkas);

    expect(buckets.totalFactoryAssetRp).toBe(18_074_200);
    expect(buckets.fabricAssetRp).toBe(9_500_000);
    expect(report.removedDefectiveRollsRp).toBe(1_760_000);
    expect(report.removedDefectiveRollEvents).toHaveLength(1);
    expect(report.removedDefectiveRollEvents[0]?.qrCode).toBe('ALR-R-000102');
    expect(units.cutPcs).toBe(150);
    expect(units.preQcPcs).toBe(87);
    expect(units.transitPcs).toBe(28);
    expect(units.readyFgPcs).toBe(23);
    expect(units.shippedPcs).toBe(12);
    expect(units.unitBalanced).toBe(true);
    expect(report.conservationDriftExactRp).toBe(0);
    expect(ringkas.users.every((u) => u.extraCapabilities.length === 0)).toBe(
      true
    );
  });

  it('(b) locks Dataset Demo Kaya K-14 canonical baseline constants, Selisih Rp 0 & Unit Seimbang 100%', () => {
    const kaya = createRichDemoAloraState();
    const { report, buckets, units } = evaluateDataset(kaya);

    // Exact Zero-Leak conservation & integer bucket reconciliation (K-14: zero quarantine/claim envelope)
    expect(report.conservationDriftExactRp).toBe(0);
    expect(report.totalSpkInputsExactRp).toBe(38_869_240);
    expect(report.totalSpkAccountedExactRp).toBe(38_869_240);
    expect(report.removedDefectiveRollsRp).toBe(12_975_000);
    expect(report.removedDefectiveRollEvents).toHaveLength(7);
    expect(report.supplierRefundReceivedRp).toBe(2_000_000);
    expect(buckets).toEqual({
      inGrossKainRp: 48_195_000,
      removedDefectiveKainRp: 12_975_000,
      inNetKainRp: 35_220_000,
      inNetAccRp: 1_118_500,
      inLaborRp: 2_530_740,
      totalSpkInputsRp: 38_869_240,
      preQcWipRp: 18_553_550,
      postQcTransitRp: 5_262_595,
      fgReadyGradeARp: 8_360_808,
      fgReadyGradeBRp: 724_566,
      shippedCogsRp: 5_967_721,
      totalSpkAccountedRp: 38_869_240,
      rawFabricInStockRp: 59_725_000,
      accessoriesInStockRp: 11_394_000,
      fabricAssetRp: 59_725_000,
      accAssetRp: 11_394_000,
      wipAssetRp: 23_816_145,
      fgAssetRp: 9_085_374,
      totalFactoryAssetRp: RICH_DEMO_TOTAL_ASSET_RP,
    });

    expect(report.unallocatedFloorSuppliesRp).toBe(305_000);
    expect(report.wasteMajunSoldRevenueRp).toBe(182_500);
    expect(report.unpaidPayrollLiabilityRp).toBe(1_301_040);
    expect(report.paidPayrollDisbursedRp).toBe(1_229_700);

    // Exact unit balance: 525 = 211 WIP + 74 transit + 142 siap jual (131 A + 11 B) + 96 terkirim + 2 reject
    expect(units).toEqual({
      cutPcs: RICH_DEMO_TOTAL_CUT_PCS,
      preQcPcs: 211,
      transitPcs: 74,
      readyFgPcs: 142,
      fgGradeA: 131,
      fgGradeB: 11,
      fgTotalPcs: 142,
      shippedPcs: 96,
      rejectPcs: 2,
      unitBalanced: true,
    });

    const dashboardHtml = renderWithDevSession(
      kaya,
      'kaya',
      React.createElement(DashboardPage)
    );
    expect(dashboardHtml).not.toContain('Hitungan Potong Cocok');
    expect(dashboardHtml).not.toContain('Selisih Hitungan Potong');
    expect(dashboardHtml).toContain(formatRp(RICH_DEMO_TOTAL_ASSET_RP, kaya.users[0]));
  });

  it('(c) satisfies every volume & lifecycle stage coverage minimum across master, rolls, SPKs, FG, 2-stage retur, floor & payroll', () => {
    const kaya = createRichDemoAloraState();

    // Master volume, SVG swatch bounds & monogram fallback coverage
    expect(kaya.models).toHaveLength(9);
    expect(kaya.fabricTypes).toHaveLength(5);
    expect(kaya.fabricMotifs).toHaveLength(18);
    expect(kaya.workers).toHaveLength(21);
    expect(kaya.inventoryItems).toHaveLength(20);
    expect(kaya.fabricMotifs.filter((m) => m.photoUrl === '')).toHaveLength(0);
    expect(kaya.inventoryItems.filter((i) => !i.photoUrl)).toHaveLength(2);
    for (const url of [
      ...kaya.models.map((m) => m.samplePhotoUrl),
      ...kaya.fabricMotifs.map((m) => m.photoUrl).filter(Boolean),
      ...kaya.inventoryItems.map((i) => i.photoUrl).filter(Boolean),
    ]) {
      expect(url!.startsWith('data:image/svg+xml')).toBe(true);
      expect(url!.length).toBeLessThan(2048);
    }
    for (const u of kaya.users) {
      expect(u.fullName).not.toContain('(');
      expect(u.fullName).not.toContain(')');
    }

    // Fabric rolls: 34 total across all 7 statuses + 3 pending_finance
    expect(kaya.fabricRolls).toHaveLength(46);
    const countRoll = (st: string) =>
      kaya.fabricRolls.filter((r) => r.status === st).length;
    expect(countRoll('pending_scan_in')).toBe(7);
    expect(countRoll('in_stock')).toBe(15);
    expect(countRoll('issued_to_cutting')).toBe(4);
    expect(countRoll('consumed_in_spk')).toBe(11);
    expect(countRoll('karantina_retur')).toBe(3);
    expect(countRoll('menunggu_terima_retur')).toBe(1);
    expect(countRoll('menunggu_kembali_rak')).toBe(2);
    expect(countRoll('ditahan_meja_gelar')).toBe(0);
    expect(
      kaya.fabricRolls.filter((r) => r.status === 'karantina_retur' && !r.sjReturId)
    ).toHaveLength(2);
    expect(
      kaya.fabricRolls.filter((r) => r.status === 'karantina_retur' && Boolean(r.sjReturId))
    ).toHaveLength(1);
    expect(countRoll('dikirim_ke_supplier')).toBe(1);
    expect(countRoll('selesai_retur')).toBe(2);
    expect(
      kaya.fabricRolls.filter(
        (r) => r.priceStatus === 'pending_finance' && r.pricePerYardRp === 0
      )
    ).toHaveLength(4);

    // SPKs: 12 total synced accurately across all 6 lifecycle statuses + floor sub-stages
    expect(kaya.spks).toHaveLength(12);
    for (const spk of kaya.spks) {
      expect(
        deriveSpkStatus(
          spk,
          kaya.spkMotifs,
          kaya.fabricRolls,
          kaya.fgBatches,
          kaya.fgUnits
        )
      ).toBe(spk.status);
    }
    expect(kaya.spks.filter((s) => s.status === 'planned')).toHaveLength(1);
    expect(kaya.spks.filter((s) => s.status === 'cutting')).toHaveLength(1);
    expect(kaya.spks.filter((s) => s.status === 'in_progress')).toHaveLength(4);
    expect(kaya.spks.filter((s) => s.status === 'partial_warehouse')).toHaveLength(3);
    expect(kaya.spks.filter((s) => s.status === 'completed')).toHaveLength(2);
    expect(kaya.spks.filter((s) => s.status === 'ditunda_kain_cacat')).toHaveLength(1);

    const inProgIds = kaya.spks
      .filter((s) => s.status === 'in_progress')
      .map((s) => s.id);
    expect(
      inProgIds.some(
        (id) =>
          kaya.sewingAssignments.some((sa) => sa.spkId === id) &&
          !kaya.buttoningAssignments.some((ba) => ba.spkId === id) &&
          !kaya.qcInspections.some((qc) => qc.spkId === id)
      )
    ).toBe(true);
    expect(
      inProgIds.some(
        (id) =>
          kaya.buttoningAssignments.some((ba) => ba.spkId === id) &&
          !kaya.qcInspections.some((qc) => qc.spkId === id)
      )
    ).toBe(true);
    expect(
      inProgIds.some(
        (id) =>
          kaya.qcInspections.some((qc) => qc.spkId === id) &&
          !kaya.steamEntries.some((st) => st.spkId === id)
      )
    ).toBe(true);

    // FG: 11 batches, 110 per_pcs units (66 on fgb-k01 for 60/+60 drawer), 6 outbounds
    expect(kaya.fgBatches).toHaveLength(17);
    expect(kaya.fgUnits).toHaveLength(118);
    expect(kaya.fgUnits.filter((u) => u.batchId === 'fgb-k01')).toHaveLength(66);
    expect(kaya.fgUnits.filter((u) => u.status === 'pending_scan_in')).toHaveLength(14);
    expect(kaya.fgUnits.filter((u) => u.status === 'in_stock')).toHaveLength(74);
    expect(kaya.fgUnits.filter((u) => u.status === 'shipped')).toHaveLength(30);
    expect(kaya.outboundLogs).toHaveLength(8);
    expect(kaya.rejectRecords).toHaveLength(2);

    // Two-stage Surat Jalan Retur: Stage 0, Stage 1, Stage 2 (credit_note + refund)
    expect(kaya.suratJalanReturs).toHaveLength(4);
    const sj0 = kaya.suratJalanReturs.find((s) => s.status === 'karantina_retur')!;
    const sj1 = kaya.suratJalanReturs.find((s) => s.status === 'dikirim_ke_supplier')!;
    const sj2 = kaya.suratJalanReturs.find((s) => s.status === 'selesai_retur')!;
    expect(sj0.shippedAt).toBeUndefined();
    expect(sj1.shippedBy).toBe('Dedi Kurniawan');
    expect(sj1.settledAt).toBeUndefined();
    expect(sj2.shippedBy).toBe('Dedi Kurniawan');
    expect(sj2.settledBy).toBe('Rina Rahmawati');
    expect(sj2.settlementType).toBe('credit_note');
    expect(sj2.settlementAmountRp).toBe(1_540_000);

    // Floor & Finance realism + exact SKU running stock balance
    expect(kaya.wasteLogs).toHaveLength(5);
    expect(kaya.remnantPermakStocks).toHaveLength(6);
    expect(kaya.remnantPermakTxs).toHaveLength(8);
    expect(kaya.inventoryTransactions).toHaveLength(47);
    for (const item of kaya.inventoryItems) {
      const stockFromTxs = kaya.inventoryTransactions
        .filter((t) => t.itemId === item.id)
        .reduce((s, t) => (t.txType === 'out' ? s - t.qty : s + t.qty), 0);
      expect(stockFromTxs).toBeCloseTo(item.currentStock, 6);
    }
    expect(kaya.qcInProcessLogs).toHaveLength(6);
    expect(kaya.customerReturns).toHaveLength(2);
    expect(kaya.pieceRateLedger).toHaveLength(40);
    expect(kaya.pieceRateLedger.filter((l) => l.status === 'paid')).toHaveLength(15);
    expect(kaya.pieceRateLedger.filter((l) => l.status === 'unpaid')).toHaveLength(25);
    expect(kaya.payrollRuns).toHaveLength(2);
  });

  it('(d) guarantees Kaya -> Ringkas -> Kaya loader determinism (byte-identical snapshots)', () => {
    const kaya1 = resolveSimulationDataset('kaya');
    const ringkas1 = resolveSimulationDataset('ringkas');
    const kaya2 = resolveSimulationDataset('kaya');

    expect(ringkas1).toEqual(createInitialAloraState());
    expect(kaya1).toEqual(kaya2);
    expect(evaluateDataset(ringkas1).buckets.totalFactoryAssetRp).toBe(
      18_074_200
    );
    expect(evaluateDataset(kaya1).buckets.totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
  });

  it('(e) renders DevFloatingPanel with both Dataset Ringkas (Baseline) and Dataset Demo Kaya options', () => {
    const html = renderWithDevSession(
      createInitialAloraState(),
      'ringkas',
      React.createElement(DevFloatingPanel, { defaultOpen: true })
    );
    expect(html).toContain('Muat Data Simulasi');
    expect(html).toContain('Dataset Ringkas (Baseline)');
    expect(html).toContain('Dataset Demo Kaya');
    expect(html).toContain('Kosongkan Semua Data (Mulai dari 0)');
    expect(html).toContain('Putar Ulang Splash');
  });
});
