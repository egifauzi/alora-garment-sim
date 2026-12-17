import React from 'react';
import { ArrowRight, ClipboardList, PackageCheck, QrCode } from 'lucide-react';
import {
  EmptyState,
  EntityThumbnail,
  OverflowMarqueeText,
  StatusBadge,
  buildSpkMotifSwatchStack,
  type BadgeTone,
} from '../../components/shared';
import type { WarehouseSpkMonitorRow } from '../../domain/roleWorkspaceBlueprint';
import type { FabricMotif, NavIntent, NavTabId, SpkMotifItem, SpkStatus } from '../../types';
import { formatQty } from '../../utils/formatters';

export interface WarehouseSpkMonitorPanelProps {
  rows: WarehouseSpkMonitorRow[];
  spkMotifs: SpkMotifItem[];
  fabricMotifs: FabricMotif[];
  sectionRef?: React.RefObject<HTMLElement | null>;
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
}

const STATUS_BADGE: Record<SpkStatus, { label: string; tone: BadgeTone }> = {
  planned: { label: 'Terjadwal', tone: 'neutral' },
  cutting: { label: 'Proses Cutting', tone: 'gold' },
  ditunda_kain_cacat: { label: 'Ditunda (Kain Cacat)', tone: 'warning' },
  in_progress: { label: 'Berjalan', tone: 'navy' },
  partial_warehouse: { label: 'Sebagian Gudang', tone: 'info' },
  completed: { label: 'Selesai', tone: 'success' },
  cancelled: { label: 'Batal', tone: 'danger' },
};

export const WarehouseSpkMonitorPanel: React.FC<WarehouseSpkMonitorPanelProps> = ({
  rows,
  spkMotifs,
  fabricMotifs,
  sectionRef,
  onNavigateTab,
}) => {
  const needingCount = rows.filter(
    (r) => !r.allRollsMet || r.spk.status === 'ditunda_kain_cacat',
  ).length;
  const motifPhotoByCode = new Map(fabricMotifs.map((fm) => [fm.motifCode, fm.photoUrl]));

  return (
    <section
      id="warehouse-spk-monitor"
      ref={sectionRef}
      tabIndex={-1}
      data-testid="warehouse-spk-monitor"
      className="alora-tactile-surface scroll-mt-36 overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs focus:outline-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <ClipboardList className="h-4 w-4 shrink-0 text-alora-navy" />
          <div className="min-w-0">
            <div className="alora-type-overline">Referensi SPK untuk Admin Gudang</div>
            <h2 className="alora-type-subheading mt-0.5">
              Monitor Kebutuhan Kain &amp; Barang Jadi per SPK
            </h2>
            <p className="alora-type-caption mt-0.5">
              Target roll kain per motif, ketersediaan di rak gudang, serta status terima Barang Jadi dari QC.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge label={`${rows.length} SPK Aktif`} tone="navy" />
          {needingCount > 0 && (
            <StatusBadge label={`${needingCount} Perlu Distribusi Kain`} tone="warning" />
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EmptyState
            icon={<ClipboardList className="h-5 w-5 text-alora-navy" />}
            title="Belum Ada SPK Aktif"
            description="SPK yang diterbitkan Koordinator Produksi akan otomatis tampil di sini beserta target roll kainnya."
          />
        </div>
      ) : (
        <div className="divide-y divide-alora-border">
          {rows.map((row) => {
            const st = STATUS_BADGE[row.spk.status];
            const swatches = buildSpkMotifSwatchStack({
              spkId: row.spk.id,
              spkMotifs,
              fabricMotifs,
            });
            const isPaused = row.spk.status === 'ditunda_kain_cacat';

            return (
              <div
                key={row.spk.id}
                data-warehouse-spk={row.spk.spkCode}
                className={`space-y-3 p-4 transition-colors hover:bg-alora-linen/45 sm:px-5 ${
                  isPaused ? 'border-l-4 border-l-alora-warning bg-alora-warning-soft/25' : ''
                }`}
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <EntityThumbnail
                      src={row.samplePhotoUrl}
                      fallbackSrc={swatches[0]?.src}
                      secondaryItems={swatches}
                      alt={row.modelName}
                      fallbackCode={row.modelCode ?? row.spk.spkCode}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold tracking-[0.02em] tabular-nums text-alora-navy">
                          {row.spk.spkCode}
                        </span>
                        <StatusBadge label={st.label} tone={st.tone} size="sm" />
                        {row.pausedDaysBadge && (
                          <StatusBadge label={row.pausedDaysBadge} tone="danger" size="sm" />
                        )}
                      </div>
                      <div className="mt-0.5 break-words text-sm font-bold text-[#14171A]">
                        {row.modelName}
                      </div>
                      {row.spk.notes && (
                        <p className="mt-0.5 break-words text-xs text-[#334155]">
                          Catatan SPK: {row.spk.notes}
                        </p>
                      )}
                      {isPaused && row.spk.pauseReason && (
                        <p className="mt-1 rounded-lg border border-alora-warning-border bg-alora-warning-soft px-2.5 py-1 text-xs font-medium text-alora-warning-ink">
                          Kendala: {row.spk.pauseReason}. Scan keluar roll pengganti akan melanjutkan SPK.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateTab('gudang_kain', {
                          subTab: 'scan_spk',
                          focusSection: 'scan_out_spk',
                          spkId: row.spk.id,
                        })
                      }
                      className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                        !row.allRollsMet || isPaused
                          ? 'bg-alora-navy text-white hover:bg-alora-navy-light'
                          : 'border border-alora-border-strong bg-white text-alora-navy hover:bg-alora-linen'
                      }`}
                    >
                      <QrCode
                        className={`h-3.5 w-3.5 shrink-0 ${
                          !row.allRollsMet || isPaused ? 'text-alora-gold-light' : 'text-alora-navy'
                        }`}
                      />
                      <span>
                        {isPaused
                          ? 'Scan Roll Pengganti'
                          : !row.allRollsMet
                            ? 'Distribusi Kain SPK'
                            : 'Lihat Roll SPK'}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    </button>

                    {row.pendingFgScanInPcs > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateTab('gudang_jadi', { subTab: 'scan_masuk_uap' })
                        }
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-alora-gold/50 bg-alora-gold-muted px-3.5 py-2 text-xs font-semibold text-alora-gold-ink hover:bg-white"
                      >
                        <PackageCheck className="h-3.5 w-3.5 shrink-0" />
                        <span className="tabular-nums">
                          Terima dari QC ({row.pendingFgScanInPcs} Pcs)
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Motif-by-Motif Roll Fulfillment & Rack Availability */}
                <div
                  className={`grid grid-cols-1 gap-2 ${
                    row.motifRows.length <= 2
                      ? 'alora-odd-last-full-all sm:grid-cols-2'
                      : 'alora-odd-last-full alora-odd-last-full-lg-3 sm:grid-cols-2 lg:grid-cols-3'
                  }`}
                >
                  {row.motifRows.map((m) => (
                    <div
                      key={m.spkMotifId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-alora-border bg-alora-linen/70 px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <EntityThumbnail
                          src={motifPhotoByCode.get(m.motifCode)}
                          alt={m.motifName}
                          fallbackCode={m.motifCode}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <OverflowMarqueeText text={m.motifName} className="font-semibold text-[#14171A]" />
                          <div className="text-[0.6875rem] tracking-[0.02em] tabular-nums text-[#334155]">
                            {m.motifCode}
                            {m.colorVariant ? ` • ${m.colorVariant}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <div
                          className={`font-bold ${
                            m.isMet ? 'text-alora-success-ink' : 'text-alora-warning-ink'
                          }`}
                        >
                          Keluar {m.issuedRolls} / {m.targetRolls} Roll
                        </div>
                        <div className="text-[0.6875rem] text-[#334155]">
                          Rak: {m.availableRackRolls} roll ({formatQty(m.availableRackYards, 'yd')})
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* FG Handover & Dispatch Summary */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums text-[#334155]">
                  <span>
                    Total Roll Keluar:{' '}
                    <strong className="text-[#14171A]">
                      {row.totalIssuedRolls}/{row.totalTargetRolls} Roll
                    </strong>
                  </span>
                  <span>
                    Menunggu Scan-In:{' '}
                    <strong
                      className={
                        row.pendingFgScanInPcs > 0 ? 'text-alora-warning-ink' : 'text-[#14171A]'
                      }
                    >
                      {row.pendingFgScanInPcs} Pcs
                    </strong>
                  </span>
                  <span>
                    Siap Jual Barang Jadi: <strong className="text-[#14171A]">{row.readyFgPcs} Pcs</strong>
                  </span>
                  <span>
                    Terkirim: <strong className="text-[#14171A]">{row.shippedFgPcs} Pcs</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
