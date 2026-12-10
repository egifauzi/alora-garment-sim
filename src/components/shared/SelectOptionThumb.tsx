import React, { useEffect, useState } from 'react';
import {
  buildMonogramInitials,
  formatSwatchMonogram,
  resolveSwatchStyle,
  type SwatchStyle,
} from './swatchColorFallback';

export type SelectOptionThumbSize = 'sm' | 'md' | 'lg';

export interface SelectOptionThumbData {
  label?: string;
  title?: string;
  thumbnailSrc?: string;
  thumbnailAlt?: string;
  thumbnailColorHint?: string;
  thumbnailInitials?: string;
}

export interface SelectOptionThumbProps {
  option: SelectOptionThumbData;
  size?: SelectOptionThumbSize;
  boxClassName?: string;
  className?: string;
}

export interface SwatchVisual extends SwatchStyle {
  initials: string;
}

export const SELECT_OPTION_THUMB_PX: Record<SelectOptionThumbSize, number> = {
  sm: 24,
  md: 28,
  lg: 32,
};

const SIZE_BOX_CLASSES: Record<SelectOptionThumbSize, string> = {
  sm: 'h-6 w-6 rounded-md',
  md: 'h-7 w-7 rounded-lg',
  lg: 'h-8 w-8 rounded-lg',
};

const SIZE_FONT_CLASSES: Record<SelectOptionThumbSize, string> = {
  sm: 'text-[0.5rem]',
  md: 'text-[0.5625rem]',
  lg: 'text-[0.625rem]',
};

export function resolveSwatchVisual(
  colorHint: string | undefined,
  seedLabel: string,
  explicitInitials?: string,
): SwatchVisual {
  const style = resolveSwatchStyle(colorHint, seedLabel);
  const trimmedExplicit = explicitInitials?.trim();
  const initials = trimmedExplicit
    ? formatSwatchMonogram(trimmedExplicit)
    : buildMonogramInitials(seedLabel);
  return { ...style, initials };
}

export const SelectOptionThumb: React.FC<SelectOptionThumbProps> = ({
  option,
  size = 'md',
  boxClassName,
  className = '',
}) => {
  const src = option.thumbnailSrc?.trim();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const fallbackLabel = option.label ?? option.title ?? '';
  const altText = option.thumbnailAlt ?? fallbackLabel;
  const boxClass = boxClassName ?? SIZE_BOX_CLASSES[size];
  const px = SELECT_OPTION_THUMB_PX[size];
  const extraClass = className ? ` ${className}` : '';

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={altText}
        width={px}
        height={px}
        loading="lazy"
        decoding="async"
        onError={() => setImgFailed(true)}
        className={`${boxClass} shrink-0 border border-alora-border-strong bg-alora-linen object-cover${extraClass}`}
      />
    );
  }

  const visual = resolveSwatchVisual(
    option.thumbnailColorHint,
    fallbackLabel,
    option.thumbnailInitials,
  );
  return (
    <span
      aria-hidden="true"
      data-swatch-fallback="true"
      style={{ backgroundColor: visual.bg, color: visual.fg }}
      className={`inline-flex ${boxClass} shrink-0 select-none items-center justify-center overflow-hidden whitespace-nowrap border border-black/15 ${SIZE_FONT_CLASSES[size]} font-bold leading-none tracking-tighter${extraClass}`}
    >
      {visual.initials}
    </span>
  );
};
