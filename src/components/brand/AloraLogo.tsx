import React, { useId } from 'react';
import {
  ALORA_EMBLEM_PALETTES,
  ALORA_EMBLEM_PATHS,
  ALORA_EMBLEM_VIEWBOX,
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

  const gradIds = {
    goldDark: `${uid}-${variant}-gd`,
    goldBright: `${uid}-${variant}-gb`,
    thread: `${uid}-${variant}-th`,
    silkUpper: `${uid}-${variant}-su`,
    silkLower: `${uid}-${variant}-sl`,
    needle: `${uid}-${variant}-nd`,
  };

  const knockout = isMono ? '#FFFFFF' : palette!.knockout;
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
        {!isMono && palette && (
          <defs>
            <linearGradient id={gradIds.goldDark} x1="20" y1="104" x2="66" y2="16" gradientUnits="userSpaceOnUse">
              {renderStops(palette.goldDarkStops)}
            </linearGradient>
            <linearGradient id={gradIds.goldBright} x1="58" y1="14" x2="78" y2="58" gradientUnits="userSpaceOnUse">
              {renderStops(palette.goldBrightStops)}
            </linearGradient>
            <linearGradient id={gradIds.thread} x1="16" y1="68" x2="108" y2="24" gradientUnits="userSpaceOnUse">
              {renderStops(palette.threadStops)}
            </linearGradient>
            <linearGradient id={gradIds.silkUpper} x1="14" y1="60" x2="106" y2="102" gradientUnits="userSpaceOnUse">
              {renderStops(palette.silkUpperStops)}
            </linearGradient>
            <linearGradient id={gradIds.silkLower} x1="26" y1="74" x2="100" y2="104" gradientUnits="userSpaceOnUse">
              {renderStops(palette.silkLowerStops)}
            </linearGradient>
            <linearGradient id={gradIds.needle} x1="102" y1="20" x2="52" y2="104" gradientUnits="userSpaceOnUse">
              {renderStops(palette.needleStops)}
            </linearGradient>
          </defs>
        )}

        {/* 1. Continuous calligraphic gold thread loop behind apex of A & through needle eye */}
        <path
          d={ALORA_EMBLEM_PATHS.threadLoop}
          stroke={isMono ? '#000000' : `url(#${gradIds.thread})`}
          strokeWidth={isMono ? 2.8 : 2.25}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {/* 2. Sculpted Serif A with concave bracketed left serif foot & two-sided 3D bevel */}
        <path
          d={ALORA_EMBLEM_PATHS.monogramLeftAndBevel}
          fill={isMono ? '#000000' : `url(#${gradIds.goldDark})`}
        />
        <path
          d={ALORA_EMBLEM_PATHS.monogramRightHighlight}
          fill={isMono ? '#000000' : `url(#${gradIds.goldBright})`}
        />

        {/* 3. Parallel twin silk ribbon waves sweeping down into twin right leg tails */}
        {isMono && (
          <path
            d={ALORA_EMBLEM_PATHS.silkRibbonUpper}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={2.2}
            strokeLinejoin="round"
          />
        )}
        <path
          d={ALORA_EMBLEM_PATHS.silkRibbonUpper}
          fill={isMono ? '#000000' : `url(#${gradIds.silkUpper})`}
        />
        {isMono && (
          <path
            d={ALORA_EMBLEM_PATHS.silkRibbonLower}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={2.0}
            strokeLinejoin="round"
          />
        )}
        <path
          d={ALORA_EMBLEM_PATHS.silkRibbonLower}
          fill={isMono ? '#000000' : `url(#${gradIds.silkLower})`}
        />

        {/* 4. Surgical knockout gap where diagonal needle crosses over twin silk ribbons */}
        <path d={ALORA_EMBLEM_PATHS.needleRibbonKnockout} fill={knockout} />

        {/* 5. Sharp tapered diagonal sewing needle with true even-odd transparent eye cutout */}
        <path
          d={`${ALORA_EMBLEM_PATHS.needleBody} ${ALORA_EMBLEM_PATHS.needleEye}`}
          fill={isMono ? '#000000' : `url(#${gradIds.needle})`}
          fillRule="evenodd"
          clipRule="evenodd"
        />

        {/* 6. Outgoing thread overpass emerging from eye center over lower-right eye wall */}
        <path
          d={ALORA_EMBLEM_PATHS.threadEyeOverpass}
          stroke={isMono ? '#000000' : `url(#${gradIds.thread})`}
          strokeWidth={isMono ? 2.8 : 2.25}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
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
