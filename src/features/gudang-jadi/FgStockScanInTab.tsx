import React, { useEffect, useMemo, useState } from 'react';
import { Flame } from 'lucide-react';
import { ScannerModal, StatusBadge } from '../../components/shared';
import type { StagedScanValidation } from '../../components/shared';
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
  onNotify: (ok: boolean, text: string) => void;
  onPrintBatch: (batch: FinishedGoodsBatch) => void;
  onPrintUnits: (batch: FinishedGoodsBatch, units: FinishedGoodsUnit[]) => void;
}

export const FgStockScanInTab: React.FC<FgStockScanInTabProps> = ({
  viewMode,
  canWrite,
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

  const handleOpenScanIn = (batch: FinishedGoodsBatch) => {
    setRackInput(batch.rackLocation || 'FG-A1');
    setScanTargetBatch(batch);
  };

  return (
    <div className="space-y-4">
      {/* Catatan Operasional Tempel Stiker Pasca Uap */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-alora-warning-border bg-alora-warning-soft px-4 py-3 text-xs text-alora-warning-ink">
        <div className="flex items-center gap-2.5">
          <Flame className="h-4 w-4 shrink-0 text-alora-warning" />
          <span>
            <strong className="font-semibold">Prosedur Pasca Uap:</strong>{' '}
            Tempel stiker QR pada polybag atau karung{' '}
            <strong className="underline">setelah lolos uap &amp; dingin</strong>{' '}
            agar kertas label tidak menghitam terkena panas.
          </span>
        </div>
        <StatusBadge label="Tempel Setelah Dingin" tone="warning" />
      </div>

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
        />

        <FgBatchMobileCards
          batches={filteredBatches}
          fgUnits={fgUnits}
          spkMap={spkMap}
          spkMotifMap={spkMotifMap}
          modelMap={modelMap}
          motifMap={motifMap}
          canWrite={canWrite}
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
          canWrite={canWrite}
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

      <ScannerModal
        open={Boolean(scanTargetBatch)}
        title={`Scan Masuk Gudang Jadi — ${scanTargetBatch?.batchQr ?? ''}`}
        subtitle={
          scanTargetBatch?.trackingMode === 'batch'
            ? `Scan 1 kode QR Batch (${scanTargetBatch.batchQr}) ke Rak ${rackInput}`
            : `Scan label QR polybag satuan ke Rak ${rackInput}`
        }
        mode={scanTargetBatch?.trackingMode === 'batch' ? 'single' : 'staged_batch'}
        validateCode={validateScanInCode}
        onCommitBatch={handleCommitScanIn}
        onClose={() => setScanTargetBatch(null)}
      />
    </div>
  );
};
