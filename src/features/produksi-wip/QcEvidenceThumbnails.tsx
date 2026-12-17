import React, { useState } from 'react';
import { SwatchPreviewModal } from '../../components/shared';
import { QcEvidencePhotoPicker } from './QcEvidencePhotoPicker';

interface EvidencePreviewState {
  src: string;
  label: string;
  title: string;
}

/** Pratinjau foto bukti QC dengan ukuran besar (dipakai form, riwayat QC, dan kartu Area Reject). */
const EvidencePreviewModal: React.FC<{ preview: EvidencePreviewState | null; onClose: () => void }> = ({ preview, onClose }) => (
  <SwatchPreviewModal
    open={Boolean(preview)}
    entityKind="barang_jadi"
    title={preview?.title ?? 'Foto Bukti QC'}
    subtitle={preview?.label}
    primaryImageSrc={preview?.src}
    onClose={onClose}
  />
);

export interface QcEvidenceThumbnailsProps {
  photos?: readonly string[];
  title: string;
  className?: string;
}

/** Deretan foto kecil yang bisa diketuk untuk memperbesar. Tidak tampil bila tidak ada foto. */
export const QcEvidenceThumbnails: React.FC<QcEvidenceThumbnailsProps> = ({ photos, title, className = '' }) => {
  const [preview, setPreview] = useState<EvidencePreviewState | null>(null);
  if (!photos || photos.length === 0) return null;
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`} data-testid="qc-evidence-thumbnails">
      <span className="text-xs font-semibold text-[#334155]">Foto bukti:</span>
      {photos.map((src, idx) => (
        <button
          key={`${idx}-${src.length}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setPreview({ src, label: `Foto bukti ${idx + 1} dari ${photos.length}`, title });
          }}
          aria-label={`Perbesar foto bukti ${idx + 1} dari ${photos.length} (${title})`}
          className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-alora-border-strong bg-white hover:border-alora-navy"
        >
          <img src={src} alt={`Foto bukti ${idx + 1}`} loading="lazy" className="h-full w-full object-cover" />
        </button>
      ))}
      <EvidencePreviewModal preview={preview} onClose={() => setPreview(null)} />
    </div>
  );
};

export interface QcEvidencePhotoSectionProps {
  photos: string[];
  onChange: (next: string[]) => void;
  required: boolean;
  disabled?: boolean;
  showMissingError: boolean;
}

/** Bagian foto bukti pada form Final QC: wajib bila ada Grade B, Rework, atau Reject. */
export const QcEvidencePhotoSection: React.FC<QcEvidencePhotoSectionProps> = ({
  photos, onChange, required, disabled = false, showMissingError,
}) => {
  const [preview, setPreview] = useState<EvidencePreviewState | null>(null);
  if (!required) return null;
  const missing = showMissingError && photos.length === 0;
  return (
    <div className="rounded-xl border border-alora-border bg-alora-linen/60 p-3">
      <QcEvidencePhotoPicker
        photos={photos}
        onChange={onChange}
        required
        disabled={disabled}
        error={missing ? 'Foto bukti wajib diisi minimal 1 foto sebelum hasil QC disimpan.' : null}
        onPreview={(src, label) => setPreview({ src, label, title: 'Foto Bukti QC' })}
      />
      <EvidencePreviewModal preview={preview} onClose={() => setPreview(null)} />
    </div>
  );
};
