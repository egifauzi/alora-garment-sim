import React from 'react';
import { EntityThumbnail, StatusBadge, type EntitySecondarySwatch } from '../../components/shared';
import type {
  FabricMotif,
  MasterModel,
  SpkMotifValuation,
  UserProfile,
} from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';

export function buildSpkHppMotifSwatches(
  motifs: readonly SpkMotifValuation[],
  motifMap: ReadonlyMap<string, FabricMotif>,
): EntitySecondarySwatch[] {
  return motifs.map((mb) => {
    const fm = motifMap.get(mb.motifId);
    return fm
      ? {
          src: fm.photoUrl || undefined,
          alt: fm.colorVariant ? `${fm.motifName} (${fm.colorVariant})` : fm.motifName,
          colorHint: fm.colorVariant,
          fallbackCode: fm.motifCode,
        }
      : { src: undefined, alt: mb.motifName, fallbackCode: mb.motifId };
  });
}

interface SpkHppMotifBreakdownProps {
  motifs: readonly SpkMotifValuation[];
  model: MasterModel | undefined;
  motifMap: ReadonlyMap<string, FabricMotif>;
  currentUser: UserProfile;
}

export const SpkHppMotifBreakdown: React.FC<SpkHppMotifBreakdownProps> = ({
  motifs,
  model,
  motifMap,
  currentUser,
}) => (
  <div className="alora-surface-enter border-t border-alora-border bg-white p-3.5 sm:p-4">
    <div className="alora-odd-last-full grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:hidden">
      {motifs.map((mb) => {
        const estSell = model?.sellingPriceEstimateRp ?? 0;
        const marginRp = mb.unitHppGradeAExact > 0 ? estSell - mb.unitHppGradeAExact : 0;

        return (
          <div
            key={mb.spkMotifId}
            className="min-w-0 space-y-2 rounded-xl border border-alora-border bg-alora-linen/75 p-3.5 text-xs"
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
                    {mb.removedDefectiveRp > 0
                      ? ` (Cacat dikeluarkan ${formatRp(mb.removedDefectiveRp, currentUser)})`
                      : ''}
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
                {formatRp(mb.earnedLaborGradeARp + mb.earnedLaborGradeBRp, currentUser)}
              </div>
              <div className="font-semibold text-alora-success-ink">
                <span className="text-[#334155]">Margin A: </span>
                {mb.unitHppGradeAExact > 0 ? `${formatRp(marginRp, currentUser)}/pcs` : '-'}
              </div>
            </div>
          </div>
        );
      })}
    </div>

    <div className="hidden overflow-x-auto rounded-xl border border-alora-border bg-white lg:block">
      <table className="alora-type-table w-full border-collapse text-left tabular-nums">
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
            const marginRp = mb.unitHppGradeAExact > 0 ? estSell - mb.unitHppGradeAExact : 0;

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
                        {mb.removedDefectiveRp > 0
                          ? ` (Cacat dikeluarkan ${formatRp(mb.removedDefectiveRp, currentUser)})`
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
                  {formatRp(mb.earnedLaborGradeARp + mb.earnedLaborGradeBRp, currentUser)}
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
                  {mb.unitHppGradeAExact > 0 ? `${formatRp(marginRp, currentUser)}/pcs` : '-'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </div>
);
