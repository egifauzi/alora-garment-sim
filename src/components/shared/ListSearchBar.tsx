import React, { useId, useState } from 'react';
import { Search, X } from 'lucide-react';
import {
  OverflowMarqueePlaceholder,
  usePlaceholderOverflow,
} from './OverflowMarqueePlaceholder';
import { StatusBadge } from './StatusBadge';

export interface ListSearchBarProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  shownCount?: number;
  totalCount?: number;
  unitLabel?: string;
  filterSlot?: React.ReactNode;
  compact?: boolean;
  unframed?: boolean;
  className?: string;
}

export const ListSearchBar: React.FC<ListSearchBarProps> = ({
  id,
  name,
  value,
  onChange,
  placeholder = 'Cari kode, nama, atau keterangan...',
  ariaLabel,
  shownCount,
  totalCount,
  unitLabel,
  filterSlot,
  compact = false,
  unframed = false,
  className = '',
}) => {
  const uid = useId();
  const [focused, setFocused] = useState(false);
  const marquee = usePlaceholderOverflow(placeholder, value, focused);
  const resolvedId = id ?? `alora-search-${uid}`;
  const resolvedName = name ?? id ?? `alora_search_${uid}`;
  const resolvedAriaLabel = ariaLabel ?? placeholder ?? 'Cari data';
  const unitSuffix = unitLabel ? ` ${unitLabel}` : '';
  const isFiltered =
    shownCount !== undefined && (value.trim().length > 0 || shownCount !== totalCount);
  const countLabel =
    totalCount !== undefined
      ? isFiltered
        ? `${shownCount} / ${totalCount}${unitSuffix}`
        : `${totalCount}${unitSuffix}`
      : null;

  const frameCls = unframed
    ? ''
    : `border-b border-alora-border bg-alora-linen ${compact ? 'px-3 py-2' : 'px-4 py-2.5'}`;
  const wrapperCls = [frameCls, className].filter(Boolean).join(' ');

  const inputCls = compact
    ? 'min-h-9 w-full rounded-lg border border-alora-border-strong bg-white py-1.5 pl-9 pr-11 text-xs text-[#14171A] placeholder:text-alora-passive focus:border-alora-navy focus:outline-none [&::-webkit-search-cancel-button]:hidden'
    : 'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white py-2 pl-9 pr-11 text-xs text-[#14171A] placeholder:text-alora-passive focus:border-alora-navy focus:outline-none [&::-webkit-search-cancel-button]:hidden';

  const searchField = (
    <div className="relative min-w-0 flex-1">
      <label htmlFor={resolvedId} className="sr-only">
        {resolvedAriaLabel}
      </label>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-alora-passive"
        aria-hidden="true"
      />
      <input
        type="search"
        id={resolvedId}
        name={resolvedName}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        title={marquee.isOverflowing && value.length === 0 ? placeholder : undefined}
        aria-label={resolvedAriaLabel}
        autoComplete="off"
        className={`${inputCls} ${marquee.inputMarqueeClass}`.trim()}
      />
      <OverflowMarqueePlaceholder
        text={placeholder}
        state={marquee}
        leftInsetClass="left-9"
        rightInsetClass="right-11"
      />
      {value.length > 0 ? (
        <button
          type="button"
          aria-label="Bersihkan pencarian"
          onClick={() => onChange('')}
          className="absolute top-1/2 right-0 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-alora-passive transition-colors hover:bg-alora-stone hover:text-[#14171A] focus-visible:outline-2 focus-visible:outline-alora-navy"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );

  if (!filterSlot && countLabel === null) {
    return <div className={wrapperCls || undefined}>{searchField}</div>;
  }

  return (
    <div
      className={`flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between ${wrapperCls}`.trim()}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
        {searchField}
        {filterSlot ? (
          <div className="flex flex-wrap items-center gap-2">{filterSlot}</div>
        ) : null}
      </div>
      {countLabel !== null ? (
        <div className="flex shrink-0 items-center justify-end">
          <StatusBadge label={countLabel} tone="neutral" size="sm" />
        </div>
      ) : null}
    </div>
  );
};
