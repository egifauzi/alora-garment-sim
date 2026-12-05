import React from 'react';
import { Award } from 'lucide-react';
import { EmptyState, EntityThumbnail } from '../../components/shared';
import type { UserProfile } from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';

export interface MotifRankingRow {
  key: string;
  modelCode?: string;
  modelName: string;
  modelPhotoUrl?: string;
  motifCode: string;
  motifName: string;
  motifPhotoUrl?: string;
  shippedPcs: number;
  estRevenueRp: number;
  estCogsRp: number;
}

interface BestSellerRankingCardProps {
  motifRanking: MotifRankingRow[];
  currentUser: UserProfile;
}

export const BestSellerRankingCard: React.FC<BestSellerRankingCardProps> = ({
  motifRanking,
  currentUser,
}) => {
  return (
    <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <h3 className="font-display text-sm font-bold text-[#14171A]">
          Peringkat Model &amp; Motif Kain Terlaris
        </h3>
      </div>
      {motifRanking.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EmptyState
            icon={<Award className="h-5 w-5 text-alora-navy" />}
            title="Belum Ada Peringkat Terlaris"
            description="Belum ada data motif terkirim pada rentang tanggal ini."
          />
        </div>
      ) : (
        <>
          <div className="divide-y divide-alora-border md:hidden">
            {motifRanking.map((row, index) => (
              <div key={row.key} className="space-y-2 p-4 text-xs">
                <div className="flex items-start gap-2.5">
                  <EntityThumbnail
                    src={row.modelPhotoUrl}
                    alt={row.modelName}
                    secondarySrc={row.motifPhotoUrl}
                    secondaryAlt={row.motifName}
                    fallbackCode={row.modelCode}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-alora-navy">
                        #{index + 1} • {row.modelName}
                      </span>
                      <span className="shrink-0 font-mono font-bold tabular-nums text-[#14171A]">
                        {formatQty(row.shippedPcs, 'pcs')}
                      </span>
                    </div>
                    <div className="text-[#334155]">
                      <span className="font-mono font-semibold text-[#14171A]">{row.motifCode}</span> —{' '}
                      {row.motifName}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-1.5 rounded-xl border border-alora-border bg-alora-linen p-2.5 font-mono text-[11px] tabular-nums sm:grid-cols-3 sm:gap-2">
                  <div className="flex items-center justify-between gap-2 sm:block">
                    <div className="font-sans text-[10px] text-[#334155]">Omzet</div>
                    <div>{formatRp(row.estRevenueRp, currentUser)}</div>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:block">
                    <div className="font-sans text-[10px] text-[#334155]">HPP</div>
                    <div>{formatRp(row.estCogsRp, currentUser)}</div>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:block">
                    <div className="font-sans text-[10px] text-[#334155]">Laba Kotor</div>
                    <div className="font-bold text-alora-success-ink">
                      {formatRp(row.estRevenueRp - row.estCogsRp, currentUser)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-alora-gold/40 bg-alora-navy text-[11px] font-semibold uppercase tracking-wider text-white">
                  <th className="px-4 py-2.5">Urutan</th>
                  <th className="px-4 py-2.5">Model Pakaian</th>
                  <th className="px-4 py-2.5">Kode &amp; Motif Kain</th>
                  <th className="px-4 py-2.5 text-right">Terjual</th>
                  <th className="px-4 py-2.5 text-right">Est. Omzet</th>
                  <th className="px-4 py-2.5 text-right">HPP Terkirim</th>
                  <th className="px-4 py-2.5 text-right">Est. Laba Kotor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-alora-border">
                {motifRanking.map((row, index) => (
                  <tr key={row.key} className="hover:bg-alora-linen/50">
                    <td className="px-4 py-2.5 font-mono font-bold tabular-nums text-alora-navy">
                      #{index + 1}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-[#14171A]">
                      <div className="flex items-center gap-2.5">
                        <EntityThumbnail
                          src={row.modelPhotoUrl}
                          alt={row.modelName}
                          fallbackCode={row.modelCode}
                          size="sm"
                        />
                        <span>{row.modelName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <EntityThumbnail
                          src={row.motifPhotoUrl}
                          alt={row.motifName}
                          fallbackCode={row.motifCode}
                          size="xs"
                        />
                        <span>
                          <span className="font-mono font-semibold text-[#14171A]">{row.motifCode}</span> —{' '}
                          {row.motifName}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-[#14171A]">
                      {formatQty(row.shippedPcs, 'pcs')}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#14171A]">
                      {formatRp(row.estRevenueRp, currentUser)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#334155]">
                      {formatRp(row.estCogsRp, currentUser)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-alora-success-ink">
                      {formatRp(row.estRevenueRp - row.estCogsRp, currentUser)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};
