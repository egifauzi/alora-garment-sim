import React, { useMemo } from 'react';
import { Eye, MapPin, Printer, QrCode, Truck } from 'lucide-react';
import {
  EmptyState,
  EntityThumbnail,
  StatusBadge,
  buildSpkMotifSwatchStack,
} from '../../components/shared';
import { getWarehouseNameById } from '../../data/seedWarehouses';
import { resolveActualFgBatchLocation } from '../../domain/actualLocationResolver';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import {
  isMultiWarehouseEnabled,
  type FabricMotif,
  type FinishedGoodsBatch,
  type FinishedGoodsUnit,
  type MasterModel,
  type ProductionSpk,
  type SpkMotifItem,
  type WarehouseSite,
} from '../../types';
import { formatDateWib, formatQty } from '../../utils/formatters';
import { formatCuttingSizeReference, formatGarmentSizeDisplay } from '../../utils/sizeBreakdownFormatters';
import { resolveFgBatchDisplayStatus } from './fgUiHelpers';

interface FgBatchMobileCardsProps {
  batches: FinishedGoodsBatch[];
  warehouses?: readonly WarehouseSite[];
  fgUnits: FinishedGoodsUnit[];
  spkMap: Map<string, ProductionSpk>;
  spkMotifMap: Map<string, SpkMotifItem>;
  modelMap: Map<string, MasterModel>;
  motifMap: Map<string, FabricMotif>;
  spkMotifs?: readonly SpkMotifItem[];
  fabricMotifs?: readonly FabricMotif[];
  canWrite: boolean;
  canPrintQr?: boolean;
  onPrintBatch: (batch: FinishedGoodsBatch) => void;
  onPrintUnits: (batch: FinishedGoodsBatch, units: FinishedGoodsUnit[]) => void;
  onToggleInspect: (batchId: string) => void;
  onOpenScanIn: (batch: FinishedGoodsBatch) => void;
  onStartOutbound?: (batchId: string) => void;
}

export const FgBatchMobileCards: React.FC<FgBatchMobileCardsProps> = ({
  batches,
  warehouses,
  fgUnits,
  spkMap,
  spkMotifMap,
  modelMap,
  motifMap,
  spkMotifs,
  fabricMotifs,
  canWrite,
  canPrintQr = true,
  onPrintBatch,
  onPrintUnits,
  onToggleInspect,
  onOpenScanIn,
  onStartOutbound,
}) => {
  const store = useOptionalAloraStore();
  const showWh = store ? isMultiWarehouseEnabled(store.companySettings) : true;
  const resolvedSpkMotifs = useMemo(
    () => spkMotifs ?? Array.from(spkMotifMap.values()),
    [spkMotifs, spkMotifMap]
  );
  const resolvedFabricMotifs = useMemo(
    () => fabricMotifs ?? Array.from(motifMap.values()),
    [fabricMotifs, motifMap]
  );

  if (batches.length === 0) {
    return (
      <div className="p-4 lg:hidden">
        <EmptyState
          title="Tidak ada batch barang jadi sesuai filter saat ini."
          description="Ubah kata kunci pencarian, filter grade, atau skema pelacakan QR."
        />
      </div>
    );
  }

  return (
    <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
      {batches.map((batch) => {
        const spk = spkMap.get(batch.spkId);
        const mdl = spk ? modelMap.get(spk.modelId) : undefined;
        const sm = spkMotifMap.get(batch.spkMotifId);
        const motif = sm ? motifMap.get(sm.motifId) : undefined;
        const sizeRef = formatCuttingSizeReference(sm?.sizeCutBreakdown);
        const batchUnits =
          batch.trackingMode === 'per_pcs'
            ? fgUnits.filter((u) => u.batchId === batch.id)
            : [];
        const pendingUnitCount = batchUnits.filter(
          (u) => u.status === 'pending_scan_in'
        ).length;
        const stMeta = resolveFgBatchDisplayStatus(batch, pendingUnitCount);
        const fgLoc = resolveActualFgBatchLocation(batch, pendingUnitCount);
        const needsScanIn =
          batch.trackingMode === 'batch'
            ? batch.status === 'pending_scan_in'
            : pendingUnitCount > 0;
        const canStartOutbound =
          canWrite &&
          batch.status === 'in_stock' &&
          batch.inStockPcs > 0 &&
          Boolean(onStartOutbound);
        const hasCardActions =
          canPrintQr ||
          batch.trackingMode === 'per_pcs' ||
          (canWrite && needsScanIn) ||
          canStartOutbound;

        return (
          <div key={batch.id} className="min-w-0 space-y-3 p-4 md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2.5">
                <EntityThumbnail
                  src={mdl?.samplePhotoUrl}
                  alt={mdl?.modelName ?? batch.spkId}
                  secondarySrc={motif?.photoUrl}
                  secondaryAlt={motif?.motifName}
                  secondaryItems={buildSpkMotifSwatchStack({
                    spkId: batch.spkId,
                    spkMotifs: resolvedSpkMotifs,
                    fabricMotifs: resolvedFabricMotifs,
                    activeSpkMotifId: batch.spkMotifId,
                  })}
                  fallbackCode={mdl?.modelCode}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="alora-code-mono text-xs font-bold text-[#14171A]">
                    {batch.batchQr}{' '}
                    <span className="text-alora-navy">
                      • {spk?.spkCode ?? batch.spkId}
                    </span>
                  </div>
                  <div className="mt-0.5 font-display text-sm font-bold text-[#14171A]">
                    {mdl?.modelName ?? batch.spkId}
                  </div>
                  <div className="text-xs text-[#334155]">
                    {motif
                      ? `${motif.motifName} (${motif.colorVariant})`
                      : batch.spkMotifId}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                {batch.trackingMode === 'per_pcs' && batch.inStockPcs > 0 && pendingUnitCount > 0 ? (
                  <StatusBadge
                    label={`${pendingUnitCount} Menunggu Scan`}
                    tone="warning"
                    size="sm"
                  />
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge
                label={batch.grade === 'B' ? 'Grade B • Obral' : 'Grade A'}
                tone={batch.grade === 'A' ? 'navy' : 'warning'}
              />
              <StatusBadge
                label={
                  batch.trackingMode === 'per_pcs' ? 'Per Pcs' : 'Per Batch'
                }
                tone={batch.trackingMode === 'per_pcs' ? 'gold' : 'neutral'}
              />
              <span className="rounded-md border border-alora-border bg-alora-linen px-2 py-0.5 text-xs font-semibold text-[#14171A]">
                Ukuran {formatGarmentSizeDisplay(batch.sizeLabel)} • <span className="alora-code-mono">{fgLoc.currentLocation}</span>
                {fgLoc.historyLabel ? ` (${fgLoc.historyLabel})` : ''}
              </span>
              {showWh ? (batch.status === 'in_transit_warehouse' && batch.transitTargetWarehouseId ? (
                <StatusBadge
                  label={`Transit → ${getWarehouseNameById(batch.transitTargetWarehouseId, warehouses)}`}
                  tone="warning"
                  size="sm"
                />
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md border border-alora-border bg-white px-2 py-0.5 text-xs font-semibold text-alora-navy">
                  <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                  <span>{getWarehouseNameById(batch.warehouseId, warehouses)}</span>
                </span>
              )) : null}
            </div>

            {sizeRef ? (
              <div className="text-xs tabular-nums text-[#334155]">
                Acuan Potong: <span className="font-semibold text-[#14171A]">{sizeRef}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-3 gap-2 rounded-xl border border-alora-border bg-alora-linen p-2.5 text-center text-xs tabular-nums">
              <div>
                <div className="text-xs text-[#334155]">Awal</div>
                <div className="font-semibold tabular-nums text-[#334155]">
                  {formatQty(batch.initialPcs)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#334155]">Siap Jual</div>
                <div className="text-sm font-bold tabular-nums text-alora-navy">
                  {formatQty(batch.inStockPcs, 'Pcs')}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#334155]">Terkirim</div>
                <div className="font-semibold tabular-nums text-[#334155]">
                  {formatQty(batch.shippedPcs)}
                </div>
              </div>
            </div>

            <div className="text-xs tabular-nums text-[#334155]">
              Dibuat {formatDateWib(batch.createdAt)}
            </div>

            {hasCardActions ? (
              <div className="alora-odd-last-full grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                {batch.trackingMode === 'batch' ? (
                  canPrintQr ? (
                    <button
                      type="button"
                      onClick={() => onPrintBatch(batch)}
                      className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 sm:px-3 text-xs font-semibold text-[#14171A]"
                    >
                      <Printer className="h-3.5 w-3.5 shrink-0 text-alora-navy" />
                      <span>Cetak QR</span>
                    </button>
                  ) : null
                ) : (
                  <>
                    {canPrintQr ? (
                      <button
                        type="button"
                        onClick={() => onPrintUnits(batch, batchUnits)}
                        className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 sm:px-3 text-xs font-semibold text-[#14171A]"
                      >
                        <Printer className="h-3.5 w-3.5 shrink-0 text-alora-navy" />
                        <span>Cetak QR ({batchUnits.length})</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onToggleInspect(batch.id)}
                      className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl border border-alora-border bg-alora-linen px-2 py-2 sm:px-3 text-xs font-semibold text-[#334155]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Rincian</span>
                    </button>
                  </>
                )}

                {canWrite && needsScanIn ? (
                  <button
                    type="button"
                    onClick={() => onOpenScanIn(batch)}
                    className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 sm:px-3.5 text-xs font-semibold text-white"
                  >
                    <QrCode className="h-4 w-4 shrink-0 text-alora-gold" />
                    <span>Scan Masuk</span>
                  </button>
                ) : null}

                {canStartOutbound && onStartOutbound ? (
                  <button
                    type="button"
                    onClick={() => onStartOutbound(batch.id)}
                    className={
                      needsScanIn
                        ? 'inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-navy bg-white px-2 sm:px-3.5 py-2 text-xs font-semibold text-alora-navy'
                        : 'inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 sm:px-3.5 text-xs font-semibold text-white'
                    }
                  >
                    <Truck className={`h-4 w-4 shrink-0 ${needsScanIn ? 'text-alora-navy' : 'text-alora-gold'}`} />
                    <span>Kirim</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};
