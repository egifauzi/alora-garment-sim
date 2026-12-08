import React, { useEffect, useRef } from 'react';
import { BOWED_SILK_EXIT_DURATION_MS, isBowedSilkEffect } from './splashTransitionConfig';

export type AtelierTemplateEffect =
  | 'bowed_silk'
  | 'bowed_silk_logo'
  | 'velvet_luma'
  | 'header_seam';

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

const INITIAL_BOWED_FILL_D = 'M 0 0 L 1000 0 L 1000 1000 Q 500 1000 0 1000 Z';
const INITIAL_BOWED_STROKE_D = 'M 0 1000 Q 500 1000 1000 1000';

function cubicCoord(t: number, p1: number, p2: number): number {
  const u = 1 - t;
  return 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t;
}

export function easeSilkCubic(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 16; i += 1) {
    const mid = (lo + hi) * 0.5;
    if (cubicCoord(mid, 0.45, 0.16) < x) lo = mid;
    else hi = mid;
  }
  return cubicCoord((lo + hi) * 0.5, 0.02, 1);
}

const BowedSilkExitSvg: React.FC = () => {
  const fillPathRef = useRef<SVGPathElement | null>(null);
  const auraPathRef = useRef<SVGPathElement | null>(null);
  const strokePathRef = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
    let rafId = 0;
    let startTime: number | null = null;

    const step = (now: number) => {
      if (startTime === null) startTime = now;
      const raw = Math.min(1, Math.max(0, (now - startTime) / BOWED_SILK_EXIT_DURATION_MS));
      const p = easeSilkCubic(raw);
      const edgeY = 1000 * (1 - p);
      const bow = Math.sin(Math.pow(p, 0.85) * Math.PI) * 260 * (1 - 0.15 * p);
      const ctrlY = Math.min(996, edgeY + bow);
      const ey = edgeY.toFixed(2);
      const cy = ctrlY.toFixed(2);
      const fillD = `M 0 0 L 1000 0 L 1000 ${ey} Q 500 ${cy} 0 ${ey} Z`;
      const strokeD = `M 0 ${ey} Q 500 ${cy} 1000 ${ey}`;

      fillPathRef.current?.setAttribute('d', fillD);
      auraPathRef.current?.setAttribute('d', fillD);
      if (strokePathRef.current) {
        strokePathRef.current.setAttribute('d', strokeD);
        const fade = raw > 0.86 ? Math.max(0, 1 - (raw - 0.86) / 0.14) : 1;
        strokePathRef.current.setAttribute('stroke-opacity', fade.toFixed(3));
      }

      if (raw < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <svg
      viewBox="0 0 1000 1000"
      preserveAspectRatio="none"
      data-testid="alora-exit-bowed-silk-svg"
      className="h-full w-full overflow-visible"
    >
      <defs>
        <radialGradient id="aloraBowedSilkAura" cx="50%" cy="46%" r="60%">
          <stop offset="0%" stopColor="#B5895A" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#0B1D3A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="aloraBowedSilkGold" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#8A6136" />
          <stop offset="28%" stopColor="#D4AF7A" />
          <stop offset="50%" stopColor="#FFF2D1" />
          <stop offset="72%" stopColor="#D4AF7A" />
          <stop offset="100%" stopColor="#8A6136" />
        </linearGradient>
      </defs>
      <path ref={fillPathRef} d={INITIAL_BOWED_FILL_D} fill="#0B1D3A" />
      <path ref={auraPathRef} d={INITIAL_BOWED_FILL_D} fill="url(#aloraBowedSilkAura)" />
      <path
        ref={strokePathRef}
        data-testid="alora-exit-bowed-silk-stroke"
        d={INITIAL_BOWED_STROKE_D}
        fill="none"
        stroke="url(#aloraBowedSilkGold)"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const SplashAtelierTemplateStage: React.FC<SplashAtelierTemplateStageProps> = ({
  effect,
  exiting,
  safeTopH,
  topCap,
}) => {
  if (isBowedSilkEffect(effect)) {
    return (
      <div
        aria-hidden="true"
        data-testid="alora-exit-stage"
        data-splash-transition-effect={effect}
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        {topCap}
        <div style={{ top: `${safeTopH}px` }} className="absolute inset-x-0 bottom-0 overflow-hidden">
          {exiting ? <BowedSilkExitSvg /> : <SolidNavyPreExitSurface />}
        </div>
      </div>
    );
  }

  if (effect === 'velvet_luma') {
    return (
      <div
        aria-hidden="true"
        data-testid="alora-exit-stage"
        data-splash-transition-effect="velvet_luma"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        {topCap}
        <div style={{ top: `${safeTopH}px` }} className="absolute inset-x-0 bottom-0 overflow-hidden">
          {exiting ? (
            <svg
              viewBox="0 0 400 260"
              preserveAspectRatio="xMidYMid slice"
              data-testid="alora-exit-velvet-luma-svg"
              className="alora-exit-velvet-veil h-full w-full"
            >
              <defs>
                <radialGradient id="aloraVelvetAuraGrad" cx="50%" cy="46%" r="60%">
                  <stop offset="0%" stopColor="#B5895A" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#0B1D3A" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="aloraVelvetLumaCutout" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#000000" stopOpacity="1" />
                  <stop offset="42%" stopColor="#000000" stopOpacity="0.96" />
                  <stop offset="68%" stopColor="#000000" stopOpacity="0.52" />
                  <stop offset="88%" stopColor="#000000" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#000000" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="aloraVelvetChampagneRing" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#D4AF7A" stopOpacity="0" />
                  <stop offset="52%" stopColor="#D4AF7A" stopOpacity="0" />
                  <stop offset="74%" stopColor="#D4AF7A" stopOpacity="0.3" />
                  <stop offset="86%" stopColor="#FFF2D1" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#D4AF7A" stopOpacity="0" />
                </radialGradient>
                <mask id="aloraVelvetLumaMask">
                  <rect x="0" y="0" width="400" height="260" fill="white" />
                  <circle
                    cx="200"
                    cy="130"
                    r="240"
                    fill="url(#aloraVelvetLumaCutout)"
                    className="alora-exit-velvet-cutout"
                  />
                </mask>
              </defs>
              <g mask="url(#aloraVelvetLumaMask)">
                <rect x="0" y="0" width="400" height="260" fill="#0B1D3A" />
                <rect x="0" y="0" width="400" height="260" fill="url(#aloraVelvetAuraGrad)" />
              </g>
              <circle
                cx="200"
                cy="130"
                r="240"
                fill="url(#aloraVelvetChampagneRing)"
                className="alora-exit-velvet-bokeh"
              />
            </svg>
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
      data-splash-transition-effect="header_seam"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      {topCap}
      {exiting && (
        <svg
          viewBox="0 0 1200 6"
          preserveAspectRatio="none"
          data-testid="alora-exit-header-seam-stitch"
          style={{ top: `${safeTopH}px` }}
          className="pointer-events-none absolute inset-x-0 z-30 h-1.5 w-full -translate-y-1/2"
        >
          <defs>
            <linearGradient id="aloraHeaderSeamGold" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#8A6136" />
              <stop offset="28%" stopColor="#D4AF7A" />
              <stop offset="52%" stopColor="#FFF2D1" />
              <stop offset="76%" stopColor="#D4AF7A" />
              <stop offset="100%" stopColor="#8A6136" />
            </linearGradient>
          </defs>
          <line
            x1="0"
            y1="3"
            x2="1200"
            y2="3"
            stroke="url(#aloraHeaderSeamGold)"
            strokeWidth="1.8"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            pathLength={100}
            className="alora-exit-header-seam-line"
          />
        </svg>
      )}
      <div style={{ top: `${safeTopH}px` }} className="absolute inset-x-0 bottom-0 overflow-hidden">
        {exiting ? (
          <div
            data-testid="alora-exit-header-seam-body"
            className="alora-exit-header-seam-body-active relative h-full w-full bg-alora-navy"
          >
            <div
              className="alora-exit-header-seam-veil pointer-events-none absolute inset-x-0 top-0 h-8"
              style={{
                background:
                  'linear-gradient(180deg, rgba(212, 175, 122, 0.32) 0%, rgba(11, 29, 58, 0.92) 38%, rgba(11, 29, 58, 0) 100%)',
              }}
            />
            <div className="absolute inset-0" style={RADIAL_AURA_STYLE} />
          </div>
        ) : (
          <SolidNavyPreExitSurface />
        )}
      </div>
    </div>
  );
};
