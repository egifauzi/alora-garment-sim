import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FilePlus2, Plus, RotateCcw } from 'lucide-react';
import { isMultiWarehouseEnabled, type ActionResult, type FabricMotif, type FabricRoll, type FabricType, type MasterModel, type ProductionSpk, type UserProfile, type WarehouseSite } from '../../types';
import type { CreateSpkPayload } from '../../store/storeTypes';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { AloraSelect, ConfirmDialog, EmptyState, EntityThumbnail, MarqueeTextInput, NumericInput, StatusBadge } from '../../components/shared';
import type { AloraSelectOption } from '../../components/shared';
import { CLOSURE_LABEL } from './PhysicalModelModal';
import { SpkMotifRowsEditor, type MotifDraftRow } from './SpkMotifRowsEditor';
import {
  buildSpkMotifStockStatsMap, computePerWarehouseMotifRollBreakdown, formatSpkWarehouseCodeName,
  resolveDefaultSpkProductionWarehouseId, resolveSpkProductionWarehouses,
} from './spkCreateWarehouseHelper';
import { clearSpkCreateDraft, resolveInitialSpkCreateState, resolveSpkTitikFloor, writeSpkCreateDraft } from './spkDraftCache';

export interface CreateSpkFormCardProps {
  canWrite: boolean;
  models: MasterModel[];
  fabricTypes: FabricType[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  currentUser?: UserProfile | null;
  warehouses?: readonly WarehouseSite[];
  datasetEpoch?: number;
  selectedModelIdExternal?: string | null;
  onOpenNewModelModal: () => void;
  onCancel?: () => void;
  onCreateSpk: (payload: CreateSpkPayload) => ActionResult<ProductionSpk>;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  onCreatedSuccess?: () => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

export const CreateSpkFormCard: React.FC<CreateSpkFormCardProps> = ({
  canWrite, models, fabricTypes, fabricMotifs, fabricRolls, currentUser: currentUserProp, warehouses: warehousesProp,
  datasetEpoch = 0, selectedModelIdExternal, onOpenNewModelModal, onCancel, onCreateSpk,
  onFeedback, onCreatedSuccess, afterServerConfirm,
}) => {
  const store = useOptionalAloraStore();
  const showMultiWh = store ? isMultiWarehouseEnabled(store.companySettings) : true;
  const currentUser = currentUserProp !== undefined ? currentUserProp : store?.currentUser ?? null;
  const warehouses = warehousesProp ?? store?.warehouses;
  const createMut = useConfirmedMutation(afterServerConfirm);
  const productionWarehouses = useMemo(() => resolveSpkProductionWarehouses(currentUser, warehouses), [currentUser, warehouses]);
  const activeModels = useMemo(() => models.filter((m) => m.isActive), [models]);
  const activeMotifs = useMemo(() => fabricMotifs.filter((m) => m.isActive), [fabricMotifs]);
  const initialState = useMemo(() => resolveInitialSpkCreateState(datasetEpoch, activeModels, activeMotifs), [datasetEpoch, activeModels, activeMotifs]);

  const [modelId, setModelId] = useState<string>(initialState.modelId);
  const [titikKancing, setTitikKancing] = useState<number>(initialState.titikKancing);
  const [warehouseId, setWarehouseId] = useState<string>(() => resolveDefaultSpkProductionWarehouseId(currentUser, warehouses));
  const [notes, setNotes] = useState(initialState.notes);
  const [motifRows, setMotifRows] = useState<MotifDraftRow[]>(initialState.motifRows);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const prevEpochRef = useRef(datasetEpoch);
  const skipNextPersistRef = useRef(false);

  const resetFormToDefaults = () => {
    clearSpkCreateDraft();
    skipNextPersistRef.current = true;
    const firstModel = activeModels[0];
    setModelId(firstModel?.id ?? '');
    setTitikKancing(resolveSpkTitikFloor(firstModel));
    setNotes('');
    setMotifRows(
      activeMotifs[0] ? [{ rowKey: `row-${Date.now()}`, motifId: activeMotifs[0].id, targetRolls: 1 }] : []
    );
  };

  useEffect(() => {
    if (prevEpochRef.current === datasetEpoch) return;
    prevEpochRef.current = datasetEpoch;
    resetFormToDefaults();
  }, [datasetEpoch, activeModels, activeMotifs]);

  useEffect(() => {
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    if (!modelId && motifRows.length === 0 && !notes) return;
    writeSpkCreateDraft({ datasetEpoch, modelId, titikKancing, notes, motifRows });
  }, [datasetEpoch, modelId, titikKancing, notes, motifRows]);

  useEffect(() => {
    if (!activeModels.some((m) => m.id === modelId)) {
      const first = activeModels[0];
      setModelId(first?.id ?? '');
      setTitikKancing(resolveSpkTitikFloor(first));
    }
  }, [activeModels, modelId]);

  useEffect(() => {
    setMotifRows((prev) => {
      const valid = prev.filter((r) => activeMotifs.some((m) => m.id === r.motifId));
      if (valid.length === prev.length && valid.length > 0) return prev;
      if (valid.length > 0) return valid;
      return activeMotifs[0]
        ? [{ rowKey: 'row-init', motifId: activeMotifs[0].id, targetRolls: 1 }]
        : [];
    });
  }, [activeMotifs]);

  useEffect(() => {
    if (!selectedModelIdExternal) return;
    const m = activeModels.find((item) => item.id === selectedModelIdExternal);
    if (m) {
      setModelId(m.id);
      setTitikKancing(resolveSpkTitikFloor(m));
    }
  }, [selectedModelIdExternal, activeModels]);

  const selectedModel = useMemo(
    () => activeModels.find((m) => m.id === modelId) ?? activeModels[0],
    [activeModels, modelId]
  );

  useEffect(() => {
    setWarehouseId((prev) =>
      productionWarehouses.some((w) => w.id === prev) ? prev : resolveDefaultSpkProductionWarehouseId(currentUser, warehouses),
    );
  }, [currentUser?.id, currentUser?.defaultWarehouseId, productionWarehouses, warehouses]);

  const motifStockStats = useMemo(
    () => buildSpkMotifStockStatsMap({ activeMotifs, fabricRolls, fabricTypes }),
    [activeMotifs, fabricRolls, fabricTypes],
  );

  const handleModelChange = (nextId: string) => {
    setModelId(nextId);
    const m = activeModels.find((item) => item.id === nextId);
    if (m) setTitikKancing(resolveSpkTitikFloor(m));
  };

  const handleAddMotifRow = () => {
    const usedIds = new Set(motifRows.map((r) => r.motifId));
    const available = activeMotifs.find((m) => !usedIds.has(m.id));
    if (!available) return;
    setMotifRows((prev) => [...prev, { rowKey: `row-${Date.now()}-${prev.length}`, motifId: available.id, targetRolls: 1 }]);
  };

  const modelSelectOptions = useMemo<AloraSelectOption[]>(
    () => activeModels.map((m) => ({
      value: m.id, label: `${m.modelCode} — ${m.modelName}`, sublabel: `${m.category} • ${CLOSURE_LABEL[m.closureType]}`,
      thumbnailSrc: m.samplePhotoUrl, thumbnailAlt: m.modelName, thumbnailColorHint: m.category, thumbnailInitials: m.modelCode, showThumbnail: true,
    })),
    [activeModels],
  );
  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || !selectedModel) return;
    if (motifRows.length === 0) return onFeedback({ ok: false, text: 'Tambahkan minimal 1 motif kain pada SPK.' });
    if (new Set(motifRows.map((r) => r.motifId)).size !== motifRows.length) return onFeedback({ ok: false, text: 'Motif kain duplikat dalam satu SPK tidak diizinkan.' });
    if (motifRows.some((r) => !Number.isInteger(r.targetRolls) || r.targetRolls <= 0)) return onFeedback({ ok: false, text: 'Target Roll setiap motif minimal 1 Roll.' });
    if (selectedModel.closureType === 'button' && (!Number.isFinite(titikKancing) || Math.floor(titikKancing) < 1)) {
      setTitikKancing(1);
      return onFeedback({ ok: false, text: 'Model berkancing wajib memiliki minimal 1 titik kancing pada SPK.' });
    }
    createMut.clearSubmitError();
    setConfirmOpen(true);
  };

  const handleConfirmCreate = () => {
    if (!selectedModel) return;
    const payload: CreateSpkPayload = {
      modelId: selectedModel.id,
      titikKancing: resolveSpkTitikFloor(selectedModel, titikKancing),
      warehouseId: warehouseId || undefined,
      notes: notes.trim() || undefined,
      motifs: motifRows.map((r) => ({ motifId: r.motifId, targetRolls: Math.max(1, Math.floor(r.targetRolls)) })),
    };
    createMut.runConfirmedMutation({
      mutate: () => onCreateSpk(payload),
      onConfirmed: (res) => {
        setConfirmOpen(false);
        onFeedback({ ok: true, text: res.message });
        resetFormToDefaults();
        onCreatedSuccess?.();
      },
      onRejected: (msg) => onFeedback({ ok: false, text: msg }),
    });
  };

  const totalTargetRolls = motifRows.reduce((s, r) => s + Math.max(0, r.targetRolls), 0);

  const spkWarnings = useMemo(
    () =>
      motifRows.flatMap((row) => {
        const stat = motifStockStats.get(row.motifId);
        const avail = stat?.inStockRolls ?? 0;
        if (row.targetRolls <= avail) return [];
        const mCode = activeMotifs.find((m) => m.id === row.motifId)?.motifCode ?? row.motifId;
        return [
          `Target melebihi stok rak pada ${mCode} (target ${row.targetRolls} roll, tersedia ${avail} roll) — SPK tetap dapat diterbitkan sebagai rencana; kontrol stok berlaku saat scan-out rak.`,
        ];
      }),
    [motifRows, motifStockStats, activeMotifs]
  );

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="flex items-center gap-2">
          <FilePlus2 className="h-4 w-4 text-alora-navy" />
          <h2 className="alora-type-subheading">Buat SPK Baru — Cutting Multi-Motif</h2>
        </div>
        {canWrite ? (
          <div className="alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2">
            <button
              type="button"
              onClick={onOpenNewModelModal}
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-navy bg-white px-2 py-2 text-[0.6875rem] sm:px-3.5 sm:text-xs font-semibold text-alora-navy hover:bg-alora-stone"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" /> Model Baru
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] sm:px-3.5 sm:text-xs font-semibold text-[#334155] hover:bg-alora-stone"
              >
                Tutup Form
              </button>
            )}
          </div>
        ) : null}
      </div>

      {!canWrite ? (
        <div className="p-4 text-xs text-[#334155] sm:p-5">
          Penerbitan SPK dikhususkan bagi <strong className="text-[#14171A]">Koordinator Produksi</strong>.
        </div>
      ) : activeModels.length === 0 || activeMotifs.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title={
              activeModels.length === 0 && activeMotifs.length === 0
                ? 'Prasyarat SPK Belum Lengkap (0 Model, 0 Motif Kain)'
                : activeModels.length === 0
                  ? 'Belum Ada Model Pakaian Aktif (0 Model)'
                  : 'Belum Ada Motif Kain Aktif (0 Motif Kain)'
            }
            description={
              activeModels.length === 0 && activeMotifs.length === 0
                ? 'Saat ini tersedia 0 Model Pakaian aktif dan 0 Motif Kain aktif. Tambahkan minimal 1 Model Pakaian lalu terima minimal 1 Motif Kain di Gudang Kain sebelum membuat SPK.'
                : activeModels.length === 0
                  ? `Saat ini tersedia 0 Model Pakaian aktif (${activeMotifs.length} Motif Kain siap). Tambahkan minimal 1 Model Pakaian terlebih dahulu.`
                  : `Saat ini tersedia ${activeModels.length} Model Pakaian aktif, namun 0 Motif Kain aktif. Catat penerimaan roll kain pada menu Gudang Kain terlebih dahulu.`
            }
            action={
              activeModels.length === 0 ? (
                <button
                  type="button"
                  onClick={onOpenNewModelModal}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
                >
                  <Plus className="h-3.5 w-3.5" /> Tambah Model Baru
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <form onSubmit={handleSubmitForm} autoComplete="off" className="space-y-5 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className={showMultiWh ? 'md:col-span-4' : 'md:col-span-6'}>
              <label htmlFor="spk-create-model" className="mb-1 block text-xs font-semibold text-[#14171A]">Model Pakaian</label>
              <AloraSelect
                id="spk-create-model" aria-label="Model Pakaian" value={selectedModel?.id ?? ''}
                onChange={(e) => handleModelChange(e.target.value)} options={modelSelectOptions}
                searchable searchPlaceholder="Cari kode atau nama model..." showSelectedThumbnail className="w-full min-w-0 font-semibold"
              />
              {selectedModel && (
                <div className="mt-2 flex items-center gap-2">
                  <EntityThumbnail src={selectedModel.samplePhotoUrl} alt={selectedModel.modelName} fallbackCode={selectedModel.modelCode} size="md" />
                  <StatusBadge label={selectedModel.category} tone="neutral" />
                  <StatusBadge label={CLOSURE_LABEL[selectedModel.closureType]} tone={selectedModel.closureType === 'button' ? 'navy' : 'neutral'} />
                </div>
              )}
            </div>

            <div className="md:col-span-2">
              <label htmlFor="spk-create-titik-kancing" className="mb-1 block text-xs font-semibold text-[#14171A]">Titik Kancing / Pcs</label>
              <NumericInput
                id="spk-create-titik-kancing" name="titikKancing" showStepper
                min={selectedModel?.closureType === 'button' ? 1 : 0} max={30} disabled={selectedModel?.closureType !== 'button'}
                ariaLabel="Titik Kancing per Pcs" value={resolveSpkTitikFloor(selectedModel, titikKancing)}
                onChange={(nextVal) => setTitikKancing(resolveSpkTitikFloor(selectedModel, nextVal))}
                inputClassName="rounded-xl bg-white font-bold text-[#14171A] disabled:opacity-50"
              />
            </div>

            {showMultiWh ? (
              <div className="md:col-span-3">
                <label htmlFor="spk-create-warehouse" className="mb-1 block text-xs font-semibold text-[#14171A]">Lokasi Produksi SPK</label>
                <AloraSelect
                  id="spk-create-warehouse" aria-label="Lokasi Produksi SPK" value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)} className="w-full min-w-0 font-semibold"
                >
                  {productionWarehouses.map((wh) => (
                    <option key={wh.id} value={wh.id}>{wh.name} ({wh.code})</option>
                  ))}
                </AloraSelect>
              </div>
            ) : null}

            <div className={showMultiWh ? 'md:col-span-3' : 'md:col-span-4'}>
              <label htmlFor="spk-create-notes" className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan SPK (Opsional)</label>
              <MarqueeTextInput
                id="spk-create-notes" name="spkNotes" type="text" autoComplete="off" value={notes}
                onChange={(e) => setNotes(e.target.value)} placeholder="Prioritas seri ukuran / PO..."
                className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
              />
            </div>
          </div>

          <SpkMotifRowsEditor
            activeMotifs={activeMotifs}
            motifRows={motifRows}
            motifStockStats={motifStockStats}
            totalTargetRolls={totalTargetRolls}
            onAddRow={handleAddMotifRow}
            onChangeMotif={(rowKey, nextMotifId) =>
              setMotifRows((prev) => {
                const takenByOther = prev.some((r) => r.rowKey !== rowKey && r.motifId === nextMotifId);
                if (takenByOther) return prev;
                return prev.map((r) => (r.rowKey === rowKey ? { ...r, motifId: nextMotifId } : r));
              })
            }
            onChangeTargetRolls={(rowKey, nextTarget) =>
              setMotifRows((prev) => prev.map((r) => (r.rowKey === rowKey ? { ...r, targetRolls: nextTarget } : r)))
            }
            onRemoveRow={(rowKey) => setMotifRows((prev) => prev.filter((r) => r.rowKey !== rowKey))}
          />

          {showMultiWh ? (
            <div className="rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2.5 text-xs">
              <div className="font-semibold text-[#14171A]">Stok Roll Kain per Lokasi Gudang</div>
              <div className="mt-1 space-y-1 text-[#334155]">
                {motifRows.map((row) => {
                  const m = activeMotifs.find((item) => item.id === row.motifId);
                  const bd = computePerWarehouseMotifRollBreakdown({ motifId: row.motifId, fabricRolls, warehouses });
                  return (
                    <div key={row.rowKey} className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                      <span className="font-medium text-[#14171A]">{m?.motifCode ?? row.motifId} — {m?.motifName ?? ''}</span>
                      <span>{bd.summaryText}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={resetFormToDefaults}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs font-semibold text-[#334155] hover:bg-alora-linen"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Isian
            </button>
            <button
              type="submit"
              className="min-h-11 w-full rounded-xl bg-alora-navy px-6 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light sm:w-auto"
            >
              Terbitkan SPK ({totalTargetRolls} Roll)
            </button>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Terbitkan SPK Cutting Baru?"
        description="SPK akan masuk antrean Scan-Out Gudang Kain dan Meja Gelar Cutting."
        confirmLabel="Terbitkan SPK"
        details={[
          { label: 'Model Pakaian', value: selectedModel ? `${selectedModel.modelCode} — ${selectedModel.modelName}` : '-' },
          ...(showMultiWh ? [{ label: 'Lokasi Produksi SPK', value: formatSpkWarehouseCodeName(warehouseId, warehouses) }] : []),
          { label: 'Titik Kancing', value: `${resolveSpkTitikFloor(selectedModel, titikKancing)} Titik` },
          { label: 'Target Produksi', value: `${motifRows.length} Motif (${totalTargetRolls} Roll)` },
        ]}
        warnings={spkWarnings}
        isSubmitting={createMut.isSubmitting}
        errorMessage={createMut.submitError}
        onConfirm={handleConfirmCreate}
        onCancel={() => { if (!createMut.isSubmitting) { createMut.clearSubmitError(); setConfirmOpen(false); } }}
      />
    </div>
  );
};
