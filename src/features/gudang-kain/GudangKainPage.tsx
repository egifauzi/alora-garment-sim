import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Clock, Coins, Layers, QrCode, RotateCcw } from 'lucide-react';
import {
  FeedbackBanner,
  MetricCard,
  ReadOnlyTag,
  StatusBadge,
  ThermalLabelModal,
} from '../../components/shared';
import type { ThermalLabelItem } from '../../components/shared';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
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

const VALID_SUBTABS = new Set<GudangKainSubTab>([
  'stok_masuk',
  'scan_spk',
  'retur_supplier',
]);

export const GudangKainPage: React.FC = () => {
  const {
    currentUser,
    fabricTypes,
    fabricMotifs,
    fabricRolls,
    minStockAlerts,
    valuationReport,
    navIntent,
    clearNavIntent,
  } = useAloraStore();

  const [subTab, setSubTab] = useState<GudangKainSubTab>('stok_masuk');
  const [scanInTriggerSeq, setScanInTriggerSeq] = useState(0);
  const [focusScanPanelSeq, setFocusScanPanelSeq] = useState(0);
  const [focusScanOutSeq, setFocusScanOutSeq] = useState(0);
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
    if (navIntent?.tab !== 'gudang_kain') return;
    let shouldReveal = false;
    if (navIntent.subTab && VALID_SUBTABS.has(navIntent.subTab as GudangKainSubTab)) {
      setSubTab(navIntent.subTab as GudangKainSubTab);
      shouldReveal = true;
    }
    if (navIntent.openScanner === 'fabric_scan_in' && canWrite) {
      setSubTab('scan_spk');
      setScanInTriggerSeq((seq) => seq + 1);
    } else if (shouldReveal) {
      setSubTabRevealSeq((seq) => seq + 1);
    }
    clearNavIntent();
  }, [navIntent, canWrite, clearNavIntent]);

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
    const returnFromGelar = fabricRolls.filter((r) => r.status === 'menunggu_kembali_rak');
    const karantina = fabricRolls.filter((r) => r.status === 'karantina_retur');
    const kainAlerts = minStockAlerts.filter((a) => a.source === 'kain');

    return {
      inStockCount: inStock.length,
      inStockYards: inStock.reduce((s, r) => s + r.yardInitial, 0),
      pendingCount: pending.length,
      pendingYards: pending.reduce((s, r) => s + r.yardInitial, 0),
      returnFromGelarCount: returnFromGelar.length,
      karantinaCount: karantina.length,
      karantinaYards: karantina.reduce((s, r) => s + r.yardReturned, 0),
      kainAlertCount: kainAlerts.length,
    };
  }, [fabricRolls, minStockAlerts]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div>
          <span className="alora-type-overline">Gudang bahan baku</span>
          <h1 className="alora-type-heading mt-0.5">
            Persediaan Kain Roll &amp; Distribusi Cutting
          </h1>
          <p className="alora-type-caption mt-1">
            Penerimaan kain roll, pemindaian QR ke meja gelar, dan retur supplier
          </p>
        </div>
        <div className="flex flex-wrap shrink-0 items-center gap-2 self-start">
          {canWrite ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setScanInTriggerSeq(0);
                  setSubTab('scan_spk');
                  setFocusScanOutSeq((seq) => seq + 1);
                }}
                className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs font-semibold text-[#14171A] hover:bg-white"
              >
                <ArrowUpRight className="h-4 w-4 text-alora-navy" />
                <span>Ke Scan Keluar SPK</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setScanInTriggerSeq(0);
                  setSubTab('scan_spk');
                  setFocusScanPanelSeq((seq) => seq + 1);
                }}
                className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
              >
                <QrCode className="h-4 w-4 text-alora-gold" />
                <span>Ke Panel Scan Roll</span>
              </button>
            </>
          ) : (
            <ReadOnlyTag title="Input khusus Admin Gudang" />
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <MetricCard
          label="Roll Tersedia di Rak"
          value={`${stats.inStockCount} Roll`}
          sublabel={`${formatQty(stats.inStockYards, 'Yard')} siap pakai`}
          accent="navy"
          icon={<Layers className="h-4 w-4" />}
        />
        <MetricCard
          label="Menunggu Scan Masuk"
          value={`${stats.pendingCount} Roll`}
          sublabel={`${formatQty(stats.pendingYards, 'Yard')} baru tiba`}
          accent={stats.pendingCount > 0 ? 'gold' : 'neutral'}
          icon={<Clock className="h-4 w-4" />}
        />
        <MetricCard
          label="Karantina Retur"
          value={`${stats.karantinaCount} Roll`}
          sublabel={`${formatQty(stats.karantinaYards, 'Yard')} klaim supplier`}
          accent={stats.karantinaCount > 0 ? 'danger' : 'emerald'}
          icon={<RotateCcw className="h-4 w-4" />}
        />
        {showFinancials ? (
          <MetricCard
            label="Valuasi Kain di Rak"
            value={formatRp(valuationReport.rawFabricInStockRp, currentUser)}
            sublabel="Berdasarkan harga beli roll"
            accent="gold"
            icon={<Coins className="h-4 w-4" />}
          />
        ) : (
          <MetricCard
            label="Motif Stok Menipis"
            value={`${stats.kainAlertCount} Motif`}
            sublabel="Di bawah batas minimum"
            accent={stats.kainAlertCount > 0 ? 'danger' : 'emerald'}
            icon={<AlertTriangle className="h-4 w-4" />}
          />
        )}
      </div>

      {/* Feedback Banner */}
      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      {/* Single-Language Segmented Sub-Tabs */}
      <div className="alora-subtab-track no-scrollbar" role="tablist" aria-label="Sub-menu Gudang Kain">
        {(
          [
            { id: 'stok_masuk', label: 'Stok & Kain Masuk' },
            {
              id: 'scan_spk',
              label: 'Scan ke Cutting (SPK)',
              badge:
                stats.pendingCount + stats.returnFromGelarCount > 0
                  ? String(stats.pendingCount + stats.returnFromGelarCount)
                  : undefined,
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
              role="tab"
              aria-selected={active}
              data-active={active}
              onClick={() => {
                setScanInTriggerSeq(0);
                setSubTab(tab.id);
                setSubTabRevealSeq((seq) => seq + 1);
              }}
              className="alora-subtab-btn"
            >
              <span className="alora-subtab-label">{tab.label}</span>
              {'badge' in tab && tab.badge ? (
                <StatusBadge
                  label={tab.badge}
                  tone={tab.id === 'retur_supplier' ? 'danger' : 'warning'}
                  size="sm"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <div ref={subTabPanelRef} className="scroll-mt-28">
        {subTab === 'stok_masuk' ? (
          <div key="stok_masuk" className="alora-surface-enter space-y-5">
            {canWrite ? (
              <FabricGrnPanel
                onNotify={handleNotify}
                onPrintRolls={handlePrintRolls}
              />
            ) : null}
            <FabricStockTable onPrintRolls={handlePrintRolls} canPrintQr={canPrintQr} />
          </div>
        ) : null}

        {subTab === 'scan_spk' ? (
          <FabricScanSpkTab
            canWrite={canWrite}
            onNotify={handleNotify}
            autoOpenScanInSeq={scanInTriggerSeq}
            focusPanelSeq={focusScanPanelSeq}
            focusScanOutSeq={focusScanOutSeq}
          />
        ) : null}

        {subTab === 'retur_supplier' ? (
          <div key="retur_supplier" className="alora-surface-enter">
            <FabricReturTab canWrite={canWrite} onNotify={handleNotify} />
          </div>
        ) : null}
      </div>

      {canPrintQr && (
        <ThermalLabelModal
          open={thermalOpen}
          heading="Cetak Label QR Roll Kain"
          items={thermalItems}
          defaultPreset="50x30"
          onClose={() => setThermalOpen(false)}
        />
      )}
    </div>
  );
};

export default GudangKainPage;
