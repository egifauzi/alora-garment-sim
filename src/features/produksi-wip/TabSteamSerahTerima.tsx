import React, { useEffect, useMemo, useState } from 'react';
import { Flame, PackageCheck } from 'lucide-react';
import type {
  ActionResult,
  FabricMotif,
  FgTrackingMode,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  GarmentSize,
  MasterModel,
  ProductionSpk,
  QcInspection,
  SpkMotifItem,
  SteamEntry,
} from '../../types';
import {
  AloraSelect,
  buildSpkMotifSwatchStack,
  ConfirmDialog,
  EmptyState,
  EntityThumbnail,
  NumericInput,
  type ThermalLabelItem,
} from '../../components/shared';
import {
  buildThermalLabelsForBatch,
  SteamBatchHistoryCard,
} from './SteamBatchHistoryCard';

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
  onRecordSteamHandover: (params: {
    spkMotifId: string;
    steamedPcs: number;
    trackingMode: FgTrackingMode;
    sizeLabel?: GarmentSize | 'MIX';
    rackLocation?: string;
  }) => ActionResult<{ batch: FinishedGoodsBatch; units: FinishedGoodsUnit[] }>;
  onPrintThermalLabels: (items: ThermalLabelItem[]) => void;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
}

const SIZE_LABELS: Array<GarmentSize | 'MIX'> = ['MIX', 'ALL', 'S', 'M', 'L', 'XL'];

export const TabSteamSerahTerima: React.FC<TabSteamSerahTerimaProps> = ({
  canWrite,
  canPrintQr = true,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  qcInspections,
  steamEntries,
  fgBatches,
  fgUnits,
  onRecordSteamHandover,
  onPrintThermalLabels,
  onFeedback,
}) => {
  const motifSteamRows = useMemo(() => {
    return spkMotifs.map((sm) => {
      const spk = spks.find((s) => s.id === sm.spkId);
      const model = spk ? models.find((m) => m.id === spk.modelId) : undefined;
      const motif = fabricMotifs.find((f) => f.id === sm.motifId);
      const secondaryItems = model
        ? buildSpkMotifSwatchStack({
            spkId: sm.spkId,
            spkMotifs,
            fabricMotifs,
            activeSpkMotifId: sm.id,
          })
        : undefined;
      const passedA = qcInspections
        .filter((q) => q.spkMotifId === sm.id)
        .reduce((s, q) => s + q.passedGradeAPcs, 0);
      const steamed = steamEntries
        .filter((st) => st.spkMotifId === sm.id)
        .reduce((s, st) => s + st.steamedGradeAPcs, 0);
      const available = Math.max(0, passedA - steamed);
      return { spkMotif: sm, spk, model, motif, secondaryItems, passedA, steamed, available };
    });
  }, [spkMotifs, spks, models, fabricMotifs, qcInspections, steamEntries]);

  const [selectedSpkMotifId, setSelectedSpkMotifId] = useState<string>(
    () => motifSteamRows.find((r) => r.available > 0)?.spkMotif.id ?? motifSteamRows[0]?.spkMotif.id ?? ''
  );
  const [steamedPcs, setSteamedPcs] = useState<number>(0);
  const [trackingMode, setTrackingMode] = useState<FgTrackingMode>('batch');
  const [sizeLabel, setSizeLabel] = useState<GarmentSize | 'MIX'>('MIX');
  const [rackLocation, setRackLocation] = useState<string>('FG-A1');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const selectedRow = useMemo(
    () => motifSteamRows.find((r) => r.spkMotif.id === selectedSpkMotifId) ?? motifSteamRows[0],
    [motifSteamRows, selectedSpkMotifId]
  );

  useEffect(() => {
    if (!motifSteamRows.some((r) => r.spkMotif.id === selectedSpkMotifId)) {
      setSelectedSpkMotifId(
        motifSteamRows.find((r) => r.available > 0)?.spkMotif.id ??
          motifSteamRows[0]?.spkMotif.id ??
          ''
      );
    }
  }, [motifSteamRows, selectedSpkMotifId]);

  useEffect(() => {
    if (selectedRow) setSteamedPcs(selectedRow.available);
  }, [selectedRow?.spkMotif.id, selectedRow?.available]);

  const handleConfirmSteam = () => {
    setConfirmOpen(false);
    if (!selectedRow) return;
    const res = onRecordSteamHandover({
      spkMotifId: selectedRow.spkMotif.id,
      steamedPcs,
      trackingMode,
      sizeLabel,
      rackLocation: rackLocation.trim() || 'FG-A1',
    });
    onFeedback({ ok: res.ok, text: res.message });
    if (res.ok && res.data) {
      onPrintThermalLabels(
        buildThermalLabelsForBatch({
          batch: res.data.batch,
          units: res.data.units,
          spks,
          spkMotifs,
          models,
          fabricMotifs,
        })
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div
          className={`rounded-2xl border border-alora-border bg-white shadow-2xs ${
            canWrite ? 'lg:col-span-6' : 'lg:col-span-12'
          }`}
        >
          <div className="rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
            <h2 className="alora-type-subheading">Antrean Grade A Siap Uap</h2>
          </div>

          {motifSteamRows.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="Belum ada antrean barang Lolos QC Grade A."
                description="Hasil Final QC Grade A akan muncul di sini untuk proses uap dan serah terima."
              />
            </div>
          ) : (
            <div className="max-h-60 divide-y divide-alora-border overflow-y-auto lg:max-h-[460px]">
              {motifSteamRows.map((row) => {
                const isSelected = row.spkMotif.id === selectedRow?.spkMotif.id;
                const rowContent = (
                  <>
                    <div className="flex min-w-0 items-center gap-2.5">
                      <EntityThumbnail
                        src={row.model?.samplePhotoUrl}
                        alt={row.model?.modelName ?? row.spk?.spkCode ?? ''}
                        secondarySrc={row.motif?.photoUrl}
                        secondaryAlt={row.motif?.motifName}
                        secondaryItems={row.secondaryItems}
                        fallbackCode={row.model?.modelCode}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-[#14171A]">
                          <span className="font-mono font-bold text-alora-navy">{row.spk?.spkCode}</span> — {row.model?.modelName}
                        </div>
                        <div className="mt-0.5 text-[#334155]">{row.motif?.motifName} ({row.motif?.colorVariant})</div>
                        <div className="mt-0.5 text-xs tabular-nums text-[#334155]">
                          Lolos A: {row.passedA} • Sudah Uap: {row.steamed}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                        row.available > 0 ? 'bg-alora-success text-white' : 'bg-alora-linen text-[#334155]'
                      }`}
                    >
                      Siap Uap: {row.available}
                    </span>
                  </>
                );

                if (!canWrite) {
                  return (
                    <div
                      key={row.spkMotif.id}
                      className="flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs"
                    >
                      {rowContent}
                    </div>
                  );
                }

                return (
                  <button
                    key={row.spkMotif.id}
                    type="button"
                    onClick={() => setSelectedSpkMotifId(row.spkMotif.id)}
                    className={`alora-card-interactive flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs ${
                      isSelected ? 'border-l-4 border-l-alora-navy bg-alora-stone' : 'hover:bg-alora-linen'
                    }`}
                  >
                    {rowContent}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {canWrite && (
        <div className="rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-alora-navy" />
              <h2 className="alora-type-subheading">Serah Terima Gudang Jadi</h2>
            </div>
            <span className="rounded-full bg-alora-navy px-3 py-0.5 text-xs font-bold tabular-nums text-white">
              Siap Uap: {selectedRow?.available ?? 0} Pcs
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cap = selectedRow?.available ?? 0;
              if (!canWrite || steamedPcs <= 0 || steamedPcs > cap) {
                onFeedback({ ok: false, text: `Jumlah serah terima wajib 1 s/d ${cap} Pcs.` });
                return;
              }
              setConfirmOpen(true);
            }}
            className="space-y-4 p-4 sm:p-5"
          >
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#14171A]">Jumlah Selesai Uap (Pcs)</label>
                {canWrite && (selectedRow?.available ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => setSteamedPcs(selectedRow?.available ?? 0)}
                    className="inline-flex min-h-9 sm:min-h-8 items-center rounded-lg border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-bold tabular-nums text-alora-navy hover:bg-white"
                  >
                    Isi Maks ({selectedRow?.available})
                  </button>
                )}
              </div>
              <NumericInput
                value={steamedPcs}
                onChange={setSteamedPcs}
                min={1}
                max={Math.max(1, selectedRow?.available ?? 1)}
                showStepper
                disabled={!canWrite || (selectedRow?.available ?? 0) <= 0}
                ariaLabel="Jumlah Selesai Uap (Pcs)"
                inputClassName="rounded-xl font-bold text-[#14171A]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">Mode QR Gudang Jadi</label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setTrackingMode('batch')}
                  className={`min-h-14 rounded-xl border p-3 text-left text-xs transition ${
                    trackingMode === 'batch'
                      ? 'border-alora-navy bg-alora-navy text-white'
                      : 'border-alora-border-strong bg-alora-linen text-[#14171A]'
                  }`}
                >
                  <div className="font-bold">Per-Batch (Karung / PO)</div>
                  <div className={`mt-0.5 text-xs ${trackingMode === 'batch' ? 'text-white/80' : 'text-[#334155]'}`}>
                    1 QR Master Batch
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setTrackingMode('per_pcs')}
                  className={`min-h-14 rounded-xl border p-3 text-left text-xs transition ${
                    trackingMode === 'per_pcs'
                      ? 'border-alora-navy bg-alora-navy text-white'
                      : 'border-alora-border-strong bg-alora-linen text-[#14171A]'
                  }`}
                >
                  <div className="font-bold">Per-Pcs (Polybag)</div>
                  <div className={`mt-0.5 text-xs ${trackingMode === 'per_pcs' ? 'text-white/80' : 'text-[#334155]'}`}>
                    QR unik tiap pcs
                  </div>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14171A]">Ukuran</label>
                <AloraSelect
                  aria-label="Ukuran Barang Jadi"
                  value={sizeLabel}
                  onChange={(e) => setSizeLabel(e.target.value as GarmentSize | 'MIX')}
                  disabled={!canWrite}
                  className="min-w-0 w-full font-semibold"
                >
                  {SIZE_LABELS.map((sz) => (
                    <option key={sz} value={sz}>{sz === 'MIX' ? 'MIX (Campur)' : `Size ${sz}`}</option>
                  ))}
                </AloraSelect>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14171A]">Rak Tujuan</label>
                <input
                  type="text"
                  disabled={!canWrite}
                  value={rackLocation}
                  onChange={(e) => setRackLocation(e.target.value.toUpperCase())}
                  placeholder="FG-A1"
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 font-mono text-xs font-bold uppercase text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

            <div className="rounded-xl border border-alora-warning-border bg-alora-warning-soft px-3.5 py-2.5 text-xs font-medium text-alora-warning-ink">
              Tempel stiker QR pada polybag/karung <strong>setelah baju dingin dari uap</strong>.
            </div>

            {canWrite && (
              <button
                type="submit"
                disabled={(selectedRow?.available ?? 0) <= 0 || steamedPcs <= 0 || steamedPcs > (selectedRow?.available ?? 0)}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
              >
                <PackageCheck className="h-4 w-4" /> Serah Terima ke Gudang Jadi
              </button>
            )}
          </form>
        </div>
        )}
      </div>

      <SteamBatchHistoryCard
        canPrintQr={canPrintQr}
        spks={spks}
        spkMotifs={spkMotifs}
        models={models}
        fabricMotifs={fabricMotifs}
        fgBatches={fgBatches}
        fgUnits={fgUnits}
        onPrintLabels={onPrintThermalLabels}
      />

      {canWrite && (
        <ConfirmDialog
          open={confirmOpen}
          title="Serah Terima ke Gudang Jadi?"
          description="Membuat antrean Scan-In Gudang Barang Jadi beserta label QR Direct Thermal."
          details={[
            { label: 'SPK / Motif', value: `${selectedRow?.spk?.spkCode ?? '-'} — ${selectedRow?.motif?.motifName ?? '-'}` },
            { label: 'Jumlah Uap', value: `${steamedPcs} Pcs` },
            { label: 'Mode QR', value: trackingMode === 'per_pcs' ? 'Per-Pcs Polybag' : 'Per-Batch Karung' },
            { label: 'Ukuran & Rak', value: `${sizeLabel} • ${rackLocation || 'FG-A1'}` },
          ]}
          onConfirm={handleConfirmSteam}
          onCancel={() => setConfirmOpen(false)}
        />
      )}
    </div>
  );
};
