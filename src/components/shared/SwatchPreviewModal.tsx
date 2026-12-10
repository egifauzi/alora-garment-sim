import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Layers, X } from 'lucide-react';
import { buildMonogramInitials, resolveSwatchStyle } from './swatchColorFallback';

export interface PreviewSwatchItem {
  src?: string;
  code?: string;
  name: string;
  colorVariant?: string;
  meta?: string;
}

export interface SwatchPreviewModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  primaryImageSrc?: string;
  primaryCode?: string;
  swatches?: readonly PreviewSwatchItem[];
  onClose: () => void;
}

const PreviewArtworkBox: React.FC<{
  src?: string;
  alt: string;
  colorHint?: string;
  code?: string;
  className?: string;
}> = ({ src, alt, colorHint, code, className = 'h-40 w-full' }) => {
  const cleanSrc = src?.trim();
  if (cleanSrc) {
    return (
      <img
        src={cleanSrc}
        alt={alt}
        className={`${className} rounded-xl border border-alora-border bg-alora-linen object-cover`}
      />
    );
  }
  const style = resolveSwatchStyle(colorHint, code || alt);
  const initials = buildMonogramInitials(alt || code || 'AL');
  return (
    <div
      style={{ backgroundColor: style.bg, color: style.fg }}
      className={`${className} flex flex-col items-center justify-center rounded-xl border border-black/10 p-3 text-center select-none`}
    >
      <span className="font-display text-2xl font-bold tracking-tight">{initials}</span>
      {colorHint ? (
        <span className="mt-1 text-xs font-medium opacity-85">{colorHint}</span>
      ) : null}
    </div>
  );
};

export const SwatchPreviewModal: React.FC<SwatchPreviewModalProps> = ({
  open,
  title,
  subtitle,
  primaryImageSrc,
  primaryCode,
  swatches = [],
  onClose,
}) => {
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const hasSwatches = swatches.length > 0;

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau ${title}`}
      data-testid="swatch-preview-modal"
      onClick={onClose}
      className="alora-scrim-frost no-print fixed inset-0 z-[85] flex items-end justify-center p-0 sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="alora-modal-enter flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-alora-border-strong bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-alora-border bg-alora-navy px-4 py-3.5 text-white sm:px-5">
          <div className="min-w-0">
            <div className="alora-type-overline text-alora-gold-light">
              Pratinjau Visual Model &amp; Motif
            </div>
            <h3 className="font-display mt-0.5 break-words text-base font-bold text-alora-linen sm:text-lg">
              {title}
            </h3>
            {subtitle ? (
              <p className="mt-0.5 break-words text-xs text-slate-200">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Tutup pratinjau motif"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {primaryImageSrc || !hasSwatches ? (
            <div className="overflow-hidden rounded-2xl border border-alora-border bg-alora-linen/60 p-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <PreviewArtworkBox
                  src={primaryImageSrc}
                  alt={title}
                  code={primaryCode}
                  className="h-44 w-full sm:h-40 sm:w-44 sm:shrink-0"
                />
                <div className="min-w-0 space-y-1.5">
                  {primaryCode ? (
                    <span className="inline-flex rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-bold tracking-[0.02em] tabular-nums text-alora-navy">
                      {primaryCode}
                    </span>
                  ) : null}
                  <div className="font-display text-base font-bold text-[#14171A]">{title}</div>
                  {subtitle ? <p className="text-xs leading-relaxed text-[#334155]">{subtitle}</p> : null}
                </div>
              </div>
            </div>
          ) : null}

          {hasSwatches ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-alora-navy">
                <Layers className="h-4 w-4 text-alora-gold-ink" />
                <span>Lapisan Motif Kain ({swatches.length} Motif)</span>
              </div>
              <div
                className={`grid gap-3 ${
                  swatches.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                }`}
              >
                {swatches.map((sw, idx) => (
                  <div
                    key={`${sw.code ?? sw.name}-${idx}`}
                    className="overflow-hidden rounded-xl border border-alora-border bg-white p-3 shadow-2xs"
                  >
                    <PreviewArtworkBox
                      src={sw.src}
                      alt={sw.name}
                      colorHint={sw.colorVariant}
                      code={sw.code}
                      className="h-36 w-full"
                    />
                    <div className="mt-2.5 min-w-0 space-y-0.5">
                      {sw.code ? (
                        <div className="text-xs font-bold tracking-[0.02em] tabular-nums text-alora-navy">
                          {sw.code}
                        </div>
                      ) : null}
                      <div className="break-words text-sm font-bold text-[#14171A]">{sw.name}</div>
                      {sw.colorVariant ? (
                        <div className="text-xs text-[#334155]">{sw.colorVariant}</div>
                      ) : null}
                      {sw.meta ? (
                        <div className="pt-0.5 text-xs font-medium tabular-nums text-alora-gold-ink">
                          {sw.meta}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex justify-end border-t border-alora-border bg-alora-linen px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-xl bg-alora-navy px-5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
          >
            Tutup Pratinjau
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
