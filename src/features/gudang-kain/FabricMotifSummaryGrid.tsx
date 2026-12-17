import React, { useState } from 'react';
import { MapPin, Printer, ZoomIn } from 'lucide-react';
import {
  EmptyState,
  EntityThumbnail,
  OverflowMarqueeText,
  StatusBadge,
  SwatchPreviewModal,
} from '../../components/shared';
import { resolveActualFabricRollLocation } from '../../domain/actualLocationResolver';
import type { FabricMotif, FabricRoll, FabricRollStatus } from '../../types';
import { formatQty } from '../../utils/formatters';
import { FABRIC_STATUS_META, getActiveMotifYards } from './fabricUiHelpers';

export interface FabricMotifSummaryGridProps {
  fabricMotifs: FabricMotif[];
  /** Complete dataset of fabric rolls so rack health, totals, Aman/Stok Menipis, and QR count never lie. */
  fabricRolls: FabricRoll[];
  /** Optional currently filtered rolls for quiet filter-context annotation. */
  filteredRolls?: FabricRoll[];
  activeStatusFilter?: FabricRollStatus | 'ALL';
  hasActiveSearch?: boolean;
  motifFilter: string;
  canPrintQr: boolean;
  onToggleMotifFilter: (motifId: string) => void;
  onPrintRolls: (rolls: FabricRoll[], motifOverride?: FabricMotif) => void;
}

const ACTIVE_OUTSIDE_RACK_STATUSES = new Set<FabricRollStatus>([
  'issued_to_cutting',
  'menunggu_kembali_rak',
  'ditahan_meja_gelar',
  'menunggu_terima_retur',
  'karantina_retur',
  'dikirim_ke_supplier',
  'in_transit_warehouse',
]);

function collectMotifLocations(motifId: string, allRolls: readonly FabricRoll[]): string[] {
  const warehouseRolls = allRolls.filter(
    (r) => r.motifId === motifId && (r.status === 'pending_scan_in' || r.status === 'in_stock'),
  );
  const warehouseLocs = Array.from(
    new Set(warehouseRolls.map((r) => resolveActualFabricRollLocation(r).currentLocation).filter(Boolean)),
  );
  if (warehouseLocs.length > 0) return warehouseLocs;
  const floorRolls = allRolls.filter(
    (r) => r.motifId === motifId && ACTIVE_OUTSIDE_RACK_STATUSES.has(r.status),
  );
  return Array.from(
    new Set(floorRolls.map((r) => resolveActualFabricRollLocation(r).currentLocation).filter(Boolean)),
  );
}

function buildFilterContextNote(params: {
  matchedCount: number;
  activeStatusFilter: FabricRollStatus | 'ALL';
  hasActiveSearch: boolean;
}): string | null {
  const { matchedCount, activeStatusFilter, hasActiveSearch } = params;
  if (activeStatusFilter !== 'ALL') {
    return `Saringan: ${matchedCount} Roll ${FABRIC_STATUS_META[activeStatusFilter].label}`;
  }
  if (hasActiveSearch) {
    return matchedCount > 0 ? `Saringan: ${matchedCount} Roll sesuai cari` : 'Saringan: Cocok nama motif';
  }
  return null;
}

export const FabricMotifSummaryGrid: React.FC<FabricMotifSummaryGridProps> = ({
  fabricMotifs,
  fabricRolls,
  filteredRolls,
  activeStatusFilter = 'ALL',
  hasActiveSearch = false,
  motifFilter,
  canPrintQr,
  onToggleMotifFilter,
  onPrintRolls,
}) => {
  const [previewMotif, setPreviewMotif] = useState<FabricMotif | null>(null);

  if (fabricMotifs.length === 0) {
    return (
      <EmptyState
        title="Tidak ada motif kain yang cocok dengan filter."
        description="Ubah kata kunci pencarian, pilihan motif, atau status roll untuk melihat kartu motif lainnya."
      />
    );
  }

  const previewStats = previewMotif ? getActiveMotifYards(previewMotif.id, fabricRolls) : null;
  const previewRacks = previewMotif ? collectMotifLocations(previewMotif.id, fabricRolls) : [];
  const previewActiveRolls = previewMotif
    ? fabricRolls.filter(
        (r) =>
          r.motifId === previewMotif.id &&
          (r.status === 'pending_scan_in' || r.status === 'in_stock'),
      )
    : [];

  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(min(100%,265px),1fr))] sm:gap-3.5">
        {fabricMotifs.map((motif) => {
          const { rollCount, totalYards } = getActiveMotifYards(motif.id, fabricRolls);
          const isLow = totalYards < motif.minStockYards;
          const isSelected = motifFilter === motif.id;
          const motifActiveRolls = fabricRolls.filter(
            (r) =>
              r.motifId === motif.id &&
              (r.status === 'pending_scan_in' || r.status === 'in_stock'),
          );
          const racks = collectMotifLocations(motif.id, fabricRolls);
          const matchedCount = (filteredRolls ?? fabricRolls).filter((r) => r.motifId === motif.id).length;
          const filterContextNote = buildFilterContextNote({
            matchedCount,
            activeStatusFilter,
            hasActiveSearch,
          });

          const showPrintButton = canPrintQr && motifActiveRolls.length > 0;
          const printLabel = `Cetak QR (${motifActiveRolls.length})`;

          return (
            <div
              key={motif.id}
              className={`alora-card-interactive relative flex min-w-0 flex-col rounded-2xl border bg-white p-2.5 shadow-2xs sm:p-4 ${
                isSelected
                  ? 'border-alora-navy ring-1 ring-alora-navy'
                  : 'border-alora-border hover:border-alora-border-strong'
              }`}
            >
              <button
                type="button"
                onClick={() => onToggleMotifFilter(motif.id)}
                aria-pressed={isSelected}
                aria-controls="alora-fabric-stock-table"
                className="alora-card-overlay-btn block w-full min-w-0 rounded-xl text-left after:absolute after:inset-0 after:z-[1] after:rounded-2xl focus:outline-none"
              >
                <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                  <OverflowMarqueeText
                    text={motif.motifCode}
                    className="max-w-full font-mono text-[0.6875rem] font-bold text-alora-navy sm:w-auto sm:flex-initial sm:text-xs"
                  />
                  <StatusBadge
                    label={isLow ? 'Stok Menipis' : 'Aman'}
                    tone={isLow ? 'danger' : 'success'}
                    size="sm"
                    className="shrink-0 max-sm:px-1.5 max-sm:py-0.5 max-sm:text-[0.625rem]"
                  />
                </div>
                <div className="mt-2 flex min-w-0 flex-col gap-2 sm:mt-2.5 sm:flex-row sm:items-center sm:gap-3">
                  <span className="flex w-full items-center justify-center rounded-xl border border-alora-border bg-alora-linen py-2 sm:w-auto sm:shrink-0 sm:rounded-lg sm:border-0 sm:bg-transparent sm:p-0">
                    <EntityThumbnail
                      src={motif.photoUrl}
                      alt={motif.motifName}
                      fallbackCode={motif.motifCode}
                      size="lg"
                      className="max-sm:h-14 max-sm:w-14 max-sm:[&>*:first-child]:h-full max-sm:[&>*:first-child]:w-full"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <OverflowMarqueeText
                      text={motif.motifName}
                      className="font-display text-xs font-bold leading-snug text-[#14171A] sm:text-sm"
                    />
                    <OverflowMarqueeText
                      text={motif.colorVariant}
                      className="text-[0.6875rem] leading-snug text-[#334155] sm:text-xs"
                    />
                    {racks.length > 0 ? (
                      <div className="mt-1 inline-flex min-w-0 max-w-full items-center gap-1 overflow-hidden rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 text-[0.625rem] font-semibold tracking-[0.02em] text-alora-navy sm:text-[0.6875rem]">
                        <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                        <OverflowMarqueeText text={racks.join(', ')} />
                      </div>
                    ) : null}
                  </div>
                </div>
              </button>

              {filterContextNote ? (
                <div
                  data-testid="motif-filter-context"
                  className="mt-2 overflow-hidden rounded-lg border border-alora-border bg-alora-linen px-1.5 py-1 text-[0.625rem] font-medium text-[#334155] tabular-nums sm:mt-2.5 sm:px-2 sm:text-[0.6875rem]"
                >
                  <OverflowMarqueeText text={filterContextNote} />
                </div>
              ) : null}

              <div className="mt-auto flex flex-col items-stretch gap-2 pt-2 sm:pt-2.5">
                <div className="flex flex-col items-stretch gap-2 border-t border-alora-border pt-2 sm:flex-row sm:items-end sm:justify-between sm:pt-2.5">
                  <div className="min-w-0 tabular-nums">
                    <div className="font-display text-xs font-bold leading-snug text-alora-navy sm:text-sm">
                      {rollCount} Roll • {formatQty(totalYards, 'Yd')}
                    </div>
                    <div className="text-[0.6875rem] text-[#334155] sm:text-xs">
                      Min {formatQty(motif.minStockYards, 'Yd')}
                    </div>
                  </div>
                  <div className="relative z-10 flex items-center gap-1.5 sm:shrink-0">
                    <button
                      type="button"
                      aria-label={`Pratinjau motif ${motif.motifName}`}
                      title="Perbesar motif"
                      onClick={() => setPreviewMotif(motif)}
                      className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-alora-border-strong bg-white text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-linen sm:min-h-10 sm:w-10 sm:shrink-0 sm:px-0 ${
                        showPrintButton ? 'w-10 shrink-0' : 'w-full px-2'
                      }`}
                    >
                      <ZoomIn className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                      {!showPrintButton ? <span className="sm:hidden">Pratinjau</span> : null}
                    </button>
                    {showPrintButton ? (
                      <button
                        type="button"
                        aria-label={`Cetak QR ${motif.motifName} (${motifActiveRolls.length} roll)`}
                        title={printLabel}
                        onClick={() => onPrintRolls(motifActiveRolls, motif)}
                        className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-0.5 whitespace-nowrap rounded-lg border border-alora-border-strong bg-alora-linen px-1 py-1.5 text-[0.625rem] font-semibold text-[#14171A] hover:bg-white min-[390px]:gap-1 min-[390px]:px-1.5 min-[390px]:text-[0.6875rem] sm:min-h-10 sm:flex-initial sm:shrink-0 sm:gap-1.5 sm:px-2.5 sm:text-xs"
                      >
                        <Printer className="h-3 w-3 shrink-0 text-alora-navy sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                        <OverflowMarqueeText text={printLabel} className="text-center sm:flex-none" />
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <SwatchPreviewModal
        open={Boolean(previewMotif)}
        entityKind="motif"
        title={previewMotif?.motifName ?? ''}
        subtitle={previewMotif ? `Seri Warna: ${previewMotif.colorVariant}` : undefined}
        primaryImageSrc={previewMotif?.photoUrl}
        primaryCode={previewMotif?.motifCode}
        colorHint={previewMotif?.colorVariant}
        facts={
          previewMotif && previewStats
            ? [
                {
                  label: 'Stok Rak & Area Terima',
                  value: `${previewStats.rollCount} Roll (${formatQty(previewStats.totalYards, 'Yd')})`,
                },
                {
                  label: 'Batas Minimum',
                  value: `${formatQty(previewMotif.minStockYards, 'Yd')} (${
                    previewStats.totalYards < previewMotif.minStockYards ? 'Stok Menipis' : 'Aman'
                  })`,
                },
                {
                  label: 'Lokasi Aktual',
                  value: previewRacks.length > 0 ? previewRacks.join(', ') : 'Stok Rak Kosong',
                },
              ]
            : []
        }
        action={
          canPrintQr && previewMotif && previewActiveRolls.length > 0
            ? {
                label: `Cetak QR (${previewActiveRolls.length})`,
                onClick: () => {
                  setPreviewMotif(null);
                  onPrintRolls(previewActiveRolls, previewMotif);
                },
              }
            : undefined
        }
        onClose={() => setPreviewMotif(null)}
      />
    </>
  );
};
