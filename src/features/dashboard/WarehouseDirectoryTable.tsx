import React from 'react';
import { ArrowRight, MapPin, ZoomIn } from 'lucide-react';
import {
  EntityThumbnail,
  MotifSwatchStrip,
  OverflowMarqueeText,
  StatusBadge,
} from '../../components/shared';
import type { WarehouseDirectoryItem } from '../../domain/warehouseDirectoryEngine';
import type { NavIntent, NavTabId } from '../../types';
import {
  CATEGORY_BADGE_TONE,
  resolveDirectoryAgingTone,
  resolveDirectoryStatusTone,
} from './warehouseDirectoryTones';

interface WarehouseDirectoryTableProps {
  items: readonly WarehouseDirectoryItem[];
  allowedTabs: readonly NavTabId[];
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
  onPreviewItem: (item: WarehouseDirectoryItem) => void;
}

export const WarehouseDirectoryTable: React.FC<WarehouseDirectoryTableProps> = ({
  items, allowedTabs, onNavigateTab, onPreviewItem,
}) => (
  <table className="w-full table-fixed border-collapse text-left alora-type-table tabular-nums">
    <colgroup>
      <col className="w-[11%]" />
      <col className="w-[22%]" />
      <col className="w-[15%]" />
      <col className="w-[15%]" />
      <col className="w-[13%]" />
      <col className="w-[24%]" />
    </colgroup>
    <thead className="sticky top-0 z-10 bg-alora-navy">
      <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
        <th className="px-3 py-3 xl:px-4">Kategori</th>
        <th className="px-3 py-3 xl:px-4">Barang / Motif / Model</th>
        <th className="px-3 py-3 xl:px-4">Lokasi &amp; Supplier</th>
        <th className="px-3 py-3 text-right xl:px-4">Stok Fisik</th>
        <th className="px-3 py-3 xl:px-4">Status &amp; Umur</th>
        <th className="px-3 py-3 text-right xl:px-4">Aksi</th>
      </tr>
    </thead>
    <tbody className="divide-y divide-alora-border">
      {items.map((item) => {
        const canJump = allowedTabs.includes(item.targetTab);
        return (
          <tr key={item.id} className="hover:bg-alora-linen">
            <td className="px-3 py-3 align-top xl:px-4">
              <StatusBadge label={item.categoryLabel} tone={CATEGORY_BADGE_TONE[item.category]} size="sm" />
            </td>
            <td className="px-3 py-3 align-top xl:px-4">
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
                    className="font-mono text-xs font-bold tracking-[0.02em] text-alora-navy"
                  />
                  <div className="break-words font-semibold text-[#14171A]">{item.name}</div>
                  <div className="break-words text-xs text-[#334155]">{item.subtitle}</div>
                </div>
              </div>
            </td>
            <td className="px-3 py-3 align-top xl:px-4">
              <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 overflow-hidden rounded-lg border border-alora-border bg-alora-linen px-2.5 py-1 text-xs font-semibold tracking-[0.02em] text-alora-navy">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                <OverflowMarqueeText text={item.rackSummary} />
              </span>
              <div className="mt-1 break-words text-xs text-[#334155]">{item.supplierSummary}</div>
            </td>
            <td className="px-3 py-3 text-right align-top xl:px-4">
              <div className="font-bold text-[#14171A]">{item.readyQtyLabel}</div>
              {item.offRackQtyParts.length > 0 ? (
                <div className="mt-0.5 break-words text-[0.6875rem] text-[#334155]">
                  {item.offRackQtyParts.join(' • ')}
                </div>
              ) : null}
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
              {item.priceLabel ? (
                <div className="mt-0.5 font-mono text-xs font-semibold text-alora-navy">{item.priceLabel}</div>
              ) : null}
            </td>
            <td className="px-3 py-3 align-top xl:px-4">
              <div className="flex flex-col items-start gap-1">
                <StatusBadge label={item.statusLabel} tone={resolveDirectoryStatusTone(item)} size="sm" />
                {item.agingLabel ? (
                  <StatusBadge label={item.agingLabel} tone={resolveDirectoryAgingTone(item)} size="sm" />
                ) : null}
              </div>
            </td>
            <td className="px-3 py-3 text-right align-top xl:px-4">
              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                <button
                  type="button"
                  aria-label={`Pratinjau ${item.name}`}
                  onClick={() => onPreviewItem(item)}
                  className="inline-flex min-h-11 items-center gap-1 lg:min-h-10 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
                >
                  <ZoomIn className="h-3.5 w-3.5 text-alora-gold-ink" aria-hidden="true" />
                  <span>Pratinjau</span>
                </button>
                {canJump ? (
                  <button
                    type="button"
                    onClick={() => onNavigateTab(item.targetTab, item.targetIntent)}
                    className="inline-flex min-h-11 items-center gap-1 lg:min-h-10 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs font-semibold text-alora-navy hover:border-alora-navy"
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
);
