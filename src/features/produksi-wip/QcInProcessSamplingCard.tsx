import React, { useMemo, useReducer, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import type {
  ActionResult,
  FabricMotif,
  MasterModel,
  ProductionSpk,
  QcInProcessLog,
  RecordQcInProcessParams,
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
  LogTimestampCells,
  LogTimestampGrid,
  OverflowMarqueeText,
  StatusBadge,
} from '../../components/shared';
import { QcInProcessFormModal } from './QcInProcessFormModal';
import {
  PRODUKSI_LIST_PAGE_STEP,
  createProduksiListState,
  matchesProduksiSearch,
  reduceProduksiListState,
} from './produksiListHelpers';

export interface QcInProcessSamplingCardProps {
  canWrite: boolean;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  workers: Worker[];
  sewingAssignments: SewingAssignment[];
  qcInProcessLogs: QcInProcessLog[];
  initialQuery?: string;
  onRecordQcInProcessLog: (params: RecordQcInProcessParams) => ActionResult<QcInProcessLog>;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
  quickSampleAssignment?: SewingAssignment | null;
  onCloseQuickSample?: () => void;
}

export const QcInProcessSamplingCard: React.FC<QcInProcessSamplingCardProps> = ({
  canWrite,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  workers,
  sewingAssignments,
  qcInProcessLogs,
  initialQuery = '',
  onRecordQcInProcessLog,
  onFeedback,
  afterServerConfirm,
  quickSampleAssignment = null,
  onCloseQuickSample,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [listState, dispatchList] = useReducer(
    reduceProduksiListState,
    initialQuery,
    createProduksiListState,
  );

  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const spkMotifMap = useMemo(() => new Map(spkMotifs.map((x) => [x.id, x])), [spkMotifs]);
  const motifMap = useMemo(() => new Map(fabricMotifs.map((f) => [f.id, f])), [fabricMotifs]);
  const assignmentMap = useMemo(() => new Map(sewingAssignments.map((s) => [s.id, s])), [sewingAssignments]);
  const workerMap = useMemo(() => new Map(workers.map((w) => [w.id, w])), [workers]);

  const rows = useMemo(
    () =>
      qcInProcessLogs
        .slice()
        .sort((a, b) => b.inspectedAt.localeCompare(a.inspectedAt))
        .map((entry) => {
          const spk = spkMap.get(entry.spkId);
          const mdl = spk ? modelMap.get(spk.modelId) : undefined;
          const sm = spkMotifMap.get(entry.spkMotifId);
          const mtf = sm ? motifMap.get(sm.motifId) : undefined;
          const sa = entry.sewingAssignmentId ? assignmentMap.get(entry.sewingAssignmentId) : undefined;
          const wrk =
            (entry.workerId ? workerMap.get(entry.workerId) : undefined) ??
            (sa ? workerMap.get(sa.workerId) : undefined);
          const motifStack = mdl?.samplePhotoUrl
            ? buildSpkMotifSwatchStack({
                spkId: entry.spkId,
                spkMotifs,
                fabricMotifs,
                activeSpkMotifId: entry.spkMotifId,
              })
            : undefined;
          return { entry, spk, mdl, mtf, sa, wrk, motifStack };
        }),
    [qcInProcessLogs, spkMap, modelMap, spkMotifMap, motifMap, assignmentMap, workerMap, spkMotifs, fabricMotifs],
  );

  const filteredRows = useMemo(
    () =>
      rows.filter(({ entry, spk, mdl, mtf, wrk }) =>
        matchesProduksiSearch(listState.query, [
          spk?.spkCode,
          mdl?.modelCode,
          mdl?.modelName,
          mtf?.motifCode,
          mtf?.motifName,
          mtf?.colorVariant,
          wrk?.workerCode,
          wrk?.fullName,
          wrk?.mandorGroup,
          entry.loggedByName,
          entry.defectPcs > 0 ? 'perlu_perhatian temuan' : 'lolos ok',
          entry.actionNote,
          entry.notes,
        ]),
      ),
    [rows, listState.query],
  );

  const visibleRows = useMemo(
    () => filteredRows.slice(0, listState.visibleLimit),
    [filteredRows, listState.visibleLimit],
  );

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div className="flex items-start gap-2.5">
          <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-alora-navy" />
          <div>
            <h3 className="alora-type-subheading">
              Log Sampling QC In-Process ({qcInProcessLogs.length})
            </h3>
            <p className="mt-0.5 alora-type-caption">
              Uji petik acak saat proses jahit agar cacat terdeteksi dini sebelum seluruh potongan
              selesai. Catatan ini bersifat pencegahan dan tidak memotong jatah maupun upah penjahit.
            </p>
          </div>
        </div>
        {canWrite ? (
          <button
            type="button"
            disabled={spkMotifs.length === 0}
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
          >
            + Catat Sampling QC
          </button>
        ) : null}
      </div>

      <ListSearchBar
        value={listState.query}
        onChange={(query) => dispatchList({ type: 'query', query })}
        placeholder="Cari SPK, motif, penjahit, pemeriksa, atau status..."
        ariaLabel="Cari log sampling QC In-Process"
        shownCount={filteredRows.length}
        totalCount={rows.length}
        unitLabel="Sampel"
      />

      {rows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada catatan sampling QC In-Process."
            description="Dokumentasikan hasil uji petik kualitas selama proses jahit untuk pengendalian mutu di meja produksi."
          />
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Tidak ada log sampling QC yang cocok."
            description="Ubah atau bersihkan kata kunci pencarian log sampling QC In-Process."
          />
        </div>
      ) : (
        <>
          <div
            className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label="Riwayat sampling QC In-Process"
          >
            <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
              {visibleRows.map(({ entry, spk, mdl, mtf, wrk, motifStack }) => (
                <div key={entry.id} className="min-w-0 space-y-2 p-4 text-xs md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <EntityThumbnail
                      src={mdl?.samplePhotoUrl ?? mtf?.photoUrl}
                      fallbackSrc={mtf?.photoUrl}
                      alt={mdl?.modelName ?? mtf?.motifName ?? spk?.spkCode ?? entry.spkMotifId}
                      secondarySrc={mdl?.samplePhotoUrl ? mtf?.photoUrl : undefined}
                      secondaryAlt={mtf?.motifName}
                      secondaryItems={motifStack}
                      fallbackCode={mdl?.modelCode ?? mtf?.motifCode}
                      size="sm"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge label={spk?.spkCode ?? entry.spkId} tone="navy" size="sm" mono />
                        <OverflowMarqueeText
                          text={mtf ? `${mtf.motifName} (${mtf.colorVariant})` : entry.spkMotifId}
                          className="font-semibold text-[#14171A]"
                        />
                      </div>
                      <div className="text-[#334155]">
                        {wrk ? `${wrk.fullName} (${wrk.mandorGroup})` : 'Tanpa tautan penjahit'}
                      </div>
                    </div>
                  </div>
                  <LogTimestampGrid iso={entry.inspectedAt} />
                  <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                    <span className="font-bold text-[#14171A]">{entry.sampledPcs} Pcs</span>
                    <StatusBadge label={`${entry.passedPcs} OK`} tone="success" size="sm" />
                    <StatusBadge
                      label={`${entry.defectPcs} Temuan`}
                      tone={entry.defectPcs > 0 ? 'danger' : 'neutral'}
                      size="sm"
                    />
                  </div>
                  <div className="text-[#14171A]">
                    <span className="font-semibold">{entry.actionNote}</span>
                    {entry.notes ? <span className="text-[#334155]"> • {entry.notes}</span> : null}
                  </div>
                  <div className="text-[#334155]">Petugas: {entry.loggedByName}</div>
                </div>
              ))}
            </div>

            <div className="hidden lg:block">
              <table className="w-full border-collapse text-left alora-type-table tabular-nums">
                <thead className="sticky top-0 z-10 bg-alora-navy">
                  <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                    <th scope="col" className="px-4 py-2.5">Tanggal</th>
                    <th scope="col" className="px-4 py-2.5">Waktu</th>
                    <th scope="col" className="px-4 py-2.5">SPK &amp; Motif</th>
                    <th scope="col" className="px-4 py-2.5">Penjahit / Garapan</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Diperiksa</th>
                    <th scope="col" className="px-4 py-2.5">Lolos / Temuan</th>
                    <th scope="col" className="px-4 py-2.5">Tindak Lanjut &amp; Catatan</th>
                    <th scope="col" className="px-4 py-2.5">Petugas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-alora-border">
                  {visibleRows.map(({ entry, spk, mdl, mtf, sa, wrk, motifStack }) => (
                    <tr key={entry.id} className="hover:bg-alora-linen">
                      <LogTimestampCells iso={entry.inspectedAt} className="px-4 py-2.5" />
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <EntityThumbnail
                            src={mdl?.samplePhotoUrl ?? mtf?.photoUrl}
                            fallbackSrc={mtf?.photoUrl}
                            alt={mdl?.modelName ?? mtf?.motifName ?? spk?.spkCode ?? entry.spkMotifId}
                            secondarySrc={mdl?.samplePhotoUrl ? mtf?.photoUrl : undefined}
                            secondaryAlt={mtf?.motifName}
                            secondaryItems={motifStack}
                            fallbackCode={mdl?.modelCode ?? mtf?.motifCode}
                            size="md"
                          />
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge label={spk?.spkCode ?? entry.spkId} tone="navy" size="sm" mono />
                              {mdl?.modelName ? (
                                <span className="font-semibold text-[#14171A]">{mdl.modelName}</span>
                              ) : null}
                            </div>
                            <div className="text-xs text-[#334155]">
                              {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : entry.spkMotifId}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        {wrk ? (
                          <div>
                            <div className="font-semibold text-[#14171A]">{wrk.fullName}</div>
                            <div className="text-xs text-[#334155]">
                              {wrk.mandorGroup}
                              {sa
                                ? ` • Garapan ${Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs)} Pcs`
                                : ''}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[#334155]">Tanpa tautan penjahit</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-[#14171A]">
                        {entry.sampledPcs} Pcs
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge label={`${entry.passedPcs} OK`} tone="success" size="sm" />
                          <StatusBadge
                            label={`${entry.defectPcs} Temuan`}
                            tone={entry.defectPcs > 0 ? 'danger' : 'neutral'}
                            size="sm"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-[#14171A]">{entry.actionNote}</div>
                        {entry.notes ? (
                          <div className="text-xs text-[#334155]">{entry.notes}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-2.5 text-[#14171A]">{entry.loggedByName}</td>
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
            unitLabel="Sampel"
            onLoadMore={() => dispatchList({ type: 'load_more' })}
          />
        </>
      )}

      <QcInProcessFormModal
        open={modalOpen || Boolean(quickSampleAssignment)}
        initialAssignment={quickSampleAssignment}
        spks={spks}
        spkMotifs={spkMotifs}
        models={models}
        fabricMotifs={fabricMotifs}
        workers={workers}
        sewingAssignments={sewingAssignments}
        onRecordQcInProcessLog={onRecordQcInProcessLog}
        onFeedback={onFeedback}
        afterServerConfirm={afterServerConfirm}
        onClose={() => {
          setModalOpen(false);
          onCloseQuickSample?.();
        }}
      />
    </div>
  );
};
