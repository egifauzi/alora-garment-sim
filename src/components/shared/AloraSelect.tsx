import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import {
  ALORA_SELECT_PAGE_STEP,
  type AloraSelectChangeEvent,
  type AloraSelectOption,
  type PopoverRect,
  advanceAloraSelectArrowDown,
  computeAloraPopoverRect,
  countSelectableAloraOptions,
  extractAloraSelectOptions,
  filterAloraSelectOptions,
  nextEnabledOptionIndex,
  reduceAloraSelectMenuState,
  shouldShowAloraSelectSearch,
} from './aloraSelectHelpers';
import { ListLoadMoreBar } from './ListLoadMoreBar';
import { SelectOptionThumb } from './SelectOptionThumb';

export * from './aloraSelectHelpers';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface AloraSelectProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (event: AloraSelectChangeEvent) => void;
  options?: AloraSelectOption[];
  children?: React.ReactNode;
  disabled?: boolean;
  placeholder?: string;
  showSelectedThumbnail?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  defaultOpen?: boolean;
  'aria-label'?: string;
  className?: string;
}

const BASE_TRIGGER =
  'inline-flex min-h-11 sm:min-h-10 items-center justify-between gap-2 rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-left text-xs text-[#14171A] transition-colors duration-150 hover:border-alora-navy/60 focus-visible:outline-2 focus-visible:outline-alora-navy disabled:cursor-not-allowed disabled:opacity-55';

export const AloraSelect: React.FC<AloraSelectProps> = ({
  id, name, value, onChange, options, children, disabled = false,
  placeholder = 'Pilih opsi...', showSelectedThumbnail = true,
  searchable, searchPlaceholder = 'Ketik untuk menyaring opsi...',
  defaultOpen = false, 'aria-label': ariaLabel, className,
}) => {
  const listboxId = useId();
  const triggerId = id ?? `${listboxId}-trigger`;
  const searchInputId = `${listboxId}-search`;
  const searchInputName = `${name ?? id ?? listboxId}_search`;
  const searchAriaLabel = ariaLabel ? `Cari ${ariaLabel}` : searchPlaceholder;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(defaultOpen);
  const [hi, setHi] = useState(-1);
  const [rect, setRect] = useState<PopoverRect | null>(null);
  const [menuState, dispatchMenu] = useReducer(reduceAloraSelectMenuState, {
    query: '',
    visibleLimit: ALORA_SELECT_PAGE_STEP,
  });

  const items = useMemo(() => options ?? extractAloraSelectOptions(children), [options, children]);
  const selectedIdx = useMemo(() => items.findIndex((o) => o.value === value), [items, value]);
  const selected = selectedIdx >= 0 ? items[selectedIdx] : undefined;
  const hasRichContent = useMemo(
    () => items.some((o) => Boolean(o.showThumbnail || o.thumbnailSrc || o.badge || o.sublabel)),
    [items],
  );
  const countableCount = useMemo(() => countSelectableAloraOptions(items), [items]);
  const showSearch = shouldShowAloraSelectSearch(countableCount, searchable);
  const filteredItems = useMemo(
    () => (showSearch ? filterAloraSelectOptions(items, menuState.query) : items),
    [items, menuState.query, showSearch],
  );
  const visibleItems = useMemo(
    () => filteredItems.slice(0, menuState.visibleLimit),
    [filteredItems, menuState.visibleLimit],
  );
  const hasHeaderOrFooter = showSearch || items.length > ALORA_SELECT_PAGE_STEP;

  const updatePos = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    setRect(computeAloraPopoverRect(el, hasRichContent, hasHeaderOrFooter));
  }, [hasRichContent, hasHeaderOrFooter]);

  const close = useCallback((refocus = false) => {
    setOpen(false);
    dispatchMenu({ type: 'close' });
    if (refocus) triggerRef.current?.focus();
  }, []);

  const openMenu = useCallback(() => {
    if (disabled || items.length === 0) return;
    dispatchMenu({ type: 'open' });
    updatePos();
    const initialSlice = items.slice(0, ALORA_SELECT_PAGE_STEP);
    const selInSlice = initialSlice.findIndex((o) => o.value === value);
    setHi(selInSlice >= 0 && !initialSlice[selInSlice].disabled ? selInSlice : nextEnabledOptionIndex(initialSlice, -1, 1));
    setOpen(true);
  }, [disabled, items, updatePos, value]);

  const choose = useCallback((opt: AloraSelectOption) => {
    if (opt.disabled) return;
    if (opt.value !== value) onChange({ target: { value: opt.value } });
    close(true);
  }, [close, onChange, value]);

  const handleQueryChange = useCallback((nextQuery: string) => {
    dispatchMenu({ type: 'query', query: nextQuery });
    const nextFiltered = filterAloraSelectOptions(items, nextQuery).slice(0, ALORA_SELECT_PAGE_STEP);
    setHi(nextEnabledOptionIndex(nextFiltered, -1, 1));
  }, [items]);

  useIsomorphicLayoutEffect(() => { if (open) updatePos(); }, [open, updatePos, items.length]);

  useEffect(() => {
    if (open) listboxRef.current?.querySelector<HTMLElement>('[data-highlighted="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, hi, visibleItems.length]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && !triggerRef.current?.contains(t) && !popoverRef.current?.contains(t)) close(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    };
    const onMove = (e: Event) => {
      if (e.type === 'scroll' && e.target instanceof Node && popoverRef.current?.contains(e.target)) return;
      const r = triggerRef.current?.getBoundingClientRect();
      if (r && (r.bottom < 0 || r.top > window.innerHeight)) close(false);
      else updatePos();
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onEsc, true);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onEsc, true);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open, close, updatePos]);

  const stepArrowDown = () => {
    const res = advanceAloraSelectArrowDown(filteredItems, menuState.visibleLimit, hi);
    if (res.loadMore) dispatchMenu({ type: 'load_more' });
    setHi(res.nextIndex);
  };

  const onTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (e.key === 'Tab') { if (open) close(false); return; }
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openMenu(); }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); stepArrowDown(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((p) => nextEnabledOptionIndex(visibleItems, p < 0 ? 0 : p, -1)); }
    else if (e.key === 'Home') { e.preventDefault(); setHi(nextEnabledOptionIndex(visibleItems, -1, 1)); }
    else if (e.key === 'End') { e.preventDefault(); setHi(nextEnabledOptionIndex(visibleItems, 0, -1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (hi >= 0 && visibleItems[hi] && !visibleItems[hi].disabled) choose(visibleItems[hi]); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (showSearch) {
        e.preventDefault();
        handleQueryChange(`${menuState.query}${e.key}`);
        searchInputRef.current?.focus();
      } else {
        const ch = e.key.toLowerCase();
        for (let i = 0, start = hi >= 0 ? hi + 1 : 0; i < visibleItems.length; i += 1) {
          const idx = (start + i) % visibleItems.length;
          if (!visibleItems[idx].disabled && visibleItems[idx].label.toLowerCase().startsWith(ch)) { setHi(idx); break; }
        }
      }
    }
  };

  const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); stepArrowDown(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((p) => nextEnabledOptionIndex(visibleItems, p < 0 ? 0 : p, -1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (hi >= 0 && visibleItems[hi] && !visibleItems[hi].disabled) choose(visibleItems[hi]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'Tab') close(false);
  };

  const extra = className ? className.replace(/\b(?:appearance-none|pr-8|pr-9|pr-10)\b/g, '').trim() : '';
  const showTriggerThumb = Boolean(
    showSelectedThumbnail && selected && (selected.showThumbnail || Boolean(selected.thumbnailSrc)),
  );

  const popoverStyle: React.CSSProperties | undefined = rect
    ? {
        left: `${rect.left}px`,
        width: `${rect.width}px`,
        maxHeight: `${rect.maxHeight}px`,
        ...(rect.top !== undefined ? { top: `${rect.top}px` } : { bottom: `${rect.bottom}px` }),
      }
    : undefined;

  const popoverNode = (
    <div
      ref={popoverRef}
      style={popoverStyle}
      className="no-print alora-select-popover fixed z-[70] flex flex-col overflow-hidden rounded-xl border border-alora-border-strong bg-white shadow-[0_14px_34px_rgba(11,29,58,0.14)]"
    >
      {showSearch ? (
        <div className="shrink-0 border-b border-alora-border bg-alora-linen px-2.5 py-2">
          <div className="relative">
            <label htmlFor={searchInputId} className="sr-only">
              {searchAriaLabel}
            </label>
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-alora-passive" aria-hidden="true" />
            <input
              ref={searchInputRef}
              id={searchInputId}
              name={searchInputName}
              type="text"
              value={menuState.query}
              onChange={(e) => handleQueryChange(e.target.value)}
              onKeyDown={onSearchKeyDown}
              placeholder={searchPlaceholder}
              aria-label={searchAriaLabel}
              autoComplete="off"
              className="min-h-9 w-full rounded-lg border border-alora-border-strong bg-white py-1.5 pr-8 pl-9 text-xs text-[#14171A] placeholder:text-alora-passive focus:border-alora-navy focus:outline-none"
            />
            {menuState.query.length > 0 ? (
              <button
                type="button"
                aria-label="Bersihkan pencarian"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleQueryChange('')}
                className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-alora-passive transition-colors hover:bg-alora-stone hover:text-[#14171A]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div
        ref={listboxRef}
        id={listboxId}
        role="listbox"
        aria-label={ariaLabel}
        className="min-h-0 flex-1 overflow-y-auto p-1.5"
      >
        {visibleItems.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs text-alora-muted">
            Tidak ada opsi yang cocok dengan pencarian.
          </div>
        ) : (
          visibleItems.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHi = idx === hi;
            const rowTone = opt.disabled
              ? 'cursor-not-allowed opacity-45 text-alora-passive'
              : isSelected
                ? 'bg-alora-gold-muted font-semibold text-alora-navy'
                : isHi ? 'bg-alora-stone text-[#14171A]' : 'text-[#14171A] hover:bg-alora-stone';
            const hasThumb = Boolean(opt.showThumbnail || opt.thumbnailSrc);
            return (
              <button
                key={`${opt.value}-${idx}`}
                id={`${listboxId}-opt-${idx}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-highlighted={isHi ? 'true' : 'false'}
                disabled={opt.disabled}
                onMouseEnter={() => { if (!opt.disabled) setHi(idx); }}
                onClick={() => choose(opt)}
                className={`flex min-h-10 w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors duration-150 ${rowTone}`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  {hasThumb ? <SelectOptionThumb option={opt} size="md" /> : null}
                  <div className="min-w-0 flex-1">
                    <div className="break-words leading-snug">{opt.label}</div>
                    {opt.sublabel ? (
                      <div className="mt-0.5 whitespace-normal break-words text-xs font-normal leading-snug text-alora-muted">
                        {opt.sublabel}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {opt.badge ? (
                    <span className="rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 text-xs font-semibold tabular-nums text-alora-muted">
                      {opt.badge}
                    </span>
                  ) : null}
                  {isSelected ? <Check className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" /> : null}
                </div>
              </button>
            );
          })
        )}
      </div>

      <ListLoadMoreBar
        compact
        shownCount={visibleItems.length}
        totalCount={filteredItems.length}
        step={ALORA_SELECT_PAGE_STEP}
        unitLabel="item"
        hintText={showSearch ? 'ketik untuk menyaring' : undefined}
        onLoadMore={() => dispatchMenu({ type: 'load_more' })}
        className="shrink-0"
      />
    </div>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={triggerId}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-activedescendant={open && hi >= 0 && hi < visibleItems.length ? `${listboxId}-opt-${hi}` : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={onTriggerKeyDown}
        className={extra ? `${BASE_TRIGGER} ${extra}` : BASE_TRIGGER}
      >
        {showTriggerThumb && selected ? (
          <SelectOptionThumb option={selected} size="sm" className="-my-0.5" />
        ) : null}
        <span className={`min-w-0 flex-1 truncate ${selected ? '' : 'text-alora-passive'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className="alora-chevron h-4 w-4 shrink-0 text-alora-gold-ink" data-open={open ? 'true' : 'false'} aria-hidden="true" />
      </button>

      {open
        ? typeof document !== 'undefined'
          ? rect ? createPortal(popoverNode, document.body) : null
          : popoverNode
        : null}
    </>
  );
};
