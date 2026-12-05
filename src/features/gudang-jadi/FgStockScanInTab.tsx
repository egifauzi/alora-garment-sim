import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Flame, Printer, QrCode } from 'lucide-react';
import { ScannerModal, StatusBadge } from '../../components/shared';
import type { StagedScanValidation } from '../../components/shared';
import { useAloraStore } from '../../store/useAloraStore';
import type {
  FgTrackingMode,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  GarmentGrade,
} from '../../types';
import { formatDateWib, formatQty } from '../../utils/formatters';
import { FgBatchMobileCards } from './FgBatchMobileCards';
import {
  FgStockFilterBar,
  FgUnitInspectorDrawer,
} from './FgUnitInspectorDrawer';
import { FG_BATCH_STATUS_META } from './fgUiHelpers';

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
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
        <div className="flex items-center gap-2.5">
          <Flame className="h-4 w-4 shrink-0 text-amber-700" />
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

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-alora-border bg-alora-stone text-[11px] font-semibold uppercase tracking-wider text-[#5A6065]">
                <th className="py-3 px-4">Kode Batch &amp; SPK</th>
                <th className="py-3 px-4">Model &amp; Motif</th>
                <th className="py-3 px-4">Grade &amp; Mode</th>
                <th className="py-3 px-4">Rak &amp; Ukuran</th>
                <th className="py-3 px-4 text-right">Siap Jual / Awal</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Label QR &amp; Scan Masuk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-alora-border">
              {filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-xs text-[#5A6065]">
                    {viewMode === 'scan_in'
                      ? 'Seluruh pakaian selesai uap sudah di-scan masuk rak.'
                      : 'Tidak ada batch barang jadi sesuai filter.'}
                  </td>
                </tr>
              ) : (
                filteredBatches.map((batch) => {
                  const spk = spkMap.get(batch.spkId);
                  const mdl = spk ? modelMap.get(spk.modelId) : undefined;
                  const sm = spkMotifMap.get(batch.spkMotifId);
                  const motif = sm ? motifMap.get(sm.motifId) : undefined;
                  const stMeta = FG_BATCH_STATUS_META[batch.status];
                  const batchUnits =
                    batch.trackingMode === 'per_pcs'
                      ? fgUnits.filter((u) => u.batchId === batch.id)
                      : [];
                  const pendingUnitCount = pendingUnitCountByBatch.get(batch.id) ?? 0;
                  const needsScanIn =
                    batch.trackingMode === 'batch'
                      ? batch.status === 'pending_scan_in'
                      : pendingUnitCount > 0;

                  return (
                    <tr key={batch.id} className="hover:bg-alora-linen/70">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-[#14171A]">
                          {batch.batchQr}
                        </div>
                        <div className="text-[11px] text-[#5A6065]">
                          {spk?.spkCode} • {formatDateWib(batch.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#14171A]">
                          {mdl?.modelName ?? batch.spkId}
                        </div>
                        <div className="text-[11px] text-[#5A6065]">
                          {motif
                            ? `${motif.motifName} (${motif.colorVariant})`
                            : batch.spkMotifId}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge
                            label={`Grade ${batch.grade}`}
                            tone={batch.grade === 'A' ? 'navy' : 'warning'}
                          />
                          <StatusBadge
                            label={
                              batch.trackingMode === 'per_pcs'
                                ? 'Per Pcs'
                                : 'Per Batch'
                            }
                            tone={batch.trackingMode === 'per_pcs' ? 'gold' : 'neutral'}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[#14171A]">
                        <div className="font-bold text-alora-navy">
                          {batch.rackLocation}
                        </div>
                        <div className="text-[11px] text-[#5A6065]">
                          Ukuran {batch.sizeLabel}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="font-mono text-sm font-extrabold text-[#14171A]">
                          {formatQty(batch.inStockPcs, 'Pcs')}
                        </div>
                        <div className="text-[11px] text-[#5A6065]">
                          Awal {formatQty(batch.initialPcs)} • Kirim{' '}
                          {formatQty(batch.shippedPcs)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {batch.trackingMode === 'batch' ? (
                            <button
                              type="button"
                              onClick={() => onPrintBatch(batch)}
                              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#14171A] hover:border-alora-navy"
                            >
                              <Printer className="h-3.5 w-3.5 text-alora-navy" />
                              <span>Cetak QR</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onPrintUnits(batch, batchUnits)}
                                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#14171A] hover:border-alora-navy"
                              >
                                <Printer className="h-3.5 w-3.5 text-alora-navy" />
                                <span>QR ({batchUnits.length})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setInspectBatchId((prev) =>
                                    prev === batch.id ? null : batch.id
                                  )
                                }
                                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-alora-border bg-alora-linen px-2.5 py-1.5 text-[11px] font-semibold text-[#474D52] hover:bg-white"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                <span>Unit</span>
                              </button>
                            </>
                          )}

                          {canWrite && needsScanIn ? (
                            <button
                              type="button"
                              onClick={() => handleOpenScanIn(batch)}
                              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-alora-navy px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-alora-navy-light"
                            >
                              <QrCode className="h-3.5 w-3.5 text-alora-gold" />
                              <span>Scan Masuk</span>
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <FgUnitInspectorDrawer
        batch={inspectBatch}
        units={inspectUnits}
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
