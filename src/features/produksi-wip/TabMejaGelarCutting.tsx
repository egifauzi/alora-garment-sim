import React, { useEffect, useMemo, useState } from 'react';
import { QrCode } from 'lucide-react';
import type {
  ActionResult,
  FabricMotif,
  FabricRoll,
  MasterModel,
  ProductionSpk,
  RemnantPermakStock,
  SizeCutBreakdown,
  SpkMotifItem,
  UserProfile,
  WasteLog,
} from '../../types';
import {
  AloraSelect,
  EntityThumbnail,
  StatusBadge,
  type AloraSelectOption,
} from '../../components/shared';
import { CuttingMatrixCard } from './CuttingMatrixCard';
import { CuttingRejectModal } from './CuttingRejectModal';
import { CuttingSpkRollsCard } from './CuttingSpkRollsCard';
import { PermakStockCard } from './PermakStockCard';
import { WasteMajunCard } from './WasteMajunCard';
import { buildSpkThumbnailOptions } from './produksiListHelpers';

export interface TabMejaGelarCuttingProps {
  canWrite: boolean;
  currentUser: UserProfile | null;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  remnantPermakStocks: RemnantPermakStock[];
  wasteLogs: WasteLog[];
  initialRollQuery?: string;
  onFlagDefectiveRoll: (params: {
    qrCode: string;
    yardReturned: number;
    defectReason: string;
  }) => ActionResult<FabricRoll>;
  onSaveCuttingBreakdown: (params: {
    spkMotifId: string;
    sizeCutBreakdown: SizeCutBreakdown;
    permakMetersAdded?: number;
  }) => ActionResult;
  onLogPermakManual: (params: {
    motifId: string;
    meters: number;
    spkId?: string;
    notes?: string;
  }) => ActionResult;
  onLogWasteMajun: (params: {
    weightKg: number;
    spkId?: string;
    buyerNotes?: string;
  }) => ActionResult<WasteLog>;
  onMarkWasteSold: (params: {
    wasteId: string;
    soldDate: string;
    soldAmountRp: number;
    buyerNotes?: string;
  }) => ActionResult;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
}

export const TabMejaGelarCutting: React.FC<TabMejaGelarCuttingProps> = ({
  canWrite,
  currentUser,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  fabricRolls,
  remnantPermakStocks,
  wasteLogs,
  initialRollQuery,
  onFlagDefectiveRoll,
  onSaveCuttingBreakdown,
  onLogPermakManual,
  onLogWasteMajun,
  onMarkWasteSold,
  onFeedback,
}) => {
  const [selectedSpkId, setSelectedSpkId] = useState<string>(spks[0]?.id ?? '');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [selectedRejectRoll, setSelectedRejectRoll] = useState<FabricRoll | null>(null);

  useEffect(() => {
    if (!spks.some((s) => s.id === selectedSpkId)) {
      setSelectedSpkId(spks[0]?.id ?? '');
    }
  }, [spks, selectedSpkId]);

  useEffect(() => {
    if (selectedRejectRoll && !fabricRolls.some((r) => r.id === selectedRejectRoll.id)) {
      setSelectedRejectRoll(null);
    }
  }, [fabricRolls, selectedRejectRoll]);

  const activeSpk = useMemo(
    () => spks.find((s) => s.id === selectedSpkId) ?? spks[0],
    [spks, selectedSpkId],
  );
  const motifsInSpk = useMemo(
    () => (activeSpk ? spkMotifs.filter((sm) => sm.spkId === activeSpk.id) : []),
    [activeSpk, spkMotifs],
  );
  const spkRolls = useMemo(
    () => (activeSpk ? fabricRolls.filter((r) => r.spkId === activeSpk.id) : []),
    [activeSpk, fabricRolls],
  );
  const activeModel = activeSpk
    ? models.find((m) => m.id === activeSpk.modelId)
    : undefined;

  const spkSelectOptions = useMemo<AloraSelectOption[]>(
    () =>
      buildSpkThumbnailOptions({
        spks,
        models,
        emptyLabel: '-- Pilih SPK --',
        includeModelInLabel: true,
      }),
    [spks, models],
  );

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-4 sm:px-5">
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            {activeSpk && (
              <EntityThumbnail
                src={activeModel?.samplePhotoUrl}
                alt={activeModel?.modelName ?? activeSpk.spkCode}
                fallbackCode={activeModel?.modelCode}
                size="sm"
              />
            )}
            <AloraSelect
              aria-label="Pilih SPK Meja Gelar"
              value={activeSpk?.id ?? ''}
              onChange={(e) => {
                if (e.target.value) setSelectedSpkId(e.target.value);
              }}
              options={spkSelectOptions}
              showSelectedThumbnail
              disabled={spks.length === 0}
              className="min-w-0 w-full font-semibold tabular-nums sm:w-auto sm:min-w-64"
            />

            {activeSpk && (
              <StatusBadge
                label={
                  activeSpk.titikKancing > 0
                    ? `${activeModel?.modelCode ?? ''} • ${activeSpk.titikKancing} Titik`
                    : `${activeModel?.modelCode ?? ''} • Tanpa Kancing`
                }
                tone="navy"
              />
            )}
          </div>

          {canWrite && (
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-alora-danger px-4 py-2 text-xs font-semibold text-white hover:bg-alora-danger-hover sm:w-auto"
            >
              <QrCode className="h-4 w-4" /> Scan Kain Reject / Cacat
            </button>
          )}
        </div>

        <CuttingSpkRollsCard
          canWrite={canWrite}
          spkId={activeSpk?.id}
          spkRolls={spkRolls}
          fabricMotifs={fabricMotifs}
          initialQuery={initialRollQuery}
          onSelectRejectRoll={setSelectedRejectRoll}
        />
      </div>

      <CuttingMatrixCard
        canWrite={canWrite}
        activeSpk={activeSpk}
        motifsInSpk={motifsInSpk}
        fabricMotifs={fabricMotifs}
        fabricRolls={fabricRolls}
        remnantPermakStocks={remnantPermakStocks}
        onSaveCuttingBreakdown={onSaveCuttingBreakdown}
        onFeedback={onFeedback}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <PermakStockCard
          canWrite={canWrite}
          spks={spks}
          models={models}
          fabricMotifs={fabricMotifs}
          remnantPermakStocks={remnantPermakStocks}
          onLogPermakManual={onLogPermakManual}
          onFeedback={onFeedback}
        />
        <WasteMajunCard
          canWrite={canWrite}
          currentUser={currentUser}
          spks={spks}
          models={models}
          wasteLogs={wasteLogs}
          onLogWasteMajun={onLogWasteMajun}
          onMarkWasteSold={onMarkWasteSold}
          onFeedback={onFeedback}
        />
      </div>

      {canWrite && (
        <CuttingRejectModal
          canWrite={canWrite}
          scannerOpen={scannerOpen}
          selectedRoll={selectedRejectRoll}
          fabricRolls={fabricRolls}
          fabricMotifs={fabricMotifs}
          spks={spks}
          onCloseScanner={() => setScannerOpen(false)}
          onSelectRollForReject={setSelectedRejectRoll}
          onFlagDefectiveRoll={onFlagDefectiveRoll}
          onFeedback={onFeedback}
        />
      )}
    </div>
  );
};
