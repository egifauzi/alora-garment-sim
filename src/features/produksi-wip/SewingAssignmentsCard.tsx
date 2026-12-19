import React, { useMemo, useReducer } from 'react';
import { ArrowRightLeft, ClipboardCheck } from 'lucide-react';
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
import { getUninspectedAssignmentPcs } from '../../domain/quotaGuards';
import { formatSizeCountsCompact } from '../../domain/qcSizeAndReworkEngine';
import { getNetAssignmentSizeBreakdown } from '../../domain/sewingSizeQuotaHelper';
import { formatDateWib } from '../../utils/formatters';
import {
  AtelierMicroLottie,
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  OverflowMarqueeText,
  StatusBadge,
  buildSpkMotifSwatchStack,
} from '../../components/shared';
import {
  PRODUKSI_LIST_PAGE_STEP,
  createProduksiListState,
  matchesProduksiSearch,
  reduceProduksiListState,
} from './produksiListHelpers';

export interface SewingAssignmentsCardProps {
  canWrite: boolean;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models?: MasterModel[];
  fabricMotifs: FabricMotif[];
  workers: Worker[];
  sewingAssignments: SewingAssignment[];
  qcInspections: QcInspection[];
  qcInProcessLogs?: QcInProcessLog[];
  initialQuery?: string;
  onOpenTransfer: (assignment: SewingAssignment) => void;
  onOpenQuickSampling?: (assignment: SewingAssignment) => void;
}

export const SewingAssignmentsCard: React.FC<SewingAssignmentsCardProps> = ({
  canWrite,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  workers,
  sewingAssignments,
  qcInspections,
  qcInProcessLogs = [],
  initialQuery = '',
  onOpenTransfer,
  onOpenQuickSampling,
}) => {
  const [listState, dispatchList] = useReducer(
    reduceProduksiListState,
    initialQuery,
    createProduksiListState,
  );

  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);
  const modelMap = useMemo(() => new Map((models ?? []).map((m) => [m.id, m])), [models]);
  const spkMotifMap = useMemo(() => new Map(spkMotifs.map((m) => [m.id, m])), [spkMotifs]);
  const motifMap = useMemo(() => new Map(fabricMotifs.map((f) => [f.id, f])), [fabricMotifs]);
  const workerMap = useMemo(() => new Map(workers.map((w) => [w.id, w])), [workers]);
  const defectCountByAssignmentMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of qcInProcessLogs) {
      if (entry.sewingAssignmentId && entry.defectPcs > 0) {
        map.set(entry.sewingAssignmentId, (map.get(entry.sewingAssignmentId) ?? 0) + entry.defectPcs);
      }
    }
    return map;
  }, [qcInProcessLogs]);

  const filteredAssignments = useMemo(
    () =>
      sewingAssignments.filter((sa) => {
        const spk = spkMap.get(sa.spkId);
        const mdl = spk ? modelMap.get(spk.modelId) : undefined;
        const sm = spkMotifMap.get(sa.spkMotifId);
        const mtf = sm ? motifMap.get(sm.motifId) : undefined;
        const worker = workerMap.get(sa.workerId);
        return matchesProduksiSearch(listState.query, [
          spk?.spkCode,
          mdl?.modelCode,
          mdl?.modelName,
          spk?.modelId,
          mtf?.motifCode,
          mtf?.motifName,
          mtf?.colorVariant,
          worker?.workerCode,
          worker?.fullName,
          worker?.mandorGroup,
          sa.notes,
        ]);
      }),
    [sewingAssignments, spkMap, modelMap, spkMotifMap, motifMap, workerMap, listState.query],
  );

  const visibleAssignments = useMemo(
    () => filteredAssignments.slice(0, listState.visibleLimit),
    [filteredAssignments, listState.visibleLimit],
  );

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex items-center gap-2.5 rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-alora-gold/35 bg-white shadow-2xs">
          <AtelierMicroLottie kind="tailor_needle" size={22} triggerOn="hover_and_click" tone="navy" />
        </span>
        <h3 className="alora-type-subheading">
          Garapan Penjahit Aktif ({sewingAssignments.length})
        </h3>
      </div>

      <ListSearchBar
        value={listState.query}
        onChange={(query) => dispatchList({ type: 'query', query })}
        placeholder="Cari SPK, model, motif, warna, penjahit, atau mandor..."
        ariaLabel="Cari garapan penjahit aktif"
        shownCount={filteredAssignments.length}
        totalCount={sewingAssignments.length}
        unitLabel="Garapan"
      />

      {sewingAssignments.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada pembagian garapan jahit."
            description={
              canWrite
                ? 'Alokasikan hasil cutting ke penjahit internal atau CMT pada form Bagi Garapan Jahit.'
                : 'Belum ada distribusi garapan jahit yang tercatat untuk SPK aktif.'
            }
          />
        </div>
      ) : filteredAssignments.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Tidak ada garapan penjahit yang cocok."
            description="Ubah atau bersihkan kata kunci pencarian garapan penjahit aktif."
          />
        </div>
      ) : (
        <>
          <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
            <div className="alora-odd-last-full max-md:divide-y max-md:divide-alora-border md:grid md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
              {visibleAssignments.map((sa) => {
                const spk = spkMap.get(sa.spkId);
                const mdl = spk ? modelMap.get(spk.modelId) : undefined;
                const sm = spkMotifMap.get(sa.spkMotifId);
                const mtf = sm ? motifMap.get(sm.motifId) : undefined;
                const spkStack = spk
                  ? buildSpkMotifSwatchStack({ spkId: spk.id, spkMotifs, fabricMotifs, activeSpkMotifId: sa.spkMotifId })
                  : undefined;
                const worker = workerMap.get(sa.workerId);
                const net = Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs);
                const uninspected = getUninspectedAssignmentPcs(sa, qcInspections);
                const defectCount = defectCountByAssignmentMap.get(sa.id) ?? 0;
                const netSizeLabel = formatSizeCountsCompact(getNetAssignmentSizeBreakdown(sa));

                return (
                  <div key={sa.id} className="flex min-w-0 flex-col gap-2.5 p-3 text-xs sm:flex-row sm:items-start sm:justify-between sm:p-4 md:flex-col md:items-stretch md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5 md:shadow-2xs">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <EntityThumbnail
                        src={mdl?.samplePhotoUrl ?? mtf?.photoUrl}
                        fallbackSrc={mtf?.photoUrl}
                        secondaryItems={mdl ? spkStack : undefined}
                        alt={mdl?.modelName ?? mtf?.motifName ?? sm?.motifId ?? sa.spkMotifId}
                        fallbackCode={mdl?.modelCode ?? mtf?.motifCode}
                        size="sm"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="shrink-0 whitespace-nowrap rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 font-mono text-[0.6875rem] font-bold text-alora-navy">
                            {spk?.spkCode}
                          </span>
                          {sa.transferredFromId ? (
                            <StatusBadge label="Hasil Oper" tone="info" size="sm" />
                          ) : null}
                          {defectCount > 0 ? (
                            <StatusBadge label={`Temuan QC: ${defectCount} Pcs`} tone="warning" size="sm" />
                          ) : null}
                        </div>
                        <OverflowMarqueeText text={worker?.fullName ?? sa.workerId} className="font-semibold text-[#14171A]" />
                        <div className="text-[#334155]">
                          {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : sm?.motifId}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs tabular-nums">
                          <span className="rounded-md bg-alora-linen px-2 py-0.5 text-[#14171A]">
                            Net: <strong>{net} Pcs</strong>
                          </span>
                          <span
                            className={
                              uninspected > 0
                                ? 'rounded-md bg-alora-navy/10 px-2 py-0.5 font-bold text-alora-navy'
                                : 'rounded-md bg-alora-success-soft px-2 py-0.5 font-bold text-alora-success-ink'
                            }
                          >
                            Belum QC: {uninspected} Pcs
                          </span>
                        </div>
                        {netSizeLabel ? (
                          <div className="text-[0.6875rem] font-medium tabular-nums text-alora-navy">
                            {netSizeLabel}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {canWrite && uninspected > 0 && (
                      <div className="alora-odd-last-full grid w-full shrink-0 grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center md:grid md:w-full md:grid-cols-2">
                        {onOpenQuickSampling ? (
                          <button
                            type="button"
                            onClick={() => onOpenQuickSampling(sa)}
                            className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-navy bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-linen sm:min-h-9 sm:px-3 sm:text-xs"
                          >
                            <ClipboardCheck className="h-3.5 w-3.5 shrink-0" /> Cek QC
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => onOpenTransfer(sa)}
                          className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-alora-linen px-2 py-1.5 text-[0.6875rem] font-semibold text-[#14171A] hover:bg-white sm:min-h-9 sm:px-3 sm:text-xs"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" /> Oper
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="hidden lg:block">
              <table className="w-full border-collapse text-left alora-type-table">
                <thead className="sticky top-0 z-10 bg-alora-navy">
                  <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                    <th className="px-4 py-2.5">Tanggal</th>
                    <th className="px-4 py-2.5">SPK &amp; Motif</th>
                    <th className="px-4 py-2.5">Penjahit / CMT</th>
                    <th className="px-4 py-2.5 text-right">Awal</th>
                    <th className="px-4 py-2.5 text-right">Oper Keluar</th>
                    <th className="px-4 py-2.5 text-right">Net Garapan</th>
                    <th className="px-4 py-2.5 text-right">Belum QC</th>
                    {canWrite && <th className="px-4 py-2.5 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-alora-border">
                  {visibleAssignments.map((sa) => {
                    const spk = spkMap.get(sa.spkId);
                    const mdl = spk ? modelMap.get(spk.modelId) : undefined;
                    const sm = spkMotifMap.get(sa.spkMotifId);
                    const mtf = sm ? motifMap.get(sm.motifId) : undefined;
                    const spkStack = spk
                      ? buildSpkMotifSwatchStack({ spkId: spk.id, spkMotifs, fabricMotifs, activeSpkMotifId: sa.spkMotifId })
                      : undefined;
                    const worker = workerMap.get(sa.workerId);
                    const net = Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs);
                    const uninspected = getUninspectedAssignmentPcs(sa, qcInspections);
                    const defectCount = defectCountByAssignmentMap.get(sa.id) ?? 0;
                    const netSizeLabel = formatSizeCountsCompact(getNetAssignmentSizeBreakdown(sa));

                    return (
                      <tr key={sa.id} className="hover:bg-alora-linen">
                        <td className="px-4 py-2.5 tabular-nums text-[#334155]">
                          {formatDateWib(sa.assignedAt)}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <EntityThumbnail
                              src={mdl?.samplePhotoUrl ?? mtf?.photoUrl}
                              fallbackSrc={mtf?.photoUrl}
                              secondaryItems={mdl ? spkStack : undefined}
                              alt={mdl?.modelName ?? mtf?.motifName ?? sm?.motifId ?? sa.spkMotifId}
                              fallbackCode={mdl?.modelCode ?? mtf?.motifCode}
                              size="sm"
                            />
                            <div>
                              <span className="whitespace-nowrap font-mono text-xs font-bold text-alora-navy">
                                {spk?.spkCode}
                              </span>
                              <div className="text-xs text-[#334155]">
                                {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : sm?.motifId}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-[#14171A]">
                            {worker?.fullName ?? sa.workerId}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#334155]">
                            <span>{worker?.mandorGroup}</span>
                            {sa.transferredFromId ? (
                              <StatusBadge label="Hasil Oper" tone="info" size="sm" />
                            ) : null}
                            {defectCount > 0 ? (
                              <StatusBadge label={`Temuan QC: ${defectCount} Pcs`} tone="warning" size="sm" />
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[#334155]">
                          {sa.assignedPcs}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-alora-warning-ink">
                          {sa.returnedUnsewnPcs > 0 ? `-${sa.returnedUnsewnPcs}` : '0'}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[#14171A]">
                          <div className="font-bold">{net} Pcs</div>
                          {netSizeLabel ? (
                            <div className="mt-0.5 text-[0.6875rem] font-medium text-[#334155]">
                              {netSizeLabel}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                              uninspected > 0
                                ? 'bg-alora-linen text-alora-navy'
                                : 'bg-alora-success-soft text-alora-success'
                            }`}
                          >
                            {uninspected} Pcs
                          </span>
                        </td>
                        {canWrite && (
                          <td className="px-4 py-2.5 text-right">
                            {uninspected > 0 ? (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {onOpenQuickSampling ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenQuickSampling(sa)}
                                    className="inline-flex min-h-10 sm:min-h-11 items-center gap-1 whitespace-nowrap rounded-lg border border-alora-navy bg-white px-2.5 py-2 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
                                  >
                                    <ClipboardCheck className="h-3 w-3 shrink-0" /> Cek QC
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => onOpenTransfer(sa)}
                                  className="inline-flex min-h-10 sm:min-h-11 items-center gap-1 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2.5 py-2 text-xs font-semibold text-[#14171A] hover:bg-alora-linen"
                                >
                                  <ArrowRightLeft className="h-3 w-3 shrink-0" /> Oper Sisa
                                </button>
                              </div>
                            ) : (
                              <StatusBadge label="Selesai QC" tone="success" />
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <ListLoadMoreBar
            shownCount={visibleAssignments.length}
            totalCount={filteredAssignments.length}
            step={PRODUKSI_LIST_PAGE_STEP}
            unitLabel="Garapan"
            onLoadMore={() => dispatchList({ type: 'load_more' })}
          />
        </>
      )}
    </div>
  );
};
