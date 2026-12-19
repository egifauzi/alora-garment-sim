import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ClipboardCheck } from 'lucide-react';
import type { SubmitGelarBatchInspectionPayload } from '../../store/storeTypes';
import type {
  ActionResult, FabricMotif, FabricRoll, MasterModel, ProductionSpk,
  RemnantPermakStock, SewingAssignment, SizeCutBreakdown, SpkMotifItem, UserProfile, WasteLog,
} from '../../types';
import { formatSpkPausedDaysBadge } from '../../utils/formatters';
import { AloraSelect, EntityThumbnail, HorizontalScrollSlider, buildSpkMotifSwatchStack, StatusBadge, type AloraSelectOption } from '../../components/shared';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { CuttingMatrixCard } from './CuttingMatrixCard';
import { CuttingRejectModal } from './CuttingRejectModal';
import { CuttingSpkRollsCard } from './CuttingSpkRollsCard';
import { GelarBatchScanModal } from './GelarBatchScanModal';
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
  sewingAssignments?: readonly SewingAssignment[];
  initialRollQuery?: string;
  selectedSpkIdExternal?: string;
  onSelectSpkId?: (spkId: string) => void;
  onFlagDefectiveRoll: (params: { qrCode: string; yardReturned: number; defectReason: string }) => ActionResult<FabricRoll>;
  onSubmitGelarBatchInspection?: (payload: SubmitGelarBatchInspectionPayload) => ActionResult<{ processedCount: number; paused: boolean }>;
  onSaveCuttingBreakdown: (params: { spkMotifId: string; sizeCutBreakdown: SizeCutBreakdown; permakMetersAdded?: number }) => ActionResult;
  onLogPermakManual: (params: { motifId: string; meters: number; spkId?: string; notes?: string }) => ActionResult;
  onLogWasteMajun: (params: { weightKg: number; spkId?: string; buyerNotes?: string }) => ActionResult<WasteLog>;
  onMarkWasteSold: (params: { wasteId: string; soldDate: string; soldAmountRp: number; buyerNotes?: string }) => ActionResult;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

export const TabMejaGelarCutting: React.FC<TabMejaGelarCuttingProps> = ({
  canWrite, currentUser, spks, spkMotifs, models, fabricMotifs, fabricRolls, remnantPermakStocks, wasteLogs, sewingAssignments = [],
  initialRollQuery, selectedSpkIdExternal, onSelectSpkId, onFlagDefectiveRoll, onSubmitGelarBatchInspection,
  onSaveCuttingBreakdown, onLogPermakManual, onLogWasteMajun, onMarkWasteSold, onFeedback, afterServerConfirm,
}) => {
  const activeCuttingSpks = useMemo(
    () => spks.filter((s) => s.status !== 'cancelled'),
    [spks],
  );
  const [selectedSpkId, setSelectedSpkId] = useState<string>(() =>
    selectedSpkIdExternal && activeCuttingSpks.some((s) => s.id === selectedSpkIdExternal)
      ? selectedSpkIdExternal
      : activeCuttingSpks[0]?.id ?? '',
  );
  const lastExternalSpkRef = useRef<string | undefined>(selectedSpkIdExternal);
  const [gelarModalOpen, setGelarModalOpen] = useState(false);
  const [selectedRejectRoll, setSelectedRejectRoll] = useState<FabricRoll | null>(null);
  const [jumpRevealSeq, setJumpRevealSeq] = useState(0);
  const matrixRef = useRef<HTMLDivElement | null>(null);
  const rollsRef = useRef<HTMLDivElement | null>(null);
  const permakWasteRef = useRef<HTMLDivElement | null>(null);
  const jumpTargetRef = useRef<HTMLElement | null>(null);

  useFormRevealAndFocus({ targetRef: jumpTargetRef, revealSeq: jumpRevealSeq });

  const jumpToSection = (ref: React.RefObject<HTMLElement | null>) => {
    jumpTargetRef.current = ref.current;
    setJumpRevealSeq((s) => s + 1);
  };

  useEffect(() => {
    if (
      selectedSpkIdExternal &&
      selectedSpkIdExternal !== lastExternalSpkRef.current &&
      activeCuttingSpks.some((s) => s.id === selectedSpkIdExternal)
    ) {
      lastExternalSpkRef.current = selectedSpkIdExternal;
      setSelectedSpkId(selectedSpkIdExternal);
    }
  }, [selectedSpkIdExternal, activeCuttingSpks]);

  useEffect(() => {
    if (!activeCuttingSpks.some((s) => s.id === selectedSpkId)) {
      setSelectedSpkId(activeCuttingSpks[0]?.id ?? '');
    }
  }, [activeCuttingSpks, selectedSpkId]);

  useEffect(() => {
    if (selectedRejectRoll && !fabricRolls.some((r) => r.id === selectedRejectRoll.id)) {
      setSelectedRejectRoll(null);
    }
  }, [fabricRolls, selectedRejectRoll]);

  const activeSpk = useMemo(
    () => activeCuttingSpks.find((s) => s.id === selectedSpkId) ?? activeCuttingSpks[0],
    [activeCuttingSpks, selectedSpkId],
  );
  const motifsInSpk = useMemo(
    () => (activeSpk ? spkMotifs.filter((sm) => sm.spkId === activeSpk.id && !sm.droppedAt) : []),
    [activeSpk, spkMotifs],
  );
  const spkRolls = useMemo(
    () =>
      activeSpk
        ? fabricRolls.filter(
            (r) =>
              r.spkId === activeSpk.id ||
              (r.previousSpkIdBeforeReturn === activeSpk.id &&
                (r.status === 'menunggu_kembali_rak' || r.status === 'ditahan_meja_gelar')),
          )
        : [],
    [activeSpk, fabricRolls],
  );
  const cuttingRollsCount = useMemo(
    () =>
      fabricRolls.filter(
        (r) => r.status === 'issued_to_cutting' || r.status === 'consumed_in_spk' || r.status === 'ditahan_meja_gelar',
      ).length,
    [fabricRolls],
  );
  const hasCuttingRolls = cuttingRollsCount > 0;
  const activeModel = activeSpk
    ? models.find((m) => m.id === activeSpk.modelId)
    : undefined;

  const spkSelectOptions = useMemo<AloraSelectOption[]>(
    () =>
      buildSpkThumbnailOptions({
        spks: activeCuttingSpks,
        models,
        spkMotifs,
        fabricMotifs,
        emptyLabel: '-- Pilih SPK --',
        includeModelInLabel: true,
      }),
    [activeCuttingSpks, models, spkMotifs, fabricMotifs],
  );
  const firstActiveMotifPhoto = useMemo(() => {
    const firstSm = motifsInSpk[0];
    return firstSm ? fabricMotifs.find((f) => f.id === firstSm.motifId)?.photoUrl : undefined;
  }, [motifsInSpk, fabricMotifs]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-4 sm:px-5">
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            {activeSpk && (
              <EntityThumbnail
                src={activeModel?.samplePhotoUrl}
                fallbackSrc={firstActiveMotifPhoto}
                secondaryItems={buildSpkMotifSwatchStack({ spkId: activeSpk.id, spkMotifs, fabricMotifs })}
                alt={activeModel?.modelName ?? activeSpk.spkCode}
                fallbackCode={activeModel?.modelCode}
                size="sm"
              />
            )}
            <label htmlFor="meja-gelar-spk-select" className="sr-only">Pilih SPK Meja Gelar</label>
            <AloraSelect
              id="meja-gelar-spk-select"
              aria-label="Pilih SPK Meja Gelar"
              value={activeSpk?.id ?? ''}
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedSpkId(e.target.value);
                  onSelectSpkId?.(e.target.value);
                }
              }}
              options={spkSelectOptions}
              searchable
              searchPlaceholder="Cari kode SPK, model, atau motif..."
              showSelectedThumbnail
              disabled={activeCuttingSpks.length === 0}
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
            {activeSpk?.isUrgent ? <StatusBadge label="Urgent" tone="danger" size="sm" /> : null}
          </div>

          {canWrite && (
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              {onSubmitGelarBatchInspection && activeSpk ? (
                <button
                  type="button"
                  disabled={!hasCuttingRolls}
                  title={
                    hasCuttingRolls
                      ? undefined
                      : 'Belum ada roll kain aktif di Meja Gelar Cutting untuk dicatat.'
                  }
                  onClick={() => setGelarModalOpen(true)}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
                >
                  <ClipboardCheck className="h-4 w-4 text-alora-gold-light" /> Catat Kain Cacat / Kembalikan Roll
                </button>
              ) : null}
            </div>
          )}
        </div>

        {canWrite && !hasCuttingRolls ? (
          <div className="border-b border-alora-border bg-alora-linen/60 px-4 py-2 text-xs text-alora-muted sm:px-5">
            Tombol Catat Kain Cacat / Kembalikan Roll nonaktif karena belum ada roll aktif di Meja Gelar Cutting.
          </div>
        ) : null}

        {activeSpk?.status === 'ditunda_kain_cacat' ? (
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-alora-warning-border bg-alora-warning-soft px-4 py-3 text-xs text-alora-warning-ink sm:px-5">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-alora-warning" />
              <div>
                <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                  <StatusBadge label="Ditunda (Kain Cacat)" tone="warning" size="sm" />
                  {formatSpkPausedDaysBadge(activeSpk.pausedAt) ? (
                    <StatusBadge
                      label={formatSpkPausedDaysBadge(activeSpk.pausedAt)!}
                      tone="danger"
                      size="sm"
                    />
                  ) : null}
                </div>
                {activeSpk.pauseReason ? (
                  <p className="mt-1 text-xs text-alora-warning-ink">{activeSpk.pauseReason}</p>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        <div className="flex flex-col gap-1.5 rounded-b-2xl bg-white px-4 py-2.5 sm:flex-row sm:items-center sm:gap-2.5 sm:px-5">
          <span className="shrink-0 text-xs font-medium text-alora-muted">Lompat ke</span>
          <HorizontalScrollSlider
            as="nav"
            ariaLabel="Lompat ke bagian Meja Gelar dan Cutting"
            fadeBg="white"
            leftTestId="cutting-jump-chevron-left"
            rightTestId="cutting-jump-chevron-right"
            className="min-w-0 flex-1"
            trackClassName="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto"
          >
            <button
              type="button"
              onClick={() => jumpToSection(matrixRef)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-white sm:min-h-9"
            >
              Matriks Cutting
            </button>
            <button
              type="button"
              onClick={() => jumpToSection(rollsRef)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-white sm:min-h-9"
            >
              Roll SPK ({spkRolls.length})
            </button>
            <button
              type="button"
              onClick={() => jumpToSection(permakWasteRef)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-white sm:min-h-9"
            >
              Permak &amp; Majun
            </button>
          </HorizontalScrollSlider>
        </div>
      </div>

      <div id="alora-cutting-matrix" ref={matrixRef} className="scroll-mt-28">
        <CuttingMatrixCard
          canWrite={canWrite}
          activeSpk={activeSpk}
          motifsInSpk={motifsInSpk}
          fabricMotifs={fabricMotifs}
          fabricRolls={fabricRolls}
          remnantPermakStocks={remnantPermakStocks}
          sewingAssignments={sewingAssignments}
          onSaveCuttingBreakdown={onSaveCuttingBreakdown}
          onFeedback={onFeedback}
          afterServerConfirm={afterServerConfirm}
        />
      </div>

      <div
        id="alora-cutting-rolls"
        ref={rollsRef}
        className="scroll-mt-28 overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs"
      >
        <div className="border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
          <h3 className="alora-type-subheading">
            Roll Kain SPK di Meja Gelar ({spkRolls.length})
          </h3>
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

      <div
        id="alora-cutting-permak-waste"
        ref={permakWasteRef}
        className="scroll-mt-28 grid grid-cols-1 gap-5 lg:grid-cols-12"
      >
        <PermakStockCard
          canWrite={canWrite}
          spks={spks}
          models={models}
          spkMotifs={spkMotifs}
          fabricMotifs={fabricMotifs}
          remnantPermakStocks={remnantPermakStocks}
          onLogPermakManual={onLogPermakManual}
          onFeedback={onFeedback}
          afterServerConfirm={afterServerConfirm}
        />
        <WasteMajunCard
          canWrite={canWrite}
          currentUser={currentUser}
          spks={spks}
          models={models}
          spkMotifs={spkMotifs}
          fabricMotifs={fabricMotifs}
          wasteLogs={wasteLogs}
          onLogWasteMajun={onLogWasteMajun}
          onMarkWasteSold={onMarkWasteSold}
          onFeedback={onFeedback}
          afterServerConfirm={afterServerConfirm}
        />
      </div>

      {canWrite && (
        <>
          <CuttingRejectModal
            canWrite={canWrite}
            scannerOpen={false}
            selectedRoll={selectedRejectRoll}
            fabricRolls={fabricRolls}
            fabricMotifs={fabricMotifs}
            spks={activeCuttingSpks}
            onCloseScanner={() => undefined}
            onSelectRollForReject={setSelectedRejectRoll}
            onFlagDefectiveRoll={onFlagDefectiveRoll}
            onFeedback={onFeedback}
            afterServerConfirm={afterServerConfirm}
          />
          {onSubmitGelarBatchInspection ? (
            <GelarBatchScanModal
              open={gelarModalOpen}
              canWrite={canWrite}
              activeSpk={activeSpk}
              spks={activeCuttingSpks}
              fabricMotifs={fabricMotifs}
              fabricRolls={fabricRolls}
              onSubmitGelarBatchInspection={onSubmitGelarBatchInspection}
              onFeedback={onFeedback}
              afterServerConfirm={afterServerConfirm}
              onClose={() => setGelarModalOpen(false)}
            />
          ) : null}
        </>
      )}
    </div>
  );
};
