import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface PlaceholderOverflowState {
  viewportRef: React.RefObject<HTMLSpanElement | null>;
  measureRef: React.RefObject<HTMLSpanElement | null>;
  isOverflowing: boolean;
  shiftPx: number;
  durationSec: number;
  overlayVisible: boolean;
  inputMarqueeClass: string;
}

export function computeMarqueeTiming(overflowPx: number): { shiftPx: number; durationSec: number } {
  const safeOverflow = Math.max(0, Math.ceil(overflowPx));
  const shiftPx = -(safeOverflow + 12);
  const durationSec = Number(Math.max(5.5, Math.min(12.5, safeOverflow / 22 + 3.8)).toFixed(2));
  return { shiftPx, durationSec };
}

export function prefersReducedMotion(): boolean {
  return Boolean(
    typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)')?.matches,
  );
}

export function usePlaceholderOverflow(
  text: string | undefined,
  value: string,
  focused: boolean,
): PlaceholderOverflowState {
  const viewportRef = useRef<HTMLSpanElement | null>(null);
  const measureRef = useRef<HTMLSpanElement | null>(null);
  const [metrics, setMetrics] = useState<{ overflowing: boolean; shiftPx: number; durationSec: number }>({
    overflowing: false,
    shiftPx: 0,
    durationSec: 7,
  });

  const [reducedMotion, setReducedMotion] = useState(false);

  useIsoLayoutEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const sync = () => setReducedMotion(Boolean(mq.matches));
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    if (typeof mq.addListener === 'function') {
      mq.addListener(sync);
      return () => mq.removeListener?.(sync);
    }
  }, []);

  useIsoLayoutEffect(() => {
    if (typeof window === 'undefined' || reducedMotion || prefersReducedMotion() || !text || text.trim().length === 0) {
      setMetrics((prev) => (prev.overflowing ? { overflowing: false, shiftPx: 0, durationSec: 7 } : prev));
      return;
    }

    let cancelled = false;
    const measure = () => {
      if (cancelled || prefersReducedMotion()) return;
      const vp = viewportRef.current;
      const txt = measureRef.current;
      if (!vp || !txt) return;
      const vpW = vp.clientWidth;
      const txtW = txt.scrollWidth;
      if (vpW <= 0) return;
      const diff = txtW - vpW;
      if (diff > 2) {
        const { shiftPx, durationSec } = computeMarqueeTiming(diff);
        setMetrics((prev) =>
          prev.overflowing && prev.shiftPx === shiftPx && prev.durationSec === durationSec
            ? prev
            : { overflowing: true, shiftPx, durationSec },
        );
      } else {
        setMetrics((prev) => (prev.overflowing ? { overflowing: false, shiftPx: 0, durationSec: 7 } : prev));
      }
    };

    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) {
      if (viewportRef.current) ro.observe(viewportRef.current);
      if (measureRef.current) ro.observe(measureRef.current);
    }
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(measure);
    }
    window.addEventListener('resize', measure);
    return () => {
      cancelled = true;
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [text, reducedMotion]);

  const overlayVisible = Boolean(text && metrics.overflowing && value.length === 0 && !focused);
  return {
    viewportRef,
    measureRef,
    isOverflowing: metrics.overflowing,
    shiftPx: metrics.shiftPx,
    durationSec: metrics.durationSec,
    overlayVisible,
    inputMarqueeClass: overlayVisible ? 'alora-marquee-input-active' : '',
  };
}

export interface OverflowMarqueePlaceholderProps {
  text?: string;
  state: PlaceholderOverflowState;
  leftInsetClass?: string;
  rightInsetClass?: string;
  textSize?: 'xs' | 'sm';
  className?: string;
}

export const OverflowMarqueePlaceholder: React.FC<OverflowMarqueePlaceholderProps> = ({
  text,
  state,
  leftInsetClass = 'left-3',
  rightInsetClass = 'right-3',
  textSize = 'xs',
  className = '',
}) => {
  if (!text) return null;

  const trackStyle = {
    '--alora-marquee-shift': `${state.shiftPx}px`,
    '--alora-marquee-duration': `${state.durationSec}s`,
  } as React.CSSProperties;

  return (
    <span
      ref={state.viewportRef}
      aria-hidden="true"
      data-marquee-active={state.overlayVisible ? 'true' : 'false'}
      className={`pointer-events-none absolute inset-y-0 ${leftInsetClass} ${rightInsetClass} flex items-center overflow-hidden ${
        state.overlayVisible ? 'alora-marquee-fade' : ''
      } ${className}`.replace(/\s+/g, ' ').trim()}
    >
      <span
        ref={state.measureRef}
        data-size={textSize === 'sm' ? 'sm' : undefined}
        style={state.overlayVisible ? trackStyle : undefined}
        className={`alora-marquee-measure inline-block whitespace-nowrap text-alora-passive ${
          state.overlayVisible ? 'alora-marquee-track opacity-100' : 'opacity-0'
        }`}
      >
        {text}
      </span>
    </span>
  );
};

export interface MarqueeTextInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  leftInsetClass?: string;
  rightInsetClass?: string;
  textSize?: 'xs' | 'sm';
  wrapperClassName?: string;
}

export const MarqueeTextInput = React.forwardRef<HTMLInputElement, MarqueeTextInputProps>(({
  value,
  onChange,
  placeholder,
  className = '',
  leftInsetClass = 'left-3',
  rightInsetClass = 'right-3',
  textSize,
  wrapperClassName = '',
  title,
  onFocus,
  onBlur,
  ...rest
}, ref) => {
  const [focused, setFocused] = useState(false);
  const marquee = usePlaceholderOverflow(placeholder, value, focused);
  const resolvedSize: 'xs' | 'sm' = textSize ?? (/\btext-sm\b/.test(className) ? 'sm' : 'xs');
  const resolvedTitle = title ?? (marquee.isOverflowing && value.length === 0 ? placeholder : undefined);

  return (
    <div className={`relative min-w-0 ${wrapperClassName}`.trim()}>
      <input
        ref={ref}
        {...rest}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        title={resolvedTitle}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        className={`${className} ${marquee.inputMarqueeClass}`.trim()}
      />
      <OverflowMarqueePlaceholder
        text={placeholder}
        state={marquee}
        leftInsetClass={leftInsetClass}
        rightInsetClass={rightInsetClass}
        textSize={resolvedSize}
      />
    </div>
  );
});
MarqueeTextInput.displayName = 'MarqueeTextInput';

export interface OverflowMarqueeTextProps {
  text: string;
  className?: string;
  children?: React.ReactNode;
  textClassName?: string;
  fadeEdges?: boolean;
}

/**
 * Calm inline overflow-gliding text for single-line labels, buttons, selects, and context pills.
 * Stays 100% static and naturally sized when text fits; glides smoothly on the GPU only when
 * overflowing; pauses on hover/focus; wraps cleanly under prefers-reduced-motion and print.
 */
export const OverflowMarqueeText: React.FC<OverflowMarqueeTextProps> = ({
  text,
  className = '',
  children,
  textClassName = '',
  fadeEdges = true,
}) => {
  const marquee = usePlaceholderOverflow(text, '', false);
  const trackStyle = {
    '--alora-marquee-shift': `${marquee.shiftPx}px`,
    '--alora-marquee-duration': `${marquee.durationSec}s`,
  } as React.CSSProperties;

  return (
    <span
      ref={marquee.viewportRef}
      title={marquee.isOverflowing ? text : undefined}
      data-text-marquee-active={marquee.isOverflowing ? 'true' : 'false'}
      className={`alora-marquee-host block min-w-0 max-w-full overflow-hidden ${
        marquee.isOverflowing && fadeEdges ? 'alora-marquee-fade' : ''
      } ${className}`.replace(/\s+/g, ' ').trim()}
    >
      <span
        ref={marquee.measureRef}
        style={marquee.isOverflowing ? trackStyle : undefined}
        className={`inline-block max-w-none whitespace-nowrap align-top ${
          marquee.isOverflowing ? 'alora-marquee-track' : ''
        } ${textClassName}`.replace(/\s+/g, ' ').trim()}
      >
        {children ?? text}
      </span>
    </span>
  );
};
