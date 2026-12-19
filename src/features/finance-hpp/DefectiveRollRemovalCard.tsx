import React from 'react';
import { FileMinus2 } from 'lucide-react';
import { EmptyState, LogTimestampCells, LogTimestampGrid, StatusBadge } from '../../components/shared';
import type { DefectiveRollRemovalEvent, FabricRollStatus, UserProfile } from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';

interface DefectiveRollRemovalCardProps {
  events: readonly DefectiveRollRemovalEvent[];
  totalRemovedRp: number;
  currentUser: UserProfile;
}

const REMOVAL_STATUS_LABEL: Record<FabricRollStatus, string> = {
  pending_scan_in: 'Menunggu Scan Masuk',
  in_stock: 'Di Rak Gudang',
  issued_to_cutting: 'Meja Cutting',
  consumed_in_spk: 'Sebagian Terpakai SPK',
  menunggu_kembali_rak: 'Tunggu Kembali Rak',
  ditahan_meja_gelar: 'Ditahan Produksi',
  menunggu_terima_retur: 'Menunggu Dijemput (Retur)',
  karantina_retur: 'Rak Retur',
  dikirim_ke_supplier: 'Dikirim ke Supplier',
  selesai_retur: 'Selesai Retur Fisik',
  in_transit_warehouse: 'Transit Antar Gudang',
};

export const DefectiveRollRemovalCard: React.FC<DefectiveRollRemovalCardProps> = ({
  events,
  totalRemovedRp,
  currentUser,
}) => (
  <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
    <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-alora-danger-border bg-alora-danger-soft text-alora-danger">
          <FileMinus2 className="h-4 w-4" />
        </div>
        <div>
          <h3 className="alora-type-subheading">
            Catatan Pengeluaran Nilai Kain Cacat dari Buku (Non-Aset)
          </h3>
          <p className="alora-type-caption mt-0.5">
            Yard kain cacat langsung dikeluarkan dari nilai persediaan aktif dan tidak dibukukan sebagai aset klaim, dengan rekonsiliasi buku besar tetap Selisih Rp 0.
          </p>
        </div>
      </div>
      <StatusBadge
        label={`${events.length} Kejadian • ${formatRp(totalRemovedRp, currentUser)}`}
        tone={events.length > 0 ? 'warning' : 'neutral'}
      />
    </div>

    {events.length === 0 ? (
      <div className="p-4 sm:p-5">
        <EmptyState
          icon={<FileMinus2 className="h-5 w-5 text-alora-navy" />}
          title="Belum Ada Pengeluaran Kain Cacat"
          description="Seluruh roll kain masih aktif di persediaan atau terpakai penuh pada seri produksi."
        />
      </div>
    ) : (
      <>
        <div className="alora-odd-last-full grid grid-cols-1 gap-2.5 p-3.5 md:grid-cols-2 lg:hidden">
          {events.map((ev) => (
            <div
              key={ev.rollId}
              className="min-w-0 space-y-1.5 rounded-xl border border-alora-border bg-alora-linen p-3.5 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold tabular-nums text-alora-navy">{ev.qrCode}</div>
                  <div className="font-semibold text-[#14171A]">{ev.motifName}</div>
                  <div className="text-[#334155]">
                    {ev.supplierName}
                    {ev.spkCode ? ` • ${ev.spkCode}` : ''}
                  </div>
                </div>
                <span className="shrink-0 font-bold tabular-nums text-alora-danger">
                  {formatRp(ev.removedValueRp, currentUser)}
                </span>
              </div>
              <LogTimestampGrid iso={ev.removedAt} />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-alora-border pt-1.5 tabular-nums text-[#334155]">
                <span>
                  {formatQty(ev.yardRemoved, 'yd')} dari {formatQty(ev.yardInitial, 'yd')}
                </span>
                <span>{REMOVAL_STATUS_LABEL[ev.status]}</span>
              </div>
              <div className="text-[#14171A]">Alasan: {ev.reason}</div>
            </div>
          ))}
        </div>

        <div className="hidden overflow-x-auto lg:block">
          <table className="alora-type-table w-full border-collapse text-left tabular-nums">
            <thead>
              <tr className="border-b border-alora-gold/30 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                <th className="px-4 py-2.5">QR Roll</th>
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-4 py-2.5">Waktu</th>
                <th className="px-4 py-2.5">Motif &amp; Supplier</th>
                <th className="px-4 py-2.5">SPK</th>
                <th className="px-4 py-2.5 text-right">Yard</th>
                <th className="px-4 py-2.5 text-right">Nilai Dikeluarkan</th>
                <th className="px-4 py-2.5">Alasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-alora-border bg-white">
              {events.map((ev) => (
                <tr key={ev.rollId} className="hover:bg-alora-linen">
                  <td className="px-4 py-2.5">
                    <div className="font-bold tabular-nums text-alora-navy">{ev.qrCode}</div>
                  </td>
                  <LogTimestampCells iso={ev.removedAt} className="px-4 py-2.5" />
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-[#14171A]">{ev.motifName}</div>
                    <div className="text-xs text-[#334155]">
                      {ev.supplierName} • {REMOVAL_STATUS_LABEL[ev.status]}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-[#334155]">{ev.spkCode ?? '—'}</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-[#14171A]">
                    {formatQty(ev.yardRemoved, 'yd')}
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold text-alora-danger">
                    {formatRp(ev.removedValueRp, currentUser)}
                  </td>
                  <td className="px-4 py-2.5 text-[#334155]">{ev.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )}
  </section>
);
