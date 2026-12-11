import React from 'react';
import { EntityThumbnail, MotifSwatchStrip, StatusBadge, buildSpkMotifSwatchStack } from '../../components/shared';
import type {
  FabricMotif,
  FabricRoll,
  MasterModel,
  ProductionSpk,
  SpkMotifItem,
} from '../../types';
import {
  countIssuedRollsForSpkMotif,
  evaluateSpkMotifScanStatus,
} from './spkScanOutHelper';

export interface FabricSpkMotifListProps {
  selectedSpk: ProductionSpk;
  selectedModel?: MasterModel;
  selectedSpkMotifRows: SpkMotifItem[];
  fabricRolls: FabricRoll[];
  motifMap: Map<string, FabricMotif>;
}

export const FabricSpkMotifList: React.FC<FabricSpkMotifListProps> = ({
  selectedSpk,
  selectedModel,
  selectedSpkMotifRows,
  fabricRolls,
  motifMap,
}) => {
  const spkSwatches = buildSpkMotifSwatchStack({
    spkId: selectedSpk.id,
    spkMotifs: selectedSpkMotifRows,
    fabricMotifs: Array.from(motifMap.values()),
  });

  return (
    <div className="divide-y divide-alora-border rounded-xl border border-alora-border">
      {selectedModel ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5 bg-alora-linen px-3.5 py-2.5 text-xs">
          <div className="flex min-w-0 items-center gap-2.5">
            <EntityThumbnail
              src={selectedModel.samplePhotoUrl}
              alt={selectedModel.modelName}
              fallbackCode={selectedModel.modelCode}
              size="sm"
            />
            <div className="min-w-0">
              <div className="break-words leading-snug font-semibold text-[#14171A]">
                {selectedModel.modelName}
              </div>
              <div className="text-xs text-[#334155]">
                <span className="font-mono">{selectedSpk.spkCode}</span> • <span className="font-mono">{selectedModel.modelCode}</span>
              </div>
            </div>
          </div>
          <MotifSwatchStrip
            items={spkSwatches}
            label={`${spkSwatches.length} Motif`}
            className="text-[0.6875rem] font-semibold text-alora-navy"
          />
        </div>
      ) : null}

      {selectedSpkMotifRows.map((sm) => {
        const motif = motifMap.get(sm.motifId);
        const issuedCount = countIssuedRollsForSpkMotif(fabricRolls, selectedSpk.id, sm.motifId);
        const readyRolls = fabricRolls.filter(
          (r) => r.motifId === sm.motifId && r.status === 'in_stock'
        );
        const floorReadyRolls = fabricRolls.filter(
          (r) =>
            r.motifId === sm.motifId &&
            (r.status === 'menunggu_kembali_rak' || r.status === 'ditahan_meja_gelar')
        );
        const status = evaluateSpkMotifScanStatus({
          issuedCount,
          targetRolls: sm.targetRolls,
          readyRackCount: readyRolls.length + floorReadyRolls.length,
        });

        return (
          <div key={sm.id} className="space-y-2 p-3.5 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <EntityThumbnail
                  src={motif?.photoUrl}
                  alt={motif?.motifName ?? sm.motifId}
                  fallbackCode={motif?.motifCode}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="break-words leading-snug font-semibold text-[#14171A]">
                    {motif?.motifName ?? sm.motifId} ({motif?.colorVariant})
                  </div>
                  <div className="font-mono text-xs text-[#334155]">
                    {motif?.motifCode}
                  </div>
                </div>
              </div>
              <div className="text-right text-xs font-bold tabular-nums text-alora-navy">
                Keluar {issuedCount} / Target {sm.targetRolls} Roll
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge label={status.label} tone={status.tone} />
              <span className="text-xs tabular-nums text-alora-muted">
                {status.rackNote}
              </span>
            </div>

            {status.rackShortageWarning ? (
              <div className="rounded-lg border border-alora-warning-border bg-alora-warning-soft px-2.5 py-1 text-xs font-medium text-alora-warning-ink">
                {status.rackShortageWarning}
              </div>
            ) : null}

            {readyRolls.length > 0 || floorReadyRolls.length > 0 ? (
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                {readyRolls.map((r) => (
                  <span
                    key={r.id}
                    className="rounded-lg border border-alora-border bg-alora-linen px-2 py-1 text-xs font-medium tabular-nums text-[#14171A]"
                  >
                    <span className="font-mono">{r.qrCode}</span> • <span className="font-mono">{r.rackLocation}</span> ({r.yardInitial} Yd)
                  </span>
                ))}
                {floorReadyRolls.map((r) => (
                  <span
                    key={r.id}
                    className="rounded-lg border border-alora-warning-border bg-alora-warning-soft px-2 py-1 text-xs font-medium tabular-nums text-alora-warning-ink"
                  >
                    {r.qrCode} • Di Ruang Produksi — Siap Scan Ulang ({r.yardInitial} Yd)
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};
