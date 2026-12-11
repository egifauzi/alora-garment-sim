import React, { useMemo, useReducer } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import type {
  FabricMotif,
  MasterModel,
  ProductionSpk,
  QcInspection,
  SewingAssignment,
  SpkMotifItem,
  Worker,
} from '../../types';
import { getUninspectedAssignmentPcs } from '../../domain/quotaGuards';
import { formatDateWib } from '../../utils/formatters';
import {
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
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
  initialQuery?: string;
  onOpenTransfer: (assignment: SewingAssignment) => void;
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
  initialQuery = '',
  onOpenTransfer,
}) => {
  const [listState, dispatchList] = useReducer(
    reduceProduksiListState,
    initialQuery,
    createProduksiListState,
  );

  const filteredAssignments = useMemo(
    () =>
      sewingAssignments.filter((sa) => {
        const spk = spks.find((s) => s.id === sa.spkId);
        const mdl = spk && models ? models.find((m) => m.id === spk.modelId) : undefined;
        const sm = spkMotifs.find((m) => m.id === sa.spkMotifId);
        const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
        const worker = workers.find((w) => w.id === sa.workerId);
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
    [sewingAssignments, spks, models, spkMotifs, fabricMotifs, workers, listState.query],
  );

  const visibleAssignments = useMemo(
    () => filteredAssignments.slice(0, listState.visibleLimit),
    [filteredAssignments, listState.visibleLimit],
  );

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-3.5">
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
          <div className="max-h-[65vh] overflow-y-auto md:overflow-x-auto">
            <div className="divide-y divide-alora-border md:hidden">
              {visibleAssignments.map((sa) => {
                const spk = spks.find((s) => s.id === sa.spkId);
                const mdl = spk ? models?.find((m) => m.id === spk.modelId) : undefined;
                const sm = spkMotifs.find((m) => m.id === sa.spkMotifId);
                const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
                const spkStack = spk
                  ? buildSpkMotifSwatchStack({ spkId: spk.id, spkMotifs, fabricMotifs, activeSpkMotifId: sa.spkMotifId })
                  : undefined;
                const worker = workers.find((w) => w.id === sa.workerId);
                const net = Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs);
                const uninspected = getUninspectedAssignmentPcs(sa, qcInspections);

                return (
                  <div key={sa.id} className="flex items-center justify-between gap-3 p-4 text-xs">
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
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-alora-navy">{spk?.spkCode}</span>
                          <span className="font-semibold text-[#14171A]">
                            {worker?.fullName ?? sa.workerId}
                          </span>
                        </div>
                        <div className="text-[#334155]">
                          {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : sm?.motifId}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                          <span>
                            Net: <strong>{net} Pcs</strong>
                          </span>
                          <span
                            className={
                              uninspected > 0
                                ? 'font-bold text-alora-navy'
                                : 'font-bold text-alora-success'
                            }
                          >
                            • Belum QC: {uninspected} Pcs
                          </span>
                        </div>
                      </div>
                    </div>

                    {canWrite && uninspected > 0 && (
                      <button
                        type="button"
                        onClick={() => onOpenTransfer(sa)}
                        className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1 rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-semibold text-[#14171A]"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" /> Oper
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block">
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
                    const spk = spks.find((s) => s.id === sa.spkId);
                    const mdl = spk ? models?.find((m) => m.id === spk.modelId) : undefined;
                    const sm = spkMotifs.find((m) => m.id === sa.spkMotifId);
                    const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
                    const spkStack = spk
                      ? buildSpkMotifSwatchStack({ spkId: spk.id, spkMotifs, fabricMotifs, activeSpkMotifId: sa.spkMotifId })
                      : undefined;
                    const worker = workers.find((w) => w.id === sa.workerId);
                    const net = Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs);
                    const uninspected = getUninspectedAssignmentPcs(sa, qcInspections);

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
                              <span className="font-mono text-xs font-bold text-alora-navy">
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
                          <div className="text-xs text-[#334155]">
                            {worker?.mandorGroup}
                            {sa.transferredFromId ? ' • Hasil Oper' : ''}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[#334155]">
                          {sa.assignedPcs}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-alora-warning-ink">
                          {sa.returnedUnsewnPcs > 0 ? `-${sa.returnedUnsewnPcs}` : '0'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[#14171A]">
                          {net} Pcs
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
                              <button
                                type="button"
                                onClick={() => onOpenTransfer(sa)}
                                className="inline-flex items-center gap-1 rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold text-[#14171A] hover:bg-alora-linen"
                              >
                                <ArrowRightLeft className="h-3 w-3" /> Oper Sisa
                              </button>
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
