import React, { useMemo, useReducer } from 'react';
import type { FabricMotif, MasterModel, ProductionSpk, SpkMotifItem } from '../../types';
import {
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  StatusBadge,
  type EntitySecondarySwatch,
} from '../../components/shared';
import { formatCuttingSizeReference } from '../../utils/sizeBreakdownFormatters';
import {
  PRODUKSI_LIST_PAGE_STEP,
  createProduksiListState,
  matchesProduksiSearch,
  reduceProduksiListState,
} from './produksiListHelpers';

export interface MotifSteamQueueRow {
  spkMotif: SpkMotifItem;
  spk?: ProductionSpk;
  model?: MasterModel;
  motif?: FabricMotif;
  secondaryItems?: readonly EntitySecondarySwatch[];
  passedA: number;
  steamed: number;
  available: number;
}

export function sortSteamQueueRows(
  rows: readonly MotifSteamQueueRow[],
): MotifSteamQueueRow[] {
  return [...rows].sort(
    (a, b) => (a.available > 0 ? 0 : 1) - (b.available > 0 ? 0 : 1),
  );
}

export interface SteamReadyQueueSidebarProps {
  canWrite: boolean;
  rows: MotifSteamQueueRow[];
  selectedSpkMotifId?: string;
  initialQuery?: string;
  onSelectSpkMotif: (spkMotifId: string) => void;
  onJumpToForm?: () => void;
}

export const SteamReadyQueueSidebar: React.FC<SteamReadyQueueSidebarProps> = ({
  canWrite,
  rows,
  selectedSpkMotifId,
  initialQuery = '',
  onSelectSpkMotif,
  onJumpToForm,
}) => {
  const [listState, dispatchList] = useReducer(
    reduceProduksiListState,
    initialQuery,
    createProduksiListState,
  );

  const sortedRows = useMemo(() => sortSteamQueueRows(rows), [rows]);

  const filteredRows = useMemo(
    () =>
      sortedRows.filter((row) =>
        matchesProduksiSearch(listState.query, [
          row.spk?.spkCode,
          row.model?.modelCode,
          row.model?.modelName,
          row.motif?.motifCode,
          row.motif?.motifName,
          row.motif?.colorVariant,
        ]),
      ),
    [sortedRows, listState.query],
  );

  const visibleRows = useMemo(
    () => filteredRows.slice(0, listState.visibleLimit),
    [filteredRows, listState.visibleLimit],
  );

  return (
    <div
      className={`rounded-2xl border border-alora-border bg-white shadow-2xs ${
        canWrite ? 'lg:col-span-6' : 'lg:col-span-12'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <h2 className="alora-type-subheading">Antrean Label Hasil QC</h2>
        {canWrite && selectedSpkMotifId && onJumpToForm && (
          <button
            type="button"
            onClick={onJumpToForm}
            className="inline-flex min-h-10 items-center rounded-lg border border-alora-navy bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-stone"
          >
            Ke Form Label QC
          </button>
        )}
      </div>

      <ListSearchBar
        value={listState.query}
        onChange={(query) => dispatchList({ type: 'query', query })}
        placeholder="Cari kode SPK, model, motif, atau warna..."
        ariaLabel="Cari antrean label hasil QC"
        shownCount={filteredRows.length}
        totalCount={rows.length}
        unitLabel="Antrean"
      />

      {rows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada antrean label hasil QC."
            description="Hasil Final QC baru otomatis terbit batch per ukuran. Antrean ini menampung sisa Grade A yang belum berlabel."
          />
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Tidak ada antrean label yang cocok."
            description="Ubah atau bersihkan kata kunci pencarian antrean label hasil QC."
          />
        </div>
      ) : (
        <>
          <div className="max-h-60 overflow-y-auto lg:max-h-[460px] divide-y divide-alora-border">
            {visibleRows.map((row) => {
              const isSelected = row.spkMotif.id === selectedSpkMotifId;
              const sizeRef = formatCuttingSizeReference(row.spkMotif.sizeCutBreakdown);
              const rowContent = (
                <>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <EntityThumbnail
                      src={row.model?.samplePhotoUrl}
                      alt={row.model?.modelName ?? row.spk?.spkCode ?? ''}
                      secondarySrc={row.motif?.photoUrl}
                      secondaryAlt={row.motif?.motifName}
                      secondaryItems={row.secondaryItems}
                      fallbackCode={row.model?.modelCode}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-[#14171A]">
                        <span className="font-mono font-bold text-alora-navy">
                          {row.spk?.spkCode}
                        </span>{' '}
                        • {row.model?.modelName}
                        {row.spk?.isUrgent ? <StatusBadge label="Urgent" tone="danger" size="sm" className="ml-1.5 align-middle" /> : null}
                      </div>
                      <div className="mt-0.5 text-[#334155]">
                        {row.motif?.motifName} ({row.motif?.colorVariant})
                      </div>
                      <div className="mt-0.5 text-xs tabular-nums text-[#334155]">
                        Lolos A: {row.passedA} • Berlabel: {row.steamed}
                      </div>
                      {sizeRef ? (
                        <div className="mt-0.5 text-xs tabular-nums text-alora-navy">
                          Acuan Potong: <span className="font-semibold">{sizeRef}</span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                      row.available > 0
                        ? 'bg-alora-success text-white'
                        : 'bg-alora-linen text-[#334155]'
                    }`}
                  >
                    Belum Label: {row.available}
                  </span>
                </>
              );

              if (!canWrite) {
                return (
                  <div
                    key={row.spkMotif.id}
                    className="flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs"
                  >
                    {rowContent}
                  </div>
                );
              }

              return (
                <button
                  key={row.spkMotif.id}
                  type="button"
                  onClick={() => onSelectSpkMotif(row.spkMotif.id)}
                  className={`alora-card-interactive flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs ${
                    isSelected
                      ? 'border-l-4 border-l-alora-navy bg-alora-stone'
                      : 'hover:bg-alora-linen'
                  }`}
                >
                  {rowContent}
                </button>
              );
            })}
          </div>

          <ListLoadMoreBar
            shownCount={visibleRows.length}
            totalCount={filteredRows.length}
            step={PRODUKSI_LIST_PAGE_STEP}
            unitLabel="Antrean"
            onLoadMore={() => dispatchList({ type: 'load_more' })}
          />
        </>
      )}
    </div>
  );
};
