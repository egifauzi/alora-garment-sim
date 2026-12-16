import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LottieLight, type LottieHandle } from 'lottie-react';
import {
  ATELIER_LOTTIE_SETTLED_FRAME,
  getAtelierMicroLottieJson,
  type AtelierLottieKind,
  type AtelierLottieTone,
} from './atelierMicroLottieData';

export type AtelierLottieTrigger = 'mount' | 'hover' | 'click' | 'hover_and_click';

export interface AtelierMicroLottieProps {
  kind: AtelierLottieKind;
  size?: number;
  triggerOn?: AtelierLottieTrigger;
  triggerSeq?: number;
  tone?: AtelierLottieTone;
  className?: string;
  ariaHidden?: boolean;
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const LOTTIE_SEGMENT: readonly [number, number] = [0, ATELIER_LOTTIE_SETTLED_FRAME];
const TONE_HEX: Record<AtelierLottieTone, { primary: string; accent: string; highlight: string }> = {
  navy: { primary: '#0B1D3A', accent: '#B5895A', highlight: '#D4AF7A' },
  gold: { primary: '#B5895A', accent: '#D4AF7A', highlight: '#0B1D3A' },
  on_dark: { primary: '#F5F3EC', accent: '#D4AF7A', highlight: '#B5895A' },
};

class MicroLottieErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError(): { hasError: boolean } { return { hasError: true }; }
  render(): React.ReactNode { return this.state.hasError ? this.props.fallback : this.props.children; }
}

const AtelierMicroFallbackSvg: React.FC<{ kind: AtelierLottieKind; tone: AtelierLottieTone; size: number }> = ({
  kind, tone, size,
}) => {
  const c = TONE_HEX[tone];
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} fill="none" aria-hidden="true" className="block h-full w-full">
      {kind === 'tailor_needle' && (
        <>
          <path d="M34 14C40 16 40 27 29 29C24 32 15 40 9 36" stroke={c.accent} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M9 41H15M20 41H27M32 41H39" stroke={c.highlight} strokeWidth="2" strokeLinecap="round" />
          <path d="M37 10L13 34" stroke={c.primary} strokeWidth="2.8" strokeLinecap="round" />
          <ellipse cx="34.5" cy="13.5" rx="2.4" ry="1.3" transform="rotate(-45 34.5 13.5)" stroke={c.primary} strokeWidth="2.1" />
        </>
      )}
      {kind === 'fabric_roll' && (
        <>
          <path d="M14 29V35.5C14 36.6 14.9 37 16.5 37H39" stroke={c.accent} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M18 33.5H37" stroke={c.highlight} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M11 13H33V29H11C7.5 29 7.5 13 11 13Z" stroke={c.primary} strokeWidth="2.5" strokeLinejoin="round" />
          <ellipse cx="33" cy="21" rx="4" ry="8" stroke={c.primary} strokeWidth="2.5" />
          <path d="M33 18.5C35.2 18.5 35.2 23.5 33 23.5" stroke={c.accent} strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
      {kind === 'garment_hanger' && (
        <>
          <path d="M19 28L15 38L24 34L33 38L29 28" stroke={c.accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M21 11C21 9.2 22.3 8 24 8C25.7 8 27 9.2 27 11C27 12.6 24 13.8 24 15.5V17" stroke={c.primary} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M24 17L40 28H8L24 17Z" stroke={c.primary} strokeWidth="2.6" strokeLinejoin="round" />
        </>
      )}
      {kind === 'warehouse_transfer' && (
        <>
          <path d="M23 15H36M32.5 11.5L36.5 15L32.5 18.5" stroke={c.accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M25 33H12M15.5 29.5L11.5 33L15.5 36.5" stroke={c.highlight} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="7" y="12" width="13" height="12" rx="1.5" stroke={c.primary} strokeWidth="2.4" />
          <path d="M11.5 12V16.5H15.5V12" stroke={c.primary} strokeWidth="2" strokeLinejoin="round" />
          <rect x="28" y="24" width="13" height="12" rx="1.5" stroke={c.primary} strokeWidth="2.4" />
          <path d="M32.5 24V28.5H36.5V24" stroke={c.primary} strokeWidth="2" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
};

function settleHandle(handle: LottieHandle | null): void {
  if (!handle) return;
  if (handle.animationItem) handle.animationItem.goToAndStop(ATELIER_LOTTIE_SETTLED_FRAME, true);
  else { handle.seek(ATELIER_LOTTIE_SETTLED_FRAME); handle.pause(); }
}

export const AtelierMicroLottie: React.FC<AtelierMicroLottieProps> = ({
  kind, size = 24, triggerOn = 'hover_and_click', triggerSeq = 0, tone = 'navy', className = '', ariaHidden = true,
}) => {
  const [mounted, setMounted] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playNonce, setPlayNonce] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const lottieRef = useRef<LottieHandle | null>(null);
  const lastSeqRef = useRef(triggerSeq);

  useEffect(() => {
    setMounted(true);
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    setReducedMotion(mq.matches);
    const onChange = (ev: MediaQueryListEvent) => setReducedMotion(ev.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const triggerOnce = useCallback(() => {
    if (reducedMotion || failed) return;
    setIsPlaying(true);
    setPlayNonce((n) => n + 1);
  }, [reducedMotion, failed]);

  useEffect(() => {
    if (mounted && !reducedMotion && !failed && triggerOn === 'mount') triggerOnce();
  }, [mounted, reducedMotion, failed, triggerOn, triggerOnce]);

  useEffect(() => {
    if (triggerSeq === lastSeqRef.current) return;
    lastSeqRef.current = triggerSeq;
    if (mounted && !reducedMotion && !failed) triggerOnce();
  }, [triggerSeq, mounted, reducedMotion, failed, triggerOnce]);

  const animationData = useMemo(() => getAtelierMicroLottieJson(kind, tone), [kind, tone]);
  const finishPlayback = useCallback(() => { settleHandle(lottieRef.current); setIsPlaying(false); }, []);
  const subscriptions = useMemo(() => ({
    ready: () => { if (reducedMotion) finishPlayback(); },
    frame: ({ currentFrame }: { currentFrame: number }) => { if (currentFrame >= ATELIER_LOTTIE_SETTLED_FRAME) finishPlayback(); },
    complete: () => finishPlayback(),
    error: () => { setFailed(true); setIsPlaying(false); },
  }), [reducedMotion, finishPlayback]);

  const fallbackSvg = <AtelierMicroFallbackSvg kind={kind} tone={tone} size={size} />;
  const allowHover = triggerOn === 'hover' || triggerOn === 'hover_and_click';
  const allowClick = triggerOn === 'click' || triggerOn === 'hover_and_click';
  const showAnimated = mounted && !reducedMotion && !failed && isPlaying && playNonce > 0;

  return (
    <span
      data-atelier-lottie={kind}
      data-atelier-lottie-playing={showAnimated ? 'true' : 'false'}
      aria-hidden={ariaHidden}
      onPointerEnter={allowHover ? triggerOnce : undefined}
      onClick={allowClick ? triggerOnce : undefined}
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`.trim()}
    >
      {showAnimated && (
        <span className="absolute inset-0">
          <MicroLottieErrorBoundary fallback={fallbackSvg}>
            <LottieLight key={`${kind}-${tone}-${playNonce}`} lottieRef={lottieRef} src={animationData} loop={false} autoplay segment={LOTTIE_SEGMENT} subscriptions={subscriptions} className="h-full w-full" />
          </MicroLottieErrorBoundary>
        </span>
      )}
      <span className={showAnimated ? 'opacity-0' : 'opacity-100'}>{fallbackSvg}</span>
    </span>
  );
};
