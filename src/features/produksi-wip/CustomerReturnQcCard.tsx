import React, { useMemo, useReducer, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type {
  ActionResult,
  CustomerReturn,
  FabricMotif,
  FinishedGoodsBatch,
  GarmentGrade,
  MasterModel,
  ProductionSpk,
  SpkMotifItem,
} from '../../types';
import { formatDateWib } from '../../utils/formatters';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import {
  buildSpkMotifSwatchStack,
  ConfirmDialog,
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  StatusBadge,
} from '../../components/shared';
import {
  PRODUKSI_LIST_PAGE_STEP,
  createProduksiListState,
  matchesProduksiSearch,
  reduceProduksiListState,
} from './produksiListHelpers';

export interface CustomerReturnQcCardProps {
  canWrite: boolean;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  customerReturns: CustomerReturn[];
  fgBatches: FinishedGoodsBatch[];
  initialQuery?: string;
  onResolveCustomerReturnQc: (params: {
    returnId: string;
    finalGrade: GarmentGrade;
  }) => ActionResult;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: AfterServerConfirmFn;
}

export const CustomerReturnQcCard: React.FC<CustomerReturnQcCardProps> = ({
  canWrite,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  customerReturns,
  fgBatches,
  initialQuery = '',
  onResolveCustomerReturnQc,
  onFeedback,
  afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const [pendingDecision, setPendingDecision] = useState<{
    ret: CustomerReturn;
    finalGrade: GarmentGrade;
  } | null>(null);
  const [listState, dispatchList] = useReducer(
    reduceProduksiListState,
    initialQuery,
    createProduksiListState,
  );

  const pendingCount = useMemo(
    () => customerReturns.filter((r) => r.status === 'pending_qc').length,
    [customerReturns],
  );

  const filteredReturns = useMemo(
    () =>
      customerReturns.filter((cr) => {
        const batch = fgBatches.find((b) => b.id === cr.batchId);
        const spk = spks.find((s) => s.id === cr.spkId);
        const mdl = spk ? models.find((m) => m.id === spk.modelId) : undefined;
        const sm = spkMotifs.find((m) => m.id === cr.spkMotifId);
        const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
        const statusText =
          cr.status === 'pending_qc'
            ? 'Menunggu QC pending_qc'
            : `Restock Grade ${cr.finalGrade ?? cr.originalGrade} restocked`;
        return matchesProduksiSearch(listState.query, [
          batch?.batchQr,
          cr.batchId,
          spk?.spkCode,
          mdl?.modelCode,
          mdl?.modelName,
          mtf?.motifCode,
          mtf?.motifName,
          mtf?.colorVariant,
          cr.outboundId,
          cr.reason,
          statusText,
        ]);
      }),
    [customerReturns, fgBatches, spks, models, spkMotifs, fabricMotifs, listState.query],
  );

  const visibleReturns = useMemo(
    () => filteredReturns.slice(0, listState.visibleLimit),
    [filteredReturns, listState.visibleLimit],
  );

  const handleConfirm = () => {
    if (!pendingDecision) return;
    const { ret, finalGrade } = pendingDecision;
    runConfirmedMutation({
      mutate: () => onResolveCustomerReturnQc({ returnId: ret.id, finalGrade }),
      onConfirmed: (res) => {
        setPendingDecision(null);
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => {
        onFeedback({ ok: false, text: msg });
      },
    });
  };

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <div className="flex items-center gap-2">
          <RotateCcw className="h-4 w-4 text-alora-navy" />
          <h3 className="alora-type-subheading">Antrean QC Retur Pelanggan</h3>
        </div>
        {pendingCount > 0 && (
          <span className="rounded-full bg-alora-warning px-2.5 py-0.5 text-xs font-bold tabular-nums text-white">
            {pendingCount} Menunggu
          </span>
        )}
      </div>

      <ListSearchBar
        value={listState.query}
        onChange={(query) => dispatchList({ type: 'query', query })}
        placeholder="Cari kode batch, motif, pelanggan, alasan, atau status..."
        ariaLabel="Cari retur pelanggan"
        shownCount={filteredReturns.length}
        totalCount={customerReturns.length}
        unitLabel="Retur"
      />

      {customerReturns.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada antrean retur pelanggan."
            description="Paket retur dari Gudang Barang Jadi yang menunggu pemeriksaan QC akan muncul di sini."
          />
        </div>
      ) : filteredReturns.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Tidak ada retur pelanggan yang cocok."
            description="Ubah atau bersihkan kata kunci pencarian retur pelanggan."
          />
        </div>
      ) : (
        <>
          <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
            <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
              {visibleReturns.map((cr) => {
                const batch = fgBatches.find((b) => b.id === cr.batchId);
                const spk = spks.find((s) => s.id === cr.spkId);
                const mdl = spk ? models.find((m) => m.id === spk.modelId) : undefined;
                const sm = spkMotifs.find((m) => m.id === cr.spkMotifId);
                const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
                const motifStack = mdl
                  ? buildSpkMotifSwatchStack({
                      spkId: cr.spkId,
                      spkMotifs,
                      fabricMotifs,
                      activeSpkMotifId: cr.spkMotifId,
                    })
                  : undefined;
                return (
                  <div key={cr.id} className="min-w-0 space-y-2.5 p-4 text-xs md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <EntityThumbnail
                          src={mdl?.samplePhotoUrl}
                          alt={mdl?.modelName ?? cr.spkId}
                          secondarySrc={mtf?.photoUrl}
                          secondaryAlt={mtf?.motifName}
                          secondaryItems={motifStack}
                          fallbackCode={mdl?.modelCode}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-alora-navy">
                            {batch?.batchQr ?? cr.batchId} ({spk?.spkCode})
                          </div>
                          <div className="font-semibold text-[#14171A]">
                            {mdl?.modelName ?? cr.spkId}
                          </div>
                          {mtf ? (
                            <div className="text-xs text-[#334155]">
                              {mtf.motifName} ({mtf.colorVariant})
                            </div>
                          ) : null}
                        </div>
                      </div>
                      <span className="shrink-0 font-bold tabular-nums text-[#14171A]">
                        {cr.qtyPcs} Pcs
                      </span>
                    </div>
                    <div className="text-[#334155]">{cr.reason}</div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {cr.status === 'pending_qc' ? (
                        <StatusBadge label="Menunggu QC" tone="warning" />
                      ) : (
                        <StatusBadge
                          label={`Restock Grade ${cr.finalGrade ?? cr.originalGrade}`}
                          tone="success"
                        />
                      )}
                      {canWrite && cr.status === 'pending_qc' && (
                        <div className="alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
                          {cr.originalGrade !== 'B' && (
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => { clearSubmitError(); setPendingDecision({ ret: cr, finalGrade: 'A' }); }}
                              className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-success px-2 py-1.5 text-[0.6875rem] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-55 sm:min-h-10 sm:px-3 sm:text-xs"
                            >
                              Grade A
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => { clearSubmitError(); setPendingDecision({ ret: cr, finalGrade: 'B' }); }}
                            className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-danger-border bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-danger disabled:cursor-not-allowed disabled:opacity-55 sm:min-h-10 sm:px-3 sm:text-xs"
                          >
                            {cr.originalGrade === 'B' ? 'Tetap Grade B' : 'Grade B'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden lg:block">
              <table className="w-full border-collapse text-left alora-type-table">
                <thead className="sticky top-0 z-10 bg-alora-navy">
                  <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                    <th className="px-4 py-2.5">Tanggal</th>
                    <th className="px-4 py-2.5">Batch &amp; SPK</th>
                    <th className="px-4 py-2.5">Alasan</th>
                    <th className="px-4 py-2.5 text-right">Qty</th>
                    <th className="px-4 py-2.5">Grade Awal</th>
                    <th className="px-4 py-2.5">Status</th>
                    {canWrite && <th className="px-4 py-2.5 text-right">Keputusan QC</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-alora-border">
                  {visibleReturns.map((cr) => {
                    const batch = fgBatches.find((b) => b.id === cr.batchId);
                    const spk = spks.find((s) => s.id === cr.spkId);
                    const mdl = spk ? models.find((m) => m.id === spk.modelId) : undefined;
                    const sm = spkMotifs.find((m) => m.id === cr.spkMotifId);
                    const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
                    const motifStack = mdl
                      ? buildSpkMotifSwatchStack({
                          spkId: cr.spkId,
                          spkMotifs,
                          fabricMotifs,
                          activeSpkMotifId: cr.spkMotifId,
                        })
                      : undefined;
                    return (
                      <tr key={cr.id} className="hover:bg-alora-linen">
                        <td className="px-4 py-2.5 tabular-nums text-[#334155]">
                          {formatDateWib(cr.returnedAt)}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <EntityThumbnail
                              src={mdl?.samplePhotoUrl}
                              alt={mdl?.modelName ?? cr.spkId}
                              secondarySrc={mtf?.photoUrl}
                              secondaryAlt={mtf?.motifName}
                              secondaryItems={motifStack}
                              fallbackCode={mdl?.modelCode}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-mono text-xs font-semibold text-[#14171A]">
                                {batch?.batchQr ?? cr.batchId}{' '}
                                <span className="text-[#334155]">({spk?.spkCode})</span>
                              </div>
                              <div className="text-xs text-[#334155]">
                                {mdl?.modelName ?? cr.spkId}
                                {mtf ? ` • ${mtf.motifName}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-[#14171A]">{cr.reason}</td>
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[#14171A]">
                          {cr.qtyPcs} Pcs
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge label={`Grade ${cr.originalGrade}`} tone="navy" />
                        </td>
                        <td className="px-4 py-2.5">
                          {cr.status === 'pending_qc' ? (
                            <StatusBadge label="Menunggu QC" tone="warning" />
                          ) : (
                            <StatusBadge
                              label={`Restock Grade ${cr.finalGrade ?? cr.originalGrade}`}
                              tone="success"
                            />
                          )}
                        </td>
                        {canWrite && (
                          <td className="px-4 py-2.5 text-right">
                            {cr.status === 'pending_qc' ? (
                              <div className="inline-flex items-center gap-1.5">
                                {cr.originalGrade !== 'B' && (
                                  <button
                                    type="button"
                                    disabled={isSubmitting}
                                    onClick={() => { clearSubmitError(); setPendingDecision({ ret: cr, finalGrade: 'A' }); }}
                                    className="min-h-10 rounded-lg bg-alora-success px-2.5 py-1 text-xs font-semibold text-white hover:bg-alora-success-hover disabled:cursor-not-allowed disabled:opacity-55"
                                  >
                                    Layak Grade A
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() => { clearSubmitError(); setPendingDecision({ ret: cr, finalGrade: 'B' }); }}
                                  className="min-h-10 rounded-lg border border-alora-danger-border bg-white px-2.5 py-1 text-xs font-semibold text-alora-danger hover:bg-alora-danger-soft disabled:cursor-not-allowed disabled:opacity-55"
                                >
                                  {cr.originalGrade === 'B' ? 'Tetap Grade B' : 'Turun Grade B'}
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-[#526071]">Selesai</span>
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
            shownCount={visibleReturns.length}
            totalCount={filteredReturns.length}
            step={PRODUKSI_LIST_PAGE_STEP}
            unitLabel="Retur"
            onLoadMore={() => dispatchList({ type: 'load_more' })}
          />
        </>
      )}

      <ConfirmDialog
        open={Boolean(pendingDecision)}
        title="Konfirmasi QC Retur Pelanggan"
        description="Barang retur dikembalikan ke stok Gudang Jadi sesuai grade pemeriksaan."
        details={
          pendingDecision
            ? [
                { label: 'Jumlah Retur', value: `${pendingDecision.ret.qtyPcs} Pcs` },
                { label: 'Grade Akhir', value: `Grade ${pendingDecision.finalGrade}` },
              ]
            : []
        }
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onConfirm={handleConfirm}
        onCancel={() => {
          if (isSubmitting) return;
          clearSubmitError();
          setPendingDecision(null);
        }}
      />
    </div>
  );
};
