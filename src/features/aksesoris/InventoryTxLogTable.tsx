import React, { useMemo, useState } from 'react';
import {
  AloraSelect,
  EmptyState,
  EntityThumbnail,
  getInventoryCategoryIconUri,
  ListLoadMoreBar,
  ListSearchBar,
  LogTimestampCells,
  StatusBadge,
  useFilterScopedLimit,
} from '../../components/shared';
import { getWarehouseNameById, resolveEntityWarehouseId } from '../../data/seedWarehouses';
import { useAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type InventoryTxType } from '../../types';
import {
  canViewFinancials,
  formatQty,
  formatRp,
  hasRoleCapability,
} from '../../utils/formatters';
import {
  InventoryTxMobileCards,
  resolveOpnameDeltaBadge,
  TX_BADGE,
} from './InventoryMobileCards';

const TX_LOG_PAGE_STEP = 25;

interface InventoryTxLogTableProps {
  onlyOpname?: boolean;
  initialSearch?: string;
  warehouseFilter?: string;
}

export const InventoryTxLogTable: React.FC<InventoryTxLogTableProps> = ({
  onlyOpname = false,
  initialSearch = '',
  warehouseFilter = 'ALL',
}) => {
  const { currentUser, companySettings, warehouses, inventoryItems, inventoryTransactions, spks, auditLogs } =
    useAloraStore();
  const showWh = isMultiWarehouseEnabled(companySettings);

  const [search, setSearch] = useState(initialSearch);
  const [txFilter, setTxFilter] = useState<InventoryTxType | 'ALL'>('ALL');
  const filterKey = `${String(onlyOpname)}__${txFilter}__${warehouseFilter}__${search}`;
  const [visibleLimit, handleLoadMore] = useFilterScopedLimit(filterKey, TX_LOG_PAGE_STEP);

  const showFinancials = canViewFinancials(currentUser);
  const canWrite = hasRoleCapability(currentUser, 'admin_inventory');

  const itemMap = useMemo(
    () => new Map(inventoryItems.map((i) => [i.id, i])),
    [inventoryItems]
  );
  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);

  const txActorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const log of auditLogs) {
      if (log.entityType === 'inventory_transactions' && log.entityId && !map.has(log.entityId)) {
        map.set(log.entityId, log.actorName);
      }
    }
    return map;
  }, [auditLogs]);

  const baseTxs = useMemo(
    () =>
      onlyOpname
        ? inventoryTransactions.filter((tx) => tx.txType === 'opname')
        : inventoryTransactions,
    [inventoryTransactions, onlyOpname]
  );

  const filteredTxs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseTxs.filter((tx) => {
      if (!onlyOpname && txFilter !== 'ALL' && tx.txType !== txFilter) return false;
      const fromWhId = resolveEntityWarehouseId(tx.warehouseId, warehouses);
      if (warehouseFilter !== 'ALL' && fromWhId !== warehouseFilter && tx.toWarehouseId !== warehouseFilter) {
        return false;
      }
      if (!q) return true;
      const item = itemMap.get(tx.itemId);
      const spk = tx.spkId ? spkMap.get(tx.spkId) : undefined;
      const actorName = txActorMap.get(tx.id) ?? '';
      const fromWhName = getWarehouseNameById(tx.warehouseId, warehouses);
      const toWhName = tx.toWarehouseId ? getWarehouseNameById(tx.toWarehouseId, warehouses) : '';
      const badgeLabel = onlyOpname
        ? resolveOpnameDeltaBadge(tx.qty, item?.unit).label
        : TX_BADGE[tx.txType].label;
      return Boolean(
        item?.skuCode.toLowerCase().includes(q) ||
          item?.name.toLowerCase().includes(q) ||
          spk?.spkCode.toLowerCase().includes(q) ||
          actorName.toLowerCase().includes(q) ||
          fromWhName.toLowerCase().includes(q) ||
          toWhName.toLowerCase().includes(q) ||
          badgeLabel.toLowerCase().includes(q) ||
          tx.notes?.toLowerCase().includes(q)
      );
    });
  }, [baseTxs, onlyOpname, txFilter, warehouseFilter, search, itemMap, spkMap, txActorMap, warehouses]);

  const visibleTxs = useMemo(
    () => filteredTxs.slice(0, visibleLimit),
    [filteredTxs, visibleLimit]
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <h3 className="alora-type-subheading">
          {onlyOpname
            ? `Riwayat Penyesuaian Stock Opname (${filteredTxs.length})`
            : `Riwayat Mutasi Barang (${filteredTxs.length})`}
        </h3>
      </div>

      <ListSearchBar
        value={search}
        onChange={setSearch}
        placeholder={
          onlyOpname
            ? 'Cari SKU, nama barang, pencatat, atau catatan opname...'
            : 'Cari SKU, nama barang, kode SPK, pencatat, atau keterangan...'
        }
        ariaLabel={
          onlyOpname
            ? 'Cari riwayat stock opname aksesoris'
            : 'Cari riwayat mutasi aksesoris'
        }
        shownCount={filteredTxs.length}
        totalCount={baseTxs.length}
        unitLabel="catatan"
        filterSlot={
          !onlyOpname ? (
            <AloraSelect
              value={txFilter}
              onChange={(e) => setTxFilter(e.target.value as InventoryTxType | 'ALL')}
              aria-label="Filter jenis mutasi"
              className="min-w-0 font-medium"
            >
              <option value="ALL">Semua Jenis Mutasi</option>
              <option value="in">Stok Masuk</option>
              <option value="out">Stok Keluar</option>
              <option value="return_from_spk">Retur dari SPK</option>
              <option value="opname">Stock Opname</option>
              {showWh ? <option value="transfer">Transfer Gudang</option> : null}
            </AloraSelect>
          ) : undefined
        }
      />

      <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
        <InventoryTxMobileCards
          transactions={visibleTxs}
          itemMap={itemMap}
          spkMap={spkMap}
          warehouses={warehouses}
          showFinancials={showFinancials}
          currentUser={currentUser}
          onlyOpname={onlyOpname}
          canWrite={canWrite}
          hasAnyTransactions={baseTxs.length > 0}
        />

        <div className="hidden lg:block">
          <table className="w-full border-collapse text-left alora-type-table tabular-nums">
            <thead className="sticky top-0 z-10 bg-alora-navy">
              <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Waktu</th>
                <th className="py-3 px-4">Nama &amp; Kode Barang</th>
                <th className="py-3 px-4">{onlyOpname ? 'Selisih (+/-)' : 'Jenis Mutasi'}</th>
                <th className="py-3 px-4">Alokasi</th>
                <th className="py-3 px-4 text-right">Jumlah</th>
                {showFinancials ? (
                  <th className="py-3 px-4 text-right">Harga Satuan</th>
                ) : null}
                <th className="py-3 px-4">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-alora-border">
              {visibleTxs.length === 0 ? (
                <tr>
                  <td colSpan={showFinancials ? 8 : 7} className="p-4">
                    {onlyOpname ? (
                      baseTxs.length > 0 ? (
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
                        title="Belum ada catatan riwayat mutasi sesuai filter."
                        description="Ubah kata kunci pencarian, filter jenis mutasi, atau catat transaksi baru."
                      />
                    )}
                  </td>
                </tr>
              ) : (
                visibleTxs.map((tx) => {
                  const item = itemMap.get(tx.itemId);
                  const spk = tx.spkId ? spkMap.get(tx.spkId) : undefined;
                  const badge = onlyOpname
                    ? resolveOpnameDeltaBadge(tx.qty, item?.unit)
                    : TX_BADGE[tx.txType];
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
                  const fromWhName = getWarehouseNameById(tx.warehouseId, warehouses);
                  const toWhName = tx.toWarehouseId
                    ? getWarehouseNameById(tx.toWarehouseId, warehouses)
                    : undefined;

                  return (
                    <tr key={tx.id} className="hover:bg-alora-linen">
                      <LogTimestampCells iso={tx.createdAt} className="py-3 px-4" />
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <EntityThumbnail
                            src={item?.photoUrl}
                            fallbackSrc={
                              item
                                ? getInventoryCategoryIconUri(item.category)
                                : undefined
                            }
                            alt={item?.name ?? tx.itemId}
                            fallbackCode={item?.skuCode ?? tx.itemId}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#14171A]">
                              {item?.name ?? tx.itemId}
                            </div>
                            <div className="font-mono text-xs text-[#334155]">
                              {item?.skuCode}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge label={badge.label} tone={badge.tone} />
                      </td>
                      <td className="py-3 px-4">
                        {tx.txType === 'transfer' ? (
                          <StatusBadge
                            label={`Dari ${fromWhName} → ${toWhName ?? fromWhName}`}
                            tone="gold"
                            size="sm"
                          />
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {showWh ? <StatusBadge label={fromWhName} tone="neutral" size="sm" /> : null}
                            {tx.allocationTarget === 'spk' ? (
                              <StatusBadge
                                label={spk?.spkCode ?? tx.spkId ?? 'SPK'}
                                tone="navy"
                                mono
                              />
                            ) : (
                              <StatusBadge label="Umum / Lantai" tone="neutral" />
                            )}
                          </div>
                        )}
                      </td>
                      <td
                        className={`py-3 px-4 text-right text-sm font-bold tabular-nums ${
                          tx.txType === 'transfer'
                            ? 'text-alora-navy'
                            : tx.txType === 'out' || (tx.txType === 'opname' && tx.qty < 0)
                            ? 'text-alora-danger'
                            : 'text-alora-success-ink'
                        }`}
                      >
                        {signedPrefix}
                        {formatQty(tx.qty, item?.unit)}
                      </td>
                      {showFinancials ? (
                        <td className="py-3 px-4 text-right font-semibold tabular-nums text-[#14171A]">
                          {formatRp(tx.unitPriceRp, currentUser)}
                        </td>
                      ) : null}
                      <td
                        className={`py-3 px-4 ${
                          tx.notes ? 'text-[#334155]' : 'text-[#526071]'
                        }`}
                      >
                        {tx.notes || '-'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ListLoadMoreBar
        shownCount={visibleTxs.length}
        totalCount={filteredTxs.length}
        step={TX_LOG_PAGE_STEP}
        unitLabel="catatan"
        onLoadMore={handleLoadMore}
      />
    </div>
  );
};
