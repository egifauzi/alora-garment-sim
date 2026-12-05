import React from 'react';
import { Pencil, Plus } from 'lucide-react';
import type { ClosureType, MasterModel } from '../../types';
import { StatusBadge } from '../../components/shared';

export const CLOSURE_LABEL: Record<ClosureType, string> = {
  button: 'Kancing',
  zipper: 'Resleting',
  none: 'Tanpa Bukaan',
};

export interface ModelCatalogPanelProps {
  canWrite: boolean;
  models: MasterModel[];
  onAddNew: () => void;
  onEditModel: (model: MasterModel) => void;
}

export const ModelCatalogPanel: React.FC<ModelCatalogPanelProps> = ({
  canWrite,
  models,
  onAddNew,
  onEditModel,
}) => (
  <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-4">
      <div>
        <h2 className="font-display text-sm font-bold text-[#14171A]">
          Katalog Model Pakaian ({models.length})
        </h2>
        <p className="text-xs text-[#5A6065]">Spesifikasi fisik model, foto sampel &amp; titik kancing</p>
      </div>
      {canWrite && (
        <button
          type="button"
          onClick={onAddNew}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
        >
          <Plus className="h-4 w-4" /> Tambah Model
        </button>
      )}
    </div>

    {models.length === 0 ? (
      <div className="p-8 text-center text-xs text-[#5A6065]">Belum ada Master Model terdaftar.</div>
    ) : (
      <>
        <div className="grid grid-cols-1 gap-3 p-4 md:hidden">
          {models.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-alora-border bg-alora-linen/60 p-3.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                {m.samplePhotoUrl ? (
                  <img
                    src={m.samplePhotoUrl}
                    alt={m.modelName}
                    className="h-12 w-12 shrink-0 rounded-lg border border-alora-border object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-alora-border bg-white font-mono text-[10px] font-bold text-[#5A6065]">
                    {m.modelCode.slice(0, 6)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-mono text-[11px] font-bold text-alora-navy">{m.modelCode}</div>
                  <div className="truncate text-xs font-semibold text-[#14171A]">{m.modelName}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <StatusBadge
                      label={CLOSURE_LABEL[m.closureType]}
                      tone={m.closureType === 'button' ? 'navy' : 'neutral'}
                    />
                    <StatusBadge label={`${m.titikKancing} Titik`} tone="gold" mono />
                  </div>
                </div>
              </div>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => onEditModel(m)}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs font-semibold text-[#14171A]"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-alora-border bg-alora-linen/50 text-[11px] font-semibold uppercase tracking-wider text-[#5A6065]">
                <th className="px-5 py-3">Kode</th>
                <th className="px-5 py-3">Nama Model</th>
                <th className="px-5 py-3">Kategori</th>
                <th className="px-5 py-3">Bukaan</th>
                <th className="px-5 py-3 text-right">Titik Kancing</th>
                {canWrite && <th className="px-5 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-alora-border bg-white">
              {models.map((m) => (
                <tr key={m.id} className="hover:bg-alora-linen/50">
                  <td className="px-5 py-3 font-mono font-bold tabular-nums text-alora-navy">{m.modelCode}</td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      {m.samplePhotoUrl && (
                        <img
                          src={m.samplePhotoUrl}
                          alt={m.modelName}
                          className="h-8 w-8 shrink-0 rounded-md border border-alora-border object-cover"
                        />
                      )}
                      <span className="font-semibold text-[#14171A]">{m.modelName}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-[#5A6065]">{m.category}</td>
                  <td className="px-5 py-3">
                    <StatusBadge
                      label={CLOSURE_LABEL[m.closureType]}
                      tone={m.closureType === 'button' ? 'navy' : 'neutral'}
                    />
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-bold tabular-nums text-[#14171A]">
                    {m.titikKancing} Titik
                  </td>
                  {canWrite && (
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onEditModel(m)}
                        className="inline-flex items-center gap-1 rounded-lg border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-[#14171A] hover:bg-alora-linen"
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )}
  </div>
);
