import React, { useEffect, useRef, useState } from 'react';
import { AloraLogo } from '../brand/AloraLogo';
import { mountAlora3DScene } from './alora3dScene';

const SPLASH_SESSION_KEY = 'alora_splash_seen_v1';

export interface AloraSplashScreenProps {
  subtitle?: string;
  durationMs?: number;
  oncePerSession?: boolean;
  replayTrigger?: number;
  onComplete?: () => void;
}

export const AloraSplashScreen: React.FC<AloraSplashScreenProps> = ({
  subtitle = 'ATELIER & MANUFACTURING SYSTEM',
  durationMs = 2400,
  oncePerSession = true,
  replayTrigger = 0,
  onComplete,
}) => {
  const [visible, setVisible] = useState<boolean>(() => {
    if (replayTrigger > 0) return true;
    if (!oncePerSession || typeof window === 'undefined') return true;
    return window.sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
  });
  const [exiting, setExiting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [webglReady, setWebglReady] = useState(true);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (replayTrigger > 0) {
      setExiting(false);
      setProgress(0);
      setVisible(true);
    }
  }, [replayTrigger]);

  useEffect(() => {
    if (!visible || !canvasHostRef.current) return;
    const controller = mountAlora3DScene(canvasHostRef.current);
    if (!controller) {
      setWebglReady(false);
      return;
    }
    setWebglReady(true);
    return () => {
      controller.dispose();
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;

    const start = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const pct = Math.min(100, ((now - start) / durationMs) * 100);
      setProgress(pct);
      if (pct < 100) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, durationMs);

    const hideTimer = window.setTimeout(() => {
      if (typeof window !== 'undefined' && oncePerSession) {
        window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      }
      setVisible(false);
      setExiting(false);
      onCompleteRef.current?.();
    }, durationMs + 520);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(exitTimer);
      window.clearTimeout(hideTimer);
    };
  }, [visible, durationMs, oncePerSession]);

  const handleSkip = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => {
      if (typeof window !== 'undefined' && oncePerSession) {
        window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      }
      setVisible(false);
      setExiting(false);
      onCompleteRef.current?.();
    }, 360);
  };

  if (!visible) return null;

  return (
    <div
      role="presentation"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-between overflow-hidden bg-alora-navy text-white transition-all duration-500 ease-out ${
        exiting ? '-translate-y-full opacity-0' : 'translate-y-0 opacity-100'
      }`}
    >
      {/* Procedural 3D Silk Wave + Extruded Gold Emblem Canvas */}
      <div
        ref={canvasHostRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      />

      {/* Top Bar with Frosted Skip Action */}
      <div className="relative z-10 flex w-full items-center justify-end px-5 pt-5 sm:px-8">
        <button
          type="button"
          onClick={handleSkip}
          className="alora-glass-dark alora-glass-dark-interactive inline-flex min-h-11 items-center rounded-xl px-4 text-xs font-semibold tracking-wide text-[#F5EFE6] hover:text-white"
        >
          Lewati
        </button>
      </div>

      {/* Center Fallback Emblem if WebGL Unavailable */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6">
        {!webglReady && (
          <div className="mb-4">
            <AloraLogo variant="navy" size="lg" showWordmark={false} />
          </div>
        )}
      </div>

      {/* Bottom Frosted Atelier Plaque over Live 3D Silk Canvas */}
      <div className="relative z-10 w-full max-w-md px-5 pb-9 sm:pb-11">
        <div className="alora-glass-dark flex flex-col items-center rounded-2xl px-6 py-4 text-center">
          <h1 className="font-editorial text-2xl font-bold tracking-[0.24em] text-[#F5EFE6] sm:text-3xl">
            ALORA GARMENT
          </h1>
          <p className="mt-1.5 font-mono text-[10px] font-medium tracking-[0.26em] text-[#E6DEC8] uppercase sm:text-[11px]">
            {subtitle}
          </p>

          <div className="mt-4 h-[2px] w-full max-w-[220px] overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full bg-alora-gold-light transition-[width] duration-75 ease-linear"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default AloraSplashScreen;
