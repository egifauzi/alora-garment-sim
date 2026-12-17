import React from 'react';
import { MapPin, Printer } from 'lucide-react';
import { EmptyState, EntityThumbnail, StatusBadge } from '../../components/shared';
import { getWarehouseNameById } from '../../data/seedWarehouses';
import { resolveActualFabricRollLocation } from '../../domain/actualLocationResolver';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import {
  isMultiWarehouseEnabled,
  type FabricMotif,
  type FabricRoll,
  type FabricType,
  type ProductionSpk,
  type UserProfile,
  type WarehouseSite,
} from '../../types';
import { formatDateWib, formatQty, formatRp } from '../../utils/formatters';
import { FabricAgeBadge } from './FabricAgeBadge';
import { FABRIC_STATUS_META, padRollNum } from './fabricUiHelpers';

export interface FabricStockDesktopTableProps {
  rolls: FabricRoll[];
  warehouses?: readonly WarehouseSite[];
  motifMap: Map<string, FabricMotif>;
  typeMap: Map<string, FabricType>;
  spkMap: Map<string, ProductionSpk>;
  showFinancials: boolean;
  currentUser: UserProfile | null;
  canPrintQr: boolean;
  onPrintRoll: (roll: FabricRoll, motif?: FabricMotif) => void;
}

export const FabricStockDesktopTable: React.FC<FabricStockDesktopTableProps> = ({
  rolls,
  warehouses,
  motifMap,
  typeMap,
  spkMap,
  showFinancials,
  currentUser,
  canPrintQr,
  onPrintRoll,
}) => {
  const store = useOptionalAloraStore();
  const showWh = store ? isMultiWarehouseEnabled(store.companySettings) : true;
  return (
  <div className="hidden lg:block lg:overflow-x-auto">
    <table className="w-full border-collapse text-left alora-type-table tabular-nums">
      <thead className="sticky top-0 z-10 bg-alora-navy">
        <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
          <th className="py-3 px-2.5 xl:px-4">Kode QR &amp; Tgl</th>
          <th className="py-3 px-2.5 xl:px-4">Motif &amp; Bahan</th>
          <th className="py-3 px-2.5 xl:px-4">Lokasi &amp; Supplier</th>
          <th className="py-3 px-2.5 xl:px-4 text-right">Panjang Roll</th>
          {showFinancials ? (
            <th className="py-3 px-2.5 xl:px-4 text-right">Harga / Yard</th>
          ) : null}
          <th className="py-3 px-2.5 xl:px-4">Status</th>
          {canPrintQr ? (
            <th className="py-3 px-2.5 xl:px-4 text-right">Cetak QR</th>
          ) : null}
        </tr>
      </thead>
      <tbody className="divide-y divide-alora-border">
        {rolls.length === 0 ? (
          <tr>
            <td
              colSpan={(showFinancials ? 6 : 5) + (canPrintQr ? 1 : 0)}
              className="p-4"
            >
              <EmptyState
                title="Tidak ada data roll kain sesuai filter."
                description="Ubah kata kunci pencarian, pilihan motif, atau filter status roll untuk melihat stok lainnya."
              />
            </td>
          </tr>
        ) : (
          rolls.map((roll) => {
            const motif = motifMap.get(roll.motifId);
            const fType = motif ? typeMap.get(motif.fabricTypeId) : undefined;
            const meta = FABRIC_STATUS_META[roll.status];
            const linkedSpk = roll.spkId ? spkMap.get(roll.spkId) : undefined;
            const loc = resolveActualFabricRollLocation(roll);

            return (
              <tr key={roll.id} className="hover:bg-alora-linen">
                <td className="py-3 px-2.5 xl:px-4">
                  <div className="alora-code-mono text-xs font-bold text-[#14171A]">
                    {roll.qrCode}
                  </div>
                  <div className="mt-0.5 text-xs text-[#334155]">
                    {padRollNum(roll.rollNumber)} • {formatDateWib(roll.receivedAt)}
                  </div>
                  <FabricAgeBadge roll={roll} className="mt-1" />
                </td>
                <td className="py-3 px-2.5 xl:px-4">
                  <div className="flex items-center gap-2.5">
                    <EntityThumbnail
                      src={motif?.photoUrl}
                      alt={motif?.motifName ?? roll.motifId}
                      fallbackCode={motif?.motifCode}
                      size="md"
                    />
                    <div>
                      <div className="font-semibold text-[#14171A]">
                        {motif?.motifName ?? roll.motifId}
                      </div>
                      <div className="text-xs text-[#334155]">
                        {fType?.name ?? 'Kain'} • {motif?.colorVariant}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-2.5 xl:px-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="alora-code-mono text-xs font-bold text-alora-navy">
                      {loc.currentLocation}
                    </span>
                    {showWh ? (roll.status === 'in_transit_warehouse' && roll.transitTargetWarehouseId ? (
                      <StatusBadge
                        label={`Transit → ${getWarehouseNameById(roll.transitTargetWarehouseId, warehouses)}`}
                        tone="warning"
                        size="sm"
                      />
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 text-xs font-semibold text-alora-navy">
                        <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                        <span>{getWarehouseNameById(roll.warehouseId, warehouses)}</span>
                      </span>
                    )) : null}
                  </div>
                  {loc.historyLabel ? (
                    <div className="text-xs font-medium text-[#526071]">{loc.historyLabel}</div>
                  ) : null}
                  <div className="text-xs text-[#334155]">{roll.supplierName}</div>
                  {roll.lastReceivingLocation ? (
                    <div className="mt-0.5 text-xs text-[#526071]">
                      Terima: {roll.lastReceivingLocation}
                    </div>
                  ) : null}
                </td>
                <td className="py-3 px-2.5 xl:px-4 text-right">
                  <div className="text-sm font-bold text-[#14171A]">
                    {formatQty(roll.yardInitial, 'Yd')}
                  </div>
                  {roll.yardUsedInSpk > 0 || roll.yardReturned > 0 ? (
                    <div className="text-xs text-[#334155]">
                      Pakai {formatQty(roll.yardUsedInSpk)}
                      {roll.yardReturned > 0
                        ? ` • Retur ${formatQty(roll.yardReturned)}`
                        : ''}
                    </div>
                  ) : null}
                </td>
                {showFinancials ? (
                  <td className="py-3 px-2.5 xl:px-4 text-right font-semibold text-[#14171A]">
                    {roll.priceStatus === 'pending_finance' ? (
                      <StatusBadge label="Menunggu Nota" tone="warning" />
                    ) : (
                      <div>
                        <div>{formatRp(roll.pricePerYardRp, currentUser)}</div>
                        {roll.priceCorrectionNote ? (
                          <div className="mt-0.5 text-xs font-normal text-[#526071]">
                            {roll.priceCorrectionNote}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </td>
                ) : null}
                <td className="py-3 px-2.5 xl:px-4">
                  <StatusBadge label={meta.label} tone={meta.tone} />
                  {linkedSpk ? (
                    <div className="alora-code-mono mt-1 text-xs text-[#334155]">
                      {linkedSpk.spkCode}
                    </div>
                  ) : null}
                  {roll.returnToRackReason ? (
                    <div className="mt-0.5 text-xs text-[#526071]">
                      {roll.returnToRackReason}
                    </div>
                  ) : null}
                  {roll.rollHistory && roll.rollHistory.length > 0 ? (
                    <div className="mt-0.5 text-xs tabular-nums text-[#526071]">
                      Riwayat: {roll.rollHistory.length} mutasi
                    </div>
                  ) : null}
                </td>
                {canPrintQr ? (
                  <td className="py-3 px-2.5 xl:px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onPrintRoll(roll, motif)}
                      className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14171A] hover:border-alora-navy"
                    >
                      <Printer className="h-3.5 w-3.5 shrink-0 text-alora-navy" />
                      <span>Cetak QR</span>
                    </button>
                  </td>
                ) : null}
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  </div>
  );
};
