import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowDownUp, ClipboardList, Coins, Package, Plus } from 'lucide-react';
import {
  AloraSelect,
  type AloraSelectOption,
  EntityThumbnail,
  FeedbackBanner,
  getInventoryCategoryIconUri,
  MetricCard,
  ReadOnlyTag,
  StatusBadge,
} from '../../components/shared';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import type { InventoryCategory } from '../../types';
import {
  canViewFinancials,
  formatQty,
  formatRp,
  hasRoleCapability,
} from '../../utils/formatters';
import { InventoryActionModal, type InventoryModalMode } from './InventoryActionModal';
import { InventoryMasterTableCard } from './InventoryMasterTableCard';
import { StorageQuotaStatusBar } from './InventorySamplePhotoField';
import { InventoryTxLogTable } from './InventoryTxLogTable';

type AksesorisSubTab = 'daftar_barang' | 'mutasi' | 'opname';

const VALID_AKSESORIS_SUBTABS = new Set<AksesorisSubTab>([
  'daftar_barang',
  'mutasi',
  'opname',
]);

export interface AksesorisPageProps {
  initialSubTab?: AksesorisSubTab;
  initialSearch?: string;
}

export const AksesorisPage: React.FC<AksesorisPageProps> = ({ initialSubTab, initialSearch }) => {
  const {
    currentUser,
    navIntent,
    clearNavIntent,
    inventoryItems,
    inventoryTransactions,
    valuationReport,
    storageQuota,
    storageQuotaExceeded,
  } = useAloraStore();

  const [subTab, setSubTab] = useState<AksesorisSubTab>(initialSubTab ?? 'daftar_barang');
  const [subTabRevealSeq, setSubTabRevealSeq] = useState(0);
  const subTabPanelRef = useRef<HTMLDivElement | null>(null);
  const [search, setSearch] = useState(initialSearch ?? '');
  const [catFilter, setCatFilter] = useState<InventoryCategory | 'ALL'>('ALL');
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [quickItemId, setQuickItemId] = useState(inventoryItems[0]?.id ?? '');
  const [modal, setModal] = useState<InventoryModalMode | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const canWrite = hasRoleCapability(currentUser, 'admin_inventory');
  const showFinancials = canViewFinancials(currentUser);
  const showQuotaAboveWorkspace = storageQuotaExceeded || storageQuota.usagePercent >= 80;

  useFormRevealAndFocus({ targetRef: subTabPanelRef, revealSeq: subTabRevealSeq });

  useEffect(() => {
    if (navIntent?.tab !== 'aksesoris_sparepart') return;
    if (
      navIntent.subTab &&
      VALID_AKSESORIS_SUBTABS.has(navIntent.subTab as AksesorisSubTab)
    ) {
      setSubTab(navIntent.subTab as AksesorisSubTab);
      setSubTabRevealSeq((seq) => seq + 1);
    }
    clearNavIntent();
  }, [navIntent, clearNavIntent]);

  useEffect(() => {
    if (inventoryItems.length === 0) {
      if (quickItemId !== '') setQuickItemId('');
    } else if (!inventoryItems.some((i) => i.id === quickItemId)) {
      setQuickItemId(inventoryItems[0].id);
    }
    if (
      (modal?.kind === 'tx' || modal?.kind === 'edit_item') &&
      !inventoryItems.some((i) => i.id === modal.item.id)
    ) {
      setModal(null);
    }
  }, [inventoryItems, quickItemId, modal]);

  const criticalCount = useMemo(
    () => inventoryItems.filter((i) => i.currentStock <= i.minStock).length,
    [inventoryItems]
  );

  const spkAllocationCount = useMemo(
    () => inventoryTransactions.filter((t) => t.allocationTarget === 'spk').length,
    [inventoryTransactions]
  );

  const selectedQuickItem = useMemo(
    () => inventoryItems.find((i) => i.id === quickItemId) ?? inventoryItems[0] ?? null,
    [inventoryItems, quickItemId]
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
    [inventoryItems]
  );

  const showMasterTable = subTab === 'daftar_barang' || (subTab === 'opname' && canWrite);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div>
          <span className="alora-type-overline">Gudang Pendukung Produksi</span>
          <h1 className="alora-type-heading mt-0.5">
            Persediaan Aksesoris, Label &amp; Sparepart Mesin
          </h1>
          <p className="alora-type-caption mt-1">
            Pemantauan stok minimum, alokasi seri SPK, retur sisa produksi, dan penyesuaian stock opname.
          </p>
        </div>
        {canWrite ? (
          <button
            type="button"
            onClick={() => setModal({ kind: 'add_item' })}
            className="inline-flex min-h-11 sm:min-h-10 sm:self-center items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
          >
            <Plus className="h-4 w-4 text-alora-gold" />
            <span>Tambah Barang Baru</span>
          </button>
        ) : (
          <ReadOnlyTag
            title="Input khusus Admin Inventory"
            className="self-start sm:self-start"
          />
        )}
      </div>

      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <MetricCard
          label="Total Jenis Barang"
          value={`${inventoryItems.length} Item`}
          sublabel="Benang, kancing, label & jarum"
          accent="navy"
          icon={<Package className="h-4 w-4" />}
        />
        <MetricCard
          label="Barang Stok Menipis"
          value={`${criticalCount} Item`}
          sublabel="Perlu pengajuan pembelian"
          accent={criticalCount > 0 ? 'danger' : 'emerald'}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <MetricCard
          label="Riwayat Mutasi"
          value={`${inventoryTransactions.length} Catatan`}
          sublabel="Masuk, keluar, retur & opname"
          accent="neutral"
          icon={<ArrowDownUp className="h-4 w-4" />}
        />
        {showFinancials ? (
          <MetricCard
            label="Valuasi Aksesoris & Part"
            value={formatRp(valuationReport.accessoriesInStockRp, currentUser)}
            sublabel="Nilai persediaan gudang"
            accent="gold"
            icon={<Coins className="h-4 w-4" />}
          />
        ) : (
          <MetricCard
            label="Distribusi ke SPK"
            value={`${spkAllocationCount} Kali`}
            sublabel="Alokasi seri produksi"
            accent="emerald"
            icon={<ClipboardList className="h-4 w-4" />}
          />
        )}
      </div>

      {showQuotaAboveWorkspace ? (
        <StorageQuotaStatusBar quota={storageQuota} exceeded={storageQuotaExceeded} />
      ) : null}

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="alora-subtab-track no-scrollbar" role="tablist" aria-label="Sub-menu Aksesoris dan Sparepart">
        {(
          [
            {
              id: 'daftar_barang',
              label: 'Daftar Barang',
              badge: criticalCount > 0 ? `${criticalCount} Menipis` : undefined,
            },
            { id: 'mutasi', label: 'Mutasi Masuk/Keluar' },
            { id: 'opname', label: 'Stock Opname' },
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
                setSubTabRevealSeq((seq) => seq + 1);
              }}
              className="alora-subtab-btn"
            >
              <span className="alora-subtab-label">{tab.label}</span>
              {'badge' in tab && tab.badge ? (
                <StatusBadge label={tab.badge} tone="danger" />
              ) : null}
            </button>
          );
        })}
      </div>

      <div ref={subTabPanelRef} key={subTab} className="alora-surface-enter scroll-mt-28 space-y-5">
        {subTab === 'mutasi' && canWrite ? (
          <div className="rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <ArrowDownUp className="h-4 w-4 text-alora-navy" />
              <h3 className="alora-type-subheading">
                Catat Mutasi Masuk, Keluar Produksi, atau Retur SPK
              </h3>
            </div>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
              <div className="flex-1">
                <label
                  htmlFor="aksesoris-quick-item"
                  className="mb-1.5 block text-xs font-semibold text-[#14171A]"
                >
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
                    showSelectedThumbnail
                    className="min-w-0 flex-1 font-semibold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  disabled={!selectedQuickItem}
                  onClick={() =>
                    selectedQuickItem && setModal({ kind: 'tx', txType: 'in', item: selectedQuickItem })
                  }
                  className="min-h-11 sm:min-h-10 rounded-xl border border-alora-success-border bg-alora-success-soft px-4 py-2 text-xs font-semibold text-alora-success-ink hover:bg-alora-success-badge disabled:cursor-not-allowed disabled:opacity-45"
                >
                  + Stok Masuk
                </button>
                <button
                  type="button"
                  disabled={!selectedQuickItem}
                  onClick={() =>
                    selectedQuickItem && setModal({ kind: 'tx', txType: 'out', item: selectedQuickItem })
                  }
                  className="min-h-11 sm:min-h-10 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
                >
                  - Keluar Produksi
                </button>
                <button
                  type="button"
                  disabled={!selectedQuickItem}
                  onClick={() =>
                    selectedQuickItem &&
                    setModal({ kind: 'tx', txType: 'return_from_spk', item: selectedQuickItem })
                  }
                  className="min-h-11 sm:min-h-10 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#14171A] hover:border-alora-navy disabled:cursor-not-allowed disabled:opacity-45"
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
            criticalOnly={criticalOnly}
            onChangeCriticalOnly={setCriticalOnly}
            criticalCount={criticalCount}
            canWrite={canWrite}
            showFinancials={showFinancials}
            currentUser={currentUser}
            opnameFocus={subTab === 'opname'}
            onOpenModal={setModal}
          />
        ) : null}

        {subTab !== 'daftar_barang' ? (
          <InventoryTxLogTable onlyOpname={subTab === 'opname'} />
        ) : null}
      </div>

      {!showQuotaAboveWorkspace ? (
        <StorageQuotaStatusBar quota={storageQuota} exceeded={storageQuotaExceeded} />
      ) : null}

      {canWrite && (
        <InventoryActionModal
          modal={modal}
          onNotify={(ok, text) => setBanner({ ok, text })}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
};

export default AksesorisPage;
