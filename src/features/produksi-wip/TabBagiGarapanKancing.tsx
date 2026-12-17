import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CircleDot, Shirt, Users } from 'lucide-react';
import type {
  ActionResult, ButtoningAssignment, ButtoningMode, FabricMotif, GarmentSize, MasterModel, PieceRateLedgerRow,
  ProductionSpk, QcInProcessLog, QcInspection, RecordQcInProcessParams, SewingAssignment, SpkMotifItem, Worker,
} from '../../types';
import { getRemainingButtoningQuota } from '../../domain/quotaGuards';
import { formatSizeCountsCompact, getActiveSpkMotifSizes } from '../../domain/qcSizeAndReworkEngine';
import {
  getRemainingSewingQuotaBySize, validateSewingSizeBreakdownRequest, type SizeCountMap,
} from '../../domain/sewingSizeQuotaHelper';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { AloraSelect, ConfirmDialog, EmptyState, EntityThumbnail, MarqueeTextInput, OverflowMarqueeText, buildSpkMotifSwatchStack } from '../../components/shared';
import { ButtoningProcessPanel, ButtoningTrackingTable } from './ButtoningProcessPanel';
import { OperGarapanModal } from './OperGarapanModal';
import { QcInProcessSamplingCard } from './QcInProcessSamplingCard';
import { SewingAssignmentsCard } from './SewingAssignmentsCard';
import { SewingSizeBreakdownInput } from './SewingSizeBreakdownInput';
import { resolveButtoningAnchorElement } from './produksiListHelpers';
import { buildFillAllSizeBreakdown, buildSewingMotifSelectOptions, summarizeSizeDraft } from './sewingAssignHelpers';

export interface TabBagiGarapanKancingProps {
  canWrite: boolean; spks: ProductionSpk[]; spkMotifs: SpkMotifItem[];
  models: MasterModel[]; fabricMotifs: FabricMotif[]; workers: Worker[];
  sewingAssignments: SewingAssignment[]; buttoningAssignments: ButtoningAssignment[];
  qcInProcessLogs: QcInProcessLog[]; qcInspections: QcInspection[];
  pieceRateLedger?: PieceRateLedgerRow[];
  selectedSpkMotifId?: string; onSelectSpkMotifId?: (spkMotifId: string) => void;
  onOpenWorkerModal: () => void;
  onAssignSewing: (params: {
    spkMotifId: string; workerId: string; assignedPcs: number; sizeBreakdown?: Partial<Record<GarmentSize, number>>; notes?: string;
  }) => ActionResult<SewingAssignment>;
  onTransferSewing: (params: {
    sourceAssignmentId: string; targetWorkerId: string; transferPcs: number; transferSizeBreakdown?: Partial<Record<GarmentSize, number>>; notes?: string;
  }) => ActionResult;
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
  const [sewSizeDraft, setSewSizeDraft] = useState<SizeCountMap>({});
  const [sewNotes, setSewNotes] = useState<string>('');
  const [confirmSewOpen, setConfirmSewOpen] = useState(false);
  const [transferSourceId, setTransferSourceId] = useState<string | null>(null);
  const transferSource = useMemo(
    () => (transferSourceId ? sewingAssignments.find((s) => s.id === transferSourceId) ?? null : null),
    [sewingAssignments, transferSourceId]
  );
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
    if (transferSourceId && !sewingAssignments.some((s) => s.id === transferSourceId)) setTransferSourceId(null);
    if (quickSampleAssignment && !sewingAssignments.some((s) => s.id === quickSampleAssignment.id)) setQuickSampleAssignment(null);
  }, [sewingAssignments, transferSourceId, quickSampleAssignment]);

  const currentSpkMotif = useMemo(
    () => activeSewingMotifs.find((m) => m.id === selectedSpkMotifId) ?? activeSewingMotifs[0],
    [activeSewingMotifs, selectedSpkMotifId]
  );
  const currentSpk = currentSpkMotif ? spks.find((s) => s.id === currentSpkMotif.spkId) : undefined;
  const currentModel = currentSpk ? models.find((m) => m.id === currentSpk.modelId) : undefined;
  const currentMotif = currentSpkMotif ? fabricMotifs.find((f) => f.id === currentSpkMotif.motifId) : undefined;
  const activeSizes = useMemo(() => getActiveSpkMotifSizes(currentSpkMotif), [currentSpkMotif]);
  const quotaBySize = useMemo(
    () => (currentSpkMotif ? getRemainingSewingQuotaBySize(currentSpkMotif, sewingAssignments) : { totalRemaining: 0, untypedAssignedTotal: 0, bySize: {} }),
    [currentSpkMotif, sewingAssignments]
  );
  const remainingSewingQuota = quotaBySize.totalRemaining;
  const sizeDraftSummary = useMemo(
    () => summarizeSizeDraft(sewSizeDraft, activeSizes, quotaBySize.bySize, remainingSewingQuota),
    [sewSizeDraft, activeSizes, quotaBySize.bySize, remainingSewingQuota]
  );

  const prevSewMotifRef = useRef<string | undefined>(currentSpkMotif?.id);
  useEffect(() => {
    if (isSubmitting) return;
    if (prevSewMotifRef.current !== currentSpkMotif?.id) {
      prevSewMotifRef.current = currentSpkMotif?.id;
      setSewSizeDraft({});
    }
  }, [currentSpkMotif?.id, isSubmitting]);

  const spkMotifOptions = useMemo(
    () => buildSewingMotifSelectOptions({ activeSewingMotifs, spks, fabricMotifs, sewingAssignments }),
    [activeSewingMotifs, spks, fabricMotifs, sewingAssignments]
  );

  const effectiveSewWorkerId = activeTailors.some((w) => w.id === sewWorkerId)
    ? sewWorkerId
    : activeTailors[0]?.id ?? '';

  const handleConfirmSewing = () => {
    if (!currentSpkMotif || !sizeDraftSummary.isValid) return;
    const submittedQty = sizeDraftSummary.totalSelectedPcs;
    const submittedSizes = sizeDraftSummary.normalized;
    runConfirmedMutation({
      mutate: () =>
        onAssignSewing({
          spkMotifId: currentSpkMotif.id,
          workerId: effectiveSewWorkerId,
          assignedPcs: submittedQty,
          sizeBreakdown: submittedSizes,
          notes: sewNotes.trim() || undefined,
        }),
      onConfirmed: (res) => {
        setConfirmSewOpen(false);
        setSewNotes('');
        setSewSizeDraft({});
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => onFeedback({ ok: false, text: msg }),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-alora-border bg-white px-4 py-3.5 shadow-2xs sm:px-5">
        <span className="alora-type-subheading">Distribusi Garapan Penjahit &amp; Kancing</span>
        <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
          <button
            type="button"
            onClick={() => {
              if (typeof document !== 'undefined') {
                buttoningJumpRef.current = resolveButtoningAnchorElement(document);
                setButtoningJumpSeq((s) => s + 1);
              }
            }}
            className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-navy bg-white px-2 py-2 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-linen sm:gap-1.5 sm:px-3.5 sm:text-xs"
          >
            <CircleDot className="h-3.5 w-3.5 shrink-0 text-alora-navy sm:h-4 sm:w-4" />{' '}
            <OverflowMarqueeText text={canWrite ? 'Ke Proses Kancing' : 'Ke Pantauan Kancing'} />
            {pendingButtoningPcs > 0 ? <span className="shrink-0 rounded-full bg-alora-navy px-1.5 py-0.5 text-[0.6875rem] font-bold tabular-nums text-white sm:px-2">{pendingButtoningPcs}</span> : null}
          </button>
          <button
            type="button"
            onClick={onOpenWorkerModal}
            className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-alora-linen px-2 py-2 text-[0.6875rem] font-semibold text-[#14171A] hover:bg-white sm:gap-1.5 sm:px-3.5 sm:text-xs"
          >
            <Users className="h-3.5 w-3.5 shrink-0 text-alora-navy sm:h-4 sm:w-4" />{' '}
            <OverflowMarqueeText text={canWrite ? `Master Pekerja (${workers.length})` : `Daftar Pekerja (${workers.length})`} />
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
                  const check = validateSewingSizeBreakdownRequest({
                    spkMotif: currentSpkMotif,
                    sewingAssignments,
                    requestedPcs: sizeDraftSummary.totalSelectedPcs,
                    sizeBreakdown: sizeDraftSummary.normalized,
                  });
                  if (!check.ok) {
                    onFeedback({ ok: false, text: check.message });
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
                        <OverflowMarqueeText text={currentModel?.modelName ?? currentSpk?.spkCode ?? '-'} className="font-bold text-[#14171A]" />
                        <OverflowMarqueeText
                          text={`${currentSpk?.spkCode ?? ''} • ${currentMotif ? `${currentMotif.motifName} (${currentMotif.colorVariant})` : currentSpkMotif.motifId}`}
                          className="text-xs text-[#334155]"
                        >
                          <span className="font-mono">{currentSpk?.spkCode}</span> •{' '}
                          {currentMotif ? `${currentMotif.motifName} (${currentMotif.colorVariant})` : currentSpkMotif.motifId}
                        </OverflowMarqueeText>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div>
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

                <SewingSizeBreakdownInput
                  idPrefix="sew-assign-size"
                  label={activeSizes.length === 1 && activeSizes[0] === 'ALL' ? 'Jumlah Garapan (All Size — 1 Ukuran)' : undefined}
                  sizes={activeSizes}
                  capsBySize={quotaBySize.bySize}
                  totalCap={remainingSewingQuota}
                  untypedLegacyNote={
                    quotaBySize.untypedAssignedTotal > 0
                      ? `Ada ${quotaBySize.untypedAssignedTotal} Pcs garapan lama tanpa rincian ukuran. Total bagi tetap dibatasi maks ${remainingSewingQuota} Pcs.`
                      : undefined
                  }
                  value={sewSizeDraft}
                  disabled={!canWrite || remainingSewingQuota <= 0 || isSubmitting}
                  onChange={setSewSizeDraft}
                  onFillAll={
                    quotaBySize.untypedAssignedTotal === 0 || activeSizes.length <= 1
                      ? () => setSewSizeDraft(buildFillAllSizeBreakdown(activeSizes, quotaBySize.bySize, remainingSewingQuota))
                      : undefined
                  }
                  fillAllLabel={`Isi Semua (${remainingSewingQuota})`}
                />

                <div>
                  <label htmlFor="sew-assign-size-notes" className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan Tambahan (Opsional)</label>
                  <MarqueeTextInput id="sew-assign-size-notes" name="sewingSizeNotes" type="text" autoComplete="off" disabled={!canWrite} value={sewNotes} onChange={(e) => setSewNotes(e.target.value)} placeholder="Contoh: Prioritas kirim besok" className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60" />
                </div>

                {canWrite && (
                  <button
                    type="submit"
                    disabled={!sizeDraftSummary.isValid || !effectiveSewWorkerId || isSubmitting}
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
        qcInProcessLogs={qcInProcessLogs} onOpenTransfer={(sa) => setTransferSourceId(sa.id)} onOpenQuickSampling={setQuickSampleAssignment}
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
          fabricMotifs={fabricMotifs} sewingAssignments={sewingAssignments} qcInspections={qcInspections} onTransferSewing={onTransferSewing}
          onFeedback={onFeedback} afterServerConfirm={afterServerConfirm} onClose={() => setTransferSourceId(null)}
        />
      )}

      {canWrite && (
        <ConfirmDialog
          open={confirmSewOpen} title="Bagikan Garapan Penjahit?"
          description="Kuota hasil cutting motif dialokasikan ke penjahit terpilih."
          details={[
            { label: 'Penjahit / CMT', value: activeTailors.find((w) => w.id === effectiveSewWorkerId)?.fullName ?? '-' },
            { label: 'Jumlah', value: `${sizeDraftSummary.totalSelectedPcs} Pcs` },
            { label: 'Rincian Ukuran', value: formatSizeCountsCompact(sizeDraftSummary.normalized) || '-' },
            { label: 'Sisa Kuota', value: `${Math.max(0, remainingSewingQuota - sizeDraftSummary.totalSelectedPcs)} Pcs` },
          ]}
          isSubmitting={isSubmitting} errorMessage={submitError} onConfirm={handleConfirmSewing}
          onCancel={() => { if (isSubmitting) return; clearSubmitError(); setConfirmSewOpen(false); }}
        />
      )}
    </div>
  );
};
