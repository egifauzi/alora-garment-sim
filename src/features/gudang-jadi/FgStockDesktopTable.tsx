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

interface FgStockDesktopTableProps {
  viewMode: 'ready_stock' | 'scan_in';
  batches: FinishedGoodsBatch[];
  warehouses?: readonly WarehouseSite[];
  fgUnits: FinishedGoodsUnit[];
  pendingUnitCountByBatch: Map<string, number>;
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

export const FgStockDesktopTable: React.FC<FgStockDesktopTableProps> = ({
  viewMode,
  batches,
  warehouses,
  fgUnits,
  pendingUnitCountByBatch,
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

  return (
    <div className="hidden lg:block">
      <table className="w-full border-collapse text-left alora-type-table tabular-nums">
        <thead className="sticky top-0 z-10 bg-alora-navy">
          <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
            <th className="py-3 px-4">Kode Batch &amp; SPK</th>
            <th className="py-3 px-4">Model &amp; Motif</th>
            <th className="py-3 px-4">Grade &amp; Pelacakan</th>
            <th className="py-3 px-4">Lokasi &amp; Ukuran</th>
            <th className="py-3 px-4 text-right">Siap Jual / Awal</th>
            <th className="py-3 px-4">Status</th>
            <th className="py-3 px-4 text-right">
              {canWrite
                ? 'Cetak QR & Scan Masuk'
                : canPrintQr
                  ? 'Cetak QR & Rincian'
                  : 'Rincian Unit'}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-alora-border">
          {batches.length === 0 ? (
            <tr>
              <td colSpan={7} className="p-4">
                <EmptyState
                  title={
                    viewMode === 'scan_in'
                      ? 'Seluruh batch hasil Sortir QC sudah di-scan masuk rak.'
                      : 'Tidak ada batch barang jadi sesuai filter.'
                  }
                  description={
                    viewMode === 'scan_in'
                      ? 'Batch baru dari Sortir QC akan muncul di antrean ini.'
                      : 'Ubah kata kunci pencarian, filter grade, atau skema pelacakan QR.'
                  }
                />
              </td>
            </tr>
          ) : (
            batches.map((batch) => {
              const spk = spkMap.get(batch.spkId);
              const mdl = spk ? modelMap.get(spk.modelId) : undefined;
              const sm = spkMotifMap.get(batch.spkMotifId);
              const motif = sm ? motifMap.get(sm.motifId) : undefined;
              const sizeRef = formatCuttingSizeReference(sm?.sizeCutBreakdown);
              const batchUnits =
                batch.trackingMode === 'per_pcs'
                  ? fgUnits.filter((u) => u.batchId === batch.id)
                  : [];
              const pendingUnitCount = pendingUnitCountByBatch.get(batch.id) ?? 0;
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

              return (
                <tr key={batch.id} className="hover:bg-alora-linen">
                  <td className="py-3 px-4">
                    <div className="alora-code-mono font-bold text-[#14171A]">
                      {batch.batchQr}
                    </div>
                    <div className="text-xs tabular-nums text-[#334155]">
                      <span className="alora-code-mono">{spk?.spkCode}</span> • {formatDateWib(batch.createdAt)}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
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
                        <div className="font-semibold text-[#14171A]">
                          {mdl?.modelName ?? batch.spkId}
                        </div>
                        <div className="text-xs text-[#334155]">
                          {motif
                            ? `${motif.motifName} (${motif.colorVariant})`
                            : batch.spkMotifId}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge
                        label={batch.grade === 'B' ? 'Grade B • Obral' : 'Grade A'}
                        tone={batch.grade === 'A' ? 'navy' : 'warning'}
                      />
                      <StatusBadge
                        label={
                          batch.trackingMode === 'per_pcs'
                            ? 'Per Pcs'
                            : 'Per Batch'
                        }
                        tone={batch.trackingMode === 'per_pcs' ? 'gold' : 'neutral'}
                      />
                    </div>
                  </td>
                  <td className="py-3 px-4 text-[#14171A]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="alora-code-mono font-bold text-alora-navy">
                        {fgLoc.currentLocation}
                      </span>
                      {showWh ? (batch.status === 'in_transit_warehouse' && batch.transitTargetWarehouseId ? (
                        <StatusBadge
                          label={`Transit → ${getWarehouseNameById(batch.transitTargetWarehouseId, warehouses)}`}
                          tone="warning"
                          size="sm"
                        />
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 text-xs font-semibold text-alora-navy">
                          <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                          <span>{getWarehouseNameById(batch.warehouseId, warehouses)}</span>
                        </span>
                      )) : null}
                    </div>
                    {fgLoc.historyLabel ? (
                      <div className="text-xs font-medium text-[#526071]">
                        {fgLoc.historyLabel}
                      </div>
                    ) : null}
                    <div className="text-xs text-[#334155]">
                      Ukuran {formatGarmentSizeDisplay(batch.sizeLabel)}
                    </div>
                    {sizeRef ? (
                      <div className="mt-0.5 text-xs tabular-nums text-[#526071]">
                        Acuan Potong: {sizeRef}
                      </div>
                    ) : null}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="text-sm font-bold tabular-nums text-[#14171A]">
                      {formatQty(batch.inStockPcs, 'Pcs')}
                    </div>
                    <div className="text-xs tabular-nums text-[#334155]">
                      Awal {formatQty(batch.initialPcs)} • Kirim{' '}
                      {formatQty(batch.shippedPcs)}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                      {batch.trackingMode === 'per_pcs' && batch.inStockPcs > 0 && pendingUnitCount > 0 ? (
                        <StatusBadge
                          label={`${pendingUnitCount} Menunggu Scan`}
                          tone="warning"
                          size="sm"
                        />
                      ) : null}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      {batch.trackingMode === 'batch' ? (
                        canPrintQr ? (
                          <button
                            type="button"
                            onClick={() => onPrintBatch(batch)}
                            className="inline-flex min-h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14171A] hover:border-alora-navy"
                          >
                            <Printer className="h-3.5 w-3.5 shrink-0 text-alora-navy" />
                            <span>Cetak QR</span>
                          </button>
                        ) : !(canWrite && needsScanIn) && !canStartOutbound ? (
                          <span className="text-xs text-[#526071]">-</span>
                        ) : null
                      ) : (
                        <>
                          {canPrintQr ? (
                            <button
                              type="button"
                              onClick={() => onPrintUnits(batch, batchUnits)}
                              className="inline-flex min-h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14171A] hover:border-alora-navy"
                            >
                              <Printer className="h-3.5 w-3.5 shrink-0 text-alora-navy" />
                              <span>Cetak QR ({batchUnits.length})</span>
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => onToggleInspect(batch.id)}
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-alora-border bg-alora-linen px-2.5 py-1.5 text-xs font-semibold text-[#334155] hover:bg-white"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Unit</span>
                          </button>
                        </>
                      )}

                      {canWrite && needsScanIn ? (
                        <button
                          type="button"
                          onClick={() => onOpenScanIn(batch)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-alora-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
                        >
                          <QrCode className="h-3.5 w-3.5 text-alora-gold" />
                          <span>Scan Masuk</span>
                        </button>
                      ) : null}

                      {canStartOutbound && onStartOutbound ? (
                        <button
                          type="button"
                          onClick={() => onStartOutbound(batch.id)}
                          className={
                            needsScanIn
                              ? 'inline-flex min-h-9 items-center gap-1 rounded-lg border border-alora-navy bg-white px-2.5 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-linen'
                              : 'inline-flex min-h-9 items-center gap-1 rounded-lg bg-alora-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-alora-navy-light'
                          }
                        >
                          <Truck className={`h-3.5 w-3.5 ${needsScanIn ? 'text-alora-navy' : 'text-alora-gold'}`} />
                          <span>Kirim</span>
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
};
