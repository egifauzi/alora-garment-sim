import React, { useCallback, useMemo, useState } from 'react';
import { Lock, QrCode, X } from 'lucide-react';
import {
  MetricCard,
  StatusBadge,
  ThermalLabelModal,
} from '../../components/shared';
import type { ThermalLabelItem } from '../../components/shared';
import { useAloraStore } from '../../store/useAloraStore';
import type { FabricMotif, FabricRoll } from '../../types';
import {
  canViewFinancials,
  formatQty,
  formatRp,
  hasRoleCapability,
} from '../../utils/formatters';
import { FabricGrnPanel } from './FabricGrnPanel';
import { FabricReturTab } from './FabricReturTab';
import { FabricScanSpkTab } from './FabricScanSpkTab';
import { FabricStockTable } from './FabricStockTable';
import { buildRollThermalLabel } from './fabricUiHelpers';

type GudangKainSubTab = 'stok_masuk' | 'scan_spk' | 'retur_supplier';

export const GudangKainPage: React.FC = () => {
  const {
    currentUser,
    fabricTypes,
    fabricMotifs,
    fabricRolls,
    minStockAlerts,
    valuationReport,
  } = useAloraStore();

  const [subTab, setSubTab] = useState<GudangKainSubTab>('stok_masuk');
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

  const handlePrintRolls = useCallback(
    (rolls: FabricRoll[], motifOverride?: FabricMotif) => {
      const items = rolls.map((roll) => {
        const motif =
          motifOverride ?? fabricMotifs.find((m) => m.id === roll.motifId);
        const fType = motif
          ? fabricTypes.find((t) => t.id === motif.fabricTypeId)
          : undefined;
        return buildRollThermalLabel(roll, motif, fType);
      });
      setThermalItems(items);
      setThermalOpen(true);
    },
    [fabricMotifs, fabricTypes]
  );

  const stats = useMemo(() => {
    const inStock = fabricRolls.filter((r) => r.status === 'in_stock');
    const pending = fabricRolls.filter((r) => r.status === 'pending_scan_in');
    const karantina = fabricRolls.filter((r) => r.status === 'karantina_retur');
    const kainAlerts = minStockAlerts.filter((a) => a.source === 'kain');

    return {
      inStockCount: inStock.length,
      inStockYards: inStock.reduce((s, r) => s + r.yardInitial, 0),
      pendingCount: pending.length,
      pendingYards: pending.reduce((s, r) => s + r.yardInitial, 0),
      karantinaCount: karantina.length,
      karantinaYards: karantina.reduce((s, r) => s + r.yardReturned, 0),
      kainAlertCount: kainAlerts.length,
    };
  }, [fabricRolls, minStockAlerts]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-alora-border bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <span className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-alora-gold-ink">
            Gudang Bahan Baku
          </span>
          <h1 className="mt-0.5 font-display text-lg font-bold text-[#14171A] sm:text-xl">
            Persediaan Kain Roll &amp; Distribusi Cutting
          </h1>
        </div>
        {canWrite ? (
          <button
            type="button"
            onClick={() => setSubTab('scan_spk')}
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
          >
            <QrCode className="h-4 w-4 text-alora-gold" />
            <span>Scan Masuk / Keluar Roll</span>
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs font-medium text-[#334155]">
            <Lock className="h-3.5 w-3.5 text-[#526071]" />
            <span>Mode Pantau — Input khusus Admin Gudang</span>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <MetricCard
          label="Roll Tersedia di Rak"
          value={`${stats.inStockCount} Roll`}
          sublabel={`${formatQty(stats.inStockYards, 'Yard')} siap pakai`}
          accent="navy"
        />
        <MetricCard
          label="Menunggu Scan Masuk"
          value={`${stats.pendingCount} Roll`}
          sublabel={`${formatQty(stats.pendingYards, 'Yard')} baru tiba`}
          accent={stats.pendingCount > 0 ? 'gold' : 'slate'}
        />
        <MetricCard
          label="Karantina Retur"
          value={`${stats.karantinaCount} Roll`}
          sublabel={`${formatQty(stats.karantinaYards, 'Yard')} klaim supplier`}
          accent={stats.karantinaCount > 0 ? 'danger' : 'emerald'}
        />
        {showFinancials ? (
          <MetricCard
            label="Valuasi Kain di Rak"
            value={formatRp(valuationReport.rawFabricInStockRp, currentUser)}
            sublabel="Berdasarkan harga beli roll"
            accent="gold"
            className="col-span-2 sm:col-span-1"
          />
        ) : (
          <MetricCard
            label="Motif Stok Menipis"
            value={`${stats.kainAlertCount} Motif`}
            sublabel="Di bawah batas minimum"
            accent={stats.kainAlertCount > 0 ? 'danger' : 'emerald'}
          />
        )}
      </div>

      {/* Feedback Banner */}
      {banner ? (
        <div
          role="status"
          aria-live="polite"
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

      {/* Horizontally Scrollable Sub-Tabs */}
      <div className="relative rounded-2xl border border-alora-border bg-white">
        <div className="overflow-x-auto no-scrollbar px-2">
          <div className="flex min-w-max items-center gap-1">
            {(
              [
                { id: 'stok_masuk', label: 'Stok & Kain Masuk' },
                {
                  id: 'scan_spk',
                  label: 'Scan ke Cutting (SPK)',
                  badge: stats.pendingCount > 0 ? String(stats.pendingCount) : undefined,
                },
                {
                  id: 'retur_supplier',
                  label: 'Retur Supplier',
                  badge: stats.karantinaCount > 0 ? String(stats.karantinaCount) : undefined,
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
                    <StatusBadge
                      label={tab.badge}
                      tone={tab.id === 'retur_supplier' ? 'danger' : 'warning'}
                      mono
                    />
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

      {subTab === 'stok_masuk' ? (
        <div className="space-y-5">
          {canWrite ? (
            <FabricGrnPanel
              onNotify={handleNotify}
              onPrintRolls={handlePrintRolls}
            />
          ) : null}
          <FabricStockTable onPrintRolls={handlePrintRolls} />
        </div>
      ) : null}

      {subTab === 'scan_spk' ? (
        <FabricScanSpkTab canWrite={canWrite} onNotify={handleNotify} />
      ) : null}

      {subTab === 'retur_supplier' ? (
        <FabricReturTab canWrite={canWrite} onNotify={handleNotify} />
      ) : null}

      <ThermalLabelModal
        open={thermalOpen}
        heading="Cetak Label QR Roll Kain"
        items={thermalItems}
        defaultPreset="50x30"
        onClose={() => setThermalOpen(false)}
      />
    </div>
  );
};

export default GudangKainPage;
