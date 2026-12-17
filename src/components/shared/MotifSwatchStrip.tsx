import React, { useEffect, useState } from 'react';
import type { EntitySecondarySwatch } from './EntityThumbnail';
import type { PreviewSwatchItem } from './SwatchPreviewModal';
import { buildMonogramInitials, resolveSwatchStyle } from './swatchColorFallback';

export interface MaxFourSwatchSlice<T> {
  visible: T[];
  overflowCount: number;
}

/**
 * G's Universal Max-4 Motif Preview Rule:
 * - <= 4 connected motifs -> render ALL motifs (1..4 swatches, 0 "+N" chip).
 * - >= 5 connected motifs -> render 3 motifs + "+{N - 3}" chip (max 4 visual elements total).
 */
export function sliceMaxFourSwatches<T>(items: readonly T[]): MaxFourSwatchSlice<T> {
  if (items.length <= 4) {
    return { visible: items.slice(0, 4), overflowCount: 0 };
  }
  return {
    visible: items.slice(0, 3),
    overflowCount: items.length - 3,
  };
}

export interface BuildModelMotifSwatchStackParams {
  modelId: string | undefined;
  spks: readonly { id: string; modelId: string; status: string }[];
  spkMotifs: readonly { id: string; spkId: string; motifId: string }[];
  fabricMotifs: readonly {
    id: string;
    motifCode: string;
    motifName: string;
    colorVariant?: string;
    photoUrl?: string;
  }[];
}

export function collectModelConnectedMotifs(params: BuildModelMotifSwatchStackParams) {
  if (!params.modelId) return [];
  const spkIdSet = new Set(
    params.spks
      .filter((s) => s.modelId === params.modelId && s.status !== 'cancelled')
      .map((s) => s.id),
  );
  if (spkIdSet.size === 0) return [];

  const motifMap = new Map(params.fabricMotifs.map((m) => [m.id, m]));
  const seen = new Set<string>();
  const motifs: {
    id: string;
    motifCode: string;
    motifName: string;
    colorVariant?: string;
    photoUrl?: string;
  }[] = [];

  for (const sm of params.spkMotifs) {
    if (!spkIdSet.has(sm.spkId) || seen.has(sm.motifId)) continue;
    seen.add(sm.motifId);
    const m = motifMap.get(sm.motifId);
    motifs.push(
      m ?? {
        id: sm.motifId,
        motifCode: sm.motifId,
        motifName: sm.motifId,
      },
    );
  }
  return motifs;
}

export function buildModelMotifSwatchStack(
  params: BuildModelMotifSwatchStackParams,
): EntitySecondarySwatch[] {
  return collectModelConnectedMotifs(params).map((m) => ({
    src: m.photoUrl || undefined,
    alt: m.colorVariant ? `${m.motifName} (${m.colorVariant})` : m.motifName,
    colorHint: m.colorVariant,
    fallbackCode: m.motifCode,
  }));
}

export function buildModelPreviewSwatches(
  params: BuildModelMotifSwatchStackParams,
): PreviewSwatchItem[] {
  return collectModelConnectedMotifs(params).map((m) => ({
    src: m.photoUrl || undefined,
    code: m.motifCode,
    name: m.motifName,
    colorVariant: m.colorVariant,
  }));
}

const InlineSwatchChip: React.FC<{ item: EntitySecondarySwatch; zIndexClass: string }> = ({
  item,
  zIndexClass,
}) => {
  const src = item.src?.trim();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  const baseCls = `${zIndexClass} inline-flex h-[18px] w-[18px] shrink-0 overflow-hidden rounded-[5px] border border-alora-border-strong bg-white ring-[1.5px] ring-white shadow-2xs`;

  if (src && !failed) {
    return (
      <span className={baseCls} title={item.alt}>
        <img
          src={src}
          alt={item.alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  const swatch = resolveSwatchStyle(item.colorHint, item.fallbackCode || item.alt);
  const initials = buildMonogramInitials(item.alt || item.fallbackCode || 'AL');
  return (
    <span
      aria-label={item.alt}
      title={item.alt}
      style={{ backgroundColor: swatch.bg, color: swatch.fg }}
      className={`${baseCls} select-none items-center justify-center text-[0.5625rem] font-bold leading-none tracking-tight`}
    >
      {initials}
    </span>
  );
};

const Z_ORDER = ['z-40', 'z-30', 'z-20', 'z-10'] as const;

export interface MotifSwatchStripProps {
  items: readonly EntitySecondarySwatch[];
  label?: string;
  onPreview?: () => void;
  ariaLabel?: string;
  className?: string;
  labelClassName?: string;
}

export const MotifSwatchStrip: React.FC<MotifSwatchStripProps> = ({
  items,
  label,
  onPreview,
  ariaLabel,
  className = '',
  labelClassName = '',
}) => {
  if (items.length === 0 && !label) return null;

  const { visible, overflowCount } = sliceMaxFourSwatches(items);
  const titleText =
    items.length > 0
      ? `${items.length} Motif Terhubung: ${items.map((s) => s.alt).join(' • ')}`
      : label;

  const content = (
    <>
      {visible.length > 0 ? (
        <span
          data-motif-strip={items.length}
          title={titleText}
          className="isolate inline-flex shrink-0 items-center -space-x-1"
        >
          {visible.map((sw, idx) => (
            <InlineSwatchChip
              key={`${sw.fallbackCode ?? sw.alt}-${idx}`}
              item={sw}
              zIndexClass={Z_ORDER[idx] ?? 'z-10'}
            />
          ))}
          {overflowCount > 0 ? (
            <span
              data-motif-strip-overflow={overflowCount}
              className="z-50 inline-flex h-[18px] min-w-[20px] shrink-0 items-center justify-center rounded-[5px] border border-alora-gold/45 bg-alora-navy px-1 text-[0.625rem] font-bold leading-none tabular-nums text-alora-gold-light ring-[1.5px] ring-white shadow-2xs"
            >
              +{overflowCount}
            </span>
          ) : null}
        </span>
      ) : null}
      {label ? <span className={`shrink-0 max-sm:shrink max-sm:min-w-0 ${labelClassName}`.trim()}>{label}</span> : null}
    </>
  );

  if (onPreview && items.length > 0) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onPreview();
        }}
        aria-label={ariaLabel ?? titleText}
        title={titleText}
        className={`-my-1.5 -mx-1 inline-flex min-h-10 min-w-10 items-center gap-1.5 rounded-lg px-1 py-1.5 text-left transition-colors hover:bg-alora-stone/60 hover:text-alora-navy hover:underline focus-visible:outline-2 focus-visible:outline-alora-navy ${className}`.trim()}
      >
        {content}
      </button>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`.trim()}>{content}</span>
  );
};
