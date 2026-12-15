import React, { useCallback, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Boxes, ClipboardCheck, Layers, RotateCcw, Scissors } from 'lucide-react';
import { MetricCard } from '../../components/shared';
import { buildOperationalInsights } from '../../domain/operationalInsights';
import {
  buildRoleWorkspaceHome, buildWarehouseSpkMonitorRows, filterMinStockAlertsForViewer,
} from '../../domain/roleWorkspaceBlueprint';
import { isRollAwaitingSjRetur } from '../../domain/spkRollAndQuarantineMetrics';
import { getReconciledAssetDisplayBuckets } from '../../domain/valuationEngine';
import { useAloraStore } from '../../store/useAloraStore';
import { canViewFinancials, formatQty, getEffectiveAllowedTabs, hasRoleCapability } from '../../utils/formatters';
import { ExecutiveAssetBanner } from './ExecutiveAssetBanner';
import { OperationalInsightsStrip } from './OperationalInsightsStrip';
import { ProductionFlowInfographic } from './ProductionFlowInfographic';
import { RoleWorkspaceHomeSection } from './RoleWorkspaceHomeSection';
import { SpkPipelineAndAuditPanel } from './SpkPipelineAndAuditPanel';
import { performSmartAnchorScroll, useSmartSectionJump } from '../../hooks/useSmartSectionJump';
import { WarehouseInventoryDirectoryPanel, type WarehouseDirectoryJumpRequest } from './WarehouseInventoryDirectoryPanel';
import { WarehouseSpkMonitorPanel } from './WarehouseSpkMonitorPanel';

export const DashboardPage: React.FC = () => {
  const {
    currentUser, companySettings, models, workers, fabricMotifs, fabricRolls, suratJalanReturs,
    spks, spkMotifs, sewingAssignments, buttoningAssignments, qcInspections, steamEntries,
    fgBatches, fgUnits, customerReturns, outboundLogs, inventoryItems, pieceRateLedger,
    auditLogs, minStockAlerts, valuationReport, navigateToTab,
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
        r.status === 'ditahan_meja_gelar'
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

    const readyBatches = fgBatches.filter((b) => b.status === 'in_stock');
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

  const insights = useMemo(
    () =>
      buildOperationalInsights({
        viewer: currentUser, allowedTabs, fabricRolls, spks, spkMotifs, models, workers,
        sewingAssignments, buttoningAssignments, qcInspections, steamEntries,
        fgBatches, fgUnits, minStockAlerts, pieceRateLedger,
        enablePayrollModule: companySettings.enablePayrollModule,
      }),
    [
      currentUser, allowedTabs, fabricRolls, spks, spkMotifs, models, workers,
      sewingAssignments, buttoningAssignments, qcInspections, steamEntries,
      fgBatches, fgUnits, minStockAlerts, pieceRateLedger, companySettings.enablePayrollModule,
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

  const readyRollSublabel = useMemo(() => {
    const extras: string[] = [];
    if (stats.pendingScanRolls > 0) extras.push(`+${stats.pendingScanRolls} belum scan`);
    if (stats.pendingReturnRackRolls > 0) extras.push(`+${stats.pendingReturnRackRolls} tunggu rak`);
    if (stats.heldProductionRolls > 0) extras.push(`+${stats.heldProductionRolls} ditahan gelar`);
    return extras.length > 0
      ? `${formatQty(stats.readyYards, 'yd')} (${extras.join(' • ')})`
      : formatQty(stats.readyYards, 'yd');
  }, [stats.readyYards, stats.pendingScanRolls, stats.pendingReturnRackRolls, stats.heldProductionRolls]);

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

      <OperationalInsightsStrip insights={insights} onNavigateTab={navigateToTab} />

      <ProductionFlowInfographic
        readyRollCount={stats.readyRollCount}
        readyYards={stats.readyYards}
        pendingScanRolls={stats.pendingScanRolls}
        pendingReturnRackRolls={stats.pendingReturnRackRolls}
        heldProductionRolls={stats.heldProductionRolls}
        quarantineRollCount={stats.quarantineRollCount}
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
        onNavigateTab={navigateToTab}
      />

      <section className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 lg:gap-4">
        <MetricCard
          label="Roll Kain Ready"
          value={`${stats.readyRollCount} Roll`}
          sublabel={readyRollSublabel}
          accent="navy"
          icon={<Layers className="h-4 w-4" />}
          onClick={
            allowedTabs.includes('gudang_kain')
              ? () => navigateToTab('gudang_kain', { subTab: 'stok_masuk', focusSection: 'smart_subtab', statusFilter: 'in_stock' })
              : undefined
          }
        />
        <MetricCard
          label="Karantina Retur"
          value={`${stats.quarantineRollCount} Roll`}
          sublabel={`${formatQty(stats.quarantineYards, 'yd')} kain cacat`}
          accent={stats.quarantineRollCount > 0 ? 'danger' : 'neutral'}
          icon={<RotateCcw className="h-4 w-4" />}
          onClick={
            allowedTabs.includes('gudang_kain')
              ? () => navigateToTab('gudang_kain', { subTab: 'retur_supplier', focusSection: 'smart_subtab' })
              : undefined
          }
        />
        <MetricCard
          label="SPK Aktif"
          value={`${stats.activeSpkCount} SPK`}
          sublabel={`Total ${spks.length} seri produksi`}
          accent="navy"
          icon={<ClipboardCheck className="h-4 w-4" />}
          onClick={
            allowedTabs.includes('perencanaan_spk')
              ? () => navigateToTab('perencanaan_spk', { subTab: 'daftar_spk', focusSection: 'smart_subtab' })
              : undefined
          }
        />
        <MetricCard
          label="Pcs WIP Lantai"
          value={formatQty(stats.wipTotalPcs, 'pcs')}
          sublabel="Jahit, kancing, QC & uap"
          accent="gold"
          icon={<Scissors className="h-4 w-4" />}
          onClick={
            allowedTabs.includes('produksi_cutting_jahit')
              ? () => navigateToTab('produksi_cutting_jahit', { subTab: 'sewing_button', focusSection: 'smart_subtab' })
              : undefined
          }
        />
        <MetricCard
          label="Ready Gudang Jadi"
          value={formatQty(stats.fgTotalPcs, 'pcs')}
          sublabel={`Grade A: ${stats.fgGradeA} • B: ${stats.fgGradeB}`}
          accent="emerald"
          icon={<Boxes className="h-4 w-4" />}
          onClick={
            allowedTabs.includes('gudang_jadi')
              ? () => navigateToTab('gudang_jadi', { subTab: 'stok_ready', focusSection: 'smart_subtab' })
              : undefined
          }
        />
        <MetricCard
          label="Stok Kritis"
          value={`${criticalMetricCount} Item`}
          sublabel={
            criticalMetricCount > 0
              ? 'Perlu belanja ulang'
              : canSeeMinStockPanel
                ? 'Semua terpantau'
                : 'Tidak ada alert divisi'
          }
          accent={criticalMetricCount > 0 ? 'danger' : 'emerald'}
          icon={<AlertTriangle className="h-4 w-4" />}
          onClick={criticalMetricJump}
        />
      </section>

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
