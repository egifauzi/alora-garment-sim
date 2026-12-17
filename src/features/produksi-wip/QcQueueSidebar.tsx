import React, { useMemo, useReducer } from 'react';
import type {
  FabricMotif,
  MasterModel,
  ProductionSpk,
  QcInProcessLog,
  QcInspection,
  SewingAssignment,
  SpkMotifItem,
  Worker,
} from '../../types';
import {
  buildSpkMotifSwatchStack,
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  StatusBadge,
} from '../../components/shared';
import { formatDateWib } from '../../utils/formatters';
import { getAssignmentQcRemainingSummary } from '../../domain/sewingSizeQuotaHelper';
import { formatAssignmentQcRemainingLabel } from './qcOversizeHelpers';
import {
  PRODUKSI_LIST_PAGE_STEP,
  createProduksiListState,
  matchesProduksiSearch,
  reduceProduksiListState,
} from './produksiListHelpers';

export { QcInspectionHistoryTable } from './QcInspectionHistoryTable';

export interface InspectableAssignmentRow {
  assignment: SewingAssignment;
  uninspectedPcs: number;
}

export function sortQcQueueRows(
  rows: readonly InspectableAssignmentRow[],
): InspectableAssignmentRow[] {
  return [...rows].sort(
    (a, b) => (a.uninspectedPcs > 0 ? 0 : 1) - (b.uninspectedPcs > 0 ? 0 : 1),
  );
}

export interface QcQueueSidebarProps {
  canWrite?: boolean;
  rows: InspectableAssignmentRow[];
  selectedId?: string;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  workers: Worker[];
  qcInProcessLogs?: QcInProcessLog[];
  qcInspections?: readonly QcInspection[];
  initialQuery?: string;
  onSelect: (assignmentId: string) => void;
  onJumpToForm?: () => void;
}

export const QcQueueSidebar: React.FC<QcQueueSidebarProps> = ({
  canWrite = true,
  rows,
  selectedId,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  workers,
  qcInProcessLogs = [],
  qcInspections = [],
  initialQuery = '',
  onSelect,
  onJumpToForm,
}) => {
  const [listState, dispatchList] = useReducer(
    reduceProduksiListState,
    initialQuery,
    createProduksiListState,
  );

  const spkMap = useMemo(() => new Map(spks.map((x) => [x.id, x])), [spks]);
  const spkMotifMap = useMemo(() => new Map(spkMotifs.map((x) => [x.id, x])), [spkMotifs]);
  const motifMap = useMemo(() => new Map(fabricMotifs.map((x) => [x.id, x])), [fabricMotifs]);
  const modelMap = useMemo(() => new Map(models.map((x) => [x.id, x])), [models]);
  const workerMap = useMemo(() => new Map(workers.map((x) => [x.id, x])), [workers]);
  const defectCountByAssignmentMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of qcInProcessLogs) {
      if (entry.sewingAssignmentId && entry.defectPcs > 0) {
        map.set(entry.sewingAssignmentId, (map.get(entry.sewingAssignmentId) ?? 0) + entry.defectPcs);
      }
    }
    return map;
  }, [qcInProcessLogs]);

  const sortedRows = useMemo(() => sortQcQueueRows(rows), [rows]);

  const filteredRows = useMemo(
    () =>
      sortedRows.filter(({ assignment }) => {
        const s = spkMap.get(assignment.spkId);
        const sm = spkMotifMap.get(assignment.spkMotifId);
        const mtf = sm ? motifMap.get(sm.motifId) : undefined;
        const mdl = s ? modelMap.get(s.modelId) : undefined;
        const wrk = workerMap.get(assignment.workerId);
        return matchesProduksiSearch(listState.query, [
          s?.spkCode,
          mdl?.modelCode,
          mdl?.modelName,
          mtf?.motifCode,
          mtf?.motifName,
          mtf?.colorVariant,
          wrk?.workerCode,
          wrk?.fullName,
          wrk?.mandorGroup,
        ]);
      }),
    [sortedRows, spkMap, spkMotifMap, motifMap, modelMap, workerMap, listState.query],
  );

  const visibleRows = useMemo(
    () => filteredRows.slice(0, listState.visibleLimit),
    [filteredRows, listState.visibleLimit],
  );

  return (
    <div
      className={`rounded-2xl border border-alora-border bg-white shadow-2xs ${
        canWrite ? 'lg:col-span-5' : 'lg:col-span-12'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <h2 className="alora-type-subheading">
          {canWrite ? 'Pilih Garapan Penjahit' : 'Antrean Garapan Menunggu Final QC'}
        </h2>
        {canWrite && selectedId && onJumpToForm && (
          <button
            type="button"
            onClick={onJumpToForm}
            className="inline-flex min-h-10 items-center rounded-lg border border-alora-navy bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-stone"
          >
            Ke Form Input QC
          </button>
        )}
      </div>

      <ListSearchBar
        value={listState.query}
        onChange={(query) => dispatchList({ type: 'query', query })}
        placeholder="Cari SPK, model, motif, warna, atau penjahit..."
        ariaLabel="Cari antrean garapan Final QC"
        shownCount={filteredRows.length}
        totalCount={rows.length}
        unitLabel="Garapan"
      />

      {rows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada garapan jahit untuk diperiksa."
            description={
              canWrite
                ? 'Bagikan garapan penjahit terlebih dahulu agar muncul di antrean Final QC.'
                : 'Belum ada garapan penjahit yang menunggu pemeriksaan Final QC.'
            }
          />
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Tidak ada garapan jahit yang cocok."
            description="Ubah atau bersihkan kata kunci pencarian antrean Final QC."
          />
        </div>
      ) : (
        <>
          <div className="max-h-60 overflow-y-auto lg:max-h-[460px] divide-y divide-alora-border">
            {visibleRows.map(({ assignment, uninspectedPcs }) => {
              const s = spkMap.get(assignment.spkId);
              const sm = spkMotifMap.get(assignment.spkMotifId);
              const mtf = sm ? motifMap.get(sm.motifId) : undefined;
              const mdl = s ? modelMap.get(s.modelId) : undefined;
              const motifStack = mdl
                ? buildSpkMotifSwatchStack({
                    spkId: assignment.spkId,
                    spkMotifs,
                    fabricMotifs,
                    activeSpkMotifId: assignment.spkMotifId,
                  })
                : undefined;
              const wrk = workerMap.get(assignment.workerId);
              const inProcessDefects = defectCountByAssignmentMap.get(assignment.id) ?? 0;
              const remainingSizeSummary = getAssignmentQcRemainingSummary(assignment, qcInspections);
              const remainingSizeLabel = formatAssignmentQcRemainingLabel(remainingSizeSummary);
              const isSelected = assignment.id === selectedId;
              const rowContent = (
                <>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <EntityThumbnail
                      src={mdl?.samplePhotoUrl}
                      alt={mdl?.modelName ?? s?.spkCode ?? ''}
                      secondarySrc={mtf?.photoUrl}
                      secondaryAlt={mtf?.motifName}
                      secondaryItems={motifStack}
                      fallbackCode={mdl?.modelCode}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="shrink-0 whitespace-nowrap font-mono font-bold text-alora-navy">{s?.spkCode}</span>
                        <span className="font-semibold text-[#14171A]">{mdl?.modelName}</span>
                        {inProcessDefects > 0 ? (
                          <StatusBadge label={`Pantau: ${inProcessDefects} Temuan`} tone="warning" size="sm" />
                        ) : null}
                      </div>
                      <div className="mt-0.5 text-[#334155]">
                        {mtf?.motifName} ({mtf?.colorVariant})
                      </div>
                      <div className="mt-0.5 text-xs tabular-nums text-[#334155]">
                        {wrk?.fullName} •{' '}
                        {(s?.titikKancing ?? 0) > 0
                          ? `${s?.titikKancing} Titik`
                          : 'Tanpa Kancing'}
                        {!canWrite ? ` • ${formatDateWib(assignment.assignedAt)}` : ''}
                      </div>
                      {remainingSizeLabel ? (
                        <div className="mt-1">
                          <span className={`inline-flex rounded-md border px-1.5 py-0.5 text-[0.6875rem] font-medium tabular-nums ${remainingSizeSummary.hasReconciliationDrift ? 'border-alora-warning-border bg-alora-warning-soft text-alora-warning-ink' : 'border-alora-border bg-alora-linen text-alora-navy'}`}>
                            {remainingSizeLabel}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                        uninspectedPcs > 0
                          ? 'bg-alora-navy text-white'
                          : 'bg-alora-success-soft text-alora-success-ink'
                      }`}
                    >
                      {uninspectedPcs} Pcs
                    </span>
                    <div className="mt-0.5 text-xs text-[#334155]">Belum QC</div>
                  </div>
                </>
              );

              if (!canWrite) {
                return (
                  <div
                    key={assignment.id}
                    className="flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs"
                  >
                    {rowContent}
                  </div>
                );
              }

              return (
                <button
                  key={assignment.id}
                  type="button"
                  onClick={() => onSelect(assignment.id)}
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
            unitLabel="Garapan"
            onLoadMore={() => dispatchList({ type: 'load_more' })}
          />
        </>
      )}
    </div>
  );
};
