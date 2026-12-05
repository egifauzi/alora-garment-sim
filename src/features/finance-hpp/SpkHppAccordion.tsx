import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { StatusBadge } from '../../components/shared';
import type {
  FactoryValuationReport,
  MasterModel,
  ProductionSpk,
  UserProfile,
} from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';

interface SpkHppAccordionProps {
  models: MasterModel[];
  spks: ProductionSpk[];
  report: FactoryValuationReport;
  currentUser: UserProfile;
}

export const SpkHppAccordion: React.FC<SpkHppAccordionProps> = ({
  models,
  spks,
  report,
  currentUser,
}) => {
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

  const modelMap = new Map(models.map((m) => [m.id, m]));

  const toggleSpkExpand = (spkId: string) => {
    setExpandedSpkIds((prev) => ({ ...prev, [spkId]: !prev[spkId] }));
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <h2 className="font-display text-sm font-bold text-[#14171A]">
          Rincian HPP Efektif per SPK &amp; Motif Kain
        </h2>
        <p className="text-xs text-[#5A6065]">
          Pilih baris SPK untuk melihat biaya kain bersih, aksesoris seri, upah lolos QC, serta HPP per baju.
        </p>
      </div>

      {spks.length === 0 ? (
        <div className="px-5 py-8 text-center text-xs text-[#5A6065]">
          Belum ada SPK produksi untuk dihitung HPP-nya.
        </div>
      ) : (
        <div className="divide-y divide-alora-border">
          {spks.map((spk) => {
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
              <div key={spk.id}>
                <button
                  type="button"
                  onClick={() => toggleSpkExpand(spk.id)}
                  className="flex w-full flex-col gap-3 px-4 py-3.5 text-left transition-colors hover:bg-alora-linen/60 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="flex items-start gap-2.5">
                    {isOpen ? (
                      <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-alora-navy" />
                    ) : (
                      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[#5A6065]" />
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-alora-navy">
                          {spk.spkCode}
                        </span>
                        <span className="text-xs font-bold text-[#14171A]">
                          {model?.modelName ?? spk.modelId}
                        </span>
                        <StatusBadge label={`${motifs.length} Motif`} tone="navy" mono />
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#5A6065]">
                        Hasil Potong: {formatQty(spkCut, 'pcs')} • Harga Jual:{' '}
                        {formatRp(model?.sellingPriceEstimateRp ?? 0, currentUser)}/pcs
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs sm:border-none sm:bg-transparent sm:p-0 sm:text-right">
                    <div>
                      <div className="text-[10px] uppercase text-[#5A6065]">Bahan &amp; Acc</div>
                      <div className="font-mono font-semibold tabular-nums text-[#14171A]">
                        {formatRp(spkMatPool, currentUser)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[#5A6065]">Upah QC</div>
                      <div className="font-mono font-semibold tabular-nums text-[#14171A]">
                        {formatRp(spkLabor, currentUser)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[#5A6065]">HPP Terkirim</div>
                      <div className="font-mono font-semibold tabular-nums text-emerald-800">
                        {formatRp(spkShippedCogs, currentUser)}
                      </div>
                    </div>
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-alora-border bg-alora-stone/60 p-3.5 sm:p-4">
                    {/* Mobile Motif Cards */}
                    <div className="space-y-2.5 md:hidden">
                      {motifs.map((mb) => {
                        const estSell = model?.sellingPriceEstimateRp ?? 0;
                        const marginRp =
                          mb.unitHppGradeAExact > 0 ? estSell - mb.unitHppGradeAExact : 0;

                        return (
                          <div
                            key={mb.spkMotifId}
                            className="space-y-2 rounded-xl border border-alora-border bg-white p-3.5 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-bold text-[#14171A]">{mb.motifName}</div>
                                <div className="font-mono text-[11px] text-[#5A6065]">
                                  {formatQty(mb.netFabricYards, 'yd')} bersih • {mb.cutPcs} potong
                                </div>
                              </div>
                              <StatusBadge
                                label={
                                  mb.unitHppGradeAExact > 0
                                    ? `HPP A: ${formatRp(mb.unitHppGradeAExact, currentUser)}`
                                    : 'Menunggu QC'
                                }
                                tone="gold"
                                mono
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-2 border-t border-alora-border pt-2 font-mono text-[11px] tabular-nums">
                              <div>
                                <span className="font-sans text-[#5A6065]">Kain Bersih: </span>
                                {formatRp(mb.netFabricUsedRp, currentUser)}
                              </div>
                              <div>
                                <span className="font-sans text-[#5A6065]">Aksesoris: </span>
                                {formatRp(mb.allocatedAccessoriesRp, currentUser)}
                              </div>
                              <div>
                                <span className="font-sans text-[#5A6065]">Upah QC: </span>
                                {formatRp(
                                  mb.earnedLaborGradeARp + mb.earnedLaborGradeBRp,
                                  currentUser
                                )}
                              </div>
                              <div className="font-semibold text-emerald-800">
                                <span className="font-sans text-[#5A6065]">Margin A: </span>
                                {mb.unitHppGradeAExact > 0
                                  ? `${formatRp(marginRp, currentUser)}/pcs`
                                  : '-'}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Motif Table */}
                    <div className="hidden overflow-x-auto rounded-xl border border-alora-border bg-white md:block">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-alora-border bg-alora-linen text-[11px] font-semibold uppercase text-[#5A6065]">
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
                              <tr key={mb.spkMotifId} className="hover:bg-alora-linen/40">
                                <td className="px-3.5 py-2.5">
                                  <div className="font-semibold text-[#14171A]">{mb.motifName}</div>
                                  <div className="font-mono text-[11px] tabular-nums text-[#5A6065]">
                                    {formatQty(mb.netFabricYards, 'yd')} bersih
                                    {mb.quarantineReturnRp > 0
                                      ? ` (Retur ${formatRp(mb.quarantineReturnRp, currentUser)})`
                                      : ''}
                                  </div>
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#474D52]">
                                  {formatRp(mb.netFabricUsedRp, currentUser)}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#474D52]">
                                  {formatRp(mb.allocatedAccessoriesRp, currentUser)}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#474D52]">
                                  {formatRp(
                                    mb.earnedLaborGradeARp + mb.earnedLaborGradeBRp,
                                    currentUser
                                  )}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#14171A]">
                                  {mb.cutPcs} / {mb.fgReadyGradeAPcs + mb.fgReadyGradeBPcs} pcs
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#474D52]">
                                  {formatRp(mb.unitMaterialCostExact, currentUser)}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono font-bold tabular-nums text-alora-navy">
                                  {mb.unitHppGradeAExact > 0
                                    ? formatRp(mb.unitHppGradeAExact, currentUser)
                                    : 'Menunggu QC'}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums text-emerald-800">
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
      )}
    </section>
  );
};
