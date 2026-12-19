import React, { useMemo, useReducer } from 'react';
import {
  GRADE_B_REASON_LABELS,
  type FabricMotif,
  type MasterModel,
  type ProductionSpk,
  type QcInspection,
  type SewingAssignment,
  type SpkMotifItem,
  type Worker,
} from '../../types';
import {
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  LogTimestampCells,
  LogTimestampGrid,
  OverflowMarqueeText,
  StatusBadge,
  buildSpkMotifSwatchStack,
} from '../../components/shared';
import { formatQcGradeBBreakdownLabel } from '../../domain/qcGradeBHelper';
import { formatQty } from '../../utils/formatters';
import {
  PRODUKSI_LIST_PAGE_STEP,
  createProduksiListState,
  matchesProduksiSearch,
  reduceProduksiListState,
} from './produksiListHelpers';
import { QcEvidenceThumbnails } from './QcEvidenceThumbnails';

export interface QcInspectionHistoryTableProps {
  qcInspections: QcInspection[];
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models?: MasterModel[];
  fabricMotifs: FabricMotif[];
  sewingAssignments: SewingAssignment[];
  workers: Worker[];
  initialQuery?: string;
}

export const QcInspectionHistoryTable: React.FC<QcInspectionHistoryTableProps> = ({
  qcInspections,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  sewingAssignments,
  workers,
  initialQuery = '',
}) => {
  const [listState, dispatchList] = useReducer(
    reduceProduksiListState,
    initialQuery,
    createProduksiListState,
  );

  const filteredInspections = useMemo(
    () =>
      qcInspections
        .map((q, idx) => ({ q, idx }))
        .filter(({ q }) => {
          const spk = spks.find((s) => s.id === q.spkId);
          const mdl = spk && models ? models.find((m) => m.id === spk.modelId) : undefined;
          const sm = spkMotifs.find((m) => m.id === q.spkMotifId);
          const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
          const sa = sewingAssignments.find((s) => s.id === q.sewingAssignmentId);
          const wrk = sa ? workers.find((w) => w.id === sa.workerId) : undefined;
          return matchesProduksiSearch(listState.query, [
            spk?.spkCode,
            mdl?.modelCode,
            mdl?.modelName,
            spk?.modelId,
            mtf?.motifCode,
            mtf?.motifName,
            mtf?.colorVariant,
            wrk?.workerCode,
            wrk?.fullName,
            formatQcGradeBBreakdownLabel(q) ?? undefined,
            q.gradeBReason ? GRADE_B_REASON_LABELS[q.gradeBReason] : undefined,
            q.gradeBReasonNote,
            q.rejectReasonNote,
            q.notes,
          ]);
        })
        .sort((a, b) => {
          const tA = new Date(a.q.inspectedAt).getTime();
          const tB = new Date(b.q.inspectedAt).getTime();
          const validA = Number.isFinite(tA) ? tA : 0;
          const validB = Number.isFinite(tB) ? tB : 0;
          if (validB !== validA) return validB - validA;
          return b.idx - a.idx;
        })
        .map(({ q }) => q),
    [qcInspections, spks, models, spkMotifs, fabricMotifs, sewingAssignments, workers, listState.query],
  );

  const visibleInspections = useMemo(
    () => filteredInspections.slice(0, listState.visibleLimit),
    [filteredInspections, listState.visibleLimit],
  );

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <h3 className="alora-type-subheading">
          Riwayat Pemeriksaan QC ({qcInspections.length})
        </h3>
      </div>

      <ListSearchBar
        value={listState.query}
        onChange={(query) => dispatchList({ type: 'query', query })}
        placeholder="Cari SPK, model, motif, penjahit, atau catatan..."
        ariaLabel="Cari riwayat pemeriksaan QC"
        shownCount={filteredInspections.length}
        totalCount={qcInspections.length}
        unitLabel="Log"
      />

      {qcInspections.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada riwayat pemeriksaan QC."
            description="Hasil sortir Grade A, Rework, dan Grade B akan tercatat di riwayat ini."
          />
        </div>
      ) : filteredInspections.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Tidak ada riwayat pemeriksaan QC yang cocok."
            description="Ubah atau bersihkan kata kunci pencarian riwayat pemeriksaan QC."
          />
        </div>
      ) : (
        <>
          <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
            <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
              {visibleInspections.map((q) => {
                const spk = spks.find((s) => s.id === q.spkId);
                const mdl = spk ? models?.find((m) => m.id === spk.modelId) : undefined;
                const sm = spkMotifs.find((m) => m.id === q.spkMotifId);
                const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
                const spkStack = spk
                  ? buildSpkMotifSwatchStack({ spkId: spk.id, spkMotifs, fabricMotifs, activeSpkMotifId: q.spkMotifId })
                  : undefined;
                const sa = sewingAssignments.find((s) => s.id === q.sewingAssignmentId);
                const wrk = sa ? workers.find((w) => w.id === sa.workerId) : undefined;
                const gradeBLabel = formatQcGradeBBreakdownLabel(q);
                return (
                  <div key={q.id} className="min-w-0 space-y-2 p-4 text-xs md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <EntityThumbnail
                        src={mdl?.samplePhotoUrl ?? mtf?.photoUrl}
                        fallbackSrc={mtf?.photoUrl}
                        secondaryItems={mdl ? spkStack : undefined}
                        alt={mdl?.modelName ?? mtf?.motifName ?? spk?.spkCode ?? ''}
                        fallbackCode={mdl?.modelCode ?? mtf?.motifCode}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <OverflowMarqueeText
                          text={`${spk?.spkCode ?? ''} — ${mtf?.motifName ?? ''}`}
                          className="font-semibold text-[#14171A]"
                        >
                          <span className="font-mono font-bold text-alora-navy">
                            {spk?.spkCode}
                          </span>{' '}
                          — {mtf?.motifName}
                        </OverflowMarqueeText>
                        <div className="font-medium text-[#14171A]">
                          {wrk?.fullName ?? '-'}
                        </div>
                      </div>
                    </div>
                    <LogTimestampGrid iso={q.inspectedAt} />
                    <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                      <span className="font-bold text-alora-success">
                        Grade A: {q.passedGradeAPcs}
                      </span>
                      <span className="text-alora-warning-ink">
                        • Jahit Ulang: {q.reworkSeamPcs + q.reworkPanelPcs}
                      </span>
                      <span className="font-bold text-alora-danger">
                        • Grade B: {q.gradeBKainPcs + q.gradeBJahitPcs}
                      </span>
                      {(q.rejectTailorPcs ?? 0) > 0 && (
                        <StatusBadge label={`Reject: ${q.rejectTailorPcs} Pcs`} tone="danger" size="sm" />
                      )}
                    </div>
                    {gradeBLabel && (
                      <div className="text-xs text-[#334155]">
                        Alasan Grade B: <strong className="text-[#14171A]">{gradeBLabel}</strong>
                        {q.gradeBReasonNote ? ` — ${q.gradeBReasonNote}` : ''}
                      </div>
                    )}
                    {(q.rejectTailorPcs ?? 0) > 0 && q.rejectReasonNote && (
                      <div className="text-xs text-alora-danger-ink">
                        Catatan Reject: {q.rejectReasonNote}
                      </div>
                    )}
                    <QcEvidenceThumbnails photos={q.evidencePhotos} title={`Foto Bukti QC ${spk?.spkCode ?? ''}`.trim()} />
                  </div>
                );
              })}
            </div>

            <div className="hidden lg:block lg:overflow-x-auto">
              <table className="w-full border-collapse text-left alora-type-table">
                <thead className="sticky top-0 z-10 bg-alora-navy">
                  <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                    <th className="px-2.5 xl:px-4 py-2.5">Tanggal</th>
                    <th className="px-2.5 xl:px-4 py-2.5">Waktu</th>
                    <th className="px-2.5 xl:px-4 py-2.5">SPK &amp; Motif</th>
                    <th className="px-2.5 xl:px-4 py-2.5">Penjahit</th>
                    <th className="px-2.5 xl:px-4 py-2.5 text-right">Grade A</th>
                    <th className="px-2.5 xl:px-4 py-2.5 text-right">Rework (Tanpa / Pakai Kain Permak)</th>
                    <th className="px-2.5 xl:px-4 py-2.5 text-right">Grade B (Kain / Jahit)</th>
                    <th className="px-2.5 xl:px-4 py-2.5 text-right">Reject</th>
                    <th className="px-2.5 xl:px-4 py-2.5">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-alora-border">
                  {visibleInspections.map((q) => {
                    const spk = spks.find((s) => s.id === q.spkId);
                    const mdl = spk ? models?.find((m) => m.id === spk.modelId) : undefined;
                    const sm = spkMotifs.find((m) => m.id === q.spkMotifId);
                    const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
                    const spkStack = spk
                      ? buildSpkMotifSwatchStack({ spkId: spk.id, spkMotifs, fabricMotifs, activeSpkMotifId: q.spkMotifId })
                      : undefined;
                    const sa = sewingAssignments.find((s) => s.id === q.sewingAssignmentId);
                    const wrk = sa ? workers.find((w) => w.id === sa.workerId) : undefined;
                    const rejectPcs = q.rejectTailorPcs ?? 0;
                    const gradeBLabel = formatQcGradeBBreakdownLabel(q);

                    return (
                      <tr key={q.id} className="hover:bg-alora-linen">
                        <LogTimestampCells iso={q.inspectedAt} className="px-2.5 xl:px-4 py-2.5" />
                        <td className="px-2.5 xl:px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <EntityThumbnail
                              src={mdl?.samplePhotoUrl ?? mtf?.photoUrl}
                              fallbackSrc={mtf?.photoUrl}
                              secondaryItems={mdl ? spkStack : undefined}
                              alt={mdl?.modelName ?? mtf?.motifName ?? spk?.spkCode ?? ''}
                              fallbackCode={mdl?.modelCode ?? mtf?.motifCode}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <span className="font-mono text-xs font-semibold text-alora-navy">
                                {spk?.spkCode}
                              </span>{' '}
                              <span className="text-[#14171A]">{mtf?.motifName}</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-2.5 xl:px-4 py-2.5 text-[#14171A]">{wrk?.fullName ?? '-'}</td>
                        <td className="px-2.5 xl:px-4 py-2.5 text-right font-bold tabular-nums text-alora-success">
                          {q.passedGradeAPcs}
                        </td>
                        <td className="px-2.5 xl:px-4 py-2.5 text-right tabular-nums text-alora-warning-ink">
                          {q.reworkSeamPcs} / {q.reworkPanelPcs}{' '}
                          {q.permakMetersUsed > 0 ? `(${formatQty(q.permakMetersUsed, 'm')})` : ''}
                        </td>
                        <td className="px-2.5 xl:px-4 py-2.5 text-right tabular-nums">
                          <div className="font-semibold text-alora-danger">
                            {q.gradeBKainPcs} / {q.gradeBJahitPcs}
                          </div>
                          {gradeBLabel && (
                            <div className="mt-0.5 text-xs font-medium text-[#334155]">
                              {gradeBLabel}
                              {q.gradeBReasonNote ? ` — ${q.gradeBReasonNote}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 xl:px-4 py-2.5 text-right tabular-nums">
                          {rejectPcs > 0 ? (
                            <div className="inline-flex flex-col items-end gap-0.5">
                              <StatusBadge label={`Reject ${rejectPcs} Pcs`} tone="danger" size="sm" />
                              {q.rejectReasonNote && (
                                <span className="text-xs text-alora-danger-ink">
                                  {q.rejectReasonNote}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[#526071]">—</span>
                          )}
                        </td>
                        <td className="px-2.5 xl:px-4 py-2.5 text-[#334155]">
                          <div>{q.notes || '—'}</div>
                          <QcEvidenceThumbnails photos={q.evidencePhotos} title={`Foto Bukti QC ${spk?.spkCode ?? ''}`.trim()} className="mt-1" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <ListLoadMoreBar
            shownCount={visibleInspections.length}
            totalCount={filteredInspections.length}
            step={PRODUKSI_LIST_PAGE_STEP}
            unitLabel="Log"
            onLoadMore={() => dispatchList({ type: 'load_more' })}
          />
        </>
      )}
    </div>
  );
};
