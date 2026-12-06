import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Layers } from 'lucide-react';
import {
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  StatusBadge,
} from '../../components/shared';
import type {
  FabricMotif,
  FactoryValuationReport,
  MasterModel,
  ProductionSpk,
  SpkStatus,
  UserProfile,
} from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';

const SPK_HPP_PAGE_STEP = 25;

const SPK_STATUS_ACCENT: Record<SpkStatus, string> = {
  planned: 'border-l-alora-planned',
  cutting: 'border-l-alora-gold',
  in_progress: 'border-l-alora-navy',
  partial_warehouse: 'border-l-alora-info',
  completed: 'border-l-alora-success',
  cancelled: 'border-l-alora-danger',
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
  const [pageState, setPageState] = useState({ key: search, limit: SPK_HPP_PAGE_STEP });
  const visibleLimit = pageState.key === search ? pageState.limit : SPK_HPP_PAGE_STEP;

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

  const handleLoadMore = () =>
    setPageState((prev) => ({
      key: search,
      limit: (prev.key === search ? prev.limit : SPK_HPP_PAGE_STEP) + SPK_HPP_PAGE_STEP,
    }));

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
              <div className="max-h-[65vh] overflow-y-auto">
                <div className="space-y-3.5 bg-alora-stone/85 p-3.5 sm:p-4">
                  {visibleSpks.map((spk) => {
                    const isOpen = Boolean(expandedSpkIds[spk.id]);
                    const model = modelMap.get(spk.modelId);
                    const motifs = report.motifBreakdowns.filter((mb) => mb.spkId === spk.id);
                    const spkCut = motifs.reduce((s, m) => s + m.cutPcs, 0);
                    const spkMatPool = motifs.reduce((s, m) => s + m.materialPoolRp, 0);
                    const spkLabor = motifs.reduce(
                      (s, m) => s + m.earnedLaborGradeARp + m.earnedLaborGradeBRp,
                      0
                    );
                    const spkShippedCogs = motifs.reduce((s, m) => s + m.shippedCogsRp, 0);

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
                              </div>
                              <div className="mt-0.5 text-xs tabular-nums text-[#334155]">
                                Hasil Potong: {formatQty(spkCut, 'pcs')} • Harga Jual:{' '}
                                {formatRp(model?.sellingPriceEstimateRp ?? 0, currentUser)}/pcs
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
                          <div className="alora-surface-enter border-t border-alora-border bg-white p-3.5 sm:p-4">
                            <div className="space-y-2.5 md:hidden">
                              {motifs.map((mb) => {
                                const estSell = model?.sellingPriceEstimateRp ?? 0;
                                const marginRp =
                                  mb.unitHppGradeAExact > 0 ? estSell - mb.unitHppGradeAExact : 0;

                                return (
                                  <div
                                    key={mb.spkMotifId}
                                    className="space-y-2 rounded-xl border border-alora-border bg-alora-linen/75 p-3.5 text-xs"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex items-start gap-2.5">
                                        <EntityThumbnail
                                          src={motifMap.get(mb.motifId)?.photoUrl}
                                          alt={mb.motifName}
                                          fallbackCode={motifMap.get(mb.motifId)?.motifCode}
                                          size="xs"
                                        />
                                        <div>
                                          <div className="font-bold text-[#14171A]">{mb.motifName}</div>
                                          <div className="text-xs tabular-nums text-[#334155]">
                                            {formatQty(mb.netFabricYards, 'yd')} bersih • {mb.cutPcs} potong
                                          </div>
                                        </div>
                                      </div>
                                      <StatusBadge
                                        label={
                                          mb.unitHppGradeAExact > 0
                                            ? `HPP A: ${formatRp(mb.unitHppGradeAExact, currentUser)}`
                                            : 'Menunggu QC'
                                        }
                                        tone="gold"
                                      />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2 border-t border-alora-border pt-2 text-xs tabular-nums">
                                      <div>
                                        <span className="text-[#334155]">Kain Bersih: </span>
                                        {formatRp(mb.netFabricUsedRp, currentUser)}
                                      </div>
                                      <div>
                                        <span className="text-[#334155]">Aksesoris: </span>
                                        {formatRp(mb.allocatedAccessoriesRp, currentUser)}
                                      </div>
                                      <div>
                                        <span className="text-[#334155]">Upah QC: </span>
                                        {formatRp(
                                          mb.earnedLaborGradeARp + mb.earnedLaborGradeBRp,
                                          currentUser
                                        )}
                                      </div>
                                      <div className="font-semibold text-alora-success-ink">
                                        <span className="text-[#334155]">Margin A: </span>
                                        {mb.unitHppGradeAExact > 0
                                          ? `${formatRp(marginRp, currentUser)}/pcs`
                                          : '-'}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="hidden overflow-x-auto rounded-xl border border-alora-border bg-white md:block">
                              <table className="w-full border-collapse text-left alora-type-table tabular-nums">
                                <thead>
                                  <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                                    <th className="px-3.5 py-2.5">Motif Kain</th>
                                    <th className="px-3.5 py-2.5 text-right">Kain Bersih</th>
                                    <th className="px-3.5 py-2.5 text-right">Aksesoris</th>
                                    <th className="px-3.5 py-2.5 text-right">Upah QC</th>
                                    <th className="px-3.5 py-2.5 text-right">Potong / Ready</th>
                                    <th className="px-3.5 py-2.5 text-right">HPP Bahan/Pcs</th>
                                    <th className="px-3.5 py-2.5 text-right">HPP Efektif Grade A</th>
                                    <th className="px-3.5 py-2.5 text-right">Margin Grade A</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-alora-border">
                                  {motifs.map((mb) => {
                                    const estSell = model?.sellingPriceEstimateRp ?? 0;
                                    const marginRp =
                                      mb.unitHppGradeAExact > 0 ? estSell - mb.unitHppGradeAExact : 0;

                                    return (
                                      <tr key={mb.spkMotifId} className="hover:bg-alora-linen">
                                        <td className="px-3.5 py-2.5">
                                          <div className="flex items-center gap-2.5">
                                            <EntityThumbnail
                                              src={motifMap.get(mb.motifId)?.photoUrl}
                                              alt={mb.motifName}
                                              fallbackCode={motifMap.get(mb.motifId)?.motifCode}
                                              size="xs"
                                            />
                                            <div>
                                              <div className="font-semibold text-[#14171A]">{mb.motifName}</div>
                                              <div className="text-xs tabular-nums text-[#334155]">
                                                {formatQty(mb.netFabricYards, 'yd')} bersih
                                                {mb.quarantineReturnRp > 0
                                                  ? ` (Retur ${formatRp(mb.quarantineReturnRp, currentUser)})`
                                                  : ''}
                                              </div>
                                            </div>
                                          </div>
                                        </td>
                                        <td className="px-3.5 py-2.5 text-right tabular-nums text-[#334155]">
                                          {formatRp(mb.netFabricUsedRp, currentUser)}
                                        </td>
                                        <td className="px-3.5 py-2.5 text-right tabular-nums text-[#334155]">
                                          {formatRp(mb.allocatedAccessoriesRp, currentUser)}
                                        </td>
                                        <td className="px-3.5 py-2.5 text-right tabular-nums text-[#334155]">
                                          {formatRp(
                                            mb.earnedLaborGradeARp + mb.earnedLaborGradeBRp,
                                            currentUser
                                          )}
                                        </td>
                                        <td className="px-3.5 py-2.5 text-right tabular-nums text-[#14171A]">
                                          {mb.cutPcs} / {mb.fgReadyGradeAPcs + mb.fgReadyGradeBPcs} pcs
                                        </td>
                                        <td className="px-3.5 py-2.5 text-right tabular-nums text-[#334155]">
                                          {formatRp(mb.unitMaterialCostExact, currentUser)}
                                        </td>
                                        <td className="px-3.5 py-2.5 text-right font-bold tabular-nums text-alora-navy">
                                          {mb.unitHppGradeAExact > 0
                                            ? formatRp(mb.unitHppGradeAExact, currentUser)
                                            : 'Menunggu QC'}
                                        </td>
                                        <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums text-alora-success-ink">
                                          {mb.unitHppGradeAExact > 0
                                            ? `${formatRp(marginRp, currentUser)}/pcs`
                                            : '-'}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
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
