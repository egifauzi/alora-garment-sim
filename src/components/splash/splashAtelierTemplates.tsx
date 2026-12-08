import React from 'react';

export type AtelierTemplateEffect =
  | 'bias_cut'
  | 'atelier_pleats'
  | 'golden_loom'
  | 'couture_arch';

export interface SplashAtelierTemplateStageProps {
  effect: AtelierTemplateEffect;
  exiting: boolean;
  safeTopH: number;
  topCap: React.ReactNode;
}

export const RADIAL_AURA_STYLE: React.CSSProperties = {
  background:
    'radial-gradient(circle at 50% 46%, rgba(181, 137, 90, 0.16), rgba(11, 29, 58, 0) 60%)',
};

export const SolidNavyPreExitSurface: React.FC = () => (
  <div data-testid="alora-exit-solid-navy" className="relative h-full w-full bg-alora-navy">
    <div className="absolute inset-0" style={RADIAL_AURA_STYLE} />
  </div>
);

const PLEAT_INDICES = [0, 1, 2, 3, 4, 5, 6] as const;
const LOOM_BANDS = [
  { index: 0, direction: 'left', delayMs: 0 },
  { index: 1, direction: 'right', delayMs: 45 },
  { index: 2, direction: 'left', delayMs: 90 },
] as const;

const COUTURE_ARCH_PATH = 'M 122 216 L 122 122 A 78 78 0 0 1 278 122 L 278 216 Z';
const COUTURE_ARCH_INNER_PATH = 'M 127 212 L 127 122 A 73 73 0 0 1 273 122 L 273 212 Z';

export const SplashAtelierTemplateStage: React.FC<SplashAtelierTemplateStageProps> = ({
  effect,
  exiting,
  safeTopH,
  topCap,
}) => {
  if (effect === 'bias_cut') {
    return (
      <div
        aria-hidden="true"
        data-testid="alora-exit-stage"
        data-splash-transition-effect="bias_cut"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        {topCap}
        <div style={{ top: `${safeTopH}px` }} className="absolute inset-x-0 bottom-0 overflow-hidden">
          {exiting ? (
            <div
              data-testid="alora-exit-bias-cut-drape"
              style={{ left: '-60%', width: '220%' }}
              className="alora-exit-bias-cut-active absolute inset-y-0"
            >
              <svg
                viewBox="0 0 2200 1000"
                preserveAspectRatio="none"
                className="h-full w-full overflow-visible"
              >
                <defs>
                  <linearGradient id="aloraBiasShadowGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#050F21" stopOpacity="0" />
                    <stop offset="100%" stopColor="#050F21" stopOpacity="0.48" />
                  </linearGradient>
                  <linearGradient id="aloraBiasGoldGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#8A6136" />
                    <stop offset="28%" stopColor="#D4AF7A" />
                    <stop offset="52%" stopColor="#FFF2D1" />
                    <stop offset="78%" stopColor="#B5895A" />
                    <stop offset="100%" stopColor="#8A6136" />
                  </linearGradient>
                  <radialGradient id="aloraBiasAuraGrad" cx="50%" cy="46%" r="55%">
                    <stop offset="0%" stopColor="#B5895A" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#0B1D3A" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <polygon
                  points="555,0 598,0 268,1000 225,1000"
                  fill="url(#aloraBiasShadowGrad)"
                />
                <polygon points="595,0 2200,0 2200,1000 265,1000" fill="#0B1D3A" />
                <rect x="600" y="0" width="1000" height="1000" fill="url(#aloraBiasAuraGrad)" />
                <polygon points="595,0 612,0 282,1000 265,1000" fill="#13294B" />
                <line
                  x1="595"
                  y1="0"
                  x2="265"
                  y2="1000"
                  stroke="url(#aloraBiasGoldGrad)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <line
                  x1="609"
                  y1="0"
                  x2="279"
                  y2="1000"
                  stroke="#FFF2D1"
                  strokeOpacity="0.55"
                  strokeWidth="1.6"
                  strokeDasharray="12 7"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          ) : (
            <SolidNavyPreExitSurface />
          )}
        </div>
      </div>
    );
  }

  if (effect === 'atelier_pleats') {
    return (
      <div
        aria-hidden="true"
        data-testid="alora-exit-stage"
        data-splash-transition-effect="atelier_pleats"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        {topCap}
        <div style={{ top: `${safeTopH}px` }} className="absolute inset-x-0 bottom-0 overflow-hidden">
          {exiting ? (
            <div data-testid="alora-exit-pleats-group" className="relative h-full w-full">
              {PLEAT_INDICES.map((idx) => (
                <div
                  key={idx}
                  data-testid="alora-exit-pleat-fold"
                  style={{
                    left: `${(idx * 100) / PLEAT_INDICES.length}%`,
                    width: `calc(${100 / PLEAT_INDICES.length}% + 1px)`,
                    animationDelay: `${idx * 28}ms`,
                  }}
                  className="alora-exit-pleat-active absolute inset-y-0 bg-alora-navy"
                >
                  <span
                    className="pointer-events-none absolute inset-y-0 right-0 w-px bg-alora-gold/60"
                  />
                  <span
                    className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-[#050F21]/35 to-transparent"
                  />
                </div>
              ))}
            </div>
          ) : (
            <SolidNavyPreExitSurface />
          )}
        </div>
      </div>
    );
  }

  if (effect === 'golden_loom') {
    return (
      <div
        aria-hidden="true"
        data-testid="alora-exit-stage"
        data-splash-transition-effect="golden_loom"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        {topCap}
        <div style={{ top: `${safeTopH}px` }} className="absolute inset-x-0 bottom-0 overflow-hidden">
          {exiting ? (
            <div data-testid="alora-exit-loom-group" className="relative h-full w-full">
              {LOOM_BANDS.map((band) => (
                <div
                  key={band.index}
                  data-testid="alora-exit-loom-band"
                  style={{
                    top: `${(band.index * 100) / LOOM_BANDS.length}%`,
                    height: `calc(${100 / LOOM_BANDS.length}% + 1px)`,
                    animationDelay: `${band.delayMs}ms`,
                  }}
                  className={`absolute inset-x-0 border-y border-alora-gold/45 bg-alora-navy ${
                    band.direction === 'left'
                      ? 'alora-exit-loom-left-active'
                      : 'alora-exit-loom-right-active'
                  }`}
                >
                  <span className="pointer-events-none absolute inset-x-0 top-2 h-px bg-gradient-to-r from-transparent via-alora-gold-light/55 to-transparent" />
                  <span className="pointer-events-none absolute inset-x-0 bottom-2 h-px bg-gradient-to-r from-transparent via-alora-gold/45 to-transparent" />
                </div>
              ))}
            </div>
          ) : (
            <SolidNavyPreExitSurface />
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      data-testid="alora-exit-stage"
      data-splash-transition-effect="couture_arch"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      {topCap}
      <div style={{ top: `${safeTopH}px` }} className="absolute inset-x-0 bottom-0 overflow-hidden">
        {exiting ? (
          <svg
            viewBox="0 0 400 260"
            preserveAspectRatio="xMidYMid slice"
            data-testid="alora-exit-couture-arch-svg"
            className="alora-exit-couture-veil h-full w-full"
          >
            <defs>
              <radialGradient id="aloraCoutureAuraGrad" cx="50%" cy="46%" r="60%">
                <stop offset="0%" stopColor="#B5895A" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#0B1D3A" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="aloraCoutureGoldRim" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#8A6136" />
                <stop offset="35%" stopColor="#D4AF7A" />
                <stop offset="55%" stopColor="#FFF2D1" />
                <stop offset="100%" stopColor="#B5895A" />
              </linearGradient>
              <mask id="aloraCoutureArchMask">
                <rect x="0" y="0" width="400" height="260" fill="white" />
                <path
                  d={COUTURE_ARCH_PATH}
                  fill="black"
                  className="alora-exit-couture-arch-cutout"
                />
              </mask>
            </defs>
            <g mask="url(#aloraCoutureArchMask)">
              <rect x="0" y="0" width="400" height="260" fill="#0B1D3A" />
              <rect x="0" y="0" width="400" height="260" fill="url(#aloraCoutureAuraGrad)" />
            </g>
            <g className="alora-exit-couture-arch-rim">
              <path
                d={COUTURE_ARCH_PATH}
                fill="none"
                stroke="url(#aloraCoutureGoldRim)"
                strokeWidth="2.4"
              />
              <path
                d={COUTURE_ARCH_INNER_PATH}
                fill="none"
                stroke="#FFF2D1"
                strokeOpacity="0.6"
                strokeWidth="1"
              />
            </g>
          </svg>
        ) : (
          <SolidNavyPreExitSurface />
        )}
      </div>
    </div>
  );
};
