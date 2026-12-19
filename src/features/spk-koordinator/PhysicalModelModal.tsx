import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Layers, Trash2, X } from 'lucide-react';
import type { ActionResult, ClosureType, MasterModel } from '../../types';
import type { UpsertModelPayload } from '../../store/storeTypes';
import { compressImageFile } from '../../utils/imageCompressor';
import { AtelierChoiceCard, ConfirmDialog, MarqueeTextInput, NumericInput } from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { CLOSURE_LABEL } from './ModelCatalogPanel';

export { CLOSURE_LABEL } from './ModelCatalogPanel';

const CLOSURE_OPTIONS: Array<{ value: ClosureType; label: string }> = [
  { value: 'button', label: 'Kancing' },
  { value: 'zipper', label: 'Resleting' },
  { value: 'none', label: 'Tanpa Bukaan' },
];

export function resolvePhysicalModelFocusSelector(
  editTarget?: MasterModel | null,
): '#modelCode' | '#modelName' {
  return editTarget ? '#modelName' : '#modelCode';
}

export interface PhysicalModelModalProps {
  open: boolean;
  canWrite: boolean;
  models: MasterModel[];
  initialEditModel?: MasterModel | null;
  onUpsertModel: (payload: UpsertModelPayload) => ActionResult<MasterModel>;
  onSavedModel?: (model: MasterModel) => void;
  onClose: () => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

export const PhysicalModelModal: React.FC<PhysicalModelModalProps> = ({
  open, canWrite, models, initialEditModel, onUpsertModel, onSavedModel, onClose, afterServerConfirm,
}) => {
  const {
    isSubmitting: isConfirming,
    submitError,
    clearSubmitError,
    runConfirmedMutation,
  } = useConfirmedMutation(afterServerConfirm);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [modelCode, setModelCode] = useState('');
  const [modelName, setModelName] = useState('');
  const [category, setCategory] = useState('');
  const [samplePhotoUrl, setSamplePhotoUrl] = useState('');
  const [photoInfo, setPhotoInfo] = useState<string | null>(null);
  const [closureType, setClosureType] = useState<ClosureType>('button');
  const [titikKancing, setTitikKancing] = useState<number>(5);
  const [compressing, setCompressing] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: false; text: string } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const codeInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const loadModelIntoForm = (target?: MasterModel | null) => {
    setFeedback(null);
    setPhotoInfo(null);
    clearSubmitError();
    setConfirmOpen(false);
    if (!target) {
      setEditingId(undefined);
      setModelCode(`MDL-${String(models.length + 1).padStart(3, '0')}`);
      setModelName('');
      setCategory('Reguler');
      setSamplePhotoUrl('');
      setClosureType('button');
      setTitikKancing(5);
      return;
    }
    setEditingId(target.id);
    setModelCode(target.modelCode);
    setModelName(target.modelName);
    setCategory(target.category);
    setSamplePhotoUrl(target.samplePhotoUrl || '');
    setClosureType(target.closureType);
    setTitikKancing(target.closureType === 'button' ? target.titikKancing : 0);
  };

  useEffect(() => {
    if (!open) return;
    loadModelIntoForm(initialEditModel);
  }, [open, initialEditModel]);

  const handleCloseSafe = () => {
    if (isConfirming) return;
    clearSubmitError();
    setConfirmOpen(false);
    onClose();
  };

  useModalDialogA11y({
    open,
    containerRef: dialogRef,
    onClose: handleCloseSafe,
    locked: isConfirming,
    initialFocusRef: canWrite
      ? resolvePhysicalModelFocusSelector(initialEditModel) === '#modelName'
        ? nameInputRef
        : codeInputRef
      : undefined,
  });

  if (!open) return null;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    setFeedback(null);
    try {
      const res = await compressImageFile(file, 900, 0.78);
      setSamplePhotoUrl(res.dataUrl);
      setPhotoInfo(`Foto terkompresi ${res.width}x${res.height}px (${Math.max(1, Math.round(res.sizeBytes / 1024))} KB)`);
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Gagal mengompresi foto sampel.' });
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const handleClosureSelect = (nextType: ClosureType) => {
    setClosureType(nextType);
    if (nextType !== 'button') setTitikKancing(0);
    else if (titikKancing <= 0) setTitikKancing(5);
  };

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    const normalizedCode = modelCode.trim().toUpperCase();
    if (!normalizedCode || !modelName.trim()) {
      setFeedback({ ok: false, text: 'Kode Model dan Nama Model wajib diisi.' });
      return;
    }
    const dupModel = models.find(
      (m) => m.id !== editingId && m.modelCode.trim().toUpperCase() === normalizedCode
    );
    if (dupModel) {
      setFeedback({
        ok: false,
        text: `Kode model ${normalizedCode} sudah digunakan oleh ${dupModel.modelName}.`,
      });
      return;
    }
    if (closureType === 'button' && (!Number.isInteger(titikKancing) || titikKancing <= 0)) {
      setFeedback({ ok: false, text: 'Bukaan Kancing wajib memiliki Titik Kancing >= 1.' });
      return;
    }
    setFeedback(null);
    clearSubmitError();
    setConfirmOpen(true);
  };

  const handleConfirmSave = () => {
    if (isConfirming) return;
    const existing = editingId ? models.find((m) => m.id === editingId) : undefined;
    const payload: UpsertModelPayload = {
      id: existing?.id,
      modelCode: modelCode.trim().toUpperCase(),
      modelName: modelName.trim(),
      category: category.trim() || 'Reguler',
      samplePhotoUrl,
      closureType,
      titikKancing: closureType === 'button' ? Math.max(1, Math.floor(titikKancing)) : 0,
      sewingRateRp: existing?.sewingRateRp ?? 0,
      cmtRateRp: existing?.cmtRateRp ?? 0,
      lubangRatePerTitikRp: existing?.lubangRatePerTitikRp ?? 0,
      pasangRatePerTitikRp: existing?.pasangRatePerTitikRp ?? 0,
      sellingPriceEstimateRp: existing?.sellingPriceEstimateRp ?? 0,
    };
    runConfirmedMutation({
      mutate: () => onUpsertModel(payload),
      onConfirmed: (res) => {
        setConfirmOpen(false);
        if (res.data && onSavedModel) onSavedModel(res.data);
        onClose();
      },
      onRejected: (msg) => {
        setFeedback({ ok: false, text: msg });
      },
    });
  };

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingId ? 'Edit Model Fisik' : 'Tambah Model Produk'}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="alora-modal-enter flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between rounded-t-2xl border-b border-alora-border bg-alora-navy px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-alora-gold" />
            <h3 className="font-display text-sm font-semibold">
              {editingId ? 'Edit Model Fisik' : 'Tambah Model Produk'}
            </h3>
          </div>
          <button
            type="button"
            disabled={isConfirming}
            onClick={handleCloseSafe}
            aria-label="Tutup form model produk"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleRequestSubmit} autoComplete="off" className="space-y-3.5 overflow-y-auto p-5">
          {feedback && (
            <div
              role="alert"
              className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink"
            >
              {feedback.text}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="modelCode" className="mb-1 block text-xs font-semibold text-[#14171A]">Kode Model</label>
              <input
                id="modelCode"
                ref={codeInputRef}
                type="text"
                autoComplete="off"
                name="modelCode"
                aria-required="true"
                disabled={!canWrite}
                value={modelCode}
                onChange={(e) => {
                  setFeedback(null);
                  setModelCode(e.target.value.toUpperCase());
                }}
                placeholder="MDL-MLS"
                className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 font-mono text-xs font-bold uppercase text-[#14171A] focus:border-alora-navy focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="physical-model-category" className="mb-1 block text-xs font-semibold text-[#14171A]">Kategori</label>
              <MarqueeTextInput
                id="physical-model-category"
                type="text"
                autoComplete="off"
                name="modelCategory"
                disabled={!canWrite}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Oneset / Gamis / Tunik"
                className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="modelName" className="mb-1 block text-xs font-semibold text-[#14171A]">Nama Model Pakaian</label>
            <MarqueeTextInput
              id="modelName"
              ref={nameInputRef}
              type="text"
              autoComplete="off"
              name="modelName"
              aria-required="true"
              disabled={!canWrite}
              value={modelName}
              onChange={(e) => {
                setFeedback(null);
                setModelName(e.target.value);
              }}
              placeholder="Contoh: Melisa Oneset Kancing"
              className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs font-medium text-[#14171A] focus:border-alora-navy focus:outline-none"
            />
          </div>

          <div>
            <div id="physical-model-closure-group" className="mb-1 block text-xs font-semibold text-[#14171A]">Tipe Bukaan</div>
            <div role="radiogroup" aria-labelledby="physical-model-closure-group" className="alora-choice-group grid grid-cols-1 gap-2 sm:grid-cols-3">
              {CLOSURE_OPTIONS.map((opt) => (
                <AtelierChoiceCard
                  key={opt.value}
                  mode="radio"
                  disabled={!canWrite}
                  selected={closureType === opt.value}
                  onSelect={() => handleClosureSelect(opt.value)}
                  label={opt.label}
                />
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="physical-model-titik-kancing" className="mb-1 block text-xs font-semibold text-[#14171A]">Titik Kancing per Baju</label>
            <div className="flex flex-wrap items-center gap-3">
              <NumericInput
                id="physical-model-titik-kancing"
                name="titikKancing"
                showStepper
                min={closureType === 'button' ? 1 : 0}
                max={30}
                disabled={!canWrite || closureType !== 'button'}
                ariaLabel="Titik Kancing per Baju"
                value={closureType === 'button' ? titikKancing : 0}
                onChange={setTitikKancing}
                className="w-44"
                inputClassName="rounded-xl bg-white font-bold text-[#14171A] disabled:opacity-50"
              />
              <span className="text-xs text-[#334155]">
                {closureType === 'button' ? 'Titik lubang & pasang' : '0 titik (non-kancing)'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-alora-border bg-alora-linen p-3">
            {samplePhotoUrl ? (
              <img src={samplePhotoUrl} alt={modelName || 'Sampel'} className="h-16 w-16 shrink-0 rounded-lg border border-alora-border object-cover" />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-alora-border-strong bg-white text-xs font-semibold text-[#334155]">
                Sampel
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
                <label htmlFor="physical-model-photo" className="inline-flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-alora-navy bg-white px-2 py-1.5 text-center text-[0.6875rem] font-semibold leading-tight text-alora-navy hover:bg-alora-stone sm:whitespace-nowrap sm:px-3 sm:text-xs">
                  <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                  <span>{compressing ? 'Memproses foto...' : 'Unggah Foto Sampel'}</span>
                  <input id="physical-model-photo" name="samplePhoto" type="file" accept="image/*" disabled={!canWrite || compressing} onChange={handlePhotoChange} className="hidden" />
                </label>
                {samplePhotoUrl && canWrite && (
                  <button
                    type="button"
                    onClick={() => {
                      setSamplePhotoUrl('');
                      setPhotoInfo(null);
                    }}
                    className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-danger-border bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-danger hover:bg-alora-danger-soft sm:px-2.5 sm:text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" /> Hapus
                  </button>
                )}
              </div>
              {photoInfo && <p className="mt-1 text-xs tabular-nums text-alora-success">{photoInfo}</p>}
            </div>
          </div>

          {canWrite && (
            <div className="grid w-full grid-cols-2 gap-1.5 pt-2 sm:flex sm:w-auto sm:items-center sm:justify-end sm:gap-2">
              <button type="button" disabled={isConfirming} onClick={handleCloseSafe} className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-[#334155] disabled:cursor-not-allowed disabled:opacity-45 sm:px-4 sm:text-xs">
                Batal
              </button>
              <button type="submit" disabled={isConfirming} className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:opacity-55 sm:px-5 sm:text-xs">
                {isConfirming ? 'Menyimpan...' : 'Simpan Model'}
              </button>
            </div>
          )}
        </form>

        <ConfirmDialog
          open={confirmOpen}
          title={editingId ? 'Simpan Perubahan Model Fisik?' : 'Simpan Model Produk Baru?'}
          description="Spesifikasi fisik model disimpan tanpa mengubah tarif borongan Finance."
          details={[
            { label: 'Kode Model', value: modelCode.trim().toUpperCase() },
            { label: 'Nama Model', value: modelName.trim() },
            { label: 'Bukaan', value: CLOSURE_LABEL[closureType] },
            ...(closureType === 'button' ? [{ label: 'Titik Kancing', value: `${titikKancing} Titik` }] : []),
          ]}
          isSubmitting={isConfirming}
          errorMessage={submitError}
          onConfirm={handleConfirmSave}
          onCancel={() => { if (!isConfirming) { clearSubmitError(); setConfirmOpen(false); } }}
        />
      </div>
    </div>
  );
};
