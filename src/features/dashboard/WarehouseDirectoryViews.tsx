import React from 'react';
import { ArrowRight, MapPin, ZoomIn } from 'lucide-react';
import {
  EmptyState,
  EntityThumbnail,
  MotifSwatchStrip,
  OverflowMarqueeText,
  StatusBadge,
  type BadgeTone,
} from '../../components/shared';
import type { WarehouseDirectoryItem } from '../../domain/warehouseDirectoryEngine';
import type { NavIntent, NavTabId } from '../../types';
import { WarehouseDirectoryGridCard } from './WarehouseDirectoryGridCard';
import { WarehouseDirectoryMobileRow } from './WarehouseDirectoryMobileRow';

interface WarehouseDirectoryViewsProps {
  items: readonly WarehouseDirectoryItem[];
  viewStyle: 'list' | 'grid';
  allowedTabs: readonly NavTabId[];
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
  onPreviewItem: (item: WarehouseDirectoryItem) => void;
}

const CATEGORY_TONE: Record<WarehouseDirectoryItem['category'], BadgeTone> = {
  kain: 'navy',
  barang_jadi: 'success',
  aksesoris: 'gold',
  model: 'neutral',
};

export const WarehouseDirectoryViews: React.FC<WarehouseDirectoryViewsProps> = ({
  items,
  viewStyle,
  allowedTabs,
  onNavigateTab,
  onPreviewItem,
}) => {
  if (items.length === 0) {
    return (
      <div className="p-4">
        <EmptyState
          title="Tidak ada item persediaan yang cocok."
          description="Ubah kata kunci pencarian, kategori, atau filter status stok untuk melihat seluruh isi gudang."
        />
      </div>
    );
  }

  if (viewStyle === 'grid') {
    return (
      <div className="grid grid-cols-2 gap-2.5 p-2.5 sm:gap-3 sm:p-3.5 md:grid-cols-[repeat(auto-fill,minmax(min(100%,268px),1fr))] lg:gap-3.5 lg:p-4">
        {items.map((item) => (
          <WarehouseDirectoryGridCard
            key={item.id}
            item={item}
            categoryTone={CATEGORY_TONE[item.category]}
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
      <div className="grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-2.5 md:p-3 lg:hidden">
        {items.map((item) => (
          <WarehouseDirectoryMobileRow
            key={item.id}
            item={item}
            categoryTone={CATEGORY_TONE[item.category]}
            canJump={allowedTabs.includes(item.targetTab)}
            onNavigateTab={onNavigateTab}
            onPreviewItem={onPreviewItem}
          />
        ))}
      </div>

      <div className="hidden lg:block">
        <table className="w-full table-fixed border-collapse text-left alora-type-table tabular-nums">
          <colgroup>
            <col className="w-[13%]" />
            <col className="w-[24%]" />
            <col className="w-[16%]" />
            <col className="w-[13%]" />
            <col className="w-[13%]" />
            <col className="w-[21%]" />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-alora-navy">
            <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
              <th className="px-3 py-3 xl:px-4">Kategori</th>
              <th className="px-3 py-3 xl:px-4">Barang / Motif / Model</th>
              <th className="px-3 py-3 xl:px-4">Lokasi Rak / Penyimpanan</th>
              <th className="px-3 py-3 text-right xl:px-4">Stok Fisik</th>
              <th className="px-3 py-3 xl:px-4">Status Stok</th>
              <th className="px-3 py-3 text-right xl:px-4">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-alora-border">
            {items.map((item) => {
              const canJump = allowedTabs.includes(item.targetTab);
              return (
                <tr key={item.id} className="hover:bg-alora-linen">
                  <td className="px-3 py-3 xl:px-4">
                    <StatusBadge
                      label={item.categoryLabel}
                      tone={CATEGORY_TONE[item.category]}
                      size="sm"
                    />
                  </td>
                  <td className="px-3 py-3 xl:px-4">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <EntityThumbnail
                        src={item.photoUrl}
                        secondaryItems={item.category === 'barang_jadi' ? item.motifStack : undefined}
                        alt={item.name}
                        fallbackCode={item.code}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <OverflowMarqueeText
                          text={item.code}
                          className="text-xs font-bold tracking-[0.02em] text-alora-navy"
                        />
                        <div className="break-words font-semibold text-[#14171A]">{item.name}</div>
                        <div className="break-words text-xs text-[#334155]">{item.subtitle}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 xl:px-4">
                    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 overflow-hidden rounded-lg border border-alora-border bg-alora-linen px-2.5 py-1 text-xs font-semibold tracking-[0.02em] text-alora-navy">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                      <OverflowMarqueeText text={item.rackSummary} />
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right xl:px-4">
                    <div className="font-bold text-[#14171A]">{item.qtyLabel}</div>
                    <div className="mt-0.5 flex justify-end text-xs text-[#334155]">
                      {item.category === 'model' ? (
                        <MotifSwatchStrip
                          items={item.motifStack ?? []}
                          label={item.minLabel}
                          onPreview={() => onPreviewItem(item)}
                        />
                      ) : (
                        item.minLabel
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3 xl:px-4">
                    <StatusBadge
                      label={item.statusLabel}
                      tone={item.isLowStock ? 'warning' : 'success'}
                      size="sm"
                    />
                  </td>
                  <td className="px-3 py-3 text-right xl:px-4">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        aria-label={`Pratinjau ${item.name}`}
                        onClick={() => onPreviewItem(item)}
                        className="inline-flex min-h-9 w-9 items-center justify-center rounded-lg border border-alora-border-strong bg-white text-alora-navy hover:bg-alora-linen"
                      >
                        <ZoomIn className="h-3.5 w-3.5 text-alora-gold-ink" aria-hidden="true" />
                      </button>
                      {canJump ? (
                        <button
                          type="button"
                          onClick={() => onNavigateTab(item.targetTab, item.targetIntent)}
                          className="inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs font-semibold text-alora-navy hover:border-alora-navy"
                        >
                          <span>{item.actionLabel}</span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="text-xs text-[#526071]">Pantauan</span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
