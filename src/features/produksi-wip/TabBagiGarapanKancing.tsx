import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CircleDot, Shirt, Users } from 'lucide-react';
import type {
  ActionResult, ButtoningAssignment, ButtoningMode, FabricMotif, MasterModel, PieceRateLedgerRow,
  ProductionSpk, QcInProcessLog, QcInspection, RecordQcInProcessParams, SewingAssignment, SpkMotifItem, Worker,
} from '../../types';
import { getRemainingButtoningQuota, getRemainingSewingQuota } from '../../domain/quotaGuards';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { AloraSelect, ConfirmDialog, EmptyState, EntityThumbnail, MarqueeTextInput, NumericInput, buildSpkMotifSwatchStack, type AloraSelectOption } from '../../components/shared';
import { ButtoningProcessPanel, ButtoningTrackingTable } from './ButtoningProcessPanel';
import { OperGarapanModal } from './OperGarapanModal';
import { QcInProcessSamplingCard } from './QcInProcessSamplingCard';
import { SewingAssignmentsCard } from './SewingAssignmentsCard';
import { resolveButtoningAnchorElement } from './produksiListHelpers';

export interface TabBagiGarapanKancingProps {
  canWrite: boolean; spks: ProductionSpk[]; spkMotifs: SpkMotifItem[];
  models: MasterModel[]; fabricMotifs: FabricMotif[]; workers: Worker[];
  sewingAssignments: SewingAssignment[]; buttoningAssignments: ButtoningAssignment[];
  qcInProcessLogs: QcInProcessLog[]; qcInspections: QcInspection[];
  pieceRateLedger?: PieceRateLedgerRow[];
  selectedSpkMotifId?: string; onSelectSpkMotifId?: (spkMotifId: string) => void;
  onOpenWorkerModal: () => void;
  onAssignSewing: (params: { spkMotifId: string; workerId: string; assignedPcs: number; notes?: string }) => ActionResult<SewingAssignment>;
  onTransferSewing: (params: { sourceAssignmentId: string; targetWorkerId: string; transferPcs: number; notes?: string }) => ActionResult;
  onAssignButtoning: (params: {
    spkMotifId: string; sewingAssignmentId?: string; mode: ButtoningMode;
    lubangWorkerId: string; pasangWorkerId: string; qtyPcs: number;
  }) => ActionResult<ButtoningAssignment>;
  onRecordQcInProcessLog: (params: RecordQcInProcessParams) => ActionResult<QcInProcessLog>;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

export const TabBagiGarapanKancing: React.FC<TabBagiGarapanKancingProps> = ({
  canWrite, spks, spkMotifs, models, fabricMotifs, workers,
  sewingAssignments, buttoningAssignments, qcInProcessLogs, qcInspections, pieceRateLedger,
  selectedSpkMotifId: externalSpkMotifId, onSelectSpkMotifId,
  onOpenWorkerModal, onAssignSewing, onTransferSewing, onAssignButtoning, onRecordQcInProcessLog, onFeedback,
  afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);
  const activeTailors = useMemo(
    () => workers.filter((w) => w.isActive && (w.workerType === 'penjahit_internal' || w.workerType === 'cmt_maklon')),
    [workers]
  );
  const activeSewingMotifs = useMemo(
    () => spkMotifs.filter((sm) => { const s = spkMap.get(sm.spkId); return s?.status !== 'cancelled' && s?.status !== 'completed'; }),
    [spkMotifs, spkMap]
  );
  const pendingButtoningPcs = useMemo(
    () => activeSewingMotifs.reduce((sum, sm) => {
      const spk = spkMap.get(sm.spkId);
      if (!spk || spk.titikKancing <= 0) return sum;
      return sum + getRemainingButtoningQuota({ spkMotifId: sm.id, sewingAssignments, buttoningAssignments, qcInspections, pieceRateLedger });
    }, 0),
    [activeSewingMotifs, spkMap, sewingAssignments, buttoningAssignments, qcInspections, pieceRateLedger]
  );

  const [selectedSpkMotifId, setSelectedSpkMotifId] = useState<string>(() =>
    externalSpkMotifId && activeSewingMotifs.some((m) => m.id === externalSpkMotifId)
      ? externalSpkMotifId
      : activeSewingMotifs[0]?.id ?? ''
  );
  const [sewWorkerId, setSewWorkerId] = useState<string>(activeTailors[0]?.id ?? '');
  const [sewQtyPcs, setSewQtyPcs] = useState<number>(() => {
    const initMotif =
      (externalSpkMotifId ? activeSewingMotifs.find((m) => m.id === externalSpkMotifId) : undefined) ??
      activeSewingMotifs[0];
    return Math.max(1, initMotif ? getRemainingSewingQuota(initMotif, sewingAssignments) : 1);
  });
  const [sewNotes, setSewNotes] = useState<string>('');
  const [confirmSewOpen, setConfirmSewOpen] = useState(false);
  const [transferSource, setTransferSource] = useState<SewingAssignment | null>(null);
  const [quickSampleAssignment, setQuickSampleAssignment] = useState<SewingAssignment | null>(null);
  const [buttoningJumpSeq, setButtoningJumpSeq] = useState(0);
  const buttoningJumpRef = useRef<HTMLElement | null>(null);
  const lastExternalMotifRef = useRef<string | undefined>(externalSpkMotifId);
  useFormRevealAndFocus({ targetRef: buttoningJumpRef, revealSeq: buttoningJumpSeq });

  const handleSelectMotif = (nextId: string) => {
    lastExternalMotifRef.current = nextId;
    setSelectedSpkMotifId(nextId);
    onSelectSpkMotifId?.(nextId);
  };

  useEffect(() => {
    if (externalSpkMotifId && externalSpkMotifId !== lastExternalMotifRef.current && activeSewingMotifs.some((m) => m.id === externalSpkMotifId)) {
      lastExternalMotifRef.current = externalSpkMotifId;
      setSelectedSpkMotifId(externalSpkMotifId);
    }
  }, [externalSpkMotifId, activeSewingMotifs]);

  useEffect(() => {
    if (!activeSewingMotifs.some((m) => m.id === selectedSpkMotifId)) setSelectedSpkMotifId(activeSewingMotifs[0]?.id ?? '');
  }, [activeSewingMotifs, selectedSpkMotifId]);

  useEffect(() => {
    if (!activeTailors.some((w) => w.id === sewWorkerId)) setSewWorkerId(activeTailors[0]?.id ?? '');
  }, [activeTailors, sewWorkerId]);

  useEffect(() => {
    if (transferSource && !sewingAssignments.some((s) => s.id === transferSource.id)) setTransferSource(null);
    if (quickSampleAssignment && !sewingAssignments.some((s) => s.id === quickSampleAssignment.id)) setQuickSampleAssignment(null);
  }, [sewingAssignments, transferSource, quickSampleAssignment]);

  const currentSpkMotif = useMemo(
    () => activeSewingMotifs.find((m) => m.id === selectedSpkMotifId) ?? activeSewingMotifs[0],
    [activeSewingMotifs, selectedSpkMotifId]
  );
  const currentSpk = currentSpkMotif ? spks.find((s) => s.id === currentSpkMotif.spkId) : undefined;
  const currentModel = currentSpk ? models.find((m) => m.id === currentSpk.modelId) : undefined;
  const currentMotif = currentSpkMotif ? fabricMotifs.find((f) => f.id === currentSpkMotif.motifId) : undefined;
  const remainingSewingQuota = useMemo(
    () => (currentSpkMotif ? getRemainingSewingQuota(currentSpkMotif, sewingAssignments) : 0),
    [currentSpkMotif, sewingAssignments]
  );

  const prevSewMotifRef = useRef<string | undefined>(currentSpkMotif?.id);
  const prevSewRemRef = useRef<number>(remainingSewingQuota);
  useEffect(() => {
    if (isSubmitting) return;
    const motifChanged = prevSewMotifRef.current !== currentSpkMotif?.id;
    const becameAvailable = prevSewRemRef.current === 0 && remainingSewingQuota > 0;
    prevSewMotifRef.current = currentSpkMotif?.id;
    prevSewRemRef.current = remainingSewingQuota;
    if (motifChanged || becameAvailable) {
      setSewQtyPcs(Math.max(1, remainingSewingQuota));
    } else if (remainingSewingQuota > 0) {
      setSewQtyPcs((prev) => Math.max(1, Math.min(prev, remainingSewingQuota)));
    }
  }, [currentSpkMotif?.id, remainingSewingQuota, isSubmitting]);

  const spkMotifOptions = useMemo<AloraSelectOption[]>(
    () =>
      activeSewingMotifs.map((sm) => {
        const spk = spks.find((x) => x.id === sm.spkId);
        const m = fabricMotifs.find((x) => x.id === sm.motifId);
        const rem = getRemainingSewingQuota(sm, sewingAssignments);
        return {
          value: sm.id,
          label: `${spk?.spkCode ?? ''} - ${m?.motifName ?? sm.motifId}`,
          sublabel: m?.colorVariant,
          badge: `Sisa ${rem} Pcs`,
          thumbnailSrc: m?.photoUrl,
          thumbnailAlt: m?.motifName,
          thumbnailColorHint: m?.colorVariant,
          showThumbnail: true,
        };
      }),
    [activeSewingMotifs, spks, fabricMotifs, sewingAssignments]
  );

  const effectiveSewWorkerId = activeTailors.some((w) => w.id === sewWorkerId)
    ? sewWorkerId
    : activeTailors[0]?.id ?? '';

  const handleConfirmSewing = () => {
    if (!currentSpkMotif) return;
    const submittedQty = sewQtyPcs;
    runConfirmedMutation({
      mutate: () =>
        onAssignSewing({
          spkMotifId: currentSpkMotif.id,
          workerId: effectiveSewWorkerId,
          assignedPcs: submittedQty,
          notes: sewNotes.trim() || undefined,
        }),
      onConfirmed: (res) => {
        setConfirmSewOpen(false);
        setSewNotes('');
        setSewQtyPcs(Math.max(1, remainingSewingQuota - submittedQty));
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => onFeedback({ ok: false, text: msg }),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-alora-border bg-white px-4 py-3.5 shadow-2xs sm:px-5">
        <span className="alora-type-subheading">Distribusi Garapan Penjahit &amp; Kancing</span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (typeof document !== 'undefined') {
                buttoningJumpRef.current = resolveButtoningAnchorElement(document);
                setButtoningJumpSeq((s) => s + 1);
              }
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-alora-navy bg-white px-3.5 py-2 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
          >
            <CircleDot className="h-4 w-4 text-alora-navy" />{' '}
            <span>{canWrite ? 'Ke Proses Kancing' : 'Ke Pantauan Kancing'}</span>
            {pendingButtoningPcs > 0 ? <span className="rounded-full bg-alora-navy px-2 py-0.5 text-[0.6875rem] font-bold tabular-nums text-white">{pendingButtoningPcs}</span> : null}
          </button>
          <button
            type="button"
            onClick={onOpenWorkerModal}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-4 py-2 text-xs font-semibold text-[#14171A] hover:bg-white"
          >
            <Users className="h-4 w-4 text-alora-navy" />{' '}
            {canWrite ? `Master Pekerja (${workers.length})` : `Daftar Pekerja (${workers.length})`}
          </button>
        </div>
      </div>

      {canWrite && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-2">
                <Shirt className="h-4 w-4 text-alora-navy" />
                <h3 className="alora-type-subheading">Bagi Garapan Jahit</h3>
              </div>
              {currentSpkMotif && (
                <span className={`rounded-full px-3 py-0.5 text-xs font-bold tabular-nums ${remainingSewingQuota > 0 ? 'bg-alora-navy text-white' : 'bg-alora-danger-soft text-alora-danger'}`}>
                  Sisa Kuota Bagi: {remainingSewingQuota} / {currentSpkMotif.totalCutPcs} Pcs
                </span>
              )}
            </div>

            {activeSewingMotifs.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="Belum ada SPK / hasil cutting tersedia."
                  description="Catat realisasi potong terlebih dahulu di tab Meja Gelar & Cutting."
                />
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!canWrite || !currentSpkMotif || isSubmitting) return;
                  if (sewQtyPcs <= 0 || sewQtyPcs > remainingSewingQuota) {
                    onFeedback({ ok: false, text: `Melebihi Sisa Kuota Bagi (${remainingSewingQuota} Pcs).` });
                    return;
                  }
                  clearSubmitError();
                  setConfirmSewOpen(true);
                }}
                className="space-y-3.5 p-4 sm:p-5"
              >
                <div>
                  <label htmlFor="sew-spk-motif" className="mb-1 block text-xs font-semibold text-[#14171A]">SPK &amp; Motif Kain</label>
                  <AloraSelect
                    id="sew-spk-motif" aria-label="SPK dan Motif Kain" value={currentSpkMotif?.id ?? ''}
                    onChange={(e) => handleSelectMotif(e.target.value)} options={spkMotifOptions}
                    searchable searchPlaceholder="Cari SPK, model, atau motif..." showSelectedThumbnail
                    className="min-w-0 w-full font-semibold"
                  />
                  {currentSpkMotif ? (
                    <div className="mt-2 flex items-center gap-2.5 rounded-xl border border-alora-border bg-alora-linen px-3 py-2">
                      <EntityThumbnail
                        src={currentModel?.samplePhotoUrl} alt={currentModel?.modelName ?? currentSpk?.spkCode ?? ''}
                        secondaryItems={currentSpk ? buildSpkMotifSwatchStack({ spkId: currentSpk.id, spkMotifs, fabricMotifs, activeSpkMotifId: currentSpkMotif.id }) : undefined}
                        fallbackCode={currentModel?.modelCode ?? currentMotif?.motifCode} size="sm"
                      />
                      <div className="min-w-0 text-xs">
                        <div className="truncate font-bold text-[#14171A]">{currentModel?.modelName ?? currentSpk?.spkCode ?? '-'}</div>
                        <div className="truncate text-xs text-[#334155]">
                          <span className="font-mono">{currentSpk?.spkCode}</span> •{' '}
                          {currentMotif ? `${currentMotif.motifName} (${currentMotif.colorVariant})` : currentSpkMotif.motifId}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-7">
                    <label htmlFor="sew-worker" className="mb-1 block text-xs font-semibold text-[#14171A]">Penjahit / CMT</label>
                    <AloraSelect
                      id="sew-worker" aria-label="Penjahit atau CMT" value={effectiveSewWorkerId}
                      onChange={(e) => setSewWorkerId(e.target.value)} searchable searchPlaceholder="Cari nama atau kode penjahit..."
                      disabled={!canWrite} className="min-w-0 w-full font-medium"
                    >
                      {activeTailors.length === 0 ? (
                        <option value="">Belum ada pekerja aktif (klik Master Pekerja)</option>
                      ) : (
                        activeTailors.map((w) => (
                          <option key={w.id} value={w.id}>{w.workerCode} - {w.fullName} ({w.mandorGroup})</option>
                        ))
                      )}
                    </AloraSelect>
                  </div>
                  <div className="sm:col-span-5">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="sew-qty-pcs" className="text-xs font-semibold text-[#14171A]">Qty (Pcs)</label>
                      {canWrite && remainingSewingQuota > 0 && (
                        <button
                          type="button" onClick={() => setSewQtyPcs(remainingSewingQuota)}
                          className="inline-flex min-h-10 items-center rounded-lg border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-bold tabular-nums text-alora-navy hover:bg-white"
                        >
                          Maks ({remainingSewingQuota})
                        </button>
                      )}
                    </div>
                    <NumericInput
                      id="sew-qty-pcs" name="sewingQtyPcs" value={sewQtyPcs} onChange={setSewQtyPcs}
                      min={1} max={Math.max(1, remainingSewingQuota)} showStepper
                      disabled={!canWrite || remainingSewingQuota <= 0} ariaLabel="Qty Garapan Jahit (Pcs)"
                      inputClassName="rounded-xl font-bold text-[#14171A]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="sew-assign-size-notes" className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan Ukuran / Seri</label>
                  <MarqueeTextInput id="sew-assign-size-notes" name="sewingSizeNotes" type="text" autoComplete="off" disabled={!canWrite} value={sewNotes} onChange={(e) => setSewNotes(e.target.value)} placeholder="Contoh: Seri S, M, L" className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60" />
                </div>

                {canWrite && (
                  <button
                    type="submit"
                    disabled={remainingSewingQuota <= 0 || sewQtyPcs <= 0 || sewQtyPcs > remainingSewingQuota || !effectiveSewWorkerId || isSubmitting}
                    className="min-h-11 w-full rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Bagikan Garapan Jahit
                  </button>
                )}
              </form>
            )}
          </div>

          <ButtoningProcessPanel
            canWrite={canWrite} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs}
            workers={workers} sewingAssignments={sewingAssignments} buttoningAssignments={buttoningAssignments}
            qcInspections={qcInspections} pieceRateLedger={pieceRateLedger}
            selectedSpkMotifId={currentSpkMotif?.id} onSelectSpkMotifId={handleSelectMotif}
            onAssignButtoning={onAssignButtoning} onFeedback={onFeedback} afterServerConfirm={afterServerConfirm}
          />
        </div>
      )}

      <SewingAssignmentsCard
        canWrite={canWrite} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs}
        workers={workers} sewingAssignments={sewingAssignments} qcInspections={qcInspections}
        qcInProcessLogs={qcInProcessLogs} onOpenTransfer={setTransferSource} onOpenQuickSampling={setQuickSampleAssignment}
      />

      <QcInProcessSamplingCard
        canWrite={canWrite} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs}
        workers={workers} sewingAssignments={sewingAssignments} qcInProcessLogs={qcInProcessLogs}
        onRecordQcInProcessLog={onRecordQcInProcessLog} onFeedback={onFeedback}
        afterServerConfirm={afterServerConfirm} quickSampleAssignment={quickSampleAssignment}
        onCloseQuickSample={() => setQuickSampleAssignment(null)}
      />

      <ButtoningTrackingTable
        canWrite={canWrite} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs}
        workers={workers} buttoningAssignments={buttoningAssignments} qcInspections={qcInspections}
        pieceRateLedger={pieceRateLedger}
      />

      {canWrite && (
        <OperGarapanModal
          sourceAssignment={transferSource} workers={workers} spks={spks} spkMotifs={spkMotifs}
          fabricMotifs={fabricMotifs} qcInspections={qcInspections} onTransferSewing={onTransferSewing}
          onFeedback={onFeedback} afterServerConfirm={afterServerConfirm} onClose={() => setTransferSource(null)}
        />
      )}

      {canWrite && (
        <ConfirmDialog
          open={confirmSewOpen} title="Bagikan Garapan Penjahit?"
          description="Kuota hasil cutting motif dialokasikan ke penjahit terpilih."
          details={[
            { label: 'Penjahit / CMT', value: activeTailors.find((w) => w.id === effectiveSewWorkerId)?.fullName ?? '-' },
            { label: 'Jumlah', value: `${sewQtyPcs} Pcs` },
            { label: 'Sisa Kuota', value: `${Math.max(0, remainingSewingQuota - sewQtyPcs)} Pcs` },
          ]}
          isSubmitting={isSubmitting} errorMessage={submitError} onConfirm={handleConfirmSewing}
          onCancel={() => { if (isSubmitting) return; clearSubmitError(); setConfirmSewOpen(false); }}
        />
      )}
    </div>
  );
};
