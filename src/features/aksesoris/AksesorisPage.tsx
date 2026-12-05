import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, Lock, Plus, X } from 'lucide-react';
import {
  EntityThumbnail,
  getInventoryCategoryIconUri,
  MetricCard,
  StatusBadge,
} from '../../components/shared';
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

export const AksesorisPage: React.FC = () => {
  const {
    currentUser,
    inventoryItems,
    inventoryTransactions,
    valuationReport,
    storageQuota,
    storageQuotaExceeded,
  } = useAloraStore();

  const [subTab, setSubTab] = useState<AksesorisSubTab>('daftar_barang');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<InventoryCategory | 'ALL'>('ALL');
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [quickItemId, setQuickItemId] = useState(inventoryItems[0]?.id ?? '');
  const [modal, setModal] = useState<InventoryModalMode | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const canWrite = hasRoleCapability(currentUser, 'admin_inventory');
  const showFinancials = canViewFinancials(currentUser);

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

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventoryItems.filter((item) => {
      if (catFilter !== 'ALL' && item.category !== catFilter) return false;
      if (criticalOnly && item.currentStock > item.minStock) return false;
      if (!q) return true;
      return item.skuCode.toLowerCase().includes(q) || item.name.toLowerCase().includes(q);
    });
  }, [inventoryItems, catFilter, criticalOnly, search]);

  const selectedQuickItem = useMemo(
    () => inventoryItems.find((i) => i.id === quickItemId) ?? inventoryItems[0] ?? null,
    [inventoryItems, quickItemId]
  );

  const showMasterTable = subTab === 'daftar_barang' || subTab === 'opname';

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-alora-border bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <span className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-alora-gold-ink">
            Gudang Pendukung Produksi
          </span>
          <h1 className="mt-0.5 font-display text-lg font-bold text-[#14171A] sm:text-xl">
            Persediaan Aksesoris, Label &amp; Sparepart Mesin
          </h1>
        </div>
        {canWrite ? (
          <button
            type="button"
            onClick={() => setModal({ kind: 'add_item' })}
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
          >
            <Plus className="h-4 w-4 text-alora-gold" />
            <span>Tambah Barang Baru</span>
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs font-medium text-[#334155]">
            <Lock className="h-3.5 w-3.5 text-[#334155]" />
            <span>Mode Pantau — Input khusus Admin Inventory</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <MetricCard
          label="Total Jenis Barang"
          value={`${inventoryItems.length} Item`}
          sublabel="Benang, kancing, label & jarum"
          accent="navy"
        />
        <MetricCard
          label="Barang Stok Menipis"
          value={`${criticalCount} Item`}
          sublabel="Perlu pengajuan pembelian"
          accent={criticalCount > 0 ? 'danger' : 'emerald'}
        />
        <MetricCard
          label="Riwayat Mutasi"
          value={`${inventoryTransactions.length} Catatan`}
          sublabel="Masuk, keluar, retur & opname"
          accent="slate"
        />
        {showFinancials ? (
          <MetricCard
            label="Valuasi Aksesoris & Part"
            value={formatRp(valuationReport.accessoriesInStockRp, currentUser)}
            sublabel="Nilai persediaan gudang"
            accent="gold"
            className="col-span-2 sm:col-span-1"
          />
        ) : (
          <MetricCard
            label="Distribusi ke SPK"
            value={`${spkAllocationCount} Kali`}
            sublabel="Alokasi seri produksi"
            accent="emerald"
          />
        )}
      </div>

      <StorageQuotaStatusBar quota={storageQuota} exceeded={storageQuotaExceeded} />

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

      <div className="relative rounded-2xl border border-alora-border bg-white">
        <div className="overflow-x-auto no-scrollbar px-2">
          <div className="flex min-w-max items-center gap-1">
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
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
                    active
                      ? 'border-alora-gold text-alora-navy'
                      : 'border-transparent text-[#334155] hover:text-[#14171A]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {'badge' in tab && tab.badge ? (
                    <StatusBadge label={tab.badge} tone="danger" />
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

      {subTab === 'mutasi' && canWrite ? (
        <div className="rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <ArrowDownUp className="h-4 w-4 text-alora-navy" />
            <h3 className="font-display text-sm font-bold text-[#14171A]">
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
                <select
                  id="aksesoris-quick-item"
                  value={selectedQuickItem?.id ?? ''}
                  onChange={(e) => setQuickItemId(e.target.value)}
                  className="appearance-none min-h-11 sm:min-h-10 min-w-0 flex-1 rounded-xl border border-alora-border-strong bg-alora-linen py-2 pr-9 pl-3 text-xs font-semibold text-[#14171A]"
                >
                  {inventoryItems.length === 0 ? (
                    <option value="">— Belum ada data tersedia —</option>
                  ) : (
                    inventoryItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.skuCode} — {it.name} (Stok: {formatQty(it.currentStock, it.unit)})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                disabled={!selectedQuickItem}
                onClick={() =>
                  selectedQuickItem && setModal({ kind: 'tx', txType: 'in', item: selectedQuickItem })
                }
                className="min-h-11 sm:min-h-10 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-45"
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
          items={filteredItems}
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

      <InventoryActionModal
        modal={modal}
        onNotify={(ok, text) => setBanner({ ok, text })}
        onClose={() => setModal(null)}
      />
    </div>
  );
};

export default AksesorisPage;
