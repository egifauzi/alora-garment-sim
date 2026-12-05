import React, { useEffect, useMemo, useState } from 'react';
import { FilePlus2, Plus, Trash2 } from 'lucide-react';
import type {
  ActionResult,
  FabricMotif,
  FabricRoll,
  FabricType,
  MasterModel,
  ProductionSpk,
} from '../../types';
import type { CreateSpkPayload } from '../../store/storeTypes';
import { formatQty } from '../../utils/formatters';
import { ConfirmDialog, EmptyState, EntityThumbnail, NumericInput, StatusBadge } from '../../components/shared';
import { CLOSURE_LABEL } from './PhysicalModelModal';

export interface CreateSpkFormCardProps {
  canWrite: boolean;
  models: MasterModel[];
  fabricTypes: FabricType[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  selectedModelIdExternal?: string | null;
  onOpenNewModelModal: () => void;
  onCreateSpk: (payload: CreateSpkPayload) => ActionResult<ProductionSpk>;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  onCreatedSuccess?: () => void;
}

interface MotifDraftRow {
  rowKey: string;
  motifId: string;
  targetRolls: number;
}

export const CreateSpkFormCard: React.FC<CreateSpkFormCardProps> = ({
  canWrite,
  models,
  fabricTypes,
  fabricMotifs,
  fabricRolls,
  selectedModelIdExternal,
  onOpenNewModelModal,
  onCreateSpk,
  onFeedback,
  onCreatedSuccess,
}) => {
  const activeModels = useMemo(() => models.filter((m) => m.isActive), [models]);
  const activeMotifs = useMemo(() => fabricMotifs.filter((m) => m.isActive), [fabricMotifs]);

  const [modelId, setModelId] = useState<string>(activeModels[0]?.id ?? '');
  const [titikKancing, setTitikKancing] = useState<number>(activeModels[0]?.titikKancing ?? 0);
  const [notes, setNotes] = useState('');
  const [motifRows, setMotifRows] = useState<MotifDraftRow[]>(() =>
    activeMotifs[0] ? [{ rowKey: 'row-1', motifId: activeMotifs[0].id, targetRolls: 1 }] : []
  );
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!activeModels.some((m) => m.id === modelId)) {
      const first = activeModels[0];
      setModelId(first?.id ?? '');
      setTitikKancing(first?.closureType === 'button' ? first.titikKancing : 0);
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
      setTitikKancing(m.closureType === 'button' ? m.titikKancing : 0);
    }
  }, [selectedModelIdExternal, activeModels]);

  const selectedModel = useMemo(
    () => activeModels.find((m) => m.id === modelId) ?? activeModels[0],
    [activeModels, modelId]
  );

  const motifStockStats = useMemo(() => {
    const map = new Map<string, { inStockRolls: number; inStockYards: number; pendingRolls: number; fabricName: string }>();
    for (const m of activeMotifs) {
      const rolls = fabricRolls.filter((r) => r.motifId === m.id);
      const inStock = rolls.filter((r) => r.status === 'in_stock');
      const pending = rolls.filter((r) => r.status === 'pending_scan_in');
      const ft = fabricTypes.find((f) => f.id === m.fabricTypeId);
      map.set(m.id, {
        inStockRolls: inStock.length,
        inStockYards: inStock.reduce((s, r) => s + r.yardInitial, 0),
        pendingRolls: pending.length,
        fabricName: ft?.name ?? m.fabricTypeId,
      });
    }
    return map;
  }, [activeMotifs, fabricRolls, fabricTypes]);

  const handleModelChange = (nextId: string) => {
    setModelId(nextId);
    const m = activeModels.find((item) => item.id === nextId);
    if (m) setTitikKancing(m.closureType === 'button' ? m.titikKancing : 0);
  };

  const handleAddMotifRow = () => {
    const usedIds = new Set(motifRows.map((r) => r.motifId));
    const available = activeMotifs.find((m) => !usedIds.has(m.id)) ?? activeMotifs[0];
    if (!available) return;
    setMotifRows((prev) => [...prev, { rowKey: `row-${Date.now()}-${prev.length}`, motifId: available.id, targetRolls: 1 }]);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || !selectedModel) return;
    if (motifRows.length === 0) {
      onFeedback({ ok: false, text: 'Tambahkan minimal 1 motif kain pada SPK.' });
      return;
    }
    if (new Set(motifRows.map((r) => r.motifId)).size !== motifRows.length) {
      onFeedback({ ok: false, text: 'Motif kain duplikat dalam satu SPK tidak diizinkan.' });
      return;
    }
    if (motifRows.some((r) => !Number.isInteger(r.targetRolls) || r.targetRolls <= 0)) {
      onFeedback({ ok: false, text: 'Target Roll setiap motif minimal 1 Roll.' });
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmCreate = () => {
    setConfirmOpen(false);
    if (!selectedModel) return;
    const res = onCreateSpk({
      modelId: selectedModel.id,
      titikKancing: selectedModel.closureType === 'button' ? Math.max(0, Math.floor(titikKancing)) : 0,
      notes: notes.trim() || undefined,
      motifs: motifRows.map((r) => ({ motifId: r.motifId, targetRolls: Math.max(1, Math.floor(r.targetRolls)) })),
    });
    onFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setNotes('');
      setMotifRows(activeMotifs[0] ? [{ rowKey: `row-${Date.now()}`, motifId: activeMotifs[0].id, targetRolls: 1 }] : []);
      if (onCreatedSuccess) onCreatedSuccess();
    }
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
          `Target melebihi stok rak pada ${mCode}: target ${row.targetRolls} roll, tersedia ${avail} roll di rak.`,
        ];
      }),
    [motifRows, motifStockStats, activeMotifs]
  );

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="flex items-center gap-2">
          <FilePlus2 className="h-4 w-4 text-alora-navy" />
          <h2 className="font-display text-sm font-bold text-[#14171A]">Buat SPK Cutting Multi-Motif</h2>
          {!canWrite && <StatusBadge label="Mode Baca" tone="neutral" />}
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={onOpenNewModelModal}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-alora-navy bg-white px-3.5 py-2 text-xs font-semibold text-alora-navy hover:bg-alora-stone"
          >
            <Plus className="h-3.5 w-3.5" /> Model Baru
          </button>
        )}
      </div>

      {!canWrite ? (
        <div className="p-4 text-xs text-[#334155] sm:p-5">
          Penerbitan SPK dikhususkan bagi <strong className="text-[#14171A]">Koordinator Produksi</strong>.
        </div>
      ) : activeModels.length === 0 || activeMotifs.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Data Master Belum Lengkap"
            description="Pastikan minimal 1 Model Pakaian dan 1 Motif Kain Gudang sudah terdaftar sebelum membuat SPK."
          />
        </div>
      ) : (
        <form onSubmit={handleSubmitForm} className="space-y-5 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-5">
              <label className="mb-1 block text-xs font-semibold text-[#14171A]">Model Pakaian</label>
              <select
                value={selectedModel?.id ?? ''}
                onChange={(e) => handleModelChange(e.target.value)}
                className="min-h-11 min-w-0 w-full appearance-none rounded-xl border border-alora-border-strong bg-alora-linen py-2 pr-9 pl-3.5 text-xs font-semibold text-[#14171A] focus:border-alora-navy focus:bg-white focus:outline-none"
              >
                {activeModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.modelCode} — {m.modelName} ({CLOSURE_LABEL[m.closureType]})
                  </option>
                ))}
              </select>
              {selectedModel && (
                <div className="mt-2 flex items-center gap-2">
                  <EntityThumbnail
                    src={selectedModel.samplePhotoUrl}
                    alt={selectedModel.modelName}
                    fallbackCode={selectedModel.modelCode}
                    size="md"
                  />
                  <StatusBadge label={selectedModel.category} tone="neutral" />
                  <StatusBadge label={CLOSURE_LABEL[selectedModel.closureType]} tone={selectedModel.closureType === 'button' ? 'navy' : 'neutral'} />
                </div>
              )}
            </div>

            <div className="md:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-[#14171A]">Titik Kancing / Pcs</label>
              <NumericInput
                showStepper
                min={0}
                max={30}
                disabled={selectedModel?.closureType !== 'button'}
                ariaLabel="Titik Kancing per Pcs"
                value={selectedModel?.closureType === 'button' ? titikKancing : 0}
                onChange={setTitikKancing}
                inputClassName="rounded-xl bg-alora-linen font-bold text-[#14171A] disabled:opacity-50"
              />
            </div>

            <div className="md:col-span-4">
              <label className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan SPK (Opsional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Prioritas seri ukuran / PO..."
                className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-alora-border bg-alora-linen p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-[#14171A]">
                  Daftar Motif Kain
                </span>
                <span className="rounded-full bg-alora-navy px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white">
                  {motifRows.length} Motif • {totalTargetRolls} Roll
                </span>
              </div>
              <button
                type="button"
                disabled={motifRows.length >= activeMotifs.length}
                onClick={handleAddMotifRow}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-[#14171A] hover:bg-alora-stone disabled:opacity-45"
              >
                <Plus className="h-3.5 w-3.5" /> Tambah Motif
              </button>
            </div>

            <div className="space-y-2.5">
              {motifRows.map((row) => {
                const stat = motifStockStats.get(row.motifId);
                const selectedMotif = activeMotifs.find((m) => m.id === row.motifId);
                const overStock = stat && row.targetRolls > stat.inStockRolls;
                return (
                  <div
                    key={row.rowKey}
                    className="grid grid-cols-1 items-center gap-3 rounded-xl border border-alora-border bg-white p-3 md:grid-cols-12"
                  >
                    <div className="md:col-span-5">
                      <label className="mb-1 block text-[11px] font-semibold text-[#334155] md:hidden">Motif Kain</label>
                      <div className="flex items-center gap-2.5">
                        <EntityThumbnail
                          src={selectedMotif?.photoUrl}
                          alt={selectedMotif?.motifName ?? row.motifId}
                          fallbackCode={selectedMotif?.motifCode}
                          size="md"
                        />
                        <select
                          value={row.motifId}
                          onChange={(e) =>
                            setMotifRows((prev) => prev.map((r) => (r.rowKey === row.rowKey ? { ...r, motifId: e.target.value } : r)))
                          }
                          className="min-h-11 min-w-0 flex-1 appearance-none rounded-xl border border-alora-border-strong bg-alora-linen py-2 pr-9 pl-3 text-xs font-semibold text-[#14171A]"
                        >
                          {activeMotifs.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.motifCode} — {m.motifName} ({m.colorVariant})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between md:col-span-3 md:justify-end">
                      <span className="text-[11px] text-[#334155] md:hidden">Stok Gudang:</span>
                      <div className="text-right font-mono text-xs tabular-nums">
                        <span className={(stat?.inStockRolls ?? 0) === 0 ? 'font-bold text-alora-danger' : 'font-bold text-[#14171A]'}>
                          {stat?.inStockRolls ?? 0} Roll
                        </span>{' '}
                        <span className="text-[#334155]">({formatQty(stat?.inStockYards ?? 0, 'yd')})</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 md:col-span-4 md:justify-end">
                      <span className="text-[11px] font-semibold text-[#14171A] md:hidden">Target Roll:</span>
                      <div className="flex items-center gap-2">
                        <NumericInput
                          showStepper
                          min={1}
                          max={99}
                          ariaLabel={`Target Roll untuk ${selectedMotif?.motifCode ?? row.motifId}`}
                          value={row.targetRolls}
                          onChange={(next) =>
                            setMotifRows((prev) =>
                              prev.map((r) => (r.rowKey === row.rowKey ? { ...r, targetRolls: next } : r))
                            )
                          }
                          className="w-40"
                          inputClassName={`rounded-xl px-2 text-xs font-bold ${
                            overStock ? 'border-alora-warning-border bg-alora-warning-soft text-alora-warning-ink' : 'bg-alora-linen text-[#14171A]'
                          }`}
                        />
                        <button
                          type="button"
                          disabled={motifRows.length <= 1}
                          onClick={() => setMotifRows((prev) => prev.filter((r) => r.rowKey !== row.rowKey))}
                          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-alora-border text-[#334155] hover:bg-alora-danger-soft hover:text-alora-danger disabled:opacity-30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    {overStock && (
                      <div className="rounded-lg border border-alora-warning-border bg-alora-warning-soft px-2.5 py-1.5 text-[11px] font-medium text-alora-warning-ink md:col-span-12">
                        Target melebihi stok rak: {stat.inStockRolls} roll tersedia
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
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
          { label: 'Titik Kancing', value: `${selectedModel?.closureType === 'button' ? titikKancing : 0} Titik` },
          { label: 'Target Produksi', value: `${motifRows.length} Motif (${totalTargetRolls} Roll)` },
        ]}
        warnings={spkWarnings}
        onConfirm={handleConfirmCreate}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};
