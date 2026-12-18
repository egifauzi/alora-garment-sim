export interface NumericSanitizeOptions {
  allowDecimal?: boolean;
  maxDecimals?: number;
  allowNegative?: boolean;
  formatThousands?: boolean;
}

export interface NumericCommitOptions {
  min?: number;
  max?: number;
  allowDecimal?: boolean;
  maxDecimals?: number;
  allowNegative?: boolean;
  allowEmpty?: boolean;
  emptyFallback?: number;
  formatThousands?: boolean;
}

export interface NumericStepOptions {
  min?: number;
  max?: number;
  step?: number;
  allowDecimal?: boolean;
  maxDecimals?: number;
  allowNegative?: boolean;
  formatThousands?: boolean;
}

const idThousandFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

export function formatNumericValue(
  value: number | null,
  opts?: { formatThousands?: boolean },
): string {
  if (value === null || !Number.isFinite(value)) return '';
  const normalized = Object.is(value, -0) ? 0 : value;
  if (opts?.formatThousands) {
    const rounded = Math.round(normalized);
    const safe = Object.is(rounded, -0) ? 0 : rounded;
    const absFormatted = idThousandFormatter.format(Math.abs(safe));
    return safe < 0 ? `-${absFormatted}` : absFormatted;
  }
  return String(normalized);
}

export function computeFormattedCaretIndex(
  rawBeforeCursor: string,
  nextFormattedDraft: string,
  allowNegative = false,
): number {
  const stripped = rawBeforeCursor.replace(/rp/gi, '').replace(/\s+/g, '');
  const hasNegative = allowNegative && stripped.startsWith('-');
  const unsigned = hasNegative ? stripped.slice(1) : stripped;
  let digits = unsigned.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
  if (digits === '0' && nextFormattedDraft !== '0' && nextFormattedDraft !== '-0') {
    digits = '';
  }
  const targetCount = (hasNegative ? 1 : 0) + digits.length;
  if (targetCount === 0) return 0;

  let seen = 0;
  for (let i = 0; i < nextFormattedDraft.length; i += 1) {
    const ch = nextFormattedDraft[i];
    if ((ch >= '0' && ch <= '9') || (allowNegative && i === 0 && ch === '-')) {
      seen += 1;
      if (seen === targetCount) {
        return i + 1;
      }
    }
  }
  return nextFormattedDraft.length;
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
  const useThousands = Boolean(opts.formatThousands && !allowDecimal);

  if (useThousands) {
    const stripped = raw.replace(/rp/gi, '').replace(/\s+/g, '');
    const isNegative = allowNegative && stripped.startsWith('-');
    const unsigned = isNegative ? stripped.slice(1) : stripped;
    const withoutCents = unsigned.replace(/,\d{1,2}$/, '');
    let body = withoutCents.replace(/[^0-9]/g, '');
    body = body.replace(/^0+(?=\d)/, '');

    if (body === '') {
      return { draft: isNegative ? '-' : '', parsed: null };
    }
    const absNum = Number(body);
    if (!Number.isFinite(absNum)) {
      return { draft: isNegative ? '-' : '', parsed: null };
    }
    const formatted = idThousandFormatter.format(absNum);
    return {
      draft: isNegative ? `-${formatted}` : formatted,
      parsed: isNegative ? (absNum === 0 ? 0 : -absNum) : absNum,
    };
  }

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
  const useThousands = Boolean(opts.formatThousands && !allowDecimal);
  const formatOpts = { formatThousands: useThousands };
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
    return { value: committed, draft: formatNumericValue(committed, formatOpts) };
  }

  const normalized = useThousands
    ? trimmed.replace(/rp/gi, '').replace(/[\s.]/g, '')
    : allowDecimal
      ? trimmed.replace(/,/g, '.')
      : trimmed;
  const parsed = normalized === '' || normalized === '-' ? Number.NaN : Number(normalized);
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
    return { value: committed, draft: formatNumericValue(committed, formatOpts) };
  }

  const committed = roundAndClamp(parsed, opts);
  return { value: committed, draft: formatNumericValue(committed, formatOpts) };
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
  opts: {
    min?: number;
    max?: number;
    allowDecimal?: boolean;
    maxDecimals?: number;
    allowEmpty?: boolean;
    formatThousands?: boolean;
  } = {},
): { value: number | null; draft: string } {
  const useThousands = Boolean(opts.formatThousands && !opts.allowDecimal);
  const trimmed = draft.trim();
  if (trimmed === '' || trimmed === '0') {
    return { value: opts.allowEmpty ? null : 0, draft: '-' };
  }
  if (trimmed === '-') {
    return { value: opts.allowEmpty ? null : 0, draft: '' };
  }
  const normalized = useThousands
    ? trimmed.replace(/rp/gi, '').replace(/[\s.]/g, '')
    : opts.allowDecimal
      ? trimmed.replace(/,/g, '.')
      : trimmed;
  const parsed = normalized === '' || normalized === '-' ? Number.NaN : Number(normalized);
  const base = Number.isFinite(parsed) ? parsed : currentValue;
  if (base === null || !Number.isFinite(base) || base === 0) {
    return { value: opts.allowEmpty ? null : 0, draft: trimmed.startsWith('-') ? '' : '-' };
  }
  const negated = roundAndClamp(-base, {
    ...opts,
    allowNegative: true,
  });
  return { value: negated, draft: formatNumericValue(negated, { formatThousands: useThousands }) };
}
