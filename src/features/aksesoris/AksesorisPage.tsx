import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowDownUp, ClipboardList, Coins, Package, Plus } from 'lucide-react';
import {
  AloraSelect, type AloraSelectOption, AloraSubTabBar, type AloraSubTabItem,
  AtelierMicroLottie, EntityThumbnail, FeedbackBanner, getInventoryCategoryIconUri, MetricCard, StatusBadge,
} from '../../components/shared';
import { SuratJalanTransferPrintModal, WarehouseSiteFilterBar, WarehouseTransferModal } from '../../components/warehouse';
import { getModuleRoleHeaderMeta } from '../../domain/roleWorkspaceBlueprint';
import { filterWarehousesForActor, isWarehouseUnrestrictedActor, resolveActorScopedDefaultWarehouseId } from '../../domain/warehouseAccessGuards';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type InventoryCategory, type WarehouseTransferRecord } from '../../types';
import { canViewFinancials, formatQty, formatRp, hasRoleCapability } from '../../utils/formatters';
import { persistSubTab, resolvePersistedSubTab } from '../../utils/navigationPersistence';
import { computeAksesorisScopedMetrics } from './aksesorisWarehouseKpi';
import { InventoryActionModal, type InventoryModalMode } from './InventoryActionModal';
import { InventoryMasterTableCard } from './InventoryMasterTableCard';
import { StorageQuotaStatusBar } from './InventorySamplePhotoField';
import { InventoryTxLogTable } from './InventoryTxLogTable';

type AksesorisSubTab = 'daftar_barang' | 'mutasi' | 'opname';
const AKSESORIS_SUBTABS: readonly AksesorisSubTab[] = ['daftar_barang', 'mutasi', 'opname'];
const VALID_AKSESORIS_SUBTABS = new Set<AksesorisSubTab>(AKSESORIS_SUBTABS);

export interface AksesorisPageProps { initialSubTab?: AksesorisSubTab; initialSearch?: string; }

export const AksesorisPage: React.FC<AksesorisPageProps> = ({ initialSubTab, initialSearch }) => {
  const {
    currentUser, companySettings, navIntent, clearNavIntent, navigateToTab, inventoryItems, inventoryTransactions,
    warehouses, valuationReport, storageQuota, storageQuotaExceeded,
  } = useAloraStore();
  const multiWh = isMultiWarehouseEnabled(companySettings);

  const [subTab, setSubTab] = useState<AksesorisSubTab>(() => {
    if (initialSubTab && VALID_AKSESORIS_SUBTABS.has(initialSubTab)) return initialSubTab;
    if (navIntent?.tab === 'aksesoris_sparepart' && navIntent.subTab && VALID_AKSESORIS_SUBTABS.has(navIntent.subTab as AksesorisSubTab)) {
      return navIntent.subTab as AksesorisSubTab;
    }
    return resolvePersistedSubTab('aksesoris_sparepart', currentUser?.id, AKSESORIS_SUBTABS, 'daftar_barang');
  });
  const [subTabJumpSeq, setSubTabJumpSeq] = useState(0);
  const subTabNavRef = useRef<HTMLDivElement | null>(null);
  const subTabPanelRef = useRef<HTMLDivElement | null>(null);
  const [search, setSearch] = useState(initialSearch ?? '');
  const [catFilter, setCatFilter] = useState<InventoryCategory | 'ALL'>('ALL');
  const [warehouseFilter, setWarehouseFilter] = useState<string>(() =>
    resolveActorScopedDefaultWarehouseId(currentUser, warehouses, { allowAllWhenUnset: true, assetKind: 'accessory' }),
  );
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [quickItemId, setQuickItemId] = useState(inventoryItems[0]?.id ?? '');
  const [modal, setModal] = useState<InventoryModalMode | null>(null);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [printTransfer, setPrintTransfer] = useState<WarehouseTransferRecord | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const actorScopeKey = `${currentUser?.id ?? ''}__${currentUser?.defaultWarehouseId ?? ''}__${(currentUser?.assignedWarehouseIds ?? []).join(',')}`;
  const prevActorScopeRef = useRef(actorScopeKey);
  useEffect(() => {
    const nextDefault = resolveActorScopedDefaultWarehouseId(currentUser, warehouses, { allowAllWhenUnset: true, assetKind: 'accessory' });
    if (prevActorScopeRef.current !== actorScopeKey) {
      prevActorScopeRef.current = actorScopeKey;
      setWarehouseFilter(nextDefault);
      return;
    }
    setWarehouseFilter((prev) => {
      if (prev === 'ALL') return isWarehouseUnrestrictedActor(currentUser) ? 'ALL' : nextDefault;
      const allowed = filterWarehousesForActor(currentUser, warehouses).some((w) => w.supportsAccessories && w.id === prev);
      return allowed ? prev : nextDefault;
    });
  }, [actorScopeKey, currentUser, warehouses]);

  const canWrite = hasRoleCapability(currentUser, 'admin_inventory');
  const showFinancials = canViewFinancials(currentUser);
  const headerMeta = useMemo(() => getModuleRoleHeaderMeta('aksesoris_sparepart', currentUser), [currentUser]);
  const showQuotaAboveWorkspace = storageQuotaExceeded || storageQuota.usagePercent >= 80;
  useFormRevealAndFocus({ targetRef: subTabNavRef, revealSeq: subTabJumpSeq, focusFirstField: false, smartStickyHeader: true, arrivalSurfaceRef: subTabPanelRef });
  const triggerSmartJump = useCallback(() => setSubTabJumpSeq((s) => s + 1), []);
  const handleNotify = useCallback((ok: boolean, text: string) => setBanner({ ok, text }), []);

  useEffect(() => { if (currentUser?.id) persistSubTab('aksesoris_sparepart', currentUser.id, subTab); }, [currentUser?.id, subTab]);

  useEffect(() => {
    if (navIntent?.tab !== 'aksesoris_sparepart') return;
    if (navIntent.subTab && VALID_AKSESORIS_SUBTABS.has(navIntent.subTab as AksesorisSubTab)) {
      setSubTab(navIntent.subTab as AksesorisSubTab);
      if (navIntent.focusSection === 'smart_subtab') triggerSmartJump();
    }
    clearNavIntent();
  }, [navIntent, clearNavIntent, triggerSmartJump]);

  useEffect(() => {
    if (inventoryItems.length === 0) { if (quickItemId !== '') setQuickItemId(''); }
    else if (!inventoryItems.some((i) => i.id === quickItemId)) setQuickItemId(inventoryItems[0].id);
    if ((modal?.kind === 'tx' || modal?.kind === 'edit_item' || modal?.kind === 'set_price') && !inventoryItems.some((i) => i.id === modal.item.id)) {
      setModal(null);
    }
  }, [inventoryItems, quickItemId, modal]);

  const effectiveWarehouseFilter = multiWh ? warehouseFilter : 'ALL';
  const metrics = useMemo(
    () => computeAksesorisScopedMetrics({
      items: inventoryItems, transactions: inventoryTransactions, warehouses,
      warehouseFilter: effectiveWarehouseFilter, globalValuationRp: valuationReport.accessoriesInStockRp,
    }),
    [inventoryItems, inventoryTransactions, warehouses, effectiveWarehouseFilter, valuationReport.accessoriesInStockRp],
  );

  const selectedQuickItem = useMemo(
    () => inventoryItems.find((i) => i.id === quickItemId) ?? inventoryItems[0] ?? null,
    [inventoryItems, quickItemId],
  );

  const quickItemOptions = useMemo<AloraSelectOption[]>(
    () => [
      { value: '', label: '-- Pilih Barang --' },
      ...inventoryItems.map((it) => ({
        value: it.id,
        label: `${it.skuCode} — ${it.name} (Stok: ${formatQty(it.currentStock, it.unit)})`,
        thumbnailSrc: it.photoUrl || getInventoryCategoryIconUri(it.category),
        thumbnailAlt: it.name,
        thumbnailInitials: it.skuCode,
        showThumbnail: true,
      })),
    ],
    [inventoryItems],
  );

  const handleSelectSubTab = (nextTab: AksesorisSubTab) => {
    setSubTab(nextTab);
  };
  const showMasterTable = subTab === 'daftar_barang' || (subTab === 'opname' && canWrite);
  const subTabItems: ReadonlyArray<AloraSubTabItem<AksesorisSubTab>> = [
    {
      id: 'daftar_barang',
      label: 'Daftar Barang',
      badge: metrics.criticalCount > 0 ? <StatusBadge label={`${metrics.criticalCount} Menipis`} tone="danger" size="sm" className="alora-subtab-badge" /> : undefined,
    },
    { id: 'mutasi', label: canWrite ? 'Mutasi Masuk/Keluar' : 'Riwayat Mutasi' },
    { id: 'opname', label: canWrite ? 'Stock Opname' : 'Riwayat Opname' },
  ];

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="alora-tactile-surface flex flex-col gap-3 rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-alora-gold/35 bg-alora-navy text-alora-gold-light shadow-2xs">
            <AtelierMicroLottie kind="warehouse_transfer" size={30} triggerOn="hover_and_click" tone="on_dark" />
          </span>
          <div>
            <span className="alora-type-overline">{headerMeta.overline}</span>
            <h1 className="alora-type-heading mt-0.5">{headerMeta.title}</h1>
            <p className="alora-type-caption mt-1">{headerMeta.subtitle}</p>
          </div>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setModal({ kind: 'add_item' })}
            className="inline-flex min-h-11 sm:min-h-10 sm:self-center items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
          >
            <Plus className="h-4 w-4 text-alora-gold" />
            <span>Tambah Barang Baru</span>
          </button>
        )}
      </div>

      {multiWh ? (
        <WarehouseSiteFilterBar
          assetKind="accessory"
          selectedWarehouseId={effectiveWarehouseFilter}
          onSelectWarehouse={setWarehouseFilter}
          countByWarehouseId={metrics.skuCountByWarehouseId}
          totalCount={inventoryItems.length}
          unitLabel="SKU"
          canWrite={canWrite}
          onOpenTransfer={() => setTransferModalOpen(true)}
          onPrintTransfer={setPrintTransfer}
          onNotify={handleNotify}
        />
      ) : null}

      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:gap-4">
        <MetricCard
          label="Total Jenis Barang"
          value={`${metrics.displayedItemCount} Item`}
          sublabel={metrics.isBranchScoped ? `Tersedia di ${metrics.activeWarehouseName}` : 'Benang, kancing, label & jarum'}
          accent="navy"
          icon={<Package className="h-4 w-4" />}
          onClick={() => { setCriticalOnly(false); setCatFilter('ALL'); setSubTab('daftar_barang'); triggerSmartJump(); }}
        />
        <MetricCard
          label="Barang Stok Menipis"
          value={`${metrics.criticalCount} Item`}
          sublabel="Perlu pengajuan pembelian"
          accent={metrics.criticalCount > 0 ? 'danger' : 'emerald'}
          icon={<AlertTriangle className="h-4 w-4" />}
          onClick={() => { setCriticalOnly(metrics.criticalCount > 0); setCatFilter('ALL'); setSubTab('daftar_barang'); triggerSmartJump(); }}
        />
        <MetricCard
          label="Riwayat Mutasi"
          value={`${metrics.scopedTxCount} Catatan`}
          sublabel="Masuk, keluar, retur & opname"
          accent="neutral"
          icon={<ArrowDownUp className="h-4 w-4" />}
          onClick={() => { setSubTab('mutasi'); triggerSmartJump(); }}
        />
        {showFinancials ? (
          <MetricCard
            label="Valuasi Aksesoris & Part"
            value={formatRp(metrics.valuationRp, currentUser)}
            sublabel={metrics.isBranchScoped ? `Stok ${metrics.activeWarehouseName} (Global ${formatRp(valuationReport.accessoriesInStockRp, currentUser)})` : 'Nilai persediaan gudang'}
            accent="gold"
            icon={<Coins className="h-4 w-4" />}
            onClick={() => navigateToTab('laporan_valuasi', { subTab: 'rekonsiliasi_aset', focusSection: 'smart_subtab' })}
          />
        ) : (
          <MetricCard
            label="Distribusi ke SPK"
            value={`${metrics.spkAllocationCount} Kali`}
            sublabel="Alokasi seri produksi"
            accent="emerald"
            icon={<ClipboardList className="h-4 w-4" />}
            onClick={() => { setSubTab('mutasi'); triggerSmartJump(); }}
          />
        )}
      </div>

      {showQuotaAboveWorkspace ? <StorageQuotaStatusBar quota={storageQuota} exceeded={storageQuotaExceeded} /> : null}
      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div ref={subTabNavRef} className="scroll-mt-28 alora-sticky-jump-anchor">
        <AloraSubTabBar items={subTabItems} activeId={subTab} onSelect={handleSelectSubTab} ariaLabel="Sub-menu Aksesoris dan Sparepart" />
      </div>

      <div ref={subTabPanelRef} key={subTab} className="alora-surface-enter scroll-mt-28 alora-sticky-jump-anchor space-y-5">
        {subTab === 'mutasi' && canWrite ? (
          <div className="rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <ArrowDownUp className="h-4 w-4 text-alora-navy" />
              <h3 className="alora-type-subheading">Catat Mutasi Masuk, Keluar Produksi, atau Retur SPK</h3>
            </div>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
              <div className="flex-1">
                <label htmlFor="aksesoris-quick-item" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Pilih Barang Aksesoris / Sparepart
                </label>
                <div className="flex items-center gap-2.5">
                  {selectedQuickItem ? (
                    <EntityThumbnail
                      src={selectedQuickItem.photoUrl}
                      fallbackSrc={getInventoryCategoryIconUri(selectedQuickItem.category)}
                      alt={selectedQuickItem.name}
                      fallbackCode={selectedQuickItem.skuCode}
                      size="md"
                    />
                  ) : null}
                  <AloraSelect
                    id="aksesoris-quick-item"
                    value={selectedQuickItem?.id ?? ''}
                    onChange={(e) => setQuickItemId(e.target.value)}
                    options={quickItemOptions}
                    searchable
                    searchPlaceholder="Cari SKU, nama aksesoris, atau part..."
                    showSelectedThumbnail
                    className="min-w-0 flex-1 font-semibold"
                  />
                </div>
              </div>
              <div className="grid w-full grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2">
                <button
                  type="button" disabled={!selectedQuickItem}
                  onClick={() => selectedQuickItem && setModal({ kind: 'tx', txType: 'in', item: selectedQuickItem })}
                  className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-success-border bg-alora-success-soft px-2 py-2 text-[0.6875rem] font-semibold text-alora-success-ink hover:bg-alora-success-badge disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-3.5 sm:text-xs"
                >
                  + Stok Masuk
                </button>
                <button
                  type="button" disabled={!selectedQuickItem}
                  onClick={() => selectedQuickItem && setModal({ kind: 'tx', txType: 'out', item: selectedQuickItem })}
                  className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-3.5 sm:text-xs"
                >
                  - Keluar Produksi
                </button>
                <button
                  type="button" disabled={!selectedQuickItem}
                  onClick={() => selectedQuickItem && setModal({ kind: 'tx', txType: 'return_from_spk', item: selectedQuickItem })}
                  className="col-span-2 inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-[#14171A] hover:border-alora-navy disabled:cursor-not-allowed disabled:opacity-45 sm:col-span-1 sm:min-h-10 sm:px-3.5 sm:text-xs"
                >
                  Retur dari SPK
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {showMasterTable ? (
          <InventoryMasterTableCard
            items={inventoryItems}
            totalCount={inventoryItems.length}
            search={search}
            onChangeSearch={setSearch}
            catFilter={catFilter}
            onChangeCatFilter={setCatFilter}
            warehouseFilter={effectiveWarehouseFilter}
            warehouses={warehouses}
            criticalOnly={criticalOnly}
            onChangeCriticalOnly={setCriticalOnly}
            criticalCount={metrics.criticalCount}
            canWrite={canWrite}
            showFinancials={showFinancials}
            currentUser={currentUser}
            opnameFocus={subTab === 'opname'}
            onOpenModal={setModal}
          />
        ) : null}

        {subTab !== 'daftar_barang' ? (
          <InventoryTxLogTable onlyOpname={subTab === 'opname'} warehouseFilter={effectiveWarehouseFilter} />
        ) : null}
      </div>

      {!showQuotaAboveWorkspace ? <StorageQuotaStatusBar quota={storageQuota} exceeded={storageQuotaExceeded} /> : null}

      {(canWrite || showFinancials) && (
        <InventoryActionModal
          modal={modal}
          defaultWarehouseId={effectiveWarehouseFilter !== 'ALL' ? effectiveWarehouseFilter : undefined}
          onNotify={handleNotify}
          onClose={() => setModal(null)}
        />
      )}

      {canWrite && multiWh ? (
        <WarehouseTransferModal
          open={transferModalOpen}
          assetKind="accessory"
          initialFromWarehouseId={effectiveWarehouseFilter !== 'ALL' ? effectiveWarehouseFilter : undefined}
          onNotify={handleNotify}
          onPrintTransfer={setPrintTransfer}
          onClose={() => setTransferModalOpen(false)}
        />
      ) : null}
      {multiWh ? <SuratJalanTransferPrintModal transfer={printTransfer} onClose={() => setPrintTransfer(null)} /> : null}
    </div>
  );
};

export default AksesorisPage;
