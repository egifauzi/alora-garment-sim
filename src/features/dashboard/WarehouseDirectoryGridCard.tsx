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

interface WarehouseDirectoryGridCardProps {
  item: WarehouseDirectoryItem;
  categoryTone: BadgeTone;
  canJump: boolean;
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
  onPreviewItem: (item: WarehouseDirectoryItem) => void;
}

export const WarehouseDirectoryGridCard: React.FC<WarehouseDirectoryGridCardProps> = ({
  item,
  categoryTone,
  canJump,
  onNavigateTab,
  onPreviewItem,
}) => (
  <div
    className={`alora-card-interactive flex min-w-0 flex-col justify-between rounded-2xl border bg-white p-2.5 shadow-2xs sm:p-3.5 ${
      item.isLowStock
        ? 'border-alora-warning-border'
        : 'border-alora-border hover:border-alora-border-strong'
    }`}
  >
    <div className="min-w-0">
      <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
        <StatusBadge
          label={item.categoryLabel}
          tone={categoryTone}
          size="sm"
          className="max-sm:px-1.5 max-sm:py-0.5 max-sm:text-[0.625rem]"
        />
        <StatusBadge
          label={item.statusLabel}
          tone={item.isLowStock ? 'warning' : 'success'}
          size="sm"
          className="max-sm:px-1.5 max-sm:py-0.5 max-sm:text-[0.625rem]"
        />
      </div>

      <div className="mt-2 flex min-w-0 flex-col gap-2 sm:mt-2.5 sm:flex-row sm:items-center sm:gap-3">
        <button
          type="button"
          aria-label={`Perbesar pratinjau ${item.name}`}
          onClick={() => onPreviewItem(item)}
          className="flex w-full items-center justify-center rounded-xl border border-alora-border bg-alora-linen py-2 transition-colors hover:border-alora-border-strong sm:w-auto sm:shrink-0 sm:rounded-lg sm:border-0 sm:bg-transparent sm:p-0"
        >
          <EntityThumbnail
            src={item.photoUrl}
            secondaryItems={item.category === 'barang_jadi' ? item.motifStack : undefined}
            alt={item.name}
            fallbackCode={item.code}
            size="lg"
            className="max-sm:h-14 max-sm:w-14 max-sm:[&>*:first-child]:h-full max-sm:[&>*:first-child]:w-full"
          />
        </button>
        <div className="min-w-0 flex-1">
          <OverflowMarqueeText
            text={item.code}
            className="text-[0.6875rem] font-bold tracking-[0.02em] tabular-nums text-alora-navy sm:text-xs"
          />
          <OverflowMarqueeText
            text={item.name}
            className="font-display text-xs font-bold leading-snug text-[#14171A] sm:text-sm"
          />
          <OverflowMarqueeText
            text={item.subtitle}
            className="text-[0.6875rem] leading-snug text-[#334155] sm:text-xs"
          />
        </div>
      </div>

      <div className="mt-2 rounded-lg border border-alora-border bg-alora-linen px-2 py-1.5 text-[0.6875rem] tabular-nums sm:mt-3 sm:rounded-xl sm:px-3 sm:py-2 sm:text-xs">
        <div className="break-words font-bold leading-snug text-alora-navy">{item.qtyLabel}</div>
        <div className="mt-1 flex flex-col gap-1 text-[#334155] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-1.5">
          {item.category === 'model' ? (
            <MotifSwatchStrip
              items={item.motifStack ?? []}
              label={item.minLabel}
              onPreview={() => onPreviewItem(item)}
              className="max-w-full flex-wrap"
              labelClassName="max-sm:text-[0.625rem] max-sm:whitespace-normal max-sm:leading-tight"
            />
          ) : (
            <span className="min-w-0 break-words leading-tight sm:shrink-0">{item.minLabel}</span>
          )}
          <span className="inline-flex min-w-0 max-w-full items-center gap-1 overflow-hidden font-semibold tracking-[0.02em] text-alora-navy">
            <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
            <OverflowMarqueeText text={item.rackSummary} />
          </span>
        </div>
      </div>
    </div>

    <div className="mt-auto flex items-center justify-end gap-1.5 pt-2.5 sm:pt-3">
      <button
        type="button"
        aria-label={`Pratinjau ${item.name}`}
        onClick={() => onPreviewItem(item)}
        className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-1.5 py-1.5 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-linen sm:min-h-10 sm:w-auto sm:flex-initial sm:px-2.5 sm:text-xs ${
          canJump ? 'flex-1' : 'w-full'
        }`}
      >
        <ZoomIn className="h-3 w-3 shrink-0 text-alora-gold-ink sm:h-3.5 sm:w-3.5" aria-hidden="true" />
        {canJump ? (
          <OverflowMarqueeText text="Pratinjau" className="text-center sm:flex-none" />
        ) : (
          <span>Pratinjau</span>
        )}
      </button>
      {canJump ? (
        <button
          type="button"
          aria-label={item.actionLabel}
          title={item.actionLabel}
          onClick={() => onNavigateTab(item.targetTab, item.targetIntent)}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-alora-linen px-0 py-1.5 text-xs font-semibold text-alora-navy hover:border-alora-navy hover:bg-white sm:min-h-10 sm:min-w-0 sm:flex-1 sm:shrink sm:px-3"
        >
          <span className="hidden min-w-0 sm:inline">{item.actionLabel}</span>
          <ArrowRight className="h-4 w-4 shrink-0 text-alora-gold-ink sm:h-3.5 sm:w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  </div>
);
