import React, { useId, useState } from 'react';
import { Calendar, Save, X } from 'lucide-react';
import { AloraSelect, EntityThumbnail, MarqueeTextInput, NumericInput, OverflowMarqueeText } from '../../components/shared';
import type { UpsertModelPayload } from '../../store/storeTypes';
import type { ClosureType } from '../../types';

interface ModelTariffEditorPanelProps {
  addingNew: boolean;
  draft: UpsertModelPayload;
  onChangeDraft: (next: UpsertModelPayload) => void;
  onSaveClick: () => void;
  onCancel: () => void;
}

export const ModelTariffEditorPanel: React.FC<ModelTariffEditorPanelProps> = ({
  addingNew,
  draft,
  onChangeDraft,
  onSaveClick,
  onCancel,
}) => {
  const [formError, setFormError] = useState<string | null>(null);
  const cutoffInputId = useId();
  const cutoffHintId = useId();

  const handleValidateSave = () => {
    if (!draft.modelCode.trim() || !draft.modelName.trim()) {
      setFormError('Kode model dan nama model wajib diisi.');
      return;
    }
    if (
      draft.closureType === 'button' &&
      (!Number.isFinite(draft.titikKancing) || Math.floor(draft.titikKancing) < 1)
    ) {
      setFormError('Model berkancing wajib memiliki minimal 1 titik kancing.');
      return;
    }
    setFormError(null);
    onSaveClick();
  };

  return (
    <form
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        handleValidateSave();
      }}
      className="border-b border-alora-border bg-alora-linen p-4 sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {!addingNew && (
            <EntityThumbnail
              src={draft.samplePhotoUrl}
              alt={draft.modelName}
              fallbackCode={draft.modelCode}
              size="xs"
            />
          )}
          <OverflowMarqueeText
            text={addingNew ? 'Tambah Model Pakaian Baru' : `Ubah Tarif: ${draft.modelName}`}
            className="text-xs font-bold tracking-[0.01em] text-alora-navy"
          />
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 text-xs font-semibold text-[#334155] hover:bg-alora-stone hover:text-[#14171A]"
        >
          <X className="h-3.5 w-3.5" /> Batal / Tutup
        </button>
      </div>

      {formError ? (
        <div
          role="alert"
          className="mb-3 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink"
        >
          {formError}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
        <div>
          <label htmlFor="alora-tariff-model-code" className="mb-1 block text-xs font-semibold text-[#14171A]">Kode Model</label>
          <input
            id="alora-tariff-model-code"
            name="modelCode"
            type="text"
            autoComplete="off"
            aria-required="true"
            value={draft.modelCode}
            onChange={(e) => {
              setFormError(null);
              onChangeDraft({ ...draft, modelCode: e.target.value.toUpperCase() });
            }}
            placeholder="MDL-BLA"
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs uppercase"
          />
        </div>
        <div>
          <label htmlFor="alora-tariff-model-name" className="mb-1 block text-xs font-semibold text-[#14171A]">Nama Model</label>
          <MarqueeTextInput
            id="alora-tariff-model-name"
            name="modelName"
            type="text"
            autoComplete="off"
            aria-required="true"
            value={draft.modelName}
            onChange={(e) => {
              setFormError(null);
              onChangeDraft({ ...draft, modelName: e.target.value });
            }}
            placeholder="Bella Tunik Kancing"
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="alora-tariff-model-category" className="mb-1 block text-xs font-semibold text-[#14171A]">Kategori Bahan</label>
          <input
            id="alora-tariff-model-category"
            name="category"
            type="text"
            autoComplete="off"
            value={draft.category}
            onChange={(e) => onChangeDraft({ ...draft, category: e.target.value })}
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="alora-tariff-closure-type" className="mb-1 block text-xs font-semibold text-[#14171A]">
            Tipe Bukaan
          </label>
          <AloraSelect
            id="alora-tariff-closure-type"
            name="closureType"
            value={draft.closureType}
            onChange={(e) => {
              const nextClosure = e.target.value as ClosureType;
              setFormError(null);
              onChangeDraft({
                ...draft,
                closureType: nextClosure,
                titikKancing: nextClosure === 'button' ? Math.max(1, draft.titikKancing) : 0,
              });
            }}
            aria-label="Tipe Bukaan Model"
            className="w-full min-w-0 font-medium"
          >
            <option value="button">Kancing</option>
            <option value="zipper">Resleting</option>
            <option value="none">Polos</option>
          </AloraSelect>
        </div>
        <div>
          <label htmlFor="alora-tariff-titik-kancing" className="mb-1 block text-xs font-semibold text-[#14171A]">
            Titik Kancing / Baju
          </label>
          <NumericInput
            id="alora-tariff-titik-kancing"
            name="titikKancing"
            showStepper
            min={draft.closureType === 'button' ? 1 : 0}
            max={30}
            disabled={draft.closureType !== 'button'}
            ariaLabel="Titik Kancing per Baju"
            value={draft.closureType === 'button' ? Math.max(1, draft.titikKancing) : 0}
            onChange={(next) => {
              setFormError(null);
              onChangeDraft({
                ...draft,
                titikKancing:
                  draft.closureType === 'button' ? Math.max(1, Math.floor(next)) : 0,
              });
            }}
            inputClassName="rounded-xl px-2 text-xs disabled:bg-alora-linen"
          />
        </div>
        <div>
          <label htmlFor="alora-tariff-selling-price" className="mb-1 block text-xs font-semibold text-[#14171A]">
            Harga Jual / Pcs (Rp)
          </label>
          <NumericInput
            id="alora-tariff-selling-price"
            name="sellingPriceEstimateRp"
            formatThousands
            min={0}
            ariaLabel="Harga Jual per Pcs Rp"
            value={draft.sellingPriceEstimateRp}
            onChange={(next) => onChangeDraft({ ...draft, sellingPriceEstimateRp: next })}
            inputClassName="rounded-xl text-xs"
          />
        </div>
      </div>

      <div className="mt-3 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        <div>
          <label htmlFor="alora-tariff-sewing-rate" className="mb-1 block text-xs font-semibold text-[#14171A]">
            Jahit Internal / Pcs (Rp)
          </label>
          <NumericInput
            id="alora-tariff-sewing-rate"
            name="sewingRateRp"
            formatThousands
            min={0}
            ariaLabel="Jahit Internal per Pcs Rp"
            value={draft.sewingRateRp}
            onChange={(next) => onChangeDraft({ ...draft, sewingRateRp: next })}
            inputClassName="rounded-xl text-xs"
          />
        </div>
        <div>
          <label htmlFor="alora-tariff-cmt-rate" className="mb-1 block text-xs font-semibold text-[#14171A]">
            CMT Maklon / Pcs (Rp)
          </label>
          <NumericInput
            id="alora-tariff-cmt-rate"
            name="cmtRateRp"
            formatThousands
            min={0}
            ariaLabel="CMT Maklon per Pcs Rp"
            value={draft.cmtRateRp}
            onChange={(next) => onChangeDraft({ ...draft, cmtRateRp: next })}
            inputClassName="rounded-xl text-xs"
          />
        </div>
        <div>
          <label htmlFor="alora-tariff-cutting-rate" className="mb-1 block text-xs font-semibold text-[#14171A]">
            Tarif Cutting / Pcs (Rp, Opsional)
          </label>
          <NumericInput
            id="alora-tariff-cutting-rate"
            name="cuttingRateRp"
            formatThousands
            min={0}
            ariaLabel="Tarif Cutting per Pcs Rp"
            value={draft.cuttingRateRp ?? 0}
            onChange={(next) => onChangeDraft({ ...draft, cuttingRateRp: next })}
            inputClassName="rounded-xl text-xs"
          />
          <p className="mt-1 text-xs text-[#334155]">Isi 0 bila cutting tidak dibayar per pcs. Hanya perkiraan biaya, tidak mengubah upah yang sudah tercatat.</p>
        </div>
        <div>
          <label htmlFor="alora-tariff-lubang-rate" className="mb-1 block text-xs font-semibold text-[#14171A]">
            Lubang Kancing / Titik (Rp)
          </label>
          <NumericInput
            id="alora-tariff-lubang-rate"
            name="lubangRatePerTitikRp"
            formatThousands
            min={0}
            ariaLabel="Lubang Kancing per Titik Rp"
            value={draft.lubangRatePerTitikRp}
            onChange={(next) => onChangeDraft({ ...draft, lubangRatePerTitikRp: next })}
            inputClassName="rounded-xl text-xs"
          />
        </div>
        <div>
          <label htmlFor="alora-tariff-pasang-rate" className="mb-1 block text-xs font-semibold text-[#14171A]">
            Pasang Kancing / Titik (Rp)
          </label>
          <NumericInput
            id="alora-tariff-pasang-rate"
            name="pasangRatePerTitikRp"
            formatThousands
            min={0}
            ariaLabel="Pasang Kancing per Titik Rp"
            value={draft.pasangRatePerTitikRp}
            onChange={(next) => onChangeDraft({ ...draft, pasangRatePerTitikRp: next })}
            inputClassName="rounded-xl text-xs"
          />
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-3 rounded-xl border border-alora-border bg-white p-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1">
          <label
            htmlFor={cutoffInputId}
            className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#14171A]"
          >
            <Calendar className="h-3.5 w-3.5 shrink-0 text-alora-navy" aria-hidden="true" />
            Berlaku Mulai Tanggal (Opsional — Cut-Off Upah)
          </label>
          <p id={cutoffHintId} className="mb-1.5 text-xs text-[#334155]">
            Kosongkan untuk memperbarui semua baris belum dibayar, atau isi tanggal agar baris sebelum tanggal ini tidak berubah.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id={cutoffInputId}
              name="effectiveFromDate"
              type="date"
              aria-describedby={cutoffHintId}
              value={draft.effectiveFromDate ?? ''}
              onChange={(e) =>
                onChangeDraft({
                  ...draft,
                  effectiveFromDate: e.target.value || undefined,
                })
              }
              className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs tabular-nums sm:w-52"
            />
            {draft.effectiveFromDate ? (
              <button
                type="button"
                onClick={() => onChangeDraft({ ...draft, effectiveFromDate: undefined })}
                className="min-h-11 rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-2 text-xs font-semibold text-[#334155] hover:bg-white hover:text-[#14171A]"
              >
                Kosongkan Tanggal
              </button>
            ) : null}
          </div>
        </div>
        <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end sm:gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-11 min-w-0 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-[#334155] hover:bg-alora-linen hover:text-[#14171A] sm:px-4 sm:text-xs"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleValidateSave}
            className="inline-flex min-h-11 min-w-0 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light sm:px-5 sm:text-xs"
          >
            <Save className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" /> Simpan Tarif
          </button>
        </div>
      </div>
    </form>
  );
};
