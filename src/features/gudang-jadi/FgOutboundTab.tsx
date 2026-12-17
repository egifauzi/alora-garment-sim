import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog, ScannerModal } from '../../components/shared';
import type { ScannerSelectableItem, StagedScanValidation } from '../../components/shared';
import { resolveEntityWarehouseId } from '../../data/seedWarehouses';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import type { FgTrackingMode } from '../../types';
import { FgOutboundFormCard } from './FgOutboundFormCard';
import { FgOutboundHistoryTable } from './FgOutboundHistoryTable';
import { OUTBOUND_CHANNELS } from './fgUiHelpers';
import { normalizeQrPayload } from '../../utils/formatters';
import { formatGarmentSizeDisplay } from '../../utils/sizeBreakdownFormatters';
import { buildKnownQrCatalogSet, isKnownCatalogQr } from '../../utils/scanSoundClassifier';

interface OutboundConfirmTarget { batchId: string; batchQr: string; spkMotifId: string; trackingMode: FgTrackingMode; inStockPcs: number; qtyPcs: number; unitQrs?: string[]; destination: string; clearanceMode: boolean; }
interface FgOutboundTabProps { canWrite: boolean; warehouseFilter?: string; focusPanelSeq?: number; initialBatchId?: string; onNotify: (ok: boolean, text: string) => void; }

export const FgOutboundTab: React.FC<FgOutboundTabProps> = ({ canWrite, warehouseFilter, focusPanelSeq, initialBatchId, onNotify }) => {
  const {
    warehouses, models, fabricMotifs, fabricRolls, spks, spkMotifs,
    fgBatches, fgUnits, inventoryItems, outboundLogs, recordFgOutbound, afterServerConfirm,
  } = useAloraStore();

  const readyBatches = useMemo(
    () => fgBatches.filter((b) => b.status === 'in_stock' && b.inStockPcs > 0 && (!warehouseFilter || warehouseFilter === 'ALL' || resolveEntityWarehouseId(b.warehouseId, warehouses) === warehouseFilter)),
    [fgBatches, warehouseFilter, warehouses]
  );
  const [selectedBatchId, setSelectedBatchId] = useState(() =>
    initialBatchId && readyBatches.some((b) => b.id === initialBatchId) ? initialBatchId : readyBatches[0]?.id ?? ''
  );
  const lastInitialBatchKeyRef = useRef<string>(initialBatchId ? `${initialBatchId}:${focusPanelSeq ?? 0}` : '');
  const [channel, setChannel] = useState<string>(OUTBOUND_CHANNELS[0]);
  const [channelNote, setChannelNote] = useState('');
  const [batchQty, setBatchQty] = useState(1);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [stagedUnitQrs, setStagedUnitQrs] = useState<string[]>([]);
  const [outboundConfirmTarget, setOutboundConfirmTarget] = useState<OutboundConfirmTarget | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const outboundMut = useConfirmedMutation(afterServerConfirm);

  useFormRevealAndFocus({
    targetRef: panelRef,
    revealSeq: focusPanelSeq ?? 0,
    firstFieldSelector: '#fg-outbound-batch, #fg-outbound-note, button[aria-haspopup="listbox"]:not([disabled]), input:not([disabled])',
    onlyIfOutOfBand: false,
  });

  useEffect(() => {
    if (!initialBatchId) return;
    const reqKey = `${initialBatchId}:${focusPanelSeq ?? 0}`;
    if (reqKey === lastInitialBatchKeyRef.current) return;
    if (readyBatches.some((b) => b.id === initialBatchId)) {
      lastInitialBatchKeyRef.current = reqKey;
      setSelectedBatchId(initialBatchId);
      setStagedUnitQrs([]);
      setBatchQty(1);
    }
  }, [initialBatchId, focusPanelSeq, readyBatches]);

  useEffect(() => {
    if (outboundMut.isSubmitting) return;
    if (readyBatches.length === 0) {
      if (selectedBatchId !== '') setSelectedBatchId('');
      if (stagedUnitQrs.length > 0) setStagedUnitQrs([]);
    } else if (!readyBatches.some((b) => b.id === selectedBatchId)) {
      setSelectedBatchId(readyBatches[0].id);
      setStagedUnitQrs([]);
    }
  }, [readyBatches, selectedBatchId, stagedUnitQrs.length, outboundMut.isSubmitting]);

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

  const selectableOutboundUnits = useMemo<ScannerSelectableItem[]>(
    () =>
      inStockUnitsForSelected.map((u) => ({
        qrCode: u.unitQr,
        title: `Polybag Ukuran ${formatGarmentSizeDisplay(u.sizeLabel)}`,
        subtitle: `Batch ${selectedBatch?.batchQr ?? ''}${selectedMotif ? ` • ${selectedMotif.motifName}` : ''} • Rak ${selectedBatch?.rackLocation ?? ''}`,
        metaRight: 'Siap Kirim',
        thumbnailSrc: (selectedMotif?.photoUrl || undefined) ?? selectedModel?.samplePhotoUrl,
        thumbnailAlt: selectedMotif?.motifName ?? selectedModel?.modelName,
        thumbnailColorHint: selectedMotif?.colorVariant,
        thumbnailInitials: selectedModel?.modelCode,
        showThumbnail: true,
      })),
    [inStockUnitsForSelected, selectedBatch, selectedMotif, selectedModel],
  );

  const fullDestination = useMemo(() => {
    const extra = channelNote.trim();
    return extra ? `${channel} — ${extra}` : channel;
  }, [channel, channelNote]);

  const knownCatalogQrs = useMemo(
    () => buildKnownQrCatalogSet({ fabricRolls, fgBatches, fgUnits, inventoryItems }),
    [fabricRolls, fgBatches, fgUnits, inventoryItems],
  );

  const validateOutboundUnit = (qrCode: string): StagedScanValidation => {
    if (!selectedBatch) {
      return { valid: false, failureKind: 'error', errorMessage: 'Pilih batch terlebih dahulu.' };
    }
    const clean = normalizeQrPayload(qrCode);
    const unit = fgUnits.find(
      (u) => u.batchId === selectedBatch.id && normalizeQrPayload(u.unitQr) === clean
    );
    if (!unit) {
      const isSwapped =
        fgUnits.some((u) => normalizeQrPayload(u.unitQr) === clean) ||
        isKnownCatalogQr(clean, knownCatalogQrs);
      return {
        valid: false,
        failureKind: isSwapped ? 'wrong_item' : 'invalid_qr',
        errorMessage: `QR ${qrCode} tidak terdaftar pada batch ${selectedBatch.batchQr}.`,
      };
    }
    if (unit.status !== 'in_stock') {
      return {
        valid: false,
        failureKind: 'wrong_item',
        errorMessage: `QR ${qrCode} sudah terkirim atau belum scan masuk.`,
      };
    }
    return {
      valid: true,
      label: `Ukuran ${formatGarmentSizeDisplay(unit.sizeLabel)} • Siap Kirim`,
    };
  };

  const handleOpenBatchConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatch) return;
    if (batchQty <= 0 || batchQty > selectedBatch.inStockPcs) {
      onNotify(false, `Jumlah keluar harus antara 1 sampai ${selectedBatch.inStockPcs} Pcs.`);
      return;
    }
    outboundMut.clearSubmitError();
    setOutboundConfirmTarget({ batchId: selectedBatch.id, batchQr: selectedBatch.batchQr, spkMotifId: selectedBatch.spkMotifId, trackingMode: selectedBatch.trackingMode, inStockPcs: selectedBatch.inStockPcs, qtyPcs: batchQty, destination: fullDestination, clearanceMode: false });
  };

  const handleFullRemainingClearance = () => {
    if (!selectedBatch || inStockUnitsForSelected.length === 0) return;
    const allQrs = inStockUnitsForSelected.map((u) => u.unitQr);
    outboundMut.clearSubmitError(); setStagedUnitQrs(allQrs);
    setOutboundConfirmTarget({ batchId: selectedBatch.id, batchQr: selectedBatch.batchQr, spkMotifId: selectedBatch.spkMotifId, trackingMode: 'per_pcs', inStockPcs: selectedBatch.inStockPcs, qtyPcs: allQrs.length, unitQrs: allQrs, destination: fullDestination, clearanceMode: true });
  };

  const handleExecuteOutbound = () => {
    if (!outboundConfirmTarget) return;
    const target = outboundConfirmTarget;
    const isPerPcs = target.trackingMode === 'per_pcs';
    const willDeplete = target.inStockPcs - target.qtyPcs <= 0;
    const nextSiblingBatch = willDeplete
      ? readyBatches.find((b) => b.id !== target.batchId && b.spkMotifId === target.spkMotifId)
      : undefined;
    const payload = {
      batchId: target.batchId,
      qtyPcs: target.qtyPcs,
      destination: target.destination,
      scannedUnitQrs: isPerPcs ? target.unitQrs : undefined,
    };
    outboundMut.runConfirmedMutation({
      mutate: () => recordFgOutbound(payload),
      onConfirmed: (res) => {
        setOutboundConfirmTarget(null);
        setStagedUnitQrs([]);
        setBatchQty(1);
        if (nextSiblingBatch) setSelectedBatchId(nextSiblingBatch.id);
        onNotify(true, res.message);
      },
      onRejected: (msg) => onNotify(false, msg),
    });
  };

  return (
    <div ref={panelRef} className="scroll-mt-24 space-y-5 rounded-2xl">
      {canWrite ? (
        <FgOutboundFormCard
          readyBatches={readyBatches}
          selectedBatchId={selectedBatchId}
          selectedBatch={selectedBatch}
          selectedModel={selectedModel}
          selectedMotif={selectedMotif}
          spkMap={spkMap}
          spkMotifMap={spkMotifMap}
          modelMap={modelMap}
          motifMap={motifMap}
          channel={channel}
          channelNote={channelNote}
          batchQty={batchQty}
          inStockUnitsForSelected={inStockUnitsForSelected}
          selectedUnitQrs={stagedUnitQrs}
          onChangeSelectedUnitQrs={setStagedUnitQrs}
          onSubmitSelectedUnits={(qrs) => {
            if (!selectedBatch || qrs.length === 0) return;
            outboundMut.clearSubmitError(); setStagedUnitQrs(qrs);
            setOutboundConfirmTarget({ batchId: selectedBatch.id, batchQr: selectedBatch.batchQr, spkMotifId: selectedBatch.spkMotifId, trackingMode: 'per_pcs', inStockPcs: selectedBatch.inStockPcs, qtyPcs: qrs.length, unitQrs: qrs, destination: fullDestination, clearanceMode: false });
          }}
          onSelectBatch={(batchId) => {
            setSelectedBatchId(batchId);
            setStagedUnitQrs([]);
            setBatchQty(1);
          }}
          onChangeChannel={setChannel}
          onChangeChannelNote={setChannelNote}
          onChangeBatchQty={setBatchQty}
          onSubmitBatch={handleOpenBatchConfirm}
          onOpenScanner={() => setScannerOpen(true)}
          onFullRemainingClearance={handleFullRemainingClearance}
        />
      ) : null}

      <FgOutboundHistoryTable
        outboundLogs={outboundLogs} warehouses={warehouses} warehouseFilter={warehouseFilter}
        batchMap={batchMap} spkMap={spkMap} spkMotifMap={spkMotifMap}
        modelMap={modelMap} motifMap={motifMap} spkMotifs={spkMotifs} fabricMotifs={fabricMotifs}
      />

      <ScannerModal
        open={scannerOpen}
        selectedLabel="Item Terpilih"
        title={`Scan Pengiriman Polybag — ${selectedBatch?.batchQr ?? ''}`}
        subtitle={`Tujuan: ${fullDestination}`}
        mode="staged_batch"
        successTone="scan_out_outbound"
        validateCode={validateOutboundUnit}
        selectableItems={selectableOutboundUnits}
        initialStagedCodes={stagedUnitQrs}
        onCommitBatch={(qrs) => {
          setScannerOpen(false);
          if (!selectedBatch || qrs.length === 0) return;
          outboundMut.clearSubmitError(); setStagedUnitQrs(qrs);
          setOutboundConfirmTarget({ batchId: selectedBatch.id, batchQr: selectedBatch.batchQr, spkMotifId: selectedBatch.spkMotifId, trackingMode: 'per_pcs', inStockPcs: selectedBatch.inStockPcs, qtyPcs: qrs.length, unitQrs: qrs, destination: fullDestination, clearanceMode: false });
        }}
        onClose={() => setScannerOpen(false)}
      />

      <ConfirmDialog
        open={outboundConfirmTarget !== null}
        title="Konfirmasi Pengiriman Barang Jadi"
        description={
          outboundConfirmTarget?.clearanceMode
            ? 'Seluruh sisa polybag pada batch ini akan dikeluarkan dan dicatat terkirim.'
            : 'Stok siap jual akan dikurangi sesuai jumlah pengiriman.'
        }
        confirmLabel="Konfirmasi Kirim"
        details={outboundConfirmTarget ? [
          { label: 'Kode Batch', value: outboundConfirmTarget.batchQr },
          { label: 'Metode Lacak', value: outboundConfirmTarget.trackingMode === 'per_pcs' ? 'Per Pcs (QR Polybag)' : 'Per Batch' },
          { label: 'Jumlah Dikirim', value: `${outboundConfirmTarget.qtyPcs} Pcs` },
          { label: 'Tujuan', value: outboundConfirmTarget.destination },
        ] : []}
        isSubmitting={outboundMut.isSubmitting}
        errorMessage={outboundMut.submitError}
        onConfirm={handleExecuteOutbound}
        onCancel={() => { if (!outboundMut.isSubmitting) { outboundMut.clearSubmitError(); setOutboundConfirmTarget(null); } }}
      />
    </div>
  );
};
