import React, { useId, useMemo, useReducer } from 'react';
import { Check, Search, X } from 'lucide-react';
import { normalizeQrPayload } from '../../utils/formatters';
import { ListLoadMoreBar } from './ListLoadMoreBar';
import { SelectOptionThumb } from './SelectOptionThumb';
import { StatusBadge } from './StatusBadge';

export const SCANNER_LIST_PAGE_STEP = 80;

export interface ScannerSelectableItem {
  qrCode: string;
  title: string;
  subtitle?: string;
  metaRight?: string;
  searchText?: string;
  thumbnailSrc?: string;
  thumbnailAlt?: string;
  thumbnailColorHint?: string;
  thumbnailInitials?: string;
  showThumbnail?: boolean;
}

export interface ScannerSelectableListProps {
  items: ScannerSelectableItem[];
  stagedQrs: Set<string>;
  emptyText?: string;
  toggleable?: boolean;
  initialQuery?: string;
  onSelect: (qrCode: string) => void;
  onToggle?: (qrCode: string) => void;
}

export interface ScannerListState {
  query: string;
  visibleLimit: number;
}

export type ScannerListAction =
  | { type: 'query'; query: string }
  | { type: 'load_more' };

export function reduceScannerListState(
  state: ScannerListState,
  action: ScannerListAction,
): ScannerListState {
  if (action.type === 'query') {
    return { query: action.query, visibleLimit: SCANNER_LIST_PAGE_STEP };
  }
  return {
    query: state.query,
    visibleLimit: state.visibleLimit + SCANNER_LIST_PAGE_STEP,
  };
}

export const ScannerSelectableList: React.FC<ScannerSelectableListProps> = ({
  items,
  stagedQrs,
  emptyText,
  toggleable = true,
  initialQuery = '',
  onSelect,
  onToggle,
}) => {
  const searchInputId = useId();
  const [state, dispatch] = useReducer(reduceScannerListState, {
    query: initialQuery,
    visibleLimit: SCANNER_LIST_PAGE_STEP,
  });

  const selectedCount = useMemo(
    () =>
      items.reduce((acc, item) => {
        const normalized = normalizeQrPayload(item.qrCode);
        const isPicked = stagedQrs.has(item.qrCode) || stagedQrs.has(normalized);
        return acc + (isPicked ? 1 : 0);
      }, 0),
    [items, stagedQrs],
  );

  const filteredItems = useMemo(() => {
    const trimmed = state.query.trim().toLowerCase();
    if (!trimmed) return items;
    return items.filter((item) => {
      const haystack = [
        item.qrCode,
        item.title,
        item.subtitle ?? '',
        item.metaRight ?? '',
        item.searchText ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(trimmed);
    });
  }, [items, state.query]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, state.visibleLimit),
    [filteredItems, state.visibleLimit],
  );

  return (
    <div className="overflow-hidden rounded-xl border border-alora-border bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-3.5 py-2">
        <span className="text-xs font-semibold text-[#14171A]">
          Pilih Langsung dari Daftar
        </span>
        <StatusBadge
          label={
            selectedCount > 0
              ? `${selectedCount} / ${items.length} Dipilih`
              : `${items.length} Tersedia`
          }
          tone={selectedCount > 0 ? 'navy' : 'neutral'}
          size="sm"
        />
      </div>

      <div className="border-b border-alora-border/80 bg-white px-3 py-2">
        <div className="relative">
          <label htmlFor={searchInputId} className="sr-only">
            Cari dari daftar kode atau motif
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-alora-passive"
            aria-hidden="true"
          />
          <input
            id={searchInputId}
            name="scannerListSearch"
            type="text"
            value={state.query}
            onChange={(e) => dispatch({ type: 'query', query: e.target.value })}
            aria-label="Cari dari daftar kode atau motif"
            placeholder="Cari kode QR, motif, warna, rak..."
            autoComplete="off"
            className="min-h-10 w-full rounded-lg border border-alora-border-strong bg-white py-1.5 pr-8 pl-8 text-xs text-[#14171A] placeholder:text-alora-passive focus:border-alora-navy focus:outline-none"
          />
          {state.query.length > 0 ? (
            <button
              type="button"
              aria-label="Bersihkan pencarian"
              onClick={() => dispatch({ type: 'query', query: '' })}
              className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-alora-passive transition-colors hover:bg-alora-stone hover:text-[#14171A] focus-visible:outline-2 focus-visible:outline-alora-navy"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="max-h-56 divide-y divide-alora-border overflow-y-auto">
        {visibleItems.length === 0 ? (
          <div className="px-3.5 py-5 text-center text-xs text-alora-muted">
            {items.length === 0
              ? (emptyText ?? 'Tidak ada item tersedia untuk dipilih.')
              : 'Tidak ada item yang cocok dengan pencarian.'}
          </div>
        ) : (
          visibleItems.map((item) => {
            const normalized = normalizeQrPayload(item.qrCode);
            const isPicked = stagedQrs.has(item.qrCode) || stagedQrs.has(normalized);
            const hasThumb = Boolean(item.showThumbnail || item.thumbnailSrc);
            const handlePress = () => {
              if (toggleable && onToggle) {
                onToggle(item.qrCode);
              } else {
                onSelect(item.qrCode);
              }
            };

            return (
              <button
                key={item.qrCode}
                type="button"
                aria-pressed={toggleable ? isPicked : undefined}
                onClick={handlePress}
                className={`flex min-h-11 w-full items-center justify-between gap-2.5 px-3.5 py-2 text-left text-xs transition-colors ${
                  isPicked
                    ? 'bg-alora-gold-muted/65 hover:bg-alora-gold-muted'
                    : 'bg-white hover:bg-alora-linen'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  {toggleable ? (
                    <span
                      aria-hidden="true"
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        isPicked
                          ? 'border-alora-navy bg-alora-navy text-white'
                          : 'border-alora-border-strong bg-white'
                      }`}
                    >
                      {isPicked ? <Check className="h-3 w-3" /> : null}
                    </span>
                  ) : null}
                  {hasThumb ? <SelectOptionThumb option={item} size="lg" /> : null}
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="shrink-0 font-mono font-bold text-alora-navy">
                        {item.qrCode}
                      </span>
                      <span aria-hidden="true" className="text-alora-passive">•</span>
                      <span className="truncate font-medium text-[#14171A]">
                        {item.title}
                      </span>
                    </div>
                    {item.subtitle ? (
                      <div className="mt-0.5 truncate text-xs text-alora-muted">
                        {item.subtitle}
                      </div>
                    ) : null}
                  </div>
                </div>
                {item.metaRight ? (
                  <span className="shrink-0 text-xs font-bold tabular-nums text-alora-navy">
                    {item.metaRight}
                  </span>
                ) : null}
              </button>
            );
          })
        )}
      </div>

      <ListLoadMoreBar
        compact
        shownCount={visibleItems.length}
        totalCount={filteredItems.length}
        step={SCANNER_LIST_PAGE_STEP}
        unitLabel="item"
        hintText="ketik kode atau scan QR"
        onLoadMore={() => dispatch({ type: 'load_more' })}
      />
    </div>
  );
};
