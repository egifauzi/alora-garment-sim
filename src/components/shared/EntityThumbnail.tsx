import React, { useEffect, useRef, useState } from 'react';
import { sliceMaxFourSwatches } from './MotifSwatchStrip';
import { buildMonogramInitials, resolveSwatchStyle } from './swatchColorFallback';

export interface EntitySecondarySwatch {
  src?: string;
  alt: string;
  colorHint?: string;
  fallbackCode?: string;
}

export interface EntityThumbnailProps {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  secondarySrc?: string;
  secondaryAlt?: string;
  secondaryItems?: readonly EntitySecondarySwatch[];
  fallbackCode?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export interface BuildSpkMotifSwatchStackParams {
  spkId: string | undefined;
  spkMotifs: readonly { id: string; spkId: string; motifId: string }[];
  fabricMotifs: readonly {
    id: string;
    motifCode: string;
    motifName: string;
    colorVariant?: string;
    photoUrl?: string;
  }[];
  activeSpkMotifId?: string;
  activeMotifId?: string;
}

const SIZE_CLASSES: Record<NonNullable<EntityThumbnailProps['size']>, string> = {
  xs: 'h-7 w-7',
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
  lg: 'h-11 w-11',
};

export function buildEntityFallbackMonogram(fallbackCode: string | undefined, alt: string): string {
  const strippedCode = (fallbackCode ?? '')
    .trim()
    .replace(/^(?:MTF|MDL)-/i, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();
  if (strippedCode.length >= 2) return strippedCode.slice(0, 4);
  if (alt.replace(/[^A-Za-z0-9]/g, '').length > 0) return buildMonogramInitials(alt);
  return strippedCode || 'AL';
}

export function buildSpkMotifSwatchStack(
  params: BuildSpkMotifSwatchStackParams,
): EntitySecondarySwatch[] {
  const resolvedSpkId =
    params.spkId ||
    (params.activeSpkMotifId
      ? params.spkMotifs.find((sm) => sm.id === params.activeSpkMotifId)?.spkId
      : undefined);
  if (!resolvedSpkId) return [];

  const rows = params.spkMotifs.filter((sm) => sm.spkId === resolvedSpkId);
  if (rows.length === 0) return [];

  const motifMap = new Map(params.fabricMotifs.map((m) => [m.id, m]));
  const entries = rows.map((sm) => {
    const mtf = motifMap.get(sm.motifId);
    const swatch: EntitySecondarySwatch = mtf
      ? {
          src: mtf.photoUrl || undefined,
          alt: mtf.colorVariant ? `${mtf.motifName} (${mtf.colorVariant})` : mtf.motifName,
          colorHint: mtf.colorVariant,
          fallbackCode: mtf.motifCode,
        }
      : { src: undefined, alt: sm.motifId, fallbackCode: sm.motifId };
    return { spkMotifId: sm.id, motifId: sm.motifId, swatch };
  });

  let activeIdx = params.activeSpkMotifId
    ? entries.findIndex((e) => e.spkMotifId === params.activeSpkMotifId)
    : -1;
  if (activeIdx < 0 && params.activeMotifId) {
    activeIdx = entries.findIndex((e) => e.motifId === params.activeMotifId);
  }
  const orderedRaw =
    activeIdx > 0
      ? [entries[activeIdx], ...entries.filter((_, idx) => idx !== activeIdx)]
      : entries;

  const seenMotifs = new Set<string>();
  const deduped: EntitySecondarySwatch[] = [];
  for (const entry of orderedRaw) {
    if (seenMotifs.has(entry.motifId)) continue;
    seenMotifs.add(entry.motifId);
    deduped.push(entry.swatch);
  }
  return deduped;
}

function isImmediatelyVisibleSrc(src: string | undefined): boolean {
  return typeof window === 'undefined' || !src || src.trim().startsWith('data:image/');
}

const FadeThumbnailImg: React.FC<{
  src: string;
  alt: string;
  className: string;
  onError: () => void;
}> = ({ src, alt, className, onError }) => {
  const instant = isImmediatelyVisibleSrc(src);
  const [loaded, setLoaded] = useState<boolean>(instant);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (instant) {
      setLoaded(true);
      return;
    }
    const node = imgRef.current;
    setLoaded(Boolean(node && node.complete && node.naturalWidth > 0));
  }, [src, instant]);

  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={onError}
      className={`${className} transition-opacity duration-300 ease-out ${loaded ? 'opacity-100' : 'opacity-0'}`}
    />
  );
};

const MiniMotifSwatch: React.FC<{ item: EntitySecondarySwatch; frameClassName: string }> = ({
  item,
  frameClassName,
}) => {
  const src = item.src?.trim();
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [src]);

  if (src && !failed) {
    return (
      <span className={frameClassName}>
        <FadeThumbnailImg
          src={src}
          alt={item.alt}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  const swatch = resolveSwatchStyle(item.colorHint, item.fallbackCode || item.alt);
  const altAlphaLen = item.alt.replace(/[^A-Za-z0-9]/g, '').length;
  const initials = buildMonogramInitials(altAlphaLen >= 2 ? item.alt : (item.fallbackCode || item.alt || 'AL'));
  return (
    <span
      aria-label={item.alt}
      style={{ backgroundColor: swatch.bg, color: swatch.fg }}
      className={`${frameClassName} inline-flex select-none items-center justify-center text-[0.5625rem] font-bold leading-none tracking-tight`}
    >
      {initials}
    </span>
  );
};

const STACK_SWATCH_BASE =
  'absolute h-[18px] w-[18px] shrink-0 overflow-hidden rounded-[5px] border border-alora-border-strong bg-white ring-[1.5px] ring-white shadow-xs';
const STACK_SWATCH_FOUR =
  'absolute h-[17px] w-[17px] shrink-0 overflow-hidden rounded-[5px] border border-alora-border-strong bg-white ring-[1.5px] ring-white shadow-xs';

function getCornerFanClasses(visibleCount: number, hasOverflow: boolean): readonly string[] {
  if (visibleCount >= 4) {
    return [
      `${STACK_SWATCH_FOUR} z-40 -right-px -bottom-1 rotate-0`,
      `${STACK_SWATCH_FOUR} z-30 -right-[7px] -bottom-0.5 rotate-[2.5deg]`,
      `${STACK_SWATCH_FOUR} z-20 -right-[13px] bottom-0 rotate-[5deg]`,
      `${STACK_SWATCH_FOUR} z-10 -right-[19px] bottom-0.5 rotate-[7.5deg]`,
    ];
  }
  if (visibleCount === 3) {
    return hasOverflow
      ? [
          `${STACK_SWATCH_FOUR} z-30 -right-px -bottom-1 rotate-0`,
          `${STACK_SWATCH_FOUR} z-20 -right-[7px] -bottom-0.5 rotate-[3deg]`,
          `${STACK_SWATCH_FOUR} z-10 -right-[14px] bottom-0 rotate-[6deg]`,
        ]
      : [
          `${STACK_SWATCH_BASE} z-30 -right-px -bottom-1 rotate-0`,
          `${STACK_SWATCH_BASE} z-20 -right-2 -bottom-0.5 rotate-[3deg]`,
          `${STACK_SWATCH_BASE} z-10 -right-[15px] bottom-0 rotate-[7deg]`,
        ];
  }
  return [
    `${STACK_SWATCH_BASE} z-20 -right-0.5 -bottom-1 rotate-0`,
    `${STACK_SWATCH_BASE} z-10 -right-[11px] -bottom-0.5 rotate-[7deg]`,
  ];
}

export const EntityThumbnail: React.FC<EntityThumbnailProps> = ({
  src, fallbackSrc, alt, secondarySrc, secondaryAlt, secondaryItems,
  fallbackCode, size = 'md', className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const [fallbackError, setFallbackError] = useState(false);
  const [secError, setSecError] = useState(false);

  useEffect(() => { setImgError(false); }, [src]);
  useEffect(() => { setFallbackError(false); }, [fallbackSrc]);
  useEffect(() => { setSecError(false); }, [secondarySrc]);

  const sizeClass = SIZE_CLASSES[size];
  const hasPrimary = Boolean(src && src.trim().length > 0 && !imgError);
  const hasFallbackImg = Boolean(!hasPrimary && fallbackSrc && fallbackSrc.trim().length > 0 && !fallbackError);
  const stackCount = secondaryItems?.length ?? 0;
  const hasLegacySecondary = Boolean(stackCount === 0 && secondarySrc && secondarySrc.trim().length > 0 && !secError);
  const fallbackLabel = buildEntityFallbackMonogram(fallbackCode, alt);
  const stackMarginClass =
    stackCount >= 4 ? 'mr-5' : stackCount === 3 ? 'mr-3.5' : stackCount === 2 ? 'mr-2.5' : '';
  const stackSlice = secondaryItems && stackCount >= 2 ? sliceMaxFourSwatches(secondaryItems) : null;
  const fanClasses = stackSlice
    ? getCornerFanClasses(stackSlice.visible.length, stackSlice.overflowCount > 0)
    : [];
  const stackTitle =
    stackCount >= 2 && secondaryItems
      ? `${stackCount} Motif SPK: ${secondaryItems.map((s) => s.alt).join(' • ')}`
      : undefined;

  return (
    <span className={`relative isolate inline-flex shrink-0 align-middle ${sizeClass} ${stackMarginClass} ${className}`.trim()}>
      {hasPrimary && src ? (
        <FadeThumbnailImg
          src={src}
          alt={alt}
          onError={() => setImgError(true)}
          className={`${sizeClass} shrink-0 rounded-lg border border-alora-border-strong bg-alora-linen object-cover`}
        />
      ) : hasFallbackImg && fallbackSrc ? (
        <FadeThumbnailImg
          src={fallbackSrc}
          alt={alt}
          onError={() => setFallbackError(true)}
          className={`${sizeClass} shrink-0 rounded-lg border border-alora-border-strong bg-alora-linen object-cover`}
        />
      ) : (
        <span
          aria-label={alt}
          title={alt}
          className={`${sizeClass} inline-flex shrink-0 select-none items-center justify-center rounded-lg border border-alora-border-strong bg-alora-linen px-0.5 text-[0.5625rem] font-bold leading-none tracking-tight text-[#334155]`}
        >
          {fallbackLabel}
        </span>
      )}

      {hasLegacySecondary && secondarySrc && (
        <FadeThumbnailImg
          src={secondarySrc}
          alt={secondaryAlt ?? alt}
          onError={() => setSecError(true)}
          className="absolute -right-1 -bottom-1 h-[18px] w-[18px] shrink-0 rounded-md border border-alora-border-strong bg-white object-cover ring-1 ring-white"
        />
      )}

      {stackCount === 1 && secondaryItems ? (
        <MiniMotifSwatch
          item={secondaryItems[0]}
          frameClassName="absolute -right-1 -bottom-1 h-[18px] w-[18px] shrink-0 overflow-hidden rounded-[5px] border border-alora-border bg-white shadow-2xs ring-1 ring-white"
        />
      ) : null}

      {stackSlice ? (
        <span data-motif-stack={stackCount} title={stackTitle} className="pointer-events-auto absolute inset-0">
          {[...stackSlice.visible].reverse().map((sw, revIdx) => {
            const origIdx = stackSlice.visible.length - 1 - revIdx;
            return (
              <MiniMotifSwatch
                key={`${sw.fallbackCode ?? sw.alt}-${origIdx}`}
                item={sw}
                frameClassName={fanClasses[origIdx] ?? STACK_SWATCH_BASE}
              />
            );
          })}
          {stackSlice.overflowCount > 0 ? (
            <span
              data-motif-stack-overflow={stackSlice.overflowCount}
              className="absolute z-40 -right-[20px] bottom-2 rounded-full bg-alora-navy px-1 py-0.5 text-[0.625rem] font-bold leading-none tabular-nums text-alora-gold-light ring-[1.5px] ring-white shadow-xs"
            >
              +{stackSlice.overflowCount}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
};
