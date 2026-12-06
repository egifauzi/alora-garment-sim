import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame } from 'lucide-react';
import { ScannerModal, StatusBadge } from '../../components/shared';
import type { ScannerSelectableItem, StagedScanValidation } from '../../components/shared';
import { useAloraStore } from '../../store/useAloraStore';
import type {
  FgTrackingMode,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  GarmentGrade,
} from '../../types';
import { FgBatchMobileCards } from './FgBatchMobileCards';
import { FgStockDesktopTable } from './FgStockDesktopTable';
import {
  FgStockFilterBar,
  FgUnitInspectorDrawer,
} from './FgUnitInspectorDrawer';

interface FgStockScanInTabProps {
  viewMode: 'ready_stock' | 'scan_in';
  canWrite: boolean;
  canPrintQr?: boolean;
  autoOpenScanInSeq?: number;
  focusPanelSeq?: number;
  onNotify: (ok: boolean, text: string) => void;
  onPrintBatch: (batch: FinishedGoodsBatch) => void;
  onPrintUnits: (batch: FinishedGoodsBatch, units: FinishedGoodsUnit[]) => void;
}

export const FgStockScanInTab: React.FC<FgStockScanInTabProps> = ({
  viewMode,
  canWrite,
  canPrintQr = true,
  autoOpenScanInSeq,
  focusPanelSeq,
  onNotify,
  onPrintBatch,
  onPrintUnits,
}) => {
  const {
    models,
    fabricMotifs,
    spks,
    spkMotifs,
    fgBatches,
    fgUnits,
    scanInFgBatchOrUnits,
  } = useAloraStore();

  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState<GarmentGrade | 'ALL'>('ALL');
  const [modeFilter, setModeFilter] = useState<FgTrackingMode | 'ALL'>('ALL');

  const [inspectBatchId, setInspectBatchId] = useState<string | null>(null);
  const [scanTargetBatch, setScanTargetBatch] =
    useState<FinishedGoodsBatch | null>(null);
  const [rackInput, setRackInput] = useState('FG-A1');
  const [panelHighlighted, setPanelHighlighted] = useState(false);
  const lastAutoOpenSeqRef = useRef(0);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!focusPanelSeq || focusPanelSeq <= 0) return;
    const t1 = window.setTimeout(() => {
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      searchInputRef.current?.focus({ preventScroll: true });
      setPanelHighlighted(true);
    }, 40);
    const t2 = window.setTimeout(() => setPanelHighlighted(false), 950);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [focusPanelSeq]);

  useEffect(() => {
    if (inspectBatchId && !fgBatches.some((b) => b.id === inspectBatchId)) {
      setInspectBatchId(null);
    }
    if (scanTargetBatch && !fgBatches.some((b) => b.id === scanTargetBatch.id)) {
      setScanTargetBatch(null);
    }
  }, [fgBatches, inspectBatchId, scanTargetBatch]);

  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);
  const spkMotifMap = useMemo(() => new Map(spkMotifs.map((sm) => [sm.id, sm])), [spkMotifs]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);

  const pendingUnitCountByBatch = useMemo(() => {
    const m = new Map<string, number>();
    for (const u of fgUnits) {
      if (u.status === 'pending_scan_in') {
        m.set(u.batchId, (m.get(u.batchId) ?? 0) + 1);
      }
    }
    return m;
  }, [fgUnits]);

  const filteredBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...fgBatches].reverse().filter((b) => {
      const hasPendingScan =
        b.trackingMode === 'batch'
          ? b.status === 'pending_scan_in'
          : (pendingUnitCountByBatch.get(b.id) ?? 0) > 0;

      if (viewMode === 'scan_in' && !hasPendingScan) return false;
      if (gradeFilter !== 'ALL' && b.grade !== gradeFilter) return false;
      if (modeFilter !== 'ALL' && b.trackingMode !== modeFilter) return false;
      if (!q) return true;

      const spk = spkMap.get(b.spkId);
      const mdl = spk ? modelMap.get(spk.modelId) : undefined;
      const sm = spkMotifMap.get(b.spkMotifId);
      const mtf = sm ? motifMap.get(sm.motifId) : undefined;
      return (
        b.batchQr.toLowerCase().includes(q) ||
        b.rackLocation.toLowerCase().includes(q) ||
        (spk?.spkCode.toLowerCase().includes(q) ?? false) ||
        (mdl?.modelName.toLowerCase().includes(q) ?? false) ||
        (mtf?.motifName.toLowerCase().includes(q) ?? false) ||
        (mtf?.colorVariant.toLowerCase().includes(q) ?? false)
      );
    });
  }, [
    fgBatches,
    pendingUnitCountByBatch,
    viewMode,
    gradeFilter,
    modeFilter,
    search,
    spkMap,
    modelMap,
    spkMotifMap,
    motifMap,
  ]);

  const inspectBatch = useMemo(
    () => fgBatches.find((b) => b.id === inspectBatchId) ?? null,
    [fgBatches, inspectBatchId]
  );
  const inspectUnits = useMemo(
    () => (inspectBatch ? fgUnits.filter((u) => u.batchId === inspectBatch.id) : []),
    [fgUnits, inspectBatch]
  );
  const inspectSpk = inspectBatch ? spkMap.get(inspectBatch.spkId) : undefined;
  const inspectModel = inspectSpk ? modelMap.get(inspectSpk.modelId) : undefined;
  const inspectSpkMotif = inspectBatch ? spkMotifMap.get(inspectBatch.spkMotifId) : undefined;
  const inspectMotif = inspectSpkMotif ? motifMap.get(inspectSpkMotif.motifId) : undefined;

  const validateScanInCode = (qrCode: string): StagedScanValidation => {
    if (!scanTargetBatch) {
      return { valid: false, errorMessage: 'Batch tujuan belum dipilih.' };
    }
    if (scanTargetBatch.trackingMode === 'batch') {
      if (qrCode !== scanTargetBatch.batchQr) {
        return {
          valid: false,
          errorMessage: `Kode QR tidak cocok dengan Batch (${scanTargetBatch.batchQr}).`,
        };
      }
      return {
        valid: true,
        label: `Batch ${scanTargetBatch.batchQr} (${scanTargetBatch.initialPcs} Pcs)`,
      };
    }

    const unit = fgUnits.find(
      (u) => u.batchId === scanTargetBatch.id && u.unitQr === qrCode
    );
    if (!unit) {
      return {
        valid: false,
        errorMessage: `QR polybag ${qrCode} bukan milik batch ${scanTargetBatch.batchQr}.`,
      };
    }
    if (unit.status !== 'pending_scan_in') {
      return {
        valid: false,
        errorMessage: `Polybag ${qrCode} sudah di-scan sebelumnya.`,
      };
    }
    return {
      valid: true,
      label: `Polybag Ukuran ${unit.sizeLabel} (${scanTargetBatch.batchQr})`,
    };
  };

  const selectableScanInItems = useMemo<ScannerSelectableItem[]>(() => {
    if (!scanTargetBatch) return [];
    const sm = spkMotifMap.get(scanTargetBatch.spkMotifId);
    const mtf = sm ? motifMap.get(sm.motifId) : undefined;
    if (scanTargetBatch.trackingMode === 'batch') {
      return [
        {
          qrCode: scanTargetBatch.batchQr,
          title: `Master Batch ${scanTargetBatch.batchQr}`,
          subtitle: `Grade ${scanTargetBatch.grade}${mtf ? ` • ${mtf.motifName}` : ''} • Rak ${rackInput}`,
          metaRight: `${scanTargetBatch.initialPcs} Pcs`,
          thumbnailSrc: mtf?.photoUrl,
          thumbnailAlt: mtf?.motifName,
          thumbnailColorHint: mtf?.colorVariant,
          showThumbnail: true,
        },
      ];
    }
    return fgUnits
      .filter((u) => u.batchId === scanTargetBatch.id && u.status === 'pending_scan_in')
      .map((u) => ({
        qrCode: u.unitQr,
        title: `Polybag Ukuran ${u.sizeLabel}`,
        subtitle: `Batch ${scanTargetBatch.batchQr}${mtf ? ` • ${mtf.motifName}` : ''} • Grade ${scanTargetBatch.grade}`,
        metaRight: '1 Pcs',
        thumbnailSrc: mtf?.photoUrl,
        thumbnailAlt: mtf?.motifName,
        thumbnailColorHint: mtf?.colorVariant,
        showThumbnail: true,
      }));
  }, [scanTargetBatch, rackInput, fgUnits, spkMotifMap, motifMap]);

  const handleCommitScanIn = (qrCodes: string[]) => {
    if (!scanTargetBatch) return;
    const res = scanInFgBatchOrUnits({
      batchId: scanTargetBatch.id,
      scannedQrs: qrCodes,
      rackLocation: rackInput.trim() || scanTargetBatch.rackLocation,
    });
    onNotify(res.ok, res.message);
    if (res.ok) setScanTargetBatch(null);
  };

  const handleOpenScanIn = useCallback((batch: FinishedGoodsBatch) => {
    setRackInput(batch.rackLocation || 'FG-A1');
    setScanTargetBatch(batch);
  }, []);

  const firstPendingBatch = useMemo(
    () =>
      [...fgBatches]
        .reverse()
        .find((b) =>
          b.trackingMode === 'batch'
            ? b.status === 'pending_scan_in'
            : (pendingUnitCountByBatch.get(b.id) ?? 0) > 0
        ) ?? null,
    [fgBatches, pendingUnitCountByBatch]
  );

  useEffect(() => {
    if (
      !autoOpenScanInSeq ||
      autoOpenScanInSeq <= 0 ||
      autoOpenScanInSeq === lastAutoOpenSeqRef.current ||
      !canWrite
    ) {
      return;
    }
    lastAutoOpenSeqRef.current = autoOpenScanInSeq;
    if (firstPendingBatch) {
      handleOpenScanIn(firstPendingBatch);
    }
  }, [autoOpenScanInSeq, canWrite, firstPendingBatch, handleOpenScanIn]);

  return (
    <div
      ref={panelRef}
      className={`scroll-mt-24 space-y-4 rounded-2xl transition-shadow duration-300 ${
        panelHighlighted ? 'ring-2 ring-alora-gold/80 ring-offset-2 ring-offset-alora-stone' : ''
      }`}
    >
      {/* Catatan Operasional Tempel Stiker Pasca Uap */}
      {canWrite && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-alora-border border-l-[3px] border-l-alora-warning bg-white px-4 py-3 shadow-2xs">
          <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-alora-warning-border bg-alora-warning-soft">
              <Flame className="h-4 w-4 text-alora-warning" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-[#14171A]">
                Prosedur Pasca Uap
              </div>
              <p className="alora-type-caption mt-0.5">
                Tempel stiker QR pada polybag atau karung{' '}
                <strong className="font-semibold text-[#14171A]">
                  setelah lolos uap &amp; dingin
                </strong>{' '}
                agar kertas label tidak menghitam terkena panas.
              </p>
            </div>
          </div>
          <StatusBadge label="Tempel Setelah Dingin" tone="warning" />
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <FgStockFilterBar
          search={search}
          onChangeSearch={setSearch}
          gradeFilter={gradeFilter}
          onChangeGradeFilter={setGradeFilter}
          modeFilter={modeFilter}
          onChangeModeFilter={setModeFilter}
          canWrite={canWrite}
          rackInput={rackInput}
          onChangeRackInput={setRackInput}
          searchInputRef={searchInputRef}
        />

        <FgBatchMobileCards
          batches={filteredBatches}
          fgUnits={fgUnits}
          spkMap={spkMap}
          spkMotifMap={spkMotifMap}
          modelMap={modelMap}
          motifMap={motifMap}
          spkMotifs={spkMotifs}
          fabricMotifs={fabricMotifs}
          canWrite={canWrite}
          canPrintQr={canPrintQr}
          onPrintBatch={onPrintBatch}
          onPrintUnits={onPrintUnits}
          onToggleInspect={(id) =>
            setInspectBatchId((prev) => (prev === id ? null : id))
          }
          onOpenScanIn={handleOpenScanIn}
        />

        <FgStockDesktopTable
          viewMode={viewMode}
          batches={filteredBatches}
          fgUnits={fgUnits}
          pendingUnitCountByBatch={pendingUnitCountByBatch}
          spkMap={spkMap}
          spkMotifMap={spkMotifMap}
          modelMap={modelMap}
          motifMap={motifMap}
          spkMotifs={spkMotifs}
          fabricMotifs={fabricMotifs}
          canWrite={canWrite}
          canPrintQr={canPrintQr}
          onPrintBatch={onPrintBatch}
          onPrintUnits={onPrintUnits}
          onToggleInspect={(id) =>
            setInspectBatchId((prev) => (prev === id ? null : id))
          }
          onOpenScanIn={handleOpenScanIn}
        />
      </div>

      <FgUnitInspectorDrawer
        batch={inspectBatch}
        units={inspectUnits}
        modelPhotoUrl={inspectModel?.samplePhotoUrl}
        modelName={inspectModel?.modelName}
        modelCode={inspectModel?.modelCode}
        motifPhotoUrl={inspectMotif?.photoUrl}
        motifName={inspectMotif?.motifName}
        onClose={() => setInspectBatchId(null)}
      />

      {canWrite && (
        <ScannerModal
          open={Boolean(scanTargetBatch)}
          selectedLabel="Item Terpilih"
          title={`Scan Masuk Gudang Jadi — ${scanTargetBatch?.batchQr ?? ''}`}
          subtitle={
            scanTargetBatch?.trackingMode === 'batch'
              ? `Scan 1 kode QR Batch (${scanTargetBatch.batchQr}) ke Rak ${rackInput}`
              : `Scan label QR polybag satuan ke Rak ${rackInput}`
          }
          mode={scanTargetBatch?.trackingMode === 'batch' ? 'single' : 'staged_batch'}
          validateCode={validateScanInCode}
          selectableItems={selectableScanInItems}
          onCommitBatch={handleCommitScanIn}
          onClose={() => setScanTargetBatch(null)}
        />
      )}
    </div>
  );
};
