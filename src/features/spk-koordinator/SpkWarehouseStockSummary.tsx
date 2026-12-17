import React from 'react';
import type { FabricMotif, FabricRoll, WarehouseSite } from '../../types';
import type { MotifDraftRow } from './SpkMotifRowsEditor';
import { computePerWarehouseMotifRollBreakdown } from './spkCreateWarehouseHelper';

export interface SpkWarehouseStockSummaryProps {
  motifRows: MotifDraftRow[];
  activeMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  warehouses?: readonly WarehouseSite[];
}

export const SpkWarehouseStockSummary: React.FC<SpkWarehouseStockSummaryProps> = ({
  motifRows, activeMotifs, fabricRolls, warehouses,
}) => (
  <div className="rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2.5 text-xs">
    <div className="font-semibold text-[#14171A]">Stok Roll Kain per Lokasi Gudang</div>
    <div className="mt-1 space-y-1 text-[#334155]">
      {motifRows.map((row) => {
        const m = activeMotifs.find((item) => item.id === row.motifId);
        const bd = computePerWarehouseMotifRollBreakdown({ motifId: row.motifId, fabricRolls, warehouses });
        return (
          <div key={row.rowKey} className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <span className="font-medium text-[#14171A]">{m?.motifCode ?? row.motifId} — {m?.motifName ?? ''}</span>
            <span>{bd.summaryText}</span>
          </div>
        );
      })}
    </div>
  </div>
);
