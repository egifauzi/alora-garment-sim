import React, { useState } from 'react';
import { Save, X } from 'lucide-react';
import { AloraSelect, NumericInput } from '../../components/shared';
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

  const handleValidateSave = () => {
    if (!draft.modelCode.trim() || !draft.modelName.trim()) {
      setFormError('Kode model dan nama model wajib diisi.');
      return;
    }
    setFormError(null);
    onSaveClick();
  };

  return (
    <div className="border-b border-alora-border bg-alora-linen p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-alora-navy">
          {addingNew ? 'Tambah Model Pakaian Baru' : `Ubah Tarif: ${draft.modelName}`}
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-[#334155] hover:bg-white hover:text-[#14171A]"
        >
          <X className="h-3.5 w-3.5" /> Batal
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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">Kode Model</label>
          <input
            type="text"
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
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">Nama Model</label>
          <input
            type="text"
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
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">Kategori Bahan</label>
          <input
            type="text"
            value={draft.category}
            onChange={(e) => onChangeDraft({ ...draft, category: e.target.value })}
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">
            Tipe Bukaan
          </label>
          <AloraSelect
            value={draft.closureType}
            onChange={(e) => {
              const nextClosure = e.target.value as ClosureType;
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
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">
            Titik Kancing / Baju
          </label>
          <NumericInput
            showStepper
            min={0}
            max={30}
            disabled={draft.closureType !== 'button'}
            ariaLabel="Titik Kancing per Baju"
            value={draft.closureType === 'button' ? draft.titikKancing : 0}
            onChange={(next) => onChangeDraft({ ...draft, titikKancing: next })}
            inputClassName="rounded-xl px-2 text-xs disabled:bg-alora-linen"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">
            Harga Jual / Pcs (Rp)
          </label>
          <NumericInput
            formatThousands
            min={0}
            ariaLabel="Harga Jual per Pcs Rp"
            value={draft.sellingPriceEstimateRp}
            onChange={(next) => onChangeDraft({ ...draft, sellingPriceEstimateRp: next })}
            inputClassName="rounded-xl text-xs"
          />
        </div>
      </div>

      <div className="mt-3 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">
            Jahit Internal / Pcs (Rp)
          </label>
          <NumericInput
            formatThousands
            min={0}
            ariaLabel="Jahit Internal per Pcs Rp"
            value={draft.sewingRateRp}
            onChange={(next) => onChangeDraft({ ...draft, sewingRateRp: next })}
            inputClassName="rounded-xl text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">
            CMT Maklon / Pcs (Rp)
          </label>
          <NumericInput
            formatThousands
            min={0}
            ariaLabel="CMT Maklon per Pcs Rp"
            value={draft.cmtRateRp}
            onChange={(next) => onChangeDraft({ ...draft, cmtRateRp: next })}
            inputClassName="rounded-xl text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">
            Lubang Kancing / Titik (Rp)
          </label>
          <NumericInput
            formatThousands
            min={0}
            ariaLabel="Lubang Kancing per Titik Rp"
            value={draft.lubangRatePerTitikRp}
            onChange={(next) => onChangeDraft({ ...draft, lubangRatePerTitikRp: next })}
            inputClassName="rounded-xl text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">
            Pasang Kancing / Titik (Rp)
          </label>
          <NumericInput
            formatThousands
            min={0}
            ariaLabel="Pasang Kancing per Titik Rp"
            value={draft.pasangRatePerTitikRp}
            onChange={(next) => onChangeDraft({ ...draft, pasangRatePerTitikRp: next })}
            inputClassName="rounded-xl text-xs"
          />
        </div>
        <button
          type="button"
          onClick={handleValidateSave}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
        >
          <Save className="h-3.5 w-3.5 text-alora-gold-light" /> Simpan Tarif
        </button>
      </div>
    </div>
  );
};
