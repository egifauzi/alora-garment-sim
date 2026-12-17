import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Layers } from 'lucide-react';
import {
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  StatusBadge,
  useFilterScopedLimit,
  type BadgeTone,
} from '../../components/shared';
import type {
  FabricMotif,
  FactoryValuationReport,
  MasterModel,
  ProductionSpk,
  SpkStatus,
  UserProfile,
} from '../../types';
import { formatQty, formatRp, formatSpkPausedDaysBadge } from '../../utils/formatters';
import { SpkHppMotifBreakdown, buildSpkHppMotifSwatches } from './SpkHppMotifBreakdown';

const SPK_HPP_PAGE_STEP = 25;

const SPK_STATUS_ACCENT: Record<SpkStatus, string> = {
  planned: 'border-l-alora-planned',
  cutting: 'border-l-alora-gold',
  ditunda_kain_cacat: 'border-l-alora-warning',
  in_progress: 'border-l-alora-navy',
  partial_warehouse: 'border-l-alora-info',
  completed: 'border-l-alora-success',
  cancelled: 'border-l-alora-danger',
};

const SPK_STATUS_BADGE: Record<SpkStatus, { label: string; tone: BadgeTone }> = {
  planned: { label: 'Terjadwal', tone: 'neutral' },
  cutting: { label: 'Proses Cutting', tone: 'gold' },
  ditunda_kain_cacat: { label: 'Ditunda (Kain Cacat)', tone: 'warning' },
  in_progress: { label: 'Sedang Produksi', tone: 'navy' },
  partial_warehouse: { label: 'Sebagian Gudang', tone: 'info' },
  completed: { label: 'Selesai', tone: 'success' },
  cancelled: { label: 'Dibatalkan', tone: 'danger' },
};

interface SpkHppAccordionProps {
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  spks: ProductionSpk[];
  report: FactoryValuationReport;
  currentUser: UserProfile;
  initialSearch?: string;
}

export const SpkHppAccordion: React.FC<SpkHppAccordionProps> = ({
  models,
  fabricMotifs,
  spks,
  report,
  currentUser,
  initialSearch = '',
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [visibleLimit, handleLoadMore] = useFilterScopedLimit(search, SPK_HPP_PAGE_STEP);

  const [expandedSpkIds, setExpandedSpkIds] = useState<Record<string, boolean>>(() =>
    spks[0] ? { [spks[0].id]: true } : {}
  );

  useEffect(() => {
    setExpandedSpkIds((prev) => {
      const validIds = new Set(spks.map((s) => s.id));
      const next: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (validIds.has(k) && v) next[k] = true;
      }
      if (Object.keys(next).length === 0 && spks[0]) {
        next[spks[0].id] = true;
      }
      return next;
    });
  }, [spks]);

  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);

  const filteredSpks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return spks;
    return spks.filter((spk) => {
      const model = modelMap.get(spk.modelId);
      const motifs = report.motifBreakdowns.filter((mb) => mb.spkId === spk.id);
      return Boolean(
        spk.spkCode.toLowerCase().includes(q) ||
          model?.modelCode.toLowerCase().includes(q) ||
          model?.modelName.toLowerCase().includes(q) ||
          motifs.some((mb) => {
            const fm = motifMap.get(mb.motifId);
            return (
              mb.motifName.toLowerCase().includes(q) ||
              fm?.motifCode.toLowerCase().includes(q) ||
              fm?.colorVariant.toLowerCase().includes(q)
            );
          })
      );
    });
  }, [spks, search, modelMap, report.motifBreakdowns, motifMap]);

  const visibleSpks = useMemo(
    () => filteredSpks.slice(0, visibleLimit),
    [filteredSpks, visibleLimit]
  );

  const toggleSpkExpand = (spkId: string) => {
    setExpandedSpkIds((prev) => ({ ...prev, [spkId]: !prev[spkId] }));
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <h2 className="alora-type-subheading">
          Rincian HPP Efektif per SPK &amp; Motif Kain
        </h2>
        <p className="alora-type-caption mt-0.5">
          Pilih baris SPK untuk melihat biaya kain bersih, aksesoris seri, upah lolos QC, serta HPP per baju.
        </p>
      </div>

      {spks.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EmptyState
            icon={<Layers className="h-5 w-5 text-alora-navy" />}
            title="Belum Ada SPK Produksi"
            description="Belum ada SPK produksi untuk dihitung HPP-nya."
          />
        </div>
      ) : (
        <>
          <ListSearchBar
            value={search}
            onChange={setSearch}
            placeholder="Cari kode SPK, kode/nama model, atau nama motif..."
            ariaLabel="Cari HPP per SPK dan motif"
            shownCount={filteredSpks.length}
            totalCount={spks.length}
            unitLabel="SPK"
          />

          {filteredSpks.length === 0 ? (
            <div className="p-4 sm:p-5">
              <EmptyState
                title="Tidak ada SPK sesuai pencarian."
                description="Ubah atau bersihkan kata kunci pencarian SPK, model, atau motif."
              />
            </div>
          ) : (
            <>
              <div className="md:max-h-[65vh] md:overflow-y-auto">
                <div className="space-y-3.5 bg-alora-stone/85 p-3.5 sm:p-4">
                  {visibleSpks.map((spk) => {
                    const isOpen = Boolean(expandedSpkIds[spk.id]);
                    const model = modelMap.get(spk.modelId);
                    const motifs = report.motifBreakdowns.filter((mb) => mb.spkId === spk.id);
                    const motifSwatches = buildSpkHppMotifSwatches(motifs, motifMap);
                    const spkCut = motifs.reduce((s, m) => s + m.cutPcs, 0);
                    const spkMatPool = motifs.reduce((s, m) => s + m.materialPoolRp, 0);
                    const spkLabor = motifs.reduce(
                      (s, m) => s + m.earnedLaborGradeARp + m.earnedLaborGradeBRp,
                      0
                    );
                    const spkShippedCogs = motifs.reduce((s, m) => s + m.shippedCogsRp, 0);
                    const statusBadge = SPK_STATUS_BADGE[spk.status];
                    const pausedDaysLabel =
                      spk.status === 'ditunda_kain_cacat'
                        ? formatSpkPausedDaysBadge(spk.pausedAt)
                        : null;

                    return (
                      <div
                        key={spk.id}
                        data-spk-card={spk.spkCode}
                        className={`overflow-hidden rounded-2xl border border-alora-border-strong border-l-4 ${SPK_STATUS_ACCENT[spk.status]} bg-white shadow-sm`}
                      >
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleSpkExpand(spk.id)}
                          className="flex w-full flex-col gap-3 bg-alora-linen/65 px-4 py-3.5 text-left transition-colors hover:bg-alora-linen sm:flex-row sm:items-center sm:justify-between sm:px-5"
                        >
                          <div className="flex items-start gap-2.5">
                            <ChevronDown
                              data-open={isOpen ? 'true' : 'false'}
                              className={`alora-chevron mt-0.5 h-4 w-4 shrink-0 ${
                                isOpen ? 'text-alora-navy' : 'text-alora-muted'
                              }`}
                              aria-hidden="true"
                            />
                            <EntityThumbnail
                              src={model?.samplePhotoUrl}
                              fallbackSrc={motifs[0] ? motifMap.get(motifs[0].motifId)?.photoUrl : undefined}
                              secondaryItems={motifSwatches}
                              alt={model?.modelName ?? spk.modelId}
                              fallbackCode={model?.modelCode ?? spk.spkCode}
                              size="sm"
                            />
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-bold text-alora-navy">
                                  {spk.spkCode}
                                </span>
                                <span className="text-xs font-bold text-[#14171A]">
                                  {model?.modelName ?? spk.modelId}
                                </span>
                                <StatusBadge label={`${motifs.length} Motif`} tone="navy" />
                                <StatusBadge label={statusBadge.label} tone={statusBadge.tone} size="sm" />
                                {pausedDaysLabel && (
                                  <StatusBadge label={pausedDaysLabel} tone="warning" size="sm" />
                                )}
                              </div>
                              <div className="mt-0.5 text-xs tabular-nums text-[#334155]">
                                Hasil Potong: {formatQty(spkCut, 'pcs')} • Harga Jual:{' '}
                                {formatRp(model?.sellingPriceEstimateRp ?? 0, currentUser)}/pcs
                                {(model?.cuttingRateRp ?? 0) > 0 ? <> • Estimasi Cutting / pcs: {formatRp(model?.cuttingRateRp ?? 0, currentUser)}</> : null}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-2 rounded-xl border border-alora-border bg-white px-3 py-2.5 text-xs sm:grid-cols-3 sm:gap-3 sm:border-none sm:bg-transparent sm:p-0 sm:text-right">
                            <div className="flex items-center justify-between gap-2 sm:block">
                              <div className="text-xs text-[#334155]">Bahan &amp; Acc</div>
                              <div className="font-semibold tabular-nums text-[#14171A]">
                                {formatRp(spkMatPool, currentUser)}
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 sm:block">
                              <div className="text-xs text-[#334155]">Upah QC</div>
                              <div className="font-semibold tabular-nums text-[#14171A]">
                                {formatRp(spkLabor, currentUser)}
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 sm:block">
                              <div className="text-xs text-[#334155]">HPP Terkirim</div>
                              <div className="font-semibold tabular-nums text-alora-success-ink">
                                {formatRp(spkShippedCogs, currentUser)}
                              </div>
                            </div>
                          </div>
                        </button>

                        {isOpen && (
                          <SpkHppMotifBreakdown
                            motifs={motifs}
                            model={model}
                            motifMap={motifMap}
                            currentUser={currentUser}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <ListLoadMoreBar
                shownCount={visibleSpks.length}
                totalCount={filteredSpks.length}
                step={SPK_HPP_PAGE_STEP}
                unitLabel="SPK"
                onLoadMore={handleLoadMore}
              />
            </>
          )}
        </>
      )}
    </section>
  );
};
