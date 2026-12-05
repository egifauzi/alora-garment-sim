import React from 'react';
import { ClipboardCheck, Pencil, Search } from 'lucide-react';
import {
  EmptyState,
  EntityThumbnail,
  getInventoryCategoryIconUri,
  StatusBadge,
} from '../../components/shared';
import type {
  InventoryCategory,
  InventoryItem,
  UserProfile,
} from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';
import type { InventoryModalMode } from './InventoryActionModal';
import {
  CATEGORY_LABELS,
  InventoryItemsMobileCards,
} from './InventoryMobileCards';

interface InventoryMasterTableCardProps {
  items: InventoryItem[];
  search: string;
  onChangeSearch: (v: string) => void;
  catFilter: InventoryCategory | 'ALL';
  onChangeCatFilter: (v: InventoryCategory | 'ALL') => void;
  criticalOnly: boolean;
  onChangeCriticalOnly: (v: boolean) => void;
  criticalCount: number;
  canWrite: boolean;
  showFinancials: boolean;
  currentUser: UserProfile | null;
  opnameFocus: boolean;
  onOpenModal: (mode: InventoryModalMode) => void;
}

export const InventoryMasterTableCard: React.FC<
  InventoryMasterTableCardProps
> = ({
  items,
  search,
  onChangeSearch,
  catFilter,
  onChangeCatFilter,
  criticalOnly,
  onChangeCriticalOnly,
  criticalCount,
  canWrite,
  showFinancials,
  currentUser,
  opnameFocus,
  onOpenModal,
}) => {
  return (
    <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-col gap-3 border-b border-alora-border bg-alora-linen p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#334155]" />
            <input
              type="text"
              value={search}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Cari benang, kancing, label..."
              aria-label="Cari barang aksesoris atau sparepart"
              className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white py-2 pr-3 pl-9 text-xs text-[#14171A] lg:w-60"
            />
          </div>

          <select
            value={catFilter}
            onChange={(e) =>
              onChangeCatFilter(e.target.value as InventoryCategory | 'ALL')
            }
            aria-label="Filter kategori barang"
            className="appearance-none min-h-11 sm:min-h-10 min-w-0 rounded-xl border border-alora-border-strong bg-white py-2 pr-9 pl-3 text-xs font-medium text-[#14171A]"
          >
            <option value="ALL">Semua Kategori</option>
            <option value="aksesoris">Aksesoris Garmen</option>
            <option value="kemasan">Label &amp; Kemasan</option>
            <option value="sparepart">Sparepart Mesin</option>
          </select>

          <label className="inline-flex min-h-11 sm:min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs font-semibold text-[#14171A]">
            <input
              type="checkbox"
              checked={criticalOnly}
              onChange={(e) => onChangeCriticalOnly(e.target.checked)}
              className="h-4 w-4 rounded border-alora-border-strong"
            />
            <span>Stok Menipis ({criticalCount})</span>
          </label>
        </div>

        <span className="font-mono text-xs font-semibold tabular-nums text-[#334155]">
          {items.length} Barang
        </span>
      </div>

      <InventoryItemsMobileCards
        items={items}
        canWrite={canWrite}
        showFinancials={showFinancials}
        currentUser={currentUser}
        opnameFocus={opnameFocus}
        onOpenModal={onOpenModal}
      />

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-xs tabular-nums">
          <thead>
            <tr className="border-b border-alora-gold/40 bg-alora-navy text-[11px] font-semibold uppercase tracking-wider text-white">
              <th className="py-3 px-4">Nama &amp; Kode Barang</th>
              <th className="py-3 px-4">Kategori</th>
              <th className="py-3 px-4 text-right">Stok Saat Ini</th>
              <th className="py-3 px-4 text-right">Batas Minimum</th>
              {showFinancials ? (
                <>
                  <th className="py-3 px-4 text-right">Harga Satuan</th>
                  <th className="py-3 px-4 text-right">Nilai Persediaan</th>
                </>
              ) : null}
              <th className="py-3 px-4">Status</th>
              {canWrite ? <th className="py-3 px-4 text-right">Aksi</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-alora-border">
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={(showFinancials ? 2 : 0) + (canWrite ? 6 : 5)}
                  className="p-4"
                >
                  <EmptyState
                    title="Tidak ada barang aksesoris atau sparepart sesuai filter."
                    description="Ubah kata kunci pencarian, kategori, atau nonaktifkan filter stok menipis."
                  />
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const isCritical = item.currentStock <= item.minStock;
                return (
                  <tr key={item.id} className="hover:bg-alora-linen/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <EntityThumbnail
                          src={item.photoUrl}
                          fallbackSrc={getInventoryCategoryIconUri(item.category)}
                          alt={item.name}
                          fallbackCode={item.skuCode}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#14171A]">
                            {item.name}
                          </div>
                          <div className="font-mono text-[11px] text-[#334155]">
                            {item.skuCode}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#334155]">
                      {CATEGORY_LABELS[item.category]}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono text-sm font-extrabold ${
                        isCritical ? 'text-alora-danger' : 'text-[#14171A]'
                      }`}
                    >
                      {formatQty(item.currentStock, item.unit)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[#334155]">
                      {formatQty(item.minStock, item.unit)}
                    </td>
                    {showFinancials ? (
                      <>
                        <td className="py-3 px-4 text-right font-mono text-[#334155]">
                          {formatRp(item.unitPriceRp, currentUser)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#14171A]">
                          {formatRp(
                            item.currentStock * item.unitPriceRp,
                            currentUser
                          )}
                        </td>
                      </>
                    ) : null}
                    <td className="py-3 px-4">
                      <StatusBadge
                        label={isCritical ? 'Stok Menipis' : 'Aman'}
                        tone={isCritical ? 'danger' : 'success'}
                      />
                    </td>
                    {canWrite ? (
                      <td className="py-3 px-4 text-right">
                        {opnameFocus ? (
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenModal({ kind: 'edit_item', item })
                              }
                              aria-label={`Edit master ${item.name}`}
                              className="inline-flex min-h-11 sm:min-h-9 items-center gap-1 rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14171A] hover:border-alora-navy"
                            >
                              <Pencil className="h-3.5 w-3.5 text-[#334155]" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenModal({ kind: 'tx', txType: 'opname', item })
                              }
                              className="inline-flex min-h-11 sm:min-h-9 items-center gap-1 rounded-lg bg-alora-navy px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-alora-navy-light"
                            >
                              <ClipboardCheck className="h-3.5 w-3.5 text-alora-gold" />
                              <span>Hitung Opname</span>
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenModal({ kind: 'edit_item', item })
                              }
                              aria-label={`Edit master ${item.name}`}
                              className="inline-flex min-h-11 sm:min-h-9 items-center gap-1 rounded-lg border border-alora-border-strong bg-alora-linen px-2.5 py-1 text-[11px] font-semibold text-[#14171A] hover:border-alora-navy hover:bg-white"
                            >
                              <Pencil className="h-3.5 w-3.5 text-[#334155]" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenModal({ kind: 'tx', txType: 'in', item })
                              }
                              className="min-h-11 sm:min-h-9 rounded-lg border border-alora-success-border bg-alora-success-soft px-2.5 py-1 text-[11px] font-semibold text-alora-success-ink hover:bg-alora-success-badge"
                            >
                              + Masuk
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenModal({ kind: 'tx', txType: 'out', item })
                              }
                              className="min-h-11 sm:min-h-9 rounded-lg bg-alora-navy px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-alora-navy-light"
                            >
                              - Keluar
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenModal({
                                  kind: 'tx',
                                  txType: 'return_from_spk',
                                  item,
                                })
                              }
                              className="min-h-11 sm:min-h-9 rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14171A] hover:border-alora-navy"
                            >
                              Retur SPK
                            </button>
                          </div>
                        )}
                      </td>
                    ) : null}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
