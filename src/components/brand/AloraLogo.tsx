import React from 'react';

export interface AloraLogoProps {
  variant?: 'navy' | 'light' | 'monochrome';
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: 28, title: 'text-sm tracking-[0.16em]', sub: 'text-[9px] tracking-[0.28em]' },
  md: { icon: 38, title: 'text-lg tracking-[0.18em]', sub: 'text-[10px] tracking-[0.30em]' },
  lg: { icon: 54, title: 'text-2xl tracking-[0.20em]', sub: 'text-xs tracking-[0.34em]' },
} as const;

export const AloraLogo: React.FC<AloraLogoProps> = ({
  variant = 'navy',
  size = 'md',
  showWordmark = true,
  className = '',
}) => {
  const dim = SIZE_MAP[size];
  const isMono = variant === 'monochrome';
  const isNavySurface = variant === 'navy';

  const primaryGold = isMono ? '#000000' : '#B5895A';
  const highlightGold = isMono ? '#000000' : isNavySurface ? '#DFC198' : '#8C6438';
  const ribbonColor = isMono ? '#000000' : isNavySurface ? '#F6EFE2' : '#0B1D3A';
  const wordmarkMain = isMono
    ? 'text-black'
    : isNavySurface
      ? 'text-[#DFC198]'
      : 'text-alora-navy';
  const wordmarkSub = isMono
    ? 'text-black'
    : isNavySurface
      ? 'text-[#F6EFE2]'
      : 'text-alora-gold';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={dim.icon}
        height={dim.icon}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Alora Garment Emblem"
        className="shrink-0"
      >
        {/* Thread loop behind monogram */}
        <path
          d="M27 19C17 20.5 11.5 26.5 13.5 34.5"
          stroke={primaryGold}
          strokeWidth={isMono ? '2.2' : '1.8'}
          strokeLinecap="round"
        />
        <path
          d="M37.5 17C44.5 13 54 15.5 52.5 25.5C51.8 29.2 49.2 31.8 46.5 33.2"
          stroke={primaryGold}
          strokeWidth={isMono ? '2.2' : '1.8'}
          strokeLinecap="round"
        />

        {/* Geometric Serif A Left & Right Pillars */}
        <path
          d="M31.5 9L17 49.5H13.5V52.5H23.5V49.5H20.8L31.8 19.5L38.2 35.5L41.8 33L33.2 9H31.5Z"
          fill={primaryGold}
        />
        <path
          d="M33.2 9L41.8 33L38.2 35.5L31.8 19.5L31.5 9H33.2Z"
          fill={highlightGold}
        />

        {/* Flowing Fabric Ribbon across A */}
        {isMono ? (
          <path
            d="M11.5 32.5C13.5 41 22.5 41.5 29.5 37.5C35.5 34 40.5 34.5 43.5 41.5C46 47.5 48.5 51.5 54 52.5C50 48.5 48 43 45.2 37C41.8 30 35.5 30.2 28.5 34.2C21.5 38.2 14.5 37.5 11.5 32.5Z"
            fill="#000000"
          />
        ) : (
          <>
            <path
              d="M11.5 31.5C13 41.5 22.5 42.2 29.8 38C35.8 34.5 40.5 35.2 43.2 42.2C45.6 48.4 48.5 52 54.5 52.5C50.4 49.2 48.5 43.8 45.8 37.2C42.5 29.5 35.6 30 28.4 34.2C21.4 38.2 14.2 37.2 11.5 31.5Z"
              fill={ribbonColor}
            />
            <path
              d="M15.5 38.5C21.5 40.5 26.8 38.2 32.5 35C37.2 32.4 40.8 34 43 39.5"
              stroke={primaryGold}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </>
        )}

        {/* Diagonal Sewing Needle + Eye */}
        <path
          d="M50.8 11.2C52.1 10.4 53.2 11.5 52.5 12.9L30.2 52.2L29.1 51.6L49.5 12.2C49.9 11.6 50.3 11.4 50.8 11.2Z"
          fill={highlightGold}
        />
        <ellipse
          cx="49.7"
          cy="14.5"
          rx="1.1"
          ry="2.8"
          transform="rotate(29 49.7 14.5)"
          fill={isMono ? '#FFFFFF' : isNavySurface ? '#0B1D3A' : '#FFFFFF'}
        />
      </svg>

      {showWordmark && (
        <div className="flex flex-col leading-none">
          <span className={`font-semibold uppercase ${dim.title} ${wordmarkMain}`}>
            ALORA
          </span>
          <span className={`mt-1 font-medium uppercase ${dim.sub} ${wordmarkSub}`}>
            GARMENT
          </span>
        </div>
      )}
    </div>
  );
};
