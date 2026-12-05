export interface NumericSanitizeOptions {
  allowDecimal?: boolean;
  maxDecimals?: number;
  allowNegative?: boolean;
}

export interface NumericCommitOptions {
  min?: number;
  max?: number;
  allowDecimal?: boolean;
  maxDecimals?: number;
  allowNegative?: boolean;
  allowEmpty?: boolean;
  emptyFallback?: number;
}

export interface NumericStepOptions {
  min?: number;
  max?: number;
  step?: number;
  allowDecimal?: boolean;
  maxDecimals?: number;
  allowNegative?: boolean;
}

export function formatNumericValue(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '';
  return Object.is(value, -0) ? '0' : String(value);
}

export function shouldSyncNumericDraft(
  isFocused: boolean,
  value: number | null,
  lastCommitted: number | null,
): boolean {
  return !isFocused || !Object.is(value, lastCommitted);
}

function roundAndClamp(
  value: number,
  opts: {
    min?: number;
    max?: number;
    allowDecimal?: boolean;
    maxDecimals?: number;
    allowNegative?: boolean;
  },
): number {
  const allowDecimal = Boolean(opts.allowDecimal);
  const maxDecimals = Math.max(0, opts.maxDecimals ?? 2);
  let next = allowDecimal
    ? Math.round(value * Math.pow(10, maxDecimals)) / Math.pow(10, maxDecimals)
    : Math.round(value);
  if (!opts.allowNegative && next < 0) next = 0;
  if (opts.min !== undefined && next < opts.min) next = opts.min;
  if (opts.max !== undefined && next > opts.max) next = opts.max;
  return Object.is(next, -0) ? 0 : next;
}

export function sanitizeNumericDraft(
  raw: string,
  opts: NumericSanitizeOptions = {},
): { draft: string; parsed: number | null } {
  const allowDecimal = Boolean(opts.allowDecimal);
  const maxDecimals = Math.max(0, opts.maxDecimals ?? 2);
  const allowNegative = Boolean(opts.allowNegative);

  const normalized = allowDecimal ? raw.replace(/,/g, '.') : raw;
  const trimmedStart = normalized.trimStart();
  const isNegative = allowNegative && trimmedStart.startsWith('-');
  const unsigned = isNegative ? trimmedStart.slice(1) : normalized;

  let body = allowDecimal
    ? unsigned.replace(/[^0-9.]/g, '')
    : unsigned.replace(/[^0-9]/g, '');

  if (allowDecimal) {
    const dotIdx = body.indexOf('.');
    if (dotIdx !== -1) {
      const intPart = body.slice(0, dotIdx);
      const fracPart = body.slice(dotIdx + 1).replace(/\./g, '').slice(0, maxDecimals);
      body = `${intPart}.${fracPart}`;
    }
  }

  // Smart leading-zero replacement: "04" -> "4", "00.5" -> "0.5", while keeping "0" and "0."
  body = body.replace(/^0+(?=\d)/, '');

  const draft = isNegative ? `-${body}` : body;
  if (draft === '' || draft === '-' || draft === '.' || draft === '-.') {
    return { draft, parsed: null };
  }
  const num = Number(draft);
  if (!Number.isFinite(num)) {
    return { draft, parsed: null };
  }
  return { draft, parsed: Object.is(num, -0) ? 0 : num };
}

export function commitNumericDraft(
  draft: string,
  opts: NumericCommitOptions = {},
): { value: number | null; draft: string } {
  const allowDecimal = Boolean(opts.allowDecimal);
  const trimmed = draft.trim();
  const isBlankOrPartial =
    trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.';

  if (isBlankOrPartial) {
    if (opts.allowEmpty) {
      return { value: null, draft: '' };
    }
    const fallback =
      opts.emptyFallback !== undefined
        ? opts.emptyFallback
        : opts.min !== undefined
          ? Math.max(0, opts.min)
          : 0;
    const committed = roundAndClamp(fallback, opts);
    return { value: committed, draft: formatNumericValue(committed) };
  }

  const normalized = allowDecimal ? trimmed.replace(/,/g, '.') : trimmed;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    if (opts.allowEmpty) {
      return { value: null, draft: '' };
    }
    const fallback =
      opts.emptyFallback !== undefined
        ? opts.emptyFallback
        : opts.min !== undefined
          ? Math.max(0, opts.min)
          : 0;
    const committed = roundAndClamp(fallback, opts);
    return { value: committed, draft: formatNumericValue(committed) };
  }

  const committed = roundAndClamp(parsed, opts);
  return { value: committed, draft: formatNumericValue(committed) };
}

export function stepNumericValue(
  current: number | null,
  direction: 1 | -1,
  opts: NumericStepOptions = {},
): number {
  const allowDecimal = Boolean(opts.allowDecimal);
  const maxDecimals = Math.max(0, opts.maxDecimals ?? 2);
  const step = opts.step ?? (allowDecimal ? 0.1 : 1);
  const base =
    current !== null && Number.isFinite(current)
      ? current
      : opts.min !== undefined
        ? Math.max(0, opts.min)
        : 0;
  const factor = allowDecimal ? Math.pow(10, maxDecimals) : 1;
  const stepped = Math.round((base + direction * step) * factor) / factor;
  return roundAndClamp(stepped, opts);
}

export function toggleNumericSign(
  draft: string,
  currentValue: number | null,
  opts: { min?: number; max?: number; allowDecimal?: boolean; maxDecimals?: number; allowEmpty?: boolean } = {},
): { value: number | null; draft: string } {
  const trimmed = draft.trim();
  if (trimmed === '' || trimmed === '0') {
    return { value: opts.allowEmpty ? null : 0, draft: '-' };
  }
  if (trimmed === '-') {
    return { value: opts.allowEmpty ? null : 0, draft: '' };
  }
  const normalized = opts.allowDecimal ? trimmed.replace(/,/g, '.') : trimmed;
  const parsed = Number(normalized);
  const base = Number.isFinite(parsed) ? parsed : currentValue;
  if (base === null || !Number.isFinite(base) || base === 0) {
    return { value: opts.allowEmpty ? null : 0, draft: trimmed.startsWith('-') ? '' : '-' };
  }
  const negated = roundAndClamp(-base, {
    ...opts,
    allowNegative: true,
  });
  return { value: negated, draft: formatNumericValue(negated) };
}
