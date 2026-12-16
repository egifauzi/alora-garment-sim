import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { DashboardPage } from '../../features/dashboard/DashboardPage';
import { SpkPipelineAndAuditPanel } from '../../features/dashboard/SpkPipelineAndAuditPanel';
import { SpkMonitoringTable } from '../../features/spk-koordinator/SpkMonitoringTable';
import { computeMinStockAlerts } from '../../store/inventoryActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { UserProfile } from '../../types';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { buildOperationalInsights } from '../operationalInsights';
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

async function readSchemaSql(): Promise<string> {
  const [fs, path, url] = await Promise.all([
    importNodeBuiltin<NodeFsModule>('node:fs'),
    importNodeBuiltin<NodePathModule>('node:path'),
    importNodeBuiltin<NodeUrlModule>('node:url'),
  ]);
  const here = path.dirname(url.fileURLToPath(import.meta.url));
  return fs.readFileSync(path.resolve(here, '../../../supabase/schema.sql'), 'utf8');
}

function renderWithStoreUser(
  dataset: AloraDataset,
  user: UserProfile,
  element: React.ReactElement
): string {
  const mem = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
  ]);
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

describe('TL-03.1 + TL-05.2/3 + TL-06.3 + TL-07 — Visibility, Insights & Local Schema Alignment', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('TL-03.1: flags active button models with Rp 0 buttoning rates and CMT Rp 0 rates when active CMT workers exist', () => {
    const base = createInitialAloraState();
    const owner = base.users.find((u) => u.role === 'owner')!;
    const ownerTabs = getEffectiveAllowedTabs(owner, true);

    // 1. Button model with sewingRateRp > 0 & cmtRateRp > 0, but 0 lubang+pasang rate -> critical ins-tarif-kosong
    const buttonZeroModels = base.models.map((m) =>
      m.id === 'mdl-melisa'
        ? { ...m, lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0 }
        : m
    );
    const btnCards = buildOperationalInsights({
      viewer: owner,
      allowedTabs: ownerTabs,
      fabricRolls: base.fabricRolls,
      spks: base.spks,
      spkMotifs: base.spkMotifs,
      models: buttonZeroModels,
      workers: base.workers,
      sewingAssignments: base.sewingAssignments,
      buttoningAssignments: base.buttoningAssignments,
      qcInspections: base.qcInspections,
      steamEntries: base.steamEntries,
      fgBatches: base.fgBatches,
      minStockAlerts: computeMinStockAlerts(base),
      pieceRateLedger: base.pieceRateLedger,
      enablePayrollModule: true,
    });
    const btnTarifCard = btnCards.find((c) => c.id === 'ins-tarif-kosong');
    expect(btnTarifCard).toBeDefined();
    expect(btnTarifCard?.severity).toBe('critical');
    expect(btnTarifCard?.metricBadge).toBe('1 Model');
    expect(btnTarifCard?.detail).toContain('tarif lubang/pasang kancing');

    // 2. Zipper model with 0 buttoning rates & cmtRateRp === 0: flagged ONLY when an active cmt_maklon worker exists
    const cmtZeroModels = base.models.map((m) =>
      m.id === 'mdl-lala' ? { ...m, cmtRateRp: 0 } : m
    );
    const withActiveCmt = buildOperationalInsights({
      viewer: owner,
      allowedTabs: ownerTabs,
      fabricRolls: base.fabricRolls,
      spks: base.spks,
      spkMotifs: base.spkMotifs,
      models: cmtZeroModels,
      workers: base.workers,
      sewingAssignments: base.sewingAssignments,
      buttoningAssignments: base.buttoningAssignments,
      qcInspections: base.qcInspections,
      steamEntries: base.steamEntries,
      fgBatches: base.fgBatches,
      minStockAlerts: [],
      pieceRateLedger: base.pieceRateLedger,
      enablePayrollModule: true,
    });
    const cmtCard = withActiveCmt.find((c) => c.id === 'ins-tarif-kosong');
    expect(cmtCard).toBeDefined();
    expect(cmtCard?.detail).toContain('tarif CMT maklon');

    const withoutActiveCmt = buildOperationalInsights({
      viewer: owner,
      allowedTabs: ownerTabs,
      fabricRolls: base.fabricRolls,
      spks: base.spks,
      spkMotifs: base.spkMotifs,
      models: cmtZeroModels,
      workers: base.workers.map((w) =>
        w.workerType === 'cmt_maklon' ? { ...w, isActive: false } : w
      ),
      sewingAssignments: base.sewingAssignments,
      buttoningAssignments: base.buttoningAssignments,
      qcInspections: base.qcInspections,
      steamEntries: base.steamEntries,
      fgBatches: base.fgBatches,
      minStockAlerts: [],
      pieceRateLedger: base.pieceRateLedger,
      enablePayrollModule: true,
    });
    expect(withoutActiveCmt.find((c) => c.id === 'ins-tarif-kosong')).toBeUndefined();
  });

  it('TL-05.3 & TL-06.3: surfaces ins-antrean-kancing to owner & koordinator_produksi, subtracts unbuttoned Grade B, and uses canActorManagePayroll', () => {
    const state = createInitialAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;

    // On spkm-001-floral: netSewn=35, buttoned=30 -> 5 Pcs pending initially.
    // Simulate 3 Grade B pcs at QC on spkm-001-floral where only 1 pcs had buttoning credited -> unbuttonedGradeB = 2 -> remaining queue = 3 Pcs!
    const qcWithFloralGradeB = [
      ...state.qcInspections,
      {
        id: 'qc-floral-b',
        spkId: 'spk-2026-001',
        spkMotifId: 'spkm-001-floral',
        sewingAssignmentId: 'sew-002',
        passedGradeAPcs: 0,
        reworkSeamPcs: 0,
        reworkPanelPcs: 0,
        permakMetersUsed: 0,
        gradeBKainPcs: 2,
        gradeBJahitPcs: 1,
        inspectedAt: '2026-12-03T10:00:00+07:00',
      },
    ];
    const ledgerWithOneButtonedB = [
      ...state.pieceRateLedger,
      {
        id: 'prl-floral-btn-b',
        qcInspectionId: 'qc-floral-b',
        spkId: 'spk-2026-001',
        spkMotifId: 'spkm-001-floral',
        modelId: 'mdl-melisa',
        workerId: 'wrk-knc-yani',
        roleCategory: 'button_lubang' as const,
        gradeAttributed: 'B' as const,
        qtyPcs: 1,
        titikKancing: 5,
        unitRateRp: 60,
        adjustmentRp: 0,
        grossPayRp: 300,
        status: 'unpaid' as const,
        earnedAt: '2026-12-03T10:00:00+07:00',
      },
      {
        id: 'prl-floral-btn-b-p',
        qcInspectionId: 'qc-floral-b',
        spkId: 'spk-2026-001',
        spkMotifId: 'spkm-001-floral',
        modelId: 'mdl-melisa',
        workerId: 'wrk-knc-rudi',
        roleCategory: 'button_pasang' as const,
        gradeAttributed: 'B' as const,
        qtyPcs: 1,
        titikKancing: 5,
        unitRateRp: 60,
        adjustmentRp: 0,
        grossPayRp: 300,
        status: 'unpaid' as const,
        earnedAt: '2026-12-03T10:00:00+07:00',
      },
    ];

    const runFor = (viewer: UserProfile) =>
      buildOperationalInsights({
        viewer,
        allowedTabs: getEffectiveAllowedTabs(viewer, true),
        fabricRolls: state.fabricRolls,
        spks: state.spks,
        spkMotifs: state.spkMotifs,
        models: state.models,
        workers: state.workers,
        sewingAssignments: state.sewingAssignments,
        buttoningAssignments: state.buttoningAssignments,
        qcInspections: qcWithFloralGradeB,
        steamEntries: state.steamEntries,
        fgBatches: state.fgBatches,
        minStockAlerts: [],
        pieceRateLedger: ledgerWithOneButtonedB,
        enablePayrollModule: true,
      });

    const ownerBtn = runFor(owner).find((c) => c.id === 'ins-antrean-kancing');
    expect(ownerBtn).toMatchObject({
      title: 'Garapan Menunggu Proses Kancing',
      metricBadge: '3 Pcs',
      actionLabel: 'Pantau Antrean Kancing',
      targetTab: 'produksi_cutting_jahit',
      targetIntent: { subTab: 'sewing_button', focusSection: 'buttoning' },
      isFinancial: false,
    });

    const koordCards = runFor(koord);
    const koordBtn = koordCards.find((c) => c.id === 'ins-antrean-kancing');
    expect(koordBtn?.metricBadge).toBe('3 Pcs');
    expect(koordBtn?.actionLabel).toBe('Pantau Antrean Kancing');
    expect(koordCards.every((c) => !c.isFinancial && !/rp/i.test(JSON.stringify(c)))).toBe(true);

    const prodBtn = runFor(produksi).find((c) => c.id === 'ins-antrean-kancing');
    expect(prodBtn?.metricBadge).toBe('3 Pcs');
    expect(prodBtn?.actionLabel).toBe('Catat Proses Kancing');

    // TL-06.3: canActorManagePayroll honors extraCapabilities and blocks inactive actors
    const delegatedPayrollKoord: UserProfile = {
      ...koord,
      extraCapabilities: ['admin_finance'],
    };
    expect(runFor(delegatedPayrollKoord).some((c) => c.id === 'ins-upah-belum-lunas')).toBe(true);
    expect(runFor({ ...owner, isActive: false }).some((c) => c.id === 'ins-upah-belum-lunas')).toBe(false);
  });

  it('TL-05.2: renders Kancing progress for titikKancing > 0 and muted dash for 0 on Dashboard pipeline & collapsed mobile SpkMonitoringTable', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;

    const pipelineHtml = renderToStaticMarkup(
      React.createElement(SpkPipelineAndAuditPanel, {
        spks: seed.spks,
        spkMotifs: seed.spkMotifs,
        models: seed.models,
        fabricRolls: seed.fabricRolls,
        sewingAssignments: seed.sewingAssignments,
        buttoningAssignments: seed.buttoningAssignments,
        qcInspections: seed.qcInspections,
        fgBatches: seed.fgBatches,
        outboundLogs: seed.outboundLogs,
        auditLogs: seed.auditLogs,
      })
    );
    expect(pipelineHtml).toContain('>Kancing<');
    expect(pipelineHtml).toContain('70/75 Pcs');
    expect(pipelineHtml).toContain('5 titik');
    expect(pipelineHtml).toContain('text-alora-passive');
    expect(pipelineHtml).toContain('>—<');

    // Backward-compatible optional prop default []
    const pipelineNoBtnPropHtml = renderToStaticMarkup(
      React.createElement(SpkPipelineAndAuditPanel, {
        spks: seed.spks,
        spkMotifs: seed.spkMotifs,
        models: seed.models,
        fabricRolls: seed.fabricRolls,
        sewingAssignments: seed.sewingAssignments,
        qcInspections: seed.qcInspections,
        fgBatches: seed.fgBatches,
        outboundLogs: seed.outboundLogs,
        auditLogs: seed.auditLogs,
      })
    );
    expect(pipelineNoBtnPropHtml).toContain('0/75 Pcs');

    // DashboardPage passes both workers & buttoningAssignments
    const dashWithCmtZero: AloraDataset = {
      ...seed,
      models: seed.models.map((m) => (m.id === 'mdl-lala' ? { ...m, cmtRateRp: 0 } : m)),
    };
    const dashHtml = renderWithStoreUser(dashWithCmtZero, owner, React.createElement(DashboardPage));
    expect(dashHtml).toContain('70/75 Pcs');
    expect(dashHtml).toContain('tarif CMT maklon');

    // Reverse SPK order so SPK-2612-001 (5 titik) is at rowIdx=1 (collapsed on mobile by default!)
    const reversedMonitoringHtml = renderToStaticMarkup(
      React.createElement(SpkMonitoringTable, {
        spks: [...seed.spks].reverse(),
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
    const mobileTrayEnd = reversedMonitoringHtml.indexOf('hidden overflow-x-auto');
    const mobileOnlyHtml = reversedMonitoringHtml.slice(0, mobileTrayEnd);
    expect(mobileOnlyHtml).toContain('aria-expanded="false"');
    expect(mobileOnlyHtml).toContain('Kancing:');
    expect(mobileOnlyHtml).toContain('70 Pcs');
    expect(mobileOnlyHtml).toContain('(5 Titik)');
    expect(mobileOnlyHtml).toContain('>—<');
  });

  it('TL-07 + Seed Invariants: locks local schema.sql RLS/FK/type alignments and preserves Ringkas & Demo Kaya Rp 0 baselines', async () => {
    const sql = await readSchemaSql();

    // 1. workers_write includes admin_finance and has_capability('admin_produksi')
    const workersWriteMatch = sql.match(/CREATE POLICY workers_write ON public\.workers[\s\S]*?;/);
    expect(workersWriteMatch).not.toBeNull();
    expect(workersWriteMatch![0]).toContain("'admin_finance'");
    expect(workersWriteMatch![0]).toContain("public.has_capability('admin_produksi')");

    // 2. Zero FOR ALL TO authenticated USING (TRUE) policies anywhere in schema.sql
    expect(sql).not.toMatch(/FOR ALL TO authenticated\s+USING\s*\(\s*TRUE\s*\)/i);
    for (const legacyAllPolicy of [
      'permak_stock_all', 'permak_tx_all', 'sewing_all', 'buttoning_all',
      'qc_all', 'steam_all', 'fg_batches_all', 'fg_units_all', 'outbound_all', 'cust_returns_all',
    ]) {
      expect(sql).not.toContain(`CREATE POLICY ${legacyAllPolicy}`);
    }
    expect(sql).toContain('FOR DELETE TO authenticated');

    // 3. production_spk.created_by & payroll_runs.paid_by TEXT + ledger_row_ids + payroll_run_id index
    const spkTable = sql.match(/CREATE TABLE IF NOT EXISTS public\.production_spk\s*\([\s\S]*?\);/)![0];
    expect(spkTable).toContain('created_by TEXT NOT NULL');

    const payrollTable = sql.match(/CREATE TABLE IF NOT EXISTS public\.payroll_runs\s*\([\s\S]*?\);/)![0];
    expect(payrollTable).toContain('paid_by TEXT NOT NULL');
    expect(payrollTable).toContain("ledger_row_ids TEXT[] NOT NULL DEFAULT '{}'");
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS \w+ ON public\.piece_rate_ledger\s*\(\s*payroll_run_id\s*\)/i);

    // 4. piece_rate_ledger: zero ON DELETE CASCADE, ON DELETE RESTRICT on qc_inspection_id, buttoning_assignment_id, is_manual_rate_override, unpaid update lock
    const ledgerTable = sql.match(/CREATE TABLE IF NOT EXISTS public\.piece_rate_ledger\s*\([\s\S]*?\);/)![0];
    expect(ledgerTable).not.toMatch(/ON DELETE CASCADE/i);
    expect(ledgerTable).toContain('qc_inspection_id UUID REFERENCES public.qc_inspections(id) ON DELETE RESTRICT');
    expect(ledgerTable).toContain('buttoning_assignment_id UUID REFERENCES public.buttoning_assignments(id) ON DELETE SET NULL');
    expect(ledgerTable).toContain('is_manual_rate_override BOOLEAN NOT NULL DEFAULT FALSE');

    const ledgerUpdateMatch = sql.match(/CREATE POLICY piece_rate_update_finance ON public\.piece_rate_ledger[\s\S]*?;/);
    expect(ledgerUpdateMatch).not.toBeNull();
    expect(ledgerUpdateMatch![0]).toMatch(/status\s*=\s*'unpaid'/);

    // 5. Canonical Ringkas & Demo Kaya baselines 100% untouched
    for (const [preset, expectedAsset, expectedCut] of [
      [createInitialAloraState(), 18_074_200, 150],
      [createRichDemoAloraState(), RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS],
    ] as const) {
      const val = calculateFactoryValuation({
        models: preset.models, motifs: preset.fabricMotifs, rolls: preset.fabricRolls,
        spks: preset.spks, spkMotifs: preset.spkMotifs, qcInspections: preset.qcInspections,
        fgBatches: preset.fgBatches, outboundLogs: preset.outboundLogs, customerReturns: preset.customerReturns,
        inventoryItems: preset.inventoryItems, inventoryTransactions: preset.inventoryTransactions,
        pieceRateLedger: preset.pieceRateLedger, wasteLogs: preset.wasteLogs,
      });
      expect(getReconciledAssetDisplayBuckets(val).totalFactoryAssetRp).toBe(expectedAsset);
      expect(val.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(expectedCut);
      expect(Math.abs(val.conservationDriftExactRp)).toBe(0);
    }
  });
});
