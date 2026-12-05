import React, { useEffect, useMemo, useState } from 'react';
import { CheckSquare, QrCode, Truck } from 'lucide-react';
import { ConfirmDialog, EntityThumbnail, ScannerModal, StatusBadge } from '../../components/shared';
import type { StagedScanValidation } from '../../components/shared';
import { useAloraStore } from '../../store/useAloraStore';
import { FgOutboundHistoryTable } from './FgOutboundHistoryTable';
import { OUTBOUND_CHANNELS } from './fgUiHelpers';

interface FgOutboundTabProps {
  canWrite: boolean;
  onNotify: (ok: boolean, text: string) => void;
}

const INPUT_CLS =
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:bg-white focus:outline-none';

export const FgOutboundTab: React.FC<FgOutboundTabProps> = ({
  canWrite,
  onNotify,
}) => {
  const {
    models,
    fabricMotifs,
    spks,
    spkMotifs,
    fgBatches,
    fgUnits,
    outboundLogs,
    recordFgOutbound,
  } = useAloraStore();

  const readyBatches = useMemo(
    () => fgBatches.filter((b) => b.status === 'in_stock' && b.inStockPcs > 0),
    [fgBatches]
  );

  const [selectedBatchId, setSelectedBatchId] = useState(
    readyBatches[0]?.id ?? ''
  );
  const [channel, setChannel] = useState<string>(OUTBOUND_CHANNELS[0]);
  const [channelNote, setChannelNote] = useState('');
  const [batchQty, setBatchQty] = useState(1);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [stagedUnitQrs, setStagedUnitQrs] = useState<string[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [clearanceMode, setClearanceMode] = useState(false);

  useEffect(() => {
    if (readyBatches.length === 0) {
      if (selectedBatchId !== '') setSelectedBatchId('');
      if (stagedUnitQrs.length > 0) setStagedUnitQrs([]);
    } else if (!readyBatches.some((b) => b.id === selectedBatchId)) {
      setSelectedBatchId(readyBatches[0].id);
      setStagedUnitQrs([]);
    }
  }, [readyBatches, selectedBatchId, stagedUnitQrs.length]);

  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);
  const spkMotifMap = useMemo(() => new Map(spkMotifs.map((sm) => [sm.id, sm])), [spkMotifs]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);
  const batchMap = useMemo(() => new Map(fgBatches.map((b) => [b.id, b])), [fgBatches]);

  const selectedBatch = useMemo(
    () => readyBatches.find((b) => b.id === selectedBatchId) ?? null,
    [readyBatches, selectedBatchId]
  );
  const selectedSpk = selectedBatch ? spkMap.get(selectedBatch.spkId) : undefined;
  const selectedModel = selectedSpk ? modelMap.get(selectedSpk.modelId) : undefined;
  const selectedSpkMotif = selectedBatch ? spkMotifMap.get(selectedBatch.spkMotifId) : undefined;
  const selectedMotif = selectedSpkMotif ? motifMap.get(selectedSpkMotif.motifId) : undefined;

  const inStockUnitsForSelected = useMemo(() => {
    if (!selectedBatch || selectedBatch.trackingMode !== 'per_pcs') return [];
    return fgUnits.filter(
      (u) => u.batchId === selectedBatch.id && u.status === 'in_stock'
    );
  }, [fgUnits, selectedBatch]);

  const fullDestination = useMemo(() => {
    const extra = channelNote.trim();
    return extra ? `${channel} — ${extra}` : channel;
  }, [channel, channelNote]);

  const validateOutboundUnit = (qrCode: string): StagedScanValidation => {
    if (!selectedBatch) {
      return { valid: false, errorMessage: 'Pilih batch terlebih dahulu.' };
    }
    const unit = fgUnits.find(
      (u) => u.batchId === selectedBatch.id && u.unitQr === qrCode
    );
    if (!unit) {
      return {
        valid: false,
        errorMessage: `QR ${qrCode} tidak terdaftar pada batch ${selectedBatch.batchQr}.`,
      };
    }
    if (unit.status !== 'in_stock') {
      return {
        valid: false,
        errorMessage: `QR ${qrCode} sudah terkirim atau belum scan masuk.`,
      };
    }
    return {
      valid: true,
      label: `Ukuran ${unit.sizeLabel} • Siap Kirim`,
    };
  };

  const handleOpenBatchConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatch) return;
    if (batchQty <= 0 || batchQty > selectedBatch.inStockPcs) {
      onNotify(
        false,
        `Jumlah keluar harus antara 1 sampai ${selectedBatch.inStockPcs} Pcs.`
      );
      return;
    }
    setClearanceMode(false);
    setConfirmOpen(true);
  };

  const handleFullRemainingClearance = () => {
    if (!selectedBatch || inStockUnitsForSelected.length === 0) return;
    setStagedUnitQrs(inStockUnitsForSelected.map((u) => u.unitQr));
    setClearanceMode(true);
    setConfirmOpen(true);
  };

  const handleExecuteOutbound = () => {
    setConfirmOpen(false);
    if (!selectedBatch) return;

    const isPerPcs = selectedBatch.trackingMode === 'per_pcs';
    const qtyToShip = isPerPcs ? stagedUnitQrs.length : batchQty;

    const res = recordFgOutbound({
      batchId: selectedBatch.id,
      qtyPcs: qtyToShip,
      destination: fullDestination,
      scannedUnitQrs: isPerPcs ? stagedUnitQrs : undefined,
    });
    onNotify(res.ok, res.message);
    if (res.ok) {
      setStagedUnitQrs([]);
      setBatchQty(1);
      setChannelNote('');
      setClearanceMode(false);
    }
  };

  return (
    <div className="space-y-5">
      {canWrite ? (
        <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-alora-navy" />
              <h3 className="font-display text-sm font-bold text-[#14171A]">
                Form Pengiriman Barang Jadi
              </h3>
            </div>
            {selectedBatch ? (
              <StatusBadge
                label={
                  selectedBatch.trackingMode === 'per_pcs'
                    ? 'Mode Per Pcs (Wajib Scan Polybag)'
                    : 'Mode Per Batch (Input Jumlah)'
                }
                tone={selectedBatch.trackingMode === 'per_pcs' ? 'gold' : 'navy'}
              />
            ) : null}
          </div>

          {readyBatches.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#334155]">
              Belum ada stok barang jadi siap jual di rak.
            </div>
          ) : (
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                    Pilih Batch Siap Jual
                  </label>
                  <select
                    value={selectedBatchId}
                    onChange={(e) => {
                      setSelectedBatchId(e.target.value);
                      setStagedUnitQrs([]);
                      setBatchQty(1);
                    }}
                    className={`${INPUT_CLS} appearance-none min-w-0 pr-9 font-medium`}
                  >
                    {readyBatches.length === 0 ? (
                      <option value="">— Belum ada data tersedia —</option>
                    ) : (
                      readyBatches.map((b) => {
                        const spk = spkMap.get(b.spkId);
                        const mdl = spk ? modelMap.get(spk.modelId) : undefined;
                        const sm = spkMotifMap.get(b.spkMotifId);
                        const mtf = sm ? motifMap.get(sm.motifId) : undefined;
                        return (
                          <option key={b.id} value={b.id}>
                            {b.batchQr} • Grade {b.grade} —{' '}
                            {mdl?.modelName ?? b.spkId} ({mtf?.motifName ?? ''}) •{' '}
                            {b.inStockPcs} Pcs
                          </option>
                        );
                      })
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                    Saluran Penjualan
                  </label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                    className={`${INPUT_CLS} appearance-none min-w-0 pr-9 font-medium`}
                  >
                    {OUTBOUND_CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                    Keterangan Resi / Penerima
                  </label>
                  <input
                    type="text"
                    value={channelNote}
                    onChange={(e) => setChannelNote(e.target.value)}
                    placeholder="Contoh: Pasar Baru / Resi..."
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              {selectedBatch ? (
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-alora-border bg-alora-linen/70 px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <EntityThumbnail
                      src={selectedModel?.samplePhotoUrl}
                      alt={selectedModel?.modelName ?? selectedBatch.spkId}
                      secondarySrc={selectedMotif?.photoUrl}
                      secondaryAlt={selectedMotif?.motifName}
                      fallbackCode={selectedModel?.modelCode}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[#14171A]">
                        {selectedModel?.modelName ?? selectedBatch.spkId}
                      </div>
                      <div className="truncate text-[11px] text-[#334155]">
                        {selectedMotif ? `${selectedMotif.motifName} (${selectedMotif.colorVariant})` : selectedBatch.spkMotifId} • Rak {selectedBatch.rackLocation}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                    <StatusBadge label={`Grade ${selectedBatch.grade}`} tone={selectedBatch.grade === 'A' ? 'navy' : 'warning'} />
                    <span className="font-extrabold text-alora-navy">{selectedBatch.inStockPcs} Pcs</span>
                  </div>
                </div>
              ) : null}

              {selectedBatch?.trackingMode === 'batch' ? (
                <form
                  onSubmit={handleOpenBatchConfirm}
                  className="flex flex-col gap-3 rounded-xl border border-alora-border bg-alora-linen p-4 sm:flex-row sm:items-end sm:justify-between"
                >
                  <div className="flex flex-wrap items-end gap-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                        Jumlah Kirim (Maks {selectedBatch.inStockPcs} Pcs)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={selectedBatch.inStockPcs}
                        value={batchQty}
                        onChange={(e) => setBatchQty(Number(e.target.value))}
                        className="min-h-11 sm:min-h-10 w-36 rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs font-bold tabular-nums text-[#14171A]"
                      />
                    </div>
                    <span className="pb-2 font-mono text-xs text-[#334155]">
                      Sisa di rak:{' '}
                      <strong className="text-[#14171A]">
                        {Math.max(0, selectedBatch.inStockPcs - batchQty)} Pcs
                      </strong>
                    </span>
                  </div>
                  <button
                    type="submit"
                    className="min-h-11 rounded-xl bg-alora-navy px-5 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
                  >
                    Proses Pengiriman Batch
                  </button>
                </form>
              ) : null}

              {selectedBatch?.trackingMode === 'per_pcs' ? (
                <div className="space-y-3 rounded-xl border border-alora-border bg-alora-linen p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-xs text-[#474D52]">
                      Tersedia{' '}
                      <strong className="font-mono text-[#14171A]">
                        {inStockUnitsForSelected.length} polybag satuan
                      </strong>{' '}
                      di batch ini. Scan fisik polybag atau kirim seluruh sisa batch.
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => setScannerOpen(true)}
                        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
                      >
                        <QrCode className="h-4 w-4 text-alora-gold" />
                        <span>Scan QR Polybag</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleFullRemainingClearance}
                        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#14171A] hover:border-alora-navy"
                      >
                        <CheckSquare className="h-4 w-4 text-emerald-700" />
                        <span>Kirim 100% Sisa ({inStockUnitsForSelected.length} Pcs)</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {inStockUnitsForSelected.map((u) => (
                      <span
                        key={u.id}
                        className="rounded-lg border border-alora-border bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-[#14171A]"
                      >
                        {u.unitQr} ({u.sizeLabel})
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      <FgOutboundHistoryTable
        outboundLogs={outboundLogs}
        batchMap={batchMap}
        spkMap={spkMap}
        spkMotifMap={spkMotifMap}
        modelMap={modelMap}
        motifMap={motifMap}
      />

      <ScannerModal
        open={scannerOpen}
        title={`Scan Pengiriman Polybag — ${selectedBatch?.batchQr ?? ''}`}
        subtitle={`Tujuan: ${fullDestination}`}
        mode="staged_batch"
        validateCode={validateOutboundUnit}
        onCommitBatch={(qrs) => {
          setScannerOpen(false);
          setStagedUnitQrs(qrs);
          setClearanceMode(false);
          setConfirmOpen(true);
        }}
        onClose={() => setScannerOpen(false)}
      />

      <ConfirmDialog
        open={confirmOpen}
        title="Konfirmasi Pengiriman Barang Jadi"
        description={
          clearanceMode
            ? 'Seluruh sisa polybag pada batch ini akan dikeluarkan dan dicatat terkirim.'
            : 'Stok siap jual akan dikurangi sesuai jumlah pengiriman.'
        }
        confirmLabel="Konfirmasi Kirim"
        details={[
          { label: 'Kode Batch', value: selectedBatch?.batchQr ?? '-' },
          { label: 'Metode Lacak', value: selectedBatch?.trackingMode === 'per_pcs' ? 'Per Pcs (QR Polybag)' : 'Per Batch' },
          { label: 'Jumlah Dikirim', value: `${selectedBatch?.trackingMode === 'per_pcs' ? stagedUnitQrs.length : batchQty} Pcs` },
          { label: 'Tujuan', value: fullDestination },
        ]}
        onConfirm={handleExecuteOutbound}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};
