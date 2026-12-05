import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ConfirmDialog, EntityThumbnail, StatusBadge } from '../../components/shared';
import { useAloraStore } from '../../store/useAloraStore';
import { formatDateWib, formatQty } from '../../utils/formatters';

interface FgCustomerReturnTabProps {
  canWrite: boolean;
  onNotify: (ok: boolean, text: string) => void;
}

const INPUT_CLS =
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:bg-white focus:outline-none';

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
  } = useAloraStore();

  const shippedBatches = useMemo(
    () => fgBatches.filter((b) => b.shippedPcs > 0),
    [fgBatches]
  );

  const [selectedBatchId, setSelectedBatchId] = useState(
    shippedBatches[0]?.id ?? ''
  );
  const [selectedOutboundId, setSelectedOutboundId] = useState('');
  const [qtyPcs, setQtyPcs] = useState(1);
  const [reason, setReason] = useState('COD gagal antar / tukar ukuran');
  const [confirmOpen, setConfirmOpen] = useState(false);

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

  const selectedBatch = useMemo(
    () => shippedBatches.find((b) => b.id === selectedBatchId) ?? null,
    [shippedBatches, selectedBatchId]
  );

  const matchingOutbounds = useMemo(
    () => outboundLogs.filter((o) => o.batchId === selectedBatchId),
    [outboundLogs, selectedBatchId]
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
      onNotify(
        false,
        `Jumlah retur harus 1 sampai ${selectedBatch.shippedPcs} Pcs.`
      );
      return;
    }
    setConfirmOpen(true);
  };

  const handleExecuteReturn = () => {
    setConfirmOpen(false);
    if (!selectedBatch) return;
    const res = logCustomerReturn({
      batchId: selectedBatch.id,
      outboundId: selectedOutboundId || undefined,
      qtyPcs,
      reason,
    });
    onNotify(res.ok, res.message);
    if (res.ok) setQtyPcs(1);
  };

  return (
    <div className="space-y-5">
      {canWrite ? (
        <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-5 py-3.5">
            <div className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-alora-navy" />
              <h3 className="font-display text-sm font-bold text-[#14171A]">
                Catat Paket Retur Pelanggan / COD
              </h3>
            </div>
            <span className="text-xs text-[#334155]">
              Barang retur diperiksa ulang di modul Produksi QC sebelum siap jual kembali
            </span>
          </div>

          {shippedBatches.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#334155]">
              Belum ada batch terkirim yang dapat dicatat retur.
            </div>
          ) : (
            <form
              onSubmit={handleOpenConfirm}
              className="grid grid-cols-1 gap-3.5 p-5 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Batch Asal Pengiriman
                </label>
                <select
                  value={selectedBatchId}
                  onChange={(e) => {
                    setSelectedBatchId(e.target.value);
                    setSelectedOutboundId('');
                  }}
                  className={`${INPUT_CLS} appearance-none min-w-0 pr-9 font-medium`}
                >
                  {shippedBatches.length === 0 ? (
                    <option value="">— Belum ada data tersedia —</option>
                  ) : (
                    shippedBatches.map((b) => {
                      const spk = spkMap.get(b.spkId);
                      const mdl = spk ? modelMap.get(spk.modelId) : undefined;
                      return (
                        <option key={b.id} value={b.id}>
                          {b.batchQr} — {mdl?.modelName ?? b.spkId} (Kirim:{' '}
                          {b.shippedPcs} Pcs)
                        </option>
                      );
                    })
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Referensi Kirim (Opsional)
                </label>
                <select
                  value={selectedOutboundId}
                  onChange={(e) => setSelectedOutboundId(e.target.value)}
                  className={`${INPUT_CLS} appearance-none min-w-0 pr-9`}
                >
                  <option value="">Umum pada Batch Ini</option>
                  {matchingOutbounds.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.destination} ({o.qtyPcs} Pcs •{' '}
                      {formatDateWib(o.shippedAt)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Jumlah Retur (Maks {selectedBatch?.shippedPcs ?? 0} Pcs)
                </label>
                <input
                  type="number"
                  min={1}
                  max={selectedBatch?.shippedPcs ?? 1}
                  value={qtyPcs}
                  onChange={(e) => setQtyPcs(Number(e.target.value))}
                  className={`${INPUT_CLS} font-mono font-bold tabular-nums`}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Alasan Retur Pelanggan
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className={INPUT_CLS}
                  />
                  <button
                    type="submit"
                    className="min-h-11 sm:min-h-10 shrink-0 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
                  >
                    Simpan
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      ) : null}

      {/* Daftar Retur Pelanggan */}
      <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-5 py-3.5">
          <h3 className="font-display text-sm font-bold text-[#14171A]">
            Daftar Paket Retur &amp; Status Pemeriksaan QC ({customerReturns.length})
          </h3>
        </div>

        {/* Mobile Cards (< 768px) */}
        {customerReturns.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#334155] md:hidden">
            Belum ada catatan retur pelanggan.
          </div>
        ) : (
          <div className="divide-y divide-alora-border md:hidden">
            {customerReturns.map((cr) => {
              const batch = batchMap.get(cr.batchId);
              const spk = spkMap.get(cr.spkId);
              const mdl = spk ? modelMap.get(spk.modelId) : undefined;
              const sm = spkMotifMap.get(cr.spkMotifId);
              const mtf = sm ? motifMap.get(sm.motifId) : undefined;

              return (
                <div key={cr.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <EntityThumbnail
                        src={mdl?.samplePhotoUrl}
                        alt={mdl?.modelName ?? cr.spkId}
                        secondarySrc={mtf?.photoUrl}
                        secondaryAlt={mtf?.motifName}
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
                    <span className="font-mono text-sm font-extrabold tabular-nums text-alora-navy">
                      {formatQty(cr.qtyPcs, 'Pcs')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs">
                    <span className="text-[#474D52]">{cr.reason}</span>
                    {cr.status === 'pending_qc' ? (
                      <StatusBadge label="Menunggu QC" tone="warning" />
                    ) : (
                      <StatusBadge
                        label={`Masuk Grade ${cr.finalGrade}`}
                        tone="success"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Desktop Table (>= 768px) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-alora-gold/40 bg-alora-navy text-[11px] font-semibold uppercase tracking-wider text-white">
                <th className="py-3 px-4">Waktu Retur</th>
                <th className="py-3 px-4">Batch &amp; SPK</th>
                <th className="py-3 px-4">Model &amp; Motif</th>
                <th className="py-3 px-4 text-right">Jumlah</th>
                <th className="py-3 px-4">Grade</th>
                <th className="py-3 px-4">Alasan</th>
                <th className="py-3 px-4">Status Pemeriksaan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-alora-border">
              {customerReturns.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-xs text-[#334155]">
                    Belum ada catatan retur pelanggan.
                  </td>
                </tr>
              ) : (
                customerReturns.map((cr) => {
                  const batch = batchMap.get(cr.batchId);
                  const spk = spkMap.get(cr.spkId);
                  const mdl = spk ? modelMap.get(spk.modelId) : undefined;
                  const sm = spkMotifMap.get(cr.spkMotifId);
                  const mtf = sm ? motifMap.get(sm.motifId) : undefined;

                  return (
                    <tr key={cr.id} className="hover:bg-alora-linen/70">
                      <td className="py-3 px-4 font-mono text-[11px] text-[#334155]">
                        {formatDateWib(cr.returnedAt, true)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-[#14171A]">
                          {batch?.batchQr ?? cr.batchId}
                        </div>
                        <div className="text-[11px] text-[#334155]">{spk?.spkCode}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <EntityThumbnail
                            src={mdl?.samplePhotoUrl}
                            alt={mdl?.modelName ?? cr.spkId}
                            secondarySrc={mtf?.photoUrl}
                            secondaryAlt={mtf?.motifName}
                            fallbackCode={mdl?.modelCode}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#14171A]">
                              {mdl?.modelName ?? cr.spkId}
                            </div>
                            <div className="text-[11px] text-[#334155]">
                              {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sm font-extrabold text-[#14171A]">
                        {formatQty(cr.qtyPcs, 'Pcs')}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#14171A]">
                        Grade {cr.originalGrade} -&gt;{' '}
                        {cr.finalGrade ? `Grade ${cr.finalGrade}` : 'Cek QC'}
                      </td>
                      <td className="py-3 px-4 text-[#474D52]">{cr.reason}</td>
                      <td className="py-3 px-4">
                        {cr.status === 'pending_qc' ? (
                          <StatusBadge label="Menunggu QC Produksi" tone="warning" />
                        ) : (
                          <StatusBadge
                            label={`Siap Jual Grade ${cr.finalGrade}`}
                            tone="success"
                          />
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
        onConfirm={handleExecuteReturn}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};
