import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createBlankAloraState, createInitialAloraState } from '../../data/seedIndex';
import { MinStockAlertPanel } from '../../features/dashboard/MinStockAlertPanel';
import { ModelCatalogPanel } from '../../features/spk-koordinator/ModelCatalogPanel';
import { SpkMonitoringTable } from '../../features/spk-koordinator/SpkMonitoringTable';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import {
  applyAddFabricType,
  applyReceiveFabricRolls,
  applyScanInFabricRolls,
  applyScanOutRollsToSpk,
} from '../../store/fabricActions';
import { applyRecordFgOutbound, applyScanInFgBatchOrUnits } from '../../store/fgActions';
import { computeMinStockAlerts } from '../../store/inventoryActions';
import { applyRecordQcInProcessLog } from '../../store/qcInProcessActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import {
  applyAssignSewingWork,
  applyCreateMultiMotifSpk,
  applySaveCuttingBreakdown,
  applyWasteAndPermakHelpers,
} from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider, hydrateAloraState, useAloraStore } from '../../store/useAloraStore';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { deriveSpkStatus } from '../spkStatusDerivation';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

interface NodeFsModule {
  readFileSync(filePath: string, encoding: 'utf8'): string;
}
interface NodePathModule {
  dirname(filePath: string): string;
  resolve(...segments: string[]): string;
}
interface NodeUrlModule {
  fileURLToPath(url: string): string;
}

async function importNodeBuiltin<T>(specifier: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ specifier);
  return mod as T;
}

async function readLocalSchemaSql(): Promise<string> {
  const [fs, path, url] = await Promise.all([
    importNodeBuiltin<NodeFsModule>('node:fs'),
    importNodeBuiltin<NodePathModule>('node:path'),
    importNodeBuiltin<NodeUrlModule>('node:url'),
  ]);
  const here = path.dirname(url.fileURLToPath(import.meta.url));
  return fs.readFileSync(path.resolve(here, '../../../supabase/schema.sql'), 'utf8');
}

function evalValuation(s: AloraDataset) {
  return calculateFactoryValuation({
    models: s.models,
    motifs: s.fabricMotifs,
    rolls: s.fabricRolls,
    spks: s.spks,
    spkMotifs: s.spkMotifs,
    qcInspections: s.qcInspections,
    fgBatches: s.fgBatches,
    outboundLogs: s.outboundLogs,
    customerReturns: s.customerReturns,
    inventoryItems: s.inventoryItems,
    inventoryTransactions: s.inventoryTransactions,
    pieceRateLedger: s.pieceRateLedger,
    wasteLogs: s.wasteLogs,
  });
}

describe('Drift Fix Wave 2A — Store, SPK Lifecycle, Waste PIC, QC In-Process & RBAC', () => {
  it('A1: derives seeded SPKs as partial_warehouse and preserves Rp 18.074.200 / 150 units / Rp 0 drift', () => {
    const seed = createInitialAloraState();
    for (const spk of seed.spks) {
      expect(spk.status).toBe('partial_warehouse');
      expect(deriveSpkStatus(spk, seed.spkMotifs, seed.fabricRolls, seed.fgBatches, seed.fgUnits)).toBe('partial_warehouse');
    }

    const report = evalValuation(seed);
    expect(getReconciledAssetDisplayBuckets(report).totalFactoryAssetRp).toBe(18_074_200);
    expect(Math.abs(report.conservationDriftExactRp)).toBeLessThan(1e-9);
    expect(report.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(150);

    const tableHtml = renderToStaticMarkup(
      React.createElement(SpkMonitoringTable, {
        spks: seed.spks,
        spkMotifs: seed.spkMotifs,
        models: seed.models,
        fabricMotifs: seed.fabricMotifs,
        fabricRolls: seed.fabricRolls,
        sewingAssignments: seed.sewingAssignments,
        buttoningAssignments: seed.buttoningAssignments,
        qcInspections: seed.qcInspections,
        steamEntries: seed.steamEntries,
        fgBatches: seed.fgBatches,
      })
    );
    expect(tableHtml).toContain('Sebagian Gudang');
  });

  it('A1: transitions new SPK automatically planned -> cutting -> in_progress -> partial_warehouse -> completed', () => {
    let state = createBlankAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;

    const mdlRes = applyAdminAndPayrollHelpers(state, owner, {
      kind: 'upsert_model',
      payload: {
        modelCode: 'MDL-LAL', modelName: 'Gamis Lala', category: 'Gamis', closureType: 'zipper',
        titikKancing: 0, sewingRateRp: 6000, cmtRateRp: 7500, lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0, sellingPriceEstimateRp: 95000,
      },
    });
    state = mdlRes.data!.next;
    const ftRes = applyAddFabricType(state, 'CRKL', 'Crinkle');
    state = ftRes.data!.next;
    const grn = applyReceiveFabricRolls(state, gudang, {
      fabricTypeId: ftRes.data!.fabricType.id, motifName: 'Crinkle Sage', colorVariant: 'Sage',
      supplierName: 'CV Sandang', rackLocation: 'RAK-A1', rollCount: 1, yardPerRoll: 60, pricePerYardRp: 20000,
    });
    state = grn.data!.next;
    state = applyScanInFabricRolls(state, gudang, [grn.data!.rolls[0].qrCode], 'RAK-A1').data!.next;

    const wRes = applyAdminAndPayrollHelpers(state, produksi, {
      kind: 'upsert_worker', workerCode: 'JHT-09', fullName: 'Kang Dedi', workerType: 'penjahit_internal', mandorGroup: 'Blok A', phone: '0819',
    });
    state = wRes.data!.next;

    const spkRes = applyCreateMultiMotifSpk(state, koord, {
      modelId: mdlRes.data!.model!.id,
      motifs: [{ motifId: grn.data!.motif.id, targetRolls: 1 }],
    });
    state = spkRes.data!.next;
    const spkId = spkRes.data!.spk.id;
    expect(state.spks.find((s) => s.id === spkId)?.status).toBe('planned');

    state = applyScanOutRollsToSpk(state, gudang, spkId, [grn.data!.rolls[0].qrCode]).data!.next;
    expect(state.spks.find((s) => s.id === spkId)?.status).toBe('cutting');

    const sm = state.spkMotifs.find((m) => m.spkId === spkId)!;
    state = applySaveCuttingBreakdown(state, produksi, {
      spkMotifId: sm.id, sizeCutBreakdown: { ALL: 10, S: 0, M: 0, L: 0, XL: 0 },
    }).data!;
    expect(state.spks.find((s) => s.id === spkId)?.status).toBe('in_progress');

    const sew = applyAssignSewingWork(state, produksi, { spkMotifId: sm.id, workerId: wRes.data!.worker!.id, assignedPcs: 10, sizeBreakdown: { ALL: 10 } });
    state = sew.data!.next;

    const qc = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sew.data!.assignment.id, passedGradeAPcs: 8, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 2, gradeBJahitPcs: 0,
    });
    state = qc.data!.next;
    expect(state.spks.find((s) => s.id === spkId)?.status).toBe('partial_warehouse');

    const steam = applyRecordSteamHandover(state, produksi, {
      spkMotifId: sm.id, steamedPcs: 8, trackingMode: 'batch', sizeLabel: 'ALL',
    });
    state = steam.data!.next;
    expect(state.spks.find((s) => s.id === spkId)?.status).toBe('partial_warehouse');

    const gradeBBatch = state.fgBatches.find((b) => b.spkId === spkId && b.grade === 'B')!;
    state = applyScanInFgBatchOrUnits(state, gudang, { batchId: gradeBBatch.id, scannedQrs: [gradeBBatch.batchQr] }).data!.next;
    expect(state.spks.find((s) => s.id === spkId)?.status).toBe('partial_warehouse');

    state = applyScanInFgBatchOrUnits(state, gudang, { batchId: steam.data!.batch.id, scannedQrs: [steam.data!.batch.batchQr] }).data!.next;
    const completedSpk = state.spks.find((s) => s.id === spkId)!;
    expect(completedSpk.status).toBe('completed');
    expect(completedSpk.completedAt).toBeTruthy();

    state = applyRecordFgOutbound(state, gudang, { batchId: steam.data!.batch.id, qtyPcs: 5, destination: 'Toko Grosir Tasik' }).data!.next;
    expect(state.spks.find((s) => s.id === spkId)?.status).toBe('completed');
  });

  it('A4 & A5: writes WASTE_ADDED audit log and enforces single-PIC admin_produksi in store & local schema.sql', async () => {
    let state = createInitialAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const finance = state.users.find((u) => u.role === 'admin_finance')!;
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;

    for (const nonPic of [owner, finance, koord, gudang]) {
      expect(applyWasteAndPermakHelpers(state, nonPic, { kind: 'waste_add', weightKg: 5 }).ok).toBe(false);
      expect(
        applyWasteAndPermakHelpers(state, nonPic, { kind: 'waste_sold', wasteId: 'wst-02', soldDate: '2026-12-06', soldAmountRp: 50000 }).ok
      ).toBe(false);
    }

    const addedWithSpk = applyWasteAndPermakHelpers(state, produksi, {
      kind: 'waste_add', spkId: 'spk-2026-001', weightKg: 6.5, buyerNotes: 'Karung perca Polkadot',
    });
    expect(addedWithSpk.ok).toBe(true);
    state = addedWithSpk.data!.next;
    expect(state.auditLogs[0]?.actionCode).toBe('WASTE_ADDED');
    expect(state.auditLogs[0]?.actorName).toBe(produksi.fullName);
    expect(state.auditLogs[0]?.summary).toContain('6.5');
    expect(state.auditLogs[0]?.summary).toContain('SPK-2612-001');
    expect(state.auditLogs[0]?.summary).toContain('Karung perca Polkadot');

    const addedNoSpk = applyWasteAndPermakHelpers(state, produksi, { kind: 'waste_add', weightKg: 3 });
    expect(addedNoSpk.ok).toBe(true);
    expect(addedNoSpk.data!.next.auditLogs[0]?.summary).toContain('Tanpa SPK');

    expect(
      applyWasteAndPermakHelpers(state, produksi, { kind: 'waste_sold', wasteId: 'wst-02', soldDate: '2026-12-06', soldAmountRp: 60000 }).ok
    ).toBe(true);

    const schemaSql = await readLocalSchemaSql();
    expect(schemaSql).toContain("'partial_warehouse'");
    expect(schemaSql).toContain('CREATE POLICY waste_logs_write ON public.waste_logs');
    expect(schemaSql).toContain("public.has_capability('admin_produksi')");
    expect(schemaSql).not.toContain('CREATE POLICY waste_all');
  });

  it('A7 Store: records strictly observational QcInProcessLog + QC_INPROCESS_LOGGED without altering quotas or valuation', () => {
    const initial = createInitialAloraState();
    const produksi = initial.users.find((u) => u.role === 'admin_produksi')!;
    const koord = initial.users.find((u) => u.role === 'koordinator_produksi')!;

    expect(
      applyRecordQcInProcessLog(initial, koord, { spkMotifId: 'spkm-001-polka', sampledPcs: 5, passedPcs: 5, defectPcs: 0, actionNote: 'Aman' }).ok
    ).toBe(false);
    expect(
      applyRecordQcInProcessLog(initial, produksi, { spkMotifId: 'spkm-001-polka', sampledPcs: 0, passedPcs: 0, defectPcs: 0, actionNote: 'Aman' }).ok
    ).toBe(false);
    expect(
      applyRecordQcInProcessLog(initial, produksi, { spkMotifId: 'spkm-001-polka', sampledPcs: 5, passedPcs: 4, defectPcs: 2, actionNote: 'Lebih' }).ok
    ).toBe(false);

    const okRes = applyRecordQcInProcessLog(initial, produksi, {
      spkMotifId: 'spkm-001-polka',
      sewingAssignmentId: 'sew-001',
      sampledPcs: 6,
      passedPcs: 5,
      defectPcs: 1,
      actionNote: 'Dikembalikan ke penjahit untuk rapikan obras kerah',
      notes: 'Cek meja blok A pagi',
    });
    expect(okRes.ok).toBe(true);
    const next = okRes.data!.next;
    expect(next.qcInProcessLogs).toHaveLength(1);
    expect(next.qcInProcessLogs[0]?.workerId).toBe('wrk-asep');
    expect(next.auditLogs[0]?.actionCode).toBe('QC_INPROCESS_LOGGED');

    expect(next.sewingAssignments).toEqual(initial.sewingAssignments);
    expect(next.qcInspections).toEqual(initial.qcInspections);
    expect(next.pieceRateLedger).toEqual(initial.pieceRateLedger);
    expect(next.fgBatches).toEqual(initial.fgBatches);
    expect(next.spks).toEqual(initial.spks);
    expect(getReconciledAssetDisplayBuckets(evalValuation(next)).totalFactoryAssetRp).toBe(18_074_200);
  });

  it('A8: shows read-only model tariffs to Owner in ModelCatalogPanel, hides Rp from Coordinator, and shows accessory alerts to Coordinator', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;

    const ownerCatalogHtml = renderToStaticMarkup(
      React.createElement(ModelCatalogPanel, {
        canWrite: false, currentUser: owner, models: seed.models, onAddNew: () => undefined, onEditModel: () => undefined,
      })
    );
    expect(ownerCatalogHtml).toContain('Jahit / CMT');
    expect(ownerCatalogHtml).toContain('Rp');
    expect(ownerCatalogHtml).not.toContain('Tambah Model');

    const koordCatalogHtml = renderToStaticMarkup(
      React.createElement(ModelCatalogPanel, {
        canWrite: true, currentUser: koord, models: seed.models, onAddNew: () => undefined, onEditModel: () => undefined,
      })
    );
    expect(koordCatalogHtml).not.toContain('Jahit / CMT');
    expect(koordCatalogHtml).not.toContain('Rp');
    expect(koordCatalogHtml).toContain('Tambah Model');

    const alerts = computeMinStockAlerts(seed);
    const koordTabs = getEffectiveAllowedTabs(koord, seed.companySettings.enablePayrollModule);
    const koordAlertsHtml = renderToStaticMarkup(
      React.createElement(MinStockAlertPanel, { alerts, allowedTabs: koordTabs, onNavigateTab: () => undefined })
    );
    expect(koordAlertsHtml).toContain('ACC-KNC-14');
    expect(koordAlertsHtml).toContain('Buka Aksesoris');
  });

  it('A1 Hydration: reconciles stale persisted in_progress SPKs to partial_warehouse / completed on load & preserves canonical valuation', () => {
    const seed = createInitialAloraState();
    const staleRawJson = JSON.stringify({
      ...seed,
      spks: seed.spks.map((s) => ({ ...s, status: 'in_progress' as const })),
    });

    const hydrated = hydrateAloraState(staleRawJson);
    expect(hydrated.spks.map((s) => s.status)).toEqual(['partial_warehouse', 'partial_warehouse']);
    expect(hydrateAloraState(null).spks.every((s) => s.status === 'partial_warehouse')).toBe(true);
    expect(hydrateAloraState('{bad-json').spks.every((s) => s.status === 'partial_warehouse')).toBe(true);

    const hydratedReport = evalValuation(hydrated);
    expect(getReconciledAssetDisplayBuckets(hydratedReport).totalFactoryAssetRp).toBe(18_074_200);
    expect(Math.abs(hydratedReport.conservationDriftExactRp)).toBeLessThan(1e-9);
    expect(hydratedReport.motifBreakdowns.reduce((sum, m) => sum + m.cutPcs, 0)).toBe(150);

    const storeMap = new Map<string, string>([['alora_garment_sim_v1', staleRawJson]]);
    const fakeStorage: Storage = {
      get length() { return storeMap.size; },
      clear: () => storeMap.clear(),
      getItem: (k: string) => storeMap.get(k) ?? null,
      key: (i: number) => Array.from(storeMap.keys())[i] ?? null,
      removeItem: (k: string) => { storeMap.delete(k); },
      setItem: (k: string, v: string) => { storeMap.set(k, v); },
    };
    const hadWindow = 'window' in globalThis;
    const prevWindow = Reflect.get(globalThis, 'window') as unknown;
    Reflect.set(globalThis, 'window', { localStorage: fakeStorage });
    try {
      const HydratedProbe: React.FC = () => {
        const ctx = useAloraStore();
        return React.createElement('div', null, ctx.spks.map((s) => `${s.spkCode}:${s.status}`).join('|'));
      };
      const providerHtml = renderToStaticMarkup(
        React.createElement(AloraStoreProvider, null, React.createElement(HydratedProbe))
      );
      expect(providerHtml).toContain('SPK-2612-001:partial_warehouse|SPK-2612-002:partial_warehouse');
    } finally {
      if (hadWindow) Reflect.set(globalThis, 'window', prevWindow);
      else Reflect.deleteProperty(globalThis, 'window');
    }

    const allFgRawJson = JSON.stringify({
      ...seed,
      spks: seed.spks.map((s) => ({ ...s, status: 'in_progress' as const, completedAt: undefined })),
      fgBatches: seed.fgBatches.map((b) =>
        b.spkId === 'spk-2026-002' ? { ...b, initialPcs: 40, inStockPcs: 38, shippedPcs: 2 } : b
      ),
    });
    const hydratedCompleted = hydrateAloraState(allFgRawJson);
    const spk2 = hydratedCompleted.spks.find((s) => s.id === 'spk-2026-002')!;
    expect(spk2.status).toBe('completed');
    expect(spk2.completedAt).toBeTruthy();
    expect(hydratedCompleted.spks.find((s) => s.id === 'spk-2026-001')?.status).toBe('partial_warehouse');
  });
});
