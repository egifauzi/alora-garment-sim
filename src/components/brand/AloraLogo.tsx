import React, { useId } from 'react';
import {
  ALORA_EMBLEM_PALETTES,
  ALORA_EMBLEM_VIEWBOX,
  ALORA_MASTER_LAYERS,
  type AloraGradientStop,
} from './aloraEmblemPaths';
import { BRAND_WORDMARK_FONT_FAMILY } from './AloraPrintBrandLockup';

export interface AloraLogoProps {
  variant?: 'navy' | 'light' | 'monochrome';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  layout?: 'horizontal' | 'stacked';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: { icon: 18, title: 'text-xs tracking-[0.16em]', sub: 'text-[0.5rem] tracking-[0.26em]' },
  sm: { icon: 28, title: 'text-sm tracking-[0.18em]', sub: 'text-[0.5625rem] tracking-[0.28em]' },
  md: { icon: 38, title: 'text-lg tracking-[0.20em]', sub: 'text-[0.625rem] tracking-[0.30em]' },
  lg: { icon: 54, title: 'text-2xl tracking-[0.22em]', sub: 'text-xs tracking-[0.34em]' },
  xl: { icon: 192, title: 'text-4xl tracking-[0.24em]', sub: 'text-sm tracking-[0.36em]' },
} as const;

const MASTER_SOLID_LAYER_KEYS = [
  'ivoryMonogram',
  'ivorySilk',
  'champagneMonogram',
  'champagneSilk',
  'silkShadow',
  'bronzeGold',
  'brightGold',
  'antiqueGold',
] as const;

type MasterSolidLayerKey = (typeof MASTER_SOLID_LAYER_KEYS)[number];

const GRADIENT_COORDS: Record<
  MasterSolidLayerKey,
  { readonly x1: string; readonly y1: string; readonly x2: string; readonly y2: string }
> = {
  ivoryMonogram: { x1: '56', y1: '12', x2: '86', y2: '62' },
  ivorySilk: { x1: '10', y1: '20', x2: '110', y2: '108' },
  champagneMonogram: { x1: '52', y1: '10', x2: '94', y2: '52' },
  champagneSilk: { x1: '14', y1: '14', x2: '104', y2: '112' },
  silkShadow: { x1: '28', y1: '96', x2: '98', y2: '18' },
  bronzeGold: { x1: '20', y1: '112', x2: '108', y2: '10' },
  brightGold: { x1: '40', y1: '96', x2: '102', y2: '16' },
  antiqueGold: { x1: '28', y1: '96', x2: '98', y2: '18' },
};

const renderStops = (stops: readonly AloraGradientStop[]) =>
  stops.map((stop) => (
    <stop key={`${stop.offset}-${stop.color}`} offset={stop.offset} stopColor={stop.color} />
  ));

export const AloraLogo: React.FC<AloraLogoProps> = ({
  variant = 'navy',
  size = 'md',
  layout = 'horizontal',
  showWordmark = true,
  className = '',
}) => {
  const rawId = useId();
  const uid = rawId.replace(/:/g, '');
  const dim = SIZE_MAP[size];
  const isMono = variant === 'monochrome';
  const isNavy = variant === 'navy';
  const palette = isMono ? null : ALORA_EMBLEM_PALETTES[variant];

  const gradIds: Record<MasterSolidLayerKey, string> = {
    ivoryMonogram: `${uid}-${variant}-im`,
    ivorySilk: `${uid}-${variant}-is`,
    champagneMonogram: `${uid}-${variant}-cm`,
    champagneSilk: `${uid}-${variant}-cs`,
    silkShadow: `${uid}-${variant}-ss`,
    bronzeGold: `${uid}-${variant}-bg`,
    brightGold: `${uid}-${variant}-gd`,
    antiqueGold: `${uid}-${variant}-ag`,
  };

  const paletteStops: Record<MasterSolidLayerKey, readonly AloraGradientStop[]> | null = palette
    ? {
        ivoryMonogram: palette.ivoryMonogramStops,
        ivorySilk: palette.ivorySilkStops,
        champagneMonogram: palette.champagneMonogramStops,
        champagneSilk: palette.champagneSilkStops,
        silkShadow: palette.silkShadowStops,
        bronzeGold: palette.bronzeGoldStops,
        brightGold: palette.brightGoldStops,
        antiqueGold: palette.antiqueGoldStops,
      }
    : null;

  const wordmarkMain = isMono
    ? 'text-black'
    : isNavy
      ? 'text-[#DFC198]'
      : 'text-alora-navy';
  const wordmarkSub = isMono
    ? 'text-black'
    : isNavy
      ? 'text-[#F6EFE2]'
      : 'text-alora-gold-ink';

  const containerLayout =
    layout === 'stacked' ? 'flex-col items-center gap-2 text-center' : 'items-center gap-2.5';
  const svgClass = size === 'xl' && !showWordmark ? 'h-full w-full shrink-0' : 'shrink-0';

  return (
    <div className={`inline-flex select-none ${containerLayout} ${className}`}>
      <svg
        width={dim.icon}
        height={dim.icon}
        viewBox={ALORA_EMBLEM_VIEWBOX}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Alora Garment Emblem"
        className={svgClass}
      >
        {!isMono && paletteStops && (
          <defs>
            {MASTER_SOLID_LAYER_KEYS.map((key) => {
              const coords = GRADIENT_COORDS[key];
              return (
                <linearGradient
                  key={key}
                  id={gradIds[key]}
                  x1={coords.x1}
                  y1={coords.y1}
                  x2={coords.x2}
                  y2={coords.y2}
                  gradientUnits="userSpaceOnUse"
                >
                  {renderStops(paletteStops[key])}
                </linearGradient>
              );
            })}
          </defs>
        )}

        {MASTER_SOLID_LAYER_KEYS.map((key) => {
          const paint = isMono ? '#000000' : `url(#${gradIds[key]})`;
          const strokeWidth = isMono ? 0.52 : palette!.seamStrokeWidth;
          return (
            <path
              key={key}
              d={ALORA_MASTER_LAYERS[key]}
              fill={paint}
              stroke={paint}
              strokeWidth={strokeWidth}
              strokeLinejoin="round"
            />
          );
        })}

        {!isMono && palette?.showSpecularHighlight && (
          <path d={ALORA_MASTER_LAYERS.specularHighlight} fill="#FFFFFF" />
        )}
      </svg>

      {showWordmark && (
        <div className={`flex flex-col leading-none ${layout === 'stacked' ? 'items-center' : ''}`}>
          <span
            className={`font-editorial alora-brand-wordmark font-semibold uppercase ${dim.title} ${
              layout === 'stacked' ? 'pl-[0.20em]' : ''
            } ${wordmarkMain}`}
            style={{ fontFamily: BRAND_WORDMARK_FONT_FAMILY }}
          >
            ALORA
          </span>
          <span
            className={`alora-brand-wordmark mt-1 font-semibold uppercase ${dim.sub} ${
              layout === 'stacked' ? 'pl-[0.28em]' : ''
            } ${wordmarkSub}`}
            style={{ fontFamily: BRAND_WORDMARK_FONT_FAMILY }}
          >
            GARMENT
          </span>
        </div>
      )}
    </div>
  );
};
