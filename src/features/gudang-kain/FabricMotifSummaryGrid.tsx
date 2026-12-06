import React from 'react';
import { Printer } from 'lucide-react';
import { EntityThumbnail, StatusBadge } from '../../components/shared';
import type { FabricMotif, FabricRoll } from '../../types';
import { formatQty } from '../../utils/formatters';
import { getActiveMotifYards } from './fabricUiHelpers';

export interface FabricMotifSummaryGridProps {
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  motifFilter: string;
  canPrintQr: boolean;
  onToggleMotifFilter: (motifId: string) => void;
  onPrintRolls: (rolls: FabricRoll[], motifOverride?: FabricMotif) => void;
}

export const FabricMotifSummaryGrid: React.FC<FabricMotifSummaryGridProps> = ({
  fabricMotifs,
  fabricRolls,
  motifFilter,
  canPrintQr,
  onToggleMotifFilter,
  onPrintRolls,
}) => (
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
                size="md"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate font-display text-sm font-bold text-[#14171A]">
                  {motif.motifName}
                </div>
                <div className="truncate text-xs text-[#334155]">
                  {motif.colorVariant}
                </div>
              </div>
            </div>
          </button>

          <div className="mt-3 flex items-end justify-between gap-2 border-t border-alora-border pt-2.5">
            <div className="tabular-nums">
              <div className="font-display text-sm font-bold text-alora-navy">
                {rollCount} Roll • {formatQty(totalYards, 'Yd')}
              </div>
              <div className="text-xs text-[#334155]">
                Min {formatQty(motif.minStockYards, 'Yd')}
              </div>
            </div>
            {canPrintQr && motifActiveRolls.length > 0 ? (
              <button
                type="button"
                onClick={() => onPrintRolls(motifActiveRolls, motif)}
                className="relative z-10 inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1 rounded-lg border border-alora-border-strong bg-alora-linen px-2.5 py-1.5 text-xs font-semibold text-[#14171A] hover:bg-white"
              >
                <Printer className="h-3.5 w-3.5 text-alora-navy" />
                <span>QR ({motifActiveRolls.length})</span>
              </button>
            ) : null}
          </div>
        </div>
      );
    })}
  </div>
);
