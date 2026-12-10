import React, { useCallback, useEffect, useReducer, useState } from 'react';

export interface FilterScopedLimitState {
  key: string;
  limit: number;
}

export type FilterScopedLimitAction =
  | { type: 'sync_key'; key: string; step: number }
  | { type: 'load_more'; key: string; step: number };

export function reduceFilterScopedLimit(
  state: FilterScopedLimitState,
  action: FilterScopedLimitAction,
): FilterScopedLimitState {
  if (action.type === 'sync_key') {
    return state.key === action.key ? state : { key: action.key, limit: action.step };
  }
  const base = state.key === action.key ? state.limit : action.step;
  return { key: action.key, limit: base + action.step };
}

export function resolveVisibleFilterLimit(
  state: FilterScopedLimitState,
  currentKey: string,
  step: number,
): number {
  return state.key === currentKey ? state.limit : step;
}

export function useFilterScopedLimit(
  filterKey: string,
  step: number,
): readonly [number, () => void] {
  const [state, dispatch] = useReducer(reduceFilterScopedLimit, {
    key: filterKey,
    limit: step,
  });
  useEffect(() => {
    dispatch({ type: 'sync_key', key: filterKey, step });
  }, [filterKey, step]);
  const visibleLimit = resolveVisibleFilterLimit(state, filterKey, step);
  const loadMore = useCallback(
    () => dispatch({ type: 'load_more', key: filterKey, step }),
    [filterKey, step],
  );
  return [visibleLimit, loadMore] as const;
}

export interface ListLoadMoreBarProps {
  shownCount: number;
  totalCount: number;
  step: number;
  onLoadMore: () => void;
  unitLabel?: string;
  hintText?: string;
  compact?: boolean;
  alwaysShowSummary?: boolean;
  className?: string;
}

export const ListLoadMoreBar: React.FC<ListLoadMoreBarProps> = ({
  shownCount,
  totalCount,
  step,
  onLoadMore,
  unitLabel = 'item',
  hintText,
  compact = false,
  alwaysShowSummary = false,
  className = '',
}) => {
  const [pulsing, setPulsing] = useState(false);

  useEffect(() => {
    if (!pulsing || typeof window === 'undefined') return;
    const timer = window.setTimeout(() => setPulsing(false), 240);
    return () => window.clearTimeout(timer);
  }, [pulsing]);

  const handleLoadMore = useCallback(() => {
    setPulsing(true);
    onLoadMore();
  }, [onLoadMore]);

  if (totalCount <= 0 || (shownCount >= totalCount && !alwaysShowSummary)) {
    return null;
  }

  const clampedShown = Math.min(Math.max(0, shownCount), totalCount);
  const remainingCount = Math.max(0, totalCount - clampedShown);
  const nextBatchCount = Math.min(step, remainingCount);
  const hasMore = remainingCount > 0;
  const summaryText = `Menampilkan ${clampedShown} dari ${totalCount} ${unitLabel}${
    hintText ? ` — ${hintText}` : ''
  }`;

  const containerLayoutCls = compact
    ? 'flex flex-wrap items-center justify-between gap-2 px-3 py-2'
    : 'flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between';

  const buttonCls = compact
    ? 'inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold tabular-nums text-alora-navy transition-colors hover:border-alora-navy hover:bg-alora-stone focus-visible:outline-2 focus-visible:outline-alora-navy'
    : 'inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs font-semibold tabular-nums text-alora-navy transition-colors hover:border-alora-navy hover:bg-alora-stone focus-visible:outline-2 focus-visible:outline-alora-navy';

  return (
    <div
      className={`border-t border-alora-border bg-alora-linen ${containerLayoutCls}${
        className ? ` ${className}` : ''
      }`}
    >
      <span
        key={clampedShown}
        className="alora-loadmore-summary text-xs tabular-nums text-alora-muted"
      >
        {summaryText}
      </span>
      {hasMore ? (
        <button
          type="button"
          onMouseDown={(e) => {
            if (compact) e.preventDefault();
          }}
          onClick={handleLoadMore}
          className={`${buttonCls}${pulsing ? ' alora-loadmore-btn-pulse' : ''}`}
        >
          {`Muat lebih banyak (+${nextBatchCount})`}
        </button>
      ) : null}
    </div>
  );
};
