import React, { useMemo, useReducer, useState } from 'react';
import { Printer } from 'lucide-react';
import {
  isMultiWarehouseEnabled, type FabricMotif, type FinishedGoodsBatch, type FinishedGoodsUnit,
  type GarmentGrade, type MasterModel, type ProductionSpk, type SpkMotifItem, type WarehouseSite,
} from '../../types';
import {
  buildSpkMotifSwatchStack, EmptyState, EntityThumbnail, HorizontalScrollSlider, ListLoadMoreBar, ListSearchBar,
  LogTimestampCells, LogTimestampGrid, StatusBadge, type ThermalLabelItem,
} from '../../components/shared';
import { resolveEntityWarehouseId, SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { resolveActualFgBatchLocation } from '../../domain/actualLocationResolver';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { formatMotifWithColor, formatThermalSizeLabel, joinThermalParts } from '../../utils/thermalLabelLayout';
import {
  PRODUKSI_LIST_PAGE_STEP, createProduksiListState, matchesProduksiSearch, reduceProduksiListState,
} from './produksiListHelpers';

function resolveSteamWhCode(
  warehouseId: string | undefined,
  warehouses?: readonly WarehouseSite[],
  warehouseCode?: string,
): string {
  if (warehouseCode !== undefined) return warehouseCode.trim();
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  return pool.find((w) => w.id === resolveEntityWarehouseId(warehouseId, pool))?.code ?? '';
}

export function buildThermalLabelsForBatch(params: {
  batch: FinishedGoodsBatch;
  units: FinishedGoodsUnit[];
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  warehouses?: readonly WarehouseSite[];
  warehouseCode?: string;
}): ThermalLabelItem[] {
  const { batch, units, spks, spkMotifs, models, fabricMotifs, warehouses, warehouseCode } = params;
  const spk = spks.find((s) => s.id === batch.spkId);
  const model = spk ? models.find((m) => m.id === spk.modelId) : undefined;
  const sm = spkMotifs.find((x) => x.id === batch.spkMotifId);
  const motif = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
  const isGradeB = batch.grade === 'B';
  const thermalHandling = isGradeB ? 'grade_b_direct' : 'steam_cooldown';
  const isFinishedGoods = !isGradeB;
  const modelName = model?.modelName ?? 'Alora';
  const motifPart = motif ? formatMotifWithColor(motif.motifName, motif.colorVariant) : '';
  const title = motifPart ? `${modelName} • ${motifPart}` : modelName;
  const whCode = resolveSteamWhCode(batch.warehouseId, warehouses, warehouseCode);

  if (batch.trackingMode === 'per_pcs' && units.length > 0) {
    return units.map((u) => ({
      qrCode: u.unitQr,
      title,
      subtitle: joinThermalParts([spk?.spkCode, formatThermalSizeLabel(u.sizeLabel, 'subtitle'), `Grade ${batch.grade}`, `Batch ${batch.batchQr}`, batch.rackLocation], whCode),
      metaRight: `${formatThermalSizeLabel(u.sizeLabel, 'compact')} • GRD-${batch.grade}`,
      isFinishedGoods,
      thermalHandling,
    }));
  }

  return [{
    qrCode: batch.batchQr,
    title,
    subtitle: joinThermalParts([spk?.spkCode, formatThermalSizeLabel(batch.sizeLabel, 'subtitle'), `Grade ${batch.grade}`, `${batch.initialPcs} Pcs`, batch.rackLocation], whCode),
    metaRight: `GRADE ${batch.grade}`,
    isFinishedGoods,
    thermalHandling,
  }];
}

export function resolveSteamBatchWarehouseStatus(
  b: Pick<FinishedGoodsBatch, 'status' | 'inStockPcs' | 'shippedPcs'>,
  pendingUnits: number,
): { label: string; tone: 'warning' | 'success' | 'neutral' | 'info' } {
  if (b.status === 'in_transit_warehouse') {
    return { label: 'Transit Gudang', tone: 'info' };
  }
  if (pendingUnits > 0 && (b.inStockPcs > 0 || b.shippedPcs > 0)) {
    return { label: 'Sebagian Scan-In', tone: 'warning' };
  }
  if (b.status === 'pending_scan_in' || pendingUnits > 0) {
    return { label: 'Menunggu Scan-In', tone: 'warning' };
  }
  if (b.status === 'in_stock') {
    return { label: 'Sudah Scan-In', tone: 'success' };
  }
  return { label: 'Habis', tone: 'neutral' };
}

export interface SteamBatchHistoryCardProps {
  canPrintQr?: boolean;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  fgBatches: FinishedGoodsBatch[];
  fgUnits: FinishedGoodsUnit[];
  warehouses?: readonly WarehouseSite[];
  initialQuery?: string;
  onPrintLabels: (items: ThermalLabelItem[]) => void;
}

export const SteamBatchHistoryCard: React.FC<SteamBatchHistoryCardProps> = ({
  canPrintQr = true, spks, spkMotifs, models, fabricMotifs,
  fgBatches, fgUnits, warehouses: warehousesProp, initialQuery = '', onPrintLabels,
}) => {
  const store = useOptionalAloraStore();
  const showWh = store ? isMultiWarehouseEnabled(store.companySettings) : true;
  const warehouses = warehousesProp ?? store?.warehouses ?? SEED_WAREHOUSES;
  const [listState, dispatchList] = useReducer(reduceProduksiListState, initialQuery, createProduksiListState);
  const [gradeFilter, setGradeFilter] = useState<'ALL' | GarmentGrade>('ALL');

  const filteredBatches = useMemo(
    () =>
      fgBatches.filter((b) => {
        if (gradeFilter !== 'ALL' && b.grade !== gradeFilter) return false;
        const spk = spks.find((s) => s.id === b.spkId);
        const mdl = spk ? models.find((m) => m.id === spk.modelId) : undefined;
        const sm = spkMotifs.find((x) => x.id === b.spkMotifId);
        const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
        const pendingUnits = b.trackingMode === 'per_pcs'
          ? fgUnits.filter((u) => u.batchId === b.id && u.status === 'pending_scan_in').length
          : 0;
        const fgLoc = resolveActualFgBatchLocation(b, pendingUnits);
        const statusText = resolveSteamBatchWarehouseStatus(b, pendingUnits).label;
        return matchesProduksiSearch(listState.query, [
          b.batchQr, spk?.spkCode, mdl?.modelCode, mdl?.modelName,
          mtf?.motifCode, mtf?.motifName, mtf?.colorVariant,
          b.sizeLabel, b.rackLocation, fgLoc.currentLocation,
          `Grade ${b.grade}`, statusText, b.status,
        ]);
      }),
    [fgBatches, fgUnits, spks, models, spkMotifs, fabricMotifs, listState.query, gradeFilter],
  );

  const visibleBatches = useMemo(
    () => filteredBatches.slice(0, listState.visibleLimit),
    [filteredBatches, listState.visibleLimit],
  );

  const gradeFilterSlot = fgBatches.length > 0 ? (
    <HorizontalScrollSlider
      ariaLabel="Filter grade batch serah terima"
      activeKey={gradeFilter}
      fadeBg="linen"
      className="w-full min-w-0 max-w-full sm:w-auto"
      trackClassName="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto"
    >
      {([['ALL', 'Semua'], ['A', 'Grade A'], ['B', 'Grade B']] as const).map(([gradeKey, label]) => (
        <button
          key={gradeKey}
          type="button"
          data-active={gradeFilter === gradeKey ? 'true' : undefined}
          onClick={() => { setGradeFilter(gradeKey); dispatchList({ type: 'query', query: listState.query }); }}
          className={`inline-flex min-h-11 flex-1 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-9 sm:flex-none ${
            gradeFilter === gradeKey
              ? 'border-alora-navy bg-alora-navy text-white'
              : 'border-alora-border-strong bg-white text-[#14171A] hover:bg-alora-stone'
          }`}
        >
          {label}
        </button>
      ))}
    </HorizontalScrollSlider>
  ) : undefined;

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <h3 className="alora-type-subheading">Batch Serah Terima Gudang Jadi ({fgBatches.length})</h3>
      </div>

      <ListSearchBar
        value={listState.query}
        onChange={(query) => dispatchList({ type: 'query', query })}
        placeholder="Cari kode batch, SPK, model, motif, ukuran, atau status..."
        ariaLabel="Cari batch serah terima Gudang Jadi"
        shownCount={filteredBatches.length}
        totalCount={fgBatches.length}
        unitLabel="Batch"
        filterSlot={gradeFilterSlot}
      />

      {fgBatches.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada batch serah terima Gudang Jadi."
            description={
              canPrintQr
                ? 'Hasil Final QC Grade A/B atau penerbitan manual akan otomatis membuat batch dan stiker QR di sini.'
                : 'Belum ada riwayat batch serah terima dari produksi ke Gudang Jadi.'
            }
          />
        </div>
      ) : filteredBatches.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Tidak ada batch serah terima yang cocok."
            description="Ubah filter grade atau bersihkan kata kunci pencarian batch serah terima."
          />
        </div>
      ) : (
        <>
          <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
            <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
              {visibleBatches.map((b) => {
                const spk = spks.find((s) => s.id === b.spkId);
                const mdl = spk ? models.find((m) => m.id === spk.modelId) : undefined;
                const sm = spkMotifs.find((x) => x.id === b.spkMotifId);
                const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
                const motifStack = mdl
                  ? buildSpkMotifSwatchStack({ spkId: b.spkId, spkMotifs, fabricMotifs, activeSpkMotifId: b.spkMotifId })
                  : undefined;
                const batchUnits = fgUnits.filter((u) => u.batchId === b.id);
                const pendingUnits = b.trackingMode === 'per_pcs'
                  ? batchUnits.filter((u) => u.status === 'pending_scan_in').length
                  : 0;
                const fgLoc = resolveActualFgBatchLocation(b, pendingUnits);

                return (
                  <div key={b.id} className="min-w-0 space-y-2.5 p-4 text-xs md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <EntityThumbnail src={mdl?.samplePhotoUrl} alt={mdl?.modelName ?? spk?.spkCode ?? b.batchQr} secondarySrc={mtf?.photoUrl} secondaryAlt={mtf?.motifName} secondaryItems={motifStack} fallbackCode={mdl?.modelCode} size="md" />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-[#14171A]">{b.batchQr}</span>
                            <StatusBadge label={`Grade ${b.grade}`} tone={b.grade === 'A' ? 'success' : 'warning'} />
                            {showWh && resolveSteamWhCode(b.warehouseId, warehouses) ? (
                              <StatusBadge label={resolveSteamWhCode(b.warehouseId, warehouses)} tone="neutral" size="sm" />
                            ) : null}
                          </div>
                          <div className="text-[#334155]">
                            <span className="font-mono font-semibold text-alora-navy">{spk?.spkCode}</span> • {mtf?.motifName}
                          </div>
                          <div className="text-xs tabular-nums text-[#334155]">
                            {b.initialPcs} Pcs • {b.trackingMode === 'per_pcs' ? 'Per-Pcs' : 'Per-Batch'} • <span className="font-mono">{fgLoc.currentLocation}</span>
                            {fgLoc.historyLabel ? ` (${fgLoc.historyLabel})` : ''} ({formatThermalSizeLabel(b.sizeLabel, 'inline')})
                          </div>
                        </div>
                      </div>
                      {canPrintQr ? (
                        <button
                          type="button"
                          onClick={() => onPrintLabels(buildThermalLabelsForBatch({ batch: b, units: batchUnits, spks, spkMotifs, models, fabricMotifs, warehouses, warehouseCode: showWh ? undefined : '' }))}
                          className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-semibold text-[#14171A]"
                        >
                          <Printer className="h-3.5 w-3.5 shrink-0" /> Cetak QR
                        </button>
                      ) : null}
                    </div>
                    <LogTimestampGrid iso={b.createdAt} />
                  </div>
                );
              })}
            </div>

            <div className="hidden lg:block">
              <table className="w-full border-collapse text-left alora-type-table">
                <thead className="sticky top-0 z-10 bg-alora-navy">
                  <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                    <th className="px-4 py-2.5">Tanggal</th>
                    <th className="px-4 py-2.5">Waktu</th>
                    <th className="px-4 py-2.5">QR Batch</th>
                    <th className="px-4 py-2.5">SPK &amp; Motif</th>
                    <th className="px-4 py-2.5">Pelacakan &amp; Lokasi</th>
                    <th className="px-4 py-2.5 text-right">Qty</th>
                    <th className="px-4 py-2.5">Status Gudang</th>
                    {canPrintQr ? <th className="px-4 py-2.5 text-right">Cetak QR</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-alora-border">
                  {visibleBatches.map((b) => {
                    const spk = spks.find((s) => s.id === b.spkId);
                    const mdl = spk ? models.find((m) => m.id === spk.modelId) : undefined;
                    const sm = spkMotifs.find((x) => x.id === b.spkMotifId);
                    const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
                    const motifStack = mdl
                      ? buildSpkMotifSwatchStack({ spkId: b.spkId, spkMotifs, fabricMotifs, activeSpkMotifId: b.spkMotifId })
                      : undefined;
                    const batchUnits = fgUnits.filter((u) => u.batchId === b.id);
                    const pendingUnits = b.trackingMode === 'per_pcs'
                      ? batchUnits.filter((u) => u.status === 'pending_scan_in').length
                      : 0;
                    const fgLoc = resolveActualFgBatchLocation(b, pendingUnits);
                    const warehouseStatus = resolveSteamBatchWarehouseStatus(b, pendingUnits);

                    return (
                      <tr key={b.id} className="hover:bg-alora-linen">
                        <LogTimestampCells iso={b.createdAt} className="px-4 py-2.5" />
                        <td className="px-4 py-2.5 tabular-nums text-[#14171A]">
                          <span className="font-mono text-xs font-bold">{b.batchQr}</span>{' '}
                          <StatusBadge label={`Grade ${b.grade}`} tone={b.grade === 'A' ? 'success' : 'warning'} />
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <EntityThumbnail src={mdl?.samplePhotoUrl} alt={mdl?.modelName ?? spk?.spkCode ?? b.batchQr} secondarySrc={mtf?.photoUrl} secondaryAlt={mtf?.motifName} secondaryItems={motifStack} fallbackCode={mdl?.modelCode} size="md" />
                            <div>
                              <span className="font-mono text-xs font-semibold text-alora-navy">{spk?.spkCode}</span>{' '}
                              <span className="text-[#14171A]">{mtf?.motifName}</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[#334155]">
                          {b.trackingMode === 'per_pcs' ? 'Per-Pcs Polybag' : 'Per-Batch Karung'} •{' '}
                          <span className="font-mono font-semibold text-[#14171A]">{fgLoc.currentLocation}</span>
                          {fgLoc.historyLabel ? ` (${fgLoc.historyLabel})` : ''} ({formatThermalSizeLabel(b.sizeLabel, 'inline')})
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[#14171A]">{b.initialPcs} Pcs</td>
                        <td className="px-4 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge label={warehouseStatus.label} tone={warehouseStatus.tone} />
                            {showWh && resolveSteamWhCode(b.warehouseId, warehouses) ? (
                              <StatusBadge label={resolveSteamWhCode(b.warehouseId, warehouses)} tone="neutral" size="sm" />
                            ) : null}
                          </div>
                        </td>
                        {canPrintQr ? (
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => onPrintLabels(buildThermalLabelsForBatch({ batch: b, units: batchUnits, spks, spkMotifs, models, fabricMotifs, warehouses, warehouseCode: showWh ? undefined : '' }))}
                              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold text-[#14171A] hover:bg-alora-linen"
                            >
                              <Printer className="h-3 w-3 shrink-0" /> Cetak QR
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <ListLoadMoreBar
            shownCount={visibleBatches.length}
            totalCount={filteredBatches.length}
            step={PRODUKSI_LIST_PAGE_STEP}
            unitLabel="Batch"
            onLoadMore={() => dispatchList({ type: 'load_more' })}
          />
        </>
      )}
    </div>
  );
};
