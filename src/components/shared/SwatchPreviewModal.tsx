import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Layers, X } from 'lucide-react';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { OverflowMarqueeText } from './OverflowMarqueePlaceholder';
import { buildMonogramInitials, resolveSwatchStyle } from './swatchColorFallback';

export type PreviewEntityKind = 'motif' | 'model' | 'spk' | 'barang_jadi' | 'aksesoris';

export interface PreviewSwatchItem {
  src?: string;
  code?: string;
  name: string;
  colorVariant?: string;
  meta?: string;
}

export interface PreviewFactItem {
  label: string;
  value: string;
}

export interface PreviewModalAction {
  label: string;
  onClick: () => void;
}

export interface SwatchPreviewModalProps {
  open: boolean;
  entityKind?: PreviewEntityKind;
  title: string;
  subtitle?: string;
  primaryImageSrc?: string;
  primaryCode?: string;
  colorHint?: string;
  facts?: readonly PreviewFactItem[];
  action?: PreviewModalAction;
  swatches?: readonly PreviewSwatchItem[];
  onClose: () => void;
}

function inferEntityKind(
  explicitKind: PreviewEntityKind | undefined,
  primaryCode: string | undefined,
  title: string,
  swatches: readonly PreviewSwatchItem[],
): PreviewEntityKind {
  if (explicitKind) return explicitKind;
  const code = (primaryCode ?? '').trim().toUpperCase();
  if (code.startsWith('MTF-')) return 'motif';
  if (code.startsWith('MDL-')) return 'model';
  if (code.startsWith('ALR-B-') || code.startsWith('ALORA-FG-')) return 'barang_jadi';
  if (code.startsWith('ACC-') || code.startsWith('KEM-') || code.startsWith('SPR-')) return 'aksesoris';
  if (
    swatches.length === 1 &&
    ((primaryCode && swatches[0].code === primaryCode) || swatches[0].name === title)
  ) {
    return 'motif';
  }
  return 'spk';
}

const OVERLINE_BY_KIND: Record<PreviewEntityKind, string> = {
  motif: 'Pratinjau Motif Kain',
  model: 'Pratinjau Model Pakaian',
  spk: 'Pratinjau SPK & Motif Kain',
  barang_jadi: 'Pratinjau Barang Jadi',
  aksesoris: 'Pratinjau Aksesoris & Part',
};

function getComponentSectionTitle(kind: PreviewEntityKind, count: number): string {
  if (kind === 'model') return `Motif Kain Terhubung (${count} Motif)`;
  if (kind === 'barang_jadi') return `Motif Kain pada Barang Jadi (${count} Motif)`;
  return `Daftar Motif pada SPK (${count} Motif)`;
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
  entityKind,
  title,
  subtitle,
  primaryImageSrc,
  primaryCode,
  colorHint,
  facts = [],
  action,
  swatches = [],
  onClose,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useModalDialogA11y({ open, containerRef: dialogRef, onClose });

  if (!open) return null;

  const resolvedKind = inferEntityKind(entityKind, primaryCode, title, swatches);
  const isSingleEntity = resolvedKind === 'motif' || resolvedKind === 'aksesoris';
  const fallbackSwatch = isSingleEntity ? swatches[0] : undefined;
  const heroSrc = primaryImageSrc || fallbackSwatch?.src;
  const heroCode = primaryCode || fallbackSwatch?.code;
  const heroHint = colorHint || fallbackSwatch?.colorVariant;
  const singleMetaNote = isSingleEntity && facts.length === 0 ? fallbackSwatch?.meta : undefined;
  const showHeroCard = isSingleEntity || Boolean(primaryImageSrc || primaryCode || facts.length > 0);
  const showComponentSwatches = !isSingleEntity && swatches.length > 0;
  const showEmptyComponents =
    !isSingleEntity && (resolvedKind === 'model' || resolvedKind === 'spk') && swatches.length === 0;

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau ${title}`}
      data-testid="swatch-preview-modal"
      data-preview-kind={resolvedKind}
      onClick={onClose}
      className="alora-scrim-frost no-print fixed inset-0 z-[85] flex items-end justify-center p-0 sm:items-center sm:p-4"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="alora-modal-enter flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-alora-border-strong bg-white shadow-2xl focus:outline-none sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-alora-border bg-alora-navy px-4 py-3.5 text-white sm:px-5">
          <div className="min-w-0">
            <div className="alora-type-overline text-alora-gold-light">
              {OVERLINE_BY_KIND[resolvedKind]}
            </div>
            <h3 className="font-display mt-0.5 break-words text-base font-bold text-alora-linen sm:text-lg">
              {title}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Tutup pratinjau"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {showHeroCard ? (
            <div className="overflow-hidden rounded-2xl border border-alora-border bg-alora-linen/60 p-3.5">
              <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start">
                <PreviewArtworkBox
                  src={heroSrc}
                  alt={title}
                  colorHint={heroHint}
                  code={heroCode}
                  className={
                    isSingleEntity
                      ? 'h-52 w-full sm:h-44 sm:w-48 sm:shrink-0'
                      : 'h-44 w-full sm:h-36 sm:w-40 sm:shrink-0'
                  }
                />
                <div className="min-w-0 flex-1 space-y-2">
                  {heroCode ? (
                    <span className="inline-flex rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-bold tracking-[0.02em] tabular-nums text-alora-navy">
                      {heroCode}
                    </span>
                  ) : null}
                  <div className="font-display break-words text-base font-bold text-[#14171A]">
                    {title}
                  </div>
                  {subtitle ? (
                    <p className="break-words text-xs leading-relaxed text-[#334155]">{subtitle}</p>
                  ) : null}
                  {singleMetaNote ? (
                    <p className="text-xs font-medium tabular-nums text-alora-gold-ink">
                      {singleMetaNote}
                    </p>
                  ) : null}
                  {facts.length > 0 ? (
                    <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                      {facts.map((fact) => (
                        <div
                          key={fact.label}
                          className="rounded-xl border border-alora-border bg-white px-2.5 py-1.5 text-xs"
                        >
                          <div className="text-[0.6875rem] text-[#526071]">{fact.label}</div>
                          <div className="mt-0.5 break-words font-semibold tabular-nums text-[#14171A]">
                            {fact.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {showComponentSwatches ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-alora-navy">
                <Layers className="h-4 w-4 text-alora-gold-ink" />
                <span>{getComponentSectionTitle(resolvedKind, swatches.length)}</span>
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
          ) : showEmptyComponents ? (
            <div className="rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2.5 text-xs text-[#526071]">
              Belum ada motif kain terhubung.
            </div>
          ) : null}
        </div>

        <div
          className={`border-t border-alora-border bg-alora-linen px-3 py-3 sm:flex sm:w-auto sm:items-center sm:justify-end sm:gap-2 sm:px-5 ${
            action ? 'grid w-full grid-cols-2 gap-1.5' : 'flex w-full justify-end'
          }`}
        >
          {action ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                action.onClick();
              }}
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-alora-navy hover:border-alora-navy sm:min-h-10 sm:px-4 sm:text-xs"
            >
              <OverflowMarqueeText text={action.label} />
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2.5 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light sm:min-h-10 sm:px-5 sm:text-xs"
          >
            Tutup Pratinjau
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
