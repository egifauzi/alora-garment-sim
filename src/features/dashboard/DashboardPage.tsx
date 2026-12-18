import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildOperationalInsights,
  filterNonDuplicateDashboardInsights,
} from '../../domain/operationalInsights';
import {
  buildRoleWorkspaceHome, buildWarehouseSpkMonitorRows, filterMinStockAlertsForViewer,
} from '../../domain/roleWorkspaceBlueprint';
import {
  isRollAwaitingReturPickup,
  isRollAwaitingSjRetur,
} from '../../domain/spkRollAndQuarantineMetrics';
import { getReconciledAssetDisplayBuckets } from '../../domain/valuationEngine';
import { useAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled } from '../../types';
import { canViewFinancials, getEffectiveAllowedTabs, hasRoleCapability } from '../../utils/formatters';
import { ExecutiveAssetBanner } from './ExecutiveAssetBanner';
import { OperationalInsightsStrip } from './OperationalInsightsStrip';
import { ProductionFlowInfographic } from './ProductionFlowInfographic';
import { RoleWorkspaceHomeSection } from './RoleWorkspaceHomeSection';
import { SpkPipelineAndAuditPanel } from './SpkPipelineAndAuditPanel';
import { performSmartAnchorScroll, useSmartSectionJump } from '../../hooks/useSmartSectionJump';
import { WarehouseInventoryDirectoryPanel, type WarehouseDirectoryJumpRequest } from './WarehouseInventoryDirectoryPanel';
import { WarehouseSpkMonitorPanel } from './WarehouseSpkMonitorPanel';
import { resolveDirectoryIntent } from './warehouseDirectoryNavIntent';

export const DashboardPage: React.FC = () => {
  const {
    currentUser, companySettings, models, workers, fabricMotifs, fabricRolls, suratJalanReturs,
    spks, spkMotifs, sewingAssignments, buttoningAssignments, qcInspections, steamEntries,
    fgBatches, fgUnits, customerReturns, outboundLogs, inventoryItems, pieceRateLedger,
    auditLogs, minStockAlerts, valuationReport, warehouseTransfers, navigateToTab,
    navIntent, clearNavIntent,
  } = useAloraStore();

  const showFinancials = canViewFinancials(currentUser);
  const allowedTabs = useMemo(
    () => getEffectiveAllowedTabs(currentUser, companySettings.enablePayrollModule),
    [currentUser, companySettings.enablePayrollModule]
  );

  const stats = useMemo(() => {
    const readyRolls = fabricRolls.filter((r) => r.status === 'in_stock');
    const valuedFabricRolls = fabricRolls.filter(
      (r) =>
        r.status === 'in_stock' ||
        r.status === 'pending_scan_in' ||
        r.status === 'menunggu_kembali_rak' ||
        r.status === 'ditahan_meja_gelar' ||
        r.status === 'in_transit_warehouse'
    );
    const quarantineRolls = fabricRolls.filter(isRollAwaitingSjRetur);
    const activeSpkCount = spks.filter(
      (s) => s.status !== 'completed' && s.status !== 'cancelled'
    ).length;

    let cutPcs = 0;
    let preQcPcs = 0;
    let transitSteamPcs = 0;
    let readyFgPcs = 0;
    let shippedPcs = 0;
    let totalRejectPcs = 0;
    for (const mb of valuationReport.motifBreakdowns) {
      cutPcs += mb.cutPcs;
      preQcPcs += mb.preQcPcs;
      transitSteamPcs +=
        mb.transitGradeAPcs + mb.transitGradeBPcs + mb.returnPendingQcPcs;
      readyFgPcs += mb.fgReadyGradeAPcs + mb.fgReadyGradeBPcs;
      shippedPcs += mb.netShippedGradeAPcs + mb.netShippedGradeBPcs;
      totalRejectPcs += mb.rejectTailorPcs ?? 0;
    }

    const readyBatches = fgBatches.filter(
      (b) => b.status === 'in_stock' || b.status === 'in_transit_warehouse'
    );
    const fgGradeA = readyBatches.filter((b) => b.grade === 'A').reduce((s, b) => s + b.inStockPcs, 0);
    const fgGradeB = readyBatches.filter((b) => b.grade === 'B').reduce((s, b) => s + b.inStockPcs, 0);

    return {
      readyRollCount: readyRolls.length,
      readyYards: readyRolls.reduce((s, r) => s + r.yardInitial, 0),
      valuedFabricRollCount: valuedFabricRolls.length,
      valuedFabricYards: valuedFabricRolls.reduce((s, r) => s + r.yardInitial, 0),
      pendingScanRolls: fabricRolls.filter((r) => r.status === 'pending_scan_in').length,
      pendingReturnRackRolls: fabricRolls.filter((r) => r.status === 'menunggu_kembali_rak').length,
      heldProductionRolls: fabricRolls.filter((r) => r.status === 'ditahan_meja_gelar').length,
      quarantineRollCount: quarantineRolls.length,
      quarantineYards: quarantineRolls.reduce((s, r) => s + r.yardReturned, 0),
      pickupReturRollCount: fabricRolls.filter(isRollAwaitingReturPickup).length,
      activeSpkCount,
      cutPcs,
      preQcPcs,
      transitPcs: transitSteamPcs,
      totalRejectPcs,
      wipTotalPcs: preQcPcs + transitSteamPcs,
      fgTotalPcs: fgGradeA + fgGradeB,
      fgGradeA,
      fgGradeB,
      shippedPcs,
      unitBalanced: cutPcs === preQcPcs + transitSteamPcs + readyFgPcs + shippedPcs + totalRejectPcs,
    };
  }, [fabricRolls, spks, valuationReport.motifBreakdowns, fgBatches, qcInspections]);

  const multiWh = isMultiWarehouseEnabled(companySettings);
  const insights = useMemo(
    () =>
      buildOperationalInsights({
        viewer: currentUser, allowedTabs, fabricRolls, spks, spkMotifs, models, workers,
        sewingAssignments, buttoningAssignments, qcInspections, steamEntries,
        fgBatches, fgUnits, minStockAlerts, pieceRateLedger,
        warehouseTransfers: multiWh ? warehouseTransfers : [],
        enablePayrollModule: companySettings.enablePayrollModule,
      }),
    [
      currentUser, allowedTabs, fabricRolls, spks, spkMotifs, models, workers,
      sewingAssignments, buttoningAssignments, qcInspections, steamEntries,
      fgBatches, fgUnits, minStockAlerts, pieceRateLedger, warehouseTransfers, multiWh,
      companySettings.enablePayrollModule,
    ]
  );

  const displayBuckets = useMemo(
    () => getReconciledAssetDisplayBuckets(valuationReport),
    [valuationReport]
  );

  const isWarehouseOperator = hasRoleCapability(currentUser, 'admin_gudang');
  const canSeeMinStockPanel =
    allowedTabs.includes('gudang_kain') || allowedTabs.includes('aksesoris_sparepart');

  const scopedAlerts = useMemo(
    () => filterMinStockAlertsForViewer(minStockAlerts, allowedTabs),
    [minStockAlerts, allowedTabs]
  );

  const scopedLowStockIds = useMemo(
    () =>
      new Set(
        scopedAlerts.map((a) =>
          a.id.startsWith('alt-kain-')
            ? `dir-kain-${a.id.slice('alt-kain-'.length)}`
            : a.id.startsWith('alt-inv-')
              ? `dir-acc-${a.id.slice('alt-inv-'.length)}`
              : a.id
        )
      ),
    [scopedAlerts]
  );

  const roleHome = useMemo(
    () =>
      buildRoleWorkspaceHome({
        viewer: currentUser, allowedTabs, enablePayrollModule: companySettings.enablePayrollModule,
        fabricRolls, suratJalanReturs, spks, spkMotifs, models,
        sewingAssignments, buttoningAssignments, qcInspections, steamEntries,
        fgBatches, fgUnits, customerReturns, inventoryItems,
        minStockAlerts: scopedAlerts, pieceRateLedger, valuationReport,
      }),
    [
      currentUser, allowedTabs, companySettings.enablePayrollModule, fabricRolls,
      suratJalanReturs, spks, spkMotifs, models, sewingAssignments, buttoningAssignments,
      qcInspections, steamEntries, fgBatches, fgUnits, customerReturns, inventoryItems,
      scopedAlerts, pieceRateLedger, valuationReport,
    ]
  );

  const dashboardInsights = useMemo(
    () => filterNonDuplicateDashboardInsights(insights, roleHome),
    [insights, roleHome]
  );

  const warehouseSpkRows = useMemo(
    () =>
      isWarehouseOperator
        ? buildWarehouseSpkMonitorRows({ spks, spkMotifs, models, fabricMotifs, fabricRolls, fgBatches, fgUnits })
        : [],
    [isWarehouseOperator, spks, spkMotifs, models, fabricMotifs, fabricRolls, fgBatches, fgUnits]
  );

  const spkMonitorRef = useRef<HTMLElement | null>(null);
  const directorySectionRef = useRef<HTMLElement | null>(null);
  const [directoryJumpReq, setDirectoryJumpReq] = useState<WarehouseDirectoryJumpRequest | null>(null);
  const triggerDirectoryJump = useSmartSectionJump(directorySectionRef);
  useEffect(() => {
    const resolved = resolveDirectoryIntent(navIntent);
    if (!resolved) return;
    setDirectoryJumpReq((prev) => ({ seq: (prev?.seq ?? 0) + 1, ...resolved }));
    triggerDirectoryJump();
    clearNavIntent();
  }, [navIntent, triggerDirectoryJump, clearNavIntent]);

  const handleJumpToSpkMonitor = useCallback(() => {
    const el = spkMonitorRef.current;
    if (!el) return;
    performSmartAnchorScroll(el);
    el.focus({ preventScroll: true });
  }, []);

  const criticalMetricCount = scopedAlerts.length;
  const criticalMetricJump = () => {
    const canKain = allowedTabs.includes('gudang_kain');
    const canAcc = allowedTabs.includes('aksesoris_sparepart');
    const targetCat =
      canSeeMinStockPanel && canKain && !canAcc
        ? 'kain'
        : canSeeMinStockPanel && canAcc && !canKain
          ? 'aksesoris'
          : 'all';
    setDirectoryJumpReq((prev) => ({
      seq: (prev?.seq ?? 0) + 1,
      category: targetCat,
      stockStatus: criticalMetricCount > 0 ? 'minimum' : 'all',
    }));
    triggerDirectoryJump();
  };

  return (
    <div className="min-w-0 space-y-6">
      {showFinancials && (
        <ExecutiveAssetBanner
          companyName={companySettings.companyName}
          currentUser={currentUser}
          allowedTabs={allowedTabs}
          totalFactoryAssetRp={displayBuckets.totalFactoryAssetRp}
          fabricAssetRp={displayBuckets.fabricAssetRp}
          accAssetRp={displayBuckets.accAssetRp}
          wipAssetRp={displayBuckets.wipAssetRp}
          fgAssetRp={displayBuckets.fgAssetRp}
          netShippedCogsRp={displayBuckets.shippedCogsRp}
          readyRollCount={stats.readyRollCount}
          readyYards={stats.readyYards}
          valuedFabricRollCount={stats.valuedFabricRollCount}
          valuedFabricYards={stats.valuedFabricYards}
          inventoryCount={inventoryItems.length}
          cutPcs={stats.cutPcs}
          preQcPcs={stats.preQcPcs}
          transitPcs={stats.transitPcs}
          rejectPcs={stats.totalRejectPcs}
          fgTotalPcs={stats.fgTotalPcs}
          fgGradeA={stats.fgGradeA}
          fgGradeB={stats.fgGradeB}
          shippedPcs={stats.shippedPcs}
          unitBalanced={stats.unitBalanced}
          onNavigateTab={navigateToTab}
        />
      )}

      <RoleWorkspaceHomeSection
        model={roleHome}
        viewerRole={currentUser?.role}
        showHeroBanner={!showFinancials}
        unitBalanced={stats.unitBalanced}
        spkMonitorQuickJump={
          isWarehouseOperator
            ? {
                spkCount: warehouseSpkRows.length,
                targetId: 'warehouse-spk-monitor',
                onJump: handleJumpToSpkMonitor,
              }
            : undefined
        }
        onNavigateTab={navigateToTab}
      />

      {isWarehouseOperator && (
        <WarehouseSpkMonitorPanel
          rows={warehouseSpkRows}
          spkMotifs={spkMotifs}
          fabricMotifs={fabricMotifs}
          sectionRef={spkMonitorRef}
          onNavigateTab={navigateToTab}
        />
      )}

      <OperationalInsightsStrip insights={dashboardInsights} onNavigateTab={navigateToTab} />

      <ProductionFlowInfographic
        readyRollCount={stats.readyRollCount}
        readyYards={stats.readyYards}
        pendingScanRolls={stats.pendingScanRolls}
        pendingReturnRackRolls={stats.pendingReturnRackRolls}
        heldProductionRolls={stats.heldProductionRolls}
        quarantineRollCount={stats.quarantineRollCount}
        pickupReturRollCount={stats.pickupReturRollCount}
        cutPcs={stats.cutPcs}
        activeSpkCount={stats.activeSpkCount}
        preQcPcs={stats.preQcPcs}
        transitPcs={stats.transitPcs}
        rejectPcs={stats.totalRejectPcs}
        fgTotalPcs={stats.fgTotalPcs}
        fgGradeA={stats.fgGradeA}
        fgGradeB={stats.fgGradeB}
        shippedPcs={stats.shippedPcs}
        allowedTabs={allowedTabs}
        criticalStockCount={criticalMetricCount}
        onCriticalStockJump={criticalMetricJump}
        onNavigateTab={navigateToTab}
      />

      <WarehouseInventoryDirectoryPanel
        sectionRef={directorySectionRef}
        jumpRequest={directoryJumpReq}
        allowedTabs={allowedTabs}
        scopedLowStockIds={scopedLowStockIds}
        onNavigateTab={navigateToTab}
      />

      <SpkPipelineAndAuditPanel
        spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs}
        fabricRolls={fabricRolls} sewingAssignments={sewingAssignments}
        buttoningAssignments={buttoningAssignments} qcInspections={qcInspections}
        fgBatches={fgBatches} outboundLogs={outboundLogs} auditLogs={auditLogs}
        showFinancials={showFinancials}
      />
    </div>
  );
};

export default DashboardPage;
