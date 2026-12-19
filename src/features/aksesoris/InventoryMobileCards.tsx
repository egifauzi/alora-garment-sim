import React from 'react';
import { Coins, Pencil } from 'lucide-react';
import {
  EmptyState,
  EntityThumbnail,
  getInventoryCategoryIconUri,
  LogTimestampGrid,
  StatusBadge,
} from '../../components/shared';
import type { BadgeTone } from '../../components/shared';
import { getWarehouseNameById, resolveDefaultWarehouseId, SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { getAccessoryBranchQty } from './aksesorisWarehouseKpi';
import {
  isMultiWarehouseEnabled,
  type InventoryCategory, type InventoryItem, type InventoryTransaction,
  type InventoryTxType, type ProductionSpk, type UserProfile, type WarehouseSite,
} from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';
import { AccessoryWarehouseStockChips } from './AccessoryWarehouseStrip';
import type { InventoryModalMode } from './InventoryActionModal';

export const CATEGORY_LABELS: Record<InventoryCategory, string> = {
  aksesoris: 'Aksesoris Garmen',
  kemasan: 'Label & Kemasan',
  sparepart: 'Sparepart Mesin',
};

export const TX_BADGE: Record<InventoryTxType, { label: string; tone: BadgeTone }> = {
  in: { label: 'Stok Masuk', tone: 'success' },
  out: { label: 'Stok Keluar', tone: 'navy' },
  return_from_spk: { label: 'Retur SPK', tone: 'gold' },
  opname: { label: 'Stock Opname', tone: 'warning' },
  transfer: { label: 'Transfer Gudang', tone: 'gold' },
};

export function resolveOpnameDeltaBadge(qty: number, unit?: InventoryItem['unit']): { label: string; tone: BadgeTone } {
  if (qty > 0) return { label: `Selisih +${formatQty(qty, unit)}`, tone: 'success' };
  if (qty < 0) return { label: `Selisih ${formatQty(qty, unit)}`, tone: 'danger' };
  return { label: 'Sesuai (0)', tone: 'neutral' };
}

interface InventoryItemsMobileCardsProps {
  items: InventoryItem[];
  warehouseFilter?: string;
  warehouses?: readonly WarehouseSite[];
  canWrite: boolean;
  showFinancials: boolean;
  currentUser: UserProfile | null;
  opnameFocus?: boolean;
  onOpenModal: (mode: InventoryModalMode) => void;
}

export const InventoryItemsMobileCards: React.FC<InventoryItemsMobileCardsProps> = ({
  items, warehouseFilter, warehouses, canWrite, showFinancials, currentUser,
  opnameFocus = false, onOpenModal,
}) => {
  const store = useOptionalAloraStore();
  const showWh = store ? isMultiWarehouseEnabled(store.companySettings) : true;
  const whPool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const defaultWhId = resolveDefaultWarehouseId(whPool);
  const activeWhFilter = warehouseFilter ?? 'ALL';
  const isBranchScoped = activeWhFilter !== 'ALL';

  if (items.length === 0) {
    return (
      <div className="p-4 lg:hidden">
        <EmptyState
          title="Tidak ada barang aksesoris atau sparepart sesuai filter."
          description="Ubah kata kunci pencarian, kategori, atau nonaktifkan filter stok menipis."
        />
      </div>
    );
  }

  return (
    <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
      {items.map((item) => {
        const branchQty = getAccessoryBranchQty(item, activeWhFilter, defaultWhId);
        const isCritical = branchQty <= item.minStock;
        const priceActionLabel = item.unitPriceRp > 0 ? 'Sesuaikan Harga' : 'Atur Harga';
        return (
          <div key={item.id} className="min-w-0 space-y-3 p-4 md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2.5">
                <EntityThumbnail
                  src={item.photoUrl}
                  fallbackSrc={getInventoryCategoryIconUri(item.category)}
                  alt={item.name}
                  fallbackCode={item.skuCode}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#334155]">
                    <span className="alora-code-mono">{item.skuCode}</span> • {CATEGORY_LABELS[item.category]}
                  </div>
                  <div className="mt-0.5 font-display text-sm font-bold text-[#14171A]">
                    {item.name}
                  </div>
                </div>
              </div>
              <StatusBadge
                label={isCritical ? 'Stok Menipis' : 'Aman'}
                tone={isCritical ? 'danger' : 'success'}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-xl border border-alora-border bg-alora-linen p-2.5 text-xs tabular-nums">
              <div>
                <div className="text-xs text-[#334155]">Stok Saat Ini</div>
                <div
                  className={`text-sm font-bold tabular-nums ${
                    isCritical ? 'text-alora-danger' : 'text-alora-navy'
                  }`}
                >
                  {formatQty(branchQty, item.unit)}
                </div>
                {isBranchScoped ? (
                  <div className="text-xs text-[#334155]">
                    Total Global: {formatQty(item.currentStock, item.unit)}
                  </div>
                ) : null}
              </div>
              <div>
                <div className="text-xs text-[#334155]">Batas Minimum</div>
                <div className="text-sm font-semibold tabular-nums text-[#334155]">
                  {formatQty(item.minStock, item.unit)}
                </div>
              </div>
              {showWh ? (
                <div className="col-span-2 border-t border-alora-border pt-1.5">
                  <div className="text-xs text-[#334155]">Sebaran Stok Gudang</div>
                  <AccessoryWarehouseStockChips item={item} warehouses={warehouses} highlightWarehouseId={warehouseFilter} compact />
                </div>
              ) : null}
              {showFinancials ? (
                <div className="col-span-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-alora-border pt-1.5 text-xs tabular-nums">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[#334155]">
                      {formatRp(item.unitPriceRp, currentUser)} / {item.unit}
                    </span>
                    {item.unitPriceRp <= 0 ? (
                      <StatusBadge label="Menunggu Harga" tone="warning" size="sm" />
                    ) : null}
                  </div>
                  <span className="font-bold tabular-nums text-[#14171A]">
                    Total {formatRp(branchQty * item.unitPriceRp, currentUser)}
                    {isBranchScoped ? (
                      <span className="ml-1 font-normal text-[#334155]">
                        (Global {formatRp(item.currentStock * item.unitPriceRp, currentUser)})
                      </span>
                    ) : null}
                  </span>
                </div>
              ) : null}
            </div>

            {canWrite ? (
              opnameFocus ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-[auto_1fr] gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenModal({ kind: 'edit_item', item })}
                      className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs font-semibold text-[#14171A]"
                    >
                      <Pencil className="h-3.5 w-3.5 text-[#334155]" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModal({ kind: 'tx', txType: 'opname', item })}
                      className="min-h-11 w-full rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
                    >
                      Input Hitung Fisik (Stock Opname)
                    </button>
                  </div>
                  {showFinancials ? (
                    <button
                      type="button"
                      onClick={() => onOpenModal({ kind: 'set_price', item })}
                      className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-alora-gold/50 bg-alora-gold-muted px-3 py-2 text-xs font-semibold text-alora-gold-ink"
                    >
                      <Coins className="h-3.5 w-3.5" />
                      <span>{priceActionLabel}</span>
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenModal({ kind: 'tx', txType: 'in', item })}
                      className="min-h-11 whitespace-nowrap rounded-xl border border-alora-success-border bg-alora-success-soft px-1.5 py-2 text-xs font-semibold text-alora-success-ink"
                    >
                      + Masuk
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModal({ kind: 'tx', txType: 'out', item })}
                      className="min-h-11 whitespace-nowrap rounded-xl bg-alora-navy px-1.5 py-2 text-xs font-semibold text-white"
                    >
                      - Keluar
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModal({ kind: 'tx', txType: 'return_from_spk', item })}
                      className="min-h-11 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-1.5 py-2 text-xs font-semibold text-[#14171A]"
                    >
                      Retur SPK
                    </button>
                  </div>
                  <div className={showFinancials ? 'grid w-full grid-cols-2 gap-1.5' : ''}>
                    <button
                      type="button"
                      onClick={() => onOpenModal({ kind: 'edit_item', item })}
                      className="inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-alora-linen px-2 py-2 text-[0.6875rem] font-semibold text-[#14171A] sm:gap-1.5 sm:px-3 sm:text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5 shrink-0 text-[#334155]" />
                      <span>Edit Master &amp; Foto</span>
                    </button>
                    {showFinancials ? (
                      <button
                        type="button"
                        onClick={() => onOpenModal({ kind: 'set_price', item })}
                        className="inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-gold/50 bg-alora-gold-muted px-2 py-2 text-[0.6875rem] font-semibold text-alora-gold-ink sm:gap-1.5 sm:px-3 sm:text-xs"
                      >
                        <Coins className="h-3.5 w-3.5 shrink-0" />
                        <span>{priceActionLabel}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              )
            ) : showFinancials ? (
              <button
                type="button"
                onClick={() => onOpenModal({ kind: 'set_price', item })}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-alora-gold/50 bg-alora-gold-muted px-3 py-2 text-xs font-semibold text-alora-gold-ink"
              >
                <Coins className="h-3.5 w-3.5" />
                <span>{priceActionLabel}</span>
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};

interface InventoryTxMobileCardsProps {
  transactions: InventoryTransaction[];
  itemMap: Map<string, InventoryItem>;
  spkMap: Map<string, ProductionSpk>;
  warehouses?: readonly WarehouseSite[];
  showFinancials: boolean;
  currentUser: UserProfile | null;
  onlyOpname?: boolean;
  canWrite?: boolean;
  hasAnyTransactions?: boolean;
}

export const InventoryTxMobileCards: React.FC<InventoryTxMobileCardsProps> = ({
  transactions, itemMap, spkMap, warehouses, showFinancials, currentUser,
  onlyOpname = false, canWrite = false, hasAnyTransactions = false,
}) => {
  const store = useOptionalAloraStore();
  const showWh = store ? isMultiWarehouseEnabled(store.companySettings) : true;
  const whPool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  if (transactions.length === 0) {
    return (
      <div className="p-4 lg:hidden">
        {onlyOpname ? (
          hasAnyTransactions ? (
            <EmptyState
              title="Tidak ada hasil stock opname yang cocok."
              description="Ubah atau bersihkan kata kunci pencarian untuk melihat semua catatan stock opname."
            />
          ) : (
            <EmptyState
              title="Belum ada catatan hasil stock opname."
              description={
                canWrite
                  ? 'Klik Hitung Opname pada daftar barang di atas untuk mencatat hasil hitung fisik pertama.'
                  : 'Hasil hitung fisik barang aksesoris dan sparepart akan tampil di sini setelah dicatat oleh Admin Inventory.'
              }
            />
          )
        ) : (
          <EmptyState
            title="Belum ada catatan riwayat mutasi."
            description="Catat mutasi masuk, keluar produksi, retur SPK, atau stock opname untuk melihat riwayat."
          />
        )}
      </div>
    );
  }

  return (
    <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
      {transactions.map((tx) => {
        const item = itemMap.get(tx.itemId);
        const spk = tx.spkId ? spkMap.get(tx.spkId) : undefined;
        const badge = onlyOpname ? resolveOpnameDeltaBadge(tx.qty, item?.unit) : TX_BADGE[tx.txType];
        const signedPrefix =
          tx.txType === 'transfer'
            ? ''
            : tx.txType === 'in' || tx.txType === 'return_from_spk'
            ? '+'
            : tx.txType === 'out'
            ? '-'
            : tx.qty > 0
            ? '+'
            : '';
        const fromWhName = getWarehouseNameById(tx.warehouseId, whPool);
        const toWhName = tx.toWarehouseId ? getWarehouseNameById(tx.toWarehouseId, whPool) : undefined;

        return (
          <div key={tx.id} className="min-w-0 space-y-2 p-4 md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2">
                <EntityThumbnail
                  src={item?.photoUrl}
                  fallbackSrc={
                    item ? getInventoryCategoryIconUri(item.category) : undefined
                  }
                  alt={item?.name ?? tx.itemId}
                  fallbackCode={item?.skuCode ?? tx.itemId}
                  size="xs"
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#14171A]">
                    {item?.name ?? tx.itemId}
                  </div>
                  <div className="text-xs tabular-nums text-[#334155]">
                    <span className="alora-code-mono">{item?.skuCode}</span>
                  </div>
                </div>
              </div>
              <span
                className={`text-sm font-bold tabular-nums ${
                  tx.txType === 'transfer'
                    ? 'text-alora-navy'
                    : tx.txType === 'out' || (tx.txType === 'opname' && tx.qty < 0)
                    ? 'text-alora-danger'
                    : 'text-alora-success-ink'
                }`}
              >
                {signedPrefix}
                {formatQty(tx.qty, item?.unit)}
              </span>
            </div>

            <LogTimestampGrid iso={tx.createdAt} />

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge label={badge.label} tone={badge.tone} />
                {tx.txType === 'transfer' ? (
                  <StatusBadge label={`Dari ${fromWhName} → ${toWhName ?? fromWhName}`} tone="gold" size="sm" />
                ) : (
                  <>
                    {showWh ? <StatusBadge label={fromWhName} tone="neutral" size="sm" /> : null}
                    {tx.allocationTarget === 'spk' ? (
                      <StatusBadge label={spk?.spkCode ?? tx.spkId ?? 'SPK'} tone="navy" mono />
                    ) : (
                      <span className="text-xs text-[#334155]">Umum Lantai</span>
                    )}
                  </>
                )}
              </div>
              {showFinancials ? (
                <span className="font-semibold tabular-nums text-[#14171A]">
                  {formatRp(tx.unitPriceRp, currentUser)}
                </span>
              ) : null}
            </div>
            {tx.notes ? (
              <div className="text-xs text-[#334155]">{tx.notes}</div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};
