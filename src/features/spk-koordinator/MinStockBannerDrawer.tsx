import React, { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, PackageSearch, X } from 'lucide-react';
import type { MinStockAlert } from '../../types';
import { formatQty } from '../../utils/formatters';
import { EntityThumbnail, getInventoryCategoryIconUri, StatusBadge } from '../../components/shared';

export interface MinStockBannerDrawerProps {
  alerts: MinStockAlert[];
}

type SourceFilter = 'all' | MinStockAlert['source'];

const SOURCE_LABELS: Record<MinStockAlert['source'], string> = {
  kain: 'Kain',
  aksesoris: 'Aksesoris',
  sparepart: 'Sparepart',
  kemasan: 'Kemasan',
};

export const MinStockBannerDrawer: React.FC<MinStockBannerDrawerProps> = ({ alerts }) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [inlineExpanded, setInlineExpanded] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  const counts = useMemo(
    () => ({
      kain: alerts.filter((a) => a.source === 'kain').length,
      aksesoris: alerts.filter((a) => a.source === 'aksesoris').length,
      sparepart: alerts.filter((a) => a.source === 'sparepart').length,
      kemasan: alerts.filter((a) => a.source === 'kemasan').length,
    }),
    [alerts]
  );

  const filteredAlerts = useMemo(
    () => (sourceFilter === 'all' ? alerts : alerts.filter((a) => a.source === sourceFilter)),
    [alerts, sourceFilter]
  );

  if (alerts.length === 0) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-alora-border bg-white px-4 py-3 text-xs text-[#14171A] shadow-2xs">
        <div className="flex items-center gap-2.5 font-medium">
          <PackageSearch className="h-4 w-4 shrink-0 text-alora-success" />
          <span>Stok fisik Kain, Aksesoris &amp; Sparepart aman di atas batas minimum.</span>
        </div>
        <StatusBadge label="Stok Aman" tone="success" />
      </div>
    );
  }

  const filterButtons: Array<{ id: SourceFilter; label: string; count: number }> = [
    { id: 'all', label: 'Semua', count: alerts.length },
    { id: 'kain', label: 'Kain', count: counts.kain },
    { id: 'aksesoris', label: 'Aksesoris', count: counts.aksesoris },
    { id: 'sparepart', label: 'Sparepart', count: counts.sparepart },
    ...(counts.kemasan > 0 ? [{ id: 'kemasan' as const, label: 'Kemasan', count: counts.kemasan }] : []),
  ];

  const renderAlertList = () => (
    <div>
      {/* Mobile Cards (< md) */}
      <div className="divide-y divide-alora-border md:hidden">
        {filteredAlerts.map((item) => (
          <div key={item.id} className="space-y-1.5 bg-white p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-bold text-[#14171A]">{item.code}</span>
              <StatusBadge
                label={SOURCE_LABELS[item.source]}
                tone={item.source === 'kain' ? 'danger' : 'warning'}
              />
            </div>
            <div className="flex items-center gap-2.5">
              <EntityThumbnail
                src={item.photoUrl}
                fallbackSrc={
                  item.source !== 'kain'
                    ? getInventoryCategoryIconUri(item.source)
                    : undefined
                }
                alt={item.name}
                fallbackCode={item.code}
                size="sm"
              />
              <div className="min-w-0 font-medium text-[#14171A]">{item.name}</div>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-alora-linen px-3 py-1.5 font-mono text-[11px] tabular-nums">
              <span className="text-[#334155]">
                Stok: <strong className="text-alora-danger">{formatQty(item.currentQty, item.unit)}</strong> / Min{' '}
                {formatQty(item.minQty, item.unit)}
              </span>
              <span className="font-bold text-alora-danger-ink">-{formatQty(item.deficitQty, item.unit)}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Table (md+) */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-alora-gold/40 bg-alora-navy text-[11px] font-semibold uppercase tracking-wider text-white">
              <th className="px-4 py-2.5">Kategori</th>
              <th className="px-4 py-2.5">Kode</th>
              <th className="px-4 py-2.5">Bahan / Komponen</th>
              <th className="px-4 py-2.5 text-right">Stok Fisik</th>
              <th className="px-4 py-2.5 text-right">Minimum</th>
              <th className="px-4 py-2.5 text-right">Defisit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-alora-border bg-white">
            {filteredAlerts.map((item) => (
              <tr key={item.id} className="hover:bg-alora-linen">
                <td className="px-4 py-2.5">
                  <StatusBadge
                    label={SOURCE_LABELS[item.source]}
                    tone={item.source === 'kain' ? 'danger' : 'warning'}
                  />
                </td>
                <td className="px-4 py-2.5 font-mono font-semibold tabular-nums text-[#14171A]">{item.code}</td>
                <td className="px-4 py-2.5 font-medium text-[#14171A]">
                  <div className="flex items-center gap-2.5">
                    <EntityThumbnail
                      src={item.photoUrl}
                      fallbackSrc={
                        item.source !== 'kain'
                          ? getInventoryCategoryIconUri(item.source)
                          : undefined
                      }
                      alt={item.name}
                      fallbackCode={item.code}
                      size="sm"
                    />
                    <span className="min-w-0">{item.name}</span>
                  </div>
                </td>
                <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-alora-danger">
                  {formatQty(item.currentQty, item.unit)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#334155]">
                  {formatQty(item.minQty, item.unit)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-alora-danger-ink">
                  -{formatQty(item.deficitQty, item.unit)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-alora-border border-l-[3px] border-l-alora-warning bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-alora-warning-border bg-alora-warning-soft text-alora-warning">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-sm sm:text-[15px] font-bold tracking-[-0.015em] text-[#14171A]">
                  Peringatan Stok Minimum
                </span>
                <span className="rounded-full border border-alora-warning-border bg-alora-warning-badge px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-alora-warning-ink">
                  {alerts.length} Item
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-normal text-alora-muted">
                <span>
                  Kain <strong className="font-mono font-semibold tabular-nums text-[#14171A]">{counts.kain}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Aksesoris <strong className="font-mono font-semibold tabular-nums text-[#14171A]">{counts.aksesoris}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Sparepart <strong className="font-mono font-semibold tabular-nums text-[#14171A]">{counts.sparepart}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs font-semibold text-alora-navy hover:bg-alora-linen sm:min-h-9"
            >
              Panel Detail
            </button>
            <button
              type="button"
              onClick={() => setInlineExpanded((v) => !v)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs font-semibold text-alora-navy hover:bg-white sm:min-h-9"
            >
              <span>{inlineExpanded ? 'Tutup' : 'Lihat Daftar'}</span>
              <ChevronDown className="alora-chevron h-3.5 w-3.5" data-open={inlineExpanded} />
            </button>
          </div>
        </div>

        {inlineExpanded && (
          <div className="border-t border-alora-border">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-alora-border bg-alora-linen px-4 py-2">
              {filterButtons.map((fb) => (
                <button
                  key={fb.id}
                  type="button"
                  onClick={() => setSourceFilter(fb.id)}
                  className={`min-h-11 sm:min-h-10 shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    sourceFilter === fb.id
                      ? 'border-alora-navy bg-alora-navy text-white'
                      : 'border-alora-border bg-white text-[#334155] hover:bg-alora-stone'
                  }`}
                >
                  {fb.label} <span className="font-mono tabular-nums">({fb.count})</span>
                </button>
              ))}
            </div>
            {renderAlertList()}
          </div>
        )}
      </div>

      {drawerOpen && (
        <div
          className="alora-scrim-frost fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Panel Stok Minimum Fisik"
        >
          <div className="alora-modal-enter flex h-full w-full max-w-xl flex-col border-l border-alora-border bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-alora-border bg-alora-navy px-4 py-3.5 text-white">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-alora-gold" />
                <h3 className="font-display text-sm font-semibold">
                  Stok Minimum Fisik ({alerts.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup panel stok minimum"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-alora-border bg-alora-linen px-4 py-2.5">
              {filterButtons.map((fb) => (
                <button
                  key={fb.id}
                  type="button"
                  onClick={() => setSourceFilter(fb.id)}
                  className={`min-h-11 sm:min-h-10 shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    sourceFilter === fb.id
                      ? 'border-alora-navy bg-alora-navy text-white'
                      : 'border-alora-border bg-white text-[#334155]'
                  }`}
                >
                  {fb.label} <span className="font-mono tabular-nums">({fb.count})</span>
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto">{renderAlertList()}</div>
            <div className="border-t border-alora-border bg-alora-linen p-4">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-h-11 w-full rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
              >
                Tutup Panel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
