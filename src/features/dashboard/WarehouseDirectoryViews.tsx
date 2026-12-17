import React from 'react';
import { ArrowRight, MapPin, ZoomIn } from 'lucide-react';
import {
  EmptyState,
  EntityThumbnail,
  MotifSwatchStrip,
  OverflowMarqueeText,
  StatusBadge,
} from '../../components/shared';
import type { WarehouseDirectoryItem } from '../../domain/warehouseDirectoryEngine';
import type { NavIntent, NavTabId } from '../../types';

interface WarehouseDirectoryViewsProps {
  items: readonly WarehouseDirectoryItem[];
  viewStyle: 'list' | 'grid';
  allowedTabs: readonly NavTabId[];
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
  onPreviewItem: (item: WarehouseDirectoryItem) => void;
}

const CATEGORY_TONE: Record<
  WarehouseDirectoryItem['category'],
  'navy' | 'success' | 'gold' | 'neutral'
> = {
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
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,268px),1fr))] gap-3.5 p-4">
        {items.map((item) => {
          const canJump = allowedTabs.includes(item.targetTab);
          return (
            <div
              key={item.id}
              className={`alora-card-interactive flex min-w-0 flex-col justify-between rounded-2xl border bg-white p-3.5 shadow-2xs ${
                item.isLowStock
                  ? 'border-alora-warning-border'
                  : 'border-alora-border hover:border-alora-border-strong'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge
                    label={item.categoryLabel}
                    tone={CATEGORY_TONE[item.category]}
                    size="sm"
                  />
                  <StatusBadge
                    label={item.statusLabel}
                    tone={item.isLowStock ? 'warning' : 'success'}
                    size="sm"
                  />
                </div>

                <div className="mt-2.5 flex min-w-0 items-center gap-3">
                  <EntityThumbnail
                    src={item.photoUrl}
                    secondaryItems={item.category === 'barang_jadi' ? item.motifStack : undefined}
                    alt={item.name}
                    fallbackCode={item.code}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold tracking-[0.02em] tabular-nums text-alora-navy">
                      {item.code}
                    </div>
                    <div className="truncate font-display text-sm font-bold text-[#14171A]">
                      {item.name}
                    </div>
                    <div className="truncate text-xs text-[#334155]">{item.subtitle}</div>
                  </div>
                </div>

                <div className="mt-3 rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs tabular-nums">
                  <div className="font-bold text-alora-navy">{item.qtyLabel}</div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 text-[#334155]">
                    {item.category === 'model' ? (
                      <MotifSwatchStrip
                        items={item.motifStack ?? []}
                        label={item.minLabel}
                        onPreview={() => onPreviewItem(item)}
                      />
                    ) : (
                      <span className="shrink-0">{item.minLabel}</span>
                    )}
                    <span className="inline-flex min-w-0 max-w-full items-center gap-1 overflow-hidden font-semibold tracking-[0.02em] text-alora-navy">
                      <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                      <OverflowMarqueeText text={item.rackSummary} />
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  aria-label={`Pratinjau ${item.name}`}
                  onClick={() => onPreviewItem(item)}
                  className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
                >
                  <ZoomIn className="h-3.5 w-3.5 text-alora-gold-ink" aria-hidden="true" />
                  <span>Lihat</span>
                </button>
                {canJump ? (
                  <button
                    type="button"
                    onClick={() => onNavigateTab(item.targetTab, item.targetIntent)}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-semibold text-alora-navy hover:border-alora-navy hover:bg-white"
                  >
                    <span>{item.actionLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="lg:max-h-[65vh] lg:overflow-y-auto">
      <div className="grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
        {items.map((item) => {
          const canJump = allowedTabs.includes(item.targetTab);
          return (
            <div key={item.id} className="flex min-w-0 flex-col gap-2.5 p-4 text-xs md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <EntityThumbnail
                    src={item.photoUrl}
                    secondaryItems={item.category === 'barang_jadi' ? item.motifStack : undefined}
                    alt={item.name}
                    fallbackCode={item.code}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold tracking-[0.02em] tabular-nums text-alora-navy">
                        {item.code}
                      </span>
                      <StatusBadge
                        label={item.categoryLabel}
                        tone={CATEGORY_TONE[item.category]}
                        size="sm"
                      />
                    </div>
                    <div className="mt-0.5 font-display text-sm font-bold text-[#14171A]">
                      {item.name}
                    </div>
                    <div className="text-xs text-[#334155]">{item.subtitle}</div>
                  </div>
                </div>
                <StatusBadge
                  label={item.statusLabel}
                  tone={item.isLowStock ? 'warning' : 'success'}
                  size="sm"
                  className="shrink-0"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-alora-border bg-alora-linen px-3 py-2 tabular-nums">
                <div>
                  <div className="font-bold text-alora-navy">{item.qtyLabel}</div>
                  <div className="mt-0.5 text-[0.6875rem] text-[#334155]">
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
                </div>
                <div className="inline-flex min-w-0 max-w-full items-center gap-1 overflow-hidden rounded-lg border border-alora-border bg-white px-2 py-1 text-xs font-semibold tracking-[0.02em] text-alora-navy">
                  <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                  <OverflowMarqueeText text={item.rackSummary} />
                </div>
              </div>

              <div className={canJump ? 'mt-auto grid grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:justify-end sm:gap-2' : 'mt-auto flex items-center justify-end'}>
                <button
                  type="button"
                  aria-label={`Pratinjau ${item.name}`}
                  onClick={() => onPreviewItem(item)}
                  className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-navy sm:px-3 sm:text-xs"
                >
                  <ZoomIn className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                  <span>Pratinjau</span>
                </button>
                {canJump ? (
                  <button
                    type="button"
                    onClick={() => onNavigateTab(item.targetTab, item.targetIntent)}
                    className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-alora-linen px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-navy sm:px-3 sm:text-xs"
                  >
                    <span className="truncate">{item.actionLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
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
                        <div className="truncate text-xs font-bold tracking-[0.02em] text-alora-navy">
                          {item.code}
                        </div>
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
