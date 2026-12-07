import React, { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Lottie, type LottieHandle } from 'lottie-react';
import { AloraLogo } from '../brand/AloraLogo';
import { BRAND_WORDMARK_FONT_FAMILY } from '../brand/AloraPrintBrandLockup';
import aloraLogoRevealLottie from './aloraLogoRevealLottie.json';
import { SPLASH_CHOREOGRAPHY_STYLES } from './splashStyles';

const SPLASH_SESSION_KEY = 'alora_splash_seen_v1';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export const SETTLED_FRAME = 122;
export const DEFAULT_SPLASH_DURATION_MS = 4500;
export const REDUCED_MOTION_SPLASH_DURATION_MS = 1400;
export const SPLASH_EXIT_DURATION_MS = 550;
export const REDUCED_MOTION_EXIT_DURATION_MS = 220;

const LOTTIE_REVEAL_SEGMENT: readonly [number, number] = [0, SETTLED_FRAME];
const LOTTIE_PLAYBACK_SPEED = 1.36;
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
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
  static getDerivedStateFromError() { return { hasError: true }; }
  render() { return this.state.hasError ? this.props.fallback : this.props.children; }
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
    if (replayTrigger > 0 || !oncePerSession || typeof window === 'undefined') return true;
    return window.sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
  });
  const [exiting, setExiting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [lottieFailed, setLottieFailed] = useState(false);
  const [emblemSettled, setEmblemSettled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia(REDUCED_MOTION_QUERY).matches
      : false
  );

  const lockupRowRef = useRef<HTMLDivElement | null>(null);
  const emblemWrapRef = useRef<HTMLDivElement | null>(null);
  const lottieRef = useRef<LottieHandle | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const timersRef = useRef<{ exit: number | null; hide: number | null; skip: number | null; raf: number | null }>({
    exit: null,
    hide: null,
    skip: null,
    raf: null,
  });
  const completedRef = useRef(false);
  const settledRef = useRef(false);

  const clearAutoTimers = useCallback(() => {
    const t = timersRef.current;
    if (t.raf !== null) { window.cancelAnimationFrame(t.raf); t.raf = null; }
    if (t.exit !== null) { window.clearTimeout(t.exit); t.exit = null; }
    if (t.hide !== null) { window.clearTimeout(t.hide); t.hide = null; }
  }, []);

  const clearAllTimers = useCallback(() => {
    clearAutoTimers();
    if (timersRef.current.skip !== null) {
      window.clearTimeout(timersRef.current.skip);
      timersRef.current.skip = null;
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

  const settleEmblem = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true;
    stopAtSettledFrame(lottieRef.current);
    setEmblemSettled(true);
  }, []);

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
    if (replayTrigger <= 0) return;
    clearAllTimers();
    completedRef.current = false;
    settledRef.current = reducedMotion;
    setExiting(false);
    setEmblemSettled(reducedMotion);
    setProgress(reducedMotion ? 100 : 0);
    setVisible(true);
    if (reducedMotion) {
      stopAtSettledFrame(lottieRef.current);
    } else {
      lottieRef.current?.stop();
      lottieRef.current?.play();
    }
  }, [replayTrigger, reducedMotion, clearAllTimers]);

  useEffect(() => {
    if (visible && reducedMotion) settleEmblem();
  }, [visible, reducedMotion, settleEmblem]);

  useIsomorphicLayoutEffect(() => {
    const lockupRowEl = lockupRowRef.current;
    const emblemWrapEl = emblemWrapRef.current;
    if (!visible || !lockupRowEl || !emblemWrapEl) return;

    const updateCenterShift = () => {
      const shiftPx = Math.max(0, (lockupRowEl.offsetWidth - emblemWrapEl.offsetWidth) / 2);
      lockupRowEl.style.setProperty('--alora-splash-center-shift', `${shiftPx.toFixed(2)}px`);
    };

    updateCenterShift();
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(updateCenterShift);
      resizeObserver.observe(lockupRowEl);
      resizeObserver.observe(emblemWrapEl);
    }
    window.addEventListener('resize', updateCenterShift);
    let cancelled = false;
    document.fonts?.ready.then(() => { if (!cancelled) updateCenterShift(); });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateCenterShift);
    };
  }, [visible, replayTrigger, subtitle]);

  useEffect(() => {
    if (!visible || timersRef.current.skip !== null || completedRef.current) return;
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
        timersRef.current.raf = pct < 100 ? window.requestAnimationFrame(tick) : null;
      };
      timersRef.current.raf = window.requestAnimationFrame(tick);
    }

    timersRef.current.exit = window.setTimeout(() => {
      timersRef.current.exit = null;
      setExiting(true);
    }, effectiveDurationMs);
    timersRef.current.hide = window.setTimeout(() => {
      timersRef.current.hide = null;
      finishSplash();
    }, effectiveDurationMs + exitDelay);

    return () => clearAutoTimers();
  }, [visible, durationMs, reducedMotion, clearAutoTimers, finishSplash]);

  const lottieSubscriptions = useMemo(
    () => ({
      ready: () => { if (reducedMotion) settleEmblem(); },
      frame: ({ currentFrame }: { currentFrame: number }) => {
        if (currentFrame >= SETTLED_FRAME) settleEmblem();
      },
      complete: () => settleEmblem(),
      error: () => { setLottieFailed(true); settleEmblem(); },
    }),
    [reducedMotion, settleEmblem]
  );

  const handleSkip = useCallback(() => {
    if (exiting || completedRef.current) return;
    clearAutoTimers();
    setExiting(true);
    if (timersRef.current.skip !== null) window.clearTimeout(timersRef.current.skip);
    timersRef.current.skip = window.setTimeout(() => {
      timersRef.current.skip = null;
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

  const showStaticEmblem = emblemSettled || reducedMotion || !isValidLottie || lottieFailed;
  const displayPct = Math.round(reducedMotion ? 100 : progress);
  const crispEmblem = (
    <AloraLogo variant="navy" size="xl" showWordmark={false} className="h-full w-full" />
  );
  const exitClass = reducedMotion
    ? `alora-splash-reduced alora-splash-exit-reduced ${exiting ? 'opacity-0' : 'opacity-100'}`
    : `alora-splash-exit-curtain ${exiting ? '-translate-y-full opacity-0' : 'translate-y-0 opacity-100'}`;

  return (
    <div
      role="region"
      aria-label="Layar Pembuka Alora Garment"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-alora-navy text-white ${exitClass}`}
    >
      <style>{SPLASH_CHOREOGRAPHY_STYLES}</style>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(181,137,90,0.16),rgba(11,29,58,0)_60%)]"
      />
      <div className="absolute inset-x-0 top-0 z-20 flex w-full items-center justify-end px-5 pt-5 sm:px-8">
        <button
          type="button"
          onClick={handleSkip}
          className="alora-glass-dark alora-glass-dark-interactive inline-flex min-h-11 items-center rounded-xl px-4 text-xs font-semibold tracking-wide text-[#F5EFE6] hover:text-white"
        >
          Lewati
        </button>
      </div>

      <div className="relative z-10 flex w-full flex-col items-center justify-center px-4 sm:px-6">
        <div
          key={`lockup-${replayTrigger}`}
          ref={lockupRowRef}
          data-testid="alora-splash-lockup"
          className="inline-flex max-w-full items-center gap-2.5 sm:gap-5 md:gap-6"
        >
          <div
            ref={emblemWrapRef}
            data-testid="alora-splash-emblem"
            className="alora-splash-emblem-shift relative h-14 w-14 shrink-0 sm:h-[5.25rem] sm:w-[5.25rem] md:h-[6.5rem] md:w-[6.5rem]"
          >
            {!reducedMotion && isValidLottie && !lottieFailed && (
              <div className={`absolute inset-0 transition-opacity duration-200 ${emblemSettled ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>
                <SplashLottieBoundary fallback={crispEmblem}>
                  <Lottie
                    key={replayTrigger}
                    lottieRef={lottieRef}
                    src={aloraLogoRevealLottie}
                    loop={false}
                    speed={LOTTIE_PLAYBACK_SPEED}
                    segment={LOTTIE_REVEAL_SEGMENT}
                    autoplay={!reducedMotion}
                    subscriptions={lottieSubscriptions}
                    aria-label="Animasi Emblem Alora Garment"
                    className="h-full w-full"
                  />
                </SplashLottieBoundary>
              </div>
            )}
            <div
              aria-hidden={!showStaticEmblem}
              className={`absolute inset-0 flex items-center justify-center transition-opacity duration-200 ${showStaticEmblem ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
            >
              {crispEmblem}
            </div>
          </div>

          <div
            aria-hidden="true"
            className="alora-splash-divider h-10 w-px shrink-0 bg-gradient-to-b from-transparent via-[#D4AF7A]/70 to-transparent sm:h-14 md:h-16"
          />

          <div className="alora-splash-copy-col flex min-w-0 flex-col items-start text-left">
            <h1
              data-testid="alora-splash-wordmark"
              className="alora-splash-wordmark alora-brand-wordmark font-editorial whitespace-nowrap text-[1.1875rem] font-semibold leading-none tracking-[0.12em] text-[#F5EFE6] uppercase sm:text-[1.875rem] sm:tracking-[0.17em] md:text-[2.375rem] md:tracking-[0.19em]"
              style={{ fontFamily: BRAND_WORDMARK_FONT_FAMILY }}
            >
              ALORA GARMENT
            </h1>
            <p className="alora-splash-subtitle mt-1.5 font-sans whitespace-nowrap text-[0.6875rem] font-medium leading-none tracking-[0.08em] text-[#E6DEC8] uppercase sm:mt-2 sm:text-[0.8125rem] sm:tracking-[0.12em] md:text-[0.875rem] md:tracking-[0.15em]">
              {subtitle}
            </p>
          </div>
        </div>

        <div
          data-testid="alora-splash-loader"
          role="status"
          aria-live="polite"
          className="alora-glass-dark mt-9 w-[15.5rem] rounded-full px-4 py-2.5 sm:mt-11 sm:w-[19rem]"
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="alora-splash-spinner h-4 w-4 shrink-0">
                <circle cx="8" cy="8" r="6.25" stroke="#D4AF7A" strokeOpacity="0.24" strokeWidth="1.5" />
                <path d="M8 1.75A6.25 6.25 0 0 1 14.25 8" stroke="#D4AF7A" strokeWidth="1.5" strokeLinecap="round" />
                <circle cx="8" cy="8" r="3.25" stroke="#F5EFE6" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="6 8" />
              </svg>
              <span className="font-sans text-xs font-medium tracking-wide text-[#F5EFE6]">Memuat ruang kerja...</span>
            </div>
            <span className="font-sans text-xs font-semibold tabular-nums text-[#D4AF7A]">{displayPct}%</span>
          </div>
          <div aria-hidden="true" className="mt-2 h-0.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full w-full origin-left bg-gradient-to-r from-[#B5895A] via-[#D4AF7A] to-[#FFF2D1] will-change-transform"
              style={{ transform: `scaleX(${reducedMotion ? 1 : progress / 100})` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default AloraSplashScreen;
