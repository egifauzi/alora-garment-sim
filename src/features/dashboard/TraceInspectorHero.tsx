import React from 'react';
import { MapPin, Truck, ZoomIn } from 'lucide-react';
import { EntityThumbnail, OverflowMarqueeText, StatusBadge } from '../../components/shared';
import type { WarehouseTraceDetail } from '../../domain/warehouseTraceTypes';
import type { BadgeTone } from '../../components/shared';

function resolveLocations(detail: WarehouseTraceDetail): string[] {
  switch (detail.kind) {
    case 'motif':
    case 'model':
      return detail.activeLocations;
    case 'roll':
    case 'fg_batch':
      return detail.currentLocation ? [detail.currentLocation] : [];
    case 'aksesoris':
      return detail.rackLocation ? [detail.rackLocation] : [];
  }
}

function resolveSupplier(detail: WarehouseTraceDetail): string | undefined {
  switch (detail.kind) {
    case 'roll':
      return detail.supplierName;
    case 'motif':
    case 'fg_batch':
    case 'aksesoris':
    case 'model':
      return detail.supplierSummary;
  }
}

function agingTone(tier: WarehouseTraceDetail['aging']['agingTier']): BadgeTone {
  if (tier === 'stale') return 'danger';
  if (tier === 'warning') return 'warning';
  return 'neutral';
}

interface TraceInspectorHeroProps {
  detail: WarehouseTraceDetail;
  onZoom: () => void;
}

export const TraceInspectorHero: React.FC<TraceInspectorHeroProps> = ({ detail, onZoom }) => {
  const locations = resolveLocations(detail);
  const supplier = resolveSupplier(detail);
  const priceLabel = 'priceLabel' in detail ? detail.priceLabel : undefined;
  const priceStatus = detail.kind === 'roll' ? detail.priceStatusLabel : undefined;
  return (
    <div data-testid="trace-hero" className="rounded-2xl border border-alora-border bg-alora-linen p-3.5">
      <div className="flex min-w-0 items-start gap-3">
        <button
          type="button"
          aria-label={`Perbesar foto ${detail.name}`}
          onClick={onZoom}
          className="group relative shrink-0 rounded-xl border border-alora-border bg-white p-1 transition-colors hover:border-alora-border-strong"
        >
          <EntityThumbnail
            src={detail.photoUrl}
            alt={detail.name}
            fallbackCode={detail.code}
            size="lg"
            className="transition-transform duration-200 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
          <span className="absolute bottom-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-md bg-alora-navy text-white">
            <ZoomIn className="h-3 w-3" aria-hidden="true" />
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <OverflowMarqueeText text={detail.code} className="font-mono text-xs font-bold tabular-nums text-alora-navy" />
          <h3 className="font-display break-words text-base font-bold leading-snug text-[#14171A]">{detail.name}</h3>
          <p className="break-words text-xs leading-snug text-[#334155]">{detail.subtitle}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <StatusBadge label={detail.categoryLabel} tone="navy" size="sm" />
        <StatusBadge label={detail.statusLabel} tone={detail.statusTone} size="sm" />
        {detail.isArchived ? <StatusBadge label="Arsip" tone="neutral" size="sm" /> : null}
        {detail.aging.agingLabel ? (
          <StatusBadge label={detail.aging.agingLabel} tone={agingTone(detail.aging.agingTier)} size="sm" />
        ) : null}
      </div>

      <div className="mt-3 space-y-1.5 rounded-xl border border-alora-border bg-white p-3 text-xs">
        <div className="flex min-w-0 items-start gap-1.5 font-semibold text-alora-navy" data-testid="trace-locations">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
          {locations.length > 0 ? (
            <div className="flex min-w-0 flex-wrap gap-1">
              {locations.map((loc) => (
                <span key={loc} className="break-words rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 text-[0.6875rem]">
                  {loc}
                </span>
              ))}
            </div>
          ) : (
            <span className="font-medium text-[#334155]">Belum ada lokasi aktif</span>
          )}
        </div>
        {supplier ? (
          <div className="flex min-w-0 items-start gap-1.5 text-[#334155]">
            <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
            <span className="min-w-0 break-words">{supplier}</span>
          </div>
        ) : null}
        {detail.warehouseSummary ? (
          <div className="break-words text-[0.6875rem] font-medium text-[#334155]">{detail.warehouseSummary}</div>
        ) : null}
        {detail.aging.agingRangeLabel && !detail.aging.agingLabel?.includes(detail.aging.agingRangeLabel) ? (
          <div className="break-words text-[0.6875rem] font-medium text-[#334155] tabular-nums">{detail.aging.agingRangeLabel}</div>
        ) : null}
        {priceLabel ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-alora-border pt-1.5 font-mono font-semibold tabular-nums text-alora-navy" data-testid="trace-price">
            <span>{priceLabel}</span>
            {priceStatus ? <span className="font-sans text-[0.6875rem] font-medium text-[#334155]">{priceStatus}</span> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
};
