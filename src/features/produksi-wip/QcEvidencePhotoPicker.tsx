import React, { useId, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { compressImageFile } from '../../utils/imageCompressor';

export const QC_EVIDENCE_MAX_PHOTOS = 3;

export interface QcEvidencePhotoPickerProps {
  photos: string[];
  onChange: (next: string[]) => void;
  required?: boolean;
  disabled?: boolean;
  error?: string | null;
  onPreview?: (src: string, label: string) => void;
}

export const QcEvidencePhotoPicker: React.FC<QcEvidencePhotoPickerProps> = ({
  photos, onChange, required = false, disabled = false, error = null, onPreview,
}) => {
  const inputId = useId();
  const hintId = useId();
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const [compressing, setCompressing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const remaining = QC_EVIDENCE_MAX_PHOTOS - photos.length;
  const locked = disabled || compressing;
  const shownError = error ?? localError;

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, Math.max(0, remaining));
    e.target.value = '';
    if (files.length === 0) return;
    setCompressing(true);
    setLocalError(null);
    try {
      const added: string[] = [];
      for (const file of files) {
        const res = await compressImageFile(file, 520, 0.62);
        added.push(res.dataUrl);
      }
      onChange([...photosRef.current, ...added].slice(0, QC_EVIDENCE_MAX_PHOTOS));
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Foto gagal diproses. Coba ambil ulang.');
    } finally {
      setCompressing(false);
    }
  };

  return (
    <div className="space-y-2" data-testid="qc-evidence-photo-picker">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#14171A]">
          Foto Bukti QC{required ? <span className="text-alora-danger"> (wajib)</span> : ' (opsional)'}
        </span>
        <span className="text-xs tabular-nums text-[#334155]">{photos.length} dari {QC_EVIDENCE_MAX_PHOTOS} foto</span>
      </div>
      <p id={hintId} className="text-xs text-[#334155]">
        Foto barang Grade B, Rework, atau Reject agar bisa dicek ulang oleh Finance. Maksimal {QC_EVIDENCE_MAX_PHOTOS} foto.
      </p>

      <div className="grid grid-cols-3 gap-2">
        {photos.map((src, idx) => (
          <div key={`${idx}-${src.length}`} className="relative aspect-square overflow-hidden rounded-xl border border-alora-border-strong bg-white">
            <button
              type="button"
              onClick={() => onPreview?.(src, `Foto bukti QC ${idx + 1}`)}
              disabled={!onPreview}
              aria-label={`Lihat foto bukti QC ${idx + 1}`}
              className="h-full w-full"
            >
              <img src={src} alt={`Foto bukti QC ${idx + 1}`} loading="lazy" className="h-full w-full object-cover" />
            </button>
            {!locked && (
              <button
                type="button"
                onClick={() => onChange(photos.filter((_, i) => i !== idx))}
                aria-label={`Hapus foto bukti QC ${idx + 1}`}
                className="absolute right-1 top-1 inline-flex h-10 w-10 items-center justify-center rounded-full bg-alora-navy text-white shadow-sm hover:bg-alora-navy-light"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        ))}

        {remaining > 0 && (
          <label
            htmlFor={inputId}
            className={`flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-1 text-center text-[0.6875rem] font-semibold ${
              shownError ? 'border-alora-danger bg-alora-danger-soft text-alora-danger-ink' : 'border-alora-border-strong bg-alora-linen text-alora-navy'
            } ${locked ? 'pointer-events-none opacity-55' : 'hover:bg-white'}`}
          >
            <Camera className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{compressing ? 'Memproses...' : 'Ambil / Pilih Foto'}</span>
            <input
              id={inputId}
              name="qcEvidencePhotos"
              type="file"
              accept="image/*"
              multiple
              disabled={locked}
              aria-describedby={hintId}
              onChange={handleFiles}
              className="sr-only"
            />
          </label>
        )}
      </div>

      {shownError ? (
        <p role="alert" className="text-xs font-medium text-alora-danger-ink">{shownError}</p>
      ) : null}
    </div>
  );
};
