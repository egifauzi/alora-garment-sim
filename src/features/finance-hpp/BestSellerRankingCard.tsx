import React, { useMemo, useState } from 'react';
import { Award } from 'lucide-react';
import {
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  useFilterScopedLimit,
} from '../../components/shared';
import type { UserProfile } from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';

export const BEST_SELLER_PAGE_STEP = 25;

export interface MotifRankingRow {
  key: string;
  modelCode?: string;
  modelName: string;
  category?: string;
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
  initialSearch?: string;
}

export const BestSellerRankingCard: React.FC<BestSellerRankingCardProps> = ({
  motifRanking,
  currentUser,
  initialSearch = '',
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [visibleLimit, handleLoadMore] = useFilterScopedLimit(
    search,
    BEST_SELLER_PAGE_STEP,
  );

  const rankedRows = useMemo(
    () => motifRanking.map((row, index) => ({ row, rank: index + 1 })),
    [motifRanking],
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rankedRows;
    return rankedRows.filter(({ row }) =>
      Boolean(
        row.modelCode?.toLowerCase().includes(q) ||
          row.modelName.toLowerCase().includes(q) ||
          row.category?.toLowerCase().includes(q) ||
          row.motifCode.toLowerCase().includes(q) ||
          row.motifName.toLowerCase().includes(q),
      ),
    );
  }, [rankedRows, search]);

  const visibleRows = useMemo(
    () => filteredRows.slice(0, visibleLimit),
    [filteredRows, visibleLimit],
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <h3 className="alora-type-subheading">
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
          <ListSearchBar
            value={search}
            onChange={setSearch}
            placeholder="Cari kode model, nama model, kategori, atau motif..."
            ariaLabel="Cari peringkat model dan motif terlaris"
            shownCount={filteredRows.length}
            totalCount={motifRanking.length}
            unitLabel="peringkat"
          />

          {filteredRows.length === 0 ? (
            <div className="p-4 sm:p-5">
              <EmptyState
                title="Tidak ada model atau motif sesuai pencarian."
                description="Ubah atau bersihkan kata kunci pencarian peringkat terlaris."
              />
            </div>
          ) : (
            <>
              <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
                <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
                  {visibleRows.map(({ row, rank }) => (
                    <div key={row.key} className="min-w-0 space-y-2 p-4 text-xs md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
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
                            <span className="font-bold tabular-nums text-alora-navy">
                              #{rank} • {row.modelName}
                            </span>
                            <span className="shrink-0 font-bold tabular-nums text-[#14171A]">
                              {formatQty(row.shippedPcs, 'pcs')}
                            </span>
                          </div>
                          <div className="text-[#334155]">
                            {row.modelCode ? `${row.modelCode} • ` : ''}
                            {row.category ? `${row.category} • ` : ''}
                            <span className="font-mono font-semibold text-[#14171A]">{row.motifCode}</span> —{' '}
                            {row.motifName}
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-1.5 rounded-xl border border-alora-border bg-alora-linen p-2.5 text-xs tabular-nums sm:grid-cols-3 sm:gap-2 md:grid-cols-1 md:gap-1.5">
                        <div className="flex items-center justify-between gap-2 sm:block md:flex">
                          <div className="text-xs text-[#334155]">Omzet</div>
                          <div>{formatRp(row.estRevenueRp, currentUser)}</div>
                        </div>
                        <div className="flex items-center justify-between gap-2 sm:block md:flex">
                          <div className="text-xs text-[#334155]">HPP</div>
                          <div>{formatRp(row.estCogsRp, currentUser)}</div>
                        </div>
                        <div className="flex items-center justify-between gap-2 sm:block md:flex">
                          <div className="text-xs text-[#334155]">Laba Kotor</div>
                          <div className="font-bold text-alora-success-ink">
                            {formatRp(row.estRevenueRp - row.estCogsRp, currentUser)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden lg:block">
                  <table className="w-full border-collapse text-left alora-type-table tabular-nums">
                    <thead className="sticky top-0 z-10 bg-alora-navy">
                      <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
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
                      {visibleRows.map(({ row, rank }) => (
                        <tr key={row.key} className="hover:bg-alora-linen">
                          <td className="px-4 py-2.5 font-bold tabular-nums text-alora-navy">
                            #{rank}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-[#14171A]">
                            <div className="flex items-center gap-2.5">
                              <EntityThumbnail
                                src={row.modelPhotoUrl}
                                alt={row.modelName}
                                fallbackCode={row.modelCode}
                                size="sm"
                              />
                              <div>
                                <div>{row.modelName}</div>
                                {(row.modelCode || row.category) ? (
                                  <div className="text-xs font-normal tabular-nums text-[#334155]">
                                    {[row.modelCode, row.category].filter(Boolean).join(' • ')}
                                  </div>
                                ) : null}
                              </div>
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
                          <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[#14171A]">
                            {formatQty(row.shippedPcs, 'pcs')}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-[#14171A]">
                            {formatRp(row.estRevenueRp, currentUser)}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-[#334155]">
                            {formatRp(row.estCogsRp, currentUser)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold tabular-nums text-alora-success-ink">
                            {formatRp(row.estRevenueRp - row.estCogsRp, currentUser)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <ListLoadMoreBar
                shownCount={visibleRows.length}
                totalCount={filteredRows.length}
                step={BEST_SELLER_PAGE_STEP}
                unitLabel="peringkat"
                onLoadMore={handleLoadMore}
              />
            </>
          )}
        </>
      )}
    </section>
  );
};
