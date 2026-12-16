import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Boxes, Clock, Coins, PackageCheck, QrCode, Truck } from 'lucide-react';
import {
  AloraSubTabBar, type AloraSubTabItem, AtelierMicroLottie, FeedbackBanner, MetricCard,
  resolveThermalHandling, StatusBadge, ThermalLabelModal, type ThermalLabelItem,
} from '../../components/shared';
import {
  SuratJalanTransferPrintModal, WarehouseSiteFilterBar, WarehouseTransferModal,
} from '../../components/warehouse';
import { resolveEntityWarehouseId } from '../../data/seedWarehouses';
import { getModuleRoleHeaderMeta } from '../../domain/roleWorkspaceBlueprint';
import { getReconciledAssetDisplayBuckets } from '../../domain/valuationEngine';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import type { FinishedGoodsBatch, FinishedGoodsUnit, GarmentGrade, WarehouseTransferRecord } from '../../types';
import { canViewFinancials, formatQty, formatRp, hasRoleCapability } from '../../utils/formatters';
import { FgCustomerReturnTab } from './FgCustomerReturnTab';
import { FgOutboundTab } from './FgOutboundTab';
import { FgStockScanInTab } from './FgStockScanInTab';
import { buildBatchThermalLabel, buildUnitThermalLabel } from './fgUiHelpers';

type GudangJadiSubTab = 'stok_ready' | 'scan_masuk_uap' | 'pengiriman' | 'retur_pelanggan';
const VALID_GUDANG_JADI_SUBTABS = new Set<GudangJadiSubTab>(['stok_ready', 'scan_masuk_uap', 'pengiriman', 'retur_pelanggan']);

export const GudangJadiPage: React.FC = () => {
  const {
    currentUser, warehouses, navIntent, clearNavIntent, navigateToTab, models, fabricMotifs,
    spks, spkMotifs, fgBatches, fgUnits, outboundLogs, customerReturns, valuationReport,
  } = useAloraStore();

  const [subTab, setSubTab] = useState<GudangJadiSubTab>('stok_ready');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('ALL');
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [printTransfer, setPrintTransfer] = useState<WarehouseTransferRecord | null>(null);
  const [autoOpenScanInSeq, setAutoOpenScanInSeq] = useState(0);
  const [focusScanInSeq, setFocusScanInSeq] = useState(0);
  const [focusOutboundSeq, setFocusOutboundSeq] = useState(0);
  const [initialOutboundBatchId, setInitialOutboundBatchId] = useState<string | undefined>(undefined);
  const [gradeJumpReq, setGradeJumpReq] = useState<{ seq: number; grade: GarmentGrade | 'ALL' } | null>(null);
  const [subTabJumpSeq, setSubTabJumpSeq] = useState(0);
  const subTabNavRef = useRef<HTMLDivElement | null>(null);
  const subTabPanelRef = useRef<HTMLDivElement | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [thermalItems, setThermalItems] = useState<ThermalLabelItem[]>([]);
  const [thermalOpen, setThermalOpen] = useState(false);

  const canWrite = hasRoleCapability(currentUser, 'admin_gudang');
  const canPrintQr = canWrite || hasRoleCapability(currentUser, 'owner');
  const showFinancials = canViewFinancials(currentUser);
  const headerMeta = useMemo(() => getModuleRoleHeaderMeta('gudang_jadi', currentUser), [currentUser]);
  useFormRevealAndFocus({ targetRef: subTabNavRef, revealSeq: subTabJumpSeq, focusFirstField: false, smartStickyHeader: true, arrivalSurfaceRef: subTabPanelRef });
  const triggerSmartJump = useCallback(() => setSubTabJumpSeq((s) => s + 1), []);

  useEffect(() => {
    if (navIntent?.tab !== 'gudang_jadi') return;
    if (
      navIntent.subTab &&
      VALID_GUDANG_JADI_SUBTABS.has(navIntent.subTab as GudangJadiSubTab)
    ) {
      setSubTab(navIntent.subTab as GudangJadiSubTab);
    }
    if (navIntent.focusSection === 'smart_subtab') triggerSmartJump();
    if (navIntent.openScanner === 'fg_scan_in' && canWrite) {
      setSubTab('scan_masuk_uap');
      setAutoOpenScanInSeq((prev) => prev + 1);
    }
    clearNavIntent();
  }, [navIntent, canWrite, clearNavIntent]);

  const handleNotify = useCallback((ok: boolean, text: string) => {
    setBanner({ ok, text });
  }, []);

  const handleStartOutbound = useCallback((batchId: string) => {
    setInitialOutboundBatchId(batchId);
    setSubTab('pengiriman');
    setFocusOutboundSeq((seq) => seq + 1);
  }, []);

  const resolveBatchMeta = useCallback(
    (batch: FinishedGoodsBatch) => {
      const spk = spks.find((s) => s.id === batch.spkId);
      const mdl = spk ? models.find((m) => m.id === spk.modelId) : undefined;
      const sm = spkMotifs.find((item) => item.id === batch.spkMotifId);
      const mtf = sm
        ? fabricMotifs.find((f) => f.id === sm.motifId)
        : undefined;
      return { spk, mdl, mtf };
    },
    [spks, models, spkMotifs, fabricMotifs]
  );

  const handlePrintBatch = useCallback(
    (batch: FinishedGoodsBatch) => {
      const { spk, mdl, mtf } = resolveBatchMeta(batch);
      setThermalItems([buildBatchThermalLabel(batch, spk, mdl, mtf)]);
      setThermalOpen(true);
    },
    [resolveBatchMeta]
  );

  const handlePrintUnits = useCallback(
    (batch: FinishedGoodsBatch, units: FinishedGoodsUnit[]) => {
      const { spk, mdl, mtf } = resolveBatchMeta(batch);
      setThermalItems(
        units.map((u) => buildUnitThermalLabel(u, batch, spk, mdl, mtf))
      );
      setThermalOpen(true);
    },
    [resolveBatchMeta]
  );

  const thermalHeading = useMemo(() => {
    if (
      thermalItems.length > 0 &&
      thermalItems.every((item) => resolveThermalHandling(item) === 'grade_b_direct')
    ) {
      return 'Cetak Label QR Barang Jadi Grade B';
    }
    return 'Cetak Label QR Barang Jadi';
  }, [thermalItems]);

  const displayBuckets = useMemo(
    () => getReconciledAssetDisplayBuckets(valuationReport),
    [valuationReport]
  );

  const { warehouseFgCounts, totalFgReadyPcs, scopedBatches, scopedOutboundLogs } = useMemo(() => {
    const counts: Record<string, number> = {};
    let totalReady = 0;
    const batchMap = new Map(fgBatches.map((b) => [b.id, b]));
    for (const b of fgBatches) {
      if (b.status === 'in_stock' && b.inStockPcs > 0) {
        const whId = resolveEntityWarehouseId(b.warehouseId, warehouses);
        counts[whId] = (counts[whId] ?? 0) + b.inStockPcs;
        totalReady += b.inStockPcs;
      }
    }
    const batches = selectedWarehouseId === 'ALL'
      ? fgBatches
      : fgBatches.filter((b) => resolveEntityWarehouseId(b.warehouseId, warehouses) === selectedWarehouseId || b.transitTargetWarehouseId === selectedWarehouseId);
    const outbounds = selectedWarehouseId === 'ALL'
      ? outboundLogs
      : outboundLogs.filter((o) => resolveEntityWarehouseId(o.warehouseId ?? batchMap.get(o.batchId)?.warehouseId, warehouses) === selectedWarehouseId);
    return { warehouseFgCounts: counts, totalFgReadyPcs: totalReady, scopedBatches: batches, scopedOutboundLogs: outbounds };
  }, [fgBatches, outboundLogs, selectedWarehouseId, warehouses]);

  const stats = useMemo(() => {
    const scopedBatchIds = new Set(scopedBatches.map((b) => b.id));
    const gradeAPcs = scopedBatches.filter((b) => b.grade === 'A' && b.status === 'in_stock').reduce((s, b) => s + b.inStockPcs, 0);
    const gradeBPcs = scopedBatches.filter((b) => b.grade === 'B' && b.status === 'in_stock').reduce((s, b) => s + b.inStockPcs, 0);
    const pendingBatchPcs = scopedBatches.filter((b) => b.trackingMode === 'batch' && b.status === 'pending_scan_in').reduce((s, b) => s + b.initialPcs, 0);
    const pendingUnitPcs = fgUnits.filter((u) => u.status === 'pending_scan_in' && scopedBatchIds.has(u.batchId)).length;
    const totalPendingScanIn = pendingBatchPcs + pendingUnitPcs;
    const totalOutboundPcs = scopedOutboundLogs.reduce((s, o) => s + o.qtyPcs, 0);
    const pendingReturQcCount = customerReturns.filter((r) => r.status === 'pending_qc').length;

    return { gradeAPcs, gradeBPcs, totalPendingScanIn, totalOutboundPcs, pendingReturQcCount };
  }, [scopedBatches, fgUnits, scopedOutboundLogs, customerReturns]);

  const handleSelectSubTab = (nextTab: GudangJadiSubTab) => {
    setSubTab(nextTab);
  };

  const jumpToFgSubTab = (nextTab: GudangJadiSubTab, grade?: GarmentGrade | 'ALL') => {
    setSubTab(nextTab);
    if (grade) setGradeJumpReq((prev) => ({ seq: (prev?.seq ?? 0) + 1, grade }));
    triggerSmartJump();
  };

  const subTabItems: ReadonlyArray<AloraSubTabItem<GudangJadiSubTab>> = [
    { id: 'stok_ready', label: 'Stok Siap Jual' },
    {
      id: 'scan_masuk_uap',
      label: canWrite ? 'Scan Masuk FG' : 'Antrean Masuk FG',
      badge:
        stats.totalPendingScanIn > 0 ? (
          <StatusBadge
            label={`${stats.totalPendingScanIn} Pcs`}
            tone="warning"
            size="sm"
            className="alora-subtab-badge"
          />
        ) : undefined,
    },
    { id: 'pengiriman', label: canWrite ? 'Pengiriman' : 'Riwayat Pengiriman' },
    {
      id: 'retur_pelanggan',
      label: 'Retur Pelanggan',
      badge:
        stats.pendingReturQcCount > 0 ? (
          <StatusBadge
            label={String(stats.pendingReturQcCount)}
            tone="warning"
            size="sm"
            className="alora-subtab-badge"
          />
        ) : undefined,
    },
  ];

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Header Banner */}
      <div className="alora-tactile-card flex flex-col gap-3 rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-alora-gold/35 bg-alora-navy text-alora-gold-light shadow-2xs">
            <AtelierMicroLottie kind="garment_hanger" size={30} triggerOn="hover_and_click" tone="on_dark" />
          </span>
          <div>
            <span className="alora-type-overline">{headerMeta.overline}</span>
            <h1 className="alora-type-heading mt-0.5">{headerMeta.title}</h1>
            <p className="alora-type-caption mt-1">{headerMeta.subtitle}</p>
          </div>
        </div>
        {canWrite && (
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0 sm:self-center">
            <button
              type="button"
              onClick={() => {
                setSubTab('scan_masuk_uap');
                setFocusScanInSeq((seq) => seq + 1);
              }}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-alora-linen px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-[#14171A] hover:bg-white"
            >
              <QrCode className="h-4 w-4 shrink-0 text-alora-navy" />
              <span className="sm:hidden">Scan Masuk FG</span>
              <span className="hidden sm:inline">Ke Scan Masuk FG</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('pengiriman');
                setFocusOutboundSeq((seq) => seq + 1);
              }}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-2.5 sm:px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              <Truck className="h-4 w-4 shrink-0 text-alora-gold" />
              <span className="sm:hidden">Form Pengiriman</span>
              <span className="hidden sm:inline">Ke Form Pengiriman</span>
            </button>
          </div>
        )}
      </div>

      <WarehouseSiteFilterBar
        assetKind="fg_batch" selectedWarehouseId={selectedWarehouseId} onSelectWarehouse={setSelectedWarehouseId}
        countByWarehouseId={warehouseFgCounts} totalCount={totalFgReadyPcs} unitLabel="Pcs"
        canWrite={canWrite} onOpenTransfer={() => setTransferModalOpen(true)} onPrintTransfer={setPrintTransfer} onNotify={handleNotify}
      />

      {/* KPI Strip */}
      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:gap-4">
        <MetricCard
          label="Siap Jual Grade A"
          value={formatQty(stats.gradeAPcs, 'Pcs')}
          sublabel="Lolos QC & masuk rak"
          accent="navy"
          icon={<PackageCheck className="h-4 w-4" />}
          onClick={() => jumpToFgSubTab('stok_ready', 'A')}
        />
        <MetricCard
          label="Stok Grade B (Obral)"
          value={formatQty(stats.gradeBPcs, 'Pcs')}
          sublabel="Stok obral terpisah dari utama"
          accent={stats.gradeBPcs > 0 ? 'gold' : 'neutral'}
          icon={<Boxes className="h-4 w-4" />}
          onClick={() => jumpToFgSubTab('stok_ready', 'B')}
        />
        <MetricCard
          label="Menunggu Scan Masuk"
          value={formatQty(stats.totalPendingScanIn, 'Pcs')}
          sublabel="Dari produksi QC ke rak"
          accent={stats.totalPendingScanIn > 0 ? 'danger' : 'emerald'}
          icon={<Clock className="h-4 w-4" />}
          onClick={() => jumpToFgSubTab('scan_masuk_uap')}
        />
        {showFinancials ? (
          <MetricCard
            label="Valuasi Barang Jadi"
            value={formatRp(displayBuckets.fgAssetRp, currentUser)}
            sublabel="Total Grade A & Grade B"
            accent="gold"
            icon={<Coins className="h-4 w-4" />}
            onClick={() => navigateToTab('laporan_valuasi', { subTab: 'rekonsiliasi_aset', focusSection: 'smart_subtab' })}
          />
        ) : (
          <MetricCard
            label="Total Terkirim"
            value={formatQty(stats.totalOutboundPcs, 'Pcs')}
            sublabel={`${scopedOutboundLogs.length} pengiriman tercatat`}
            accent="emerald"
            icon={<Truck className="h-4 w-4" />}
            onClick={() => jumpToFgSubTab('pengiriman')}
          />
        )}
      </div>

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      {/* Responsive Segmented Sub-Tabs */}
      <div ref={subTabNavRef} className="scroll-mt-28 alora-sticky-jump-anchor">
        <AloraSubTabBar items={subTabItems} activeId={subTab} onSelect={handleSelectSubTab} ariaLabel="Sub-menu Gudang Barang Jadi" />
      </div>

      <div key={subTab} ref={subTabPanelRef} className="alora-surface-enter scroll-mt-28 alora-sticky-jump-anchor">
        {subTab === 'stok_ready' ? (
          <FgStockScanInTab
            viewMode="ready_stock" canWrite={canWrite} canPrintQr={canPrintQr} warehouseFilter={selectedWarehouseId}
            externalGradeReq={gradeJumpReq} onNotify={handleNotify} onPrintBatch={handlePrintBatch}
            onPrintUnits={handlePrintUnits} onStartOutbound={handleStartOutbound}
          />
        ) : null}

        {subTab === 'scan_masuk_uap' ? (
          <FgStockScanInTab
            viewMode="scan_in" canWrite={canWrite} canPrintQr={canPrintQr} warehouseFilter={selectedWarehouseId}
            autoOpenScanInSeq={autoOpenScanInSeq} focusPanelSeq={focusScanInSeq} onNotify={handleNotify}
            onPrintBatch={handlePrintBatch} onPrintUnits={handlePrintUnits} onStartOutbound={handleStartOutbound}
          />
        ) : null}

        {subTab === 'pengiriman' ? (
          <FgOutboundTab canWrite={canWrite} warehouseFilter={selectedWarehouseId} focusPanelSeq={focusOutboundSeq} initialBatchId={initialOutboundBatchId} onNotify={handleNotify} />
        ) : null}

        {subTab === 'retur_pelanggan' ? (
          <FgCustomerReturnTab canWrite={canWrite} onNotify={handleNotify} />
        ) : null}
      </div>

      {canPrintQr && (
        <ThermalLabelModal open={thermalOpen} heading={thermalHeading} items={thermalItems} defaultPreset="50x30" onClose={() => setThermalOpen(false)} />
      )}
      {canWrite ? (
        <WarehouseTransferModal
          open={transferModalOpen} assetKind="fg_batch"
          initialFromWarehouseId={selectedWarehouseId === 'ALL' ? undefined : selectedWarehouseId}
          onClose={() => setTransferModalOpen(false)} onNotify={handleNotify} onPrintTransfer={setPrintTransfer}
        />
      ) : null}
      <SuratJalanTransferPrintModal transfer={printTransfer} onClose={() => setPrintTransfer(null)} />
    </div>
  );
};

export default GudangJadiPage;
