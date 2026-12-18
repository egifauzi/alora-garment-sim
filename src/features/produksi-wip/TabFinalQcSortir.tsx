import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, RotateCcw, ShieldCheck, X } from 'lucide-react';
import {
  isMultiWarehouseEnabled, type ActionResult, type ButtoningAssignment, type CustomerReturn, type FabricMotif, type FgTrackingMode, type FinishedGoodsBatch, type FinishedGoodsUnit, type GarmentGrade, type GarmentSize, type MasterModel, type PieceRateLedgerRow, type ProductionSpk, type QcInProcessLog, type QcInspection, type QcSizeCell, type QcSizeMatrix, type RemnantPermakStock, type SewingAssignment, type SpkMotifItem, type WarehouseSite, type Worker,
} from '../../types';
import type { RecordQcInspectionPayload } from '../../store/storeTypes';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { computeButtoningBatchFifoStatuses } from '../../domain/buttoningFifoEngine';
import { formatQcGradeBBreakdownLabel } from '../../domain/qcGradeBHelper';
import {
  aggregateQcSizeMatrix, computeOpenReworkQueue, createEmptyQcSizeMatrix,
  formatSizeCountsCompact, getActiveSpkMotifSizes, validateReworkResolution, type OpenReworkQueueItem,
} from '../../domain/qcSizeAndReworkEngine';
import { getUninspectedAssignmentPcs } from '../../domain/quotaGuards';
import { getAssignmentQcRemainingSummary } from '../../domain/sewingSizeQuotaHelper';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { formatQty } from '../../utils/formatters';
import { buildQcDraftIdempotencyKey, createCollisionSafeNonce } from '../../utils/idGenerator';
import {
  ConfirmDialog, EmptyState, EntityThumbnail, MarqueeTextInput, StatusBadge,
  buildSpkMotifSwatchStack, type ThermalLabelItem,
} from '../../components/shared';
import { CustomerReturnQcCard } from './CustomerReturnQcCard';
import { FinalQcButtoningSelector } from './FinalQcButtoningSelector';
import { GradeBBatchPrintCard } from './GradeBBatchPrintCard';
import {
  buildClearedGradeBDraftPatch, buildClearedZeroCategoryDraftPatch, buildFinalQcSavedSummary, buildMatrixQcConfirmDetails, buildRecordQcMatrixPayload,
  computeResolvesReworkBySize, EMPTY_FINAL_QC_DRAFT, evaluateMatrixQcValidation,
  QcGradeBAndRejectSection, resolveEffectiveGradeBDraftCounts, type FinalQcDraft,
} from './QcGradeBAndRejectSection';
import { QcEvidencePhotoSection } from './QcEvidenceThumbnails';
import { QcPostSaveActions } from './QcPostSaveActions';
import { QcInspectionHistoryTable, QcQueueSidebar, sortQcQueueRows } from './QcQueueSidebar';
import { QcReworkQueueCard } from './QcReworkQueueCard';
import { QcSizeMatrixSection } from './QcSizeMatrixSection';
import { QcOversizeReasonField } from './QcOversizeReasonField';
import { computeQcOversizeWarnings } from './qcOversizeHelpers';
import { buildThermalLabelsForBatch } from './SteamBatchHistoryCard';

export interface TabFinalQcSortirProps {
  canWrite: boolean; canPrintQr?: boolean; spks: ProductionSpk[]; spkMotifs: SpkMotifItem[];
  models: MasterModel[]; fabricMotifs: FabricMotif[]; workers: Worker[];
  sewingAssignments: SewingAssignment[]; buttoningAssignments: ButtoningAssignment[];
  qcInProcessLogs?: QcInProcessLog[]; qcInspections: QcInspection[]; pieceRateLedger?: PieceRateLedgerRow[];
  remnantPermakStocks: RemnantPermakStock[]; customerReturns: CustomerReturn[];
  fgBatches: FinishedGoodsBatch[]; fgUnits?: FinishedGoodsUnit[]; warehouses?: readonly WarehouseSite[];
  selectedSpkMotifId?: string; onSelectSpkMotifId?: (spkMotifId: string) => void;
  onProceedToSteam?: (spkMotifId: string) => void; onProceedToLabelTab?: (spkMotifId: string) => void;
  onRecordQcInspection: (params: RecordQcInspectionPayload) => ActionResult<QcInspection>;
  onResolveCustomerReturnQc: (params: { returnId: string; finalGrade: GarmentGrade }) => ActionResult;
  onPrintThermalLabels: (items: ThermalLabelItem[]) => void;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

export const TabFinalQcSortir: React.FC<TabFinalQcSortirProps> = ({
  canWrite, canPrintQr = true, spks, spkMotifs, models, fabricMotifs, workers,
  sewingAssignments, buttoningAssignments, qcInProcessLogs = [], qcInspections, pieceRateLedger, remnantPermakStocks,
  customerReturns, fgBatches, fgUnits = [], warehouses: warehousesProp, selectedSpkMotifId, onSelectSpkMotifId,
  onProceedToSteam, onProceedToLabelTab, onRecordQcInspection, onResolveCustomerReturnQc,
  onPrintThermalLabels, onFeedback, afterServerConfirm,
}) => {
  const optionalStore = useOptionalAloraStore();
  const showWh = optionalStore ? isMultiWarehouseEnabled(optionalStore.companySettings) : true;
  const warehouses = warehousesProp ?? optionalStore?.warehouses;
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } = useConfirmedMutation(afterServerConfirm);
  const proceedToLabelTab = onProceedToLabelTab ?? onProceedToSteam;
  const inspectableRows = useMemo(
    () => sortQcQueueRows(sewingAssignments.map((sa) => ({ assignment: sa, uninspectedPcs: getUninspectedAssignmentPcs(sa, qcInspections) }))),
    [sewingAssignments, qcInspections],
  );
  const openReworkItems = useMemo(() => computeOpenReworkQueue({ sewingAssignments, qcInspections }), [sewingAssignments, qcInspections]);

  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>(() => {
    const pref = selectedSpkMotifId ? (inspectableRows.find((r) => r.assignment.spkMotifId === selectedSpkMotifId && r.uninspectedPcs > 0) ?? inspectableRows.find((r) => r.assignment.spkMotifId === selectedSpkMotifId)) : undefined;
    return pref?.assignment.id ?? inspectableRows.find((r) => r.uninspectedPcs > 0)?.assignment.id ?? sewingAssignments[0]?.id ?? '';
  });
  const [reworkModeAssignmentId, setReworkModeAssignmentId] = useState<string | null>(null);
  const [selectedBtnAssignmentId, setSelectedBtnAssignmentId] = useState<string>('');
  const [sizeMatrix, setSizeMatrix] = useState<QcSizeMatrix>(() => createEmptyQcSizeMatrix());
  const [draft, setDraft] = useState<FinalQcDraft>(EMPTY_FINAL_QC_DRAFT);
  const [fgTrackingMode, setFgTrackingMode] = useState<FgTrackingMode>('batch');
  const [fgRackLocation, setFgRackLocation] = useState<string>('BP-FG-A1');
  const [gradeBRackLocation, setGradeBRackLocation] = useState<string>('BP-FG-GRADE-B');
  const [rejectStorageLocation, setRejectStorageLocation] = useState<string>('BP-REJECT-01');
  const [confirmQcOpen, setConfirmQcOpen] = useState(false);
  const [draftSeq, setDraftSeq] = useState<number>(1);
  const [draftNonce, setDraftNonce] = useState<string>(() => createCollisionSafeNonce());
  const [inlineSavedSummary, setInlineSavedSummary] = useState<string | null>(null);
  const [lastSavedLabelMotifId, setLastSavedLabelMotifId] = useState<string | null>(null);
  const [lastGeneratedBatchIds, setLastGeneratedBatchIds] = useState<string[]>([]);
  const [qcFormRevealSeq, setQcFormRevealSeq] = useState(0);
  const [evidencePhotos, setEvidencePhotos] = useState<string[]>([]);
  const [showEvidenceError, setShowEvidenceError] = useState(false);
  const [oversizeReason, setOversizeReason] = useState('');
  const qcFormRef = useRef<HTMLDivElement | null>(null);
  const lastExternalMotifRef = useRef<string | undefined>(selectedSpkMotifId);

  useFormRevealAndFocus({ targetRef: qcFormRef, revealSeq: qcFormRevealSeq, firstFieldSelector: 'input[aria-label="Lolos Grade A (Pcs)"]' });
  const selectedEntry = useMemo(() => inspectableRows.find((r) => r.assignment.id === selectedAssignmentId) ?? inspectableRows[0], [inspectableRows, selectedAssignmentId]);
  const clearSavedNotice = () => { if (inlineSavedSummary) setInlineSavedSummary(null); if (lastSavedLabelMotifId) setLastSavedLabelMotifId(null); if (lastGeneratedBatchIds.length > 0) setLastGeneratedBatchIds([]); };
  const patchDraftSilent = (patch: Partial<FinalQcDraft>) => { setDraft((prev) => ({ ...prev, ...patch })); };
  const patchDraft = (patch: Partial<FinalQcDraft>) => { clearSavedNotice(); patchDraftSilent(patch); };
  const resetDraftInputs = () => { setDraft(EMPTY_FINAL_QC_DRAFT); setSizeMatrix(createEmptyQcSizeMatrix()); setSelectedBtnAssignmentId(''); setEvidencePhotos([]); setShowEvidenceError(false); setOversizeReason(''); setDraftSeq((s) => s + 1); setDraftNonce(createCollisionSafeNonce()); };
  const selectAssignmentRow = (assignmentId: string, spkMotifId?: string, enterRework = false) => {
    setSelectedAssignmentId(assignmentId); setReworkModeAssignmentId(enterRework ? assignmentId : null);
    if (spkMotifId) { lastExternalMotifRef.current = spkMotifId; onSelectSpkMotifId?.(spkMotifId); }
    setQcFormRevealSeq((s) => s + 1);
  };
  useEffect(() => {
    if (!selectedSpkMotifId || selectedSpkMotifId === lastExternalMotifRef.current) return;
    lastExternalMotifRef.current = selectedSpkMotifId;
    const pref = inspectableRows.find((r) => r.assignment.spkMotifId === selectedSpkMotifId && r.uninspectedPcs > 0) ?? inspectableRows.find((r) => r.assignment.spkMotifId === selectedSpkMotifId);
    if (pref) { setSelectedAssignmentId(pref.assignment.id); setReworkModeAssignmentId(null); }
  }, [selectedSpkMotifId, inspectableRows]);
  useEffect(() => {
    if (!inspectableRows.some((r) => r.assignment.id === selectedAssignmentId)) setSelectedAssignmentId(inspectableRows.find((r) => r.uninspectedPcs > 0)?.assignment.id ?? inspectableRows[0]?.assignment.id ?? '');
  }, [inspectableRows, selectedAssignmentId]);
  useEffect(() => {
    if (!selectedEntry) return;
    resetDraftInputs(); setInlineSavedSummary(null); setLastSavedLabelMotifId(null); setLastGeneratedBatchIds([]); clearSubmitError();
  }, [selectedEntry?.assignment.id, clearSubmitError]);

  const activeSa = selectedEntry?.assignment;
  const uninspectedCap = selectedEntry?.uninspectedPcs ?? 0;
  const nextPendingRow = useMemo(() => inspectableRows.find((r) => r.uninspectedPcs > 0 && r.assignment.id !== activeSa?.id), [inspectableRows, activeSa?.id]);
  const activeSpk = activeSa ? spks.find((s) => s.id === activeSa.spkId) : undefined;
  const activeModel = activeSpk ? models.find((m) => m.id === activeSpk.modelId) : undefined;
  const activeSm = activeSa ? spkMotifs.find((m) => m.id === activeSa.spkMotifId) : undefined;
  const activeMotif = activeSm ? fabricMotifs.find((f) => f.id === activeSm.motifId) : undefined;
  const activeWorker = activeSa ? workers.find((w) => w.id === activeSa.workerId) : undefined;
  const activeReworkItem = useMemo(() => (activeSa && reworkModeAssignmentId === activeSa.id ? openReworkItems.find((i) => i.sewingAssignmentId === activeSa.id) ?? null : null), [activeSa, reworkModeAssignmentId, openReworkItems]);
  const activeSizes = useMemo(() => getActiveSpkMotifSizes(activeSm), [activeSm]);
  const tailorRemainingSummary = useMemo(() => (activeSa ? getAssignmentQcRemainingSummary(activeSa, qcInspections) : undefined), [activeSa, qcInspections]);
  const tailorRemainingBySize = tailorRemainingSummary?.hasTypedBreakdown ? tailorRemainingSummary.remainingBySize : undefined;
  const qcOversizeWarnings = useMemo(() => computeQcOversizeWarnings(activeSizes, sizeMatrix, tailorRemainingBySize), [activeSizes, sizeMatrix, tailorRemainingBySize]);
  const permakBalanceMeters = useMemo(() => (activeSm ? remnantPermakStocks.find((r) => r.motifId === activeSm.motifId)?.balanceMeters ?? 0 : 0), [activeSm, remnantPermakStocks]);
  const buttoningFifoStatuses = useMemo(() => computeButtoningBatchFifoStatuses({ buttoningAssignments, qcInspections, pieceRateLedger }), [buttoningAssignments, qcInspections, pieceRateLedger]);
  const resolvedPreferredBtnId = useMemo(() => {
    if (!activeSa || !selectedBtnAssignmentId) return undefined;
    const match = buttoningAssignments.find((b) => b.id === selectedBtnAssignmentId && b.spkMotifId === activeSa.spkMotifId);
    return match && (buttoningFifoStatuses.get(match.id)?.remainingPcs ?? match.qtyPcs) > 0 ? match.id : undefined;
  }, [activeSa, selectedBtnAssignmentId, buttoningAssignments, buttoningFifoStatuses]);

  const maxButtonedAvailableForGradeA = useMemo(() => {
    if (!activeSa || !activeSpk || activeSpk.titikKancing <= 0) return uninspectedCap;
    return buttoningAssignments.filter((b) => b.spkMotifId === activeSa.spkMotifId).reduce((sum, b) => sum + (buttoningFifoStatuses.get(b.id)?.remainingPcs ?? b.qtyPcs), 0);
  }, [activeSa, activeSpk, uninspectedCap, buttoningAssignments, buttoningFifoStatuses]);

  const matrixSummary = useMemo(() => aggregateQcSizeMatrix(sizeMatrix), [sizeMatrix]);
  const { totalGradeA, totalGradeB, totalRework, totalReject } = matrixSummary;
  const effGradeB = useMemo(() => resolveEffectiveGradeBDraftCounts(draft), [draft]);
  const gradeBIncomplete = totalGradeB > 0 && effGradeB.totalGradeB !== totalGradeB;
  const gradeBCustomLabelMissing = totalGradeB > 0 && effGradeB.lainnyaPcs > 0 && !(draft.gradeBCustomReasonLabel?.trim());
  const evidenceRequired = totalGradeB > 0 || totalRework > 0 || totalReject > 0;
  const evidenceMissing = evidenceRequired && evidencePhotos.length === 0;
  const effectivePermakMeters = totalRework > 0 ? draft.permakMetersUsed : 0;
  const permakExceeded = totalRework > 0 && effectivePermakMeters > permakBalanceMeters + 1e-6;
  const fillableGradeA = Math.max(0, Math.min(uninspectedCap - (totalRework + totalGradeB + totalReject), maxButtonedAvailableForGradeA));
  const finalizedTotal = totalGradeA + totalGradeB + totalReject;
  const totalActioned = finalizedTotal + totalRework;
  const resolvesReworkBySize = useMemo(() => computeResolvesReworkBySize(activeReworkItem, sizeMatrix, finalizedTotal), [activeReworkItem, sizeMatrix, finalizedTotal]);
  const resolvesReworkPcs = useMemo(() => (resolvesReworkBySize ? Object.values(resolvesReworkBySize).reduce((s, v) => s + (v ?? 0), 0) : 0), [resolvesReworkBySize]);
  const reworkValidation = useMemo(() => (activeSa && (activeReworkItem || resolvesReworkBySize) ? validateReworkResolution({ assignment: activeSa, qcInspections, resolvedTotal: resolvesReworkPcs, resolvedBySize: resolvesReworkBySize ?? {}, finalizedTotal }) : null), [activeSa, activeReworkItem, resolvesReworkBySize, qcInspections, resolvesReworkPcs, finalizedTotal]);
  const reworkInvalid = Boolean(reworkValidation && !reworkValidation.ok);
  const liveValidation = useMemo(() => evaluateMatrixQcValidation({ activeSa, activeSm, activeSpk, summary: matrixSummary, draft, effGradeB, permakBalanceMeters, buttoningAssignments, qcInspections, pieceRateLedger, remnantPermakStocks, resolvesReworkPcs }), [activeSa, activeSm, activeSpk, matrixSummary, draft, effGradeB, permakBalanceMeters, buttoningAssignments, qcInspections, pieceRateLedger, remnantPermakStocks, resolvesReworkPcs]);
  const inlineError = (liveValidation && !liveValidation.ok && totalActioned > 0 ? liveValidation.message : null) ?? (reworkValidation && !reworkValidation.ok ? reworkValidation.message : null);
  useEffect(() => { setDraft((prev) => { const p = buildClearedZeroCategoryDraftPatch(prev, { totalGradeB, totalRework, totalReject }); return p ? { ...prev, ...p } : prev; }); if (!evidenceRequired) setShowEvidenceError(false); }, [totalGradeB, totalRework, totalReject, evidenceRequired]);

  const lastGeneratedBatches = useMemo(() => fgBatches.filter((b) => lastGeneratedBatchIds.includes(b.id)), [fgBatches, lastGeneratedBatchIds]);
  const gradeBCount = useMemo(() => fgBatches.filter((b) => b.grade === 'B').length, [fgBatches]);
  const handlePrintGeneratedBatches = () => {
    const items = lastGeneratedBatches.flatMap((batch) =>
      buildThermalLabelsForBatch({ batch, units: fgUnits.filter((u) => u.batchId === batch.id), spks, spkMotifs, models, fabricMotifs, warehouses, warehouseCode: showWh ? undefined : '' }),
    );
    if (items.length > 0) onPrintThermalLabels(items);
  };

  const handleChangeCell = (size: GarmentSize, field: keyof QcSizeCell, value: number) => {
    clearSavedNotice(); setSizeMatrix((prev) => ({ ...prev, [size]: { ...prev[size], [field]: value } }));
  };
  const handleFillSizeGradeA = (size: GarmentSize, addQty: number) => {
    if (!activeSa || addQty <= 0) return;
    clearSavedNotice();
    setSizeMatrix((prev) => ({ ...prev, [size]: { ...prev[size], gradeA: prev[size].gradeA + addQty } }));
  };
  const handleFastFillGradeA = () => {
    if (activeSizes.length !== 1) return;
    handleFillSizeGradeA(activeSizes[0], Math.max(0, fillableGradeA - totalGradeA));
  };
  const gradeBReasonLabel = totalGradeB > 0
    ? (formatQcGradeBBreakdownLabel({ gradeBReason: effGradeB.primaryReason, gradeBReasonBreakdown: effGradeB.breakdown, gradeBCustomReasonLabel: draft.gradeBCustomReasonLabel }) ?? undefined)
    : undefined;
  const confirmDetails = useMemo(() => buildMatrixQcConfirmDetails({ summary: matrixSummary, permakMetersUsed: effectivePermakMeters, fgTrackingMode, fgRackLocation, gradeBRackLocation, rejectStorageLocation, resolvesReworkBySize, gradeBReasonLabel }), [matrixSummary, effectivePermakMeters, fgTrackingMode, fgRackLocation, gradeBRackLocation, rejectStorageLocation, resolvesReworkBySize, gradeBReasonLabel]);

  const handleConfirmQc = () => {
    if (!activeSa || gradeBIncomplete || gradeBCustomLabelMissing) return;
    const summaryDraft: FinalQcDraft = { ...draft, ...(totalGradeB === 0 ? buildClearedGradeBDraftPatch(draft) : {}), passedGradeAPcs: totalGradeA, reworkSeamPcs: totalRework > 0 && effectivePermakMeters <= 0 ? totalRework : 0, reworkPanelPcs: totalRework > 0 && effectivePermakMeters > 0 ? totalRework : 0, permakMetersUsed: effectivePermakMeters, gradeBKainPcs: totalGradeB === 0 ? 0 : effGradeB.gradeBKainPcs, gradeBJahitPcs: totalGradeB === 0 ? 0 : effGradeB.gradeBJahitPcs, gradeBReason: totalGradeB === 0 ? 'cacat_kain_supplier' : effGradeB.primaryReason, rejectTailorPcs: totalReject };
    const summary = buildFinalQcSavedSummary(summaryDraft, uninspectedCap);
    const savedHasOutput = totalGradeA + totalGradeB + totalReject > 0;
    const savedMotifId = activeSa.spkMotifId;
    const idempotencyKey = buildQcDraftIdempotencyKey(activeSa.id, draftNonce);

    runConfirmedMutation({
      mutate: () =>
        onRecordQcInspection(buildRecordQcMatrixPayload({
          sewingAssignmentId: activeSa.id, buttoningAssignmentId: resolvedPreferredBtnId,
          draft, effGradeB, summary: matrixSummary, sizeMatrix, resolvesReworkBySize,
          evidencePhotos, fgTrackingMode, fgRackLocation, gradeBRackLocation, rejectStorageLocation, idempotencyKey,
          oversizeReason: qcOversizeWarnings.length > 0 ? oversizeReason : undefined,
        })),
      onConfirmed: (res) => {
        setConfirmQcOpen(false); resetDraftInputs(); setReworkModeAssignmentId(null);
        setInlineSavedSummary(summary); setLastGeneratedBatchIds(res.data?.generatedBatchIds ?? []);
        setLastSavedLabelMotifId(savedHasOutput ? savedMotifId : null); onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => onFeedback({ ok: false, text: msg }),
    });
  };

  const renderPostSaveActions = () => (
    <QcPostSaveActions
      printableBatchCount={lastGeneratedBatches.length} canPrintQr={canPrintQr} onPrint={handlePrintGeneratedBatches}
      labelMotifId={lastSavedLabelMotifId} onOpenLabelTab={proceedToLabelTab}
      hasNextPending={Boolean(nextPendingRow)}
      onPickNext={() => nextPendingRow && selectAssignmentRow(nextPendingRow.assignment.id, nextPendingRow.assignment.spkMotifId)}
    />
  );

  return (
    <div className="space-y-5">
      <QcReworkQueueCard
        canWrite={canWrite} openReworkItems={openReworkItems} activeReworkAssignmentId={activeReworkItem?.sewingAssignmentId}
        spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs} workers={workers}
        onInspectRework={(item: OpenReworkQueueItem) => selectAssignmentRow(item.sewingAssignmentId, item.spkMotifId, true)}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <QcQueueSidebar
          canWrite={canWrite} rows={inspectableRows} selectedId={activeSa?.id}
          spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs} workers={workers}
          qcInProcessLogs={qcInProcessLogs} qcInspections={qcInspections}
          onSelect={(id) => selectAssignmentRow(id, inspectableRows.find((r) => r.assignment.id === id)?.assignment.spkMotifId)}
          onJumpToForm={() => setQcFormRevealSeq((s) => s + 1)}
        />

        {canWrite ? (
          <div id="alora-qc-form" ref={qcFormRef} className="scroll-mt-28 rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-2.5">
                {activeSpk ? (
                  <EntityThumbnail src={activeModel?.samplePhotoUrl} alt={activeModel?.modelName ?? activeSpk.spkCode} secondaryItems={buildSpkMotifSwatchStack({ spkId: activeSpk.id, spkMotifs, fabricMotifs, activeMotifId: activeMotif?.id })} fallbackCode={activeModel?.modelCode} size="md" />
                ) : <ShieldCheck className="h-4 w-4 text-alora-navy" />}
                <div>
                  <h2 className="alora-type-subheading">Sortir Grade A / B, Rework &amp; Reject</h2>
                  {activeSpk ? <p className="alora-type-caption"><span className="font-mono font-semibold text-alora-navy">{activeSpk.spkCode}</span> • {activeWorker?.fullName} • {activeMotif?.motifName}</p> : null}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-alora-navy px-2.5 py-0.5 text-xs font-bold tabular-nums text-white">Belum Diperiksa QC: {uninspectedCap} Pcs</span>
                <StatusBadge label={`Permak: ${formatQty(permakBalanceMeters, 'm')}`} tone={permakBalanceMeters > 0 ? 'gold' : 'neutral'} />
              </div>
            </div>

            {inspectableRows.length === 0 ? (
              <div className="p-4"><EmptyState title="Belum ada garapan penjahit yang siap diperiksa Final QC." description="Pilih atau bagikan garapan jahit terlebih dahulu untuk mulai sortir Grade A/B." /></div>
            ) : uninspectedCap <= 0 ? (
              <div className="space-y-3 p-6 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-alora-success-badge text-alora-success"><CheckCircle2 className="h-5 w-5" /></div>
                <p className="text-sm font-semibold text-[#14171A]">Seluruh garapan penjahit ini telah selesai diperiksa Final QC.</p>
                {inlineSavedSummary ? <div className="mx-auto max-w-md rounded-xl border border-alora-success-border bg-alora-success-soft px-3.5 py-2 text-xs font-medium text-alora-success-ink">{inlineSavedSummary}</div> : null}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {renderPostSaveActions()}
                </div>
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
                  if (activeSa && (activeReworkItem || resolvesReworkBySize)) {
                    const rwCheck = validateReworkResolution({ assignment: activeSa, qcInspections, resolvedTotal: resolvesReworkPcs, resolvedBySize: resolvesReworkBySize ?? {}, finalizedTotal });
                    if (!rwCheck.ok) { onFeedback({ ok: false, text: rwCheck.message }); return; }
                  }
                  if (evidenceMissing) { setShowEvidenceError(true); onFeedback({ ok: false, text: 'Foto bukti wajib diisi minimal 1 foto untuk Grade B, Rework, atau Reject.' }); return; }
                  clearSubmitError(); setConfirmQcOpen(true);
                }}
                className="space-y-4 p-4 sm:p-5"
              >
                {activeReworkItem ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-alora-warning-border bg-alora-warning-soft px-3.5 py-2.5 text-xs text-alora-warning-ink">
                    <div className="flex items-start gap-2">
                      <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-alora-warning" aria-hidden="true" />
                      <span>
                        <strong>Memeriksa Hasil Rework: {activeWorker?.fullName ?? activeReworkItem.workerId}</strong> ({formatSizeCountsCompact(activeReworkItem.openReworkBySize) || `${activeReworkItem.openReworkPcs} Pcs`}) - masukkan hasil akhir ke Grade A, Grade B, atau Reject.
                      </span>
                    </div>
                    <button type="button" onClick={() => setReworkModeAssignmentId(null)} className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1 rounded-lg border border-alora-warning-border bg-white px-2.5 py-1 text-xs font-semibold text-alora-warning-ink hover:bg-alora-linen">
                      <X className="h-3.5 w-3.5" aria-hidden="true" /> Keluar Mode Rework
                    </button>
                  </div>
                ) : null}

                {activeSpk && activeSa ? (
                  <FinalQcButtoningSelector
                    titikKancing={activeSpk.titikKancing} spkMotifId={activeSa.spkMotifId}
                    buttoningAssignments={buttoningAssignments} qcInspections={qcInspections}
                    pieceRateLedger={pieceRateLedger} motif={activeMotif} workers={workers}
                    value={selectedBtnAssignmentId} onChange={setSelectedBtnAssignmentId}
                    disabled={!canWrite || uninspectedCap <= 0} uninspectedCap={uninspectedCap}
                  />
                ) : null}

                <QcSizeMatrixSection
                  canWrite={canWrite} activeSizes={activeSizes} sizeCutBreakdown={activeSm?.sizeCutBreakdown}
                  tailorRemainingBySize={tailorRemainingBySize} tailorRemainingSummary={tailorRemainingSummary}
                  matrix={sizeMatrix} uninspectedCap={uninspectedCap} fillableGradeA={fillableGradeA}
                  totalGradeA={totalGradeA} totalGradeB={totalGradeB} totalRework={totalRework} totalReject={totalReject}
                  permakMetersUsed={draft.permakMetersUsed} permakBalanceMeters={permakBalanceMeters}
                  fgTrackingMode={fgTrackingMode} fgRackLocation={fgRackLocation} gradeBRackLocation={gradeBRackLocation}
                  onChangeCell={handleChangeCell} onFastFillGradeA={handleFastFillGradeA} onFillSizeGradeA={handleFillSizeGradeA}
                  onChangePermakMetersUsed={(v) => patchDraft({ permakMetersUsed: v })}
                  onChangeFgTrackingMode={setFgTrackingMode} onChangeFgRackLocation={setFgRackLocation}
                  onChangeGradeBRackLocation={setGradeBRackLocation}
                />

                <QcGradeBAndRejectSection
                  canWrite={canWrite} uninspectedCap={uninspectedCap} draft={draft} onPatchDraft={patchDraft} onSilentPatchDraft={patchDraftSilent}
                  totalGradeBFromMatrix={totalGradeB} totalRejectFromMatrix={totalReject}
                  rejectStorageLocation={rejectStorageLocation} onChangeRejectStorageLocation={setRejectStorageLocation}
                />

                <QcEvidencePhotoSection
                  photos={evidencePhotos} onChange={(next) => { clearSavedNotice(); setEvidencePhotos(next); if (next.length > 0) setShowEvidenceError(false); }}
                  required={evidenceRequired} disabled={!canWrite || uninspectedCap <= 0 || isSubmitting} showMissingError={showEvidenceError}
                />

                <div>
                  <label htmlFor="final-qc-notes" className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan QC (Opsional)</label>
                  <MarqueeTextInput id="final-qc-notes" name="qcNotes" type="text" autoComplete="off" disabled={!canWrite || uninspectedCap <= 0} value={draft.notes} onChange={(e) => patchDraft({ notes: e.target.value })} placeholder="Catatan hasil sortir..." className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60" />
                </div>

                {inlineSavedSummary ? (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-alora-success-border bg-alora-success-soft px-3.5 py-2.5 text-xs font-medium text-alora-success-ink">
                    <div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-alora-success" /><span>{inlineSavedSummary}</span></div>
                    {renderPostSaveActions()}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-alora-border pt-3">
                  <div className="text-xs tabular-nums">
                    Total Input: <strong className={totalActioned > uninspectedCap ? 'text-alora-danger' : 'text-[#14171A]'}>{totalActioned} / {uninspectedCap} Pcs</strong>
                    {inlineError ? <div className="mt-0.5 text-xs font-medium text-alora-danger">{inlineError}</div> : null}
                    {evidenceMissing ? <div role="status" className="mt-0.5 text-xs font-medium text-alora-warning-ink">Wajib lampirkan minimal 1 foto bukti untuk Grade B, Rework, atau Reject sebelum menyimpan.</div> : null}
                  </div>
                  <button type="submit" disabled={!liveValidation?.ok || reworkInvalid || permakExceeded || gradeBIncomplete || gradeBCustomLabelMissing || isSubmitting} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-alora-navy px-5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45">
                    <CheckCircle2 className="h-4 w-4" /> Simpan Hasil QC
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : null}
      </div>

      {canWrite ? (
        <details className="group rounded-2xl border border-alora-border bg-white shadow-2xs">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3.5 text-xs font-semibold text-[#14171A] sm:px-5">
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-[#14171A]">Daftar Cetak Ulang Batch Grade B ({gradeBCount})</div>
              <div className="text-xs font-normal text-alora-muted">Seluruh label Grade A &amp; B terpusat di tab Label FG &amp; Reject</div>
            </div>
            <ChevronDown className="h-4 w-4 shrink-0 text-alora-navy transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="border-t border-alora-border p-3 sm:p-4"><GradeBBatchPrintCard canPrintQr={canPrintQr} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs} fgBatches={fgBatches} fgUnits={fgUnits} warehouses={warehouses} onPrintThermalLabels={onPrintThermalLabels} /></div>
        </details>
      ) : <GradeBBatchPrintCard canPrintQr={canPrintQr} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs} fgBatches={fgBatches} fgUnits={fgUnits} warehouses={warehouses} onPrintThermalLabels={onPrintThermalLabels} />}
      <CustomerReturnQcCard canWrite={canWrite} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs} customerReturns={customerReturns} fgBatches={fgBatches} onResolveCustomerReturnQc={onResolveCustomerReturnQc} onFeedback={onFeedback} afterServerConfirm={afterServerConfirm} />
      <QcInspectionHistoryTable qcInspections={qcInspections} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs} sewingAssignments={sewingAssignments} workers={workers} />

      {canWrite ? (
        <ConfirmDialog
          open={confirmQcOpen} title="Simpan Hasil Final QC?"
          description="Grade A dan Grade B otomatis dibuatkan batch label QR per ukuran untuk scan masuk Gudang Jadi. Rework kembali ke penjahit, sedangkan Reject dicatat di area reject fisik terpisah."
          details={confirmDetails} warnings={qcOversizeWarnings} isSubmitting={isSubmitting} errorMessage={submitError}
          onConfirm={handleConfirmQc} onCancel={() => { if (isSubmitting) return; clearSubmitError(); setConfirmQcOpen(false); }}
        >
          {qcOversizeWarnings.length > 0 ? <QcOversizeReasonField value={oversizeReason} disabled={isSubmitting} onChange={setOversizeReason} /> : null}
        </ConfirmDialog>
      ) : null}
    </div>
  );
};
