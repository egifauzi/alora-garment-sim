import React, { useEffect, useMemo, useState } from 'react';
import {
  ConfirmDialog,
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  LogTimestampCells,
  LogTimestampGrid,
  StatusBadge,
  buildSpkMotifSwatchStack,
} from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useAloraStore } from '../../store/useAloraStore';
import { formatQty } from '../../utils/formatters';
import { FgCustomerReturnFormCard } from './FgCustomerReturnFormCard';
import { FG_LIST_PAGE_STEP, filterCustomerReturns } from './fgUiHelpers';

interface FgCustomerReturnTabProps {
  canWrite: boolean;
  onNotify: (ok: boolean, text: string) => void;
}

export const FgCustomerReturnTab: React.FC<FgCustomerReturnTabProps> = ({
  canWrite,
  onNotify,
}) => {
  const {
    models,
    fabricMotifs,
    spks,
    spkMotifs,
    fgBatches,
    outboundLogs,
    customerReturns,
    logCustomerReturn,
    afterServerConfirm,
  } = useAloraStore();

  const shippedBatches = useMemo(
    () => fgBatches.filter((b) => b.shippedPcs > 0),
    [fgBatches],
  );

  const [selectedBatchId, setSelectedBatchId] = useState(shippedBatches[0]?.id ?? '');
  const [selectedOutboundId, setSelectedOutboundId] = useState('');
  const [qtyPcs, setQtyPcs] = useState(1);
  const [reason, setReason] = useState('COD gagal antar / tukar ukuran');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const returnMut = useConfirmedMutation(afterServerConfirm);

  const [search, setSearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(FG_LIST_PAGE_STEP);

  useEffect(() => {
    if (shippedBatches.length === 0) {
      if (selectedBatchId !== '') setSelectedBatchId('');
    } else if (!shippedBatches.some((b) => b.id === selectedBatchId)) {
      setSelectedBatchId(shippedBatches[0].id);
    }
  }, [shippedBatches, selectedBatchId]);

  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);
  const spkMotifMap = useMemo(() => new Map(spkMotifs.map((sm) => [sm.id, sm])), [spkMotifs]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);
  const batchMap = useMemo(() => new Map(fgBatches.map((b) => [b.id, b])), [fgBatches]);
  const outboundMap = useMemo(() => new Map(outboundLogs.map((o) => [o.id, o])), [outboundLogs]);

  const selectedBatch = useMemo(
    () => shippedBatches.find((b) => b.id === selectedBatchId) ?? null,
    [shippedBatches, selectedBatchId],
  );

  const matchingOutbounds = useMemo(
    () => outboundLogs.filter((o) => o.batchId === selectedBatchId),
    [outboundLogs, selectedBatchId],
  );

  const filteredReturns = useMemo(
    () =>
      filterCustomerReturns({
        customerReturns,
        query: search,
        batchMap,
        outboundMap,
        spkMap,
        spkMotifMap,
        modelMap,
        motifMap,
      }),
    [customerReturns, search, batchMap, outboundMap, spkMap, spkMotifMap, modelMap, motifMap],
  );

  const visibleReturns = useMemo(
    () => filteredReturns.slice(0, visibleLimit),
    [filteredReturns, visibleLimit],
  );

  useEffect(() => {
    if (selectedOutboundId && !matchingOutbounds.some((o) => o.id === selectedOutboundId)) {
      setSelectedOutboundId('');
    }
  }, [matchingOutbounds, selectedOutboundId]);

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatch) {
      onNotify(false, 'Pilih batch pengiriman terlebih dahulu.');
      return;
    }
    if (qtyPcs <= 0 || qtyPcs > selectedBatch.shippedPcs) {
      onNotify(false, `Jumlah retur harus 1 sampai ${selectedBatch.shippedPcs} Pcs.`);
      return;
    }
    returnMut.clearSubmitError();
    setConfirmOpen(true);
  };

  const handleExecuteReturn = () => {
    if (!selectedBatch) return;
    const payload = {
      batchId: selectedBatch.id,
      outboundId: selectedOutboundId || undefined,
      qtyPcs,
      reason,
    };
    returnMut.runConfirmedMutation({
      mutate: () => logCustomerReturn(payload),
      onConfirmed: (res) => {
        setConfirmOpen(false);
        setQtyPcs(1);
        onNotify(true, res.message);
      },
      onRejected: (msg) => onNotify(false, msg),
    });
  };

  const emptyTitle =
    customerReturns.length === 0
      ? 'Belum ada catatan retur pelanggan.'
      : 'Tidak ada paket retur yang cocok dengan pencarian.';
  const emptyDesc =
    customerReturns.length === 0
      ? 'Paket retur pelanggan / COD yang dicatat akan tampil di daftar ini.'
      : 'Ubah kata kunci pencarian kode batch, motif, alasan, atau status pemeriksaan.';

  return (
    <div className="space-y-5">
      {canWrite ? (
        <FgCustomerReturnFormCard
          shippedBatches={shippedBatches}
          selectedBatchId={selectedBatchId}
          selectedBatch={selectedBatch}
          selectedOutboundId={selectedOutboundId}
          matchingOutbounds={matchingOutbounds}
          qtyPcs={qtyPcs}
          reason={reason}
          spkMap={spkMap}
          spkMotifMap={spkMotifMap}
          modelMap={modelMap}
          motifMap={motifMap}
          onSelectBatch={(batchId) => {
            setSelectedBatchId(batchId);
            setSelectedOutboundId('');
          }}
          onSelectOutbound={setSelectedOutboundId}
          onChangeQtyPcs={setQtyPcs}
          onChangeReason={setReason}
          onSubmit={handleOpenConfirm}
        />
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
          <h3 className="alora-type-subheading">
            Daftar Paket Retur &amp; Status Pemeriksaan QC ({customerReturns.length})
          </h3>
        </div>

        <ListSearchBar
          value={search}
          onChange={(next) => {
            setSearch(next);
            setVisibleLimit(FG_LIST_PAGE_STEP);
          }}
          placeholder="Cari kode batch, SPK, motif, tujuan, alasan, atau status QC..."
          ariaLabel="Cari daftar paket retur pelanggan"
          shownCount={filteredReturns.length}
          totalCount={customerReturns.length}
          unitLabel="Retur"
        />

        <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
          {visibleReturns.length === 0 ? (
            <div className="p-4 lg:hidden">
              <EmptyState title={emptyTitle} description={emptyDesc} />
            </div>
          ) : (
            <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
              {visibleReturns.map((cr) => {
                const batch = batchMap.get(cr.batchId);
                const spk = spkMap.get(cr.spkId);
                const mdl = spk ? modelMap.get(spk.modelId) : undefined;
                const sm = spkMotifMap.get(cr.spkMotifId);
                const mtf = sm ? motifMap.get(sm.motifId) : undefined;
                const secondaryStack = buildSpkMotifSwatchStack({
                  spkId: cr.spkId,
                  spkMotifs,
                  fabricMotifs,
                  activeSpkMotifId: cr.spkMotifId,
                });

                return (
                  <div key={cr.id} className="min-w-0 space-y-2 p-4 md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <EntityThumbnail
                          src={mdl?.samplePhotoUrl}
                          alt={mdl?.modelName ?? cr.spkId}
                          secondarySrc={mtf?.photoUrl}
                          secondaryAlt={mtf?.motifName}
                          secondaryItems={secondaryStack}
                          fallbackCode={mdl?.modelCode}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-bold text-[#14171A]">
                            {batch?.batchQr ?? cr.batchId} • {spk?.spkCode}
                          </div>
                          <div className="text-sm font-bold text-[#14171A]">
                            {mdl?.modelName ?? cr.spkId}
                          </div>
                          <div className="text-xs text-[#334155]">
                            {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : ''}
                          </div>
                        </div>
                      </div>
                      <span className="text-sm font-bold tabular-nums text-alora-navy">
                        {formatQty(cr.qtyPcs, 'Pcs')}
                      </span>
                    </div>
                    <LogTimestampGrid
                      iso={cr.returnedAt}
                      dateLabel="Tanggal Retur"
                      timeLabel="Waktu"
                    />
                    <div className="flex items-center justify-between rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs">
                      <span className="text-[#334155]">{cr.reason}</span>
                      {cr.status === 'pending_qc' ? (
                        <StatusBadge label="Menunggu QC" tone="warning" />
                      ) : (
                        <StatusBadge label={`Masuk Grade ${cr.finalGrade}`} tone="success" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="hidden lg:block">
            <table className="w-full border-collapse text-left alora-type-table tabular-nums">
              <thead className="sticky top-0 z-10 bg-alora-navy">
                <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                  <th className="py-3 px-4">Tanggal Retur</th>
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Batch &amp; SPK</th>
                  <th className="py-3 px-4">Model &amp; Motif</th>
                  <th className="py-3 px-4 text-right">Jumlah</th>
                  <th className="py-3 px-4">Grade</th>
                  <th className="py-3 px-4">Alasan</th>
                  <th className="py-3 px-4">Status Pemeriksaan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-alora-border">
                {visibleReturns.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-4">
                      <EmptyState title={emptyTitle} description={emptyDesc} />
                    </td>
                  </tr>
                ) : (
                  visibleReturns.map((cr) => {
                    const batch = batchMap.get(cr.batchId);
                    const spk = spkMap.get(cr.spkId);
                    const mdl = spk ? modelMap.get(spk.modelId) : undefined;
                    const sm = spkMotifMap.get(cr.spkMotifId);
                    const mtf = sm ? motifMap.get(sm.motifId) : undefined;
                    const secondaryStack = buildSpkMotifSwatchStack({
                      spkId: cr.spkId,
                      spkMotifs,
                      fabricMotifs,
                      activeSpkMotifId: cr.spkMotifId,
                    });

                    return (
                      <tr key={cr.id} className="hover:bg-alora-linen">
                        <LogTimestampCells iso={cr.returnedAt} className="py-3 px-4" />
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-[#14171A]">
                            {batch?.batchQr ?? cr.batchId}
                          </div>
                          <div className="font-mono text-xs text-[#334155]">{spk?.spkCode}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <EntityThumbnail
                              src={mdl?.samplePhotoUrl}
                              alt={mdl?.modelName ?? cr.spkId}
                              secondarySrc={mtf?.photoUrl}
                              secondaryAlt={mtf?.motifName}
                              secondaryItems={secondaryStack}
                              fallbackCode={mdl?.modelCode}
                              size="md"
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-[#14171A]">
                                {mdl?.modelName ?? cr.spkId}
                              </div>
                              <div className="text-xs text-[#334155]">
                                {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right text-sm font-bold tabular-nums text-[#14171A]">
                          {formatQty(cr.qtyPcs, 'Pcs')}
                        </td>
                        <td className="py-3 px-4 text-[#14171A]">
                          Grade {cr.originalGrade} →{' '}
                          {cr.finalGrade ? `Grade ${cr.finalGrade}` : 'Cek QC'}
                        </td>
                        <td className="py-3 px-4 text-[#334155]">{cr.reason}</td>
                        <td className="py-3 px-4">
                          {cr.status === 'pending_qc' ? (
                            <StatusBadge label="Menunggu QC Produksi" tone="warning" />
                          ) : (
                            <StatusBadge label={`Siap Jual Grade ${cr.finalGrade}`} tone="success" />
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <ListLoadMoreBar
          shownCount={visibleReturns.length}
          totalCount={filteredReturns.length}
          step={FG_LIST_PAGE_STEP}
          unitLabel="Retur"
          onLoadMore={() => setVisibleLimit((prev) => prev + FG_LIST_PAGE_STEP)}
        />
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Simpan Paket Retur Pelanggan"
        description="Paket retur akan masuk antrean pemeriksaan ulang di modul Produksi QC sebelum masuk stok siap jual."
        confirmLabel="Simpan Retur"
        details={[
          { label: 'Batch Asal', value: selectedBatch?.batchQr ?? '-' },
          { label: 'Jumlah Retur', value: `${qtyPcs} Pcs` },
          { label: 'Alasan', value: reason || '-' },
        ]}
        isSubmitting={returnMut.isSubmitting}
        errorMessage={returnMut.submitError}
        onConfirm={handleExecuteReturn}
        onCancel={() => {
          if (returnMut.isSubmitting) return;
          returnMut.clearSubmitError();
          setConfirmOpen(false);
        }}
      />
    </div>
  );
};
