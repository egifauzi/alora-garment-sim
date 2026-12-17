import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { ExecutiveAssetBanner } from '../../features/dashboard/ExecutiveAssetBanner';
import { MinStockAlertPanel } from '../../features/dashboard/MinStockAlertPanel';
import { OperationalInsightsStrip } from '../../features/dashboard/OperationalInsightsStrip';
import { classifyChannel, PeriodAnalyticsTab } from '../../features/finance-hpp/PeriodAnalyticsTab';
import { ZeroDriftAssetTab } from '../../features/finance-hpp/ZeroDriftAssetTab';
import { applyFlagDefectiveRollWithPause } from '../../store/gelarDefectActions';
import {
  applyAssignButtoning,
  applyAssignSewingWork,
  applySaveCuttingBreakdown,
  applyTransferSewingWork,
  applyWasteAndPermakHelpers,
} from '../../store/spkAndSewingActions';
import { isCuttingMotifRowLocked } from '../../features/produksi-wip/cuttingMatrixHelpers';
import { getRemainingButtoningQuota } from '../quotaGuards';
import { buildRoleWorkspaceHome } from '../roleWorkspaceBlueprint';
import {
  computePerMotifReadyForSteamPcs,
  computeSpkActiveWipPcs,
  isRollAwaitingReturPickup,
  isRollAwaitingSjRetur,
  isRollPendingWarehouseScanIn,
  isRollUsableForSpk,
} from '../spkRollAndQuarantineMetrics';
import { deriveSpkStatus } from '../spkStatusDerivation';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

describe('Batch 5 — Floor Quotas, SPK Reject Completion, Unified Badges, Dynamic Hero & Period Analytics', () => {
  it('1. unifies usable SPK roll, Rak Retur awaiting SJ & per-motif steam remainder helpers', () => {
    const kaya = createRichDemoAloraState();
    const awaitingPickup = kaya.fabricRolls.filter(isRollAwaitingReturPickup);
    const awaitingSj = kaya.fabricRolls.filter(isRollAwaitingSjRetur);
    const pendingIn = kaya.fabricRolls.filter(isRollPendingWarehouseScanIn);
    expect(awaitingPickup.length).toBe(1);
    expect(awaitingSj.length).toBe(2);
    expect(pendingIn.length).toBe(9);
    expect(isRollUsableForSpk({ status: 'karantina_retur', yardUsedInSpk: 0 })).toBe(false);
    expect(isRollUsableForSpk({ status: 'karantina_retur', yardUsedInSpk: 30 })).toBe(true);
    expect(isRollUsableForSpk({ status: 'issued_to_cutting', yardUsedInSpk: 0 })).toBe(true);

    // Per-motif steam remainder never nets negative motif B against positive motif A
    const readySteam = computePerMotifReadyForSteamPcs(
      [{ id: 'm1' }, { id: 'm2' }],
      [
        { spkMotifId: 'm1', passedGradeAPcs: 10 },
        { spkMotifId: 'm2', passedGradeAPcs: 2 },
      ],
      [
        { spkMotifId: 'm1', steamedGradeAPcs: 4 },
        { spkMotifId: 'm2', steamedGradeAPcs: 5 },
      ],
    );
    expect(readySteam).toBe(6);
  });

  it('2. deducts unbuttoned rejectTailorPcs from buttoning quota & allows SPK with Reject to complete', () => {
    const state = createInitialAloraState();
    const sm = state.spkMotifs[0];
    const spk = state.spks.find((s) => s.id === sm.spkId)!;
    const sewn = [{ id: 'sa-t', spkId: spk.id, spkMotifId: sm.id, workerId: 'w1', assignedPcs: 6, returnedUnsewnPcs: 0, assignedAt: '2026-12-10T01:00:00Z' }];
    const buttoned = [{ id: 'ba-t', spkId: spk.id, spkMotifId: sm.id, sewingAssignmentId: 'sa-t', mode: 'combined' as const, lubangWorkerId: 'b1', pasangWorkerId: 'b1', qtyPcs: 3, titikKancing: spk.titikKancing, createdAt: '2026-12-10T02:00:00Z' }];
    const qcs = [
      {
        id: 'qc-1', spkId: spk.id, spkMotifId: sm.id, sewingAssignmentId: 'sa-t', buttoningAssignmentId: 'ba-t',
        passedGradeAPcs: 2, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
        gradeBKainPcs: 0, gradeBJahitPcs: 1, rejectTailorPcs: 1, inspectedAt: '2026-12-10T03:00:00Z',
      },
      {
        id: 'qc-2', spkId: spk.id, spkMotifId: sm.id, sewingAssignmentId: 'sa-t',
        passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
        gradeBKainPcs: 0, gradeBJahitPcs: 1, rejectTailorPcs: 0, inspectedAt: '2026-12-10T04:00:00Z',
      },
    ];
    // 6 sewn, 3 buttoned, 1 unbuttoned Grade B + 1 unbuttoned Reject -> only 1 unfinalized garment left
    const rem = getRemainingButtoningQuota({
      spkMotifId: sm.id, sewingAssignments: sewn, buttoningAssignments: buttoned, qcInspections: qcs,
    });
    expect(rem).toBe(1);

    // SPK with 10 cut, 8 Grade A scanned in_stock, 1 Grade B scanned in_stock, 1 Reject -> completed!
    expect(computeSpkActiveWipPcs(10, 8, 1, 1)).toBe(0);
    const derived = deriveSpkStatus(
      { ...spk, status: 'in_progress' },
      [{ ...sm, totalCutPcs: 10 }],
      [],
      [
        {
          id: 'fg-a', spkId: spk.id, spkMotifId: sm.id, batchQr: 'ALR-B-90001', grade: 'A',
          trackingMode: 'batch', sizeLabel: 'MIX', initialPcs: 8, inStockPcs: 8, shippedPcs: 0,
          rackLocation: 'FG-A1', status: 'in_stock', createdAt: '2026-12-10T05:00:00Z',
        },
        {
          id: 'fg-b', spkId: spk.id, spkMotifId: sm.id, batchQr: 'ALR-B-90002', grade: 'B',
          trackingMode: 'batch', sizeLabel: 'MIX', initialPcs: 1, inStockPcs: 1, shippedPcs: 0,
          rackLocation: 'FG-GRADE-B', status: 'in_stock', createdAt: '2026-12-10T05:00:00Z',
        },
      ],
      [],
      [{
        id: 'qc-done', spkId: spk.id, spkMotifId: sm.id, sewingAssignmentId: 'sa-t',
        passedGradeAPcs: 8, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
        gradeBKainPcs: 0, gradeBJahitPcs: 1, rejectTailorPcs: 1, inspectedAt: '2026-12-10T04:00:00Z',
      }],
      [{
        id: 'stm-1', spkId: spk.id, spkMotifId: sm.id, steamedGradeAPcs: 8, handedToFg: true,
        steamedAt: '2026-12-10T04:30:00Z',
      }],
    );
    expect(derived).toBe('completed');
  });

  it('3. locks completed SPK cutting, blocks 0-roll runtime cutting & blocks sole-roll fabric wipeout', () => {
    const kaya = createRichDemoAloraState();
    const prod = kaya.users.find((u) => u.role === 'admin_produksi')!;
    const completedSpk = kaya.spks.find((s) => s.status === 'completed')!;
    const completedSm = kaya.spkMotifs.find((sm) => sm.spkId === completedSpk.id)!;

    const editCompleted = applySaveCuttingBreakdown(
      kaya, prod,
      { spkMotifId: completedSm.id, sizeCutBreakdown: { ALL: 0, S: 5, M: 5, L: 5, XL: 5 } },
      { enforceRuntimeGuards: true },
    );
    expect(editCompleted.ok).toBe(false);

    // Flagging 100% return on sole roll of an already-cut motif is rejected (NEW-14)
    const cutSm = kaya.spkMotifs.find((sm) => {
      if (sm.totalCutPcs <= 0) return false;
      const rolls = kaya.fabricRolls.filter((r) => r.spkId === sm.spkId && r.motifId === sm.motifId && isRollUsableForSpk(r));
      return rolls.length === 1;
    });
    if (cutSm) {
      const soleRoll = kaya.fabricRolls.find((r) => r.spkId === cutSm.spkId && r.motifId === cutSm.motifId && isRollUsableForSpk(r))!;
      const wipeoutRes = applyFlagDefectiveRollWithPause(kaya, prod, {
        qrCode: soleRoll.qrCode, yardReturned: soleRoll.yardInitial, defectReason: 'Uji wipeout',
      });
      expect(wipeoutRes.ok).toBe(false);
    }
  });

  it('4. renders dynamic Production hero, non-zero-deficit MinStockAlert, PeriodAnalytics & drift warning copy', () => {
    const state = createInitialAloraState();
    const prod = state.users.find((u) => u.role === 'admin_produksi')!;
    const finUser = state.users.find((u) => u.role === 'admin_finance')!;
    const report = calculateFactoryValuation({
      models: state.models, motifs: state.fabricMotifs, rolls: state.fabricRolls,
      suratJalanReturs: state.suratJalanReturs, spks: state.spks, spkMotifs: state.spkMotifs,
      qcInspections: state.qcInspections, fgBatches: state.fgBatches, outboundLogs: state.outboundLogs,
      customerReturns: state.customerReturns, inventoryItems: state.inventoryItems,
      inventoryTransactions: state.inventoryTransactions, pieceRateLedger: state.pieceRateLedger,
      wasteLogs: state.wasteLogs,
    });
    // Zero rolls at cutting, active sewing queue -> hero routes to Jahit & Kancing (not hardcoded Cutting!)
    const homeNoCutting = buildRoleWorkspaceHome({
      viewer: prod,
      allowedTabs: ['dashboard', 'produksi_cutting_jahit'],
      enablePayrollModule: true,
      spks: state.spks,
      spkMotifs: state.spkMotifs,
      fabricRolls: state.fabricRolls.map((r) => (r.status === 'issued_to_cutting' ? { ...r, status: 'consumed_in_spk' } : r)),
      sewingAssignments: state.sewingAssignments,
      buttoningAssignments: state.buttoningAssignments,
      qcInspections: state.qcInspections,
      steamEntries: state.steamEntries,
      fgBatches: state.fgBatches,
      fgUnits: state.fgUnits,
      customerReturns: state.customerReturns,
      minStockAlerts: [],
      inventoryItems: state.inventoryItems,
      models: state.models,
      suratJalanReturs: state.suratJalanReturs,
      pieceRateLedger: state.pieceRateLedger,
      valuationReport: report,
    });
    expect(homeNoCutting.heroPrimaryAction?.targetIntent?.subTab).not.toBe('cutting');

    const zeroDeficitHtml = renderToStaticMarkup(
      React.createElement(MinStockAlertPanel, {
        alerts: [{ id: 'a1', source: 'aksesoris', code: 'ACC-1', name: 'Kancing Uji', currentQty: 100, minQty: 100, unit: 'pcs', deficitQty: 0 }],
        allowedTabs: ['aksesoris_sparepart'],
        onNavigateTab: () => undefined,
      }),
    );
    expect(zeroDeficitHtml).toContain('Tepat batas min');
    expect(zeroDeficitHtml).not.toContain('-0 pcs');

    const insights5 = Array.from({ length: 5 }, (_, idx) => ({
      id: `i-${idx}`, severity: 'warning' as const, category: 'Gudang', title: `Item ${idx}`,
      metricBadge: '1', detail: 'Detail', actionLabel: 'Buka', targetTab: 'gudang_kain' as const, isFinancial: false,
    }));
    const stripHtml = renderToStaticMarkup(
      React.createElement(OperationalInsightsStrip, { insights: insights5, onNavigateTab: () => undefined }),
    );
    expect(stripHtml).toContain('Lihat 1 pengingat lainnya');

    const driftedHtml = renderToStaticMarkup(
      React.createElement(ZeroDriftAssetTab, {
        report: { ...report, conservationDriftExactRp: 12_500 },
        fabricRolls: state.fabricRolls, fabricMotifs: state.fabricMotifs,
        fabricTypes: state.fabricTypes, suratJalanReturs: state.suratJalanReturs,
        inventoryItems: state.inventoryItems, wasteLogs: state.wasteLogs,
        currentUser: finUser,
        onSettleRollPrice: () => ({ ok: true, message: '' }),
        onCorrectRollPrice: () => ({ ok: true, message: '' }),
        onSetInventoryItemPrice: () => ({ ok: true, message: '' }),
        onFeedback: () => undefined,
      }),
    );
    expect(driftedHtml).toContain('selisih rekonsiliasi');
    expect(driftedHtml).not.toContain('tercatat seimbang');

    expect(classifyChannel('Agen/Reseller')).toBe('Agen & Reseller');
    expect(classifyChannel('Live Sample')).toBe('Live Sample');
    expect(classifyChannel('Shopee & TikTok')).toBe('Marketplace Gabungan');

    const analyticsHtml = renderToStaticMarkup(
      React.createElement(PeriodAnalyticsTab, {
        spks: state.spks, spkMotifs: state.spkMotifs, models: state.models,
        fabricMotifs: state.fabricMotifs, outboundLogs: state.outboundLogs,
        wasteLogs: state.wasteLogs, currentUser: finUser, getValuationByPeriod: () => report,
      }),
    );
    expect(analyticsHtml).toContain('HPP Bersih (Pasca Penjualan Majun)');

    const finBannerHtml = renderToStaticMarkup(
      React.createElement(ExecutiveAssetBanner, {
        companyName: 'Alora Garment', currentUser: finUser,
        allowedTabs: ['dashboard', 'gudang_kain', 'laporan_valuasi', 'payroll_borongan'],
        totalFactoryAssetRp: 18_074_200, fabricAssetRp: 9_000_000, accAssetRp: 1_000_000,
        wipAssetRp: 4_000_000, fgAssetRp: 4_074_200, netShippedCogsRp: 500_000,
        readyRollCount: 2, readyYards: 200, valuedFabricRollCount: 4, valuedFabricYards: 400,
        inventoryCount: 5, cutPcs: 150, preQcPcs: 80, transitPcs: 20, rejectPcs: 5,
        fgTotalPcs: 35, fgGradeA: 30, fgGradeB: 5, shippedPcs: 10, unitBalanced: true,
        onNavigateTab: () => undefined,
      }),
    );
    expect(finBannerHtml).toContain('5 reject');
    expect((finBannerHtml.match(/alora-glass-dark-interactive/g) ?? []).length).toBe(4);
  });

  it('5. preserves exact Ringkas & Kaya Selisih Rp 0 conservation baselines', () => {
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

  it('6. enforces store guards on completed/cancelled SPKs and per-motif cutting lock on ditunda_kain_cacat', () => {
    const state = createRichDemoAloraState();
    const prodUser = state.users.find((u) => u.role === 'admin_produksi')!;
    const completedSpk = state.spks.find((s) => s.status === 'completed')!;
    const completedSm = state.spkMotifs.find((sm) => sm.spkId === completedSpk.id)!;
    const tailor = state.workers.find((w) => w.isActive && w.workerType === 'penjahit_internal')!;
    const btnOp = state.workers.find((w) => w.isActive && w.workerType === 'operator_kancing')!;
    expect(applyAssignSewingWork(state, prodUser, { spkMotifId: completedSm.id, workerId: tailor.id, assignedPcs: 1 }).ok).toBe(false);
    expect(applyAssignButtoning(state, prodUser, { spkMotifId: completedSm.id, mode: 'combined', lubangWorkerId: btnOp.id, pasangWorkerId: btnOp.id, qtyPcs: 1 }).ok).toBe(false);
    const completedSew = state.sewingAssignments.find((sa) => sa.spkId === completedSpk.id);
    const otherTailor = state.workers.find((w) => w.isActive && w.workerType === 'penjahit_internal' && w.id !== completedSew?.workerId)!;
    if (completedSew) {
      expect(applyTransferSewingWork(state, prodUser, { sourceAssignmentId: completedSew.id, targetWorkerId: otherTailor.id, transferPcs: 1 }).ok).toBe(false);
    }
    const cancelledState = { ...state, spks: state.spks.map((s) => (s.id === completedSpk.id ? { ...s, status: 'cancelled' as const } : s)) };
    expect(applyWasteAndPermakHelpers(cancelledState, prodUser, { kind: 'permak', motifId: completedSm.motifId, spkId: completedSpk.id, meters: 1 }).ok).toBe(false);
    expect(applyWasteAndPermakHelpers(cancelledState, prodUser, { kind: 'waste_add', spkId: completedSpk.id, weightKg: 2 }).ok).toBe(false);
    expect(applyWasteAndPermakHelpers(state, prodUser, { kind: 'waste_add', weightKg: Number.NaN }).ok).toBe(false);

    const pausedSpk = { ...completedSpk, status: 'ditunda_kain_cacat' as const };
    const motifWithUsable = state.fabricRolls.find((r) => r.spkId === completedSpk.id && isRollUsableForSpk(r))?.motifId;
    expect(isCuttingMotifRowLocked(pausedSpk, 'mtf-without-rolls', state.fabricRolls)).toBe(true);
    if (motifWithUsable) {
      expect(isCuttingMotifRowLocked(pausedSpk, motifWithUsable, state.fabricRolls)).toBe(false);
    }
  });
});
