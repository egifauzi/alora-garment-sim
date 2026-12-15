import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Flame, ShieldCheck } from 'lucide-react';
import type {
  ActionResult, ButtoningAssignment, CustomerReturn, FabricMotif, FinishedGoodsBatch, GarmentGrade,
  MasterModel, PieceRateLedgerRow, ProductionSpk, QcInspection, RemnantPermakStock, SewingAssignment, SpkMotifItem, Worker,
} from '../../types';
import type { RecordQcInspectionPayload } from '../../store/storeTypes';
import { computeButtoningBatchFifoStatuses } from '../../domain/buttoningFifoEngine';
import { getUninspectedAssignmentPcs, validateQcInspectionInput } from '../../domain/quotaGuards';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { formatQty } from '../../utils/formatters';
import { buildQcDraftIdempotencyKey, createCollisionSafeNonce } from '../../utils/idGenerator';
import { ConfirmDialog, EmptyState, EntityThumbnail, MarqueeTextInput, NumericInput, StatusBadge, buildSpkMotifSwatchStack, type ThermalLabelItem } from '../../components/shared';
import { CustomerReturnQcCard } from './CustomerReturnQcCard';
import { FinalQcButtoningSelector, QcPanelReworkSection } from './FinalQcButtoningSelector';
import { GradeBBatchPrintCard } from './GradeBBatchPrintCard';
import {
  buildFinalQcConfirmDetails, buildFinalQcSavedSummary, buildGradeBDraftPatch, EMPTY_FINAL_QC_DRAFT,
  QcGradeBAndRejectSection, resolveEffectiveGradeBDraftCounts, type FinalQcDraft,
} from './QcGradeBAndRejectSection';
import { QcInspectionHistoryTable, QcQueueSidebar, sortQcQueueRows } from './QcQueueSidebar';

export interface TabFinalQcSortirProps {
  canWrite: boolean; canPrintQr?: boolean; spks: ProductionSpk[]; spkMotifs: SpkMotifItem[];
  models: MasterModel[]; fabricMotifs: FabricMotif[]; workers: Worker[];
  sewingAssignments: SewingAssignment[]; buttoningAssignments: ButtoningAssignment[];
  qcInspections: QcInspection[]; pieceRateLedger?: PieceRateLedgerRow[];
  remnantPermakStocks: RemnantPermakStock[]; customerReturns: CustomerReturn[]; fgBatches: FinishedGoodsBatch[];
  selectedSpkMotifId?: string; onSelectSpkMotifId?: (spkMotifId: string) => void;
  onProceedToSteam?: (spkMotifId: string) => void;
  onRecordQcInspection: (params: RecordQcInspectionPayload) => ActionResult<QcInspection>;
  onResolveCustomerReturnQc: (params: { returnId: string; finalGrade: GarmentGrade }) => ActionResult;
  onPrintThermalLabels: (items: ThermalLabelItem[]) => void;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

export const TabFinalQcSortir: React.FC<TabFinalQcSortirProps> = ({
  canWrite, canPrintQr = true, spks, spkMotifs, models, fabricMotifs, workers,
  sewingAssignments, buttoningAssignments, qcInspections, pieceRateLedger, remnantPermakStocks,
  customerReturns, fgBatches, selectedSpkMotifId, onSelectSpkMotifId, onProceedToSteam,
  onRecordQcInspection, onResolveCustomerReturnQc, onPrintThermalLabels, onFeedback,
  afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const inspectableRows = useMemo(
    () => sortQcQueueRows(sewingAssignments.map((sa) => ({ assignment: sa, uninspectedPcs: getUninspectedAssignmentPcs(sa, qcInspections) }))),
    [sewingAssignments, qcInspections]
  );

  const findRowByMotif = (motifId: string) =>
    inspectableRows.find((r) => r.assignment.spkMotifId === motifId && r.uninspectedPcs > 0) ??
    inspectableRows.find((r) => r.assignment.spkMotifId === motifId);

  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>(() => {
    const preferred = selectedSpkMotifId ? findRowByMotif(selectedSpkMotifId) : undefined;
    return preferred?.assignment.id ?? inspectableRows.find((r) => r.uninspectedPcs > 0)?.assignment.id ?? sewingAssignments[0]?.id ?? '';
  });
  const [selectedBtnAssignmentId, setSelectedBtnAssignmentId] = useState<string>('');
  const [draft, setDraft] = useState<FinalQcDraft>(EMPTY_FINAL_QC_DRAFT);
  const { passedGradeAPcs, reworkSeamPcs, reworkPanelPcs, permakMetersUsed, gradeBReasonNote, rejectTailorPcs, rejectReasonNote, notes } = draft;
  const effGradeB = useMemo(() => resolveEffectiveGradeBDraftCounts(draft), [draft]);
  const { gradeBKainPcs, gradeBJahitPcs, totalGradeB } = effGradeB;
  const [confirmQcOpen, setConfirmQcOpen] = useState(false);
  const [draftSeq, setDraftSeq] = useState<number>(1);
  const [draftNonce, setDraftNonce] = useState<string>(() => createCollisionSafeNonce());
  const [inlineSavedSummary, setInlineSavedSummary] = useState<string | null>(null);
  const [lastSavedSteamMotifId, setLastSavedSteamMotifId] = useState<string | null>(null);
  const [qcFormRevealSeq, setQcFormRevealSeq] = useState(0);
  const qcFormRef = useRef<HTMLDivElement | null>(null);
  const lastExternalMotifRef = useRef<string | undefined>(selectedSpkMotifId);

  useFormRevealAndFocus({ targetRef: qcFormRef, revealSeq: qcFormRevealSeq, firstFieldSelector: 'input[aria-label="Lolos Grade A (Pcs)"]' });

  const selectedEntry = useMemo(
    () => inspectableRows.find((r) => r.assignment.id === selectedAssignmentId) ?? inspectableRows[0],
    [inspectableRows, selectedAssignmentId]
  );

  const patchDraft = (patch: Partial<FinalQcDraft>) => {
    if (inlineSavedSummary) setInlineSavedSummary(null);
    if (lastSavedSteamMotifId) setLastSavedSteamMotifId(null);
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const resetDraftInputs = () => {
    setDraft(EMPTY_FINAL_QC_DRAFT);
    setSelectedBtnAssignmentId('');
    setDraftSeq((s) => s + 1);
    setDraftNonce(createCollisionSafeNonce());
  };

  const selectAssignmentRow = (assignmentId: string, spkMotifId?: string) => {
    setSelectedAssignmentId(assignmentId);
    if (spkMotifId) {
      lastExternalMotifRef.current = spkMotifId;
      onSelectSpkMotifId?.(spkMotifId);
    }
    setQcFormRevealSeq((s) => s + 1);
  };

  useEffect(() => {
    if (!selectedSpkMotifId || selectedSpkMotifId === lastExternalMotifRef.current) return;
    lastExternalMotifRef.current = selectedSpkMotifId;
    const preferred =
      inspectableRows.find((r) => r.assignment.spkMotifId === selectedSpkMotifId && r.uninspectedPcs > 0) ??
      inspectableRows.find((r) => r.assignment.spkMotifId === selectedSpkMotifId);
    if (preferred) setSelectedAssignmentId(preferred.assignment.id);
  }, [selectedSpkMotifId, inspectableRows]);

  useEffect(() => {
    if (!inspectableRows.some((r) => r.assignment.id === selectedAssignmentId)) {
      setSelectedAssignmentId(inspectableRows.find((r) => r.uninspectedPcs > 0)?.assignment.id ?? inspectableRows[0]?.assignment.id ?? '');
    }
  }, [inspectableRows, selectedAssignmentId]);

  useEffect(() => {
    if (!selectedEntry) return;
    resetDraftInputs();
    setInlineSavedSummary(null);
    setLastSavedSteamMotifId(null);
    clearSubmitError();
  }, [selectedEntry?.assignment.id, clearSubmitError]);

  const activeSa = selectedEntry?.assignment;
  const uninspectedCap = selectedEntry?.uninspectedPcs ?? 0;
  const nextPendingRow = useMemo(
    () => inspectableRows.find((r) => r.uninspectedPcs > 0 && r.assignment.id !== activeSa?.id),
    [inspectableRows, activeSa?.id]
  );
  const activeSpk = activeSa ? spks.find((s) => s.id === activeSa.spkId) : undefined;
  const activeModel = activeSpk ? models.find((m) => m.id === activeSpk.modelId) : undefined;
  const activeSm = activeSa ? spkMotifs.find((m) => m.id === activeSa.spkMotifId) : undefined;
  const activeMotif = activeSm ? fabricMotifs.find((f) => f.id === activeSm.motifId) : undefined;
  const activeWorker = activeSa ? workers.find((w) => w.id === activeSa.workerId) : undefined;
  const permakBalanceMeters = useMemo(
    () => (activeSm ? remnantPermakStocks.find((r) => r.motifId === activeSm.motifId)?.balanceMeters ?? 0 : 0),
    [activeSm, remnantPermakStocks]
  );

  const buttoningFifoStatuses = useMemo(
    () => computeButtoningBatchFifoStatuses({ buttoningAssignments, qcInspections, pieceRateLedger }),
    [buttoningAssignments, qcInspections, pieceRateLedger]
  );

  const resolvedPreferredBtnId = useMemo(() => {
    if (!activeSa || !selectedBtnAssignmentId) return undefined;
    const match = buttoningAssignments.find((b) => b.id === selectedBtnAssignmentId && b.spkMotifId === activeSa.spkMotifId);
    if (!match || (buttoningFifoStatuses.get(match.id)?.remainingPcs ?? match.qtyPcs) <= 0) return undefined;
    return match.id;
  }, [activeSa, selectedBtnAssignmentId, buttoningAssignments, buttoningFifoStatuses]);

  const maxButtonedAvailableForGradeA = useMemo(() => {
    if (!activeSa || !activeSpk || activeSpk.titikKancing <= 0) return uninspectedCap;
    return buttoningAssignments
      .filter((b) => b.spkMotifId === activeSa.spkMotifId)
      .reduce((sum, b) => sum + (buttoningFifoStatuses.get(b.id)?.remainingPcs ?? b.qtyPcs), 0);
  }, [activeSa, activeSpk, uninspectedCap, buttoningAssignments, buttoningFifoStatuses]);

  const otherActionedPcs = reworkSeamPcs + reworkPanelPcs + gradeBKainPcs + gradeBJahitPcs + rejectTailorPcs;
  const fillableGradeA = Math.max(0, Math.min(uninspectedCap - otherActionedPcs, maxButtonedAvailableForGradeA));
  const totalActioned = passedGradeAPcs + reworkSeamPcs + reworkPanelPcs + totalGradeB + rejectTailorPcs;
  const panelReworkBlocked = reworkPanelPcs > 0 && (permakBalanceMeters <= 0 || permakMetersUsed <= 0 || permakMetersUsed > permakBalanceMeters + 1e-6);

  const liveValidation = useMemo(() => {
    if (!activeSa || !activeSm || !activeSpk) return null;
    return validateQcInspectionInput({
      assignment: activeSa, motifId: activeSm.motifId, titikKancing: activeSpk.titikKancing,
      buttoningAssignments, qcInspections, pieceRateLedger, remnantStocks: remnantPermakStocks,
      passedGradeAPcs, reworkSeamPcs, reworkPanelPcs, permakMetersUsed, gradeBKainPcs, gradeBJahitPcs, rejectTailorPcs,
    });
  }, [activeSa, activeSm, activeSpk, buttoningAssignments, qcInspections, pieceRateLedger, remnantPermakStocks, passedGradeAPcs, reworkSeamPcs, reworkPanelPcs, permakMetersUsed, gradeBKainPcs, gradeBJahitPcs, rejectTailorPcs]);

  const routePanelReworkToGradeB = (kind: 'habis_bahan' | 'kesalahan_penjahit') => {
    const gradeBPatch = buildGradeBDraftPatch(
      draft,
      kind === 'habis_bahan'
        ? { habisBahanPcs: effGradeB.habisBahanPcs + reworkPanelPcs }
        : { kesalahanPenjahitPcs: effGradeB.kesalahanPenjahitPcs + reworkPanelPcs },
    );
    patchDraft({ reworkPanelPcs: 0, permakMetersUsed: 0, ...gradeBPatch });
  };

  const handleConfirmQc = () => {
    if (!activeSa) return;
    const summary = buildFinalQcSavedSummary(draft, uninspectedCap);
    const savedPassedA = passedGradeAPcs;
    const savedMotifId = activeSa.spkMotifId;
    const idempotencyKey = buildQcDraftIdempotencyKey(activeSa.id, draftNonce);
    runConfirmedMutation({
      mutate: () =>
        onRecordQcInspection({
          sewingAssignmentId: activeSa.id, buttoningAssignmentId: resolvedPreferredBtnId,
          passedGradeAPcs, reworkSeamPcs, reworkPanelPcs, permakMetersUsed: reworkPanelPcs > 0 ? permakMetersUsed : 0,
          gradeBKainPcs, gradeBJahitPcs,
          ...(totalGradeB > 0
            ? { gradeBReason: effGradeB.primaryReason, gradeBReasonBreakdown: effGradeB.breakdown, gradeBReasonNote: gradeBReasonNote.trim() || undefined }
            : {}),
          ...(rejectTailorPcs > 0 ? { rejectTailorPcs, rejectReasonNote: rejectReasonNote.trim() || undefined } : {}),
          idempotencyKey, notes: notes.trim() || undefined,
        }),
      onConfirmed: (res) => {
        setConfirmQcOpen(false);
        resetDraftInputs();
        setInlineSavedSummary(summary);
        setLastSavedSteamMotifId(savedPassedA > 0 ? savedMotifId : null);
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => onFeedback({ ok: false, text: msg }),
    });
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <QcQueueSidebar
          canWrite={canWrite} rows={inspectableRows} selectedId={activeSa?.id}
          spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs} workers={workers}
          onSelect={(id) => selectAssignmentRow(id, inspectableRows.find((r) => r.assignment.id === id)?.assignment.spkMotifId)}
          onJumpToForm={() => setQcFormRevealSeq((s) => s + 1)}
        />

        {canWrite && (
        <div id="alora-qc-form" ref={qcFormRef} className="scroll-mt-28 rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2.5">
              {activeSpk ? (
                <EntityThumbnail src={activeModel?.samplePhotoUrl} alt={activeModel?.modelName ?? activeSpk.spkCode} secondaryItems={buildSpkMotifSwatchStack({ spkId: activeSpk.id, spkMotifs, fabricMotifs, activeMotifId: activeMotif?.id })} fallbackCode={activeModel?.modelCode} size="md" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-alora-navy" />
              )}
              <div>
                <h2 className="alora-type-subheading">Sortir Grade A / B &amp; Permak</h2>
                {activeSpk && (
                  <p className="alora-type-caption"><span className="font-mono font-semibold text-alora-navy">{activeSpk.spkCode}</span> • {activeWorker?.fullName} • {activeMotif?.motifName}</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-alora-navy px-2.5 py-0.5 text-xs font-bold tabular-nums text-white">Belum Diperiksa QC: {uninspectedCap} Pcs</span>
              <StatusBadge label={`Permak: ${formatQty(permakBalanceMeters, 'm')}`} tone={permakBalanceMeters > 0 ? 'gold' : 'danger'} />
            </div>
          </div>

          {inspectableRows.length === 0 ? (
            <div className="p-4">
              <EmptyState title="Belum ada garapan penjahit yang siap diperiksa Final QC." description="Pilih atau bagikan garapan jahit terlebih dahulu untuk mulai sortir Grade A/B." />
            </div>
          ) : uninspectedCap <= 0 ? (
            <div className="space-y-3 p-6 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-alora-success-badge text-alora-success">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-[#14171A]">Seluruh garapan penjahit ini telah selesai diperiksa Final QC.</p>
              {inlineSavedSummary && (
                <div className="mx-auto max-w-md rounded-xl border border-alora-success-border bg-alora-success-soft px-3.5 py-2 text-xs font-medium text-alora-success-ink">{inlineSavedSummary}</div>
              )}
              {(nextPendingRow || (lastSavedSteamMotifId && onProceedToSteam)) && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {lastSavedSteamMotifId && onProceedToSteam && (
                    <button type="button" onClick={() => onProceedToSteam(lastSavedSteamMotifId)} className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light">
                      <Flame className="h-3.5 w-3.5 text-alora-gold-light" /> Lanjut ke Uap &amp; Serah Terima
                    </button>
                  )}
                  {nextPendingRow && (
                    <button
                      type="button"
                      onClick={() => selectAssignmentRow(nextPendingRow.assignment.id, nextPendingRow.assignment.spkMotifId)}
                      className={`inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold ${
                        lastSavedSteamMotifId && onProceedToSteam
                          ? 'border border-alora-border-strong bg-white text-alora-navy hover:bg-alora-linen'
                          : 'bg-alora-navy text-white hover:bg-alora-navy-light'
                      }`}
                    >
                      Pilih Garapan Berikutnya
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
          <form
            key={draftSeq}
            onSubmit={(e) => {
              e.preventDefault();
              if (!canWrite || isSubmitting || !liveValidation?.ok) {
                if (liveValidation && !liveValidation.ok) onFeedback({ ok: false, text: liveValidation.message });
                return;
              }
              clearSubmitError();
              setConfirmQcOpen(true);
            }}
            className="space-y-4 p-4 sm:p-5"
          >
            {activeSpk && activeSa && (
              <FinalQcButtoningSelector
                titikKancing={activeSpk.titikKancing} spkMotifId={activeSa.spkMotifId}
                buttoningAssignments={buttoningAssignments} qcInspections={qcInspections}
                pieceRateLedger={pieceRateLedger} motif={activeMotif} workers={workers}
                value={selectedBtnAssignmentId} onChange={setSelectedBtnAssignmentId} disabled={!canWrite || uninspectedCap <= 0}
              />
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-alora-success-border bg-alora-success-soft p-3.5">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="final-qc-grade-a" className="block text-xs font-bold text-alora-success-ink">Lolos Grade A (Pcs)</label>
                  {canWrite && uninspectedCap > 0 && (
                    <button
                      type="button" disabled={fillableGradeA <= 0} onClick={() => patchDraft({ passedGradeAPcs: fillableGradeA })}
                      className="inline-flex min-h-10 items-center rounded-lg border border-alora-success-border bg-white px-3 py-1.5 text-xs font-semibold tabular-nums text-alora-success-ink hover:bg-alora-success-soft disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Isi Sisa ({fillableGradeA})
                    </button>
                  )}
                </div>
                <NumericInput id="final-qc-grade-a" name="passedGradeAPcs" value={passedGradeAPcs} onChange={(v) => patchDraft({ passedGradeAPcs: v })} min={0} max={uninspectedCap} showStepper disabled={!canWrite || uninspectedCap <= 0} ariaLabel="Lolos Grade A (Pcs)" inputClassName="rounded-xl border-alora-success-border font-bold text-[#14171A]" />
              </div>
              <div className="rounded-xl border border-alora-border bg-alora-linen p-3.5">
                <label htmlFor="final-qc-rework-seam" className="mb-1 block text-xs font-bold text-[#14171A]">Rework Jahitan (0m)</label>
                <NumericInput id="final-qc-rework-seam" name="reworkSeamPcs" value={reworkSeamPcs} onChange={(v) => patchDraft({ reworkSeamPcs: v })} min={0} max={uninspectedCap} showStepper disabled={!canWrite || uninspectedCap <= 0} ariaLabel="Rework Jahitan (Pcs)" inputClassName="rounded-xl font-bold text-[#14171A]" />
              </div>
            </div>

            <QcPanelReworkSection
              canWrite={canWrite} uninspectedCap={uninspectedCap} reworkPanelPcs={reworkPanelPcs}
              permakMetersUsed={permakMetersUsed} permakBalanceMeters={permakBalanceMeters}
              panelReworkBlocked={panelReworkBlocked}
              onChangeReworkPanelPcs={(v) => patchDraft({ reworkPanelPcs: v })}
              onChangePermakMetersUsed={(v) => patchDraft({ permakMetersUsed: v })}
              onRouteToGradeB={routePanelReworkToGradeB}
            />

            <QcGradeBAndRejectSection canWrite={canWrite} uninspectedCap={uninspectedCap} draft={draft} onPatchDraft={patchDraft} />

            <div>
              <label htmlFor="final-qc-notes" className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan QC (Opsional)</label>
              <MarqueeTextInput id="final-qc-notes" name="qcNotes" type="text" autoComplete="off" disabled={!canWrite || uninspectedCap <= 0} value={notes} onChange={(e) => patchDraft({ notes: e.target.value })} placeholder="Catatan hasil sortir..." className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60" />
            </div>

            {inlineSavedSummary && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-alora-success-border bg-alora-success-soft px-3.5 py-2.5 text-xs font-medium text-alora-success-ink">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-alora-success" />
                  <span>{inlineSavedSummary}</span>
                </div>
                {lastSavedSteamMotifId && onProceedToSteam && (
                  <button type="button" onClick={() => onProceedToSteam(lastSavedSteamMotifId)} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-alora-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-alora-navy-light">
                    <Flame className="h-3.5 w-3.5 text-alora-gold-light" /> Lanjut ke Uap &amp; Serah Terima
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-alora-border pt-3">
              <div className="text-xs tabular-nums">
                Total Input:{' '}
                <strong className={totalActioned > uninspectedCap ? 'text-alora-danger' : 'text-[#14171A]'}>{totalActioned} / {uninspectedCap} Pcs</strong>
                {liveValidation && !liveValidation.ok && totalActioned > 0 && (
                  <div className="mt-0.5 text-xs font-medium text-alora-danger">{liveValidation.message}</div>
                )}
              </div>
              {canWrite && (
                <button type="submit" disabled={!liveValidation?.ok || panelReworkBlocked || isSubmitting} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-alora-navy px-5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45">
                  <CheckCircle2 className="h-4 w-4" /> Simpan Hasil QC
                </button>
              )}
            </div>
          </form>
          )}
        </div>
        )}
      </div>

      <GradeBBatchPrintCard canPrintQr={canPrintQr} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs} fgBatches={fgBatches} onPrintThermalLabels={onPrintThermalLabels} />
      <CustomerReturnQcCard canWrite={canWrite} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs} customerReturns={customerReturns} fgBatches={fgBatches} onResolveCustomerReturnQc={onResolveCustomerReturnQc} onFeedback={onFeedback} afterServerConfirm={afterServerConfirm} />
      <QcInspectionHistoryTable qcInspections={qcInspections} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs} sewingAssignments={sewingAssignments} workers={workers} />

      {canWrite && (
        <ConfirmDialog
          open={confirmQcOpen} title="Simpan Hasil Final QC?"
          description="Grade A masuk antrean Uap, Grade B masuk antrean batch Gudang Jadi Grade B, sedangkan Reject (Tanggung Jawab Penjahit) tercatat Rp 0 dan mengirim pengingat ke Finance."
          details={buildFinalQcConfirmDetails(draft)} isSubmitting={isSubmitting} errorMessage={submitError}
          onConfirm={handleConfirmQc}
          onCancel={() => { if (isSubmitting) return; clearSubmitError(); setConfirmQcOpen(false); }}
        />
      )}
    </div>
  );
};
