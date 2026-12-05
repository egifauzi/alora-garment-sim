import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { EmptyState, EntityThumbnail, getInventoryCategoryIconUri, StatusBadge } from '../../components/shared';
import type { BadgeTone } from '../../components/shared';
import type { MinStockAlert, NavIntent, NavTabId } from '../../types';
import { formatQty } from '../../utils/formatters';

interface MinStockAlertPanelProps {
  alerts: MinStockAlert[];
  allowedTabs: NavTabId[];
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
}

type SourceFilter = 'all' | 'kain' | 'non_kain';

const SOURCE_BADGE: Record<MinStockAlert['source'], { label: string; tone: BadgeTone }> = {
  kain: { label: 'Kain Roll', tone: 'navy' },
  aksesoris: { label: 'Aksesoris', tone: 'gold' },
  sparepart: { label: 'Sparepart', tone: 'warning' },
  kemasan: { label: 'Kemasan', tone: 'neutral' },
};

export const MinStockAlertPanel: React.FC<MinStockAlertPanelProps> = ({
  alerts,
  allowedTabs,
  onNavigateTab,
}) => {
  const [filter, setFilter] = useState<SourceFilter>('all');

  const fabricCount = useMemo(
    () => alerts.filter((a) => a.source === 'kain').length,
    [alerts]
  );
  const nonFabricCount = alerts.length - fabricCount;

  const filteredAlerts = useMemo(() => {
    if (filter === 'kain') return alerts.filter((a) => a.source === 'kain');
    if (filter === 'non_kain') return alerts.filter((a) => a.source !== 'kain');
    return alerts;
  }, [alerts, filter]);

  return (
    <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              alerts.length > 0
                ? 'border-alora-warning-border bg-alora-warning-soft text-alora-warning'
                : 'border-alora-success-border bg-alora-success-soft text-alora-success'
            }`}
          >
            {alerts.length > 0 ? (
              <AlertTriangle className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="alora-type-subheading">
                Peringatan Stok Minimum
              </h2>
              <StatusBadge
                label={alerts.length > 0 ? `${alerts.length} Perlu Belanja` : 'Stok Aman'}
                tone={alerts.length > 0 ? 'warning' : 'success'}
                mono
              />
            </div>
            <p className="alora-type-caption mt-0.5">
              Motif kain dan bahan pembantu yang menyentuh batas pengaman gudang.
            </p>
          </div>
        </div>

        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl border border-alora-border bg-white p-1 text-xs">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`min-h-11 sm:min-h-10 shrink-0 rounded-lg px-3 py-1 font-semibold transition-colors ${
              filter === 'all'
                ? 'bg-alora-navy text-white'
                : 'text-[#334155] hover:bg-alora-linen'
            }`}
          >
            Semua ({alerts.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('kain')}
            className={`min-h-11 sm:min-h-10 shrink-0 rounded-lg px-3 py-1 font-semibold transition-colors ${
              filter === 'kain'
                ? 'bg-alora-navy text-white'
                : 'text-[#334155] hover:bg-alora-linen'
            }`}
          >
            Kain ({fabricCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('non_kain')}
            className={`min-h-11 sm:min-h-10 shrink-0 rounded-lg px-3 py-1 font-semibold transition-colors ${
              filter === 'non_kain'
                ? 'bg-alora-navy text-white'
                : 'text-[#334155] hover:bg-alora-linen'
            }`}
          >
            Aksesoris &amp; Part ({nonFabricCount})
          </button>
        </div>
      </div>

      {filteredAlerts.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EmptyState
            icon={<CheckCircle2 className="h-5 w-5 text-alora-success" />}
            title="Stok Dalam Batas Aman"
            description="Seluruh motif kain dan stok aksesoris berada di atas batas minimum."
          />
        </div>
      ) : (
        <>
          {/* Mobile Stacked Cards */}
          <div className="divide-y divide-alora-border md:hidden">
            {filteredAlerts.map((alert) => {
              const badge = SOURCE_BADGE[alert.source];
              const targetTab: NavTabId =
                alert.source === 'kain' ? 'gudang_kain' : 'aksesoris_sparepart';
              const targetIntent: NavIntent =
                alert.source === 'kain' ? { subTab: 'stok_masuk' } : { subTab: 'daftar_barang' };
              const canJump = allowedTabs.includes(targetTab);

              return (
                <div key={alert.id} className="space-y-2.5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge label={badge.label} tone={badge.tone} />
                    <span className="font-mono text-xs font-semibold text-[#334155]">
                      {alert.code}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <EntityThumbnail
                      src={alert.photoUrl}
                      fallbackSrc={
                        alert.source !== 'kain'
                          ? getInventoryCategoryIconUri(alert.source)
                          : undefined
                      }
                      alt={alert.name}
                      fallbackCode={alert.code}
                      size="sm"
                    />
                    <div className="min-w-0 text-sm font-bold text-[#14171A]">{alert.name}</div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-alora-border bg-alora-linen p-2.5 text-xs">
                    <div>
                      <div className="text-[10px] text-[#334155]">Tersedia</div>
                      <div className="font-mono font-bold tabular-nums text-alora-danger">
                        {formatQty(alert.currentQty, alert.unit)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#334155]">Minimum</div>
                      <div className="font-mono font-semibold tabular-nums text-[#14171A]">
                        {formatQty(alert.minQty, alert.unit)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#334155]">Kurang</div>
                      <div className="font-mono font-bold tabular-nums text-alora-danger-ink">
                        -{formatQty(alert.deficitQty, alert.unit)}
                      </div>
                    </div>
                  </div>
                  {canJump && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab(targetTab, targetIntent)}
                      className="inline-flex min-h-11 sm:min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
                    >
                      <span>{alert.source === 'kain' ? 'Buka Gudang Kain' : 'Buka Aksesoris'}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-alora-gold/40 bg-alora-navy text-[11px] font-semibold uppercase tracking-wider text-white">
                  <th className="px-4 py-2.5">Kategori</th>
                  <th className="px-4 py-2.5">Kode</th>
                  <th className="px-4 py-2.5">Nama Bahan</th>
                  <th className="px-4 py-2.5 text-right">Stok Tersedia</th>
                  <th className="px-4 py-2.5 text-right">Batas Minimum</th>
                  <th className="px-4 py-2.5 text-right">Kekurangan</th>
                  <th className="px-4 py-2.5 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-alora-border">
                {filteredAlerts.map((alert) => {
                  const badge = SOURCE_BADGE[alert.source];
                  const targetTab: NavTabId =
                    alert.source === 'kain' ? 'gudang_kain' : 'aksesoris_sparepart';
                  const targetIntent: NavIntent =
                    alert.source === 'kain' ? { subTab: 'stok_masuk' } : { subTab: 'daftar_barang' };
                  const canJump = allowedTabs.includes(targetTab);

                  return (
                    <tr key={alert.id} className="transition-colors duration-150 hover:bg-alora-linen">
                      <td className="px-4 py-2.5">
                        <StatusBadge label={badge.label} tone={badge.tone} />
                      </td>
                      <td className="px-4 py-2.5 font-mono font-semibold tabular-nums text-[#14171A]">
                        {alert.code}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[#14171A]">
                        <div className="flex items-center gap-2.5">
                          <EntityThumbnail
                            src={alert.photoUrl}
                            fallbackSrc={
                              alert.source !== 'kain'
                                ? getInventoryCategoryIconUri(alert.source)
                                : undefined
                            }
                            alt={alert.name}
                            fallbackCode={alert.code}
                            size="sm"
                          />
                          <span className="min-w-0">{alert.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-alora-danger">
                        {formatQty(alert.currentQty, alert.unit)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#334155]">
                        {formatQty(alert.minQty, alert.unit)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-alora-danger-ink">
                        -{formatQty(alert.deficitQty, alert.unit)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {canJump ? (
                          <button
                            type="button"
                            onClick={() => onNavigateTab(targetTab, targetIntent)}
                            className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-1 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
                          >
                            <span>{alert.source === 'kain' ? 'Gudang Kain' : 'Aksesoris'}</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#334155]">Info Gudang</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};
