import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Clock, Coins, Layers, QrCode, RotateCcw } from 'lucide-react';
import {
  AloraSubTabBar, type AloraSubTabItem, AtelierMicroLottie, FeedbackBanner, MetricCard, StatusBadge, ThermalLabelModal, type ThermalLabelItem,
} from '../../components/shared';
import { SuratJalanTransferPrintModal, WarehouseSiteFilterBar, WarehouseTransferModal } from '../../components/warehouse';
import { resolveEntityWarehouseId } from '../../data/seedWarehouses';
import { getModuleRoleHeaderMeta } from '../../domain/roleWorkspaceBlueprint';
import { isRollAwaitingSjRetur, isRollPendingWarehouseScanIn, isRollUsableForSpk } from '../../domain/spkRollAndQuarantineMetrics';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import type { FabricMotif, FabricRoll, FabricRollStatus, WarehouseTransferRecord } from '../../types';
import { canViewFinancials, formatQty, formatRp, hasRoleCapability } from '../../utils/formatters';
import { FabricGrnPanel } from './FabricGrnPanel';
import { FabricReturTab } from './FabricReturTab';
import { FabricScanSpkTab } from './FabricScanSpkTab';
import { FabricStockTable, type FabricStockJumpFilterRequest } from './FabricStockTable';
import { buildRollThermalLabel } from './fabricUiHelpers';

type GudangKainSubTab = 'stok_masuk' | 'scan_spk' | 'retur_supplier';
const VALID_SUBTABS = new Set<GudangKainSubTab>(['stok_masuk', 'scan_spk', 'retur_supplier']);
const ACTIVE_WH_ROLL = new Set<FabricRollStatus>(['in_stock', 'pending_scan_in', 'menunggu_kembali_rak', 'ditahan_meja_gelar', 'in_transit_warehouse']);

export const GudangKainPage: React.FC = () => {
  const {
    currentUser, warehouses, fabricTypes, fabricMotifs, fabricRolls, spks, spkMotifs,
    minStockAlerts, valuationReport, navIntent, clearNavIntent, navigateToTab,
  } = useAloraStore();

  const [subTab, setSubTab] = useState<GudangKainSubTab>('stok_masuk');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('ALL');
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [printTransfer, setPrintTransfer] = useState<WarehouseTransferRecord | null>(null);
  const [externalSpkId, setExternalSpkId] = useState<string | undefined>(undefined);
  const [scanInTriggerSeq, setScanInTriggerSeq] = useState(0);
  const [focusScanPanelSeq, setFocusScanPanelSeq] = useState(0);
  const [focusScanOutSeq, setFocusScanOutSeq] = useState(0);
  const [stockJumpReq, setStockJumpReq] = useState<FabricStockJumpFilterRequest | null>(null);
  const [subTabJumpSeq, setSubTabJumpSeq] = useState(0);
  const subTabNavRef = useRef<HTMLDivElement | null>(null);
  const subTabPanelRef = useRef<HTMLDivElement | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [thermalItems, setThermalItems] = useState<ThermalLabelItem[]>([]);
  const [thermalOpen, setThermalOpen] = useState(false);

  const canWrite = hasRoleCapability(currentUser, 'admin_gudang');
  const canPrintQr = canWrite || hasRoleCapability(currentUser, 'owner');
  const showFinancials = canViewFinancials(currentUser);
  const showSpkRackTab = canWrite || hasRoleCapability(currentUser, 'owner') || hasRoleCapability(currentUser, 'koordinator_produksi');
  const headerMeta = useMemo(() => getModuleRoleHeaderMeta('gudang_kain', currentUser), [currentUser]);
  useFormRevealAndFocus({ targetRef: subTabNavRef, revealSeq: subTabJumpSeq, focusFirstField: false, smartStickyHeader: true, arrivalSurfaceRef: subTabPanelRef });
  const triggerSmartJump = useCallback(() => setSubTabJumpSeq((s) => s + 1), []);

  useEffect(() => {
    if (!showSpkRackTab && subTab === 'scan_spk') setSubTab('stok_masuk');
  }, [showSpkRackTab, subTab]);

  useEffect(() => {
    if (navIntent?.tab !== 'gudang_kain') return;
    if (navIntent.subTab && VALID_SUBTABS.has(navIntent.subTab as GudangKainSubTab)) {
      const requested = navIntent.subTab as GudangKainSubTab;
      setSubTab(requested === 'scan_spk' && !showSpkRackTab ? 'stok_masuk' : requested);
    }
    if (navIntent.spkId) setExternalSpkId(navIntent.spkId);
    if (navIntent.statusFilter) {
      setStockJumpReq((prev) => ({ seq: (prev?.seq ?? 0) + 1, statusFilter: navIntent.statusFilter as FabricRollStatus | 'ALL', viewStyle: 'list' }));
    }
    if (navIntent.focusSection === 'smart_subtab') triggerSmartJump();
    if (navIntent.focusSection === 'scan_out_spk' && showSpkRackTab) { setSubTab('scan_spk'); setFocusScanOutSeq((seq) => seq + 1); }
    if (navIntent.openScanner === 'fabric_scan_in' && canWrite) { setSubTab('scan_spk'); setScanInTriggerSeq((seq) => seq + 1); }
    clearNavIntent();
  }, [navIntent, canWrite, showSpkRackTab, clearNavIntent, triggerSmartJump]);

  const handleNotify = useCallback((ok: boolean, text: string) => setBanner({ ok, text }), []);
  const handlePrintRolls = useCallback((rolls: FabricRoll[], motifOverride?: FabricMotif) => {
    setThermalItems(rolls.map((roll) => {
      const motif = motifOverride ?? fabricMotifs.find((m) => m.id === roll.motifId);
      const fType = motif ? fabricTypes.find((t) => t.id === motif.fabricTypeId) : undefined;
      return buildRollThermalLabel(roll, motif, fType);
    }));
    setThermalOpen(true);
  }, [fabricMotifs, fabricTypes]);

  const { warehouseRollCounts, totalActiveWarehouseRolls, stats } = useMemo(() => {
    const counts: Record<string, number> = {};
    let totalActive = 0;
    for (const r of fabricRolls) {
      if (ACTIVE_WH_ROLL.has(r.status)) {
        const whId = resolveEntityWarehouseId(r.warehouseId, warehouses);
        counts[whId] = (counts[whId] ?? 0) + 1;
        totalActive += 1;
      }
    }
    const scoped = selectedWarehouseId === 'ALL'
      ? fabricRolls
      : fabricRolls.filter((r) => resolveEntityWarehouseId(r.warehouseId, warehouses) === selectedWarehouseId || r.transitTargetWarehouseId === selectedWarehouseId);
    const inStock = scoped.filter((r) => r.status === 'in_stock');
    const pending = scoped.filter(isRollPendingWarehouseScanIn);
    const karantina = scoped.filter(isRollAwaitingSjRetur);
    const activeSpkIds = new Set(spks.filter((s) => s.status !== 'completed' && s.status !== 'cancelled').map((s) => s.id));
    const spkShortageRolls = spkMotifs.reduce((sum, sm) => {
      if (!activeSpkIds.has(sm.spkId)) return sum;
      const issued = fabricRolls.filter((r) => r.spkId === sm.spkId && r.motifId === sm.motifId && isRollUsableForSpk(r)).length;
      return sum + Math.max(0, sm.targetRolls - issued);
    }, 0);
    const scopedRawFabricRp = selectedWarehouseId === 'ALL'
      ? valuationReport.rawFabricInStockRp
      : scoped
          .filter((r) => ACTIVE_WH_ROLL.has(r.status) && resolveEntityWarehouseId(r.warehouseId, warehouses) === selectedWarehouseId)
          .reduce((s, r) => s + r.yardInitial * r.pricePerYardRp, 0);
    return {
      warehouseRollCounts: counts,
      totalActiveWarehouseRolls: totalActive,
      stats: {
        inStockCount: inStock.length,
        inStockYards: inStock.reduce((s, r) => s + r.yardInitial, 0),
        pendingCount: pending.length,
        pendingYards: pending.reduce((s, r) => s + Math.max(0, r.yardInitial - r.yardUsedInSpk - r.yardReturned), 0),
        returnFromGelarCount: pending.filter((r) => r.status === 'menunggu_kembali_rak').length,
        karantinaCount: karantina.length,
        karantinaYards: karantina.reduce((s, r) => s + r.yardReturned, 0),
        kainAlertCount: minStockAlerts.filter((a) => a.source === 'kain').length,
        spkShortageRolls,
        scopedRawFabricRp,
      },
    };
  }, [fabricRolls, spks, spkMotifs, minStockAlerts, selectedWarehouseId, valuationReport.rawFabricInStockRp, warehouses]);

  const handleSelectSubTab = (nextTab: GudangKainSubTab) => { setScanInTriggerSeq(0); setSubTab(nextTab); };
  const jumpToKainSubTab = (nextTab: GudangKainSubTab, filterPatch?: Omit<FabricStockJumpFilterRequest, 'seq'>) => {
    handleSelectSubTab(nextTab);
    if (filterPatch) setStockJumpReq((prev) => ({ seq: (prev?.seq ?? 0) + 1, ...filterPatch }));
    triggerSmartJump();
  };

  const pendingScanSpkCount = stats.pendingCount + stats.spkShortageRolls;
  const pendingSublabel = stats.returnFromGelarCount > 0
    ? `${stats.pendingCount - stats.returnFromGelarCount} baru tiba, ${stats.returnFromGelarCount} kembali rak`
    : `${formatQty(stats.pendingYards, 'Yard')} baru tiba`;

  const subTabItems: ReadonlyArray<AloraSubTabItem<GudangKainSubTab>> = [
    { id: 'stok_masuk', label: 'Stok & Kain Masuk' },
    ...(showSpkRackTab ? [{
      id: 'scan_spk' as const,
      label: canWrite ? 'Scan ke Cutting (SPK)' : 'Kesiapan Kain SPK',
      badge: pendingScanSpkCount > 0 ? <StatusBadge label={String(pendingScanSpkCount)} tone="warning" size="sm" className="alora-subtab-badge" /> : undefined,
    }] : []),
    {
      id: 'retur_supplier',
      label: 'Retur Supplier',
      badge: stats.karantinaCount > 0 ? <StatusBadge label={String(stats.karantinaCount)} tone="danger" size="sm" className="alora-subtab-badge" /> : undefined,
    },
  ];

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="alora-tactile-card flex flex-col gap-3 rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-alora-gold/35 bg-alora-navy text-alora-gold-light shadow-2xs">
            <AtelierMicroLottie kind="fabric_roll" size={30} triggerOn="hover_and_click" tone="on_dark" />
          </span>
          <div>
            <span className="alora-type-overline">{headerMeta.overline}</span>
            <h1 className="alora-type-heading mt-0.5">{headerMeta.title}</h1>
            <p className="alora-type-caption mt-1">{headerMeta.subtitle}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:self-start">
          {showFinancials && stats.kainAlertCount > 0 ? (
            <button
              type="button"
              onClick={() => jumpToKainSubTab('stok_masuk', { statusFilter: 'ALL', viewStyle: 'grid', lowStockOnly: true })}
              className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3 py-2 text-xs font-semibold tabular-nums text-alora-danger-ink hover:bg-white"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-alora-danger" />
              <span>{stats.kainAlertCount} Motif Stok Menipis</span>
            </button>
          ) : null}
          {canWrite && (
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
              <button
                type="button"
                onClick={() => { setScanInTriggerSeq(0); setSubTab('scan_spk'); setFocusScanOutSeq((seq) => seq + 1); }}
                className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-alora-linen px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-[#14171A] hover:bg-white"
              >
                <ArrowUpRight className="h-4 w-4 shrink-0 text-alora-navy" />
                <span className="sm:hidden">Scan Keluar SPK</span>
                <span className="hidden sm:inline">Ke Scan Keluar SPK</span>
              </button>
              <button
                type="button"
                onClick={() => { setScanInTriggerSeq(0); setSubTab('scan_spk'); setFocusScanPanelSeq((seq) => seq + 1); }}
                className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-2.5 sm:px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
              >
                <QrCode className="h-4 w-4 shrink-0 text-alora-gold" />
                <span className="sm:hidden">Panel Scan Roll</span>
                <span className="hidden sm:inline">Ke Panel Scan Roll</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <WarehouseSiteFilterBar
        assetKind="fabric_roll" selectedWarehouseId={selectedWarehouseId} onSelectWarehouse={setSelectedWarehouseId}
        countByWarehouseId={warehouseRollCounts} totalCount={totalActiveWarehouseRolls} unitLabel="Roll"
        canWrite={canWrite} onOpenTransfer={() => setTransferModalOpen(true)} onPrintTransfer={setPrintTransfer} onNotify={handleNotify}
      />

      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:gap-4">
        <MetricCard
          label="Roll Tersedia di Rak"
          value={`${stats.inStockCount} Roll`}
          sublabel={`${formatQty(stats.inStockYards, 'Yard')} siap pakai`}
          accent="navy"
          icon={<Layers className="h-4 w-4" />}
          onClick={() => jumpToKainSubTab('stok_masuk', { statusFilter: 'in_stock', viewStyle: 'list', lowStockOnly: false })}
        />
        <MetricCard
          label="Menunggu Scan Masuk"
          value={`${stats.pendingCount} Roll`}
          sublabel={pendingSublabel}
          accent={stats.pendingCount > 0 ? 'gold' : 'neutral'}
          icon={<Clock className="h-4 w-4" />}
          onClick={() => showSpkRackTab ? jumpToKainSubTab('scan_spk') : jumpToKainSubTab('stok_masuk', { statusFilter: 'pending_scan_in', viewStyle: 'list', lowStockOnly: false })}
        />
        <MetricCard
          label="Karantina Retur"
          value={`${stats.karantinaCount} Roll`}
          sublabel={`${formatQty(stats.karantinaYards, 'Yard')} menunggu SJ retur`}
          accent={stats.karantinaCount > 0 ? 'danger' : 'emerald'}
          icon={<RotateCcw className="h-4 w-4" />}
          onClick={() => jumpToKainSubTab('retur_supplier')}
        />
        {showFinancials ? (
          <MetricCard
            label="Valuasi Kain di Rak"
            value={formatRp(stats.scopedRawFabricRp, currentUser)}
            sublabel={stats.kainAlertCount > 0 ? `${stats.kainAlertCount} motif stok menipis` : 'Berdasarkan harga beli roll'}
            accent="gold"
            icon={<Coins className="h-4 w-4" />}
            onClick={() => navigateToTab('laporan_valuasi', { subTab: 'rekonsiliasi_aset', focusSection: 'smart_subtab' })}
          />
        ) : (
          <MetricCard
            label="Motif Stok Menipis"
            value={`${stats.kainAlertCount} Motif`}
            sublabel="Di bawah batas minimum"
            accent={stats.kainAlertCount > 0 ? 'danger' : 'emerald'}
            icon={<AlertTriangle className="h-4 w-4" />}
            onClick={() => jumpToKainSubTab('stok_masuk', { statusFilter: 'ALL', viewStyle: 'grid', lowStockOnly: stats.kainAlertCount > 0 })}
          />
        )}
      </div>

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div ref={subTabNavRef} className="scroll-mt-28 alora-sticky-jump-anchor">
        <AloraSubTabBar items={subTabItems} activeId={subTab} onSelect={handleSelectSubTab} ariaLabel="Sub-menu Gudang Kain" />
      </div>

      <div ref={subTabPanelRef} className="scroll-mt-28 alora-sticky-jump-anchor">
        {subTab === 'stok_masuk' ? (
          <div key="stok_masuk" className="alora-surface-enter space-y-5">
            {canWrite ? (
              <FabricGrnPanel
                defaultWarehouseId={selectedWarehouseId === 'ALL' ? undefined : selectedWarehouseId}
                onNotify={handleNotify} onPrintRolls={handlePrintRolls}
                onJumpToScanIn={() => { setScanInTriggerSeq(0); setSubTab('scan_spk'); setFocusScanPanelSeq((seq) => seq + 1); triggerSmartJump(); }}
              />
            ) : null}
            <FabricStockTable onPrintRolls={handlePrintRolls} canPrintQr={canPrintQr} jumpFilterRequest={stockJumpReq} warehouseFilter={selectedWarehouseId} />
          </div>
        ) : null}

        {subTab === 'scan_spk' && showSpkRackTab ? (
          <FabricScanSpkTab
            canWrite={canWrite} onNotify={handleNotify} autoOpenScanInSeq={scanInTriggerSeq}
            focusPanelSeq={focusScanPanelSeq} focusScanOutSeq={focusScanOutSeq} selectedSpkIdExternal={externalSpkId}
          />
        ) : null}

        {subTab === 'retur_supplier' ? (
          <div key="retur_supplier" className="alora-surface-enter">
            <FabricReturTab canWrite={canWrite} onNotify={handleNotify} />
          </div>
        ) : null}
      </div>

      {canPrintQr && (
        <ThermalLabelModal open={thermalOpen} heading="Cetak Label QR Roll Kain" items={thermalItems} defaultPreset="50x30" onClose={() => setThermalOpen(false)} />
      )}
      {canWrite ? (
        <WarehouseTransferModal
          open={transferModalOpen} assetKind="fabric_roll"
          initialFromWarehouseId={selectedWarehouseId === 'ALL' ? undefined : selectedWarehouseId}
          onClose={() => setTransferModalOpen(false)} onNotify={handleNotify} onPrintTransfer={setPrintTransfer}
        />
      ) : null}
      <SuratJalanTransferPrintModal transfer={printTransfer} onClose={() => setPrintTransfer(null)} />
    </div>
  );
};

export default GudangKainPage;
