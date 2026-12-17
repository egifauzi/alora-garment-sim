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
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,265px),1fr))] gap-3.5">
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

          return (
            <div
              key={motif.id}
              className={`alora-card-interactive relative rounded-2xl border bg-white p-4 shadow-2xs ${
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
                className="alora-card-overlay-btn block w-full rounded-xl text-left after:absolute after:inset-0 after:rounded-2xl focus:outline-none"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap font-mono text-xs font-bold text-alora-navy">
                    {motif.motifCode}
                  </span>
                  <StatusBadge
                    label={isLow ? 'Stok Menipis' : 'Aman'}
                    tone={isLow ? 'danger' : 'success'}
                    size="sm"
                    className="shrink-0"
                  />
                </div>
                <div className="mt-2.5 flex min-w-0 items-center gap-3">
                  <EntityThumbnail
                    src={motif.photoUrl}
                    alt={motif.motifName}
                    fallbackCode={motif.motifCode}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-sm font-bold text-[#14171A]">
                      {motif.motifName}
                    </div>
                    <div className="truncate text-xs text-[#334155]">
                      {motif.colorVariant}
                    </div>
                    {racks.length > 0 ? (
                      <div className="mt-1 inline-flex min-w-0 max-w-full items-center gap-1 overflow-hidden rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 text-[0.6875rem] font-semibold tracking-[0.02em] text-alora-navy">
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
                  className="mt-2.5 overflow-hidden rounded-lg border border-alora-border bg-alora-linen px-2 py-1 text-[0.6875rem] font-medium text-[#334155] tabular-nums"
                >
                  <OverflowMarqueeText text={filterContextNote} />
                </div>
              ) : null}

              <div className="mt-2.5 flex items-end justify-between gap-2 border-t border-alora-border pt-2.5">
                <div className="tabular-nums">
                  <div className="font-display text-sm font-bold text-alora-navy">
                    {rollCount} Roll • {formatQty(totalYards, 'Yd')}
                  </div>
                  <div className="text-xs text-[#334155]">
                    Min {formatQty(motif.minStockYards, 'Yd')}
                  </div>
                </div>
                <div className="relative z-10 flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Pratinjau motif ${motif.motifName}`}
                    title="Perbesar motif"
                    onClick={() => setPreviewMotif(motif)}
                    className="inline-flex min-h-11 sm:min-h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-alora-border-strong bg-white text-alora-navy hover:bg-alora-linen"
                  >
                    <ZoomIn className="h-3.5 w-3.5 text-alora-gold-ink" aria-hidden="true" />
                  </button>
                  {canPrintQr && motifActiveRolls.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => onPrintRolls(motifActiveRolls, motif)}
                      className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-border-strong bg-alora-linen px-2.5 py-1.5 text-xs font-semibold text-[#14171A] hover:bg-white"
                    >
                      <Printer className="h-3.5 w-3.5 shrink-0 text-alora-navy" />
                      <span>Cetak QR ({motifActiveRolls.length})</span>
                    </button>
                  ) : null}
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
