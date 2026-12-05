import React, { useMemo } from 'react';
import { ImagePlus, Settings2 } from 'lucide-react';
import { AloraSelect, NumericInput, StatusBadge } from '../../components/shared';
import type { FabricMotif, FabricRoll, FabricType, RepeatOrderResolution } from '../../types';
import { getActiveMotifYards, padRollNum } from './fabricUiHelpers';

interface FabricGrnFieldsGridProps {
  fabricTypes: FabricType[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  fabricTypeId: string;
  onChangeFabricTypeId: (id: string) => void;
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
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none';

export const FabricGrnFieldsGrid: React.FC<FabricGrnFieldsGridProps> = ({
  fabricTypes, fabricMotifs, fabricRolls, fabricTypeId, onChangeFabricTypeId,
  onToggleNewType, onOpenManageTypes, motifName, onChangeMotifName, colorVariant,
  onChangeColorVariant, resolution, forceNewLot, onChangeForceNewLot, supplierName,
  onChangeSupplierName, rackLocation, onChangeRackLocation, minStockYards,
  onChangeMinStockYards, pendingFinance, onChangePendingFinance, pricePerYardRp,
  onChangePricePerYardRp, photoUrl, photoMeta, onPhotoUpload,
}) => {
  const hasMotifInput = motifName.trim() !== '';
  const isContinuingActive = hasMotifInput && resolution.mode === 'continue_existing_code';
  const isForcedNewLot = hasMotifInput && Boolean(resolution.hasActiveMatch) && forceNewLot;

  const activeMotifPills = useMemo(() => {
    if (!fabricTypeId) return [];
    return fabricMotifs
      .filter((m) => m.fabricTypeId === fabricTypeId && m.isActive)
      .map((m) => ({ motif: m, activeRollCount: getActiveMotifYards(m.id, fabricRolls).rollCount }))
      .filter((entry) => entry.activeRollCount > 0);
  }, [fabricMotifs, fabricRolls, fabricTypeId]);

  const supplierSuggestions = useMemo(
    () => Array.from(new Set(fabricRolls.map((r) => r.supplierName.trim()).filter(Boolean))),
    [fabricRolls]
  );

  const motifSuggestions = useMemo(
    () =>
      Array.from(
        new Set(
          fabricMotifs
            .filter((m) => !fabricTypeId || m.fabricTypeId === fabricTypeId)
            .map((m) => m.motifName)
        )
      ),
    [fabricMotifs, fabricTypeId]
  );

  const forceLotCheckbox = (borderCls: string) => (
    <label className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border ${borderCls} bg-white px-2.5 py-1 text-xs font-semibold text-[#14171A]`}>
      <input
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
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-alora-muted">
        <span className="alora-type-overline">Data Utama Kain</span>
        <span>
          Kolom bertanda <span className="font-bold text-alora-danger">*</span> wajib diisi.
        </span>
      </div>

      {/* Blok 1 — Data Utama Kain */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
            <label className="text-xs font-semibold text-[#14171A]">
              Jenis Bahan <span className="text-alora-danger">*</span>
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleNewType}
                className="inline-flex min-h-8 items-center rounded-lg border border-alora-border-strong bg-alora-linen px-2.5 py-1 text-[11px] font-semibold text-alora-navy hover:bg-white"
              >
                + Bahan Baru
              </button>
              <button
                type="button"
                onClick={onOpenManageTypes}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-alora-border bg-white px-2.5 py-1 text-[11px] font-semibold text-[#334155] hover:border-alora-navy hover:text-alora-navy"
              >
                <Settings2 className="h-3 w-3" />
                <span>Kelola Bahan</span>
              </button>
            </div>
          </div>
          <AloraSelect
            aria-label="Jenis Bahan"
            value={fabricTypeId}
            onChange={(e) => onChangeFabricTypeId(e.target.value)}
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
          <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
            Nama Motif <span className="text-alora-danger">*</span>
          </label>
          <input
            list="alora-motif-suggestions"
            type="text"
            value={motifName}
            onChange={(e) => onChangeMotifName(e.target.value)}
            placeholder="Contoh: Polkadot Klasik"
            className={`${INPUT_CLS} ${isContinuingActive ? 'border-alora-success ring-1 ring-alora-success/25 focus:border-alora-success' : ''}`}
          />
          <datalist id="alora-motif-suggestions">
            {motifSuggestions.map((name) => <option key={name} value={name} />)}
          </datalist>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
            Seri Warna (Opsional)
          </label>
          <input
            type="text"
            value={colorVariant}
            onChange={(e) => onChangeColorVariant(e.target.value)}
            placeholder="Contoh: Deep Navy / Sage"
            className={INPUT_CLS}
          />
        </div>
      </div>

      {activeMotifPills.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-alora-muted">Pilih Cepat Motif Aktif:</span>
          {activeMotifPills.map(({ motif, activeRollCount }) => {
            const isPicked =
              motifName.trim().toLowerCase() === motif.motifName.trim().toLowerCase() &&
              (colorVariant.trim() || 'Standar').toLowerCase() ===
                (motif.colorVariant.trim() || 'Standar').toLowerCase();
            return (
              <button
                key={motif.id}
                type="button"
                onClick={() => {
                  onChangeMotifName(motif.motifName);
                  onChangeColorVariant(motif.colorVariant);
                }}
                className={`inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                  isPicked
                    ? 'border-alora-success bg-alora-success-soft font-semibold text-alora-success-ink'
                    : 'border-alora-border bg-white text-[#14171A] hover:border-alora-navy hover:bg-alora-linen'
                }`}
              >
                <span>{motif.motifName}</span>
                <span className="text-alora-muted">• {motif.colorVariant}</span>
                <span className="font-mono text-[10px] text-alora-navy">({activeRollCount}R)</span>
              </button>
            );
          })}
        </div>
      ) : null}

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
              <span className="font-mono text-xs font-bold tabular-nums text-alora-success-ink">
                Kode {resolution.motifCode} • Roll {padRollNum(resolution.startRollNumber)}–
                {padRollNum(resolution.endRollNumber)} (sudah ada {resolution.activeRollCount ?? 0} roll)
              </span>
            </div>
            {forceLotCheckbox('border-alora-success-border')}
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-alora-success-ink">{resolution.reason}</p>
        </div>
      ) : isForcedNewLot ? (
        <div className="rounded-xl border border-alora-gold/50 border-l-[3px] border-l-alora-gold bg-alora-gold-muted px-3.5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge label="Lot / Celupan Baru" tone="gold" />
              <span className="font-mono text-xs font-bold tabular-nums text-[#5C3A16]">
                Kode {resolution.motifCode} • Roll R01–{padRollNum(resolution.endRollNumber)}
              </span>
            </div>
            {forceLotCheckbox('border-alora-gold/50')}
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#5C3A16]">{resolution.reason}</p>
        </div>
      ) : (
        <div className="rounded-xl border border-alora-border border-l-[3px] border-l-alora-navy bg-alora-linen px-3.5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge label="Motif Baru" tone="navy" />
            <span className="font-mono text-xs font-bold tabular-nums text-alora-navy">
              Kode {resolution.motifCode} • Roll R01–{padRollNum(resolution.endRollNumber)}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#334155]">{resolution.reason}</p>
        </div>
      )}

      {/* Harga Beli / Yard */}
      <div className="rounded-xl border border-alora-border bg-white p-3.5">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold text-[#14171A]">
            Harga Beli / Yard (Rp) <span className="text-alora-danger">*</span>
          </label>
          <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs font-semibold text-alora-warning-ink">
            <input
              type="checkbox"
              checked={pendingFinance}
              onChange={(e) => onChangePendingFinance(e.target.checked)}
              className="h-4 w-4 rounded border-alora-border-strong"
            />
            <span>Menunggu Nota</span>
          </label>
        </div>
        <NumericInput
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
        <p className="mt-1.5 text-[11px] text-alora-muted">
          Jika dicentang, harga akan dilengkapi Owner / Admin Finance di Laporan Valuasi → Rekonsiliasi Aset.
        </p>
      </div>

      {/* Blok 2 — Detail Tambahan (Opsional) */}
      <div className="border-t border-alora-border pt-3.5">
        <div className="mb-3 alora-type-overline">Detail Tambahan (Opsional)</div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">Supplier Kain (Opsional)</label>
            <input
              list="alora-supplier-suggestions"
              type="text"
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
            <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">Lokasi Rak / Area Terima (Opsional)</label>
            <input
              type="text"
              value={rackLocation}
              onChange={(e) => onChangeRackLocation(e.target.value.toUpperCase())}
              className={`${INPUT_CLS} font-mono uppercase`}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">Batas Stok Minimum Yard (Opsional)</label>
            <NumericInput
              allowDecimal
              min={0}
              ariaLabel="Batas Stok Minimum Yard"
              value={minStockYards}
              onChange={onChangeMinStockYards}
              inputClassName="rounded-xl text-xs font-semibold text-[#14171A]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">Foto Motif Kain (Opsional)</label>
            <div className="flex items-center gap-2.5">
              <label className="inline-flex min-h-11 sm:min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-2 text-xs font-semibold text-alora-navy hover:bg-white">
                <ImagePlus className="h-4 w-4 text-alora-gold-ink" />
                <span>Upload Foto</span>
                <input type="file" accept="image/*" onChange={onPhotoUpload} className="hidden" />
              </label>
              {photoUrl ? <img src={photoUrl} alt="Motif" className="h-10 w-12 shrink-0 rounded-lg border border-alora-border object-cover" /> : null}
              {photoMeta ? <span className="truncate font-mono text-[10px] text-[#334155]">{photoMeta}</span> : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
