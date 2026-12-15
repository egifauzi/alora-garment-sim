import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Boxes, Clock, Coins, PackageCheck, QrCode, Truck } from 'lucide-react';
import {
  AloraSubTabBar,
  type AloraSubTabItem,
  FeedbackBanner,
  MetricCard,
  resolveThermalHandling,
  StatusBadge,
  ThermalLabelModal,
} from '../../components/shared';
import type { ThermalLabelItem } from '../../components/shared';
import { getModuleRoleHeaderMeta } from '../../domain/roleWorkspaceBlueprint';
import { getReconciledAssetDisplayBuckets } from '../../domain/valuationEngine';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import type { FinishedGoodsBatch, FinishedGoodsUnit, GarmentGrade } from '../../types';
import {
  canViewFinancials,
  formatQty,
  formatRp,
  hasRoleCapability,
} from '../../utils/formatters';
import { FgCustomerReturnTab } from './FgCustomerReturnTab';
import { FgOutboundTab } from './FgOutboundTab';
import { FgStockScanInTab } from './FgStockScanInTab';
import { buildBatchThermalLabel, buildUnitThermalLabel } from './fgUiHelpers';

type GudangJadiSubTab =
  | 'stok_ready'
  | 'scan_masuk_uap'
  | 'pengiriman'
  | 'retur_pelanggan';

const VALID_GUDANG_JADI_SUBTABS = new Set<GudangJadiSubTab>([
  'stok_ready',
  'scan_masuk_uap',
  'pengiriman',
  'retur_pelanggan',
]);

export const GudangJadiPage: React.FC = () => {
  const {
    currentUser, navIntent, clearNavIntent, navigateToTab, models, fabricMotifs,
    spks, spkMotifs, fgBatches, fgUnits, outboundLogs, customerReturns, valuationReport,
  } = useAloraStore();

  const [subTab, setSubTab] = useState<GudangJadiSubTab>('stok_ready');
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
      return 'Cetak Label QR Barang Jadi Grade B (Tanpa Uap)';
    }
    if (thermalItems.some((item) => resolveThermalHandling(item) === 'steam_cooldown')) {
      return 'Cetak Label QR Barang Jadi (Tempel Setelah Uap Dingin)';
    }
    return 'Cetak Label QR Barang Jadi';
  }, [thermalItems]);

  const displayBuckets = useMemo(
    () => getReconciledAssetDisplayBuckets(valuationReport),
    [valuationReport]
  );

  const stats = useMemo(() => {
    const gradeAPcs = fgBatches
      .filter((b) => b.grade === 'A' && b.status === 'in_stock')
      .reduce((s, b) => s + b.inStockPcs, 0);
    const gradeBPcs = fgBatches
      .filter((b) => b.grade === 'B' && b.status === 'in_stock')
      .reduce((s, b) => s + b.inStockPcs, 0);
    const pendingBatchPcs = fgBatches
      .filter((b) => b.trackingMode === 'batch' && b.status === 'pending_scan_in')
      .reduce((s, b) => s + b.initialPcs, 0);
    const pendingUnitPcs = fgUnits.filter(
      (u) => u.status === 'pending_scan_in'
    ).length;
    const totalPendingScanIn = pendingBatchPcs + pendingUnitPcs;
    const totalOutboundPcs = outboundLogs.reduce((s, o) => s + o.qtyPcs, 0);
    const pendingReturQcCount = customerReturns.filter(
      (r) => r.status === 'pending_qc'
    ).length;

    return {
      gradeAPcs,
      gradeBPcs,
      totalPendingScanIn,
      totalOutboundPcs,
      pendingReturQcCount,
    };
  }, [fgBatches, fgUnits, outboundLogs, customerReturns]);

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
      label: canWrite ? 'Scan Masuk (Uap)' : 'Antrean Pasca Uap',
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
      <div className="flex flex-col gap-3 rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div>
          <span className="alora-type-overline">{headerMeta.overline}</span>
          <h1 className="alora-type-heading mt-0.5">{headerMeta.title}</h1>
          <p className="alora-type-caption mt-1">{headerMeta.subtitle}</p>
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
              <span className="sm:hidden">Scan Masuk Uap</span>
              <span className="hidden sm:inline">Ke Scan Masuk (Uap)</span>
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

      {/* KPI Strip */}
      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:gap-4">
        <MetricCard
          label="Siap Jual Grade A"
          value={formatQty(stats.gradeAPcs, 'Pcs')}
          sublabel="Selesai uap & masuk rak"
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
          sublabel="Dari bagian uap ke rak"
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
            sublabel={`${outboundLogs.length} pengiriman tercatat`}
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
            viewMode="ready_stock"
            canWrite={canWrite}
            canPrintQr={canPrintQr}
            externalGradeReq={gradeJumpReq}
            onNotify={handleNotify}
            onPrintBatch={handlePrintBatch}
            onPrintUnits={handlePrintUnits}
            onStartOutbound={handleStartOutbound}
          />
        ) : null}

        {subTab === 'scan_masuk_uap' ? (
          <FgStockScanInTab
            viewMode="scan_in"
            canWrite={canWrite}
            canPrintQr={canPrintQr}
            autoOpenScanInSeq={autoOpenScanInSeq}
            focusPanelSeq={focusScanInSeq}
            onNotify={handleNotify}
            onPrintBatch={handlePrintBatch}
            onPrintUnits={handlePrintUnits}
            onStartOutbound={handleStartOutbound}
          />
        ) : null}

        {subTab === 'pengiriman' ? (
          <FgOutboundTab
            canWrite={canWrite}
            focusPanelSeq={focusOutboundSeq}
            initialBatchId={initialOutboundBatchId}
            onNotify={handleNotify}
          />
        ) : null}

        {subTab === 'retur_pelanggan' ? (
          <FgCustomerReturnTab canWrite={canWrite} onNotify={handleNotify} />
        ) : null}
      </div>

      {canPrintQr && (
        <ThermalLabelModal
          open={thermalOpen}
          heading={thermalHeading}
          items={thermalItems}
          defaultPreset="50x30"
          onClose={() => setThermalOpen(false)}
        />
      )}
    </div>
  );
};

export default GudangJadiPage;
