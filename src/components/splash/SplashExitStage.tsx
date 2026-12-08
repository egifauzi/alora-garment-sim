import React from 'react';
import {
  RADIAL_AURA_STYLE,
  SolidNavyPreExitSurface,
  SplashAtelierTemplateStage,
} from './splashAtelierTemplates';
import type { SplashTransitionEffect } from './splashTransitionConfig';

export interface SplashExitStageProps {
  effect: SplashTransitionEffect;
  exiting: boolean;
  reducedMotion: boolean;
  topBarNavyH: number;
}

const SilkHemSvg: React.FC<{ gradId: string; shadowId: string }> = ({ gradId, shadowId }) => (
  <svg
    viewBox="0 0 1440 120"
    preserveAspectRatio="none"
    aria-hidden="true"
    className="pointer-events-none absolute inset-x-0 -top-[5.125rem] h-[5.25rem] w-full overflow-visible"
  >
    <defs>
      <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#8A6136" />
        <stop offset="28%" stopColor="#D4AF7A" />
        <stop offset="52%" stopColor="#FFF2D1" />
        <stop offset="76%" stopColor="#B5895A" />
        <stop offset="100%" stopColor="#8A6136" />
      </linearGradient>
      <linearGradient id={shadowId} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#050F21" stopOpacity="0" />
        <stop offset="100%" stopColor="#050F21" stopOpacity="0.46" />
      </linearGradient>
    </defs>
    <path
      d="M0 56 C 260 12, 520 96, 780 48 C 1040 4, 1260 88, 1440 40 L 1440 120 L 0 120 Z"
      fill={`url(#${shadowId})`}
    />
    <path
      d="M0 68 C 280 28, 540 104, 800 58 C 1060 14, 1280 92, 1440 50 L 1440 120 L 0 120 Z"
      fill="#13294B"
    />
    <path
      d="M0 76 C 270 36, 530 110, 790 66 C 1050 22, 1270 98, 1440 58 L 1440 120 L 0 120 Z"
      fill="#0B1D3A"
    />
    <path
      d="M0 76 C 270 36, 530 110, 790 66 C 1050 22, 1270 98, 1440 58"
      fill="none"
      stroke={`url(#${gradId})`}
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M0 68 C 280 28, 540 104, 800 58 C 1060 14, 1280 92, 1440 50"
      fill="none"
      stroke="#FFF2D1"
      strokeOpacity="0.45"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
);

export const SplashExitStage: React.FC<SplashExitStageProps> = ({
  effect,
  exiting,
  reducedMotion,
  topBarNavyH,
}) => {
  const safeTopH = Math.max(0, Math.round(topBarNavyH));
  const topCap = safeTopH > 0 ? (
    <div
      data-testid="alora-exit-topbar-cap"
      style={{ height: `${safeTopH}px` }}
      className={`pointer-events-none absolute inset-x-0 top-0 z-20 border-b border-alora-gold/30 bg-alora-navy ${
        exiting && !reducedMotion ? 'alora-exit-topcap-active' : ''
      }`}
    />
  ) : null;

  if (reducedMotion) {
    return (
      <div
        aria-hidden="true"
        data-testid="alora-exit-stage"
        data-splash-transition-effect={effect}
        className="pointer-events-none absolute inset-0 z-0 bg-alora-navy"
      >
        <div className="absolute inset-0" style={RADIAL_AURA_STYLE} />
      </div>
    );
  }

  if (
    effect === 'bias_cut' ||
    effect === 'atelier_pleats' ||
    effect === 'golden_loom' ||
    effect === 'couture_arch'
  ) {
    return (
      <SplashAtelierTemplateStage
        effect={effect}
        exiting={exiting}
        safeTopH={safeTopH}
        topCap={topCap}
      />
    );
  }

  if (effect === 'thread_seam') {
    return (
      <div
        aria-hidden="true"
        data-testid="alora-exit-stage"
        data-splash-transition-effect="thread_seam"
        style={{ '--alora-topbar-navy-h': `${safeTopH}px` } as React.CSSProperties}
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        {topCap}
        <div
          data-testid="alora-exit-seam-upper"
          className={`absolute inset-x-0 top-0 h-1/2 bg-alora-navy ${
            exiting ? 'alora-exit-seam-upper-active border-b border-alora-gold/45' : ''
          }`}
        />
        <div
          data-testid="alora-exit-seam-lower"
          className={`absolute inset-x-0 bottom-0 top-[calc(50%-1px)] bg-alora-navy ${
            exiting ? 'alora-exit-seam-lower-active' : ''
          }`}
        >
          {exiting && (
            <div className="alora-exit-seam-hem-reveal pointer-events-none absolute inset-x-0 top-0">
              <SilkHemSvg gradId="aloraSeamHemGold" shadowId="aloraSeamHemShadow" />
            </div>
          )}
        </div>
        {!exiting && <div className="absolute inset-0" style={RADIAL_AURA_STYLE} />}
        {exiting && (
          <svg
            viewBox="0 0 1200 32"
            preserveAspectRatio="none"
            className="absolute inset-x-0 top-1/2 z-10 h-6 w-full -translate-y-1/2"
          >
            <defs>
              <linearGradient id="aloraSeamLineGold" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#8A6136" />
                <stop offset="32%" stopColor="#D4AF7A" />
                <stop offset="50%" stopColor="#FFF2D1" />
                <stop offset="72%" stopColor="#B5895A" />
                <stop offset="100%" stopColor="#8A6136" />
              </linearGradient>
            </defs>
            <path
              d="M0 16 Q 75 6, 150 16 T 300 16 T 450 16 T 600 16 T 750 16 T 900 16 T 1050 16 T 1200 16"
              fill="none"
              stroke="url(#aloraSeamLineGold)"
              strokeWidth="2.6"
              strokeLinecap="round"
              pathLength={100}
              className="alora-exit-seam-line"
            />
          </svg>
        )}
      </div>
    );
  }

  if (effect === 'liquid') {
    return (
      <div
        aria-hidden="true"
        data-testid="alora-exit-stage"
        data-splash-transition-effect="liquid"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        {topCap}
        <div style={{ top: `${safeTopH}px` }} className="absolute inset-x-0 bottom-0 overflow-hidden">
          {exiting ? (
            <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" className="alora-exit-liquid-veil h-full w-full">
              <defs>
                <filter id="aloraLiquidWarpFilter" x="-15%" y="-15%" width="130%" height="130%">
                  <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves={2} seed={7} result="noise" />
                  <feDisplacementMap in="SourceGraphic" in2="noise" scale={30} xChannelSelector="R" yChannelSelector="G" />
                </filter>
                <radialGradient id="aloraLiquidAuraGrad" cx="50%" cy="46%" r="60%">
                  <stop offset="0%" stopColor="#B5895A" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#0B1D3A" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="aloraLiquidGoldRim" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#8A6136" />
                  <stop offset="35%" stopColor="#D4AF7A" />
                  <stop offset="55%" stopColor="#FFF2D1" />
                  <stop offset="100%" stopColor="#B5895A" />
                </linearGradient>
                <mask id="aloraLiquidApertureMask">
                  <rect x="0" y="0" width="400" height="260" fill="white" />
                  <circle cx="160" cy="130" r="180" fill="black" filter="url(#aloraLiquidWarpFilter)" className="alora-exit-liquid-cutout" />
                </mask>
              </defs>
              <g mask="url(#aloraLiquidApertureMask)">
                <rect x="0" y="0" width="400" height="260" fill="#0B1D3A" />
                <rect x="0" y="0" width="400" height="260" fill="url(#aloraLiquidAuraGrad)" />
              </g>
              <circle cx="160" cy="130" r="180" fill="none" stroke="url(#aloraLiquidGoldRim)" strokeWidth="4.5" filter="url(#aloraLiquidWarpFilter)" className="alora-exit-liquid-rim" />
            </svg>
          ) : (
            <SolidNavyPreExitSurface />
          )}
        </div>
      </div>
    );
  }

  if (effect === 'navy_morph' || effect === 'navy_morph_logo' || effect === 'gentle_zoom') {
    const activeCls =
      effect === 'navy_morph' || effect === 'navy_morph_logo'
        ? 'alora-exit-navy-morph-active border-b-2 border-alora-gold/70'
        : 'alora-exit-gentle-veil-active';
    return (
      <div
        aria-hidden="true"
        data-testid="alora-exit-stage"
        data-splash-transition-effect={effect}
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        {topCap}
        <div
          style={{ top: `${safeTopH}px` }}
          className={`absolute inset-x-0 bottom-0 bg-alora-navy ${exiting ? activeCls : ''}`}
        >
          {(effect === 'gentle_zoom' || !exiting) && (
            <div className="absolute inset-0" style={RADIAL_AURA_STYLE} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      data-testid="alora-exit-stage"
      data-splash-transition-effect="fabric"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      {topCap}
      <div
        data-testid="alora-exit-fabric-panel"
        style={{ top: `${safeTopH}px` }}
        className={`absolute inset-x-0 bottom-0 bg-alora-navy ${
          exiting ? 'alora-exit-fabric-active' : ''
        }`}
      >
        <SilkHemSvg gradId="aloraFabricHemGold" shadowId="aloraFabricHemShadow" />
        <div className="absolute inset-0" style={RADIAL_AURA_STYLE} />
      </div>
    </div>
  );
};
