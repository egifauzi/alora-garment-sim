import React from 'react';
import { ArrowRight, MapPin, Truck, ZoomIn } from 'lucide-react';
import {
  EntityThumbnail,
  MotifSwatchStrip,
  OverflowMarqueeText,
  StatusBadge,
  type BadgeTone,
} from '../../components/shared';
import type { WarehouseDirectoryItem } from '../../domain/warehouseDirectoryEngine';
import type { NavIntent, NavTabId } from '../../types';
import { resolveDirectoryAgingTone, resolveDirectoryStatusTone } from './warehouseDirectoryTones';

interface WarehouseDirectoryGridCardProps {
  item: WarehouseDirectoryItem;
  categoryTone: BadgeTone;
  canJump: boolean;
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
  onPreviewItem: (item: WarehouseDirectoryItem) => void;
}

const SUB_CHIP =
  'inline-flex max-w-full items-center rounded-md border border-alora-border bg-white px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-tight text-alora-navy';

export const WarehouseDirectoryGridCard: React.FC<WarehouseDirectoryGridCardProps> = ({
  item,
  categoryTone,
  canJump,
  onNavigateTab,
  onPreviewItem,
}) => {
  const showLocationChips = item.activeLocations.length > 1 && item.activeLocations.length <= 4;
  return (
    <div
      data-testid="directory-grid-card"
      data-low-stock={item.isLowStock ? 'true' : 'false'}
      className={`alora-directory-card group flex min-w-0 flex-col justify-between rounded-2xl border bg-white p-3.5 shadow-2xs sm:p-4 ${
        item.isLowStock ? 'border-alora-warning-border' : 'border-alora-border'
      }`}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge label={item.categoryLabel} tone={categoryTone} size="sm" />
          <StatusBadge label={item.statusLabel} tone={resolveDirectoryStatusTone(item)} size="sm" />
          {item.agingLabel ? (
            <StatusBadge label={item.agingLabel} tone={resolveDirectoryAgingTone(item)} size="sm" />
          ) : null}
        </div>

        <div className="mt-3 flex min-w-0 items-center gap-3">
          <button
            type="button"
            aria-label={`Perbesar pratinjau ${item.name}`}
            onClick={() => onPreviewItem(item)}
            className="flex shrink-0 items-center justify-center rounded-xl border border-alora-border bg-alora-linen p-1 transition-colors hover:border-alora-border-strong"
          >
            <EntityThumbnail
              src={item.photoUrl}
              secondaryItems={item.category === 'barang_jadi' ? item.motifStack : undefined}
              alt={item.name}
              fallbackCode={item.code}
              size="lg"
              className="transition-transform duration-200 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
          </button>
          <div className="min-w-0 flex-1">
            <OverflowMarqueeText
              text={item.code}
              className="font-mono text-xs font-bold tracking-[0.02em] tabular-nums text-alora-navy"
            />
            <OverflowMarqueeText
              text={item.name}
              className="font-display text-sm font-bold leading-snug text-[#14171A]"
            />
            <OverflowMarqueeText
              text={item.subtitle}
              className="text-xs leading-snug text-[#334155]"
            />
          </div>
        </div>

        <div className="mt-3 space-y-1.5 rounded-xl border border-alora-border bg-alora-linen p-3 text-xs tabular-nums">
          <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <span className="break-words text-sm font-bold leading-snug text-alora-navy">{item.readyQtyLabel}</span>
            {item.category === 'model' ? (
              <MotifSwatchStrip
                items={item.motifStack ?? []}
                label={item.minLabel}
                onPreview={() => onPreviewItem(item)}
                className="relative z-10 max-w-full flex-wrap"
              />
            ) : (
              <span className="min-w-0 break-words text-[#334155]">{item.minLabel}</span>
            )}
          </div>
          {item.priceLabel ? (
            <div className="font-mono font-semibold text-alora-navy">{item.priceLabel}</div>
          ) : null}
          {item.offRackQtyParts.length > 0 ? (
            <div className="flex flex-wrap gap-1" data-testid="directory-off-rack-parts">
              {item.offRackQtyParts.map((part) => (
                <span key={part} className={SUB_CHIP}>{part}</span>
              ))}
            </div>
          ) : null}
          <div className="flex min-w-0 items-start gap-1.5 font-semibold text-alora-navy">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
            {showLocationChips ? (
              <div className="flex min-w-0 flex-wrap gap-1">
                {item.activeLocations.map((loc) => (
                  <span key={loc} className={SUB_CHIP}>{loc}</span>
                ))}
              </div>
            ) : (
              <div className="min-w-0 flex-1 overflow-hidden">
                <OverflowMarqueeText text={item.rackSummary} />
              </div>
            )}
          </div>
          {item.locationHistoryLabel ? (
            <div className="break-words pl-5 text-[0.6875rem] font-medium text-[#334155]">{item.locationHistoryLabel}</div>
          ) : null}
          <div className="flex min-w-0 items-center gap-1.5 text-[#334155]">
            <Truck className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
            <div className="min-w-0 flex-1 overflow-hidden">
              <OverflowMarqueeText text={item.supplierSummary} />
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 mt-auto grid grid-cols-2 gap-1.5 pt-3 sm:flex sm:w-auto sm:justify-end">
        <button
          type="button"
          aria-label={`Pratinjau ${item.name}`}
          onClick={() => onPreviewItem(item)}
          className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-linen sm:min-h-10 sm:px-3 sm:text-xs ${
            canJump ? '' : 'col-span-2'
          }`}
        >
          <ZoomIn className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
          <span>Pratinjau</span>
        </button>
        {canJump ? (
          <button
            type="button"
            aria-label={item.actionLabel}
            title={item.actionLabel}
            onClick={() => onNavigateTab(item.targetTab, item.targetIntent)}
            className="group/btn inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-alora-linen px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-navy hover:border-alora-navy hover:bg-white sm:min-h-10 sm:px-3 sm:text-xs"
          >
            <span className="min-w-0 overflow-hidden">
              <OverflowMarqueeText text={item.actionLabel} />
            </span>
            <ArrowRight
              className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink transition-transform duration-200 group-hover/btn:translate-x-[3px] motion-reduce:transition-none motion-reduce:group-hover/btn:translate-x-0"
              aria-hidden="true"
            />
          </button>
        ) : null}
      </div>
    </div>
  );
};
