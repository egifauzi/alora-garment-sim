import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Lottie, type LottieHandle } from 'lottie-react';
import { AloraLogo } from '../brand/AloraLogo';
import { BRAND_WORDMARK_FONT_FAMILY } from '../brand/AloraPrintBrandLockup';
import aloraLogoRevealLottie from './aloraLogoRevealLottie.json';
import { SPLASH_CHOREOGRAPHY_STYLES } from './splashStyles';

const SPLASH_SESSION_KEY = 'alora_splash_seen_v1';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export const SETTLED_FRAME = 122;
export const DEFAULT_SPLASH_DURATION_MS = 3800;
export const REDUCED_MOTION_SPLASH_DURATION_MS = 1800;
export const SPLASH_EXIT_DURATION_MS = 550;
export const REDUCED_MOTION_EXIT_DURATION_MS = 220;

const isValidLottie =
  Array.isArray(aloraLogoRevealLottie?.layers) && aloraLogoRevealLottie.layers.length > 0;

export interface AloraSplashScreenProps {
  subtitle?: string;
  durationMs?: number;
  oncePerSession?: boolean;
  replayTrigger?: number;
  onComplete?: () => void;
}

class SplashLottieBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function stopAtSettledFrame(handle: LottieHandle | null): void {
  if (!handle) return;
  if (handle.animationItem) {
    handle.animationItem.goToAndStop(SETTLED_FRAME, true);
  } else {
    handle.seek(SETTLED_FRAME);
    handle.pause();
  }
}

export const AloraSplashScreen: React.FC<AloraSplashScreenProps> = ({
  subtitle = 'Atelier & Manufacturing System',
  durationMs = DEFAULT_SPLASH_DURATION_MS,
  oncePerSession = false,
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
  const [lottieFailed, setLottieFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia(REDUCED_MOTION_QUERY).matches
      : false
  );

  const lottieRef = useRef<LottieHandle | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const exitTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const skipTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const clearAutoTimers = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    clearAutoTimers();
    if (skipTimerRef.current !== null) {
      window.clearTimeout(skipTimerRef.current);
      skipTimerRef.current = null;
    }
  }, [clearAutoTimers]);

  const finishSplash = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    if (typeof window !== 'undefined' && oncePerSession) {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    }
    setVisible(false);
    setExiting(false);
    onCompleteRef.current?.();
  }, [oncePerSession]);

  useEffect(() => () => clearAllTimers(), [clearAllTimers]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (replayTrigger > 0) {
      clearAllTimers();
      completedRef.current = false;
      setExiting(false);
      setProgress(reducedMotion ? 100 : 0);
      setVisible(true);
      if (reducedMotion) {
        stopAtSettledFrame(lottieRef.current);
      } else {
        lottieRef.current?.stop();
        lottieRef.current?.play();
      }
    }
  }, [replayTrigger, reducedMotion, clearAllTimers]);

  useEffect(() => {
    if (visible && reducedMotion) {
      stopAtSettledFrame(lottieRef.current);
    }
  }, [visible, reducedMotion]);

  useEffect(() => {
    if (!visible || skipTimerRef.current !== null || completedRef.current) return;
    const effectiveDurationMs = reducedMotion
      ? Math.min(durationMs, REDUCED_MOTION_SPLASH_DURATION_MS)
      : durationMs;
    const exitDelay = reducedMotion ? REDUCED_MOTION_EXIT_DURATION_MS : SPLASH_EXIT_DURATION_MS;

    if (reducedMotion) {
      setProgress(100);
    } else {
      const start = performance.now();
      const tick = (now: number) => {
        const pct = Math.min(100, ((now - start) / effectiveDurationMs) * 100);
        setProgress(pct);
        if (pct < 100) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
        }
      };
      rafRef.current = window.requestAnimationFrame(tick);
    }

    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      setExiting(true);
    }, effectiveDurationMs);
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null;
      finishSplash();
    }, effectiveDurationMs + exitDelay);

    return () => {
      clearAutoTimers();
    };
  }, [visible, durationMs, reducedMotion, clearAutoTimers, finishSplash]);

  const lottieSubscriptions = useMemo(
    () => ({
      ready: () => {
        if (reducedMotion) stopAtSettledFrame(lottieRef.current);
      },
      error: () => setLottieFailed(true),
    }),
    [reducedMotion]
  );

  const handleSkip = useCallback(() => {
    if (exiting || completedRef.current) return;
    clearAutoTimers();
    setExiting(true);
    if (skipTimerRef.current !== null) {
      window.clearTimeout(skipTimerRef.current);
    }
    skipTimerRef.current = window.setTimeout(() => {
      skipTimerRef.current = null;
      finishSplash();
    }, reducedMotion ? REDUCED_MOTION_EXIT_DURATION_MS : 360);
  }, [exiting, reducedMotion, clearAutoTimers, finishSplash]);

  useEffect(() => {
    if (!visible || exiting) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, exiting, handleSkip]);

  if (!visible) return null;

  const staticFallback = (
    <div className="flex h-48 w-48 items-center justify-center sm:h-56 sm:w-56">
      <AloraLogo
        variant="navy"
        size="xl"
        showWordmark={false}
        className="h-48 w-48 sm:h-56 sm:w-56"
      />
    </div>
  );

  const exitClass = reducedMotion
    ? `alora-splash-exit-reduced ${exiting ? 'opacity-0' : 'opacity-100'}`
    : `alora-splash-exit-curtain ${
        exiting ? '-translate-y-full opacity-0' : 'translate-y-0 opacity-100'
      }`;

  return (
    <div
      role="region"
      aria-label="Layar Pembuka Alora Garment"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-between overflow-hidden bg-alora-navy text-white ${exitClass}`}
    >
      <style>{SPLASH_CHOREOGRAPHY_STYLES}</style>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(181,137,90,0.16),rgba(11,29,58,0)_60%)]"
      />
      <div className="relative z-10 flex w-full items-center justify-end px-5 pt-5 sm:px-8">
        <button
          type="button"
          onClick={handleSkip}
          className="alora-glass-dark alora-glass-dark-interactive inline-flex min-h-11 items-center rounded-xl px-4 text-xs font-semibold tracking-wide text-[#F5EFE6] hover:text-white"
        >
          Lewati
        </button>
      </div>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6">
        {!isValidLottie || lottieFailed ? (
          staticFallback
        ) : (
          <SplashLottieBoundary fallback={staticFallback}>
            <Lottie
              key={replayTrigger}
              lottieRef={lottieRef}
              src={aloraLogoRevealLottie}
              loop={false}
              autoplay={!reducedMotion}
              subscriptions={lottieSubscriptions}
              aria-label="Animasi Emblem Alora Garment"
              className="h-48 w-48 sm:h-56 sm:w-56"
            />
          </SplashLottieBoundary>
        )}
      </div>

      <div className="relative z-10 w-full max-w-md px-5 pb-9 sm:pb-11">
        <div
          key={`wordmark-${replayTrigger}`}
          className="alora-glass-dark flex flex-col items-center rounded-2xl px-6 py-4 text-center"
        >
          <h1
            className={`font-editorial alora-brand-wordmark text-[1.875rem] font-semibold tracking-[0.22em] pl-[0.22em] text-[#F5EFE6] sm:text-[2.25rem] ${
              reducedMotion ? '' : 'alora-splash-wordmark'
            }`}
            style={{ fontFamily: BRAND_WORDMARK_FONT_FAMILY }}
          >
            ALORA GARMENT
          </h1>
          <div
            aria-hidden="true"
            className={`mt-2.5 flex w-full max-w-[180px] items-center justify-center gap-2 ${
              reducedMotion ? '' : 'alora-splash-divider'
            }`}
          >
            <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#D4AF7A]/70" />
            <span className="h-1.5 w-1.5 rotate-45 bg-[#D4AF7A]" />
            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#D4AF7A]/70" />
          </div>
          <p
            className={`mt-2 font-sans text-xs font-medium tracking-[0.14em] pl-[0.14em] uppercase text-[#E6DEC8] ${
              reducedMotion ? '' : 'alora-splash-subtitle'
            }`}
          >
            {subtitle}
          </p>
          <div className="mt-4 h-[2px] w-full max-w-[220px] overflow-hidden rounded-full bg-white/20">
            <div
              className="origin-left h-full w-full bg-alora-gold-light will-change-transform"
              style={{ transform: `scaleX(${reducedMotion ? 1 : progress / 100})` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default AloraSplashScreen;
