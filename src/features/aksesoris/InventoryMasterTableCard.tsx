import React, { useMemo } from 'react';
import { ClipboardCheck, Coins, Pencil } from 'lucide-react';
import {
  AloraSelect,
  EmptyState,
  EntityThumbnail,
  getInventoryCategoryIconUri,
  ListLoadMoreBar,
  ListSearchBar,
  StatusBadge,
  useFilterScopedLimit,
} from '../../components/shared';
import {
  resolveDefaultWarehouseId,
  SEED_WAREHOUSES,
} from '../../data/seedWarehouses';
import { getAccessoryBranchQty } from './aksesorisWarehouseKpi';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type {
  InventoryCategory,
  InventoryItem,
  UserProfile,
  WarehouseSite,
} from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';
import { AccessoryWarehouseStockChips } from './AccessoryWarehouseStrip';
import type { InventoryModalMode } from './InventoryActionModal';
import {
  CATEGORY_LABELS,
  InventoryItemsMobileCards,
} from './InventoryMobileCards';

const INVENTORY_PAGE_STEP = 25;

interface InventoryMasterTableCardProps {
  items: InventoryItem[];
  totalCount?: number;
  search: string;
  onChangeSearch: (v: string) => void;
  catFilter: InventoryCategory | 'ALL';
  onChangeCatFilter: (v: InventoryCategory | 'ALL') => void;
  warehouseFilter?: string;
  warehouses?: readonly WarehouseSite[];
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
  totalCount,
  search,
  onChangeSearch,
  catFilter,
  onChangeCatFilter,
  warehouseFilter = 'ALL',
  warehouses,
  criticalOnly,
  onChangeCriticalOnly,
  criticalCount,
  canWrite,
  showFinancials,
  currentUser,
  opnameFocus,
  onOpenModal,
}) => {
  const optionalStore = useOptionalAloraStore();
  const effectiveWarehouses = useMemo(
    () => (warehouses && warehouses.length > 0 ? warehouses : (optionalStore?.warehouses ?? SEED_WAREHOUSES)),
    [warehouses, optionalStore?.warehouses],
  );
  const defaultWhId = useMemo(
    () => resolveDefaultWarehouseId(effectiveWarehouses),
    [effectiveWarehouses],
  );
  const filterKey = `${search}__${catFilter}__${String(criticalOnly)}__${String(opnameFocus)}__${warehouseFilter}`;
  const [visibleLimit, handleLoadMore] = useFilterScopedLimit(filterKey, INVENTORY_PAGE_STEP);

  const isBranchScoped = warehouseFilter !== 'ALL';

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (catFilter !== 'ALL' && item.category !== catFilter) return false;
      const effectiveStock = getAccessoryBranchQty(item, warehouseFilter, defaultWhId);
      if (isBranchScoped && effectiveStock <= 0) return false;
      if (criticalOnly && effectiveStock > item.minStock) return false;
      if (!q) return true;
      return (
        item.skuCode.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        CATEGORY_LABELS[item.category].toLowerCase().includes(q)
      );
    });
  }, [items, search, catFilter, criticalOnly, warehouseFilter, isBranchScoped, defaultWhId]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleLimit),
    [filteredItems, visibleLimit]
  );
  const showActionCol = canWrite || showFinancials;

  return (
    <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <ListSearchBar
        value={search}
        onChange={onChangeSearch}
        placeholder="Cari benang, kancing, label, atau kode SKU..."
        ariaLabel="Cari barang aksesoris atau sparepart"
        shownCount={filteredItems.length}
        totalCount={totalCount ?? items.length}
        unitLabel="barang"
        filterSlot={
          <>
            <AloraSelect
              value={catFilter}
              onChange={(e) =>
                onChangeCatFilter(e.target.value as InventoryCategory | 'ALL')
              }
              aria-label="Filter kategori barang"
              className="min-w-0 font-medium"
            >
              <option value="ALL">Semua Kategori</option>
              <option value="aksesoris">Aksesoris Garmen</option>
              <option value="kemasan">Label &amp; Kemasan</option>
              <option value="sparepart">Sparepart Mesin</option>
            </AloraSelect>

            <label
              htmlFor="inv-filter-critical-only"
              className="inline-flex min-h-11 sm:min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs font-semibold text-[#14171A]"
            >
              <input
                id="inv-filter-critical-only"
                name="criticalOnly"
                type="checkbox"
                checked={criticalOnly}
                onChange={(e) => onChangeCriticalOnly(e.target.checked)}
                className="h-4 w-4 rounded border-alora-border-strong"
              />
              <span>Stok Menipis ({criticalCount})</span>
            </label>
          </>
        }
      />

      <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
        <InventoryItemsMobileCards
          items={visibleItems}
          warehouseFilter={warehouseFilter}
          warehouses={effectiveWarehouses}
          canWrite={canWrite}
          showFinancials={showFinancials}
          currentUser={currentUser}
          opnameFocus={opnameFocus}
          onOpenModal={onOpenModal}
        />

        <div className="hidden lg:block">
          <table className="w-full border-collapse text-left alora-type-table tabular-nums">
            <thead className="sticky top-0 z-10 bg-alora-navy">
              <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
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
                {showActionCol ? <th className="py-3 px-4 text-right">Aksi</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-alora-border">
              {visibleItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={(showFinancials ? 2 : 0) + (showActionCol ? 6 : 5)}
                    className="p-4"
                  >
                    <EmptyState
                      title="Tidak ada barang aksesoris atau sparepart sesuai filter."
                      description="Ubah kata kunci pencarian, kategori, atau nonaktifkan filter stok menipis."
                    />
                  </td>
                </tr>
              ) : (
                visibleItems.map((item) => {
                  const branchQty = getAccessoryBranchQty(item, warehouseFilter, defaultWhId);
                  const isCritical = branchQty <= item.minStock;
                  const priceActionLabel = item.unitPriceRp > 0 ? 'Sesuaikan Harga' : 'Atur Harga';
                  return (
                    <tr key={item.id} className="hover:bg-alora-linen">
                      <td className="py-3 px-4">
                        <div className="flex items-start gap-2.5">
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
                            <div className="font-mono text-xs text-[#334155]">
                              {item.skuCode}
                            </div>
                            <AccessoryWarehouseStockChips
                              item={item}
                              warehouses={effectiveWarehouses}
                              highlightWarehouseId={warehouseFilter}
                              compact
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#334155]">
                        {CATEGORY_LABELS[item.category]}
                      </td>
                      <td
                        className={`py-3 px-4 text-right text-sm font-bold tabular-nums ${
                          isCritical ? 'text-alora-danger' : 'text-[#14171A]'
                        }`}
                      >
                        <div>{formatQty(branchQty, item.unit)}</div>
                        {isBranchScoped ? (
                          <div className="mt-0.5 text-xs font-normal text-[#334155]">
                            Total Global: {formatQty(item.currentStock, item.unit)}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#334155]">
                        {formatQty(item.minStock, item.unit)}
                      </td>
                      {showFinancials ? (
                        <>
                          <td className="py-3 px-4 text-right tabular-nums text-[#334155]">
                            <div className="inline-flex flex-col items-end gap-1">
                              <span>{formatRp(item.unitPriceRp, currentUser)}</span>
                              {item.unitPriceRp <= 0 ? (
                                <StatusBadge label="Menunggu Harga" tone="warning" size="sm" />
                              ) : null}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-bold tabular-nums text-[#14171A]">
                            <div>{formatRp(branchQty * item.unitPriceRp, currentUser)}</div>
                            {isBranchScoped ? (
                              <div className="mt-0.5 text-xs font-normal text-[#334155]">
                                Total Global: {formatRp(item.currentStock * item.unitPriceRp, currentUser)}
                              </div>
                            ) : null}
                          </td>
                        </>
                      ) : null}
                      <td className="py-3 px-4">
                        <StatusBadge
                          label={isCritical ? 'Stok Menipis' : 'Aman'}
                          tone={isCritical ? 'danger' : 'success'}
                        />
                      </td>
                      {showActionCol ? (
                        <td className="py-3 px-4 text-right">
                          {canWrite ? (
                            opnameFocus ? (
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                {showFinancials ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenModal({ kind: 'set_price', item })}
                                    aria-label={`${priceActionLabel} ${item.name}`}
                                    className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-alora-gold/50 bg-alora-gold-muted px-2.5 py-1 text-xs font-semibold text-alora-gold-ink hover:border-alora-navy"
                                  >
                                    <Coins className="h-3.5 w-3.5" />
                                    <span>{priceActionLabel}</span>
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => onOpenModal({ kind: 'edit_item', item })}
                                  aria-label={`Edit master ${item.name}`}
                                  className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold text-[#14171A] hover:border-alora-navy"
                                >
                                  <Pencil className="h-3.5 w-3.5 text-[#334155]" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenModal({ kind: 'tx', txType: 'opname', item })}
                                  className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 whitespace-nowrap rounded-lg bg-alora-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
                                >
                                  <ClipboardCheck className="h-3.5 w-3.5 text-alora-gold" />
                                  <span>Hitung Opname</span>
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                {showFinancials ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenModal({ kind: 'set_price', item })}
                                    aria-label={`${priceActionLabel} ${item.name}`}
                                    className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-alora-gold/50 bg-alora-gold-muted px-2.5 py-1 text-xs font-semibold text-alora-gold-ink hover:border-alora-navy"
                                  >
                                    <Coins className="h-3.5 w-3.5" />
                                    <span>{priceActionLabel}</span>
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => onOpenModal({ kind: 'edit_item', item })}
                                  aria-label={`Edit master ${item.name}`}
                                  className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-alora-border-strong bg-alora-linen px-2.5 py-1 text-xs font-semibold text-[#14171A] hover:border-alora-navy hover:bg-white"
                                >
                                  <Pencil className="h-3.5 w-3.5 text-[#334155]" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenModal({ kind: 'tx', txType: 'in', item })}
                                  className="min-h-11 sm:min-h-10 whitespace-nowrap rounded-lg border border-alora-success-border bg-alora-success-soft px-2.5 py-1 text-xs font-semibold text-alora-success-ink hover:bg-alora-success-badge"
                                >
                                  + Masuk
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenModal({ kind: 'tx', txType: 'out', item })}
                                  className="min-h-11 sm:min-h-10 whitespace-nowrap rounded-lg bg-alora-navy px-2.5 py-1 text-xs font-semibold text-white hover:bg-alora-navy-light"
                                >
                                  - Keluar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenModal({ kind: 'tx', txType: 'return_from_spk', item })}
                                  className="min-h-11 sm:min-h-10 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold text-[#14171A] hover:border-alora-navy"
                                >
                                  Retur SPK
                                </button>
                              </div>
                            )
                          ) : (
                            <button
                              type="button"
                              onClick={() => onOpenModal({ kind: 'set_price', item })}
                              aria-label={`${priceActionLabel} ${item.name}`}
                              className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-alora-gold/50 bg-alora-gold-muted px-3 py-1.5 text-xs font-semibold text-alora-gold-ink hover:border-alora-navy"
                            >
                              <Coins className="h-3.5 w-3.5" />
                              <span>{priceActionLabel}</span>
                            </button>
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

      <ListLoadMoreBar
        shownCount={visibleItems.length}
        totalCount={filteredItems.length}
        step={INVENTORY_PAGE_STEP}
        unitLabel="barang"
        onLoadMore={handleLoadMore}
      />
    </div>
  );
};
