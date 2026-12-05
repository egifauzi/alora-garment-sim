import React, { useEffect, useState } from 'react';

export interface EntityThumbnailProps {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  secondarySrc?: string;
  secondaryAlt?: string;
  fallbackCode?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<EntityThumbnailProps['size']>, string> = {
  xs: 'h-7 w-7',
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
  lg: 'h-11 w-11',
};

function buildFallbackText(fallbackCode: string | undefined, alt: string): string {
  const source = (fallbackCode?.trim() || alt.trim()).replace(/^MTF-|^MDL-/i, '');
  const compact = source.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return (compact || 'IMG').slice(0, 4);
}

export const EntityThumbnail: React.FC<EntityThumbnailProps> = ({
  src,
  fallbackSrc,
  alt,
  secondarySrc,
  secondaryAlt,
  fallbackCode,
  size = 'md',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const [fallbackError, setFallbackError] = useState(false);
  const [secError, setSecError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  useEffect(() => {
    setFallbackError(false);
  }, [fallbackSrc]);

  useEffect(() => {
    setSecError(false);
  }, [secondarySrc]);

  const sizeClass = SIZE_CLASSES[size];
  const hasPrimary = Boolean(src && src.trim().length > 0 && !imgError);
  const hasFallbackImg = Boolean(
    !hasPrimary && fallbackSrc && fallbackSrc.trim().length > 0 && !fallbackError,
  );
  const hasSecondary = Boolean(secondarySrc && secondarySrc.trim().length > 0 && !secError);
  const fallbackLabel = buildFallbackText(fallbackCode, alt);

  return (
    <span className={`relative inline-flex shrink-0 align-middle ${sizeClass} ${className}`}>
      {hasPrimary ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setImgError(true)}
          className={`${sizeClass} shrink-0 rounded-lg border border-alora-border-strong bg-alora-linen object-cover`}
        />
      ) : hasFallbackImg ? (
        <img
          src={fallbackSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFallbackError(true)}
          className={`${sizeClass} shrink-0 rounded-lg border border-alora-border-strong bg-alora-linen object-cover`}
        />
      ) : (
        <span
          aria-label={alt}
          title={alt}
          className={`${sizeClass} inline-flex shrink-0 select-none items-center justify-center rounded-lg border border-alora-border-strong bg-alora-linen px-0.5 font-mono text-[9px] font-bold leading-none tracking-tight text-[#334155]`}
        >
          {fallbackLabel}
        </span>
      )}

      {hasSecondary && (
        <img
          src={secondarySrc}
          alt={secondaryAlt ?? alt}
          loading="lazy"
          decoding="async"
          onError={() => setSecError(true)}
          className="absolute -right-1 -bottom-1 h-[18px] w-[18px] shrink-0 rounded-md border border-alora-border-strong bg-white object-cover ring-1 ring-white"
        />
      )}
    </span>
  );
};
