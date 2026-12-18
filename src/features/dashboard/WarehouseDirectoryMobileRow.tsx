import React from 'react';
import { ArrowRight, MapPin, ZoomIn } from 'lucide-react';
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

interface WarehouseDirectoryMobileRowProps {
  item: WarehouseDirectoryItem;
  categoryTone: BadgeTone;
  canJump: boolean;
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
  onPreviewItem: (item: WarehouseDirectoryItem) => void;
}

export const WarehouseDirectoryMobileRow: React.FC<WarehouseDirectoryMobileRowProps> = ({
  item,
  categoryTone,
  canJump,
  onNavigateTab,
  onPreviewItem,
}) => (
  <div
    data-testid="directory-mobile-row"
    className={`relative flex min-w-0 items-center gap-2 bg-white px-2.5 py-1.5 text-xs transition-colors hover:bg-alora-linen/60 has-[>.alora-card-overlay-btn:focus-visible]:outline-2 has-[>.alora-card-overlay-btn:focus-visible]:-outline-offset-2 has-[>.alora-card-overlay-btn:focus-visible]:outline-alora-navy md:rounded-xl md:border md:p-2.5 ${
      item.isLowStock
        ? 'md:border-alora-warning-border'
        : 'md:border-alora-border md:hover:border-alora-border-strong'
    }`}
  >
    <button
      type="button"
      aria-label={`Buka detail ${item.name}`}
      onClick={() => onPreviewItem(item)}
      className="alora-card-overlay-btn shrink-0 self-start rounded-lg pt-0.5 after:absolute after:inset-0 after:z-[1] focus:outline-none md:after:rounded-xl"
    >
      <EntityThumbnail
        src={item.photoUrl}
        secondaryItems={item.category === 'barang_jadi' ? item.motifStack : undefined}
        alt={item.name}
        fallbackCode={item.code}
        size="md"
        className="h-10 w-10 [&>*:first-child]:h-full [&>*:first-child]:w-full"
      />
    </button>

    <div className="min-w-0 flex-1 space-y-0.5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <span className="min-w-0 text-[0.6875rem] font-bold leading-tight tracking-[0.02em] tabular-nums text-alora-navy">
          {item.code}
        </span>
        <StatusBadge
          label={item.categoryLabel}
          tone={categoryTone}
          size="sm"
          className="max-lg:px-1.5 max-lg:py-0.5 max-lg:text-[0.625rem]"
        />
        <StatusBadge
          label={item.statusLabel}
          tone={resolveDirectoryStatusTone(item)}
          size="sm"
          className="ml-auto max-lg:px-1.5 max-lg:py-0.5 max-lg:text-[0.625rem]"
        />
      </div>

      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <OverflowMarqueeText
            text={item.name}
            className="font-display text-[0.8125rem] font-bold leading-tight text-[#14171A] sm:text-sm"
          />
          <OverflowMarqueeText
            text={item.subtitle}
            className="text-[0.6875rem] leading-tight text-[#334155]"
          />
        </div>

        <div className="relative z-10 flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label={`Pratinjau ${item.name}`}
            onClick={() => onPreviewItem(item)}
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2 py-1 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-linen sm:rounded-xl sm:px-2.5 sm:text-xs"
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
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-alora-border-strong bg-alora-linen px-0 py-1 text-[0.6875rem] font-semibold text-alora-navy hover:border-alora-navy hover:bg-white sm:rounded-xl sm:text-xs sm:max-md:min-w-0 sm:max-md:px-2.5"
            >
              <span className="hidden sm:inline md:hidden">{item.actionLabel}</span>
              <ArrowRight className="h-4 w-4 shrink-0 text-alora-gold-ink sm:max-md:h-3.5 sm:max-md:w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.6875rem] leading-tight tabular-nums text-[#334155]">
        <span className="font-bold text-alora-navy">{item.readyQtyLabel}</span>
        {item.offRackQtyParts.length > 0 ? (
          <span className="min-w-0 break-words text-[0.6875rem] text-[#334155]">
            {item.offRackQtyParts.join(' • ')}
          </span>
        ) : null}
        {item.agingLabel ? (
          <StatusBadge
            label={item.agingLabel}
            tone={resolveDirectoryAgingTone(item)}
            size="sm"
            className="px-1.5 py-0 text-[0.625rem]"
          />
        ) : null}
        {item.category === 'model' ? (
          <span className="relative z-10 inline-flex items-center">
            <MotifSwatchStrip
              items={item.motifStack ?? []}
              label={item.minLabel}
              onPreview={() => onPreviewItem(item)}
              labelClassName="text-[0.6875rem]"
            />
          </span>
        ) : (
          <span className="shrink-0">{item.minLabel}</span>
        )}
        <span className="inline-flex min-w-0 max-w-full flex-1 basis-[6rem] items-center gap-0.5 overflow-hidden font-semibold tracking-[0.01em] text-alora-navy">
          <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
          <OverflowMarqueeText text={item.rackSummary} />
        </span>
      </div>
      <div className="min-w-0 break-words text-[0.6875rem] leading-tight text-[#334155]">
        Supplier: {item.supplierSummary}
      </div>
    </div>
  </div>
);
