import React, { useMemo, useReducer } from 'react';
import { Printer, QrCode } from 'lucide-react';
import {
  isMultiWarehouseEnabled, type FabricMotif, type FgBatchStatus, type FinishedGoodsBatch,
  type FinishedGoodsUnit, type MasterModel, type ProductionSpk, type SpkMotifItem, type WarehouseSite,
} from '../../types';
import { resolveEntityWarehouseId, SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { formatQty } from '../../utils/formatters';
import { formatGarmentSizeDisplay } from '../../utils/sizeBreakdownFormatters';
import {
  type BadgeTone,
  buildSpkMotifSwatchStack,
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  LogTimestampCells,
  LogTimestampGrid,
  OverflowMarqueeText,
  StatusBadge,
  type ThermalLabelItem,
} from '../../components/shared';
import { buildThermalLabelsForBatch } from './SteamBatchHistoryCard';
import {
  PRODUKSI_LIST_PAGE_STEP,
  createProduksiListState,
  matchesProduksiSearch,
  reduceProduksiListState,
} from './produksiListHelpers';

const BATCH_STATUS_BADGE: Record<FgBatchStatus, { label: string; tone: BadgeTone }> = {
  pending_scan_in: { label: 'Menunggu Scan Masuk', tone: 'warning' },
  in_stock: { label: 'Siap Jual', tone: 'success' },
  depleted: { label: 'Habis Terkirim', tone: 'neutral' },
  in_transit_warehouse: { label: 'Transit Antar Gudang', tone: 'warning' },
};

export interface GradeBBatchPrintCardProps {
  canPrintQr?: boolean;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  fgBatches: FinishedGoodsBatch[];
  fgUnits?: FinishedGoodsUnit[];
  warehouses?: readonly WarehouseSite[];
  initialQuery?: string;
  onPrintThermalLabels: (items: ThermalLabelItem[]) => void;
}

export const GradeBBatchPrintCard: React.FC<GradeBBatchPrintCardProps> = ({
  canPrintQr = true,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  fgBatches,
  fgUnits = [],
  warehouses: warehousesProp,
  initialQuery = '',
  onPrintThermalLabels,
}) => {
  const store = useOptionalAloraStore();
  const showWh = store ? isMultiWarehouseEnabled(store.companySettings) : true;
  const warehouses = warehousesProp ?? store?.warehouses ?? SEED_WAREHOUSES;
  const [listState, dispatchList] = useReducer(
    reduceProduksiListState,
    initialQuery,
    createProduksiListState,
  );

  const rows = useMemo(
    () =>
      fgBatches
        .filter((b) => b.grade === 'B')
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((batch) => {
          const spk = spks.find((s) => s.id === batch.spkId);
          const mdl = spk ? models.find((m) => m.id === spk.modelId) : undefined;
          const sm = spkMotifs.find((x) => x.id === batch.spkMotifId);
          const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
          const motifStack = mdl?.samplePhotoUrl
            ? buildSpkMotifSwatchStack({
                spkId: batch.spkId,
                spkMotifs,
                fabricMotifs,
                activeSpkMotifId: batch.spkMotifId,
              })
            : undefined;
          return { batch, spk, mdl, mtf, motifStack, stMeta: BATCH_STATUS_BADGE[batch.status] };
        }),
    [fgBatches, spks, models, spkMotifs, fabricMotifs],
  );

  const filteredRows = useMemo(
    () =>
      rows.filter(({ batch, spk, mdl, mtf, stMeta }) =>
        matchesProduksiSearch(listState.query, [
          batch.batchQr,
          spk?.spkCode,
          spk?.notes,
          mdl?.modelCode,
          mdl?.modelName,
          mtf?.motifCode,
          mtf?.motifName,
          mtf?.colorVariant,
          batch.sizeLabel,
          batch.rackLocation,
          'Grade B Obral',
          stMeta.label,
        ]),
      ),
    [rows, listState.query],
  );

  const visibleRows = useMemo(
    () => filteredRows.slice(0, listState.visibleLimit),
    [filteredRows, listState.visibleLimit],
  );

  const handlePrint = (batch: FinishedGoodsBatch) =>
    onPrintThermalLabels(
      buildThermalLabelsForBatch({
        batch,
        units: fgUnits.filter((u) => u.batchId === batch.id),
        spks,
        spkMotifs,
        models,
        fabricMotifs,
        warehouses,
        warehouseCode: showWh ? undefined : '',
      }).map(
        (item) => ({
          ...item,
          isFinishedGoods: false,
          thermalHandling: 'grade_b_direct' as const,
        }),
      ),
    );

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex items-start gap-2.5 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-alora-navy" />
        <div>
          <h3 className="alora-type-subheading">
            {canPrintQr
              ? `Batch Grade B & Cetak Label QR (${rows.length})`
              : `Batch Grade B • Obral (${rows.length})`}
          </h3>
          <p className="mt-0.5 alora-type-caption">
            {canPrintQr
              ? 'Cetak stiker thermal QR untuk batch hasil sortir Grade B sebelum scan masuk Gudang Jadi.'
              : 'Daftar batch hasil sortir Grade B (stok obral) untuk serah terima ke Gudang Jadi.'}
          </p>
        </div>
      </div>

      <ListSearchBar
        value={listState.query}
        onChange={(query) => dispatchList({ type: 'query', query })}
        placeholder="Cari kode batch, SPK, model, motif, atau status..."
        ariaLabel="Cari batch Grade B"
        shownCount={filteredRows.length}
        totalCount={rows.length}
        unitLabel="Batch"
      />

      {rows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada batch Grade B tercatat."
            description={
              canPrintQr
                ? 'Batch Grade B dari hasil sortir Final QC akan tampil di sini untuk cetak stiker thermal QR sebelum scan masuk Gudang Jadi.'
                : 'Batch Grade B dari hasil sortir Final QC akan tampil pada daftar pantauan ini.'
            }
          />
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Tidak ada batch Grade B yang cocok."
            description="Ubah atau bersihkan kata kunci pencarian batch Grade B."
          />
        </div>
      ) : (
        <>
          <div
            className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label={canPrintQr ? 'Daftar batch Grade B siap cetak QR' : 'Daftar batch Grade B'}
          >
            <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
              {visibleRows.map(({ batch, spk, mdl, mtf, motifStack, stMeta }) => (
                <div key={batch.id} className="min-w-0 space-y-2.5 p-4 text-xs md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <EntityThumbnail
                        src={mdl?.samplePhotoUrl ?? mtf?.photoUrl}
                        fallbackSrc={mtf?.photoUrl}
                        alt={mdl?.modelName ?? mtf?.motifName ?? spk?.spkCode ?? batch.batchQr}
                        secondarySrc={mdl?.samplePhotoUrl ? mtf?.photoUrl : undefined}
                        secondaryAlt={mtf?.motifName}
                        secondaryItems={motifStack}
                        fallbackCode={mdl?.modelCode ?? mtf?.motifCode}
                        size="md"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge label={batch.batchQr} tone="neutral" size="sm" mono />
                          <StatusBadge label={spk?.spkCode ?? batch.spkId} tone="navy" size="sm" mono />
                        </div>
                        <OverflowMarqueeText
                          text={`${mdl?.modelName ? `${mdl.modelName} • ` : ''}${mtf ? `${mtf.motifName} (${mtf.colorVariant})` : batch.spkMotifId}`}
                          className="font-semibold text-[#14171A]"
                        />
                      </div>
                    </div>
                    <span className="shrink-0 font-bold tabular-nums text-[#14171A]">
                      {formatQty(batch.initialPcs, 'Pcs')}
                    </span>
                  </div>
                  <LogTimestampGrid iso={batch.createdAt} />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge label="Grade B • Obral" tone="warning" size="sm" />
                      <StatusBadge label={stMeta.label} tone={stMeta.tone} size="sm" />
                      {showWh ? (
                        <StatusBadge
                          label={warehouses.find((w) => w.id === resolveEntityWarehouseId(batch.warehouseId, warehouses))?.code ?? 'WH-BP'}
                          tone="neutral"
                          size="sm"
                        />
                      ) : null}
                    </div>
                    {canPrintQr && (
                      <button
                        type="button"
                        onClick={() => handlePrint(batch)}
                        className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
                      >
                        <Printer className="h-3.5 w-3.5 shrink-0" /> Cetak QR
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden lg:block">
              <table className="w-full border-collapse text-left alora-type-table tabular-nums">
                <thead className="sticky top-0 z-10 bg-alora-navy">
                  <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                    <th scope="col" className="px-4 py-2.5">Tanggal</th>
                    <th scope="col" className="px-4 py-2.5">Waktu</th>
                    <th scope="col" className="px-4 py-2.5">QR Batch &amp; SPK</th>
                    <th scope="col" className="px-4 py-2.5">Model &amp; Motif</th>
                    <th scope="col" className="px-4 py-2.5">Grade &amp; Status</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Jumlah</th>
                    {canPrintQr && <th scope="col" className="px-4 py-2.5 text-right">Cetak QR</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-alora-border">
                  {visibleRows.map(({ batch, spk, mdl, mtf, motifStack, stMeta }) => (
                    <tr key={batch.id} className="hover:bg-alora-linen">
                      <LogTimestampCells iso={batch.createdAt} className="px-4 py-2.5" />
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge label={batch.batchQr} tone="neutral" size="sm" mono />
                          <StatusBadge label={spk?.spkCode ?? batch.spkId} tone="navy" size="sm" mono />
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <EntityThumbnail
                            src={mdl?.samplePhotoUrl ?? mtf?.photoUrl}
                            fallbackSrc={mtf?.photoUrl}
                            alt={mdl?.modelName ?? mtf?.motifName ?? spk?.spkCode ?? batch.batchQr}
                            secondarySrc={mdl?.samplePhotoUrl ? mtf?.photoUrl : undefined}
                            secondaryAlt={mtf?.motifName}
                            secondaryItems={motifStack}
                            fallbackCode={mdl?.modelCode ?? mtf?.motifCode}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#14171A]">
                              {mdl?.modelName ?? spk?.spkCode ?? batch.spkId}
                            </div>
                            <div className="text-xs text-[#334155]">
                              {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : batch.spkMotifId} •
                              Ukuran {formatGarmentSizeDisplay(batch.sizeLabel)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge label="Grade B • Obral" tone="warning" size="sm" />
                          <StatusBadge label={stMeta.label} tone={stMeta.tone} size="sm" />
                          {showWh ? (
                            <StatusBadge
                              label={warehouses.find((w) => w.id === resolveEntityWarehouseId(batch.warehouseId, warehouses))?.code ?? 'WH-BP'}
                              tone="neutral"
                              size="sm"
                            />
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-[#14171A]">
                        {formatQty(batch.initialPcs, 'Pcs')}
                      </td>
                      {canPrintQr && (
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handlePrint(batch)}
                            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
                          >
                            <Printer className="h-3.5 w-3.5 shrink-0" /> Cetak QR
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <ListLoadMoreBar
            shownCount={visibleRows.length}
            totalCount={filteredRows.length}
            step={PRODUKSI_LIST_PAGE_STEP}
            unitLabel="Batch"
            onLoadMore={() => dispatchList({ type: 'load_more' })}
          />
        </>
      )}
    </div>
  );
};
