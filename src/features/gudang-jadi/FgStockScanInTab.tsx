import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PackageCheck, QrCode } from 'lucide-react';
import { AloraSelect, ListLoadMoreBar, ScannerModal, StatusBadge } from '../../components/shared';
import type { ScannerSelectableItem, StagedScanValidation } from '../../components/shared';
import { resolveEntityWarehouseId } from '../../data/seedWarehouses';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { playScanTone } from '../../hooks/useHidScanner';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type FgTrackingMode, type FinishedGoodsBatch, type FinishedGoodsUnit, type GarmentGrade } from '../../types';
import { FgBatchMobileCards } from './FgBatchMobileCards';
import { FgStockDesktopTable } from './FgStockDesktopTable';
import { FgStockFilterBar, FgUnitInspectorDrawer } from './FgUnitInspectorDrawer';
import { FG_LIST_PAGE_STEP, filterFgBatches, validateFgScanInCode } from './fgUiHelpers';
import {
  buildFgSelectableScanInItems,
  collectPendingFgOriginLabels,
  formatFgWarehouseLabel,
  resolveActorFgWarehouses,
  resolveDefaultFgScanInWarehouseId,
} from './gudangJadiScopeHelpers';
import { buildKnownQrCatalogSet } from '../../utils/scanSoundClassifier';

interface FgStockScanInTabProps {
  viewMode: 'ready_stock' | 'scan_in';
  canWrite: boolean;
  canPrintQr?: boolean;
  warehouseFilter?: string;
  autoOpenScanInSeq?: number;
  focusPanelSeq?: number;
  externalGradeReq?: { seq: number; grade: GarmentGrade | 'ALL' } | null;
  onNotify: (ok: boolean, text: string) => void;
  onPrintBatch: (batch: FinishedGoodsBatch) => void;
  onPrintUnits: (batch: FinishedGoodsBatch, units: FinishedGoodsUnit[]) => void;
  onStartOutbound?: (batchId: string) => void;
}

export const FgStockScanInTab: React.FC<FgStockScanInTabProps> = ({
  viewMode, canWrite, canPrintQr = true, warehouseFilter, autoOpenScanInSeq, focusPanelSeq,
  externalGradeReq, onNotify, onPrintBatch, onPrintUnits, onStartOutbound,
}) => {
  const {
    currentUser, companySettings, warehouses, models, fabricMotifs, fabricRolls, spks, spkMotifs,
    fgBatches, fgUnits, inventoryItems, scanInFgBatchOrUnits, afterServerConfirm,
  } = useAloraStore();
  const showMultiWh = isMultiWarehouseEnabled(companySettings);

  const actorFgWarehouses = useMemo(
    () => resolveActorFgWarehouses(currentUser, warehouses),
    [currentUser, warehouses],
  );
  const [targetWarehouseId, setTargetWarehouseId] = useState<string>(() =>
    resolveDefaultFgScanInWarehouseId({ warehouseFilter, currentUser, warehouses }),
  );
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState<GarmentGrade | 'ALL'>('ALL');
  const [modeFilter, setModeFilter] = useState<FgTrackingMode | 'ALL'>('ALL');
  const [visibleLimit, setVisibleLimit] = useState(FG_LIST_PAGE_STEP);
  const [prevViewMode, setPrevViewMode] = useState(viewMode);

  if (prevViewMode !== viewMode) {
    setPrevViewMode(viewMode);
    setVisibleLimit(FG_LIST_PAGE_STEP);
  }

  const [inspectBatchId, setInspectBatchId] = useState<string | null>(null);
  const [inspectRevealSeq, setInspectRevealSeq] = useState(0);
  const [scanTargetBatch, setScanTargetBatch] = useState<FinishedGoodsBatch | null>(null);
  const [rackInput, setRackInput] = useState('');
  const lastAutoOpenSeqRef = useRef(0);
  const lastGradeSeqRef = useRef(0);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scanInMut = useConfirmedMutation(afterServerConfirm);

  useEffect(() => {
    setTargetWarehouseId(resolveDefaultFgScanInWarehouseId({ warehouseFilter, currentUser, warehouses }));
  }, [warehouseFilter, currentUser?.id, currentUser?.defaultWarehouseId, warehouses]);

  useEffect(() => {
    if (!externalGradeReq || externalGradeReq.seq === lastGradeSeqRef.current) return;
    lastGradeSeqRef.current = externalGradeReq.seq;
    setSearch('');
    setModeFilter('ALL');
    setGradeFilter(externalGradeReq.grade);
    setVisibleLimit(FG_LIST_PAGE_STEP);
  }, [externalGradeReq]);

  useFormRevealAndFocus({
    targetRef: panelRef,
    revealSeq: focusPanelSeq ?? 0,
    onlyIfOutOfBand: false,
  });

  const handleToggleInspect = useCallback(
    (id: string) => {
      const next = inspectBatchId === id ? null : id;
      setInspectBatchId(next);
      if (next !== null) setInspectRevealSeq((seq) => seq + 1);
    },
    [inspectBatchId],
  );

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

  const warehouseScopedBatches = useMemo(() => {
    if (!warehouseFilter || warehouseFilter === 'ALL') return fgBatches;
    return fgBatches.filter((b) => {
      if (viewMode === 'scan_in' && b.status === 'pending_scan_in') return true;
      return (
        resolveEntityWarehouseId(b.warehouseId, warehouses) === warehouseFilter ||
        b.transitTargetWarehouseId === warehouseFilter
      );
    });
  }, [fgBatches, viewMode, warehouseFilter, warehouses]);

  const { modeScopedCount, filteredBatches } = useMemo(
    () =>
      filterFgBatches({
        fgBatches: warehouseScopedBatches,
        pendingUnitCountByBatch,
        viewMode,
        gradeFilter,
        modeFilter,
        search,
        spkMap,
        modelMap,
        spkMotifMap,
        motifMap,
      }),
    [warehouseScopedBatches, pendingUnitCountByBatch, viewMode, gradeFilter, modeFilter, search, spkMap, modelMap, spkMotifMap, motifMap],
  );

  const visibleBatches = useMemo(
    () => filteredBatches.slice(0, visibleLimit),
    [filteredBatches, visibleLimit],
  );

  const inspectBatch = useMemo(
    () => fgBatches.find((b) => b.id === inspectBatchId) ?? null,
    [fgBatches, inspectBatchId],
  );
  const inspectUnits = useMemo(
    () => (inspectBatch ? fgUnits.filter((u) => u.batchId === inspectBatch.id) : []),
    [fgUnits, inspectBatch],
  );
  const inspectSpk = inspectBatch ? spkMap.get(inspectBatch.spkId) : undefined;
  const inspectModel = inspectSpk ? modelMap.get(inspectSpk.modelId) : undefined;
  const inspectSpkMotif = inspectBatch ? spkMotifMap.get(inspectBatch.spkMotifId) : undefined;
  const inspectMotif = inspectSpkMotif ? motifMap.get(inspectSpkMotif.motifId) : undefined;

  const knownCatalogQrs = useMemo(
    () => buildKnownQrCatalogSet({ fabricRolls, fgBatches, fgUnits, inventoryItems }),
    [fabricRolls, fgBatches, fgUnits, inventoryItems],
  );

  const validateScanInCode = (qrCode: string): StagedScanValidation =>
    validateFgScanInCode(scanTargetBatch, fgUnits, qrCode, knownCatalogQrs);

  const selectableScanInItems = useMemo<ScannerSelectableItem[]>(
    () => buildFgSelectableScanInItems({
      scanTargetBatch, rackInput, fgUnits, spkMap, modelMap, spkMotifMap, motifMap, fallbackModel: inspectModel,
    }).map((item) => ({ ...item, showThumbnail: true })),
    [scanTargetBatch, rackInput, fgUnits, spkMap, modelMap, spkMotifMap, motifMap, inspectModel],
  );

  const handleCommitScanIn = (qrCodes: string[]) => {
    if (!scanTargetBatch) return;
    const target = scanTargetBatch;
    const rackLocation = rackInput.trim() || target.rackLocation || 'BP-FG-A1';
    const resolvedTargetWhId =
      target.status === 'in_stock' && target.warehouseId
        ? target.warehouseId
        : targetWarehouseId || (warehouseFilter && warehouseFilter !== 'ALL' ? warehouseFilter : undefined);
    scanInMut.runConfirmedMutation({
      mutate: () => scanInFgBatchOrUnits({ batchId: target.id, scannedQrs: qrCodes, rackLocation, warehouseId: resolvedTargetWhId }),
      onConfirmed: (res) => { if (target.trackingMode === 'batch') playScanTone('scan_in'); setScanTargetBatch(null); onNotify(true, res.message); },
      onRejected: (msg) => onNotify(false, msg),
    });
  };

  const handleOpenScanIn = useCallback((batch: FinishedGoodsBatch) => {
    scanInMut.clearSubmitError();
    setScanTargetBatch(batch);
  }, [scanInMut.clearSubmitError]);

  const firstPendingBatch = useMemo(
    () =>
      [...warehouseScopedBatches]
        .reverse()
        .find((b) =>
          b.trackingMode === 'batch'
            ? b.status === 'pending_scan_in'
            : (pendingUnitCountByBatch.get(b.id) ?? 0) > 0,
        ) ?? null,
    [warehouseScopedBatches, pendingUnitCountByBatch],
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
    if (firstPendingBatch) handleOpenScanIn(firstPendingBatch);
  }, [autoOpenScanInSeq, canWrite, firstPendingBatch, handleOpenScanIn]);

  const pendingOriginLabels = useMemo(
    () => (showMultiWh ? collectPendingFgOriginLabels({ viewMode, filteredBatches, spkMap, warehouses }) : []),
    [showMultiWh, viewMode, filteredBatches, spkMap, warehouses],
  );

  return (
    <div ref={panelRef} className="scroll-mt-24 space-y-4 rounded-2xl">
      {canWrite ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-alora-border border-l-[3px] border-l-alora-navy bg-white px-4 py-3 shadow-2xs">
          <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-alora-border bg-alora-linen">
              <PackageCheck className="h-4 w-4 text-alora-navy" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-[#14171A]">
                Prosedur Scan Masuk Barang Jadi
              </div>
              <p className="alora-type-caption mt-0.5">
                Scan label QR batch atau polybag dari hasil Final QC untuk mencatat stok siap jual ke rak Gudang Jadi.
              </p>
              {pendingOriginLabels.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {pendingOriginLabels.map((orig) => (
                    <StatusBadge key={orig.code} label={`Asal SPK: ${orig.label}`} tone="info" size="sm" />
                  ))}
                </div>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {showMultiWh && viewMode === 'scan_in' && actorFgWarehouses.length > 0 ? (
              <div className="flex items-center gap-2">
                <label htmlFor="fg-scan-in-warehouse" className="text-xs font-semibold text-[#14171A]">
                  Simpan ke Gudang
                </label>
                <AloraSelect
                  id="fg-scan-in-warehouse"
                  aria-label="Simpan ke Gudang"
                  value={targetWarehouseId}
                  onChange={(e) => setTargetWarehouseId(e.target.value)}
                  className="min-w-44 font-semibold"
                >
                  {actorFgWarehouses.map((wh) => (
                    <option key={wh.id} value={wh.id}>
                      {wh.name} ({wh.code})
                    </option>
                  ))}
                </AloraSelect>
              </div>
            ) : null}
            {firstPendingBatch ? (
              <button
                type="button"
                data-testid="fg-header-scan-in-btn"
                onClick={() => handleOpenScanIn(firstPendingBatch)}
                className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-alora-navy-light"
              >
                <QrCode className="h-4 w-4 shrink-0 text-alora-gold-light" aria-hidden="true" />
                <span>Scan QR Masuk Rak</span>
              </button>
            ) : (
              <StatusBadge label="Semua Batch Sudah Masuk Rak" tone="success" />
            )}
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <FgStockFilterBar
          search={search}
          onChangeSearch={(next) => {
            setSearch(next);
            setVisibleLimit(FG_LIST_PAGE_STEP);
          }}
          gradeFilter={gradeFilter}
          onChangeGradeFilter={(next) => {
            setGradeFilter(next);
            setVisibleLimit(FG_LIST_PAGE_STEP);
          }}
          modeFilter={modeFilter}
          onChangeModeFilter={(next) => {
            setModeFilter(next);
            setVisibleLimit(FG_LIST_PAGE_STEP);
          }}
          canWrite={canWrite}
          rackInput={rackInput}
          onChangeRackInput={setRackInput}
          searchInputRef={searchInputRef}
          shownCount={filteredBatches.length}
          totalCount={modeScopedCount}
        />

        <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
          <FgBatchMobileCards
            batches={visibleBatches} warehouses={warehouses} fgUnits={fgUnits}
            spkMap={spkMap} spkMotifMap={spkMotifMap} modelMap={modelMap} motifMap={motifMap}
            spkMotifs={spkMotifs} fabricMotifs={fabricMotifs} canWrite={canWrite} canPrintQr={canPrintQr}
            onPrintBatch={onPrintBatch} onPrintUnits={onPrintUnits} onToggleInspect={handleToggleInspect}
            onOpenScanIn={handleOpenScanIn} onStartOutbound={onStartOutbound}
          />

          <FgStockDesktopTable
            viewMode={viewMode} batches={visibleBatches} warehouses={warehouses} fgUnits={fgUnits}
            pendingUnitCountByBatch={pendingUnitCountByBatch} spkMap={spkMap} spkMotifMap={spkMotifMap}
            modelMap={modelMap} motifMap={motifMap} spkMotifs={spkMotifs} fabricMotifs={fabricMotifs}
            canWrite={canWrite} canPrintQr={canPrintQr} onPrintBatch={onPrintBatch} onPrintUnits={onPrintUnits}
            onToggleInspect={handleToggleInspect} onOpenScanIn={handleOpenScanIn} onStartOutbound={onStartOutbound}
          />
        </div>

        <ListLoadMoreBar
          shownCount={visibleBatches.length}
          totalCount={filteredBatches.length}
          step={FG_LIST_PAGE_STEP}
          unitLabel="Batch"
          onLoadMore={() => setVisibleLimit((prev) => prev + FG_LIST_PAGE_STEP)}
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
        revealSeq={inspectRevealSeq}
        onClose={() => setInspectBatchId(null)}
      />

      {canWrite ? (
        <ScannerModal
          open={Boolean(scanTargetBatch)}
          selectedLabel="Item Terpilih"
          title={`Scan Masuk Gudang Jadi: ${scanTargetBatch?.batchQr ?? ''}`}
          subtitle={
            scanTargetBatch?.trackingMode === 'batch'
              ? `Scan 1 kode QR Batch (${scanTargetBatch.batchQr}) → ${showMultiWh ? `${formatFgWarehouseLabel(targetWarehouseId, warehouses)} • ` : ''}Rak ${rackInput.trim() || scanTargetBatch.rackLocation || 'BP-FG-A1'}`
              : `Scan label QR polybag satuan → ${showMultiWh ? `${formatFgWarehouseLabel(scanTargetBatch?.status === 'in_stock' ? scanTargetBatch.warehouseId : targetWarehouseId, warehouses)} • ` : ''}Rak ${rackInput.trim() || scanTargetBatch?.rackLocation || 'BP-FG-A1'}`
          }
          mode={scanTargetBatch?.trackingMode === 'batch' ? 'single' : 'staged_batch'}
          deferSingleSuccessTone={scanTargetBatch?.trackingMode === 'batch'}
          successTone="scan_in"
          validateCode={validateScanInCode}
          selectableItems={selectableScanInItems}
          isSubmitting={scanInMut.isSubmitting}
          submitError={scanInMut.submitError}
          onClearSubmitError={scanInMut.clearSubmitError}
          onCommitBatch={handleCommitScanIn}
          onClose={() => { if (!scanInMut.isSubmitting) { scanInMut.clearSubmitError(); setScanTargetBatch(null); } }}
        />
      ) : null}
    </div>
  );
};
