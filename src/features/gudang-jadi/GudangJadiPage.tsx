import React, { useCallback, useMemo, useState } from 'react';
import { Lock, QrCode, Truck, X } from 'lucide-react';
import {
  MetricCard,
  StatusBadge,
  ThermalLabelModal,
} from '../../components/shared';
import type { ThermalLabelItem } from '../../components/shared';
import { getReconciledAssetDisplayBuckets } from '../../domain/valuationEngine';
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

export const GudangJadiPage: React.FC = () => {
  const {
    currentUser,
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
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [thermalItems, setThermalItems] = useState<ThermalLabelItem[]>([]);
  const [thermalOpen, setThermalOpen] = useState(false);

  const canWrite = hasRoleCapability(currentUser, 'admin_gudang');
  const showFinancials = canViewFinancials(currentUser);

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
      <div className="flex flex-col gap-3 rounded-2xl border border-alora-border bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <span className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-alora-gold-ink">
            Gudang Barang Jadi
          </span>
          <h1 className="mt-0.5 font-display text-lg font-bold text-[#14171A] sm:text-xl">
            Persediaan Siap Jual (Per Batch &amp; Per Pcs)
          </h1>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSubTab('scan_masuk_uap')}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs font-semibold text-[#14171A] hover:bg-white"
            >
              <QrCode className="h-4 w-4 text-alora-navy" />
              <span>Scan Masuk (Uap)</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('pengiriman')}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              <Truck className="h-4 w-4 text-alora-gold" />
              <span>Kirim Pesanan</span>
            </button>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs font-medium text-[#334155]">
            <Lock className="h-3.5 w-3.5 text-[#334155]" />
            <span>Mode Pantau — Input khusus Admin Gudang</span>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <MetricCard
          label="Siap Jual Grade A"
          value={formatQty(stats.gradeAPcs, 'Pcs')}
          sublabel="Selesai uap & masuk rak"
          accent="navy"
        />
        <MetricCard
          label="Stok Grade B"
          value={formatQty(stats.gradeBPcs, 'Pcs')}
          sublabel="Terpisah dari stok utama"
          accent={stats.gradeBPcs > 0 ? 'gold' : 'slate'}
        />
        <MetricCard
          label="Menunggu Scan Masuk"
          value={formatQty(stats.totalPendingScanIn, 'Pcs')}
          sublabel="Dari bagian uap ke rak"
          accent={stats.totalPendingScanIn > 0 ? 'danger' : 'emerald'}
        />
        {showFinancials ? (
          <MetricCard
            label="Valuasi Barang Jadi"
            value={formatRp(displayBuckets.fgAssetRp, currentUser)}
            sublabel="Total Grade A & Grade B"
            accent="gold"
            className="col-span-2 sm:col-span-1"
          />
        ) : (
          <MetricCard
            label="Total Terkirim"
            value={formatQty(stats.totalOutboundPcs, 'Pcs')}
            sublabel={`${outboundLogs.length} pengiriman tercatat`}
            accent="emerald"
          />
        )}
      </div>

      {banner ? (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
            banner.ok
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-red-300 bg-red-50 text-red-900'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Tutup notifikasi"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Horizontally Scrollable 4 Sub-Tabs */}
      <div className="relative rounded-2xl border border-alora-border bg-white">
        <div className="overflow-x-auto no-scrollbar px-2">
          <div className="flex min-w-max items-center gap-1">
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
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
                    active
                      ? 'border-alora-gold text-alora-navy'
                      : 'border-transparent text-[#334155] hover:text-[#14171A]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {'badge' in tab && tab.badge ? (
                    <StatusBadge label={tab.badge} tone="warning" mono />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-6 rounded-r-2xl bg-gradient-to-l from-white to-transparent md:hidden"
        />
      </div>

      {subTab === 'stok_ready' ? (
        <FgStockScanInTab
          viewMode="ready_stock"
          canWrite={canWrite}
          onNotify={handleNotify}
          onPrintBatch={handlePrintBatch}
          onPrintUnits={handlePrintUnits}
        />
      ) : null}

      {subTab === 'scan_masuk_uap' ? (
        <FgStockScanInTab
          viewMode="scan_in"
          canWrite={canWrite}
          onNotify={handleNotify}
          onPrintBatch={handlePrintBatch}
          onPrintUnits={handlePrintUnits}
        />
      ) : null}

      {subTab === 'pengiriman' ? (
        <FgOutboundTab canWrite={canWrite} onNotify={handleNotify} />
      ) : null}

      {subTab === 'retur_pelanggan' ? (
        <FgCustomerReturnTab canWrite={canWrite} onNotify={handleNotify} />
      ) : null}

      <ThermalLabelModal
        open={thermalOpen}
        heading="Cetak Label QR Barang Jadi (Tempel Setelah Dingin)"
        items={thermalItems}
        defaultPreset="40x30"
        onClose={() => setThermalOpen(false)}
      />
    </div>
  );
};

export default GudangJadiPage;
