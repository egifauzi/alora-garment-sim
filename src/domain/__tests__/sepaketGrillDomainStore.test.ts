import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../../App';
import appSource from '../../App.tsx?raw';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { DevFloatingPanel } from '../../features/auth/DevFloatingPanel';
import { DashboardPage } from '../../features/dashboard/DashboardPage';
import { LaporanValuasiPage } from '../../features/finance-hpp/LaporanValuasiPage';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import { bindStoreActions } from '../../store/bindStoreActions';
import { applyCreateSuratJalanRetur } from '../../store/fabricActions';
import { applyLogCustomerReturn, applyResolveCustomerReturnQc } from '../../store/fgActions';
import type { AloraDataset } from '../../store/storeTypes';
import {
  AloraStoreProvider,
  applyDatasetSwapTransition,
  useAloraStore,
} from '../../store/useAloraStore';
import type { UserProfile, UserRole } from '../../types';
import { formatRp } from '../../utils/formatters';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

function evaluateInvariants(state: AloraDataset) {
  const report = calculateFactoryValuation({
    models: state.models, motifs: state.fabricMotifs, rolls: state.fabricRolls,
    spks: state.spks, spkMotifs: state.spkMotifs, qcInspections: state.qcInspections,
    fgBatches: state.fgBatches, outboundLogs: state.outboundLogs,
    customerReturns: state.customerReturns, inventoryItems: state.inventoryItems,
    inventoryTransactions: state.inventoryTransactions,
    pieceRateLedger: state.pieceRateLedger, wasteLogs: state.wasteLogs,
  });
  const buckets = getReconciledAssetDisplayBuckets(report);
  let cutPcs = 0;
  let preQcPcs = 0;
  let transitPcs = 0;
  let readyFgPcs = 0; let shippedPcs = 0; let rejectPcs = 0;
  for (const mb of report.motifBreakdowns) {
    cutPcs += mb.cutPcs; preQcPcs += mb.preQcPcs;
    transitPcs += mb.transitGradeAPcs + mb.transitGradeBPcs + mb.returnPendingQcPcs;
    readyFgPcs += mb.fgReadyGradeAPcs + mb.fgReadyGradeBPcs;
    shippedPcs += mb.netShippedGradeAPcs + mb.netShippedGradeBPcs;
    rejectPcs += mb.rejectTailorPcs ?? 0;
  }
  const fgStockTotal = state.fgBatches.filter((b) => b.status === 'in_stock').reduce((s, b) => s + b.inStockPcs, 0);
  return {
    report, buckets, cutPcs, preQcPcs, transitPcs, readyFgPcs, shippedPcs, rejectPcs,
    unitBalanced: cutPcs === preQcPcs + transitPcs + readyFgPcs + shippedPcs + rejectPcs && fgStockTotal === readyFgPcs,
  };
}

function renderWithStore(
  dataset: AloraDataset,
  role: UserRole,
  presetStorageVal: string | null,
  element: React.ReactElement
): string {
  const user = dataset.users.find((u) => u.role === role)!;
  const mem = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
    ['alora_garment_dev_v1', '1'],
  ]);
  if (presetStorageVal !== null) mem.set('alora_garment_preset_v1', presetStorageVal);
  const fakeStorage = {
    get length() { return mem.size; },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => { mem.clear(); },
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage, sessionStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, element));
}

describe('Sepaket Adversarial Grill Fixes — Domain, Store RBAC, & 9-Step Zero-Leak Live Stress', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('D-01: subtracts retPendA/retPendB from transitGradeAPcs/transitGradeBPcs so pending_qc returns keep Dashboard unitBalanced=true', () => {
    const rEval = evaluateInvariants(createInitialAloraState());
    expect([rEval.cutPcs, rEval.preQcPcs, rEval.transitPcs, rEval.readyFgPcs, rEval.shippedPcs]).toEqual([150, 87, 28, 23, 12]);
    expect(rEval.unitBalanced).toBe(true);

    const kaya = createRichDemoAloraState();
    const kEval = evaluateInvariants(kaya);
    expect([kEval.cutPcs, kEval.preQcPcs, kEval.transitPcs, kEval.readyFgPcs, kEval.shippedPcs, kEval.rejectPcs]).toEqual([525, 211, 74, 142, 96, 2]);
    expect(kEval.unitBalanced).toBe(true);

    const gudang = kaya.users.find((u) => u.role === 'admin_gudang')!;
    const retA = applyLogCustomerReturn(kaya, gudang, { batchId: 'fgb-k01', outboundId: 'out-k01', qtyPcs: 2, reason: 'Tukar ukuran pending QC' });
    expect(retA.ok).toBe(true);
    const retB = applyLogCustomerReturn(retA.data!.next, gudang, { batchId: 'fgb-k05', outboundId: 'out-k04', qtyPcs: 1, reason: 'Retur Grade B cek ulang' });
    expect(retB.ok).toBe(true);

    const afterPend = evaluateInvariants(retB.data!.next);
    expect(afterPend.report.conservationDriftExactRp).toBe(0);
    expect(afterPend.unitBalanced).toBe(true);
    expect(afterPend.shippedPcs).toBe(93);
    expect(afterPend.transitPcs).toBe(77);

    const dashHtml = renderWithStore(retB.data!.next, 'owner', 'kaya', React.createElement(DashboardPage));
    expect(dashHtml).not.toContain('Hitungan Potong Cocok');
    expect(dashHtml).not.toContain('Selisih Hitungan Potong');
  });

  it('D-02: LaporanValuasiPage KPI Card 2 excludes removed defective fabric (Card 2 + Card 3 === Card 1)', () => {
    const kaya = createRichDemoAloraState();
    const owner = kaya.users.find((u) => u.role === 'owner')!;
    const kayaHtml = renderWithStore(kaya, 'owner', 'kaya', React.createElement(LaporanValuasiPage));
    expect(kayaHtml).toContain(formatRp(104_020_519, owner));
    expect(kayaHtml).toContain(formatRp(71_119_000, owner));
    expect(kayaHtml).toContain(formatRp(32_901_519, owner));
    expect(kayaHtml).not.toContain(formatRp(116_995_519, owner));

    const ringkasHtml = renderWithStore(createInitialAloraState(), 'owner', 'ringkas', React.createElement(LaporanValuasiPage));
    expect(ringkasHtml).toContain(formatRp(18_074_200, owner));
    expect(ringkasHtml).toContain(formatRp(10_949_000, owner));
    expect(ringkasHtml).toContain(formatRp(7_125_200, owner));
    expect(ringkasHtml).not.toContain(formatRp(19_834_200, owner));
  });

  it('D-04: rejects duplicate pending_qc returns over shipped quota and protects pending_scan_in Grade B + per_pcs fgUnits on A->B downgrade', () => {
    const kaya = createRichDemoAloraState();
    const gudang = kaya.users.find((u) => u.role === 'admin_gudang')!;
    const produksi = kaya.users.find((u) => u.role === 'admin_produksi')!;

    const r1 = applyLogCustomerReturn(kaya, gudang, { batchId: 'fgb-k06', outboundId: 'out-k05', qtyPcs: 7, reason: 'Retur kloter 1' });
    expect(r1.ok).toBe(true);
    expect(applyLogCustomerReturn(r1.data!.next, gudang, { batchId: 'fgb-k06', outboundId: 'out-k05', qtyPcs: 4, reason: 'Over outbound' }).ok).toBe(false);
    expect(applyLogCustomerReturn(r1.data!.next, gudang, { batchId: 'fgb-k06', qtyPcs: 4, reason: 'Over batch' }).ok).toBe(false);

    const resolved = applyResolveCustomerReturnQc(r1.data!.next, produksi, { returnId: r1.data!.customerReturn.id, finalGrade: 'B' });
    expect(resolved.ok).toBe(true);
    const next = resolved.data!;

    const fgb07 = next.fgBatches.find((b) => b.id === 'fgb-k07')!;
    expect([fgb07.status, fgb07.initialPcs, fgb07.inStockPcs]).toEqual(['pending_scan_in', 2, 0]);

    const fgb06 = next.fgBatches.find((b) => b.id === 'fgb-k06')!;
    expect(fgb06.shippedPcs).toBe(3);
    expect(next.fgUnits.filter((u) => u.batchId === 'fgb-k06' && u.status === 'shipped')).toHaveLength(3);
    expect(next.fgUnits.filter((u) => u.batchId === 'fgb-k06' && u.status === 'in_stock')).toHaveLength(20);

    const inv = evaluateInvariants(next);
    expect(inv.report.conservationDriftExactRp).toBe(0);
    expect(inv.unitBalanced).toBe(true);
  });

  it('D-06: enforces RBAC, NaN/zero guards, coordinator 0%-Rp tariff lock, audit logs, and unsettled SJ Retur claim sync', () => {
    const kaya = createRichDemoAloraState();
    const byRole = (r: UserRole): UserProfile => kaya.users.find((u) => u.role === r)!;
    const [owner, finance, koord, gudang, produksi, inventory] = [
      byRole('owner'), byRole('admin_finance'), byRole('koordinator_produksi'),
      byRole('admin_gudang'), byRole('admin_produksi'), byRole('admin_inventory'),
    ];

    for (const bad of [null, koord, gudang, produksi, inventory]) {
      expect(applyAdminAndPayrollHelpers(kaya, bad, { kind: 'settle_roll_price', rollIds: ['r-k29'], pricePerYardRp: 25_000 }).ok).toBe(false);
    }
    for (const badPrice of [0, -1000, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(applyAdminAndPayrollHelpers(kaya, finance, { kind: 'settle_roll_price', rollIds: ['r-k29'], pricePerYardRp: badPrice }).ok).toBe(false);
    }

    const kayaPendingSj: AloraDataset = {
      ...kaya,
      fabricRolls: kaya.fabricRolls.map((r) => (r.id === 'r-k10' ? { ...r, pricePerYardRp: 0, priceStatus: 'pending_finance' as const } : r)),
      suratJalanReturs: kaya.suratJalanReturs.map((sj) => (sj.id === 'sjr-kaya-003' ? { ...sj, settlementAmountRp: 0 } : sj)),
    };
    const settled = applyAdminAndPayrollHelpers(kayaPendingSj, finance, { kind: 'settle_roll_price', rollIds: ['r-k10'], pricePerYardRp: 28_000 });
    expect(settled.ok).toBe(true);
    expect(settled.data!.next.auditLogs[0]?.actionCode).toBe('SETTLE_ROLL_PRICE');
    expect(settled.data!.next.suratJalanReturs.find((s) => s.id === 'sjr-kaya-003')?.settlementAmountRp).toBe(0);
    expect(
      evaluateInvariants(settled.data!.next).report.removedDefectiveRollEvents.find((e) => e.rollId === 'r-k10')?.removedValueRp
    ).toBe(70 * 28_000);

    const corrected = applyAdminAndPayrollHelpers(kaya, owner, {
      kind: 'correct_roll_price', rollIds: ['r-k10', 'r-k02'], newPricePerYardRp: 30_000, reason: 'Koreksi harga nota',
    });
    expect(corrected.ok).toBe(true);
    expect(
      evaluateInvariants(corrected.data!.next).report.removedDefectiveRollEvents.find((e) => e.rollId === 'r-k10')?.removedValueRp
    ).toBe(70 * 30_000);
    expect(corrected.data!.next.suratJalanReturs.find((s) => s.id === 'sjr-kaya-001')?.settlementAmountRp).toBe(1_540_000);

    const existingMdl = kaya.models[0];
    for (const bad of [null, gudang, produksi, inventory]) {
      expect(applyAdminAndPayrollHelpers(kaya, bad, { kind: 'upsert_model', payload: { ...existingMdl, modelName: 'Ilegal' } }).ok).toBe(false);
    }
    const koordEdit = applyAdminAndPayrollHelpers(kaya, koord, {
      kind: 'upsert_model',
      payload: {
        id: existingMdl.id, modelCode: existingMdl.modelCode, modelName: 'Melisa Revisi Fisik',
        category: existingMdl.category, closureType: existingMdl.closureType, titikKancing: 6,
        sewingRateRp: 1, cmtRateRp: 2, lubangRatePerTitikRp: 3, pasangRatePerTitikRp: 4, sellingPriceEstimateRp: 5,
      },
    });
    expect(koordEdit.ok).toBe(true);
    expect([
      koordEdit.data!.model!.sewingRateRp, koordEdit.data!.model!.cmtRateRp,
      koordEdit.data!.model!.lubangRatePerTitikRp, koordEdit.data!.model!.pasangRatePerTitikRp,
      koordEdit.data!.model!.sellingPriceEstimateRp,
    ]).toEqual([
      existingMdl.sewingRateRp, existingMdl.cmtRateRp, existingMdl.lubangRatePerTitikRp,
      existingMdl.pasangRatePerTitikRp, existingMdl.sellingPriceEstimateRp,
    ]);
    expect(koordEdit.data!.next.auditLogs[0]?.actionCode).toBe('UPSERT_MODEL');

    const koordCreate = applyAdminAndPayrollHelpers(kaya, koord, {
      kind: 'upsert_model',
      payload: {
        modelCode: 'MDL-KOORD-NEW', modelName: 'Model Fisik Baru', category: 'Tunik',
        closureType: 'zipper', titikKancing: 0, sewingRateRp: 99_000, cmtRateRp: 99_000,
        lubangRatePerTitikRp: 500, pasangRatePerTitikRp: 500, sellingPriceEstimateRp: 250_000,
      },
    });
    expect(koordCreate.ok).toBe(true);
    expect([koordCreate.data!.model!.sewingRateRp, koordCreate.data!.model!.sellingPriceEstimateRp]).toEqual([0, 0]);

    for (const bad of [null, koord, gudang, inventory]) {
      expect(applyAdminAndPayrollHelpers(kaya, bad, {
        kind: 'upsert_worker', workerCode: 'JHT-900', fullName: 'Tidak Sah', workerType: 'penjahit_internal', mandorGroup: 'Blok A', phone: '0800',
      }).ok).toBe(false);
    }
    const wrkOk = applyAdminAndPayrollHelpers(kaya, produksi, {
      kind: 'upsert_worker', workerCode: 'JHT-901', fullName: 'Kang Rahmat', workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok A', phone: '0813-0000',
    });
    expect(wrkOk.ok).toBe(true);
    expect(wrkOk.data!.next.auditLogs[0]?.actionCode).toBe('UPSERT_WORKER');

    const unpaidRow = kaya.pieceRateLedger.find((r) => r.status === 'unpaid')!;
    for (const bad of [null, koord, gudang, produksi, inventory]) {
      expect(applyAdminAndPayrollHelpers(kaya, bad, { kind: 'adjust_ledger', rowId: unpaidRow.id, adjustmentRp: 5000 }).ok).toBe(false);
      expect(applyAdminAndPayrollHelpers(kaya, bad, { kind: 'commit_payroll', fromDate: '2026-12-01', toDate: '2026-12-31' }).ok).toBe(false);
    }
    expect(applyAdminAndPayrollHelpers(kaya, finance, { kind: 'adjust_ledger', rowId: unpaidRow.id, unitRateRp: Number.NaN, adjustmentRp: 0 }).ok).toBe(false);
    expect(applyAdminAndPayrollHelpers(kaya, finance, { kind: 'adjust_ledger', rowId: unpaidRow.id, adjustmentRp: Number.NaN }).ok).toBe(false);
    const adjOk = applyAdminAndPayrollHelpers(kaya, finance, {
      kind: 'adjust_ledger', rowId: unpaidRow.id, unitRateRp: unpaidRow.unitRateRp, adjustmentRp: 5000, adjustmentNote: 'Bonus rapi',
    });
    expect(adjOk.ok).toBe(true);
    expect(adjOk.data!.next.auditLogs[0]?.actionCode).toBe('ADJUST_PAYROLL_LEDGER');
  });

  it('D-07a & D-07b: deduplicates & locks single supplier on SJ Retur, clears DEV Aktif badge on clearAllOperationalData, and keys ActivePage by datasetEpoch', () => {
    const kaya = createRichDemoAloraState();
    const gudang = kaya.users.find((u) => u.role === 'admin_gudang')!;

    expect(applyCreateSuratJalanRetur(kaya, gudang, { supplierName: 'CV Sinar Sandang Majalaya', rollIds: ['r-k12', 'r-k18'] }).ok).toBe(false);
    expect(applyCreateSuratJalanRetur(kaya, gudang, { supplierName: 'PT Supplier Lain', rollIds: ['r-k12'] }).ok).toBe(false);

    const dedupRes = applyCreateSuratJalanRetur(kaya, gudang, { supplierName: 'CV Sinar Sandang Majalaya', rollIds: ['r-k12', 'r-k12'] });
    expect(dedupRes.ok).toBe(true);
    expect(dedupRes.data!.sj.rollIds).toEqual(['r-k12']);

    const s1 = applyDatasetSwapTransition(
      { dataset: createInitialAloraState(), simulationPreset: 'ringkas', datasetEpoch: 0 },
      { kind: 'preset', preset: 'kaya' }
    );
    expect([s1.simulationPreset, s1.datasetEpoch, s1.dataset.fabricRolls.length]).toEqual(['kaya', 1, 46]);
    const s2 = applyDatasetSwapTransition(s1, { kind: 'clear' });
    expect([s2.simulationPreset, s2.datasetEpoch, s2.dataset.fabricRolls.length]).toEqual([null, 2, 0]);
    const s3 = applyDatasetSwapTransition(s2, { kind: 'preset', preset: 'ringkas' });
    expect([s3.simulationPreset, s3.datasetEpoch, s3.dataset.fabricRolls.length]).toEqual(['ringkas', 3, 7]);

    let capturedPreset: string | null | undefined = 'unset';
    let capturedEpoch: number | undefined;
    const Probe: React.FC = () => {
      const ctx = useAloraStore();
      capturedPreset = ctx.simulationPreset;
      capturedEpoch = ctx.datasetEpoch;
      return React.createElement(DevFloatingPanel, { defaultOpen: true });
    };
    const clearedDevHtml = renderWithStore(s2.dataset, 'owner', 'none', React.createElement(Probe));
    expect(capturedPreset).toBeNull();
    expect(capturedEpoch).toBe(0);
    expect(clearedDevHtml.match(/>Aktif</g) ?? []).toHaveLength(0);

    expect(appSource).toContain('key={`${safeTab}-${datasetEpoch}`}');
    const appHtml = renderWithStore(s1.dataset, 'owner', 'kaya', React.createElement(App));
    expect(appHtml).not.toContain('Hitungan Potong Cocok');
    expect(appHtml).not.toContain('Selisih Hitungan Potong');
  });

  it('9-Step Live Store Mutation Sequence on Demo Kaya: maintains conservationDriftExactRp === 0 and unitBalanced === true at every step', () => {
    let state = createRichDemoAloraState();
    const asRole = (role: UserRole) => bindStoreActions(state, state.users.find((u) => u.role === role)!, (next) => { state = next; });
    const assertStep = () => {
      const inv = evaluateInvariants(state);
      expect(inv.report.conservationDriftExactRp).toBe(0);
      expect(inv.unitBalanced).toBe(true);
      return inv;
    };

    assertStep();
    expect(asRole('admin_finance').settleRollFinancePrice(['r-k29'], 29_500).ok).toBe(true);
    assertStep();
    expect(asRole('owner').correctConfirmedRollPrice({ rollIds: ['r-k19'], newPricePerYardRp: 23_500, reason: 'Penyesuaian nota' }).ok).toBe(true);
    assertStep();
    expect(asRole('admin_gudang').scanInFabricRolls(['ALR-R-001030'], 'RAK-A3').ok).toBe(true);
    expect(asRole('admin_gudang').scanOutRollsToSpk('spk-kaya-009', ['ALR-R-001026', 'ALR-R-001027', 'ALR-R-001028']).ok).toBe(true);
    assertStep();
    expect(asRole('admin_produksi').flagDefectiveRollAtCutting({ qrCode: 'ALR-R-001026', yardReturned: 80, defectReason: 'Belang tengah' }).ok).toBe(true);
    expect(asRole('admin_produksi').saveSpkCuttingBreakdown({ spkMotifId: 'spkm-k009-espresso', sizeCutBreakdown: { ALL: 0, S: 6, M: 8, L: 6, XL: 4 }, permakMetersAdded: 2.0 }).ok).toBe(true);
    expect(asRole('admin_produksi').saveSpkCuttingBreakdown({ spkMotifId: 'spkm-k009-emerald', sizeCutBreakdown: { ALL: 20, S: 0, M: 0, L: 0, XL: 0 }, permakMetersAdded: 1.5 }).ok).toBe(true);
    assertStep();

    const sew = asRole('admin_produksi').assignSewingWork({ spkMotifId: 'spkm-k009-espresso', workerId: 'wrk-asep', assignedPcs: 20, sizeBreakdown: { S: 6, M: 8, L: 6 } });
    expect(sew.ok).toBe(true);
    const btn = asRole('admin_produksi').assignButtoningWork({ spkMotifId: 'spkm-k009-espresso', sewingAssignmentId: sew.data!.id, mode: 'combined', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-yani', qtyPcs: 20 });
    expect(btn.ok).toBe(true);
    expect(asRole('admin_produksi').recordQcInspection({ sewingAssignmentId: sew.data!.id, buttoningAssignmentId: btn.data!.id, passedGradeAPcs: 15, reworkSeamPcs: 1, reworkPanelPcs: 1, permakMetersUsed: 0.8, gradeBKainPcs: 2, gradeBJahitPcs: 1 }).ok).toBe(true);
    const qcGradeBBatch = state.fgBatches.find((b) => b.spkMotifId === 'spkm-k009-espresso' && b.grade === 'B' && b.status === 'pending_scan_in')!;
    expect(qcGradeBBatch.batchQr).toBe('ALR-B-00218');
    const steam = asRole('admin_produksi').recordSteamHandover({ spkMotifId: 'spkm-k009-espresso', steamedPcs: 14, trackingMode: 'per_pcs', sizeLabel: 'MIX', rackLocation: 'FG-C2' });
    expect(steam.ok).toBe(true);
    assertStep();

    const polyQrs = steam.data!.units.map((u) => u.unitQr);
    expect(asRole('admin_gudang').scanInFgBatchOrUnits({ batchId: steam.data!.batch.id, scannedQrs: polyQrs, rackLocation: 'FG-C2' }).ok).toBe(true);
    assertStep();
    const out = asRole('admin_gudang').recordFgOutbound({ batchId: steam.data!.batch.id, qtyPcs: 5, destination: 'Agen Priangan', scannedUnitQrs: polyQrs.slice(0, 5) });
    expect(out.ok).toBe(true);
    assertStep();

    const ret = asRole('admin_gudang').logCustomerReturn({ batchId: steam.data!.batch.id, outboundId: out.data!.id, qtyPcs: 2, reason: 'COD gagal serah' });
    expect(ret.ok).toBe(true);
    assertStep();

    expect(asRole('admin_produksi').resolveCustomerReturnQc({ returnId: ret.data!.id, finalGrade: 'B' }).ok).toBe(true);
    assertStep();
    expect(state.fgBatches.find((b) => b.id === qcGradeBBatch.id)?.status).toBe('pending_scan_in');
    expect(asRole('admin_gudang').scanInFgBatchOrUnits({ batchId: qcGradeBBatch.id, scannedQrs: [qcGradeBBatch.batchQr] }).ok).toBe(true);
    assertStep();

    expect(asRole('admin_gudang').updateSuratJalanReturStatus({ sjId: 'sjr-kaya-003', status: 'dikirim_ke_supplier' }).ok).toBe(true);
    expect(asRole('admin_finance').updateSuratJalanReturStatus({ sjId: 'sjr-kaya-002', status: 'selesai_retur', settlementType: 'credit_note', settlementAmountRp: 1_500_000 }).ok).toBe(true);
    assertStep();

    expect(asRole('admin_inventory').recordInventoryTransaction({ itemId: 'inv-kancing-mutiara', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-009', qty: 10 }).ok).toBe(true);
    expect(asRole('admin_inventory').recordInventoryTransaction({ itemId: 'inv-kancing-mutiara', txType: 'return_from_spk', spkId: 'spk-kaya-009', qty: 3 }).ok).toBe(true);
    const curKnc = state.inventoryItems.find((i) => i.id === 'inv-kancing-mutiara')!.currentStock;
    expect(asRole('admin_inventory').recordInventoryTransaction({ itemId: 'inv-kancing-mutiara', txType: 'opname', qty: curKnc - 2 }).ok).toBe(true);
    assertStep();

    expect(asRole('admin_finance').commitPayrollRun({ fromDate: '2026-12-01', toDate: '2099-12-31', notes: 'Pelunasan akhir' }).ok).toBe(true);
    expect(assertStep().report.unpaidPayrollLiabilityRp).toBe(0);
  });
});
