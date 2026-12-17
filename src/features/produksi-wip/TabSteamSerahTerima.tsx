import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, PackageCheck, QrCode } from 'lucide-react';
import {
  isMultiWarehouseEnabled, type ActionResult, type FabricMotif, type FgTrackingMode,
  type FinishedGoodsBatch, type FinishedGoodsUnit, type GarmentSize, type MasterModel,
  type ProductionSpk, type QcInspection, type RejectInventoryRecord, type SewingAssignment,
  type SpkMotifItem, type SteamEntry, type WarehouseSite, type Worker,
} from '../../types';
import type { UpdateRejectDispositionPayload } from '../../store/storeTypes';
import { SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import {
  AloraSelect,
  AtelierChoiceCard,
  buildSpkMotifSwatchStack,
  ConfirmDialog,
  NumericInput,
  type ThermalLabelItem,
} from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import {
  formatCuttingSizeReference,
  formatGarmentSizeDisplay,
  formatGarmentSizeOptionLabel,
  hasSizedBreakdownValues,
  isAllSizeOnlyBreakdown,
} from '../../utils/sizeBreakdownFormatters';
import { RejectQuarantineCard } from './RejectQuarantineCard';
import {
  buildThermalLabelsForBatch,
  SteamBatchHistoryCard,
} from './SteamBatchHistoryCard';
import {
  sortSteamQueueRows,
  SteamReadyQueueSidebar,
  type MotifSteamQueueRow,
} from './SteamReadyQueueSidebar';

export interface TabSteamSerahTerimaProps {
  canWrite: boolean;
  canPrintQr?: boolean;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  qcInspections: QcInspection[];
  steamEntries: SteamEntry[];
  fgBatches: FinishedGoodsBatch[];
  fgUnits: FinishedGoodsUnit[];
  warehouses?: readonly WarehouseSite[];
  rejectRecords?: RejectInventoryRecord[];
  workers?: Worker[];
  sewingAssignments?: SewingAssignment[];
  initialQueueQuery?: string;
  onRecordSteamHandover: (params: {
    spkMotifId: string;
    steamedPcs: number;
    trackingMode: FgTrackingMode;
    sizeLabel?: GarmentSize | 'MIX';
    rackLocation?: string;
  }) => ActionResult<{ batch: FinishedGoodsBatch; units: FinishedGoodsUnit[] }>;
  onUpdateRejectDisposition?: (
    params: UpdateRejectDispositionPayload,
  ) => ActionResult<RejectInventoryRecord>;
  onPrintThermalLabels: (items: ThermalLabelItem[]) => void;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

const SIZED_STEAM_LABELS: Array<GarmentSize | 'MIX'> = ['MIX', 'S', 'M', 'L', 'XL'];
const DEFAULT_STEAM_LABELS: Array<GarmentSize | 'MIX'> = ['MIX', 'ALL', 'S', 'M', 'L', 'XL'];

export const TabSteamSerahTerima: React.FC<TabSteamSerahTerimaProps> = ({
  canWrite, canPrintQr = true, spks, spkMotifs, models, fabricMotifs, qcInspections,
  steamEntries, fgBatches, fgUnits, warehouses: warehousesProp, rejectRecords = [], workers = [], initialQueueQuery,
  onRecordSteamHandover, onUpdateRejectDisposition, onPrintThermalLabels, onFeedback,
  afterServerConfirm,
}) => {
  const store = useOptionalAloraStore();
  const showWh = store ? isMultiWarehouseEnabled(store.companySettings) : true;
  const warehouses = warehousesProp ?? store?.warehouses ?? SEED_WAREHOUSES;
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const motifSteamRows = useMemo<MotifSteamQueueRow[]>(() => {
    return spkMotifs.map((sm) => {
      const spk = spks.find((s) => s.id === sm.spkId);
      const model = spk ? models.find((m) => m.id === spk.modelId) : undefined;
      const motif = fabricMotifs.find((f) => f.id === sm.motifId);
      const secondaryItems = model
        ? buildSpkMotifSwatchStack({ spkId: sm.spkId, spkMotifs, fabricMotifs, activeSpkMotifId: sm.id })
        : undefined;
      const passedA = qcInspections.filter((q) => q.spkMotifId === sm.id).reduce((s, q) => s + q.passedGradeAPcs, 0);
      const steamed = steamEntries.filter((st) => st.spkMotifId === sm.id).reduce((s, st) => s + st.steamedGradeAPcs, 0);
      const available = Math.max(0, passedA - steamed);
      return { spkMotif: sm, spk, model, motif, secondaryItems, passedA, steamed, available };
    });
  }, [spkMotifs, spks, models, fabricMotifs, qcInspections, steamEntries]);

  const sortedSteamRows = useMemo(() => sortSteamQueueRows(motifSteamRows), [motifSteamRows]);
  const totalUnlabeledAvailable = useMemo(
    () => sortedSteamRows.reduce((s, r) => s + r.available, 0),
    [sortedSteamRows],
  );
  const [selectedSpkMotifId, setSelectedSpkMotifId] = useState<string>(
    () => sortedSteamRows.find((r) => r.available > 0)?.spkMotif.id ?? sortedSteamRows[0]?.spkMotif.id ?? '',
  );
  const [steamedPcs, setSteamedPcs] = useState<number>(0);
  const [trackingMode, setTrackingMode] = useState<FgTrackingMode>('batch');
  const [sizeLabel, setSizeLabel] = useState<GarmentSize | 'MIX'>(() => {
    const initialRow = sortedSteamRows.find((r) => r.available > 0) ?? sortedSteamRows[0];
    return isAllSizeOnlyBreakdown(initialRow?.spkMotif.sizeCutBreakdown) ? 'ALL' : 'MIX';
  });
  const [rackLocation, setRackLocation] = useState<string>('BP-FG-A1');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [steamFormRevealSeq, setSteamFormRevealSeq] = useState(0);
  const steamFormRef = useRef<HTMLDivElement | null>(null);

  useFormRevealAndFocus({
    targetRef: steamFormRef,
    revealSeq: steamFormRevealSeq,
    firstFieldSelector: 'input[aria-label="Jumlah Label Batch (Pcs)"]',
  });

  const selectedRow = useMemo(
    () => sortedSteamRows.find((r) => r.spkMotif.id === selectedSpkMotifId) ?? sortedSteamRows[0],
    [sortedSteamRows, selectedSpkMotifId],
  );
  const selectedSizeRef = useMemo(
    () => formatCuttingSizeReference(selectedRow?.spkMotif.sizeCutBreakdown),
    [selectedRow],
  );
  const isSelectedAllSizeOnly = isAllSizeOnlyBreakdown(selectedRow?.spkMotif.sizeCutBreakdown);
  const isSelectedSized = hasSizedBreakdownValues(selectedRow?.spkMotif.sizeCutBreakdown);
  const availableSizeLabels = useMemo<Array<GarmentSize | 'MIX'>>(
    () => (isSelectedAllSizeOnly ? ['ALL'] : isSelectedSized ? SIZED_STEAM_LABELS : DEFAULT_STEAM_LABELS),
    [isSelectedAllSizeOnly, isSelectedSized],
  );
  const effectiveSizeLabel: GarmentSize | 'MIX' = isSelectedAllSizeOnly ? 'ALL' : isSelectedSized && sizeLabel === 'ALL' ? 'MIX' : sizeLabel;

  useEffect(() => {
    if (isSelectedAllSizeOnly) {
      setSizeLabel('ALL');
    } else if (isSelectedSized) {
      setSizeLabel((prev) => (prev === 'ALL' ? 'MIX' : prev));
    }
  }, [selectedRow?.spkMotif.id, isSelectedAllSizeOnly, isSelectedSized]);

  useEffect(() => {
    if (!sortedSteamRows.some((r) => r.spkMotif.id === selectedSpkMotifId)) {
      setSelectedSpkMotifId(sortedSteamRows.find((r) => r.available > 0)?.spkMotif.id ?? sortedSteamRows[0]?.spkMotif.id ?? '');
    }
  }, [sortedSteamRows, selectedSpkMotifId]);

  useEffect(() => {
    if (!isSubmitting) setSteamedPcs(selectedRow?.available ?? 0);
  }, [isSubmitting, selectedRow?.spkMotif.id, selectedRow?.available]);

  const handleConfirmSteam = () => {
    if (!selectedRow) return;
    const targetSpkMotifId = selectedRow.spkMotif.id;
    const prevAvailable = selectedRow.available;
    const targetSteamedPcs = steamedPcs;
    const targetTrackingMode = trackingMode;
    const targetSizeLabel = effectiveSizeLabel;
    const targetRack = rackLocation.trim() || 'BP-FG-A1';
    runConfirmedMutation({
      mutate: () =>
        onRecordSteamHandover({
          spkMotifId: targetSpkMotifId,
          steamedPcs: targetSteamedPcs,
          trackingMode: targetTrackingMode,
          sizeLabel: targetSizeLabel,
          rackLocation: targetRack,
        }),
      onConfirmed: (res) => {
        setConfirmOpen(false);
        setSteamedPcs(Math.max(0, prevAvailable - targetSteamedPcs));
        onFeedback({ ok: true, text: res.message });
        if (res.data) {
          onPrintThermalLabels(
            buildThermalLabelsForBatch({
              batch: res.data.batch, units: res.data.units, spks, spkMotifs, models, fabricMotifs, warehouses, warehouseCode: showWh ? undefined : '',
            }),
          );
        }
      },
      onRejected: (msg) => onFeedback({ ok: false, text: msg }),
    });
  };

  const legacyQueueAndForm = (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <SteamReadyQueueSidebar
        canWrite={canWrite}
        rows={sortedSteamRows}
        selectedSpkMotifId={selectedRow?.spkMotif.id}
        initialQuery={initialQueueQuery}
        onSelectSpkMotif={(id) => {
          setSelectedSpkMotifId(id);
          setSteamFormRevealSeq((s) => s + 1);
        }}
        onJumpToForm={() => setSteamFormRevealSeq((s) => s + 1)}
      />

      {canWrite ? (
        <div id="alora-steam-form" ref={steamFormRef} className="scroll-mt-28 rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-alora-navy" aria-hidden="true" />
              <h2 className="alora-type-subheading">Terbitkan Label Hasil QC</h2>
            </div>
            <span className="rounded-full bg-alora-navy px-3 py-0.5 text-xs font-bold tabular-nums text-white">
              Belum Label: {selectedRow?.available ?? 0} Pcs
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cap = selectedRow?.available ?? 0;
              if (!canWrite || isSubmitting || steamedPcs <= 0 || steamedPcs > cap) {
                if (!isSubmitting && (steamedPcs <= 0 || steamedPcs > cap)) {
                  onFeedback({ ok: false, text: `Jumlah label hasil QC wajib 1 s/d ${cap} Pcs.` });
                }
                return;
              }
              clearSubmitError();
              setConfirmOpen(true);
            }}
            className="space-y-4 p-4 sm:p-5"
          >
            <p className="rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2 text-xs text-[#334155]">
              Proses uap fisik fleksibel di lantai tanpa input sistem. Batch dari Final QC baru otomatis terbit per ukuran &amp; grade.
            </p>

            {selectedRow && selectedSizeRef ? (
              <div className="rounded-xl border border-alora-border bg-alora-linen/60 px-3.5 py-2.5 text-xs tabular-nums text-[#334155]">
                <div className="font-semibold text-[#14171A]">
                  <span className="text-alora-navy">{selectedRow.spk?.spkCode}</span> • {selectedRow.motif?.motifName ?? selectedRow.spkMotif.motifId}
                </div>
                <div className="mt-0.5">
                  Acuan Potong: <strong className="text-alora-navy">{selectedSizeRef}</strong> (Belum Label: {selectedRow.available} Pcs)
                </div>
              </div>
            ) : null}

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="steam-pcs" className="text-xs font-semibold text-[#14171A]">
                  Jumlah Label Batch (Pcs)
                </label>
                {(selectedRow?.available ?? 0) > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSteamedPcs(selectedRow?.available ?? 0)}
                    className="inline-flex min-h-10 items-center rounded-lg border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-bold tabular-nums text-alora-navy hover:bg-white"
                  >
                    Isi Maks ({selectedRow?.available})
                  </button>
                ) : null}
              </div>
              <NumericInput
                id="steam-pcs" name="steamedPcs" value={steamedPcs} onChange={setSteamedPcs}
                min={1} max={Math.max(1, selectedRow?.available ?? 1)} showStepper
                disabled={!canWrite || (selectedRow?.available ?? 0) <= 0}
                ariaLabel="Jumlah Label Batch (Pcs)" inputClassName="rounded-xl font-bold text-[#14171A]"
              />
            </div>

            <div>
              <div id="steam-tracking-mode-group" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                Pelacakan QR Gudang Jadi
              </div>
              <div role="radiogroup" aria-labelledby="steam-tracking-mode-group" className="alora-choice-group grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <AtelierChoiceCard mode="radio" selected={trackingMode === 'batch'} onSelect={() => setTrackingMode('batch')} label="Per-Batch (Karung / PO)" subtitle="1 QR Master Batch" className="min-h-14" />
                <AtelierChoiceCard mode="radio" selected={trackingMode === 'per_pcs'} onSelect={() => setTrackingMode('per_pcs')} label="Per-Pcs (Polybag)" subtitle="QR unik tiap pcs" className="min-h-14" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="steam-size-label" className="mb-1 block text-xs font-semibold text-[#14171A]">Ukuran</label>
                <AloraSelect id="steam-size-label" aria-label="Ukuran Barang Jadi" value={effectiveSizeLabel} onChange={(e) => setSizeLabel(e.target.value as GarmentSize | 'MIX')} disabled={!canWrite || isSelectedAllSizeOnly} className="min-w-0 w-full font-semibold">
                  {availableSizeLabels.map((sz) => (
                    <option key={sz} value={sz}>{formatGarmentSizeOptionLabel(sz)}</option>
                  ))}
                </AloraSelect>
              </div>
              <div>
                <label htmlFor="steam-rack-location" className="mb-1 block text-xs font-semibold text-[#14171A]">Rak Tujuan</label>
                <input
                  id="steam-rack-location" name="steamRackLocation" type="text" autoComplete="off" disabled={!canWrite}
                  value={rackLocation} onChange={(e) => setRackLocation(e.target.value.toUpperCase())} placeholder="BP-FG-A1"
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 font-mono text-xs font-bold uppercase text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || (selectedRow?.available ?? 0) <= 0 || steamedPcs <= 0 || steamedPcs > (selectedRow?.available ?? 0)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
            >
              <PackageCheck className="h-4 w-4" aria-hidden="true" /> Terbitkan Label &amp; Antrean FG
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-5">
      <SteamBatchHistoryCard
        canPrintQr={canPrintQr} spks={spks} spkMotifs={spkMotifs} models={models}
        fabricMotifs={fabricMotifs} fgBatches={fgBatches} fgUnits={fgUnits} warehouses={warehouses} onPrintLabels={onPrintThermalLabels}
      />

      <RejectQuarantineCard
        canWrite={canWrite} rejectRecords={rejectRecords} spks={spks} spkMotifs={spkMotifs}
        models={models} fabricMotifs={fabricMotifs} workers={workers} qcInspections={qcInspections}
        onUpdateRejectDisposition={onUpdateRejectDisposition} onFeedback={onFeedback} afterServerConfirm={afterServerConfirm}
      />

      {canWrite ? (
        <details open={totalUnlabeledAvailable > 0} className="group rounded-2xl border border-alora-border bg-white shadow-2xs">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 rounded-2xl bg-alora-linen px-4 py-3.5 text-xs font-semibold text-[#14171A] sm:px-5">
            <span>Penerbitan Label Manual Susulan ({totalUnlabeledAvailable} Pcs belum berlabel)</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-alora-navy transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="border-t border-alora-border p-4 sm:p-5">
            {legacyQueueAndForm}
          </div>
        </details>
      ) : (
        legacyQueueAndForm
      )}

      {canWrite ? (
        <ConfirmDialog
          open={confirmOpen}
          title="Terbitkan Label Hasil QC?"
          description="Membuat antrean Scan-In Gudang Barang Jadi beserta label QR Direct Thermal."
          details={[
            { label: 'SPK / Motif', value: `${selectedRow?.spk?.spkCode ?? '-'} • ${selectedRow?.motif?.motifName ?? '-'}` },
            { label: 'Jumlah Label', value: `${steamedPcs} Pcs` },
            { label: 'Pelacakan QR', value: trackingMode === 'per_pcs' ? 'Per-Pcs Polybag' : 'Per-Batch Karung' },
            { label: 'Ukuran & Rak', value: `${formatGarmentSizeDisplay(effectiveSizeLabel)} • ${rackLocation || 'BP-FG-A1'}` },
            ...(selectedSizeRef ? [{ label: 'Acuan Potong', value: selectedSizeRef }] : []),
          ]}
          isSubmitting={isSubmitting}
          errorMessage={submitError}
          onConfirm={handleConfirmSteam}
          onCancel={() => { if (isSubmitting) return; clearSubmitError(); setConfirmOpen(false); }}
        />
      ) : null}
    </div>
  );
};
