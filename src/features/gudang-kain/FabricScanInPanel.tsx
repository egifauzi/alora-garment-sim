import React, { useMemo, useState } from 'react';
import { ArrowDownToLine, QrCode } from 'lucide-react';
import {
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  StatusBadge,
} from '../../components/shared';
import type { FabricMotif, FabricRoll } from '../../types';
import { formatDateWib, formatQty } from '../../utils/formatters';
import {
  GUDANG_LIST_PAGE_STEP,
  filterPendingOrKarantinaRolls,
  padRollNum,
} from './fabricUiHelpers';

export interface FabricScanInPanelProps {
  canWrite: boolean;
  rackTarget: string;
  rackInputRef: React.RefObject<HTMLInputElement | null>;
  pendingScanInRolls: FabricRoll[];
  motifMap: Map<string, FabricMotif>;
  onChangeRackTarget: (value: string) => void;
  onOpenScanIn: () => void;
}

export const FabricScanInPanel: React.FC<FabricScanInPanelProps> = ({
  canWrite,
  rackTarget,
  rackInputRef,
  pendingScanInRolls,
  motifMap,
  onChangeRackTarget,
  onOpenScanIn,
}) => {
  const [search, setSearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(GUDANG_LIST_PAGE_STEP);

  const handleSearchChange = (next: string) => {
    setSearch(next);
    setVisibleLimit(GUDANG_LIST_PAGE_STEP);
  };

  const filteredRolls = useMemo(
    () => filterPendingOrKarantinaRolls(pendingScanInRolls, motifMap, search),
    [pendingScanInRolls, motifMap, search],
  );
  const visibleRolls = useMemo(
    () => filteredRolls.slice(0, visibleLimit),
    [filteredRolls, visibleLimit],
  );

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex items-center justify-between border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <div className="flex items-center gap-2">
          <ArrowDownToLine className="h-4 w-4 text-alora-navy" />
          <h3 className="alora-type-subheading">
            {canWrite ? 'Scan Masuk Roll ke Rak' : 'Antrean Roll Menunggu Scan Masuk'}
          </h3>
        </div>
        <StatusBadge
          label={`${pendingScanInRolls.length} Menunggu`}
          tone={pendingScanInRolls.length > 0 ? 'warning' : 'neutral'}
        />
      </div>

      <div className="flex-1 space-y-4 p-5">
        {canWrite ? (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                Lokasi Rak Tujuan
              </label>
              <input
                ref={rackInputRef}
                type="text"
                value={rackTarget}
                onChange={(e) => onChangeRackTarget(e.target.value.toUpperCase())}
                placeholder="Contoh: RAK-A1"
                className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs uppercase text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60"
              />
            </div>
            <button
              type="button"
              onClick={onOpenScanIn}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              <QrCode className="h-4 w-4 text-alora-gold" />
              <span>Scan Masuk ke Rak</span>
            </button>
          </div>
        ) : null}

        <div className="overflow-hidden rounded-xl border border-alora-border bg-white">
          <ListSearchBar
            compact
            value={search}
            onChange={handleSearchChange}
            placeholder="Cari kode QR roll, motif, atau warna..."
            ariaLabel="Cari roll menunggu scan masuk"
            shownCount={filteredRolls.length}
            totalCount={pendingScanInRolls.length}
            unitLabel="Roll"
          />

          <div className="max-h-64 divide-y divide-alora-border overflow-y-auto md:max-h-80">
            {pendingScanInRolls.length === 0 ? (
              <div className="bg-alora-linen/60 px-4 py-7 text-center text-xs text-[#334155]">
                Seluruh roll kain sudah tersimpan di rak gudang.
              </div>
            ) : visibleRolls.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-alora-muted">
                Tidak ada roll menunggu scan masuk yang cocok dengan pencarian.
              </div>
            ) : (
              visibleRolls.map((roll) => {
                const motif = motifMap.get(roll.motifId);
                return (
                  <div
                    key={roll.id}
                    className="flex items-center justify-between gap-3 p-3.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <EntityThumbnail
                        src={motif?.photoUrl}
                        alt={motif?.motifName ?? roll.motifId}
                        fallbackCode={motif?.motifCode}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-[#14171A]">
                          <span className="font-mono">{roll.qrCode}</span>{' '}
                          <span className="tabular-nums text-alora-navy">
                            ({padRollNum(roll.rollNumber)})
                          </span>
                        </div>
                        <div className="mt-0.5 font-medium text-[#14171A]">
                          {motif?.motifName ?? roll.motifId} • {motif?.colorVariant}
                        </div>
                        <div className="text-xs tabular-nums text-[#334155]">
                          Terima {formatDateWib(roll.receivedAt, true)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right text-sm font-bold tabular-nums text-alora-navy">
                      {formatQty(roll.yardInitial, 'Yd')}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <ListLoadMoreBar
            compact
            shownCount={visibleRolls.length}
            totalCount={filteredRolls.length}
            step={GUDANG_LIST_PAGE_STEP}
            unitLabel="Roll"
            onLoadMore={() => setVisibleLimit((prev) => prev + GUDANG_LIST_PAGE_STEP)}
          />
        </div>
      </div>
    </div>
  );
};
