import React, { useId, useRef, useState } from 'react';
import { AlertTriangle, Camera, HardDrive, Trash2 } from 'lucide-react';
import {
  EntityThumbnail,
  getInventoryCategoryIconUri,
} from '../../components/shared';
import type { InventoryCategory } from '../../types';
import {
  compressInventorySamplePhoto,
  INVENTORY_SAMPLE_MAX_DIMENSION,
  INVENTORY_SAMPLE_TARGET_BYTES,
} from '../../utils/imageCompressor';
import type { StorageQuotaSnapshot } from '../../utils/storageQuota';

interface InventorySamplePhotoFieldProps {
  photoUrl: string;
  onChangePhotoUrl: (nextUrl: string) => void;
  category: InventoryCategory;
  skuCode: string;
  itemName: string;
  storageQuota: StorageQuotaSnapshot;
  storageQuotaExceeded: boolean;
}

function formatKb(bytes: number): string {
  const kb = Math.max(0, Math.round(bytes / 1024));
  return `${kb.toLocaleString('id-ID')} KB`;
}

export const InventorySamplePhotoField: React.FC<
  InventorySamplePhotoFieldProps
> = ({
  photoUrl,
  onChangePhotoUrl,
  category,
  skuCode,
  itemName,
  storageQuota,
  storageQuotaExceeded,
}) => {
  const photoInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [sizeInfo, setSizeInfo] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isNearQuota = storageQuota.level !== 'safe' || storageQuotaExceeded;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setCompressing(true);
    try {
      const result = await compressInventorySamplePhoto(file);
      onChangePhotoUrl(result.dataUrl);
      const targetNote =
        result.sizeBytes > INVENTORY_SAMPLE_TARGET_BYTES
          ? ' (ukuran di atas target 25 KB)'
          : '';
      setSizeInfo(
        `~${formatKb(result.sizeBytes)} foto terkompresi (${result.width}x${result.height}px)${targetNote}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memproses foto sampel barang.'
      );
    } finally {
      setCompressing(false);
    }
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-alora-border bg-alora-linen p-3">
      <div className="flex items-start gap-3">
        <EntityThumbnail
          src={photoUrl || undefined}
          fallbackSrc={getInventoryCategoryIconUri(category)}
          alt={itemName || skuCode || 'Foto sampel barang'}
          fallbackCode={skuCode || category}
          size="lg"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-xs font-semibold text-[#14171A]">
            Foto Sampel per-SKU (Opsional)
          </div>
          <p className="text-xs leading-relaxed text-[#334155]">
            Cukup 1 foto per SKU untuk membedakan kancing, benang, atau label
            serupa. Foto otomatis diperkecil hingga {INVENTORY_SAMPLE_MAX_DIMENSION}
            px agar ringan. Kosongkan untuk ikon kategori otomatis (belum diunggah).
          </p>
          {sizeInfo ? (
            <div className="text-xs font-semibold tabular-nums text-alora-success-ink">
              Tersimpan: {sizeInfo}
            </div>
          ) : photoUrl ? (
            <div className="text-xs text-[#334155]">
              {photoUrl.startsWith('http')
                ? 'Sumber: Tautan Foto Server'
                : 'Sumber: Foto Sampel Terkompresi'}
            </div>
          ) : null}
        </div>
      </div>

      <label htmlFor={photoInputId} className="sr-only">
        Unggah foto barang
      </label>
      <input
        id={photoInputId}
        name="inventoryPhoto"
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Unggah Foto Sampel per-SKU"
      />
      <div className={photoUrl ? 'grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2' : 'flex items-center gap-2'}>
        <button
          type="button"
          disabled={compressing}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-navy hover:border-alora-navy disabled:opacity-50 sm:min-h-10 sm:px-3 sm:text-xs"
        >
          <Camera className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" />
          <span>
            {compressing
              ? 'Memproses foto...'
              : photoUrl
              ? 'Ganti Foto Sampel'
              : 'Unggah Foto Sampel'}
          </span>
        </button>

        {photoUrl ? (
          <button
            type="button"
            onClick={() => {
              onChangePhotoUrl('');
              setSizeInfo(null);
              setErrorMsg(null);
            }}
            className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-danger-border bg-alora-danger-soft px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-danger-ink hover:bg-alora-danger-badge sm:min-h-10 sm:px-3 sm:text-xs"
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" />
            <span>Hapus Foto</span>
          </button>
        ) : null}
      </div>

      {errorMsg ? (
        <div className="rounded-lg border border-alora-danger-border bg-alora-danger-soft px-2.5 py-2 text-xs font-medium text-alora-danger-ink">
          {errorMsg}
        </div>
      ) : null}

      {isNearQuota ? (
        <div className="flex items-start gap-2 rounded-lg border border-alora-warning-border bg-alora-warning-soft px-2.5 py-2 text-xs text-alora-warning-ink">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-alora-warning" />
          <span>
            {storageQuotaExceeded
              ? 'Penyimpanan lokal perangkat penuh. Hapus foto sampel yang tidak perlu atau gunakan penyimpanan foto di server data pabrik.'
              : `Penyimpanan lokal terpakai ${storageQuota.usagePercent}%. Foto bersifat opsional per-SKU, gunakan hanya untuk item yang mirip secara visual.`}
          </span>
        </div>
      ) : null}
    </div>
  );
};

interface StorageQuotaStatusBarProps {
  quota: StorageQuotaSnapshot;
  exceeded: boolean;
}

export const StorageQuotaStatusBar: React.FC<StorageQuotaStatusBarProps> = ({
  quota,
  exceeded,
}) => {
  const isCritical = exceeded || quota.level === 'critical';
  const isWarning = !isCritical && quota.level === 'warning';
  const barPercent = Math.min(100, Math.max(2, quota.usagePercent));
  const accentBorder = isCritical
    ? 'border-l-alora-danger'
    : isWarning
    ? 'border-l-alora-warning'
    : 'border-l-alora-navy';
  const iconBoxTone = isCritical
    ? 'border-alora-danger-border bg-alora-danger-soft text-alora-danger'
    : isWarning
    ? 'border-alora-warning-border bg-alora-warning-soft text-alora-warning'
    : 'border-alora-border bg-alora-linen text-alora-navy';

  return (
    <div className="space-y-2.5">
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-alora-border border-l-[3px] ${accentBorder} bg-white px-4 py-3 shadow-2xs`}
      >
        <div className="flex items-center gap-2.5 text-[#14171A]">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${iconBoxTone}`}
          >
            <HardDrive className="h-4 w-4 shrink-0" />
          </div>
          <div>
            <div className="font-display text-sm font-bold text-[#14171A]">
              Indikator Penyimpanan Lokal
            </div>
            <div className="alora-type-caption">
              Kapasitas foto sampel &amp; data operasional perangkat
            </div>
          </div>
        </div>
        <div className="flex flex-1 items-center justify-end gap-3 sm:max-w-sm">
          <div className="h-2 w-24 overflow-hidden rounded-full border border-alora-border bg-alora-linen sm:w-32">
            <div
              style={{ width: `${barPercent}%` }}
              className={`h-full rounded-full transition-all ${
                isCritical
                  ? 'bg-alora-danger'
                  : isWarning
                  ? 'bg-alora-warning'
                  : 'bg-alora-navy'
              }`}
            />
          </div>
          <span className="whitespace-nowrap text-xs font-bold tabular-nums text-[#14171A]">
            {formatKb(quota.usedBytes)} / {formatKb(quota.quotaBytes)} •{' '}
            {quota.usagePercent}%
          </span>
        </div>
      </div>

      {isCritical || isWarning ? (
        <div
          role="alert"
          className={`flex items-start gap-2.5 rounded-2xl border border-alora-border border-l-[3px] bg-white px-4 py-3 shadow-2xs ${
            isCritical ? 'border-l-alora-danger' : 'border-l-alora-warning'
          }`}
        >
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
              isCritical
                ? 'border-alora-danger-border bg-alora-danger-soft text-alora-danger'
                : 'border-alora-warning-border bg-alora-warning-soft text-alora-warning'
            }`}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="font-display text-sm font-bold text-[#14171A]">
              {exceeded
                ? 'Kuota Penyimpanan Lokal Penuh: Perubahan Terbaru Belum Tersimpan di Perangkat'
                : isCritical
                ? 'Penyimpanan Lokal Hampir Penuh (>= 90%)'
                : 'Penggunaan Penyimpanan Lokal Mendekati Batas (>= 75%)'}
            </div>
            <p className="alora-type-caption">
              Foto sampel bersifat opsional per-SKU (barang generik cukup memakai
              ikon kategori otomatis tanpa beban memori) dan data foto siap
              dihubungkan ke server data pabrik.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
};
