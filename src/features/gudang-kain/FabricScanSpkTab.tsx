import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpRight, QrCode, ZoomIn } from 'lucide-react';
import { AloraSelect, EmptyState, ScannerModal, StatusBadge, SwatchPreviewModal } from '../../components/shared';
import { resolveEntityWarehouseId } from '../../data/seedWarehouses';
import { buildSpkPreviewSwatches } from '../../domain/richSelectOptions';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled } from '../../types';
import { formatSpkPausedDaysBadge } from '../../utils/formatters';
import { buildKnownQrCatalogSet } from '../../utils/scanSoundClassifier';
import {
  filterRollsByWarehouseScope, filterSpksByWarehouseScope, formatWarehouseCodeAndName,
  resolveActorRawWarehouses, resolveDefaultFabricScanInWarehouseId, resolveWarehouseCode,
  validateFabricScanOutWithWarehouse,
} from './fabricScanSpkHelpers';
import { buildScanInSelectableItems, buildScanOutSelectableItems, buildScanOutSpkOptions, validateFabricScanInRoll } from './fabricUiHelpers';
import { FabricScanInPanel, type ScanInEntryType } from './FabricScanInPanel';
import { FabricSpkMotifList } from './FabricSpkMotifList';
import { OverTargetScanOutModal } from './OverTargetScanOutModal';
import { countIssuedRollsForSpkMotif, detectOverTargetScanOut, type OverTargetMotifDetail } from './spkScanOutHelper';

interface FabricScanSpkTabProps {
  canWrite: boolean;
  warehouseFilter?: string;
  onNotify: (ok: boolean, text: string) => void;
  autoOpenScanInSeq?: number;
  focusPanelSeq?: number;
  focusScanOutSeq?: number;
  selectedSpkIdExternal?: string;
}

export const FabricScanSpkTab: React.FC<FabricScanSpkTabProps> = ({
  canWrite, warehouseFilter, onNotify, autoOpenScanInSeq, focusPanelSeq, focusScanOutSeq, selectedSpkIdExternal,
}) => {
  const {
    currentUser, companySettings, warehouses, fabricMotifs, fabricRolls, fgBatches, fgUnits, inventoryItems,
    suratJalanReturs, models, spks, spkMotifs, scanInFabricRolls, scanOutRollsToSpk, afterServerConfirm,
  } = useAloraStore();
  const showMultiWh = isMultiWarehouseEnabled(companySettings);

  const actorRawWarehouses = useMemo(() => resolveActorRawWarehouses(currentUser, warehouses), [currentUser, warehouses]);
  const activeSpks = useMemo(
    () => filterSpksByWarehouseScope(spks.filter((s) => s.status !== 'completed' && s.status !== 'cancelled'), warehouseFilter, warehouses),
    [spks, warehouseFilter, warehouses],
  );

  const [entryType, setEntryType] = useState<ScanInEntryType>('supplier_receipt');
  const [receivingLocation, setReceivingLocation] = useState('Gudang Kain');
  const [rackTarget, setRackTarget] = useState('BP-A1');
  const [scanInWarehouseId, setScanInWarehouseId] = useState(() =>
    resolveDefaultFabricScanInWarehouseId({ warehouseFilter, currentUser, warehouses }),
  );
  const [scanInOpen, setScanInOpen] = useState(false);
  const [selectedSpkId, setSelectedSpkId] = useState(activeSpks[0]?.id ?? '');
  const [scanOutOpen, setScanOutOpen] = useState(false);
  const [pendingOverTargetQrs, setPendingOverTargetQrs] = useState<string[]>([]);
  const [overTargetDetails, setOverTargetDetails] = useState<OverTargetMotifDetail[]>([]);
  const [localScanOutSeq, setLocalScanOutSeq] = useState(0);
  const [spkPreviewOpen, setSpkPreviewOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scanOutCardRef = useRef<HTMLDivElement | null>(null);
  const rackInputRef = useRef<HTMLInputElement | null>(null);
  const scanInMut = useConfirmedMutation(afterServerConfirm);
  const scanOutMut = useConfirmedMutation(afterServerConfirm);
  const overTargetMut = useConfirmedMutation(afterServerConfirm);

  const handleChangeEntryType = (next: ScanInEntryType) => {
    setEntryType(next);
    setReceivingLocation(next === 'return_from_gelar' ? 'Ruang Produksi' : 'Gudang Kain');
  };

  useEffect(() => {
    setScanInWarehouseId(resolveDefaultFabricScanInWarehouseId({ warehouseFilter, currentUser, warehouses }));
  }, [warehouseFilter, currentUser?.id, currentUser?.defaultWarehouseId, warehouses]);

  useEffect(() => {
    if (autoOpenScanInSeq && autoOpenScanInSeq > 0 && canWrite) setScanInOpen(true);
  }, [autoOpenScanInSeq, canWrite]);
  useFormRevealAndFocus({
    targetRef: panelRef, revealSeq: focusPanelSeq ?? 0,
    firstFieldSelector: 'input:not([disabled]):not([type="search"]), #alora-scan-out-spk, button[aria-haspopup="listbox"]:not([disabled])',
    onlyIfOutOfBand: false,
  });
  useFormRevealAndFocus({
    targetRef: scanOutCardRef, revealSeq: (focusScanOutSeq ?? 0) + localScanOutSeq,
    firstFieldSelector: '#alora-scan-out-spk', onlyIfOutOfBand: false,
  });
  useEffect(() => {
    if (selectedSpkIdExternal && activeSpks.some((s) => s.id === selectedSpkIdExternal)) setSelectedSpkId(selectedSpkIdExternal);
  }, [selectedSpkIdExternal, activeSpks]);
  useEffect(() => {
    if (activeSpks.length === 0) {
      if (selectedSpkId !== '') setSelectedSpkId('');
    } else if (!activeSpks.some((s) => s.id === selectedSpkId)) {
      setSelectedSpkId(activeSpks[0].id);
    }
  }, [activeSpks, selectedSpkId]);

  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);
  const rollByQr = useMemo(() => new Map(fabricRolls.map((r) => [r.qrCode, r])), [fabricRolls]);
  const pendingScanInRolls = useMemo(
    () => filterRollsByWarehouseScope(fabricRolls.filter((r) => r.status === 'pending_scan_in'), warehouseFilter, warehouses),
    [fabricRolls, warehouseFilter, warehouses],
  );
  const returnFromGelarRolls = useMemo(
    () => filterRollsByWarehouseScope(fabricRolls.filter((r) => r.status === 'menunggu_kembali_rak'), warehouseFilter, warehouses),
    [fabricRolls, warehouseFilter, warehouses],
  );
  const selectedSpk = useMemo(() => activeSpks.find((s) => s.id === selectedSpkId) ?? null, [activeSpks, selectedSpkId]);
  const spkSelectOptions = useMemo(() => buildScanOutSpkOptions(activeSpks, modelMap, spkMotifs, motifMap, fabricRolls), [activeSpks, modelMap, spkMotifs, motifMap, fabricRolls]);
  const selectedSpkSwatches = useMemo(
    () => (selectedSpk ? buildSpkPreviewSwatches({ spkId: selectedSpk.id, spkMotifs, motifMap, fabricRolls }) : []),
    [selectedSpk, spkMotifs, motifMap, fabricRolls],
  );
  const selectedModel = useMemo(() => (selectedSpk ? modelMap.get(selectedSpk.modelId) : undefined), [selectedSpk, modelMap]);
  const selectedSpkMotifRows = useMemo(() => (selectedSpk ? spkMotifs.filter((sm) => sm.spkId === selectedSpk.id) : []), [spkMotifs, selectedSpk]);
  const allowedSpkMotifIds = useMemo(() => new Set(selectedSpkMotifRows.map((sm) => sm.motifId)), [selectedSpkMotifRows]);

  const allSelectedSpkTargetsMet = useMemo(() => {
    if (!selectedSpk || selectedSpkMotifRows.length === 0) return false;
    return selectedSpkMotifRows.every(
      (sm) => countIssuedRollsForSpkMotif(fabricRolls, selectedSpk.id, sm.motifId) >= sm.targetRolls,
    );
  }, [selectedSpk, selectedSpkMotifRows, fabricRolls]);

  const scanInSelectableItems = useMemo(
    () => buildScanInSelectableItems(entryType === 'return_from_gelar' ? returnFromGelarRolls : pendingScanInRolls, motifMap, spkMap, entryType),
    [entryType, returnFromGelarRolls, pendingScanInRolls, motifMap, spkMap],
  );
  const scanOutScopedRolls = useMemo(
    () => selectedSpk ? filterRollsByWarehouseScope(fabricRolls, resolveEntityWarehouseId(selectedSpk.warehouseId, warehouses), warehouses) : fabricRolls,
    [fabricRolls, selectedSpk, warehouses],
  );
  const scanOutSelectableItems = useMemo(
    () => buildScanOutSelectableItems(scanOutScopedRolls, allowedSpkMotifIds, motifMap).map((item) => ({ ...item, showThumbnail: true })),
    [scanOutScopedRolls, allowedSpkMotifIds, motifMap],
  );

  const knownCatalogQrs = useMemo(
    () => buildKnownQrCatalogSet({ fabricRolls, fgBatches, fgUnits, inventoryItems }),
    [fabricRolls, fgBatches, fgUnits, inventoryItems],
  );

  const validateScanIn = (qrCode: string) =>
    validateFabricScanInRoll({ qrCode, entryType, rollByQr, motifMap, spks, suratJalanReturs, knownCatalogQrs });
  const validateScanOut = (qrCode: string) =>
    validateFabricScanOutWithWarehouse({
      qrCode, selectedSpk, allowedSpkMotifIds, rollByQr, motifMap, spks, suratJalanReturs, knownCatalogQrs, warehouses,
    });

  const handleCommitScanIn = (qrCodes: string[]) => {
    scanInMut.runConfirmedMutation({
      mutate: () => scanInFabricRolls(qrCodes, rackTarget, { entryType, receivingLocation, warehouseId: scanInWarehouseId || undefined }),
      onConfirmed: (res) => { setScanInOpen(false); onNotify(true, res.message); },
      onRejected: (msg) => onNotify(false, msg),
    });
  };

  const handleCommitScanOut = (qrCodes: string[]) => {
    if (!selectedSpk) return;
    const overDetails = detectOverTargetScanOut({ spkId: selectedSpk.id, qrCodes, spkMotifs, fabricRolls, fabricMotifs });
    if (overDetails.length > 0) {
      overTargetMut.clearSubmitError();
      setScanOutOpen(false);
      setPendingOverTargetQrs(qrCodes);
      setOverTargetDetails(overDetails);
      return;
    }
    const spkRef = selectedSpk;
    const wasPaused = spkRef.status === 'ditunda_kain_cacat';
    scanOutMut.runConfirmedMutation({
      mutate: () => scanOutRollsToSpk(spkRef.id, qrCodes),
      onConfirmed: (res) => {
        const msg = wasPaused ? `${res.message} ${spkRef.spkCode} otomatis dilanjutkan ke Proses Cutting.` : res.message;
        setScanOutOpen(false);
        onNotify(true, msg);
      },
      onRejected: (msg) => onNotify(false, msg),
    });
  };

  const handleConfirmOverTarget = (reason: string) => {
    if (!selectedSpk || pendingOverTargetQrs.length === 0) return;
    const spkRef = selectedSpk;
    const wasPaused = spkRef.status === 'ditunda_kain_cacat';
    const qrs = pendingOverTargetQrs;
    overTargetMut.runConfirmedMutation({
      mutate: () => scanOutRollsToSpk(spkRef.id, qrs, { allowOverTarget: true, overTargetReason: reason }),
      onConfirmed: (res) => {
        const msg = wasPaused ? `${res.message} ${spkRef.spkCode} otomatis dilanjutkan ke Proses Cutting.` : res.message;
        setPendingOverTargetQrs([]);
        setOverTargetDetails([]);
        onNotify(true, msg);
      },
      onRejected: (msg) => onNotify(false, msg),
    });
  };

  return (
    <div ref={panelRef} className="scroll-mt-24 space-y-4 rounded-2xl">
      {canWrite ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-alora-border bg-white px-4 py-2.5 shadow-2xs">
          <span className="text-xs font-medium text-[#334155]">
            Pilih panel pemindaian masuk rak atau distribusi kain keluar SPK:
          </span>
          <button
            type="button"
            aria-controls="alora-scan-out-spk-panel"
            onClick={() => setLocalScanOutSeq((seq) => seq + 1)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-white"
          >
            <ArrowUpRight className="h-3.5 w-3.5 text-alora-gold-ink" />
            <span>Ke Scan Keluar SPK</span>
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <FabricScanInPanel
          canWrite={canWrite} rackTarget={rackTarget} rackInputRef={rackInputRef}
          pendingScanInRolls={pendingScanInRolls} returnFromGelarRolls={returnFromGelarRolls}
          entryType={entryType} receivingLocation={receivingLocation}
          warehouses={showMultiWh ? actorRawWarehouses : []} targetWarehouseId={scanInWarehouseId} onChangeTargetWarehouseId={setScanInWarehouseId}
          motifMap={motifMap} spkMap={spkMap}
          onChangeEntryType={handleChangeEntryType} onChangeReceivingLocation={setReceivingLocation}
          onChangeRackTarget={setRackTarget} onOpenScanIn={() => setScanInOpen(true)}
        />

        <div
          id="alora-scan-out-spk-panel"
          ref={scanOutCardRef}
          className="scroll-mt-28 flex flex-col overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs"
        >
          <div className="flex items-center justify-between border-b border-alora-border bg-alora-linen px-5 py-3.5">
            <div className="flex items-center gap-2">
              <ArrowUpRight className="h-4 w-4 text-alora-navy" />
              <h3 className="alora-type-subheading">
                {canWrite ? 'Scan Keluar ke Meja Cutting (SPK)' : 'Kesiapan Kain di Rak per SPK'}
              </h3>
            </div>
            <StatusBadge label={selectedSpk && showMultiWh ? `${activeSpks.length} SPK • ${resolveWarehouseCode(selectedSpk.warehouseId, warehouses)}` : `${activeSpks.length} SPK Aktif`} tone="navy" />
          </div>

          <div className="flex-1 space-y-4 p-5">
            {activeSpks.length === 0 ? (
              <EmptyState
                title="Belum ada SPK aktif untuk distribusi kain."
                description="Buat SPK baru pada menu Perencanaan SPK terlebih dahulu agar roll kain di rak dapat dipindai keluar ke Meja Cutting."
              />
            ) : (
              <>
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <label htmlFor="alora-scan-out-spk" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                      Pilih SPK Produksi
                    </label>
                    <div className="flex items-center gap-2">
                      <AloraSelect
                        id="alora-scan-out-spk"
                        aria-label="Pilih SPK Produksi"
                        value={selectedSpkId}
                        onChange={(e) => setSelectedSpkId(e.target.value)}
                        options={spkSelectOptions}
                        searchable
                        searchPlaceholder="Cari kode SPK, model, motif, warna..."
                        showSelectedThumbnail
                        className="min-w-0 flex-1 font-semibold"
                      />
                      {selectedSpk ? (
                        <button
                          type="button"
                          onClick={() => setSpkPreviewOpen(true)}
                          aria-label={`Pratinjau motif ${selectedSpk.spkCode}`}
                          title="Pratinjau motif & model SPK"
                          className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-3 text-xs font-semibold text-alora-navy hover:bg-white"
                        >
                          <ZoomIn className="h-4 w-4 text-alora-gold-ink" aria-hidden="true" />
                          <span className="hidden sm:inline">Motif</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {canWrite && selectedSpk ? (
                    <button
                      type="button"
                      onClick={() => setScanOutOpen(true)}
                      className={
                        allSelectedSpkTargetsMet
                          ? 'inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-4 py-2.5 text-xs font-semibold text-alora-navy hover:bg-alora-linen'
                          : 'inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light'
                      }
                    >
                      <QrCode className={allSelectedSpkTargetsMet ? 'h-4 w-4 text-alora-gold-ink' : 'h-4 w-4 text-alora-gold'} />
                      <span>{allSelectedSpkTargetsMet ? 'Tambah Roll Ekstra' : `Scan ke ${selectedSpk.spkCode}`}</span>
                    </button>
                  ) : null}
                </div>

                {selectedSpk?.status === 'ditunda_kain_cacat' ? (
                  <div className="rounded-xl border border-alora-warning-border bg-alora-warning-soft px-3.5 py-2.5 text-xs text-alora-warning-ink">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-alora-warning" />
                      <span>Ditunda (Kain Cacat)</span>
                      {formatSpkPausedDaysBadge(selectedSpk.pausedAt) ? (
                        <StatusBadge label={formatSpkPausedDaysBadge(selectedSpk.pausedAt)!} tone="danger" size="sm" />
                      ) : null}
                    </div>
                    <p className="mt-1">
                      {selectedSpk.pauseReason ? `${selectedSpk.pauseReason}. ` : ''}
                      Scan keluar roll pengganti akan otomatis melanjutkan SPK ke Proses Cutting.
                    </p>
                  </div>
                ) : null}

                {selectedSpk ? (
                  <FabricSpkMotifList
                    selectedSpk={selectedSpk}
                    selectedModel={selectedModel}
                    selectedSpkMotifRows={selectedSpkMotifRows}
                    fabricRolls={fabricRolls}
                    motifMap={motifMap}
                  />
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>

      {canWrite && (
        <>
          <ScannerModal
            open={scanInOpen}
            title={
              entryType === 'return_from_gelar'
                ? 'Scan Terima Kembali Roll dari Meja Gelar'
                : 'Scan Masuk Roll Kain ke Rak'
            }
            subtitle={`${showMultiWh ? `Tujuan: ${formatWarehouseCodeAndName(scanInWarehouseId, warehouses)} • ` : ''}Lokasi: ${receivingLocation || (entryType === 'return_from_gelar' ? 'Ruang Produksi' : 'Gudang Kain')} • Rak: ${rackTarget || 'Sesuai data awal'}`}
            mode="staged_batch"
            successTone="scan_in"
            selectableItems={scanInSelectableItems}
            selectableEmptyText={
              entryType === 'return_from_gelar'
                ? 'Tidak ada roll pengembalian dari meja gelar yang menunggu diterima kembali.'
                : 'Tidak ada roll kain yang menunggu Scan-In ke rak.'
            }
            validateCode={validateScanIn}
            isSubmitting={scanInMut.isSubmitting} submitError={scanInMut.submitError} onClearSubmitError={scanInMut.clearSubmitError}
            onCommitBatch={handleCommitScanIn}
            onClose={() => { if (!scanInMut.isSubmitting) { scanInMut.clearSubmitError(); setScanInOpen(false); } }}
          />

          <ScannerModal
            open={scanOutOpen}
            title={`Scan Roll Kain ke ${selectedSpk?.spkCode ?? 'SPK'}`}
            subtitle="Scan label QR roll di rak atau roll utuh di Ruang Produksi sesuai motif SPK"
            mode="staged_batch"
            successTone="scan_out_gelar"
            selectableItems={scanOutSelectableItems}
            selectableEmptyText="Tidak ada roll tersedia di rak atau ruang produksi untuk motif SPK ini."
            validateCode={validateScanOut}
            isSubmitting={scanOutMut.isSubmitting} submitError={scanOutMut.submitError} onClearSubmitError={scanOutMut.clearSubmitError}
            onCommitBatch={handleCommitScanOut}
            onClose={() => { if (!scanOutMut.isSubmitting) { scanOutMut.clearSubmitError(); setScanOutOpen(false); } }}
          />

          <OverTargetScanOutModal
            open={overTargetDetails.length > 0 && pendingOverTargetQrs.length > 0}
            spkCode={selectedSpk?.spkCode ?? 'SPK'}
            rollCount={pendingOverTargetQrs.length}
            details={overTargetDetails}
            isSubmitting={overTargetMut.isSubmitting}
            errorMessage={overTargetMut.submitError}
            onConfirm={handleConfirmOverTarget}
            onCancel={() => {
              if (overTargetMut.isSubmitting) return;
              overTargetMut.clearSubmitError();
              setPendingOverTargetQrs([]);
              setOverTargetDetails([]);
            }}
          />
        </>
      )}
      <SwatchPreviewModal
        open={spkPreviewOpen && Boolean(selectedSpk)} entityKind="spk"
        title={selectedSpk ? `${selectedSpk.spkCode} — ${selectedModel?.modelName ?? selectedSpk.modelId}` : ''}
        subtitle={selectedModel ? `${selectedModel.category} • ${selectedSpkSwatches.length} Motif` : undefined}
        primaryImageSrc={selectedModel?.samplePhotoUrl} primaryCode={selectedModel?.modelCode ?? selectedSpk?.spkCode}
        colorHint={selectedModel?.category} swatches={selectedSpkSwatches} onClose={() => setSpkPreviewOpen(false)}
      />
    </div>
  );
};
