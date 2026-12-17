import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import appShellSrc from '../../features/auth/AppShell.tsx?raw';
import splashSrc from '../../components/splash/AloraSplashScreen.tsx?raw';
import pkgRaw from '../../../package.json?raw';
import { createBlankAloraState, createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';
import { buildRoleWorkspaceHome } from '../roleWorkspaceBlueprint';
import { formatCuttingSizeReference } from '../../utils/sizeBreakdownFormatters';
import { ExecutiveAssetBanner } from '../../features/dashboard/ExecutiveAssetBanner';
import { RoleWorkspaceHomeSection } from '../../features/dashboard/RoleWorkspaceHomeSection';
import {
  buildFinalQcConfirmDetails,
  EMPTY_FINAL_QC_DRAFT,
  QcGradeBAndRejectSection,
} from '../../features/produksi-wip/QcGradeBAndRejectSection';
import { SteamReadyQueueSidebar } from '../../features/produksi-wip/SteamReadyQueueSidebar';
import { FgStockDesktopTable } from '../../features/gudang-jadi/FgStockDesktopTable';
import { AppErrorBoundary } from '../../components/shared/AppErrorBoundary';

describe('Batch 6 — Cutting Size Reference, Plain Reject, Anti-Slop Copy, 320px Fit & Perf', () => {
  it('1. formats cutting size references cleanly and displays Acuan Potong on Steam & FG', () => {
    expect(formatCuttingSizeReference({ ALL: 0, S: 12, M: 22, L: 24, XL: 12 })).toBe('S 12 • M 22 • L 24 • XL 12');
    expect(formatCuttingSizeReference({ ALL: 48, S: 0, M: 0, L: 0, XL: 0 })).toBe('All Size 48');
    expect(formatCuttingSizeReference({ ALL: 0, S: 0, M: 0, L: 0, XL: 0 })).toBeNull();

    const kaya = createRichDemoAloraState();
    const sizedSm = kaya.spkMotifs.find((sm) => sm.sizeCutBreakdown.S > 0 && sm.sizeCutBreakdown.ALL === 0)!;
    const spk = kaya.spks.find((s) => s.id === sizedSm.spkId);
    const model = spk ? kaya.models.find((m) => m.id === spk.modelId) : undefined;
    const motif = kaya.fabricMotifs.find((m) => m.id === sizedSm.motifId);
    const steamHtml = renderToStaticMarkup(
      React.createElement(SteamReadyQueueSidebar, {
        canWrite: true,
        rows: [{ spkMotif: sizedSm, spk, model, motif, passedA: 10, steamed: 0, available: 10 }],
        selectedSpkMotifId: sizedSm.id,
        onSelectSpkMotif: () => undefined,
      }),
    );
    expect(steamHtml).toContain('Acuan Potong');
    expect(steamHtml).not.toContain('ALL 0');

    const mixBatch = kaya.fgBatches.find((b) => b.sizeLabel === 'MIX' && b.spkMotifId === sizedSm.id)
      ?? kaya.fgBatches.find((b) => b.sizeLabel === 'MIX')!;
    const fgHtml = renderToStaticMarkup(
      React.createElement(FgStockDesktopTable, {
        viewMode: 'ready_stock',
        batches: [mixBatch],
        fgUnits: kaya.fgUnits,
        pendingUnitCountByBatch: new Map(),
        spkMap: new Map(kaya.spks.map((s) => [s.id, s])),
        spkMotifMap: new Map(kaya.spkMotifs.map((sm) => [sm.id, sm])),
        modelMap: new Map(kaya.models.map((m) => [m.id, m])),
        motifMap: new Map(kaya.fabricMotifs.map((m) => [m.id, m])),
        canWrite: true,
        onPrintBatch: () => undefined,
        onPrintUnits: () => undefined,
        onToggleInspect: () => undefined,
        onOpenScanIn: () => undefined,
      }),
    );
    expect(fgHtml).toContain('Acuan Potong');
  });

  it('2. keeps floor Reject labels plain with zero Rp 0, 0%, or payroll/wage hints', () => {
    const qcHtml = renderToStaticMarkup(
      React.createElement(QcGradeBAndRejectSection, {
        canWrite: true,
        uninspectedCap: 10,
        draft: { ...EMPTY_FINAL_QC_DRAFT, rejectTailorPcs: 1, rejectReasonNote: 'Sobek samping' },
        onPatchDraft: () => undefined,
      }),
    );
    expect(qcHtml).toContain('Reject');
    expect(qcHtml).not.toMatch(/Rp\s*0|Upah jahit|0%|Payroll|\(0m\)|\(>0m\)/i);

    const detailsText = JSON.stringify(
      buildFinalQcConfirmDetails({
        ...EMPTY_FINAL_QC_DRAFT,
        reworkSeamPcs: 1,
        reworkPanelPcs: 1,
        permakMetersUsed: 0.5,
        rejectTailorPcs: 1,
      }),
    );
    expect(detailsText).toContain('Tanpa / Pakai Kain Permak');
    expect(detailsText).toContain('"label":"Reject"');
    expect(detailsText).not.toMatch(/Rp\s*0|Upah jahit|0%|Payroll|\(0m\)|\(>0m\)/i);
  });

  it('3. enforces anti-slop copywriting, Owner h1, Day-1 Belum Ada Data & zero tech jargon in UI', () => {
    const ringkas = createInitialAloraState();
    const owner = ringkas.users.find((u) => u.role === 'owner')!;
    const bannerHtml = renderToStaticMarkup(
      React.createElement(ExecutiveAssetBanner, {
        companyName: 'Alora Garment',
        currentUser: owner,
        allowedTabs: ['dashboard', 'perencanaan_spk', 'gudang_kain', 'produksi_cutting_jahit', 'gudang_jadi', 'aksesoris_sparepart', 'laporan_valuasi', 'payroll_borongan'],
        totalFactoryAssetRp: 18_074_200,
        fabricAssetRp: 9_500_000,
        accAssetRp: 1_463_000,
        wipAssetRp: 5_870_664,
        fgAssetRp: 1_240_536,
        netShippedCogsRp: 651_918,
        readyRollCount: 2,
        readyYards: 290,
        valuedFabricRollCount: 3,
        valuedFabricYards: 410,
        inventoryCount: 5,
        cutPcs: 150,
        preQcPcs: 87,
        transitPcs: 28,
        rejectPcs: 0,
        fgTotalPcs: 23,
        fgGradeA: 23,
        fgGradeB: 0,
        shippedPcs: 12,
        unitBalanced: true,
        onNavigateTab: () => undefined,
      }),
    );
    expect(bannerHtml).toContain('<h1');
    expect(bannerHtml).not.toContain('Hitungan Potong Cocok');
    expect(bannerHtml).not.toContain('Selisih Hitungan Potong');
    expect(bannerHtml).not.toContain('Valuasi Real-Time');
    expect(bannerHtml).not.toContain('Unit Seimbang 100%');
    expect(bannerHtml).not.toContain('text-slate-200');

    const unbalancedBannerHtml = renderToStaticMarkup(
      React.createElement(ExecutiveAssetBanner, {
        companyName: 'Alora Garment',
        currentUser: owner,
        allowedTabs: ['dashboard', 'laporan_valuasi'],
        totalFactoryAssetRp: 18_074_200,
        fabricAssetRp: 9_500_000,
        accAssetRp: 1_463_000,
        wipAssetRp: 5_870_664,
        fgAssetRp: 1_240_536,
        netShippedCogsRp: 651_918,
        readyRollCount: 2,
        readyYards: 290,
        inventoryCount: 5,
        cutPcs: 150,
        preQcPcs: 85,
        transitPcs: 28,
        rejectPcs: 0,
        fgTotalPcs: 23,
        fgGradeA: 23,
        fgGradeB: 0,
        shippedPcs: 12,
        unitBalanced: false,
        onNavigateTab: () => undefined,
      }),
    );
    expect(unbalancedBannerHtml).toContain('Selisih Hitungan Potong');
    expect(unbalancedBannerHtml).toContain('Periksa Rekonsiliasi');

    const blank = createBlankAloraState(ringkas.companySettings, ringkas.users);
    const blankReport = calculateFactoryValuation({
      models: blank.models, motifs: blank.fabricMotifs, rolls: blank.fabricRolls,
      suratJalanReturs: blank.suratJalanReturs, spks: blank.spks, spkMotifs: blank.spkMotifs,
      qcInspections: blank.qcInspections, fgBatches: blank.fgBatches, outboundLogs: blank.outboundLogs,
      customerReturns: blank.customerReturns, inventoryItems: blank.inventoryItems,
      inventoryTransactions: blank.inventoryTransactions, pieceRateLedger: blank.pieceRateLedger,
      wasteLogs: blank.wasteLogs,
    });
    const blankHome = buildRoleWorkspaceHome({
      viewer: owner,
      allowedTabs: ['dashboard', 'perencanaan_spk', 'gudang_kain', 'produksi_cutting_jahit', 'gudang_jadi', 'aksesoris_sparepart', 'laporan_valuasi', 'payroll_borongan'],
      enablePayrollModule: true,
      valuationReport: blankReport,
      fabricRolls: blank.fabricRolls,
      suratJalanReturs: blank.suratJalanReturs,
      spks: blank.spks,
      spkMotifs: blank.spkMotifs,
      models: blank.models,
      sewingAssignments: blank.sewingAssignments,
      buttoningAssignments: blank.buttoningAssignments,
      qcInspections: blank.qcInspections,
      steamEntries: blank.steamEntries,
      fgBatches: blank.fgBatches,
      fgUnits: blank.fgUnits,
      customerReturns: blank.customerReturns,
      inventoryItems: blank.inventoryItems,
      minStockAlerts: [],
      pieceRateLedger: blank.pieceRateLedger,
    });
    expect(blankHome.cards.some((c) => c.metricBadge === 'Belum Ada Data')).toBe(true);

    const homeHtml = renderToStaticMarkup(
      React.createElement(RoleWorkspaceHomeSection, {
        model: blankHome,
        showHeroBanner: false,
        unitBalanced: true,
        onNavigateTab: () => undefined,
      }),
    );
    expect(homeHtml).not.toContain('Alur Unit Seimbang');
    expect(homeHtml).not.toContain('Bukti Rekonsiliasi Zero-Drift');
    expect(homeHtml).toContain('Rekonsiliasi Nilai Persediaan');
    expect(appShellSrc).toContain('Data Server Tersambung');
    expect(appShellSrc).not.toContain('Buku Besar Bersama Supabase Terhubung');
  });

  it('4. verifies LottieLight, 320px CSS media rule, single reduced-motion/print blocks, AppErrorBoundary & clean deps', async () => {
    expect(splashSrc).toContain('LottieLight');
    expect(splashSrc).toContain('text-[#E6DEC8]/75');

    const loadNode = async <T,>(specifier: string): Promise<T> =>
      (await import(/* @vite-ignore */ specifier)) as T;
    const fsMod = await loadNode<{ readFileSync(p: string, enc: 'utf8'): string }>('node:fs');
    const urlMod = await loadNode<{ fileURLToPath(u: URL): string }>('node:url');
    const cssSrc = fsMod.readFileSync(
      urlMod.fileURLToPath(new URL('../../index.css', import.meta.url)),
      'utf8',
    );
    expect(cssSrc).toContain('@media (max-width: 359px)');
    expect((cssSrc.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)/g) ?? []).length).toBe(1);
    expect((cssSrc.match(/@media\s+print\b/g) ?? []).length).toBe(1);

    const pkg = JSON.parse(pkgRaw) as { dependencies?: Record<string, string> };
    expect(pkg.dependencies?.zod).toBeUndefined();
    expect(pkg.dependencies?.['react-to-print']).toBeUndefined();

    const okHtml = renderToStaticMarkup(
      React.createElement(AppErrorBoundary, {
        scope: 'module',
        children: React.createElement('div', null, 'Konten Aman'),
      }),
    );
    expect(okHtml).toContain('Konten Aman');
    expect(AppErrorBoundary.getDerivedStateFromError()).toEqual({ hasError: true });
  });

  it('5. preserves exact Ringkas & Kaya Selisih Rp 0 baselines', () => {
    for (const [state, expectedRp, expectedCut] of [
      [createInitialAloraState(), 18_074_200, 150],
      [createRichDemoAloraState(), RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS],
    ] as const) {
      const report = calculateFactoryValuation({
        models: state.models, motifs: state.fabricMotifs, rolls: state.fabricRolls,
        suratJalanReturs: state.suratJalanReturs, spks: state.spks, spkMotifs: state.spkMotifs,
        qcInspections: state.qcInspections, fgBatches: state.fgBatches, outboundLogs: state.outboundLogs,
        customerReturns: state.customerReturns, inventoryItems: state.inventoryItems,
        inventoryTransactions: state.inventoryTransactions, pieceRateLedger: state.pieceRateLedger,
        wasteLogs: state.wasteLogs,
      });
      const buckets = getReconciledAssetDisplayBuckets(report);
      expect(buckets.totalFactoryAssetRp).toBe(expectedRp);
      expect(report.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(expectedCut);
      expect(Math.abs(report.conservationDriftExactRp)).toBe(0);
    }
  });
});
