import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Boxes, Clock, Coins, PackageCheck, QrCode, Truck } from 'lucide-react';
import {
  FeedbackBanner,
  MetricCard,
  ReadOnlyTag,
  StatusBadge,
  ThermalLabelModal,
} from '../../components/shared';
import type { ThermalLabelItem } from '../../components/shared';
import { getReconciledAssetDisplayBuckets } from '../../domain/valuationEngine';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import type { FinishedGoodsBatch, FinishedGoodsUnit } from '../../types';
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
    currentUser,
    navIntent,
    clearNavIntent,
    models,
    fabricMotifs,
    spks,
    spkMotifs,
    fgBatches,
    fgUnits,
    outboundLogs,
    customerReturns,
    valuationReport,
  } = useAloraStore();

  const [subTab, setSubTab] = useState<GudangJadiSubTab>('stok_ready');
  const [autoOpenScanInSeq, setAutoOpenScanInSeq] = useState(0);
  const [focusScanInSeq, setFocusScanInSeq] = useState(0);
  const [focusOutboundSeq, setFocusOutboundSeq] = useState(0);
  const [subTabRevealSeq, setSubTabRevealSeq] = useState(0);
  const subTabPanelRef = useRef<HTMLDivElement | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [thermalItems, setThermalItems] = useState<ThermalLabelItem[]>([]);
  const [thermalOpen, setThermalOpen] = useState(false);

  const canWrite = hasRoleCapability(currentUser, 'admin_gudang');
  const canPrintQr = canWrite || hasRoleCapability(currentUser, 'owner');
  const showFinancials = canViewFinancials(currentUser);

  useFormRevealAndFocus({ targetRef: subTabPanelRef, revealSeq: subTabRevealSeq });

  useEffect(() => {
    if (navIntent?.tab !== 'gudang_jadi') return;
    let shouldReveal = false;
    if (
      navIntent.subTab &&
      VALID_GUDANG_JADI_SUBTABS.has(navIntent.subTab as GudangJadiSubTab)
    ) {
      setSubTab(navIntent.subTab as GudangJadiSubTab);
      shouldReveal = true;
    }
    if (navIntent.openScanner === 'fg_scan_in' && canWrite) {
      setSubTab('scan_masuk_uap');
      setAutoOpenScanInSeq((prev) => prev + 1);
    } else if (shouldReveal) {
      setSubTabRevealSeq((prev) => prev + 1);
    }
    clearNavIntent();
  }, [navIntent, canWrite, clearNavIntent]);

  const handleNotify = useCallback((ok: boolean, text: string) => {
    setBanner({ ok, text });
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

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div>
          <span className="alora-type-overline">Gudang Barang Jadi</span>
          <h1 className="alora-type-heading mt-0.5">
            Persediaan Siap Jual (Per Batch &amp; Per Pcs)
          </h1>
          <p className="alora-type-caption mt-1">
            Stok siap kirim per karung &amp; polybag, scan masuk pasca uap, pengiriman, dan retur pelanggan.
          </p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap gap-2 sm:self-center">
            <button
              type="button"
              onClick={() => {
                setSubTab('scan_masuk_uap');
                setFocusScanInSeq((seq) => seq + 1);
              }}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs font-semibold text-[#14171A] hover:bg-white"
            >
              <QrCode className="h-4 w-4 text-alora-navy" />
              <span>Ke Scan Masuk (Uap)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('pengiriman');
                setFocusOutboundSeq((seq) => seq + 1);
              }}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              <Truck className="h-4 w-4 text-alora-gold" />
              <span>Ke Form Pengiriman</span>
            </button>
          </div>
        ) : (
          <ReadOnlyTag
            title="Input khusus Admin Gudang"
            className="self-start sm:self-start"
          />
        )}
      </div>

      {/* KPI Strip */}
      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <MetricCard
          label="Siap Jual Grade A"
          value={formatQty(stats.gradeAPcs, 'Pcs')}
          sublabel="Selesai uap & masuk rak"
          accent="navy"
          icon={<PackageCheck className="h-4 w-4" />}
        />
        <MetricCard
          label="Stok Grade B (Obral)"
          value={formatQty(stats.gradeBPcs, 'Pcs')}
          sublabel="Stok obral terpisah dari utama"
          accent={stats.gradeBPcs > 0 ? 'gold' : 'neutral'}
          icon={<Boxes className="h-4 w-4" />}
        />
        <MetricCard
          label="Menunggu Scan Masuk"
          value={formatQty(stats.totalPendingScanIn, 'Pcs')}
          sublabel="Dari bagian uap ke rak"
          accent={stats.totalPendingScanIn > 0 ? 'danger' : 'emerald'}
          icon={<Clock className="h-4 w-4" />}
        />
        {showFinancials ? (
          <MetricCard
            label="Valuasi Barang Jadi"
            value={formatRp(displayBuckets.fgAssetRp, currentUser)}
            sublabel="Total Grade A & Grade B"
            accent="gold"
            icon={<Coins className="h-4 w-4" />}
          />
        ) : (
          <MetricCard
            label="Total Terkirim"
            value={formatQty(stats.totalOutboundPcs, 'Pcs')}
            sublabel={`${outboundLogs.length} pengiriman tercatat`}
            accent="emerald"
            icon={<Truck className="h-4 w-4" />}
          />
        )}
      </div>

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      {/* Responsive Segmented Sub-Tabs */}
      <div className="alora-subtab-track no-scrollbar" role="tablist" aria-label="Sub-menu Gudang Barang Jadi">
        {(
          [
            { id: 'stok_ready', label: 'Stok Siap Jual' },
            {
              id: 'scan_masuk_uap',
              label: 'Scan Masuk (Uap)',
              badge:
                stats.totalPendingScanIn > 0
                  ? `${stats.totalPendingScanIn} Pcs`
                  : undefined,
            },
            { id: 'pengiriman', label: 'Pengiriman' },
            {
              id: 'retur_pelanggan',
              label: 'Retur Pelanggan',
              badge:
                stats.pendingReturQcCount > 0
                  ? String(stats.pendingReturQcCount)
                  : undefined,
            },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-active={active ? 'true' : 'false'}
              onClick={() => {
                setSubTab(tab.id);
                setSubTabRevealSeq((prev) => prev + 1);
              }}
              className="alora-subtab-btn"
            >
              <span className="alora-subtab-label">{tab.label}</span>
              {'badge' in tab && tab.badge ? (
                <StatusBadge label={tab.badge} tone="warning" />
              ) : null}
            </button>
          );
        })}
      </div>

      <div ref={subTabPanelRef} className="scroll-mt-28">
        {subTab === 'stok_ready' ? (
          <FgStockScanInTab
            viewMode="ready_stock"
            canWrite={canWrite}
            canPrintQr={canPrintQr}
            onNotify={handleNotify}
            onPrintBatch={handlePrintBatch}
            onPrintUnits={handlePrintUnits}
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
          />
        ) : null}

        {subTab === 'pengiriman' ? (
          <div key="pengiriman" className="alora-surface-enter">
            <FgOutboundTab
              canWrite={canWrite}
              focusPanelSeq={focusOutboundSeq}
              onNotify={handleNotify}
            />
          </div>
        ) : null}

        {subTab === 'retur_pelanggan' ? (
          <div key="retur_pelanggan" className="alora-surface-enter">
            <FgCustomerReturnTab canWrite={canWrite} onNotify={handleNotify} />
          </div>
        ) : null}
      </div>

      {canPrintQr && (
        <ThermalLabelModal
          open={thermalOpen}
          heading="Cetak Label QR Barang Jadi (Tempel Setelah Dingin)"
          items={thermalItems}
          defaultPreset="40x30"
          onClose={() => setThermalOpen(false)}
        />
      )}
    </div>
  );
};

export default GudangJadiPage;
