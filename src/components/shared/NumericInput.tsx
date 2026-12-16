import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  OverflowMarqueePlaceholder,
  usePlaceholderOverflow,
} from './OverflowMarqueePlaceholder';
import {
  commitNumericDraft, computeFormattedCaretIndex, formatNumericValue, sanitizeNumericDraft,
  shouldSyncNumericDraft, stepNumericValue, toggleNumericSign,
} from './numericInputLogic';
export * from './numericInputLogic';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface NumericInputProps {
  id?: string;
  name?: string;
  value: number | null;
  onChange: (next: number) => void;
  onChangeNullable?: (next: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  allowDecimal?: boolean;
  maxDecimals?: number;
  allowNegative?: boolean;
  allowEmpty?: boolean;
  emptyFallback?: number;
  formatThousands?: boolean;
  showStepper?: boolean;
  showSignToggle?: boolean;
  unitSuffix?: string;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  className?: string;
  inputClassName?: string;
  align?: 'left' | 'center' | 'right';
}

export const NumericInput: React.FC<NumericInputProps> = ({
  id, name, value, onChange, onChangeNullable,
  min, max, step, allowDecimal = false, maxDecimals = 2, allowNegative = false,
  allowEmpty = false, emptyFallback, formatThousands = false, showStepper = false, showSignToggle = false,
  unitSuffix, placeholder, disabled = false, readOnly = false, required = false,
  ariaLabel, ariaDescribedBy, className = '', inputClassName = '', align,
}) => {
  const uid = useId();
  const resolvedId = id ?? `alora-num-${uid}`;
  const resolvedName = name ?? id ?? `alora_num_${uid}`;
  const useThousands = Boolean(formatThousands && !allowDecimal);
  const [draft, setDraft] = useState<string>(() =>
    formatNumericValue(value, { formatThousands: useThousands }),
  );
  const [caretTick, setCaretTick] = useState<number>(0);
  const [focused, setFocused] = useState<boolean>(false);
  const isFocusedRef = useRef<boolean>(false);
  const lastCommittedRef = useRef<number | null>(value);
  const pendingCaretRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (shouldSyncNumericDraft(isFocusedRef.current, value, lastCommittedRef.current)) {
      setDraft(formatNumericValue(value, { formatThousands: useThousands }));
      lastCommittedRef.current = value;
    }
  }, [value, useThousands]);

  useIsomorphicLayoutEffect(() => {
    if (pendingCaretRef.current === null) return;
    const pos = pendingCaretRef.current;
    pendingCaretRef.current = null;
    if (isFocusedRef.current && inputRef.current) {
      inputRef.current.setSelectionRange(pos, pos);
    }
  }, [draft, caretTick]);

  const emitValue = (next: number | null) => {
    if (next === null) {
      lastCommittedRef.current = onChangeNullable ? null : 0;
      if (onChangeNullable) onChangeNullable(null);
      else onChange(0);
      return;
    }
    lastCommittedRef.current = next;
    onChange(next);
    onChangeNullable?.(next);
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = true;
    setFocused(true);
    if (draft === '0') e.currentTarget.select();
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value;
    const rawCursor = e.target.selectionStart ?? rawValue.length;
    const { draft: nextDraft, parsed } = sanitizeNumericDraft(rawValue, {
      allowDecimal,
      maxDecimals,
      allowNegative,
      formatThousands,
    });
    if (useThousands) {
      pendingCaretRef.current = computeFormattedCaretIndex(
        rawValue.slice(0, rawCursor),
        nextDraft,
        allowNegative,
      );
      if (nextDraft === draft) {
        setCaretTick((t) => t + 1);
      }
    }
    setDraft(nextDraft);
    emitValue(parsed);
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    setFocused(false);
    const committed = commitNumericDraft(draft, {
      min, max, allowDecimal, maxDecimals, allowNegative, allowEmpty, emptyFallback, formatThousands,
    });
    setDraft(committed.draft);
    emitValue(committed.value);
  };

  const handleStep = (direction: 1 | -1) => {
    if (disabled || readOnly) return;
    const rawDraft = useThousands ? draft.replace(/rp/gi, '').replace(/[\s.]/g, '') : draft.trim();
    const parsedDraft = rawDraft !== '' && rawDraft !== '-' ? Number(rawDraft) : Number.NaN;
    const base = Number.isFinite(parsedDraft) ? parsedDraft : value;
    const next = stepNumericValue(base, direction, {
      min, max, step, allowDecimal, maxDecimals, allowNegative, formatThousands,
    });
    setDraft(formatNumericValue(next, { formatThousands: useThousands }));
    emitValue(next);
  };

  const handleToggleSign = () => {
    if (disabled || readOnly || !allowNegative) return;
    const toggled = toggleNumericSign(draft, value, {
      min, max, allowDecimal, maxDecimals, allowEmpty, formatThousands,
    });
    setDraft(toggled.draft);
    emitValue(toggled.value);
    if (toggled.draft === '-') inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); handleStep(1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); handleStep(-1); }
  };

  const numericNow = value !== null && Number.isFinite(value) ? value : undefined;
  const atMin = min !== undefined && numericNow !== undefined && numericNow <= min;
  const atMax = max !== undefined && numericNow !== undefined && numericNow >= max;
  const resolvedAlign = align ?? (showStepper ? 'center' : 'left');
  const alignCls = resolvedAlign === 'right' ? 'text-right' : resolvedAlign === 'center' ? 'text-center' : 'text-left';
  const btnCls = 'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-alora-border-strong bg-alora-linen text-base font-bold tabular-nums text-alora-navy hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-45';
  const showControls = showStepper || (showSignToggle && allowNegative);
  const marquee = usePlaceholderOverflow(placeholder, draft, focused);
  const marqueeTextSize: 'xs' | 'sm' = /\btext-xs\b/.test(inputClassName) ? 'xs' : 'sm';

  return (
    <div className={`${showControls ? 'flex items-stretch gap-1.5' : 'relative flex items-center'} ${className}`.trim()}>
      {showSignToggle && allowNegative && (
        <button type="button" onClick={handleToggleSign} disabled={disabled || readOnly}
          aria-label={ariaLabel ? `Ubah tanda ${ariaLabel}` : 'Ubah tanda positif/negatif'} className={btnCls}>±</button>
      )}
      {showStepper && (
        <button type="button" onClick={() => handleStep(-1)} disabled={disabled || readOnly || atMin}
          aria-label={ariaLabel ? `Kurangi ${ariaLabel}` : 'Kurangi nilai'} className={btnCls}>−</button>
      )}
      <div className="relative flex-1 min-w-0">
        {!id && (
          <label htmlFor={resolvedId} className="sr-only">
            {ariaLabel ?? 'Nilai angka'}
          </label>
        )}
        <input
          ref={inputRef} id={resolvedId} name={resolvedName} type="text"
          inputMode={allowDecimal ? 'decimal' : 'numeric'}
          autoComplete="off" spellCheck={false} role="spinbutton"
          aria-label={ariaLabel} aria-describedby={ariaDescribedBy}
          aria-valuenow={numericNow} aria-valuemin={min} aria-valuemax={max}
          value={draft} placeholder={placeholder} disabled={disabled} readOnly={readOnly} required={required}
          title={marquee.isOverflowing && draft.length === 0 ? placeholder : undefined}
          onFocus={handleFocus} onChange={handleChange} onBlur={handleBlur} onKeyDown={handleKeyDown}
          onWheel={(e) => { if (document.activeElement === e.currentTarget) e.currentTarget.blur(); }}
          className={`w-full min-h-11 rounded-lg border border-alora-border-strong bg-white px-3 py-2 text-sm tabular-nums text-alora-navy focus:border-alora-navy focus:outline-none disabled:cursor-not-allowed disabled:bg-alora-stone disabled:text-alora-passive ${alignCls} ${unitSuffix ? 'pr-12' : ''} ${inputClassName} ${marquee.inputMarqueeClass}`.trim()}
        />
        <OverflowMarqueePlaceholder
          text={placeholder}
          state={marquee}
          rightInsetClass={unitSuffix ? 'right-12' : 'right-3'}
          textSize={marqueeTextSize}
        />
        {unitSuffix && (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-alora-passive">
            {unitSuffix}
          </span>
        )}
      </div>
      {showStepper && (
        <button type="button" onClick={() => handleStep(1)} disabled={disabled || readOnly || atMax}
          aria-label={ariaLabel ? `Tambah ${ariaLabel}` : 'Tambah nilai'} className={btnCls}>+</button>
      )}
    </div>
  );
};
