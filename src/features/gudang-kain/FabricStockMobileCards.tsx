import React from 'react';
import { MapPin, Printer } from 'lucide-react';
import { EmptyState, EntityThumbnail, OverflowMarqueeText, StatusBadge } from '../../components/shared';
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
    <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-2.5 md:p-3 lg:hidden">
      {rolls.map((roll) => {
        const motif = motifMap.get(roll.motifId);
        const fType = motif ? typeMap.get(motif.fabricTypeId) : undefined;
        const meta = FABRIC_STATUS_META[roll.status];
        const linkedSpk = roll.spkId ? spkMap.get(roll.spkId) : undefined;
        const loc = resolveActualFabricRollLocation(roll);
        const motifSubtitle = motif?.colorVariant
          ? `${fType?.name ?? 'Kain'} • ${motif.colorVariant}`
          : (fType?.name ?? 'Kain');

        return (
          <div
            key={roll.id}
            data-testid="fabric-roll-mobile-row"
            className="min-w-0 space-y-1.5 px-2.5 py-2 md:rounded-xl md:border md:border-alora-border md:bg-white md:p-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-start gap-2">
                <EntityThumbnail
                  src={motif?.photoUrl}
                  alt={motif?.motifName ?? roll.motifId}
                  fallbackCode={motif?.motifCode}
                  size="md"
                  className="mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-1 text-[0.6875rem] font-bold leading-tight text-[#14171A] sm:text-xs">
                    <span className="alora-code-mono">{roll.qrCode}</span>
                    <span className="tabular-nums text-alora-navy">
                      • {padRollNum(roll.rollNumber)}
                    </span>
                  </div>
                  <OverflowMarqueeText
                    text={motif?.motifName ?? roll.motifId}
                    className="font-display text-[0.8125rem] font-bold leading-tight text-[#14171A] sm:text-sm"
                  />
                  <OverflowMarqueeText
                    text={motifSubtitle}
                    className="text-[0.6875rem] leading-tight text-[#334155] sm:text-xs"
                  />
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-0.5">
                <StatusBadge
                  label={meta.label}
                  tone={meta.tone}
                  size="sm"
                  className="max-sm:max-w-[9.5rem] max-sm:whitespace-normal max-sm:break-words max-sm:px-1.5 max-sm:py-0.5 max-sm:text-right max-sm:text-[0.625rem]"
                />
                <FabricAgeBadge
                  roll={roll}
                  className="max-sm:px-1.5 max-sm:py-0.5 max-sm:text-[0.625rem]"
                />
              </div>
            </div>

            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-lg border border-alora-border bg-alora-linen px-2.5 py-1.5 text-[0.6875rem] leading-tight tabular-nums sm:text-xs">
              <div className="shrink-0">
                <span className="text-[0.625rem] text-[#334155] sm:text-xs">Panjang Awal</span>
                <div className="text-xs font-bold text-[#14171A] sm:text-sm">
                  {formatQty(roll.yardInitial, 'Yard')}
                </div>
              </div>
              <div className="min-w-0">
                <span className="text-[0.625rem] text-[#334155] sm:text-xs">Lokasi Saat Ini</span>
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  <span className="alora-code-mono text-[0.6875rem] font-bold text-alora-navy sm:text-xs">
                    {loc.currentLocation}
                  </span>
                  {showWh ? (roll.status === 'in_transit_warehouse' && roll.transitTargetWarehouseId ? (
                    <StatusBadge
                      label={`Transit → ${getWarehouseNameById(roll.transitTargetWarehouseId, warehouses)}`}
                      tone="warning"
                      size="sm"
                      className="max-sm:px-1.5 max-sm:py-0.5 max-sm:text-[0.625rem]"
                    />
                  ) : (
                    <span className="inline-flex min-w-0 max-w-full items-center gap-0.5 overflow-hidden rounded-md border border-alora-border bg-white px-1.5 py-0.5 text-[0.625rem] font-semibold text-alora-navy sm:text-xs">
                      <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                      <OverflowMarqueeText text={getWarehouseNameById(roll.warehouseId, warehouses)} />
                    </span>
                  )) : null}
                </div>
                {loc.historyLabel ? (
                  <div className="mt-0.5 text-[0.6875rem] font-medium text-[#526071] sm:text-xs">
                    {loc.historyLabel}
                  </div>
                ) : null}
                {roll.lastReceivingLocation ? (
                  <div className="text-[0.6875rem] text-[#526071] sm:text-xs">
                    Terima: {roll.lastReceivingLocation}
                  </div>
                ) : null}
              </div>
              {roll.returnToRackReason || (roll.rollHistory && roll.rollHistory.length > 0) ? (
                <div className="col-span-2 flex flex-wrap items-center justify-between gap-1 border-t border-alora-border/80 pt-1 text-[0.6875rem] text-[#526071] sm:text-xs">
                  {roll.returnToRackReason ? <span>{roll.returnToRackReason}</span> : <span />}
                  {roll.rollHistory && roll.rollHistory.length > 0 ? (
                    <span className="tabular-nums">Riwayat: {roll.rollHistory.length} mutasi</span>
                  ) : null}
                </div>
              ) : null}
              {roll.yardUsedInSpk > 0 || roll.yardReturned > 0 ? (
                <div className="col-span-2 flex justify-between gap-2 border-t border-alora-border/80 pt-1 text-[0.6875rem] sm:text-xs">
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
                <div className="col-span-2 flex items-start justify-between gap-2 border-t border-alora-border/80 pt-1 text-[0.6875rem] sm:text-xs">
                  <span className="text-[#334155]">Harga Beli / Yard</span>
                  <div className="text-right">
                    <span className="font-semibold text-[#14171A]">
                      {roll.priceStatus === 'pending_finance'
                        ? 'Menunggu Nota'
                        : formatRp(roll.pricePerYardRp, currentUser)}
                    </span>
                    {roll.priceStatus !== 'pending_finance' && roll.priceCorrectionNote ? (
                      <div className="mt-0.5 text-[0.6875rem] font-normal text-[#526071] sm:text-xs">
                        {roll.priceCorrectionNote}
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1 break-words text-[0.6875rem] leading-tight tabular-nums text-[#334155] sm:text-xs">
                {roll.supplierName} • {formatDateWib(roll.receivedAt)}
                {linkedSpk ? <> • <span className="alora-code-mono">{linkedSpk.spkCode}</span></> : null}
              </div>
              {canPrintQr ? (
                <button
                  type="button"
                  onClick={() => onPrintRoll(roll, motif)}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-[0.6875rem] font-semibold text-[#14171A] hover:border-alora-navy sm:min-h-10 sm:rounded-xl sm:px-3.5 sm:text-xs"
                >
                  <Printer className="h-3.5 w-3.5 shrink-0 text-alora-navy" aria-hidden="true" />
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
