import React from 'react';
import { LayoutGrid, List, QrCode, SlidersHorizontal } from 'lucide-react';
import { AloraSubTabBar, ListSearchBar, StatusBadge } from '../../components/shared';
import type { DirectoryCategory } from '../../domain/warehouseDirectoryEngine';

export type DirectoryViewStyle = 'list' | 'grid';

interface CategoryTab {
  id: DirectoryCategory;
  label: string;
  count: number;
}

interface WarehouseDirectoryToolbarProps {
  categoryTabs: readonly CategoryTab[];
  category: DirectoryCategory;
  onSelectCategory: (next: DirectoryCategory) => void;
  query: string;
  onQueryChange: (next: string) => void;
  onScanQr: () => void;
  filterOpen: boolean;
  onToggleFilter: () => void;
  activeFilterCount: number;
  countLabel: string;
  viewStyle: DirectoryViewStyle;
  onViewStyleChange: (next: DirectoryViewStyle) => void;
}

const SEGMENT_BASE =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-10 sm:min-w-0';

export const WarehouseDirectoryToolbar: React.FC<WarehouseDirectoryToolbarProps> = ({
  categoryTabs, category, onSelectCategory, query, onQueryChange, onScanQr,
  filterOpen, onToggleFilter, activeFilterCount, countLabel, viewStyle, onViewStyleChange,
}) => (
  <div className="space-y-2.5">
    <AloraSubTabBar
      ariaLabel="Kategori persediaan gudang"
      activeId={category}
      onSelect={onSelectCategory}
      items={categoryTabs.map((tab) => ({
        id: tab.id,
        label: tab.label,
        badge: (
          <span
            data-testid={`directory-cat-${tab.id}`}
            className={`alora-subtab-badge shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[0.6875rem] font-bold tabular-nums sm:px-2 ${
              tab.id === category ? 'bg-alora-navy text-white' : 'bg-[#E2DDD2] text-[#334155]'
            }`}
          >
            {tab.count}
          </span>
        ),
      }))}
    />

    <div className="flex items-stretch gap-2">
      <ListSearchBar
        unframed
        value={query}
        onChange={onQueryChange}
        placeholder="Cari kode QR, SKU, SPK, motif, bahan, warna, supplier, atau rak..."
        ariaLabel="Cari persediaan dan lokasi rak gudang"
        className="min-w-0 flex-1"
      />
      <button
        type="button"
        data-testid="directory-scan-qr"
        onClick={onScanQr}
        className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-navy bg-alora-navy px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-alora-navy/90 sm:min-h-10"
      >
        <QrCode className="h-4 w-4 shrink-0 text-alora-gold-light" aria-hidden="true" />
        <span>Scan QR</span>
      </button>
    </div>

    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          data-testid="dir-filter-btn"
          aria-label="Filter dan Urutkan"
          aria-expanded={filterOpen}
          aria-controls="warehouse-directory-filter-panel"
          onClick={onToggleFilter}
          className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors sm:min-h-10 sm:px-3 ${
            filterOpen
              ? 'border-alora-navy bg-alora-navy text-white'
              : 'border-alora-border-strong bg-white text-alora-navy hover:bg-alora-stone'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="sm:hidden">Filter</span>
          <span className="hidden sm:inline">Filter &amp; Urutkan</span>
          {activeFilterCount > 0 ? (
            <span
              data-testid="directory-filter-badge"
              className="rounded-full bg-alora-gold px-1.5 py-0.5 text-[0.6875rem] font-bold tabular-nums text-alora-navy"
            >
              {activeFilterCount}
            </span>
          ) : null}
        </button>
        <span data-testid="dir-count-badge" className="shrink-0">
          <StatusBadge label={countLabel} tone="neutral" size="sm" className="whitespace-nowrap tabular-nums" />
        </span>
      </div>

      <div
        role="group"
        data-testid="dir-view-toggle"
        aria-label="Tampilan direktori gudang"
        className="inline-flex shrink-0 rounded-xl border border-alora-border-strong bg-white p-0.5"
      >
        <button
          type="button"
          data-testid="directory-view-grid"
          aria-label="Kartu"
          aria-pressed={viewStyle === 'grid'}
          onClick={() => onViewStyleChange('grid')}
          className={`${SEGMENT_BASE} ${viewStyle === 'grid' ? 'bg-alora-navy text-white' : 'text-alora-navy hover:bg-alora-linen'}`}
        >
          <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Kartu</span>
        </button>
        <button
          type="button"
          data-testid="directory-view-list"
          aria-label="Daftar"
          aria-pressed={viewStyle === 'list'}
          onClick={() => onViewStyleChange('list')}
          className={`${SEGMENT_BASE} ${viewStyle === 'list' ? 'bg-alora-navy text-white' : 'text-alora-navy hover:bg-alora-linen'}`}
        >
          <List className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Daftar</span>
        </button>
      </div>
    </div>
  </div>
);
