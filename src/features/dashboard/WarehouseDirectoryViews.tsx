import React from 'react';
import { EmptyState } from '../../components/shared';
import type { WarehouseDirectoryItem } from '../../domain/warehouseDirectoryEngine';
import type { NavIntent, NavTabId } from '../../types';
import { WarehouseDirectoryGridCard } from './WarehouseDirectoryGridCard';
import { WarehouseDirectoryMobileRow } from './WarehouseDirectoryMobileRow';
import { WarehouseDirectoryTable } from './WarehouseDirectoryTable';
import { CATEGORY_BADGE_TONE } from './warehouseDirectoryTones';

interface WarehouseDirectoryViewsProps {
  items: readonly WarehouseDirectoryItem[];
  viewStyle: 'list' | 'grid';
  allowedTabs: readonly NavTabId[];
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
  onPreviewItem: (item: WarehouseDirectoryItem) => void;
  emptyActions?: ReadonlyArray<{ label: string; onClick: () => void }>;
}

export const WarehouseDirectoryViews: React.FC<WarehouseDirectoryViewsProps> = ({
  items,
  viewStyle,
  allowedTabs,
  onNavigateTab,
  onPreviewItem,
  emptyActions = [],
}) => {
  if (items.length === 0) {
    return (
      <div className="p-4">
        <EmptyState
          title="Tidak ada item persediaan yang cocok."
          description="Ubah kata kunci pencarian, kategori, atau filter untuk melihat seluruh isi gudang."
        />
        {emptyActions.length > 0 ? (
          <div className="mt-3 grid grid-cols-1 gap-1.5 sm:flex sm:justify-center" data-testid="directory-empty-actions">
            {emptyActions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={action.onClick}
                className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-navy bg-alora-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-alora-navy/90 sm:min-h-10"
              >
                {action.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  if (viewStyle === 'grid') {
    return (
      <div className="grid grid-cols-1 gap-3 p-3 sm:p-4 md:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(min(100%,268px),1fr))] xl:grid-cols-4">
        {items.map((item) => (
          <WarehouseDirectoryGridCard
            key={item.id}
            item={item}
            categoryTone={CATEGORY_BADGE_TONE[item.category]}
            canJump={allowedTabs.includes(item.targetTab)}
            onNavigateTab={onNavigateTab}
            onPreviewItem={onPreviewItem}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="lg:max-h-[65vh] lg:overflow-y-auto">
      <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-2.5 md:p-3 lg:hidden">
        {items.map((item) => (
          <WarehouseDirectoryMobileRow
            key={item.id}
            item={item}
            categoryTone={CATEGORY_BADGE_TONE[item.category]}
            canJump={allowedTabs.includes(item.targetTab)}
            onNavigateTab={onNavigateTab}
            onPreviewItem={onPreviewItem}
          />
        ))}
      </div>

      <div className="hidden lg:block">
        <WarehouseDirectoryTable
          items={items}
          allowedTabs={allowedTabs}
          onNavigateTab={onNavigateTab}
          onPreviewItem={onPreviewItem}
        />
      </div>
    </div>
  );
};
