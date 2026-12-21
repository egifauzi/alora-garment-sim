import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Clock, Coins, Layers, QrCode, RotateCcw } from 'lucide-react';
import {
  AloraSubTabBar, type AloraSubTabItem, AtelierMicroLottie, FeedbackBanner, MetricCard, StatusBadge, ThermalLabelModal, type ThermalLabelItem,
} from '../../components/shared';
import { SuratJalanTransferPrintModal, WarehouseSiteFilterBar, WarehouseTransferModal } from '../../components/warehouse';
import { getModuleRoleHeaderMeta } from '../../domain/roleWorkspaceBlueprint';
import { resolveActorScopedDefaultWarehouseId } from '../../domain/warehouseAccessGuards';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type FabricMotif, type FabricRoll, type FabricRollStatus, type WarehouseTransferRecord } from '../../types';
import { canViewFinancials, formatQty, formatRp, hasRoleCapability } from '../../utils/formatters';
import { persistSubTab, resolvePersistedSubTab } from '../../utils/navigationPersistence';
import { FabricGrnPanel } from './FabricGrnPanel';
import { FabricReturTab } from './FabricReturTab';
import { FabricScanSpkTab } from './FabricScanSpkTab';
import type { ScanInEntryRequest } from './fabricScanInEntryHelpers';
import { FabricStockTable, type FabricStockJumpFilterRequest } from './FabricStockTable';
import { buildRollThermalLabel } from './fabricUiHelpers';
import { computeGudangKainScopedStats, resolveGudangKainWarehouseSelection } from './gudangKainScopeHelpers';

type GudangKainSubTab = 'stok_masuk' | 'scan_spk' | 'retur_supplier';
const VALID_SUBTABS = new Set<GudangKainSubTab>(['stok_masuk', 'scan_spk', 'retur_supplier']);

export interface GudangKainPageProps { initialSubTab?: GudangKainSubTab; }

export const GudangKainPage: React.FC<GudangKainPageProps> = ({ initialSubTab }) => {
  const {
    currentUser, companySettings, warehouses, fabricTypes, fabricMotifs, fabricRolls, spks, spkMotifs,
    minStockAlerts, valuationReport, navIntent, clearNavIntent, navigateToTab,
  } = useAloraStore();
  const multiWh = isMultiWarehouseEnabled(companySettings);
  const canWrite = hasRoleCapability(currentUser, 'admin_gudang');
  const canPrintQr = canWrite || hasRoleCapability(currentUser, 'owner');
  const showFinancials = canViewFinancials(currentUser);
  const showSpkRackTab = canWrite || hasRoleCapability(currentUser, 'owner') || hasRoleCapability(currentUser, 'koordinator_produksi');
  const allowedSubTabs = useMemo<readonly GudangKainSubTab[]>(
    () => (showSpkRackTab ? ['stok_masuk', 'scan_spk', 'retur_supplier'] : ['stok_masuk', 'retur_supplier']),
    [showSpkRackTab],
  );
  const [subTab, setSubTab] = useState<GudangKainSubTab>(() => {
    if (initialSubTab && allowedSubTabs.includes(initialSubTab)) return initialSubTab;
    if (navIntent?.tab === 'gudang_kain') {
      if ((navIntent.openScanner === 'fabric_scan_in' && canWrite) || (navIntent.focusSection === 'scan_out_spk' && showSpkRackTab)) return 'scan_spk';
      if (navIntent.subTab && VALID_SUBTABS.has(navIntent.subTab as GudangKainSubTab)) {
        return allowedSubTabs.includes(navIntent.subTab as GudangKainSubTab) ? (navIntent.subTab as GudangKainSubTab) : 'stok_masuk';
      }
    }
    return resolvePersistedSubTab('gudang_kain', currentUser?.id, allowedSubTabs, 'stok_masuk');
  });
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>(() =>
    resolveActorScopedDefaultWarehouseId(currentUser, warehouses, { allowAllWhenUnset: true, assetKind: 'fabric_roll' }),
  );
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [printTransfer, setPrintTransfer] = useState<WarehouseTransferRecord | null>(null);
  const [externalSpkId, setExternalSpkId] = useState<string | undefined>(undefined);
  const [scanInTriggerSeq, setScanInTriggerSeq] = useState(0);
  const [scanInEntryRequest, setScanInEntryRequest] = useState<ScanInEntryRequest | null>(null);
  const [focusScanPanelSeq, setFocusScanPanelSeq] = useState(0);
  const [focusScanOutSeq, setFocusScanOutSeq] = useState(0);
  const [stockJumpReq, setStockJumpReq] = useState<FabricStockJumpFilterRequest | null>(null);
  const [subTabJumpSeq, setSubTabJumpSeq] = useState(0);
  const subTabNavRef = useRef<HTMLDivElement | null>(null);
  const subTabPanelRef = useRef<HTMLDivElement | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [thermalItems, setThermalItems] = useState<ThermalLabelItem[]>([]);
  const [thermalOpen, setThermalOpen] = useState(false);

  const actorScopeKey = `${currentUser?.id ?? ''}|${(currentUser?.assignedWarehouseIds ?? []).join(',')}|${currentUser?.defaultWarehouseId ?? ''}`;
  const prevActorScopeRef = useRef(actorScopeKey);

  useEffect(() => {
    const actorChanged = prevActorScopeRef.current !== actorScopeKey;
    prevActorScopeRef.current = actorScopeKey;
    setSelectedWarehouseId((prev) => resolveGudangKainWarehouseSelection({ currentSelectedId: prev, currentUser, warehouses, actorChanged }));
  }, [actorScopeKey, currentUser, warehouses]);

  const headerMeta = useMemo(() => getModuleRoleHeaderMeta('gudang_kain', currentUser), [currentUser]);
  useFormRevealAndFocus({ targetRef: subTabNavRef, revealSeq: subTabJumpSeq, focusFirstField: false, smartStickyHeader: true, arrivalSurfaceRef: subTabPanelRef });
  const triggerSmartJump = useCallback(() => setSubTabJumpSeq((s) => s + 1), []);

  useEffect(() => { if (!showSpkRackTab && subTab === 'scan_spk') setSubTab('stok_masuk'); }, [showSpkRackTab, subTab]);
  useEffect(() => {
    if (currentUser?.id && allowedSubTabs.includes(subTab)) persistSubTab('gudang_kain', currentUser.id, subTab);
  }, [currentUser?.id, subTab, allowedSubTabs]);

  useEffect(() => {
    if (navIntent?.tab !== 'gudang_kain') return;
    if (navIntent.subTab && VALID_SUBTABS.has(navIntent.subTab as GudangKainSubTab)) {
      const requested = navIntent.subTab as GudangKainSubTab;
      setSubTab(requested === 'scan_spk' && !showSpkRackTab ? 'stok_masuk' : requested);
    }
    if (navIntent.spkId) setExternalSpkId(navIntent.spkId);
    if (navIntent.statusFilter) {
      setStockJumpReq((prev) => ({ seq: (prev?.seq ?? 0) + 1, statusFilter: navIntent.statusFilter as FabricRollStatus | 'ALL' }));
    }
    if (navIntent.focusSection === 'smart_subtab') triggerSmartJump();
    if (navIntent.focusSection === 'scan_out_spk' && showSpkRackTab) { setSubTab('scan_spk'); setFocusScanOutSeq((seq) => seq + 1); }
    if (navIntent.openScanner === 'fabric_scan_in' && canWrite) { setSubTab('scan_spk'); setScanInTriggerSeq((seq) => seq + 1); }
    clearNavIntent();
  }, [navIntent, canWrite, showSpkRackTab, clearNavIntent, triggerSmartJump]);

  const effectiveWarehouseId = multiWh ? selectedWarehouseId : 'ALL';
  const handleNotify = useCallback((ok: boolean, text: string) => setBanner({ ok, text }), []);
  const handlePrintRolls = useCallback((rolls: FabricRoll[], motifOverride?: FabricMotif) => {
    setThermalItems(rolls.map((roll) => {
      const motif = motifOverride ?? fabricMotifs.find((m) => m.id === roll.motifId);
      const fType = motif ? fabricTypes.find((t) => t.id === motif.fabricTypeId) : undefined;
      return buildRollThermalLabel(roll, motif, fType, multiWh ? warehouses : '');
    }));
    setThermalOpen(true);
  }, [fabricMotifs, fabricTypes, warehouses, multiWh]);

  const { warehouseRollCounts, totalActiveWarehouseRolls, stats } = useMemo(
    () => computeGudangKainScopedStats({
      warehouses, fabricMotifs, fabricRolls, spks, spkMotifs, minStockAlerts,
      selectedWarehouseId: effectiveWarehouseId, valuationRawFabricRp: valuationReport.rawFabricInStockRp,
    }),
    [warehouses, fabricMotifs, fabricRolls, spks, spkMotifs, minStockAlerts, effectiveWarehouseId, valuationReport.rawFabricInStockRp],
  );

  const handleSelectSubTab = (nextTab: GudangKainSubTab) => { setScanInTriggerSeq(0); setSubTab(nextTab); };
  const handleScanTerimaRetur = useCallback((req: { warehouseId?: string }) => {
    setScanInEntryRequest((prev) => ({ seq: (prev?.seq ?? 0) + 1, entryType: 'return_defective_gelar', warehouseId: req.warehouseId }));
    setScanInTriggerSeq((seq) => seq + 1);
    setSubTab('scan_spk');
    triggerSmartJump();
  }, [triggerSmartJump]);
  const handleScanInEntryHandled = useCallback(() => setScanInEntryRequest(null), []);
  const returTabBadgeCount = stats.pickupReturCount + stats.karantinaCount;
  const openMotifDirectory = useCallback((stockStatus: 'all' | 'minimum') => {
    navigateToTab('dashboard', {
      focusSection: 'inventory_directory', directoryCategory: 'kain', directoryStockStatus: stockStatus,
      ...(multiWh ? { directoryWarehouseId: effectiveWarehouseId === 'ALL' ? 'all' : effectiveWarehouseId } : {}),
    });
  }, [navigateToTab, multiWh, effectiveWarehouseId]);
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
      badge: returTabBadgeCount > 0 ? <StatusBadge label={String(returTabBadgeCount)} tone="danger" size="sm" className="alora-subtab-badge" /> : undefined,
    },
  ];

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="alora-tactile-surface flex flex-col gap-3 rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:flex-row sm:items-start sm:justify-between sm:p-5">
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
        <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto sm:shrink-0 sm:gap-2 sm:self-start">
          {showFinancials && stats.kainAlertCount > 0 ? (
            <button
              type="button"
              data-testid="gudang-kain-low-stock-pill"
              onClick={() => openMotifDirectory('minimum')}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3 py-2 text-xs font-semibold tabular-nums text-alora-danger-ink hover:bg-white sm:min-h-10 sm:w-auto"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-alora-danger" />
              <span>{stats.kainAlertCount} Motif Stok Menipis</span>
            </button>
          ) : null}
          {canWrite && (
            <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto">
              <button
                type="button"
                onClick={() => { setScanInTriggerSeq(0); setSubTab('scan_spk'); setFocusScanOutSeq((seq) => seq + 1); }}
                className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-alora-linen px-2 py-2 text-[0.6875rem] font-semibold text-[#14171A] hover:bg-white sm:min-h-10 sm:px-3.5 sm:text-xs"
              >
                <ArrowUpRight className="h-4 w-4 shrink-0 text-alora-navy" />
                <span className="sm:hidden">Scan Keluar SPK</span>
                <span className="hidden sm:inline">Ke Scan Keluar SPK</span>
              </button>
              <button
                type="button"
                onClick={() => { setScanInTriggerSeq(0); setSubTab('scan_spk'); setFocusScanPanelSeq((seq) => seq + 1); }}
                className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light sm:min-h-10 sm:px-4 sm:text-xs"
              >
                <QrCode className="h-4 w-4 shrink-0 text-alora-gold" />
                <span className="sm:hidden">Panel Scan Roll</span>
                <span className="hidden sm:inline">Ke Panel Scan Roll</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {multiWh ? (
        <WarehouseSiteFilterBar
          assetKind="fabric_roll" selectedWarehouseId={effectiveWarehouseId} onSelectWarehouse={setSelectedWarehouseId}
          countByWarehouseId={warehouseRollCounts} totalCount={totalActiveWarehouseRolls} unitLabel="Roll"
          canWrite={canWrite} onOpenTransfer={() => setTransferModalOpen(true)} onPrintTransfer={setPrintTransfer} onNotify={handleNotify}
        />
      ) : null}

      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:gap-4">
        <MetricCard
          label="Roll Tersedia di Rak"
          value={`${stats.inStockCount} Roll`}
          sublabel={`${formatQty(stats.inStockYards, 'Yard')} siap pakai`}
          accent="navy"
          icon={<Layers className="h-4 w-4" />}
          onClick={() => jumpToKainSubTab('stok_masuk', { statusFilter: 'in_stock' })}
        />
        <MetricCard
          label="Menunggu Scan Masuk"
          value={`${stats.pendingCount} Roll`}
          sublabel={pendingSublabel}
          accent={stats.pendingCount > 0 ? 'gold' : 'neutral'}
          icon={<Clock className="h-4 w-4" />}
          onClick={() => showSpkRackTab ? jumpToKainSubTab('scan_spk') : jumpToKainSubTab('stok_masuk', { statusFilter: 'pending_scan_in' })}
        />
        <MetricCard
          label="Di Rak Retur"
          value={`${stats.karantinaCount} Roll`}
          sublabel={stats.pickupReturCount > 0 ? `${formatQty(stats.karantinaYards, 'Yard')} menunggu SJ • ${stats.pickupReturCount} roll cacat menunggu dijemput` : `${formatQty(stats.karantinaYards, 'Yard')} menunggu SJ retur`}
          accent={returTabBadgeCount > 0 ? 'danger' : 'emerald'}
          icon={<RotateCcw className="h-4 w-4" />}
          onClick={() => jumpToKainSubTab('retur_supplier')}
        />
        {showFinancials ? (
          <MetricCard
            label="Total Valuasi Kain"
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
            onClick={() => openMotifDirectory(stats.kainAlertCount > 0 ? 'minimum' : 'all')}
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
                defaultWarehouseId={effectiveWarehouseId === 'ALL' ? undefined : effectiveWarehouseId}
                onNotify={handleNotify} onPrintRolls={handlePrintRolls}
                onJumpToScanIn={() => { setScanInTriggerSeq(0); setSubTab('scan_spk'); setFocusScanPanelSeq((seq) => seq + 1); triggerSmartJump(); }}
              />
            ) : null}
            <FabricStockTable onPrintRolls={handlePrintRolls} onOpenMotifDirectory={() => openMotifDirectory('all')} canPrintQr={canPrintQr} jumpFilterRequest={stockJumpReq} warehouseFilter={effectiveWarehouseId} />
          </div>
        ) : null}

        {subTab === 'scan_spk' && showSpkRackTab ? (
          <FabricScanSpkTab
            canWrite={canWrite} warehouseFilter={effectiveWarehouseId} onNotify={handleNotify}
            autoOpenScanInSeq={scanInTriggerSeq} focusPanelSeq={focusScanPanelSeq}
            focusScanOutSeq={focusScanOutSeq} selectedSpkIdExternal={externalSpkId}
            scanInEntryRequest={scanInEntryRequest} onScanInEntryRequestHandled={handleScanInEntryHandled}
          />
        ) : null}

        {subTab === 'retur_supplier' ? (
          <div key="retur_supplier" className="alora-surface-enter">
            <FabricReturTab canWrite={canWrite} warehouseFilter={effectiveWarehouseId} onNotify={handleNotify} onScanTerimaRetur={handleScanTerimaRetur} />
          </div>
        ) : null}
      </div>

      {canPrintQr && (
        <ThermalLabelModal open={thermalOpen} heading="Cetak Label QR Roll Kain" items={thermalItems} defaultPreset="50x30" onClose={() => setThermalOpen(false)} />
      )}
      {canWrite && multiWh ? (
        <WarehouseTransferModal
          open={transferModalOpen} assetKind="fabric_roll"
          initialFromWarehouseId={effectiveWarehouseId === 'ALL' ? undefined : effectiveWarehouseId}
          onClose={() => setTransferModalOpen(false)} onNotify={handleNotify} onPrintTransfer={setPrintTransfer}
        />
      ) : null}
      {multiWh ? <SuratJalanTransferPrintModal transfer={printTransfer} onClose={() => setPrintTransfer(null)} /> : null}
    </div>
  );
};

export default GudangKainPage;
