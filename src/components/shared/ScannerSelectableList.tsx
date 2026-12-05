import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { normalizeQrPayload } from '../../utils/formatters';
import { StatusBadge } from './StatusBadge';

export interface ScannerSelectableItem {
  qrCode: string;
  title: string;
  subtitle?: string;
  metaRight?: string;
  searchText?: string;
}

export interface ScannerSelectableListProps {
  items: ScannerSelectableItem[];
  stagedQrs: Set<string>;
  emptyText?: string;
  onSelect: (qrCode: string) => void;
}

export const ScannerSelectableList: React.FC<ScannerSelectableListProps> = ({
  items,
  stagedQrs,
  emptyText,
  onSelect,
}) => {
  const [query, setQuery] = useState('');

  const availableCount = useMemo(
    () =>
      items.reduce((acc, item) => {
        const normalized = normalizeQrPayload(item.qrCode);
        const isStaged = stagedQrs.has(item.qrCode) || stagedQrs.has(normalized);
        return acc + (isStaged ? 0 : 1);
      }, 0),
    [items, stagedQrs],
  );

  const filteredItems = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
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
  }, [items, query]);

  return (
    <div className="overflow-hidden rounded-xl border border-alora-border bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-3.5 py-2.5">
        <span className="text-xs font-semibold text-[#14171A]">
          Atau Pilih dari Daftar (Tanpa Scan)
        </span>
        <StatusBadge label={`${availableCount} Tersedia`} tone="neutral" size="sm" mono />
      </div>

      <div className="border-b border-alora-border/70 bg-white px-3 py-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-alora-passive"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Cari dari daftar kode atau motif"
            placeholder="Cari kode QR, motif, warna, rak..."
            className="min-h-10 w-full rounded-lg border border-alora-border-strong bg-white py-1.5 pl-8 pr-3 text-xs text-[#14171A] placeholder:text-alora-passive focus:border-alora-navy focus:outline-none"
          />
        </div>
      </div>

      <div className="max-h-44 divide-y divide-alora-border overflow-y-auto">
        {filteredItems.length === 0 ? (
          <div className="px-3.5 py-5 text-center text-xs text-alora-muted">
            {items.length === 0
              ? (emptyText ?? 'Tidak ada item tersedia untuk dipilih.')
              : 'Tidak ada item yang cocok dengan pencarian.'}
          </div>
        ) : (
          filteredItems.map((item) => {
            const normalized = normalizeQrPayload(item.qrCode);
            const isStaged = stagedQrs.has(item.qrCode) || stagedQrs.has(normalized);
            return (
              <button
                key={item.qrCode}
                type="button"
                disabled={isStaged}
                onClick={() => onSelect(item.qrCode)}
                className={`flex min-h-11 w-full items-center justify-between gap-2.5 px-3.5 py-2 text-left text-xs ${
                  isStaged
                    ? 'cursor-not-allowed bg-alora-linen opacity-70'
                    : 'bg-white hover:bg-alora-linen'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono font-bold text-[#14171A]">{item.qrCode}</div>
                  <div className="truncate font-medium text-[#14171A]">{item.title}</div>
                  {item.subtitle && (
                    <div className="truncate text-[11px] text-alora-muted">{item.subtitle}</div>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {item.metaRight && (
                    <span className="font-mono text-xs font-bold tabular-nums text-alora-navy">
                      {item.metaRight}
                    </span>
                  )}
                  {isStaged && <StatusBadge label="Di Antrean" tone="success" size="sm" />}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
