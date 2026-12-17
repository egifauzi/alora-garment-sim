import React, { useEffect, useMemo, useReducer, useRef } from 'react';
import type { FabricMotif, FabricRoll } from '../../types';
import { formatQty } from '../../utils/formatters';
import {
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  StatusBadge,
} from '../../components/shared';
import { resolveActualFabricRollLocation } from '../../domain/actualLocationResolver';
import {
  PRODUKSI_LIST_PAGE_STEP,
  createProduksiListState,
  matchesProduksiSearch,
  reduceProduksiListState,
} from './produksiListHelpers';

export interface CuttingSpkRollsCardProps {
  canWrite: boolean;
  spkId?: string;
  spkRolls: FabricRoll[];
  fabricMotifs: FabricMotif[];
  initialQuery?: string;
  onSelectRejectRoll: (roll: FabricRoll) => void;
}

function getRollStatusText(r: FabricRoll): string {
  if (
    r.status === 'karantina_retur' ||
    r.status === 'dikirim_ke_supplier' ||
    r.status === 'selesai_retur'
  ) {
    return 'Di Rak Retur';
  }
  if (r.status === 'menunggu_kembali_rak') {
    return 'Menunggu Diterima Kembali di Rak';
  }
  if (r.status === 'ditahan_meja_gelar') {
    return 'Ditahan di Ruang Produksi';
  }
  if (r.status === 'issued_to_cutting') {
    return 'Kain Oke (Meja Gelar)';
  }
  return 'Kain Oke (Tergelar)';
}

export function shouldResetCuttingRollsOnSpkChange(
  prevSpkId?: string,
  nextSpkId?: string,
): boolean {
  return prevSpkId !== nextSpkId;
}

export const CuttingSpkRollsCard: React.FC<CuttingSpkRollsCardProps> = ({
  canWrite,
  spkId,
  spkRolls,
  fabricMotifs,
  initialQuery = '',
  onSelectRejectRoll,
}) => {
  const [listState, dispatchList] = useReducer(
    reduceProduksiListState,
    initialQuery,
    createProduksiListState,
  );

  const prevSpkIdRef = useRef(spkId);
  useEffect(() => {
    if (shouldResetCuttingRollsOnSpkChange(prevSpkIdRef.current, spkId)) {
      prevSpkIdRef.current = spkId;
      dispatchList({ type: 'reset' });
    }
  }, [spkId]);

  const filteredRolls = useMemo(
    () =>
      spkRolls.filter((r) => {
        const mtf = fabricMotifs.find((m) => m.id === r.motifId);
        const loc = resolveActualFabricRollLocation(r);
        return matchesProduksiSearch(listState.query, [
          r.qrCode,
          `#R${r.rollNumber}`,
          mtf?.motifCode,
          mtf?.motifName,
          mtf?.colorVariant,
          r.rackLocation,
          loc.currentLocation,
          loc.historyLabel,
          r.defectReason,
          r.returnToRackReason,
          getRollStatusText(r),
          r.status,
        ]);
      }),
    [spkRolls, fabricMotifs, listState.query],
  );

  const visibleRolls = useMemo(
    () => filteredRolls.slice(0, listState.visibleLimit),
    [filteredRolls, listState.visibleLimit],
  );

  return (
    <>
      <ListSearchBar
        value={listState.query}
        onChange={(query) => dispatchList({ type: 'query', query })}
        placeholder="Cari QR roll, kode/nama motif, warna, atau status..."
        ariaLabel="Cari roll kain SPK"
        shownCount={filteredRolls.length}
        totalCount={spkRolls.length}
        unitLabel="Roll"
      />

      {spkRolls.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada roll kain yang di-Scan-Out Gudang untuk SPK ini."
            description="Lakukan Scan Keluar roll kain dari Gudang Kain menuju SPK terpilih."
          />
        </div>
      ) : filteredRolls.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Tidak ada roll kain yang cocok dengan pencarian."
            description="Ubah atau bersihkan kata kunci pencarian roll pada SPK ini."
          />
        </div>
      ) : (
        <>
          <div className="max-h-64 overflow-y-auto lg:max-h-80 lg:overflow-x-auto">
            <div className="grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
              {visibleRolls.map((r) => {
                const mtf = fabricMotifs.find((m) => m.id === r.motifId);
                const loc = resolveActualFabricRollLocation(r);
                const canFlag =
                  r.status === 'issued_to_cutting' || r.status === 'consumed_in_spk';
                const isRetur =
                  r.status === 'karantina_retur' ||
                  r.status === 'dikirim_ke_supplier' ||
                  r.status === 'selesai_retur';

                return (
                  <div key={r.id} className="flex min-w-0 items-center justify-between gap-3 p-4 text-xs md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <EntityThumbnail
                        src={mtf?.photoUrl}
                        alt={mtf?.motifName ?? r.motifId}
                        fallbackCode={mtf?.motifCode}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-[#14171A]">{r.qrCode}</span>
                          <span className="text-xs tabular-nums text-[#334155]">
                            #R{r.rollNumber}
                            {loc.historyLabel ? ` • ${loc.historyLabel}` : ''}
                          </span>
                        </div>
                        <div className="mt-0.5 font-medium text-[#14171A]">
                          {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : r.motifId}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs tabular-nums text-[#334155]">
                          <span>
                            Pakai:{' '}
                            <strong className="text-[#14171A]">
                              {formatQty(r.yardUsedInSpk, 'yd')}
                            </strong>
                          </span>
                          {r.yardReturned > 0 && (
                            <span className="font-bold text-alora-danger">
                              Retur: {formatQty(r.yardReturned, 'yd')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      {isRetur ? (
                        <StatusBadge label="Di Rak Retur" tone="danger" />
                      ) : r.status === 'menunggu_kembali_rak' ? (
                        <StatusBadge label="Menunggu Diterima Kembali di Rak" tone="warning" />
                      ) : r.status === 'ditahan_meja_gelar' ? (
                        <StatusBadge label="Ditahan di Ruang Produksi" tone="gold" />
                      ) : (
                        <StatusBadge label="Kain Oke" tone="success" />
                      )}
                      {r.returnToRackReason &&
                      (r.status === 'menunggu_kembali_rak' || r.status === 'ditahan_meja_gelar') ? (
                        <div className="max-w-44 text-right text-xs text-[#526071]">
                          {r.returnToRackReason}
                        </div>
                      ) : null}
                      {canWrite && canFlag && (
                        <button
                          type="button"
                          onClick={() => onSelectRejectRoll(r)}
                          className="min-h-11 sm:min-h-10 rounded-xl border border-alora-danger-border bg-white px-3 py-1.5 text-xs font-semibold text-alora-danger"
                        >
                          Retur Cacat
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden lg:block">
              <table className="w-full border-collapse text-left alora-type-table">
                <thead className="sticky top-0 z-10 bg-alora-navy">
                  <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                    <th className="px-4 py-2.5">QR Roll</th>
                    <th className="px-4 py-2.5">Motif Kain</th>
                    <th className="px-4 py-2.5 text-right">Awal</th>
                    <th className="px-4 py-2.5 text-right">Terpakai SPK</th>
                    <th className="px-4 py-2.5 text-right">Diretur</th>
                    <th className="px-4 py-2.5">Status</th>
                    {canWrite && <th className="px-4 py-2.5 text-right">Sortir</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-alora-border">
                  {visibleRolls.map((r) => {
                    const mtf = fabricMotifs.find((m) => m.id === r.motifId);
                    const loc = resolveActualFabricRollLocation(r);
                    const canFlag =
                      r.status === 'issued_to_cutting' || r.status === 'consumed_in_spk';
                    const isRetur =
                      r.status === 'karantina_retur' ||
                      r.status === 'dikirim_ke_supplier' ||
                      r.status === 'selesai_retur';
                    return (
                      <tr key={r.id} className="hover:bg-alora-linen">
                        <td className="px-4 py-2.5 tabular-nums text-[#14171A]">
                          <span className="font-mono text-xs font-semibold">{r.qrCode}</span>{' '}
                          <span className="text-xs text-[#526071]">#R{r.rollNumber}</span>
                          {loc.historyLabel ? (
                            <div className="text-xs text-[#526071]">{loc.historyLabel}</div>
                          ) : null}
                        </td>
                        <td className="px-4 py-2.5 text-[#14171A]">
                          <div className="flex items-center gap-2.5">
                            <EntityThumbnail
                              src={mtf?.photoUrl}
                              alt={mtf?.motifName ?? r.motifId}
                              fallbackCode={mtf?.motifCode}
                              size="sm"
                            />
                            <span>
                              {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : r.motifId}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[#334155]">
                          {formatQty(r.yardInitial, 'yd')}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#14171A]">
                          {formatQty(r.yardUsedInSpk, 'yd')}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {r.yardReturned > 0 ? (
                            <span className="font-bold text-alora-danger">
                              {formatQty(r.yardReturned, 'yd')}
                            </span>
                          ) : (
                            <span className="text-[#526071]">0 yd</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          {isRetur ? (
                            <div>
                              <StatusBadge label="Di Rak Retur" tone="danger" />
                              {r.defectReason && (
                                <div className="mt-0.5 text-xs text-alora-danger">
                                  {r.defectReason}
                                </div>
                              )}
                            </div>
                          ) : r.status === 'menunggu_kembali_rak' ? (
                            <div>
                              <StatusBadge label="Menunggu Diterima Kembali di Rak" tone="warning" />
                              {r.returnToRackReason && (
                                <div className="mt-0.5 text-xs text-[#526071]">
                                  {r.returnToRackReason}
                                </div>
                              )}
                            </div>
                          ) : r.status === 'ditahan_meja_gelar' ? (
                            <div>
                              <StatusBadge label="Ditahan di Ruang Produksi" tone="gold" />
                              {r.returnToRackReason && (
                                <div className="mt-0.5 text-xs text-[#526071]">
                                  {r.returnToRackReason}
                                </div>
                              )}
                            </div>
                          ) : r.status === 'issued_to_cutting' ? (
                            <StatusBadge label="Kain Oke (Meja Gelar)" tone="warning" />
                          ) : (
                            <StatusBadge label="Kain Oke (Tergelar)" tone="success" />
                          )}
                        </td>
                        {canWrite && (
                          <td className="px-4 py-2.5 text-right">
                            {canFlag ? (
                              <button
                                type="button"
                                onClick={() => onSelectRejectRoll(r)}
                                className="rounded-lg border border-alora-danger-border bg-white px-2.5 py-1 text-xs font-semibold text-alora-danger hover:bg-alora-danger-soft"
                              >
                                Retur Cacat
                              </button>
                            ) : (
                              <span className="text-xs text-[#526071]">Terkunci</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <ListLoadMoreBar
            shownCount={visibleRolls.length}
            totalCount={filteredRolls.length}
            step={PRODUKSI_LIST_PAGE_STEP}
            unitLabel="Roll"
            onLoadMore={() => dispatchList({ type: 'load_more' })}
          />
        </>
      )}
    </>
  );
};
