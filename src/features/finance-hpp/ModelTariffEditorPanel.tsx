import React from 'react';
import { Save, X } from 'lucide-react';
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
  return (
    <div className="border-b border-alora-border bg-alora-stone/70 p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-alora-navy">
          {addingNew ? 'Tambah Model Pakaian Baru' : `Ubah Tarif: ${draft.modelName}`}
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#5A6065] hover:bg-white hover:text-[#14171A]"
        >
          <X className="h-3.5 w-3.5" /> Batal
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">Kode Model</label>
          <input
            type="text"
            value={draft.modelCode}
            onChange={(e) => onChangeDraft({ ...draft, modelCode: e.target.value })}
            placeholder="MDL-BLA"
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs uppercase"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">Nama Model</label>
          <input
            type="text"
            value={draft.modelName}
            onChange={(e) => onChangeDraft({ ...draft, modelName: e.target.value })}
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
          <select
            value={draft.closureType}
            onChange={(e) => {
              const nextClosure = e.target.value as ClosureType;
              onChangeDraft({
                ...draft,
                closureType: nextClosure,
                titikKancing: nextClosure === 'button' ? Math.max(1, draft.titikKancing) : 0,
              });
            }}
            className="min-h-11 w-full min-w-0 appearance-none rounded-xl border border-alora-border-strong bg-white pl-3 pr-9 py-2 text-xs text-[#14171A]"
          >
            <option value="button">Kancing</option>
            <option value="zipper">Resleting</option>
            <option value="none">Polos</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">
            Titik Kancing / Baju
          </label>
          <input
            type="number"
            min={0}
            disabled={draft.closureType !== 'button'}
            value={draft.closureType === 'button' ? draft.titikKancing : 0}
            onChange={(e) =>
              onChangeDraft({ ...draft, titikKancing: Number(e.target.value) || 0 })
            }
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs tabular-nums disabled:bg-alora-linen"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">
            Harga Jual / Pcs (Rp)
          </label>
          <input
            type="number"
            min={0}
            value={draft.sellingPriceEstimateRp}
            onChange={(e) =>
              onChangeDraft({ ...draft, sellingPriceEstimateRp: Number(e.target.value) || 0 })
            }
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs tabular-nums"
          />
        </div>
      </div>

      <div className="mt-3 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">
            Jahit Internal / Pcs (Rp)
          </label>
          <input
            type="number"
            min={0}
            value={draft.sewingRateRp}
            onChange={(e) =>
              onChangeDraft({ ...draft, sewingRateRp: Number(e.target.value) || 0 })
            }
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs tabular-nums"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">
            CMT Maklon / Pcs (Rp)
          </label>
          <input
            type="number"
            min={0}
            value={draft.cmtRateRp}
            onChange={(e) => onChangeDraft({ ...draft, cmtRateRp: Number(e.target.value) || 0 })}
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs tabular-nums"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">
            Lubang Kancing / Titik (Rp)
          </label>
          <input
            type="number"
            min={0}
            value={draft.lubangRatePerTitikRp}
            onChange={(e) =>
              onChangeDraft({ ...draft, lubangRatePerTitikRp: Number(e.target.value) || 0 })
            }
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs tabular-nums"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#14171A]">
            Pasang Kancing / Titik (Rp)
          </label>
          <input
            type="number"
            min={0}
            value={draft.pasangRatePerTitikRp}
            onChange={(e) =>
              onChangeDraft({ ...draft, pasangRatePerTitikRp: Number(e.target.value) || 0 })
            }
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs tabular-nums"
          />
        </div>
        <button
          type="button"
          onClick={onSaveClick}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
        >
          <Save className="h-3.5 w-3.5 text-alora-gold-light" /> Simpan Tarif
        </button>
      </div>
    </div>
  );
};
