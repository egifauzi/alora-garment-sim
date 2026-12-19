import React, { useMemo, useReducer } from 'react';
import type {
  ButtoningAssignment,
  FabricMotif,
  MasterModel,
  PieceRateLedgerRow,
  ProductionSpk,
  QcInspection,
  SpkMotifItem,
  Worker,
} from '../../types';
import { computeButtoningBatchFifoStatuses } from '../../domain/buttoningFifoEngine';
import {
  buildSpkMotifSwatchStack,
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  OverflowMarqueeText,
  StatusBadge,
} from '../../components/shared';
import {
  PRODUKSI_LIST_PAGE_STEP,
  createProduksiListState,
  matchesProduksiSearch,
  reduceProduksiListState,
} from './produksiListHelpers';

export interface ButtoningTrackingTableProps {
  canWrite?: boolean;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models?: MasterModel[];
  fabricMotifs: FabricMotif[];
  workers: Worker[];
  buttoningAssignments: ButtoningAssignment[];
  qcInspections: QcInspection[];
  pieceRateLedger?: PieceRateLedgerRow[];
  initialQuery?: string;
}

export const ButtoningTrackingTable: React.FC<ButtoningTrackingTableProps> = ({
  canWrite = false,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  workers,
  buttoningAssignments,
  qcInspections,
  pieceRateLedger,
  initialQuery = '',
}) => {
  const [listState, dispatchList] = useReducer(
    reduceProduksiListState,
    initialQuery,
    createProduksiListState,
  );

  const fifoStatuses = useMemo(
    () =>
      computeButtoningBatchFifoStatuses({
        buttoningAssignments,
        qcInspections,
        pieceRateLedger,
      }),
    [buttoningAssignments, qcInspections, pieceRateLedger],
  );

  const filteredButtoning = useMemo(
    () =>
      buttoningAssignments.filter((ba) => {
        const spk = spks.find((s) => s.id === ba.spkId);
        const mdl = spk && models ? models.find((m) => m.id === spk.modelId) : undefined;
        const sm = spkMotifs.find((m) => m.id === ba.spkMotifId);
        const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
        const opLubang = workers.find((w) => w.id === ba.lubangWorkerId);
        const opPasang = workers.find((w) => w.id === ba.pasangWorkerId);
        const modeText = ba.mode === 'combined' ? '1 Op Gabungan combined' : '2 Op Split split';
        return matchesProduksiSearch(listState.query, [
          spk?.spkCode,
          mdl?.modelCode,
          mdl?.modelName,
          mtf?.motifCode,
          mtf?.motifName,
          mtf?.colorVariant,
          opLubang?.workerCode,
          opLubang?.fullName,
          opPasang?.workerCode,
          opPasang?.fullName,
          modeText,
          fifoStatuses.get(ba.id)?.statusLabel,
        ]);
      }),
    [buttoningAssignments, spks, models, spkMotifs, fabricMotifs, workers, fifoStatuses, listState.query],
  );

  const visibleButtoning = useMemo(
    () => filteredButtoning.slice(0, listState.visibleLimit),
    [filteredButtoning, listState.visibleLimit],
  );

  return (
    <div
      id="alora-buttoning-tracking"
      tabIndex={-1}
      className="scroll-mt-28 rounded-2xl border border-alora-border bg-white shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-alora-navy"
    >
      <div className="rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <h3 className="alora-type-subheading">
          Riwayat Proses Kancing ({buttoningAssignments.length})
        </h3>
      </div>

      <ListSearchBar
        value={listState.query}
        onChange={(query) => dispatchList({ type: 'query', query })}
        placeholder="Cari SPK, model, motif, pekerja lubang/pasang, atau mode..."
        ariaLabel="Cari riwayat proses kancing"
        shownCount={filteredButtoning.length}
        totalCount={buttoningAssignments.length}
        unitLabel="Riwayat"
      />

      {buttoningAssignments.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada pencatatan Proses Kancing."
            description={
              canWrite
                ? 'Catat pekerjaan lubang dan pasang kancing pada panel Proses Kancing di atas.'
                : 'Belum ada riwayat pekerjaan lubang dan pasang kancing yang tercatat.'
            }
          />
        </div>
      ) : filteredButtoning.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Tidak ada riwayat proses kancing yang cocok."
            description="Ubah atau bersihkan kata kunci pencarian riwayat Proses Kancing."
          />
        </div>
      ) : (
        <>
          <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
            <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
              {visibleButtoning.map((ba) => {
                const spk = spks.find((s) => s.id === ba.spkId);
                const mdl = spk && models ? models.find((m) => m.id === spk.modelId) : undefined;
                const sm = spkMotifs.find((m) => m.id === ba.spkMotifId);
                const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
                const motifStack = mdl
                  ? buildSpkMotifSwatchStack({
                      spkId: ba.spkId,
                      spkMotifs,
                      fabricMotifs,
                      activeSpkMotifId: ba.spkMotifId,
                    })
                  : undefined;
                const opLubang = workers.find((w) => w.id === ba.lubangWorkerId);
                const opPasang = workers.find((w) => w.id === ba.pasangWorkerId);
                const fifoStatus = fifoStatuses.get(ba.id);

                return (
                  <div key={ba.id} className="min-w-0 space-y-1.5 p-4 text-xs md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <EntityThumbnail
                          src={mdl ? mdl.samplePhotoUrl : mtf?.photoUrl}
                          alt={mdl?.modelName ?? mtf?.motifName ?? spk?.spkCode ?? ''}
                          secondarySrc={mdl ? mtf?.photoUrl : undefined}
                          secondaryAlt={mdl ? mtf?.motifName : undefined}
                          secondaryItems={motifStack}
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
                          {mdl ? (
                            <OverflowMarqueeText text={mdl.modelName} className="text-xs font-medium text-[#14171A]" />
                          ) : null}
                        </div>
                      </div>
                      <StatusBadge
                        label={fifoStatus?.statusLabel ?? `Menunggu QC: ${ba.qtyPcs} Pcs`}
                        tone={fifoStatus?.statusTone ?? 'warning'}
                      />
                    </div>
                    <div className="text-[#334155]">
                      {ba.mode === 'combined'
                        ? opLubang?.fullName
                        : `Lubang: ${opLubang?.fullName} • Pasang: ${opPasang?.fullName}`}
                    </div>
                    <div className="font-bold tabular-nums text-[#14171A]">
                      {ba.qtyPcs} Pcs • {ba.qtyPcs * ba.titikKancing} Titik
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden lg:block">
              <table className="w-full border-collapse text-left alora-type-table">
                <thead className="sticky top-0 z-10 bg-alora-navy">
                  <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                    <th className="px-4 py-2.5">SPK &amp; Motif</th>
                    <th className="px-4 py-2.5">Skema Operator</th>
                    <th className="px-4 py-2.5">Operator</th>
                    <th className="px-4 py-2.5 text-right">Qty</th>
                    <th className="px-4 py-2.5 text-right">Total Titik</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-alora-border">
                  {visibleButtoning.map((ba) => {
                    const spk = spks.find((s) => s.id === ba.spkId);
                    const mdl = spk && models ? models.find((m) => m.id === spk.modelId) : undefined;
                    const sm = spkMotifs.find((m) => m.id === ba.spkMotifId);
                    const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
                    const motifStack = mdl
                      ? buildSpkMotifSwatchStack({
                          spkId: ba.spkId,
                          spkMotifs,
                          fabricMotifs,
                          activeSpkMotifId: ba.spkMotifId,
                        })
                      : undefined;
                    const opLubang = workers.find((w) => w.id === ba.lubangWorkerId);
                    const opPasang = workers.find((w) => w.id === ba.pasangWorkerId);
                    const fifoStatus = fifoStatuses.get(ba.id);

                    return (
                      <tr key={ba.id} className="hover:bg-alora-linen">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <EntityThumbnail
                              src={mdl ? mdl.samplePhotoUrl : mtf?.photoUrl}
                              alt={mdl?.modelName ?? mtf?.motifName ?? spk?.spkCode ?? ''}
                              secondarySrc={mdl ? mtf?.photoUrl : undefined}
                              secondaryAlt={mdl ? mtf?.motifName : undefined}
                              secondaryItems={motifStack}
                              fallbackCode={mdl?.modelCode ?? mtf?.motifCode}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div>
                                <span className="font-mono text-xs font-bold text-alora-navy">
                                  {spk?.spkCode}
                                </span>{' '}
                                <span className="text-[#14171A]">{mtf?.motifName}</span>
                              </div>
                              {mdl ? (
                                <div className="text-xs text-[#334155]">{mdl.modelName}</div>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge
                            label={ba.mode === 'combined' ? '1 Op Gabungan' : '2 Op Split'}
                            tone={ba.mode === 'combined' ? 'navy' : 'gold'}
                          />
                        </td>
                        <td className="px-4 py-2.5 text-[#14171A]">
                          {ba.mode === 'combined'
                            ? opLubang?.fullName ?? ba.lubangWorkerId
                            : `Lubang: ${opLubang?.fullName ?? '-'} • Pasang: ${opPasang?.fullName ?? '-'}`}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#14171A]">
                          {ba.qtyPcs} Pcs
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums text-alora-navy">
                          {ba.qtyPcs * ba.titikKancing} Titik
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge
                            label={fifoStatus?.statusLabel ?? `Menunggu QC: ${ba.qtyPcs} Pcs`}
                            tone={fifoStatus?.statusTone ?? 'warning'}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <ListLoadMoreBar
            shownCount={visibleButtoning.length}
            totalCount={filteredButtoning.length}
            step={PRODUKSI_LIST_PAGE_STEP}
            unitLabel="Riwayat"
            onLoadMore={() => dispatchList({ type: 'load_more' })}
          />
        </>
      )}
    </div>
  );
};
