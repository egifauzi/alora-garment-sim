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

interface FabricStockMobileCardsProps {
  rolls: FabricRoll[];
  warehouses?: readonly WarehouseSite[];
  motifMap: Map<string, FabricMotif>;
  typeMap: Map<string, FabricType>;
  spkMap: Map<string, ProductionSpk>;
  showFinancials: boolean;
  currentUser: UserProfile | null;
  canPrintQr?: boolean;
  onPrintRoll: (roll: FabricRoll, motif?: FabricMotif) => void;
}

export const FabricStockMobileCards: React.FC<FabricStockMobileCardsProps> = ({
  rolls,
  warehouses,
  motifMap,
  typeMap,
  spkMap,
  showFinancials,
  currentUser,
  canPrintQr = true,
  onPrintRoll,
}) => {
  const store = useOptionalAloraStore();
  const showWh = store ? isMultiWarehouseEnabled(store.companySettings) : true;
  if (rolls.length === 0) {
    return (
      <div className="p-4 lg:hidden">
        <EmptyState
          title="Tidak ada data roll kain sesuai filter."
          description="Ubah kata kunci pencarian, pilihan motif, atau filter status roll."
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
      {rolls.map((roll) => {
        const motif = motifMap.get(roll.motifId);
        const fType = motif ? typeMap.get(motif.fabricTypeId) : undefined;
        const meta = FABRIC_STATUS_META[roll.status];
        const linkedSpk = roll.spkId ? spkMap.get(roll.spkId) : undefined;
        const loc = resolveActualFabricRollLocation(roll);

        return (
          <div key={roll.id} className="min-w-0 space-y-2.5 p-4 md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2.5">
                <EntityThumbnail
                  src={motif?.photoUrl}
                  alt={motif?.motifName ?? roll.motifId}
                  fallbackCode={motif?.motifCode}
                  size="lg"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#14171A]">
                    <span className="alora-code-mono">{roll.qrCode}</span>{' '}
                    <span className="tabular-nums text-alora-navy">
                      • {padRollNum(roll.rollNumber)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-[#14171A]">
                    {motif?.motifName ?? roll.motifId}
                  </div>
                  <div className="text-xs text-[#334155]">
                    {fType?.name ?? 'Kain'} • {motif?.colorVariant}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <StatusBadge label={meta.label} tone={meta.tone} />
                <FabricAgeBadge roll={roll} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-xl border border-alora-border bg-alora-linen p-2.5 text-xs tabular-nums">
              <div>
                <span className="text-xs text-[#334155]">Panjang Awal</span>
                <div className="text-sm font-bold text-[#14171A]">
                  {formatQty(roll.yardInitial, 'Yard')}
                </div>
              </div>
              <div>
                <span className="text-xs text-[#334155]">Lokasi Saat Ini</span>
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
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
                    <span className="inline-flex items-center gap-1 rounded-md border border-alora-border bg-white px-1.5 py-0.5 text-xs font-semibold text-alora-navy">
                      <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                      <span>{getWarehouseNameById(roll.warehouseId, warehouses)}</span>
                    </span>
                  )) : null}
                </div>
                {loc.historyLabel ? (
                  <div className="text-xs font-medium text-[#526071]">{loc.historyLabel}</div>
                ) : null}
                {roll.lastReceivingLocation ? (
                  <div className="text-xs text-[#526071]">Terima: {roll.lastReceivingLocation}</div>
                ) : null}
              </div>
              {roll.returnToRackReason || (roll.rollHistory && roll.rollHistory.length > 0) ? (
                <div className="col-span-2 flex flex-wrap items-center justify-between gap-1 border-t border-alora-border pt-1.5 text-xs text-[#526071]">
                  {roll.returnToRackReason ? <span>{roll.returnToRackReason}</span> : <span />}
                  {roll.rollHistory && roll.rollHistory.length > 0 ? (
                    <span className="tabular-nums">Riwayat: {roll.rollHistory.length} mutasi</span>
                  ) : null}
                </div>
              ) : null}
              {roll.yardUsedInSpk > 0 || roll.yardReturned > 0 ? (
                <div className="col-span-2 flex justify-between border-t border-alora-border pt-1.5 text-xs">
                  <span className="text-[#334155]">
                    Terpakai: {formatQty(roll.yardUsedInSpk, 'Yd')}
                  </span>
                  {roll.yardReturned > 0 ? (
                    <span className="font-semibold text-alora-danger">
                      Retur: {formatQty(roll.yardReturned, 'Yd')}
                    </span>
                  ) : null}
                </div>
              ) : null}
              {showFinancials ? (
                <div className="col-span-2 flex items-start justify-between gap-2 border-t border-alora-border pt-1.5 text-xs">
                  <span className="text-[#334155]">Harga Beli / Yard</span>
                  <div className="text-right">
                    <span className="font-semibold text-[#14171A]">
                      {roll.priceStatus === 'pending_finance'
                        ? 'Menunggu Nota'
                        : formatRp(roll.pricePerYardRp, currentUser)}
                    </span>
                    {roll.priceStatus !== 'pending_finance' && roll.priceCorrectionNote ? (
                      <div className="mt-0.5 text-xs font-normal text-[#526071]">
                        {roll.priceCorrectionNote}
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="text-xs tabular-nums text-[#334155]">
                {roll.supplierName} • {formatDateWib(roll.receivedAt)}
                {linkedSpk ? <> • <span className="alora-code-mono">{linkedSpk.spkCode}</span></> : null}
              </div>
              {canPrintQr ? (
                <button
                  type="button"
                  onClick={() => onPrintRoll(roll, motif)}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs font-semibold text-[#14171A] hover:border-alora-navy"
                >
                  <Printer className="h-3.5 w-3.5 shrink-0 text-alora-navy" />
                  <span>Cetak QR</span>
                </button>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
};
