import React, { useMemo, useState } from 'react';
import {
  EmptyState,
  EntityThumbnail,
  getInventoryCategoryIconUri,
  StatusBadge,
} from '../../components/shared';
import { useAloraStore } from '../../store/useAloraStore';
import type { InventoryTxType } from '../../types';
import {
  canViewFinancials,
  formatDateWib,
  formatQty,
  formatRp,
} from '../../utils/formatters';
import { InventoryTxMobileCards, TX_BADGE } from './InventoryMobileCards';

interface InventoryTxLogTableProps {
  onlyOpname?: boolean;
}

export const InventoryTxLogTable: React.FC<InventoryTxLogTableProps> = ({
  onlyOpname = false,
}) => {
  const { currentUser, inventoryItems, inventoryTransactions, spks } =
    useAloraStore();

  const [txFilter, setTxFilter] = useState<InventoryTxType | 'ALL'>('ALL');
  const showFinancials = canViewFinancials(currentUser);

  const itemMap = useMemo(
    () => new Map(inventoryItems.map((i) => [i.id, i])),
    [inventoryItems]
  );
  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);

  const filteredTxs = useMemo(
    () =>
      inventoryTransactions.filter((tx) => {
        if (onlyOpname) return tx.txType === 'opname';
        return txFilter === 'ALL' || tx.txType === txFilter;
      }),
    [inventoryTransactions, onlyOpname, txFilter]
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <h3 className="font-display text-sm font-bold text-[#14171A]">
          {onlyOpname
            ? `Riwayat Penyesuaian Stock Opname (${filteredTxs.length})`
            : `Riwayat Mutasi Barang (${filteredTxs.length})`}
        </h3>

        {!onlyOpname ? (
          <select
            value={txFilter}
            onChange={(e) => setTxFilter(e.target.value as InventoryTxType | 'ALL')}
            aria-label="Filter jenis mutasi"
            className="appearance-none min-h-11 sm:min-h-10 min-w-0 rounded-xl border border-alora-border-strong bg-white py-2 pr-9 pl-3 text-xs font-medium text-[#14171A]"
          >
            <option value="ALL">Semua Jenis Mutasi</option>
            <option value="in">Stok Masuk</option>
            <option value="out">Stok Keluar</option>
            <option value="return_from_spk">Retur dari SPK</option>
            <option value="opname">Stock Opname</option>
          </select>
        ) : null}
      </div>

      <InventoryTxMobileCards
        transactions={filteredTxs}
        itemMap={itemMap}
        spkMap={spkMap}
        showFinancials={showFinancials}
        currentUser={currentUser}
      />

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-xs tabular-nums">
          <thead>
            <tr className="border-b border-alora-gold/40 bg-alora-navy text-[11px] font-semibold uppercase tracking-wider text-white">
              <th className="py-3 px-4">Waktu</th>
              <th className="py-3 px-4">Nama &amp; Kode Barang</th>
              <th className="py-3 px-4">Jenis Mutasi</th>
              <th className="py-3 px-4">Alokasi</th>
              <th className="py-3 px-4 text-right">Jumlah</th>
              {showFinancials ? (
                <th className="py-3 px-4 text-right">Harga Satuan</th>
              ) : null}
              <th className="py-3 px-4">Keterangan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-alora-border">
            {filteredTxs.length === 0 ? (
              <tr>
                <td colSpan={showFinancials ? 7 : 6} className="p-4">
                  <EmptyState
                    title="Belum ada catatan riwayat mutasi sesuai filter."
                    description="Ubah filter jenis mutasi atau catat transaksi baru untuk melihat riwayat."
                  />
                </td>
              </tr>
            ) : (
              filteredTxs.map((tx) => {
                const item = itemMap.get(tx.itemId);
                const spk = tx.spkId ? spkMap.get(tx.spkId) : undefined;
                const badge = TX_BADGE[tx.txType];
                const signedPrefix =
                  tx.txType === 'in' || tx.txType === 'return_from_spk'
                    ? '+'
                    : tx.txType === 'out'
                    ? '-'
                    : tx.qty > 0
                    ? '+'
                    : '';

                return (
                  <tr key={tx.id} className="hover:bg-alora-linen/70">
                    <td className="py-3 px-4 font-mono text-[11px] text-[#334155]">
                      {formatDateWib(tx.createdAt, true)}
                    </td>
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
                          <div className="font-mono text-[11px] text-[#334155]">
                            {item?.skuCode}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge label={badge.label} tone={badge.tone} />
                    </td>
                    <td className="py-3 px-4">
                      {tx.allocationTarget === 'spk' ? (
                        <StatusBadge
                          label={spk?.spkCode ?? tx.spkId ?? 'SPK'}
                          tone="navy"
                          mono
                        />
                      ) : (
                        <StatusBadge label="Umum / Lantai" tone="neutral" />
                      )}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono text-sm font-extrabold ${
                        tx.txType === 'out' || (tx.txType === 'opname' && tx.qty < 0)
                          ? 'text-alora-danger'
                          : 'text-alora-success-ink'
                      }`}
                    >
                      {signedPrefix}
                      {formatQty(tx.qty, item?.unit)}
                    </td>
                    {showFinancials ? (
                      <td className="py-3 px-4 text-right font-mono font-semibold text-[#14171A]">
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
  );
};
