import React, { useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';
import {
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  LogTimestampCells,
  LogTimestampGrid,
  StatusBadge,
  buildSpkMotifSwatchStack,
} from '../../components/shared';
import { getWarehouseNameById, resolveEntityWarehouseId } from '../../data/seedWarehouses';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import {
  isMultiWarehouseEnabled,
  type FabricMotif,
  type FinishedGoodsBatch,
  type MasterModel,
  type OutboundLog,
  type ProductionSpk,
  type SpkMotifItem,
  type WarehouseSite,
} from '../../types';
import { formatQty } from '../../utils/formatters';
import { formatCuttingSizeReference, formatGarmentSizeDisplay } from '../../utils/sizeBreakdownFormatters';
import { FG_LIST_PAGE_STEP, filterOutboundLogs } from './fgUiHelpers';

interface FgOutboundHistoryTableProps {
  outboundLogs: OutboundLog[];
  warehouses?: readonly WarehouseSite[];
  warehouseFilter?: string;
  batchMap: Map<string, FinishedGoodsBatch>;
  spkMap: Map<string, ProductionSpk>;
  spkMotifMap: Map<string, SpkMotifItem>;
  modelMap: Map<string, MasterModel>;
  motifMap: Map<string, FabricMotif>;
  spkMotifs?: readonly SpkMotifItem[];
  fabricMotifs?: readonly FabricMotif[];
}

export const FgOutboundHistoryTable: React.FC<FgOutboundHistoryTableProps> = ({
  outboundLogs,
  warehouses,
  warehouseFilter,
  batchMap,
  spkMap,
  spkMotifMap,
  modelMap,
  motifMap,
  spkMotifs,
  fabricMotifs,
}) => {
  const store = useOptionalAloraStore();
  const showWh = store ? isMultiWarehouseEnabled(store.companySettings) : true;
  const [search, setSearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(FG_LIST_PAGE_STEP);

  const resolvedSpkMotifs = useMemo(
    () => spkMotifs ?? Array.from(spkMotifMap.values()),
    [spkMotifs, spkMotifMap],
  );
  const resolvedFabricMotifs = useMemo(
    () => fabricMotifs ?? Array.from(motifMap.values()),
    [fabricMotifs, motifMap],
  );

  const warehouseScopedLogs = useMemo(() => {
    if (!warehouseFilter || warehouseFilter === 'ALL') return outboundLogs;
    return outboundLogs.filter((out) => {
      const batch = batchMap.get(out.batchId);
      return resolveEntityWarehouseId(out.warehouseId ?? batch?.warehouseId, warehouses) === warehouseFilter;
    });
  }, [outboundLogs, warehouseFilter, batchMap, warehouses]);

  const filteredLogs = useMemo(
    () =>
      filterOutboundLogs({
        outboundLogs: warehouseScopedLogs,
        query: search,
        batchMap,
        spkMap,
        spkMotifMap,
        modelMap,
        motifMap,
      }),
    [warehouseScopedLogs, search, batchMap, spkMap, spkMotifMap, modelMap, motifMap],
  );

  const visibleLogs = useMemo(
    () => filteredLogs.slice(0, visibleLimit),
    [filteredLogs, visibleLimit],
  );

  const emptyTitle =
    warehouseScopedLogs.length === 0
      ? 'Belum ada catatan pengiriman barang jadi.'
      : 'Tidak ada catatan pengiriman yang cocok dengan pencarian.';
  const emptyDescription =
    warehouseScopedLogs.length === 0
      ? 'Riwayat pengiriman ke saluran penjualan akan tercatat otomatis di sini.'
      : 'Ubah kata kunci pencarian kode batch, SPK, motif, atau tujuan pengiriman.';

  return (
    <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex items-center justify-between border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <h3 className="alora-type-subheading">
          Riwayat Pengiriman Barang Jadi ({warehouseScopedLogs.length})
        </h3>
      </div>

      <ListSearchBar
        value={search}
        onChange={(next) => {
          setSearch(next);
          setVisibleLimit(FG_LIST_PAGE_STEP);
        }}
        placeholder="Cari kode batch, SPK, model, motif, saluran, atau tujuan..."
        ariaLabel="Cari riwayat pengiriman barang jadi"
        shownCount={filteredLogs.length}
        totalCount={warehouseScopedLogs.length}
        unitLabel="Kiriman"
      />

      <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
        {visibleLogs.length === 0 ? (
          <div className="p-4 lg:hidden">
            <EmptyState title={emptyTitle} description={emptyDescription} />
          </div>
        ) : (
          <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
            {visibleLogs.map((out) => {
              const batch = batchMap.get(out.batchId);
              const spk = spkMap.get(out.spkId);
              const mdl = spk ? modelMap.get(spk.modelId) : undefined;
              const sm = spkMotifMap.get(out.spkMotifId);
              const mtf = sm ? motifMap.get(sm.motifId) : undefined;
              const sizeRef = formatCuttingSizeReference(sm?.sizeCutBreakdown);

              return (
                <div key={out.id} className="min-w-0 space-y-2 p-4 md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <EntityThumbnail
                        src={mdl?.samplePhotoUrl}
                        alt={mdl?.modelName ?? out.spkId}
                        secondarySrc={mtf?.photoUrl}
                        secondaryAlt={mtf?.motifName}
                        secondaryItems={buildSpkMotifSwatchStack({
                          spkId: out.spkId,
                          spkMotifs: resolvedSpkMotifs,
                          fabricMotifs: resolvedFabricMotifs,
                          activeSpkMotifId: out.spkMotifId,
                        })}
                        fallbackCode={mdl?.modelCode}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-[#14171A]">
                          {batch?.batchQr ?? out.batchId}{' '}
                          <span className="text-alora-navy">• {spk?.spkCode}</span>
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-[#14171A]">
                          {mdl?.modelName ?? out.spkId}
                        </div>
                        <div className="text-xs text-[#334155]">
                          {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : ''}
                        </div>
                        {batch?.sizeLabel || sizeRef ? (
                          <div className="mt-0.5 text-xs tabular-nums text-[#526071]">
                            {batch?.sizeLabel ? `Ukuran ${formatGarmentSizeDisplay(batch.sizeLabel)}` : ''}
                            {batch?.sizeLabel && sizeRef ? ' • ' : ''}
                            {sizeRef ? `Acuan Potong: ${sizeRef}` : ''}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold tabular-nums text-alora-navy">
                        {formatQty(out.qtyPcs, 'Pcs')}
                      </div>
                      <StatusBadge
                        label={out.grade === 'B' ? 'Grade B • Obral' : 'Grade A'}
                        tone={out.grade === 'A' ? 'navy' : 'warning'}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs">
                    <div className="font-semibold text-[#14171A]">
                      Tujuan: {out.destination}
                    </div>
                    {showWh ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-alora-border bg-white px-2 py-0.5 text-xs font-semibold text-alora-navy">
                        <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                        <span>{getWarehouseNameById(out.warehouseId ?? batch?.warehouseId, warehouses)}</span>
                      </span>
                    ) : null}
                  </div>
                  <LogTimestampGrid
                    iso={out.shippedAt}
                    dateLabel="Tanggal Kirim"
                    timeLabel="Waktu"
                  />
                </div>
              );
            })}
          </div>
        )}

        <div className="hidden lg:block">
          <table className="w-full border-collapse text-left alora-type-table tabular-nums">
            <thead className="sticky top-0 z-10 bg-alora-navy">
              <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                <th className="py-3 px-4">Tanggal Kirim</th>
                <th className="py-3 px-4">Waktu</th>
                <th className="py-3 px-4">Batch &amp; SPK</th>
                <th className="py-3 px-4">Model &amp; Motif</th>
                <th className="py-3 px-4">Grade</th>
                <th className="py-3 px-4">Kanal &amp; Tujuan</th>
                <th className="py-3 px-4 text-right">Jumlah</th>
                <th className="py-3 px-4">Rincian QR Polybag</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-alora-border">
              {visibleLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-4">
                    <EmptyState title={emptyTitle} description={emptyDescription} />
                  </td>
                </tr>
              ) : (
                visibleLogs.map((out) => {
                  const batch = batchMap.get(out.batchId);
                  const spk = spkMap.get(out.spkId);
                  const mdl = spk ? modelMap.get(spk.modelId) : undefined;
                  const sm = spkMotifMap.get(out.spkMotifId);
                  const mtf = sm ? motifMap.get(sm.motifId) : undefined;
                  const sizeRef = formatCuttingSizeReference(sm?.sizeCutBreakdown);

                  return (
                    <tr key={out.id} className="hover:bg-alora-linen">
                      <LogTimestampCells iso={out.shippedAt} className="py-3 px-4" />
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-[#14171A]">
                          {batch?.batchQr ?? out.batchId}
                        </div>
                        <div className="font-mono text-xs text-[#334155]">{spk?.spkCode}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <EntityThumbnail
                            src={mdl?.samplePhotoUrl}
                            alt={mdl?.modelName ?? out.spkId}
                            secondarySrc={mtf?.photoUrl}
                            secondaryAlt={mtf?.motifName}
                            secondaryItems={buildSpkMotifSwatchStack({
                              spkId: out.spkId,
                              spkMotifs: resolvedSpkMotifs,
                              fabricMotifs: resolvedFabricMotifs,
                              activeSpkMotifId: out.spkMotifId,
                            })}
                            fallbackCode={mdl?.modelCode}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#14171A]">
                              {mdl?.modelName ?? out.spkId}
                            </div>
                            <div className="text-xs text-[#334155]">
                              {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : ''}
                            </div>
                            {batch?.sizeLabel || sizeRef ? (
                              <div className="mt-0.5 text-xs tabular-nums text-[#526071]">
                                {batch?.sizeLabel ? `Ukuran ${formatGarmentSizeDisplay(batch.sizeLabel)}` : ''}
                                {batch?.sizeLabel && sizeRef ? ' • ' : ''}
                                {sizeRef ? `Acuan Potong: ${sizeRef}` : ''}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge
                          label={out.grade === 'B' ? 'Grade B • Obral' : 'Grade A'}
                          tone={out.grade === 'A' ? 'navy' : 'warning'}
                        />
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#14171A]">{out.destination}</div>
                        {showWh ? (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 text-xs font-semibold text-alora-navy">
                            <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                            <span>{getWarehouseNameById(out.warehouseId ?? batch?.warehouseId, warehouses)}</span>
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 text-right text-sm font-bold tabular-nums text-[#14171A]">
                        {formatQty(out.qtyPcs, 'Pcs')}
                      </td>
                      <td className="py-3 px-4">
                        {out.unitQrs.length === 0 ? (
                          <span className="text-xs text-[#334155]">Per Batch</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {out.unitQrs.slice(0, 3).map((qr) => (
                              <span
                                key={qr}
                                className="rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 font-mono text-xs text-[#334155]"
                              >
                                {qr}
                              </span>
                            ))}
                            {out.unitQrs.length > 3 ? (
                              <span className="text-xs tabular-nums text-[#334155]">
                                +{out.unitQrs.length - 3}
                              </span>
                            ) : null}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ListLoadMoreBar
        shownCount={visibleLogs.length}
        totalCount={filteredLogs.length}
        step={FG_LIST_PAGE_STEP}
        unitLabel="Kiriman"
        onLoadMore={() => setVisibleLimit((prev) => prev + FG_LIST_PAGE_STEP)}
      />
    </div>
  );
};
