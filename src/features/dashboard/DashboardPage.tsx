import React, { useMemo } from 'react';
import { AlertTriangle, Boxes, CheckCircle2, ClipboardCheck, Layers, RotateCcw, Scissors } from 'lucide-react';
import { MetricCard } from '../../components/shared';
import { buildOperationalInsights } from '../../domain/operationalInsights';
import { getReconciledAssetDisplayBuckets } from '../../domain/valuationEngine';
import { useAloraStore } from '../../store/useAloraStore';
import { canViewFinancials, formatQty, getEffectiveAllowedTabs } from '../../utils/formatters';
import { ExecutiveAssetBanner } from './ExecutiveAssetBanner';
import { MinStockAlertPanel } from './MinStockAlertPanel';
import { OperationalInsightsStrip } from './OperationalInsightsStrip';
import { ProductionFlowInfographic } from './ProductionFlowInfographic';
import { SpkPipelineAndAuditPanel } from './SpkPipelineAndAuditPanel';

export const DashboardPage: React.FC = () => {
  const {
    currentUser, companySettings, models, workers, fabricMotifs, fabricRolls, spks, spkMotifs,
    sewingAssignments, buttoningAssignments, qcInspections, steamEntries,
    fgBatches, outboundLogs, inventoryItems, pieceRateLedger,
    auditLogs, minStockAlerts, valuationReport, navigateToTab,
  } = useAloraStore();

  const showFinancials = canViewFinancials(currentUser);
  const allowedTabs = useMemo(
    () => getEffectiveAllowedTabs(currentUser, companySettings.enablePayrollModule),
    [currentUser, companySettings.enablePayrollModule]
  );

  const stats = useMemo(() => {
    const readyRolls = fabricRolls.filter((r) => r.status === 'in_stock');
    const quarantineRolls = fabricRolls.filter((r) => r.status === 'karantina_retur');
    const activeSpkCount = spks.filter(
      (s) =>
        s.status === 'planned' ||
        s.status === 'cutting' ||
        s.status === 'ditunda_kain_cacat' ||
        s.status === 'in_progress' ||
        s.status === 'partial_warehouse'
    ).length;

    let cutPcs = 0;
    let preQcPcs = 0;
    let transitPcs = 0;
    let readyFgPcs = 0;
    let shippedPcs = 0;
    for (const mb of valuationReport.motifBreakdowns) {
      cutPcs += mb.cutPcs;
      preQcPcs += mb.preQcPcs;
      transitPcs +=
        mb.transitGradeAPcs +
        mb.transitGradeBPcs +
        mb.returnPendingQcPcs +
        (mb.rejectTailorPcs ?? 0);
      readyFgPcs += mb.fgReadyGradeAPcs + mb.fgReadyGradeBPcs;
      shippedPcs += mb.netShippedGradeAPcs + mb.netShippedGradeBPcs;
    }

    const readyBatches = fgBatches.filter((b) => b.status === 'in_stock');
    const fgGradeA = readyBatches.filter((b) => b.grade === 'A').reduce((s, b) => s + b.inStockPcs, 0);
    const fgGradeB = readyBatches.filter((b) => b.grade === 'B').reduce((s, b) => s + b.inStockPcs, 0);

    return {
      readyRollCount: readyRolls.length,
      readyYards: readyRolls.reduce((s, r) => s + r.yardInitial, 0),
      pendingScanRolls: fabricRolls.filter((r) => r.status === 'pending_scan_in').length,
      pendingReturnRackRolls: fabricRolls.filter((r) => r.status === 'menunggu_kembali_rak').length,
      heldProductionRolls: fabricRolls.filter((r) => r.status === 'ditahan_meja_gelar').length,
      quarantineRollCount: quarantineRolls.length,
      quarantineYards: quarantineRolls.reduce((s, r) => s + r.yardReturned, 0),
      activeSpkCount,
      cutPcs,
      preQcPcs,
      transitPcs,
      wipTotalPcs: preQcPcs + transitPcs,
      fgTotalPcs: fgGradeA + fgGradeB,
      fgGradeA,
      fgGradeB,
      shippedPcs,
      unitBalanced: cutPcs === preQcPcs + transitPcs + readyFgPcs + shippedPcs,
    };
  }, [fabricRolls, spks, valuationReport.motifBreakdowns, fgBatches]);

  const insights = useMemo(
    () =>
      buildOperationalInsights({
        viewer: currentUser, allowedTabs, fabricRolls, spks, spkMotifs, models, workers,
        sewingAssignments, buttoningAssignments, qcInspections, steamEntries,
        fgBatches, minStockAlerts, pieceRateLedger,
        enablePayrollModule: companySettings.enablePayrollModule,
      }),
    [
      currentUser, allowedTabs, fabricRolls, spks, spkMotifs, models, workers,
      sewingAssignments, buttoningAssignments, qcInspections, steamEntries,
      fgBatches, minStockAlerts, pieceRateLedger, companySettings.enablePayrollModule,
    ]
  );

  const displayBuckets = useMemo(
    () => getReconciledAssetDisplayBuckets(valuationReport),
    [valuationReport]
  );

  const readyRollSublabel = useMemo(() => {
    const extras: string[] = [];
    if (stats.pendingScanRolls > 0) extras.push(`+${stats.pendingScanRolls} belum scan`);
    if (stats.pendingReturnRackRolls > 0) extras.push(`+${stats.pendingReturnRackRolls} tunggu rak`);
    if (stats.heldProductionRolls > 0) extras.push(`+${stats.heldProductionRolls} ditahan gelar`);
    return extras.length > 0
      ? `${formatQty(stats.readyYards, 'yd')} (${extras.join(' • ')})`
      : formatQty(stats.readyYards, 'yd');
  }, [
    stats.readyYards,
    stats.pendingScanRolls,
    stats.pendingReturnRackRolls,
    stats.heldProductionRolls,
  ]);

  return (
    <div className="min-w-0 space-y-6">
      {showFinancials ? (
        <ExecutiveAssetBanner
          companyName={companySettings.companyName}
          currentUser={currentUser}
          allowedTabs={allowedTabs}
          totalFactoryAssetRp={displayBuckets.totalFactoryAssetRp}
          fabricAssetRp={displayBuckets.fabricAssetRp}
          quarantineClaimRp={displayBuckets.quarantineClaimRp}
          accAssetRp={displayBuckets.accAssetRp}
          wipAssetRp={displayBuckets.wipAssetRp}
          fgAssetRp={displayBuckets.fgAssetRp}
          netShippedCogsRp={displayBuckets.shippedCogsRp}
          readyRollCount={stats.readyRollCount}
          readyYards={stats.readyYards}
          inventoryCount={inventoryItems.length}
          cutPcs={stats.cutPcs}
          preQcPcs={stats.preQcPcs}
          transitPcs={stats.transitPcs}
          fgTotalPcs={stats.fgTotalPcs}
          fgGradeA={stats.fgGradeA}
          fgGradeB={stats.fgGradeB}
          shippedPcs={stats.shippedPcs}
          unitBalanced={stats.unitBalanced}
          onNavigateTab={navigateToTab}
        />
      ) : (
        <section className="relative overflow-hidden rounded-2xl border border-alora-gold/35 bg-alora-navy p-5 text-white">
          <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.08]" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <defs>
              <pattern id="aloraOpsBannerWeave" width="36" height="36" patternUnits="userSpaceOnUse">
                <path d="M0 18H36M18 0V36" stroke="#D4AF7A" strokeWidth="0.6" />
                <circle cx="18" cy="18" r="1.4" fill="#B5895A" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#aloraOpsBannerWeave)" />
          </svg>
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="alora-type-overline text-alora-gold-light">
                Pantauan alur unit lintas divisi
              </div>
              <h2 className="font-display mt-1 text-xl font-bold tracking-[-0.02em] text-alora-linen sm:text-2xl">
                Ringkasan Produksi &amp; Persediaan Fisik
              </h2>
            </div>
            {stats.unitBalanced && (
              <span className="alora-glass-dark inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-alora-success-on-dark">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Alur Unit Seimbang</span>
              </span>
            )}
          </div>
        </section>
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
        fgTotalPcs={stats.fgTotalPcs}
        fgGradeA={stats.fgGradeA}
        fgGradeB={stats.fgGradeB}
        shippedPcs={stats.shippedPcs}
        allowedTabs={allowedTabs}
        onNavigateTab={navigateToTab}
      />

      <section className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <MetricCard
          label="Roll Kain Ready"
          value={`${stats.readyRollCount} Roll`}
          sublabel={readyRollSublabel}
          accent="navy"
          icon={<Layers className="h-4 w-4" />}
        />
        <MetricCard
          label="Karantina Retur"
          value={`${stats.quarantineRollCount} Roll`}
          sublabel={`${formatQty(stats.quarantineYards, 'yd')} kain cacat`}
          accent={stats.quarantineRollCount > 0 ? 'danger' : 'neutral'}
          icon={<RotateCcw className="h-4 w-4" />}
        />
        <MetricCard
          label="SPK Aktif"
          value={`${stats.activeSpkCount} SPK`}
          sublabel={`Total ${spks.length} seri produksi`}
          accent="navy"
          icon={<ClipboardCheck className="h-4 w-4" />}
        />
        <MetricCard
          label="Pcs WIP Lantai"
          value={formatQty(stats.wipTotalPcs, 'pcs')}
          sublabel="Jahit, kancing, QC & uap"
          accent="gold"
          icon={<Scissors className="h-4 w-4" />}
        />
        <MetricCard
          label="Ready Gudang Jadi"
          value={formatQty(stats.fgTotalPcs, 'pcs')}
          sublabel={`Grade A: ${stats.fgGradeA} • B: ${stats.fgGradeB}`}
          accent="emerald"
          icon={<Boxes className="h-4 w-4" />}
        />
        <MetricCard
          label="Stok Kritis"
          value={`${minStockAlerts.length} Item`}
          sublabel={minStockAlerts.length > 0 ? 'Perlu belanja ulang' : 'Stok mencukupi'}
          accent={minStockAlerts.length > 0 ? 'danger' : 'emerald'}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
      </section>

      <MinStockAlertPanel alerts={minStockAlerts} allowedTabs={allowedTabs} onNavigateTab={navigateToTab} />

      <SpkPipelineAndAuditPanel
        spks={spks}
        spkMotifs={spkMotifs}
        models={models}
        fabricMotifs={fabricMotifs}
        fabricRolls={fabricRolls}
        sewingAssignments={sewingAssignments}
        buttoningAssignments={buttoningAssignments}
        qcInspections={qcInspections}
        fgBatches={fgBatches}
        outboundLogs={outboundLogs}
        auditLogs={auditLogs}
      />
    </div>
  );
};

export default DashboardPage;
