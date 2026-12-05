import React from 'react';
import { ImagePlus } from 'lucide-react';
import { NumericInput } from '../../components/shared';
import type { FabricMotif, FabricType } from '../../types';

interface FabricGrnFieldsGridProps {
  fabricTypes: FabricType[];
  fabricMotifs: FabricMotif[];
  fabricTypeId: string;
  onChangeFabricTypeId: (id: string) => void;
  onToggleNewType: () => void;
  motifName: string;
  onChangeMotifName: (v: string) => void;
  colorVariant: string;
  onChangeColorVariant: (v: string) => void;
  supplierName: string;
  onChangeSupplierName: (v: string) => void;
  rackLocation: string;
  onChangeRackLocation: (v: string) => void;
  minStockYards: number;
  onChangeMinStockYards: (v: number) => void;
  pendingFinance: boolean;
  onChangePendingFinance: (v: boolean) => void;
  pricePerYardRp: number;
  onChangePricePerYardRp: (v: number) => void;
  photoUrl: string;
  photoMeta: string;
  onPhotoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

const INPUT_CLS =
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:bg-white focus:outline-none';

export const FabricGrnFieldsGrid: React.FC<FabricGrnFieldsGridProps> = ({
  fabricTypes,
  fabricMotifs,
  fabricTypeId,
  onChangeFabricTypeId,
  onToggleNewType,
  motifName,
  onChangeMotifName,
  colorVariant,
  onChangeColorVariant,
  supplierName,
  onChangeSupplierName,
  rackLocation,
  onChangeRackLocation,
  minStockYards,
  onChangeMinStockYards,
  pendingFinance,
  onChangePendingFinance,
  pricePerYardRp,
  onChangePricePerYardRp,
  photoUrl,
  photoMeta,
  onPhotoUpload,
}) => {
  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label className="text-xs font-semibold text-[#14171A]">Jenis Bahan</label>
          <button
            type="button"
            onClick={onToggleNewType}
            className="inline-flex min-h-9 sm:min-h-8 items-center rounded-lg border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-[11px] font-semibold text-alora-navy hover:bg-white"
          >
            + Bahan Baru
          </button>
        </div>
        <select
          value={fabricTypeId}
          onChange={(e) => onChangeFabricTypeId(e.target.value)}
          className={`${INPUT_CLS} appearance-none min-w-0 pr-9 font-medium`}
        >
          {fabricTypes.length === 0 ? (
            <option value="">— Belum ada data tersedia —</option>
          ) : (
            fabricTypes.map((ft) => (
              <option key={ft.id} value={ft.id}>
                {ft.code} — {ft.name}
              </option>
            ))
          )}
        </select>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
          Nama Motif
        </label>
        <input
          list="alora-motif-suggestions"
          type="text"
          value={motifName}
          onChange={(e) => onChangeMotifName(e.target.value)}
          placeholder="Contoh: Polkadot Klasik"
          className={INPUT_CLS}
        />
        <datalist id="alora-motif-suggestions">
          {Array.from(new Set(fabricMotifs.map((m) => m.motifName))).map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
          Seri Warna
        </label>
        <input
          type="text"
          value={colorVariant}
          onChange={(e) => onChangeColorVariant(e.target.value)}
          placeholder="Contoh: Deep Navy / Sage"
          className={INPUT_CLS}
        />
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
          Supplier Kain
        </label>
        <input
          type="text"
          value={supplierName}
          onChange={(e) => onChangeSupplierName(e.target.value)}
          className={INPUT_CLS}
        />
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
          Lokasi Rak / Area Terima
        </label>
        <input
          type="text"
          value={rackLocation}
          onChange={(e) => onChangeRackLocation(e.target.value.toUpperCase())}
          className={`${INPUT_CLS} font-mono uppercase`}
        />
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
          Batas Stok Minimum (Yard)
        </label>
        <NumericInput
          allowDecimal
          min={0}
          ariaLabel="Batas Stok Minimum Yard"
          value={minStockYards}
          onChange={onChangeMinStockYards}
          inputClassName="rounded-xl bg-alora-linen text-xs font-semibold text-[#14171A] focus:bg-white"
        />
      </div>

      <div>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
          <label className="text-xs font-semibold text-[#14171A]">
            Harga Beli / Yard (Rp)
          </label>
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-[11px] font-semibold text-alora-warning-ink">
            <input
              type="checkbox"
              checked={pendingFinance}
              onChange={(e) => onChangePendingFinance(e.target.checked)}
              className="h-4 w-4 rounded border-alora-border-strong"
            />
            Menunggu Nota
          </label>
        </div>
        <NumericInput
          min={0}
          disabled={pendingFinance}
          allowEmpty={pendingFinance}
          placeholder="0"
          ariaLabel="Harga Beli per Yard Rp"
          value={pendingFinance ? null : pricePerYardRp}
          onChange={onChangePricePerYardRp}
          inputClassName="rounded-xl bg-alora-linen text-xs font-semibold text-[#14171A] focus:bg-white disabled:opacity-50"
        />
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
          Foto Motif Kain
        </label>
        <div className="flex items-center gap-2.5">
          <label className="inline-flex min-h-11 sm:min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-2 text-xs font-semibold text-alora-navy hover:bg-white">
            <ImagePlus className="h-4 w-4 text-alora-gold-ink" />
            <span>Upload Foto</span>
            <input type="file" accept="image/*" onChange={onPhotoUpload} className="hidden" />
          </label>
          {photoUrl ? (
            <img
              src={photoUrl}
              alt="Motif"
              className="h-10 w-12 shrink-0 rounded-lg border border-alora-border object-cover"
            />
          ) : null}
          {photoMeta ? (
            <span className="truncate font-mono text-[10px] text-[#334155]">{photoMeta}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
};
