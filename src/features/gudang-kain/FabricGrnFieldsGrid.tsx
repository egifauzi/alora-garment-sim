import React, { useMemo } from 'react';
import { ImagePlus, Settings2 } from 'lucide-react';
import { AloraSelect, MarqueeTextInput, NumericInput, OverflowMarqueeText, StatusBadge } from '../../components/shared';
import type { FabricMotif, FabricRoll, FabricType, RepeatOrderResolution, WarehouseSite } from '../../types';
import { padRollNum } from './fabricUiHelpers';
import { MotifCombobox } from './MotifCombobox';

interface FabricGrnFieldsGridProps {
  fabricTypes: FabricType[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  fabricTypeId: string;
  onChangeFabricTypeId: (id: string) => void;
  showNewType?: boolean;
  newTypeFormId?: string;
  onToggleNewType: () => void;
  onOpenManageTypes: () => void;
  motifName: string;
  onChangeMotifName: (v: string) => void;
  colorVariant: string;
  onChangeColorVariant: (v: string) => void;
  resolution: RepeatOrderResolution;
  forceNewLot: boolean;
  onChangeForceNewLot: (v: boolean) => void;
  supplierName: string;
  onChangeSupplierName: (v: string) => void;
  warehouses?: readonly WarehouseSite[];
  warehouseId?: string;
  onChangeWarehouseId?: (id: string) => void;
  rackLocation: string;
  onChangeRackLocation: (v: string) => void;
  minStockYards: number;
  onChangeMinStockYards: (v: number) => void;
  showFinancials?: boolean;
  pendingFinance: boolean;
  onChangePendingFinance: (v: boolean) => void;
  pricePerYardRp: number;
  onChangePricePerYardRp: (v: number) => void;
  photoUrl: string;
  photoMeta: string;
  onPhotoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

const INPUT_CLS =
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none';

export const FabricGrnFieldsGrid: React.FC<FabricGrnFieldsGridProps> = ({
  fabricTypes, fabricMotifs, fabricRolls, fabricTypeId, onChangeFabricTypeId,
  showNewType = false, newTypeFormId = 'alora-new-fabric-type-form',
  onToggleNewType, onOpenManageTypes, motifName, onChangeMotifName, colorVariant,
  onChangeColorVariant, resolution, forceNewLot, onChangeForceNewLot, supplierName,
  onChangeSupplierName, warehouses, warehouseId, onChangeWarehouseId, rackLocation, onChangeRackLocation, minStockYards,
  onChangeMinStockYards, showFinancials = true, pendingFinance, onChangePendingFinance, pricePerYardRp,
  onChangePricePerYardRp, photoUrl, photoMeta, onPhotoUpload,
}) => {
  const hasMotifInput = motifName.trim() !== '';
  const isContinuingActive = hasMotifInput && resolution.mode === 'continue_existing_code';
  const isForcedNewLot = hasMotifInput && Boolean(resolution.hasActiveMatch) && forceNewLot;

  const supplierSuggestions = useMemo(
    () => Array.from(new Set(fabricRolls.map((r) => r.supplierName.trim()).filter(Boolean))),
    [fabricRolls]
  );

  const forceLotCheckbox = (borderCls: string) => (
    <label
      htmlFor="grn-force-new-lot"
      className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border ${borderCls} bg-white px-2.5 py-1 text-xs font-semibold text-[#14171A]`}
    >
      <input
        id="grn-force-new-lot"
        name="forceNewLot"
        type="checkbox"
        checked={forceNewLot}
        onChange={(e) => onChangeForceNewLot(e.target.checked)}
        className="h-4 w-4 rounded border-alora-border-strong"
      />
      <span>Pisahkan Kode Lot / Celupan Baru</span>
    </label>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-alora-muted">
        <span className="alora-type-overline">Data utama kain</span>
        <span>
          Kolom bertanda <span className="font-bold text-alora-danger">*</span> wajib diisi.
        </span>
      </div>

      {/* Blok 1 — Data Utama Kain */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
            <label htmlFor="grn-fabric-type" className="text-xs font-semibold text-[#14171A]">
              Jenis Bahan <span className="text-alora-danger">*</span>
            </label>
            <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center">
              <button
                type="button"
                aria-expanded={Boolean(showNewType)}
                aria-controls={newTypeFormId}
                onClick={onToggleNewType}
                className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-lg border border-alora-border-strong bg-alora-linen px-2 py-1 text-[0.6875rem] font-semibold text-alora-navy hover:bg-white sm:min-h-10 sm:px-2.5 sm:text-xs"
              >
                {showNewType ? 'Tutup Jenis Bahan' : '+ Jenis Bahan Baru'}
              </button>
              <button
                type="button"
                onClick={onOpenManageTypes}
                className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-alora-border bg-white px-2 py-1 text-[0.6875rem] font-semibold text-[#334155] hover:border-alora-navy hover:text-alora-navy sm:min-h-10 sm:px-2.5 sm:text-xs"
              >
                <Settings2 className="h-3 w-3 shrink-0" />
                <span>Kelola Jenis Bahan</span>
              </button>
            </div>
          </div>
          <AloraSelect
            id="grn-fabric-type"
            aria-label="Jenis Bahan"
            value={fabricTypeId}
            onChange={(e) => onChangeFabricTypeId(e.target.value)}
            searchable
            searchPlaceholder="Cari jenis bahan..."
            className="min-w-0 w-full font-medium"
          >
            {fabricTypes.length === 0 ? (
              <option value="">— Belum ada jenis bahan aktif —</option>
            ) : (
              fabricTypes.map((ft) => (
                <option key={ft.id} value={ft.id}>
                  {ft.code} — {ft.name}
                </option>
              ))
            )}
          </AloraSelect>
        </div>

        <div>
          <label htmlFor="grn-motif-name" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
            Nama Motif <span className="text-alora-danger">*</span>
          </label>
          <MotifCombobox
            id="grn-motif-name"
            name="motifName"
            fabricTypes={fabricTypes}
            fabricMotifs={fabricMotifs}
            fabricRolls={fabricRolls}
            selectedFabricTypeId={fabricTypeId}
            value={motifName}
            colorVariant={colorVariant}
            isContinuingActive={isContinuingActive}
            onChangeValue={onChangeMotifName}
            onSelectExisting={(item) => {
              if (item.fabricTypeId !== fabricTypeId) {
                onChangeFabricTypeId(item.fabricTypeId);
              }
              onChangeMotifName(item.motifName);
              onChangeColorVariant(item.colorVariant);
            }}
          />
        </div>

        <div>
          <label htmlFor="grn-color-variant" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
            Seri Warna (Opsional)
          </label>
          <MarqueeTextInput
            id="grn-color-variant"
            name="colorVariant"
            type="text"
            autoComplete="off"
            value={colorVariant}
            onChange={(e) => onChangeColorVariant(e.target.value)}
            placeholder="Contoh: Deep Navy / Sage"
            className={INPUT_CLS}
          />
        </div>
      </div>

      {/* D3 Live Contextual Penomoran Strip */}
      {!hasMotifInput ? (
        <div className="rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2.5 text-xs text-alora-muted">
          Ketik Nama Motif untuk melihat kode motif &amp; nomor urut roll otomatis.
        </div>
      ) : isContinuingActive ? (
        <div className="rounded-xl border border-alora-success-border border-l-[3px] border-l-alora-success bg-alora-success-soft px-3.5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge label="Lanjut Stok Aktif" tone="success" />
              <span className="text-xs font-bold tabular-nums text-alora-success-ink">
                Kode <span className="font-mono">{resolution.motifCode}</span> • Roll {padRollNum(resolution.startRollNumber)}–
                {padRollNum(resolution.endRollNumber)} (sudah ada {resolution.activeRollCount ?? 0} roll)
              </span>
            </div>
            {forceLotCheckbox('border-alora-success-border')}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-alora-success-ink">{resolution.reason}</p>
        </div>
      ) : isForcedNewLot ? (
        <div className="rounded-xl border border-alora-gold/50 border-l-[3px] border-l-alora-gold bg-alora-gold-muted px-3.5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge label="Lot / Celupan Baru" tone="gold" />
              <span className="text-xs font-bold tabular-nums text-[#5C3A16]">
                Kode <span className="font-mono">{resolution.motifCode}</span> • Roll R01–{padRollNum(resolution.endRollNumber)}
              </span>
            </div>
            {forceLotCheckbox('border-alora-gold/50')}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#5C3A16]">{resolution.reason}</p>
        </div>
      ) : (
        <div className="rounded-xl border border-alora-border border-l-[3px] border-l-alora-navy bg-alora-linen px-3.5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge label="Motif Baru" tone="navy" />
            <span className="text-xs font-bold tabular-nums text-alora-navy">
              Kode <span className="font-mono">{resolution.motifCode}</span> • Roll R01–{padRollNum(resolution.endRollNumber)}
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#334155]">{resolution.reason}</p>
        </div>
      )}

      {/* Harga Beli / Yard */}
      {showFinancials ? (
        <div className="rounded-xl border border-alora-border bg-white p-3.5">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="grn-price-per-yard" className="text-xs font-semibold text-[#14171A]">
              Harga Beli / Yard (Rp) <span className="text-alora-danger">*</span>
            </label>
            <label htmlFor="grn-pending-finance" className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-alora-warning-ink">
              <input
                id="grn-pending-finance"
                name="pendingFinance"
                type="checkbox"
                checked={pendingFinance}
                onChange={(e) => onChangePendingFinance(e.target.checked)}
                className="h-4 w-4 rounded border-alora-border-strong"
              />
              <span>Menunggu Nota</span>
            </label>
          </div>
          <NumericInput
            id="grn-price-per-yard"
            name="pricePerYardRp"
            formatThousands
            min={0}
            disabled={pendingFinance}
            allowEmpty={pendingFinance}
            placeholder="0"
            ariaLabel="Harga Beli per Yard Rp"
            value={pendingFinance ? null : pricePerYardRp}
            onChange={onChangePricePerYardRp}
            inputClassName="rounded-xl text-xs font-semibold text-[#14171A] disabled:opacity-50"
          />
          <p className="mt-1.5 text-xs text-alora-muted">
            Jika dicentang, harga akan dilengkapi Owner / Admin Finance di Laporan Valuasi → Rekonsiliasi Aset.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-alora-border bg-alora-linen p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#14171A]">Status Harga Faktur</span>
            <StatusBadge label="Menunggu Konfirmasi Finance" tone="warning" />
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#334155]">
            Staf gudang cukup mencatat jumlah roll dan panjang yard fisik. Harga beli dilengkapi oleh Finance atau Owner.
          </p>
        </div>
      )}

      {/* Blok 2 — Detail Tambahan (Opsional) */}
      <div className="border-t border-alora-border pt-3.5">
        <div className="mb-3 alora-type-overline">Detail tambahan (opsional)</div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {warehouses && warehouses.length > 0 && onChangeWarehouseId ? (
            <div>
              <label htmlFor="grn-warehouse-id" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                Lokasi Gudang Penerima
              </label>
              <AloraSelect
                id="grn-warehouse-id"
                aria-label="Lokasi Gudang Penerima"
                value={warehouseId ?? ''}
                onChange={(e) => onChangeWarehouseId(e.target.value)}
                className="min-w-0 w-full font-medium"
              >
                {warehouses.filter((w) => w.isActive && w.supportsRawFabric).map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name} ({wh.code})
                  </option>
                ))}
              </AloraSelect>
            </div>
          ) : null}

          <div>
            <label htmlFor="grn-supplier-name" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Supplier Kain (Opsional)</label>
            <MarqueeTextInput
              id="grn-supplier-name"
              name="supplierName"
              list="alora-supplier-suggestions"
              type="text"
              autoComplete="off"
              value={supplierName}
              onChange={(e) => onChangeSupplierName(e.target.value)}
              placeholder="cth: Nama toko / pabrik kain"
              className={INPUT_CLS}
            />
            <datalist id="alora-supplier-suggestions">
              {supplierSuggestions.map((name) => <option key={name} value={name} />)}
            </datalist>
          </div>

          <div>
            <label htmlFor="grn-rack-location" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Lokasi Rak / Area Terima (Opsional)</label>
            <input
              id="grn-rack-location"
              name="rackLocation"
              type="text"
              autoComplete="off"
              value={rackLocation}
              onChange={(e) => onChangeRackLocation(e.target.value.toUpperCase())}
              className={`${INPUT_CLS} font-mono uppercase`}
            />
          </div>

          <div>
            <label htmlFor="grn-min-stock-yards" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Batas Stok Minimum Yard (Opsional)</label>
            <NumericInput
              id="grn-min-stock-yards"
              name="minStockYards"
              allowDecimal
              min={0}
              ariaLabel="Batas Stok Minimum Yard"
              value={minStockYards}
              onChange={onChangeMinStockYards}
              inputClassName="rounded-xl text-xs font-semibold text-[#14171A]"
            />
          </div>

          <div>
            <label htmlFor="grn-motif-photo" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Foto Motif Kain (Opsional)</label>
            <div className="flex min-w-0 items-center gap-2.5">
              <label htmlFor="grn-motif-photo" className="inline-flex min-h-11 sm:min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-2 text-xs font-semibold text-alora-navy hover:bg-white">
                <ImagePlus className="h-4 w-4 text-alora-gold-ink" />
                <span>Upload Foto</span>
                <input id="grn-motif-photo" name="motifPhoto" type="file" accept="image/*" onChange={onPhotoUpload} className="hidden" />
              </label>
              {photoUrl ? <img src={photoUrl} alt="Motif" className="h-10 w-12 shrink-0 rounded-lg border border-alora-border object-cover" /> : null}
              {photoMeta ? <OverflowMarqueeText text={photoMeta} className="text-xs tabular-nums text-[#334155]" /> : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
