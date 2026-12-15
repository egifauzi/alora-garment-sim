import React, { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LottieLight, type LottieHandle } from 'lottie-react';
import { AloraLogo } from '../brand/AloraLogo';
import { BRAND_WORDMARK_FONT_FAMILY } from '../brand/AloraPrintBrandLockup';
import aloraLogoRevealLottie from './aloraLogoRevealLottie.json';
import { SplashExitStage } from './SplashExitStage';
import { SPLASH_CHOREOGRAPHY_STYLES } from './splashStyles';
import {
  DEFAULT_SPLASH_DURATION_MS, LOTTIE_PLAYBACK_SPEED, REDUCED_MOTION_EXIT_DURATION_MS,
  REDUCED_MOTION_SPLASH_DURATION_MS, SETTLED_FRAME, SPLASH_EXIT_DURATION_MS,
  SPLASH_LOCKUP_TIMING, computeAnchoredEmblemFlight, getEmblemTargetSelector,
  getSplashExitDurationMs, getSplashExitEasing, getTextStackTargetSelector,
  measureTopBarNavyHeight, shouldFlyEmblemForContext, useSplashTransitionEffect,
  type AnchoredEmblemFlight, type EmblemHandoffRect, type SplashDestinationContext,
  type SplashTransitionEffect,
} from './splashTransitionConfig';

export {
  DEFAULT_SPLASH_DURATION_MS, LOTTIE_PLAYBACK_SPEED, REDUCED_MOTION_EXIT_DURATION_MS,
  REDUCED_MOTION_SPLASH_DURATION_MS, SETTLED_FRAME, SPLASH_EXIT_DURATION_MS,
  SPLASH_LOCKUP_TIMING, computeAnchoredEmblemFlight, type AnchoredEmblemFlight, type EmblemHandoffRect,
};
export const SPLASH_TIMING = SPLASH_LOCKUP_TIMING;

const SPLASH_SESSION_KEY = 'alora_splash_seen_v1';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const LOTTIE_REVEAL_SEGMENT: readonly [number, number] = [0, SETTLED_FRAME];
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
const isValidLottie = Array.isArray(aloraLogoRevealLottie?.layers) && aloraLogoRevealLottie.layers.length > 0;
const WORDMARK_STYLE: React.CSSProperties = { fontFamily: BRAND_WORDMARK_FONT_FAMILY };

export interface AloraSplashScreenProps {
  subtitle?: string;
  durationMs?: number;
  oncePerSession?: boolean;
  replayTrigger?: number;
  transitionEffect?: SplashTransitionEffect;
  destinationContext?: SplashDestinationContext;
  onComplete?: () => void;
}

const SplashLottieBoundary = class extends Component<{ fallback: React.ReactNode; children: React.ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  render() { return this.state.hasError ? this.props.fallback : this.props.children; }
};

function stopAtSettledFrame(handle: LottieHandle | null): void {
  if (!handle) return;
  if (handle.animationItem) handle.animationItem.goToAndStop(SETTLED_FRAME, true);
  else { handle.seek(SETTLED_FRAME); handle.pause(); }
}

function resetMainArrivalStyles(): void {
  if (typeof document === 'undefined') return;
  const mainEl = document.getElementById('alora-main-content');
  if (!mainEl) return;
  for (const prop of ['transform', 'opacity', 'transition', 'will-change']) mainEl.style.removeProperty(prop);
}

function resolveDestinationContext(explicit?: SplashDestinationContext): SplashDestinationContext {
  if (explicit) return explicit;
  if (typeof document !== 'undefined') {
    const hasLogin = Boolean(document.querySelector('[data-testid="login-brand-emblem"]'));
    const hasTopbar = Boolean(document.querySelector('[data-testid="topbar-brand-emblem"]'));
    if (hasLogin && !hasTopbar) return 'login';
  }
  return 'app';
}

export const AloraSplashScreen: React.FC<AloraSplashScreenProps> = ({
  subtitle = 'Inventory & Production System',
  durationMs = DEFAULT_SPLASH_DURATION_MS,
  oncePerSession = false,
  replayTrigger = 0,
  transitionEffect,
  destinationContext,
  onComplete,
}) => {
  const storedEffect = useSplashTransitionEffect();
  const activeEffect: SplashTransitionEffect = transitionEffect ?? storedEffect;

  const [visible, setVisible] = useState<boolean>(() => {
    if (replayTrigger > 0 || !oncePerSession || typeof window === 'undefined') return true;
    try { return window.sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1'; } catch { return true; }
  });
  const [exiting, setExiting] = useState(false);
  const [emblemHandoffActive, setEmblemHandoffActive] = useState(false);
  const [topBarNavyH, setTopBarNavyH] = useState(0);
  const [lottieFailed, setLottieFailed] = useState(false);
  const [emblemSettled, setEmblemSettled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(REDUCED_MOTION_QUERY).matches : false
  );

  const lockupRowRef = useRef<HTMLDivElement | null>(null);
  const emblemWrapRef = useRef<HTMLDivElement | null>(null);
  const lottieRef = useRef<LottieHandle | null>(null);
  const mainAnimRef = useRef<Animation | null>(null);
  const emblemAnimRef = useRef<Animation | null>(null);
  const topbarTextAnimRef = useRef<Animation | null>(null);
  const targetEmblemRef = useRef<HTMLElement | null>(null);
  const activeEffectRef = useRef<SplashTransitionEffect>(activeEffect);
  activeEffectRef.current = activeEffect;
  const destinationContextRef = useRef<SplashDestinationContext | undefined>(destinationContext);
  destinationContextRef.current = destinationContext;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const timersRef = useRef<{ exit: number | null; hide: number | null; skip: number | null }>({ exit: null, hide: null, skip: null });
  const exitingRef = useRef(false);
  const completedRef = useRef(false);
  const settledRef = useRef(false);

  const clearMainArrivalSettle = useCallback(() => {
    mainAnimRef.current?.cancel(); mainAnimRef.current = null; resetMainArrivalStyles();
  }, []);

  const restoreTargetEmblem = useCallback(() => {
    emblemAnimRef.current?.cancel(); emblemAnimRef.current = null;
    topbarTextAnimRef.current?.cancel(); topbarTextAnimRef.current = null;
    if (emblemWrapRef.current) {
      for (const p of ['animation', 'transform', 'transform-origin']) emblemWrapRef.current.style.removeProperty(p);
    }
    if (targetEmblemRef.current) {
      targetEmblemRef.current.style.removeProperty('opacity');
      targetEmblemRef.current = null;
    }
    setEmblemHandoffActive(false);
  }, []);

  const settleEmblem = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true; stopAtSettledFrame(lottieRef.current); setEmblemSettled(true);
  }, []);

  const triggerExit = useCallback(() => {
    const currentEffect = activeEffectRef.current;
    const exitDurationMs = getSplashExitDurationMs(currentEffect, reducedMotion);
    const resolvedContext = resolveDestinationContext(destinationContextRef.current);
    setTopBarNavyH(resolvedContext === 'login' ? 0 : measureTopBarNavyHeight());
    setExiting(true);
    if (reducedMotion || typeof document === 'undefined') return;

    if (shouldFlyEmblemForContext(currentEffect, resolvedContext)) {
      if (resolvedContext === 'login') {
        const loginCard = document.querySelector<HTMLElement>('[data-testid="login-surface-card"]');
        if (loginCard) { loginCard.style.animation = 'none'; loginCard.style.transform = 'none'; }
      }
      const targetLogoEl = document.querySelector<HTMLElement>(getEmblemTargetSelector(resolvedContext));
      const emblemEl = emblemWrapRef.current;
      const toRect = targetLogoEl?.getBoundingClientRect();
      if (targetLogoEl && emblemEl && toRect && toRect.width > 0 && typeof emblemEl.animate === 'function') {
        const visualRect = emblemEl.getBoundingClientRect();
        restoreTargetEmblem(); settleEmblem();
        emblemEl.style.animation = 'none'; emblemEl.style.transform = 'none'; emblemEl.style.transformOrigin = 'top left';
        const flight = computeAnchoredEmblemFlight(visualRect, emblemEl.getBoundingClientRect(), toRect);
        if (flight) {
          targetLogoEl.style.opacity = '0'; targetEmblemRef.current = targetLogoEl;
          const anim = emblemEl.animate(
            [{ transform: flight.fromTransform }, { transform: flight.toTransform }],
            { duration: exitDurationMs, easing: getSplashExitEasing(currentEffect), fill: 'forwards' }
          );
          const restoreOpacity = () => {
            if (targetEmblemRef.current === targetLogoEl) { targetLogoEl.style.removeProperty('opacity'); targetEmblemRef.current = null; }
          };
          anim.onfinish = restoreOpacity; anim.oncancel = restoreOpacity;
          emblemAnimRef.current = anim; setEmblemHandoffActive(true);
        } else {
          for (const p of ['animation', 'transform', 'transform-origin']) emblemEl.style.removeProperty(p);
        }
      }
      if (currentEffect === 'atelier_symphony') {
        const textStackEl = document.querySelector<HTMLElement>(getTextStackTargetSelector(resolvedContext));
        if (textStackEl && typeof textStackEl.animate === 'function') {
          topbarTextAnimRef.current?.cancel();
          const textAnim = textStackEl.animate(
            [{ opacity: 0, transform: 'translate3d(-10px, 0, 0)' }, { opacity: 1, transform: 'translate3d(0, 0, 0)' }],
            { delay: Math.round(exitDurationMs * 0.45), duration: Math.round(exitDurationMs * 0.55), easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' }
          );
          textAnim.onfinish = () => { if (topbarTextAnimRef.current === textAnim) topbarTextAnimRef.current = null; };
          topbarTextAnimRef.current = textAnim;
        }
      }
    }

    const mainEl = document.getElementById('alora-main-content');
    if (mainEl && typeof mainEl.animate === 'function') {
      mainAnimRef.current?.cancel();
      mainAnimRef.current = mainEl.animate(
        [{ opacity: 0.92, transform: 'translate3d(0, 10px, 0) scale(0.992)' }, { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }],
        { duration: exitDurationMs, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'none' }
      );
    }
  }, [reducedMotion, restoreTargetEmblem, settleEmblem]);

  const clearTimers = useCallback((includeSkip: boolean) => {
    const t = timersRef.current;
    if (t.exit !== null) { window.clearTimeout(t.exit); t.exit = null; }
    if (t.hide !== null) { window.clearTimeout(t.hide); t.hide = null; }
    if (includeSkip && t.skip !== null) { window.clearTimeout(t.skip); t.skip = null; }
  }, []);

  const finishSplash = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true; exitingRef.current = false;
    clearMainArrivalSettle(); restoreTargetEmblem();
    if (typeof window !== 'undefined' && oncePerSession) { try { window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1'); } catch { /* ignore storage quota/privacy block */ } }
    setVisible(false); setExiting(false); onCompleteRef.current?.();
  }, [oncePerSession, clearMainArrivalSettle, restoreTargetEmblem]);

  useEffect(() => () => { clearTimers(true); clearMainArrivalSettle(); restoreTargetEmblem(); }, [clearTimers, clearMainArrivalSettle, restoreTargetEmblem]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    setReducedMotion(mq.matches); mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (replayTrigger <= 0) return;
    clearTimers(true); clearMainArrivalSettle(); restoreTargetEmblem();
    exitingRef.current = false; completedRef.current = false; settledRef.current = reducedMotion;
    setExiting(false); setTopBarNavyH(0); setEmblemSettled(reducedMotion); setVisible(true);
    if (reducedMotion) stopAtSettledFrame(lottieRef.current);
    else { lottieRef.current?.stop(); lottieRef.current?.play(); }
  }, [replayTrigger, reducedMotion, clearTimers, clearMainArrivalSettle, restoreTargetEmblem]);

  useEffect(() => { if (visible && reducedMotion) settleEmblem(); }, [visible, reducedMotion, settleEmblem]);

  useIsomorphicLayoutEffect(() => {
    const lockupRowEl = lockupRowRef.current;
    const emblemWrapEl = emblemWrapRef.current;
    if (!visible || !lockupRowEl || !emblemWrapEl) return;
    const updateCenterShift = () => {
      const shiftPx = Math.max(0, (lockupRowEl.offsetWidth - emblemWrapEl.offsetWidth) / 2);
      lockupRowEl.style.setProperty('--alora-splash-center-shift', `${shiftPx.toFixed(2)}px`);
    };
    updateCenterShift();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateCenterShift) : null;
    ro?.observe(lockupRowEl);
    ro?.observe(emblemWrapEl);
    window.addEventListener('resize', updateCenterShift);
    let cancelled = false;
    document.fonts?.ready.then(() => { if (!cancelled) updateCenterShift(); });
    return () => { cancelled = true; ro?.disconnect(); window.removeEventListener('resize', updateCenterShift); };
  }, [visible, replayTrigger, subtitle]);

  useEffect(() => {
    if (!visible || exitingRef.current || timersRef.current.skip !== null || completedRef.current) return;
    const effectiveDurationMs = reducedMotion ? Math.min(durationMs, REDUCED_MOTION_SPLASH_DURATION_MS) : durationMs;
    const exitDelay = getSplashExitDurationMs(activeEffectRef.current, reducedMotion);
    timersRef.current.exit = window.setTimeout(() => {
      timersRef.current.exit = null;
      if (exitingRef.current || completedRef.current) return;
      exitingRef.current = true; triggerExit();
    }, effectiveDurationMs);
    timersRef.current.hide = window.setTimeout(() => { timersRef.current.hide = null; finishSplash(); }, effectiveDurationMs + exitDelay);
    return () => clearTimers(false);
  }, [visible, durationMs, reducedMotion, activeEffect, clearTimers, triggerExit, finishSplash]);

  const lottieSubscriptions = useMemo(() => ({
    ready: () => { if (reducedMotion) settleEmblem(); },
    frame: ({ currentFrame }: { currentFrame: number }) => { if (currentFrame >= SETTLED_FRAME) settleEmblem(); },
    complete: () => settleEmblem(), error: () => { setLottieFailed(true); settleEmblem(); },
  }), [reducedMotion, settleEmblem]);

  const handleSkip = useCallback((e?: React.SyntheticEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (exitingRef.current || completedRef.current) return;
    exitingRef.current = true; clearTimers(false); triggerExit();
    if (timersRef.current.skip !== null) window.clearTimeout(timersRef.current.skip);
    timersRef.current.skip = window.setTimeout(() => { timersRef.current.skip = null; finishSplash(); }, getSplashExitDurationMs(activeEffectRef.current, reducedMotion));
  }, [reducedMotion, clearTimers, triggerExit, finishSplash]);

  useEffect(() => {
    if (!visible || exiting) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSkip(); } };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, exiting, handleSkip]);

  if (!visible) return null;

  const showStaticEmblem = emblemSettled || reducedMotion || !isValidLottie || lottieFailed;
  const crispEmblem = <AloraLogo variant="navy" size="xl" showWordmark={false} className="h-full w-full" />;
  const rootExitClass = reducedMotion ? `alora-splash-reduced alora-splash-exit-reduced ${exiting ? 'opacity-0' : 'opacity-100'}` : '';
  const contentExitClass = exiting && !reducedMotion && !emblemHandoffActive ? 'alora-splash-content-exit' : '';
  const handoffFadeClass = emblemHandoffActive ? 'alora-splash-content-exit' : '';

  return (
    <div
      role="region"
      aria-label="Layar Pembuka Alora Garment"
      data-splash-transition-effect={activeEffect}
      data-splash-exiting={exiting ? 'true' : 'false'}
      onPointerDown={(e) => { e.stopPropagation(); }}
      onClick={handleSkip}
      className={`pointer-events-auto fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden text-white ${exiting ? 'cursor-default' : 'cursor-pointer'} ${rootExitClass}`.trim()}
    >
      <style>{SPLASH_CHOREOGRAPHY_STYLES}</style>
      <SplashExitStage effect={activeEffect} exiting={exiting} reducedMotion={reducedMotion} topBarNavyH={topBarNavyH} />

      <div className={`relative ${emblemHandoffActive ? 'z-40' : 'z-10'} flex w-full flex-col items-center justify-center px-4 sm:px-6 ${contentExitClass}`.trim()}>
        <div key={`lockup-${replayTrigger}`} ref={lockupRowRef} data-testid="alora-splash-lockup" className="inline-flex max-w-full items-center gap-2.5 sm:gap-4 md:gap-5">
          <div ref={emblemWrapRef} data-testid="alora-splash-emblem" className={`alora-splash-emblem-shift relative h-[4.5rem] w-[4.5rem] shrink-0 sm:h-24 sm:w-24 md:h-[6.875rem] md:w-[6.875rem] ${emblemHandoffActive ? 'z-40 opacity-100' : ''}`.trim()}>
            {!reducedMotion && isValidLottie && !lottieFailed && (
              <div className={`absolute inset-0 transition-opacity duration-200 ${emblemSettled ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>
                <SplashLottieBoundary fallback={crispEmblem}>
                  <LottieLight key={replayTrigger} lottieRef={lottieRef} src={aloraLogoRevealLottie} loop={false} speed={LOTTIE_PLAYBACK_SPEED} segment={LOTTIE_REVEAL_SEGMENT} autoplay={!reducedMotion} subscriptions={lottieSubscriptions} aria-label="Animasi Emblem Alora Garment" className="h-full w-full" />
                </SplashLottieBoundary>
              </div>
            )}
            <div aria-hidden={!showStaticEmblem} className={`absolute inset-0 flex items-center justify-center transition-opacity duration-200 ${showStaticEmblem ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
              {crispEmblem}
            </div>
          </div>

          <svg viewBox="0 0 16 112" fill="none" aria-hidden="true" data-testid="alora-splash-wavy-divider" className={`h-[4.25rem] w-3.5 shrink-0 sm:h-[5.75rem] sm:w-4 md:h-[6.5rem] md:w-4 ${handoffFadeClass}`.trim()}>
            <defs>
              <linearGradient id="aloraSplashDividerGold" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#8A6136" stopOpacity="0.15" /><stop offset="28%" stopColor="#D4AF7A" />
                <stop offset="52%" stopColor="#FFF2D1" /><stop offset="78%" stopColor="#B5895A" /><stop offset="100%" stopColor="#8A6136" stopOpacity="0.15" />
              </linearGradient>
            </defs>
            <path d="M8 4 C 13 24, 3 44, 8 60 C 13 76, 3 94, 8 108" stroke="url(#aloraSplashDividerGold)" strokeWidth="1.75" strokeLinecap="round" pathLength={100} className="alora-splash-wavy-divider-path" />
            <path d="M8 10 C 5 28, 11 46, 8 62 C 5 78, 11 94, 8 104" stroke="#FFF2D1" strokeOpacity="0.34" strokeWidth="0.7" strokeLinecap="round" pathLength={100} className="alora-splash-wavy-divider-filament" />
          </svg>

          <div data-testid="alora-splash-text-stack" className={`flex min-w-0 flex-col items-start text-left ${handoffFadeClass}`.trim()}>
            <div className="overflow-hidden">
              <h1 data-testid="alora-splash-wordmark-alora" className="alora-splash-line-alora alora-brand-wordmark font-editorial block whitespace-nowrap text-[1.6875rem] font-semibold leading-[0.9] tracking-[0.18em] text-[#F5EFE6] uppercase sm:text-[2.25rem] md:text-[2.6875rem]" style={WORDMARK_STYLE}>ALORA</h1>
            </div>
            <div className="mt-[0.1875rem] overflow-hidden sm:mt-1 md:mt-[0.3125rem]">
              <div data-testid="alora-splash-wordmark-garment" className="alora-splash-line-garment alora-brand-wordmark block whitespace-nowrap text-[1rem] font-medium leading-[1.05] tracking-[0.35em] text-[#F5EFE6] uppercase sm:text-[1.35rem] md:text-[1.6125rem]" style={WORDMARK_STYLE}>GARMENT</div>
            </div>
            <div className="mt-[0.5rem] overflow-hidden pb-[0.0625rem] sm:mt-[0.625rem] md:mt-[0.75rem]">
              <p data-testid="alora-splash-subtitle" className="alora-splash-line-subtitle block whitespace-nowrap font-sans text-[0.6875rem] font-medium leading-[1.2] tracking-[0.06em] text-[#E6DEC8] sm:text-[0.75rem] md:text-[0.8125rem]">{subtitle}</p>
            </div>
          </div>
        </div>

        <div data-testid="alora-splash-loader" role="status" aria-live="polite" className={`alora-splash-loader-enter mt-9 flex flex-col items-center sm:mt-11 ${handoffFadeClass}`.trim()}>
          <svg viewBox="0 0 216 18" fill="none" aria-hidden="true" className="h-3.5 w-44 overflow-hidden sm:w-56">
            <defs>
              <linearGradient id="aloraSplashLoaderGold" x1="0" y1="0" x2="72" y2="0" gradientUnits="userSpaceOnUse" spreadMethod="repeat">
                <stop offset="0%" stopColor="#8A6136" /><stop offset="26%" stopColor="#D4AF7A" /><stop offset="50%" stopColor="#FFF2D1" />
                <stop offset="74%" stopColor="#D4AF7A" /><stop offset="100%" stopColor="#8A6136" />
              </linearGradient>
              <linearGradient id="aloraSplashLoaderGuide" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#7A5326" stopOpacity="0" /><stop offset="20%" stopColor="#B5895A" stopOpacity="0.34" />
                <stop offset="50%" stopColor="#D4AF7A" stopOpacity="0.45" /><stop offset="80%" stopColor="#B5895A" stopOpacity="0.34" /><stop offset="100%" stopColor="#7A5326" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="aloraSplashLoaderFade" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="black" /><stop offset="18%" stopColor="white" /><stop offset="82%" stopColor="white" /><stop offset="100%" stopColor="black" />
              </linearGradient>
              <mask id="aloraSplashLoaderMask"><rect x="0" y="0" width="216" height="18" fill="url(#aloraSplashLoaderFade)" /></mask>
            </defs>
            <path d="M 0 9 Q 18 3, 36 9 T 72 9 T 108 9 T 144 9 T 180 9 T 216 9" stroke="url(#aloraSplashLoaderGuide)" strokeWidth="1.1" strokeLinecap="round" />
            <g mask="url(#aloraSplashLoaderMask)">
              <g className="alora-splash-thread-flow">
                <g className="alora-splash-thread-breath">
                  <path d="M -72 9 Q -54 3, -36 9 T 0 9 T 36 9 T 72 9 T 108 9 T 144 9 T 180 9 T 216 9 T 252 9 T 288 9" stroke="url(#aloraSplashLoaderGold)" strokeWidth="2.05" strokeLinecap="round" />
                  <path d="M -72 9 Q -54 3, -36 9 T 0 9 T 36 9 T 72 9 T 108 9 T 144 9 T 180 9 T 216 9 T 252 9 T 288 9" stroke="#FFF2D1" strokeOpacity="0.34" strokeWidth="0.7" strokeLinecap="round" />
                </g>
              </g>
            </g>
          </svg>
          <span className="sr-only">Menyiapkan ruang kerja Alora Garment</span>
        </div>
      </div>

      <div
        data-testid="alora-splash-tap-hint"
        className={`pointer-events-none absolute bottom-6 left-1/2 z-30 -translate-x-1/2 select-none whitespace-nowrap text-[0.6875rem] tracking-[0.08em] text-[#E6DEC8]/75 sm:bottom-8 ${
          exiting ? 'opacity-0 transition-opacity duration-150' : reducedMotion ? 'opacity-100' : 'alora-splash-tap-hint-enter'
        }`}
      >
        Ketuk di mana saja untuk melanjutkan
      </div>
    </div>
  );
};

export default AloraSplashScreen;
