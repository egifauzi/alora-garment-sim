import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { StatusBadge } from '../../components/shared';
import type { FabricType, RepeatOrderResolution } from '../../types';
import { formatQty } from '../../utils/formatters';
import { padRollNum } from './fabricUiHelpers';

interface NewFabricTypeFormProps {
  onAdd: (code: string, name: string, desc?: string) => boolean;
  onClose: () => void;
}

export const NewFabricTypeForm: React.FC<NewFabricTypeFormProps> = ({
  onAdd,
  onClose,
}) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onAdd(code, name, desc || undefined)) {
      setCode('');
      setName('');
      setDesc('');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-4 grid grid-cols-1 gap-2.5 rounded-xl border border-alora-border bg-alora-linen p-3.5 sm:grid-cols-4"
    >
      <input
        type="text"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        placeholder="Kode Bahan (mis: VOAL)"
        maxLength={6}
        className="min-h-11 sm:min-h-10 rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs uppercase"
      />
      <input
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Nama Jenis Bahan"
        className="min-h-11 sm:min-h-10 rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs"
      />
      <input
        type="text"
        value={desc}
        onChange={(e) => setDesc(e.target.value)}
        placeholder="Keterangan singkat (opsional)"
        className="min-h-11 sm:min-h-10 rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs"
      />
      <div className="flex gap-2">
        <button
          type="submit"
          className="min-h-11 sm:min-h-10 flex-1 rounded-xl bg-alora-navy px-3 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
        >
          Simpan Bahan
        </button>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 sm:min-h-10 rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs font-medium text-[#334155]"
        >
          Batal
        </button>
      </div>
    </form>
  );
};

interface FabricGrnRollEditorProps {
  selectedType?: FabricType;
  resolution: RepeatOrderResolution;
  forceNewLot: boolean;
  onChangeForceNewLot: (val: boolean) => void;
  rollYards: number[];
  onChangeRollYards: React.Dispatch<React.SetStateAction<number[]>>;
  totalYards: number;
}

export const FabricGrnRollEditor: React.FC<FabricGrnRollEditorProps> = ({
  resolution,
  forceNewLot,
  onChangeForceNewLot,
  rollYards,
  onChangeRollYards,
  totalYards,
}) => {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Repeat-Order Motif Resolution Preview */}
      <div className="rounded-xl border border-alora-border bg-alora-linen p-4 lg:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-display text-xs font-bold text-[#14171A]">
            Penomoran Kode Motif &amp; Roll
          </span>
          {resolution.mode === 'continue_existing_code' ? (
            <StatusBadge label="Lanjut Kode Motif Aktif" tone="success" />
          ) : (
            <StatusBadge label="Kode Motif Baru (R01..Rn)" tone="navy" />
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#334155]">
          <div>
            Kode:{' '}
            <span className="font-mono font-bold text-alora-navy">
              {resolution.motifCode}
            </span>
          </div>
          <div>
            Nomor Roll:{' '}
            <span className="font-mono font-bold tabular-nums text-[#14171A]">
              {padRollNum(resolution.startRollNumber)} –{' '}
              {padRollNum(resolution.endRollNumber)}
            </span>
          </div>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-[#334155]">
          {resolution.reason}
        </p>

        <label className="mt-3 inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-alora-border bg-white px-3 py-1.5 text-xs font-semibold text-[#14171A]">
          <input
            type="checkbox"
            checked={forceNewLot}
            onChange={(e) => onChangeForceNewLot(e.target.checked)}
            className="h-4 w-4 rounded border-alora-border-strong"
          />
          <span>Pisahkan Kode Lot / Celupan Baru</span>
        </label>
      </div>

      {/* Dynamic Per-Roll Yard List */}
      <div className="rounded-xl border border-alora-border bg-alora-linen p-4 lg:col-span-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-display text-xs font-bold text-[#14171A]">
              Rincian Yard per Roll ({rollYards.length} Roll)
            </span>
            <span className="ml-2 font-mono text-xs font-semibold tabular-nums text-alora-navy">
              Total {formatQty(totalYards, 'Yard')}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onChangeRollYards((prev) => [...prev, prev[prev.length - 1] ?? 100])
            }
            className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-alora-navy bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-gold-muted"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Roll</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {rollYards.map((yd, idx) => {
            const rollNo = resolution.startRollNumber + idx;
            return (
              <div
                key={idx}
                className="rounded-xl border border-alora-border bg-white p-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold text-[#334155]">
                    {padRollNum(rollNo)}
                  </span>
                  {rollYards.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        onChangeRollYards((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Hapus roll ${padRollNum(rollNo)}`}
                      className="rounded p-0.5 text-[#526071] hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
                <div className="mt-1 flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    step="0.5"
                    aria-label={`Panjang yard roll ${padRollNum(rollNo)}`}
                    value={yd}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onChangeRollYards((prev) =>
                        prev.map((item, i) => (i === idx ? val : item))
                      );
                    }}
                    className="w-full font-mono text-sm font-bold tabular-nums text-[#14171A] focus:outline-none"
                  />
                  <span className="text-[11px] font-medium text-[#334155]">Yd</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
