import React from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import type {
  FabricMotif,
  MasterModel,
  ProductionSpk,
  SpkMotifItem,
  Worker,
} from '../../types';
import {
  formatSizeCountsCompact,
  GARMENT_SIZE_ORDER,
  type OpenReworkQueueItem,
} from '../../domain/qcSizeAndReworkEngine';
import {
  buildSpkMotifSwatchStack,
  EntityThumbnail,
  OverflowMarqueeText,
  StatusBadge,
} from '../../components/shared';
import { formatDateTimePartsWib } from '../../utils/formatters';
import { formatGarmentSizeDisplay } from '../../utils/sizeBreakdownFormatters';

export interface QcReworkQueueCardProps {
  canWrite: boolean;
  openReworkItems: OpenReworkQueueItem[];
  activeReworkAssignmentId?: string | null;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  workers: Worker[];
  onInspectRework: (item: OpenReworkQueueItem) => void;
}

export const QcReworkQueueCard: React.FC<QcReworkQueueCardProps> = ({
  canWrite,
  openReworkItems,
  activeReworkAssignmentId,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  workers,
  onInspectRework,
}) => {
  const totalOpenReworkPcs = openReworkItems.reduce((sum, item) => sum + item.openReworkPcs, 0);

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <RotateCcw className="h-4 w-4 shrink-0 text-alora-warning" aria-hidden="true" />
          <div>
            <h2 className="alora-type-subheading">
              Antrean Rework (Kembali ke Penjahit)
            </h2>
            <p className="alora-type-caption">
              Baju dikembalikan fisik ke penjahit untuk diperbaiki lalu diperiksa ulang di Final QC.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge
            label={totalOpenReworkPcs > 0 ? `${totalOpenReworkPcs} Pcs Rework` : '0 Pcs Rework'}
            tone={totalOpenReworkPcs > 0 ? 'warning' : 'success'}
          />
          {openReworkItems.length > 0 ? (
            <StatusBadge label={`${openReworkItems.length} Garapan`} tone="neutral" size="sm" />
          ) : null}
        </div>
      </div>

      {openReworkItems.length === 0 ? (
        <div className="flex items-center gap-2 px-4 py-3 text-xs text-[#334155] sm:px-5">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-alora-success" aria-hidden="true" />
          <span>Tidak ada baju yang sedang menunggu pemeriksaan ulang Rework.</span>
        </div>
      ) : (
        <div className="alora-odd-last-full alora-odd-last-full-lg-3 grid grid-cols-1 gap-2.5 p-3.5 sm:grid-cols-2 sm:p-4 lg:grid-cols-3">
          {openReworkItems.map((item) => {
            const spk = spks.find((s) => s.id === item.spkId);
            const mdl = spk ? models.find((m) => m.id === spk.modelId) : undefined;
            const sm = spkMotifs.find((m) => m.id === item.spkMotifId);
            const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
            const wrk = workers.find((w) => w.id === item.workerId);
            const isActive = activeReworkAssignmentId === item.sewingAssignmentId;
            const sizeCompact = formatSizeCountsCompact(item.openReworkBySize);
            const sizeEntries = GARMENT_SIZE_ORDER.filter(
              (sz) => (item.openReworkBySize[sz] ?? 0) > 0,
            );
            const ts = formatDateTimePartsWib(item.latestInspectedAt);
            const swatches = spk
              ? buildSpkMotifSwatchStack({
                  spkId: spk.id,
                  spkMotifs,
                  fabricMotifs,
                  activeSpkMotifId: item.spkMotifId,
                })
              : undefined;

            return (
              <div
                key={item.sewingAssignmentId}
                className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 text-xs transition-colors ${
                  isActive
                    ? 'border-alora-warning bg-alora-warning-soft/50 ring-1 ring-alora-warning'
                    : 'border-alora-border bg-alora-linen/50'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <EntityThumbnail
                        src={mdl?.samplePhotoUrl ?? mtf?.photoUrl}
                        fallbackSrc={mtf?.photoUrl}
                        secondaryItems={mdl ? swatches : undefined}
                        alt={mdl?.modelName ?? spk?.spkCode ?? item.spkId}
                        fallbackCode={mdl?.modelCode ?? mtf?.motifCode}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <OverflowMarqueeText
                          text={`${spk?.spkCode ?? item.spkId}${mdl?.modelName ? ` • ${mdl.modelName}` : ''}`}
                          className="font-semibold text-[#14171A]"
                        >
                          <span className="font-bold tracking-[0.02em] tabular-nums text-alora-navy">
                            {spk?.spkCode ?? item.spkId}
                          </span>
                          {mdl?.modelName ? ` • ${mdl.modelName}` : ''}
                        </OverflowMarqueeText>
                        <OverflowMarqueeText
                          text={mtf ? `${mtf.motifName} (${mtf.colorVariant})` : item.spkMotifId}
                          className="text-[#334155]"
                        />
                      </div>
                    </div>
                    <StatusBadge
                      label={`${item.openReworkPcs} Pcs`}
                      tone="warning"
                      size="sm"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-[#334155]">
                    <span className="font-semibold text-[#14171A]">
                      {wrk?.fullName ?? item.workerId}
                    </span>
                    <span className="tabular-nums text-[#526071]">
                      {ts.date} • {ts.time}
                    </span>
                  </div>

                  {sizeEntries.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1" aria-label={`Ukuran rework: ${sizeCompact}`}>
                      {sizeEntries.map((sz) => (
                        <span
                          key={sz}
                          className="inline-flex items-center rounded-md border border-alora-warning-border bg-white px-2 py-0.5 text-xs font-bold tabular-nums text-alora-warning-ink"
                        >
                          {formatGarmentSizeDisplay(sz)}: {item.openReworkBySize[sz]}
                        </span>
                      ))}
                    </div>
                  ) : sizeCompact ? (
                    <div className="text-xs font-semibold tabular-nums text-alora-warning-ink">
                      {sizeCompact}
                    </div>
                  ) : null}

                  {item.latestNotes ? (
                    <p className="break-words text-xs text-[#334155]">
                      Catatan: {item.latestNotes}
                    </p>
                  ) : null}
                </div>

                {canWrite ? (
                  <button
                    type="button"
                    onClick={() => onInspectRework(item)}
                    className={`inline-flex min-h-11 sm:min-h-10 w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                      isActive
                        ? 'border border-alora-navy bg-white text-alora-navy hover:bg-alora-linen'
                        : 'bg-alora-navy text-white hover:bg-alora-navy-light'
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{isActive ? 'Sedang Diperiksa di Form QC' : 'Periksa Hasil Rework'}</span>
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
