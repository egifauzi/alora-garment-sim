import React from 'react';
import { PackageSearch, QrCode } from 'lucide-react';
import { EntityThumbnail, StatusBadge } from '../../components/shared';
import type { FabricMotif, FabricRoll, ProductionSpk } from '../../types';
import { formatDateWib, formatQty } from '../../utils/formatters';
import { padRollNum } from './fabricUiHelpers';

interface FabricReturPickupBannerProps {
  rolls: readonly FabricRoll[];
  motifMap: ReadonlyMap<string, FabricMotif>;
  spkMap: ReadonlyMap<string, ProductionSpk>;
  canWrite: boolean;
  defaultRackCode: string;
  onScanTerima: () => void;
}

/** Daftar roll cacat yang masih di Ruang Produksi dan perlu dijemput ke Rak Retur. */
export const FabricReturPickupBanner: React.FC<FabricReturPickupBannerProps> = ({
  rolls, motifMap, spkMap, canWrite, defaultRackCode, onScanTerima,
}) => {
  if (rolls.length === 0) return null;
  const totalYards = rolls.reduce((sum, r) => sum + r.yardReturned, 0);

  return (
    <section
      aria-label="Roll cacat menunggu dijemput"
      className="overflow-hidden rounded-2xl border border-alora-border border-l-[3px] border-l-alora-danger bg-white shadow-2xs"
    >
      <div className="flex flex-col gap-3 border-b border-alora-border bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex min-w-0 items-start gap-2.5">
          <PackageSearch className="mt-0.5 h-5 w-5 shrink-0 text-alora-danger" aria-hidden="true" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="alora-type-subheading text-alora-danger-ink">
                Roll Cacat Menunggu Dijemput ({rolls.length} Roll)
              </h3>
              <StatusBadge label={formatQty(totalYards, 'Yd')} tone="danger" size="sm" />
            </div>
            <p className="alora-type-caption mt-0.5">
              Roll ini masih di Ruang Produksi. Jemput ke Rak Retur lalu Scan Terima agar bisa dibuatkan Surat Jalan Retur.
            </p>
          </div>
        </div>
        {canWrite ? (
          <button
            type="button"
            onClick={onScanTerima}
            className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-danger px-4 py-2 text-xs font-semibold text-white hover:bg-alora-danger-hover sm:w-auto sm:min-h-10"
          >
            <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Scan Terima ke Rak Retur</span>
          </button>
        ) : null}
      </div>

      {canWrite ? (
        <p className="border-b border-alora-border bg-alora-linen px-3.5 py-2 text-xs text-[#334155] sm:px-4">
          Rak tujuan bawaan: <span className="alora-code-mono font-semibold text-alora-navy">{defaultRackCode}</span>
        </p>
      ) : null}

      <ul className="max-h-72 divide-y divide-alora-border overflow-y-auto">
        {rolls.map((roll) => {
          const motif = motifMap.get(roll.motifId);
          const spk = roll.spkId ? spkMap.get(roll.spkId) : undefined;
          return (
            <li key={roll.id} className="flex items-start justify-between gap-3 p-3.5 text-xs sm:px-4">
              <div className="flex min-w-0 items-start gap-2.5">
                <EntityThumbnail src={motif?.photoUrl} alt={motif?.motifName ?? roll.motifId} fallbackCode={motif?.motifCode} size="sm" />
                <div className="min-w-0">
                  <div className="font-bold text-[#14171A]">
                    <span className="alora-code-mono">{roll.qrCode}</span>{' '}
                    <span className="tabular-nums text-alora-navy">({padRollNum(roll.rollNumber)})</span>
                  </div>
                  <div className="mt-0.5 break-words font-medium text-[#14171A]">
                    {motif?.motifName ?? roll.motifId}{motif?.colorVariant ? ` • ${motif.colorVariant}` : ''}
                  </div>
                  <div className="mt-0.5 break-words text-alora-danger-ink">
                    {roll.defectReason || 'Roll cacat dari meja gelar'}
                  </div>
                  <div className="mt-0.5 tabular-nums text-[#526071]">
                    {spk ? `${spk.spkCode} • ` : ''}
                    {roll.returnedAt ? formatDateWib(roll.returnedAt, true) : 'Waktu belum tercatat'}
                  </div>
                </div>
              </div>
              <div className="shrink-0 text-right text-sm font-bold tabular-nums text-alora-danger-ink">
                {formatQty(roll.yardReturned, 'Yd')}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
