import { validateWarehouseForAsset } from '../data/seedWarehouses';
import { allocateButtoningQcSlices } from '../domain/buttoningFifoEngine';
import { computePieceRateGrossRp } from '../domain/payrollEngine';
import {
  buildQcGradeBSewingRows, formatGradeBReasonText, GRADE_B_ALL_REASONS, resolveQcGradeBBuckets,
  splitButtoningGradeBSliceByReasons, type GradeBBucketCursor,
} from '../domain/qcGradeBHelper';
import {
  aggregateQcSizeMatrix, GARMENT_SIZE_ORDER, getActiveSpkMotifSizes,
  normalizeSizeCounts, validateQcSizeMatrix, validateReworkResolution, type QcSizeMatrixSummary,
} from '../domain/qcSizeAndReworkEngine';
import { validateQcInspectionInput, validateSteamInput } from '../domain/quotaGuards';
import { validateSizeBreakdownMatchesMotifMode } from '../domain/sewingSizeQuotaCore';
import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import { validateSpkActorWarehouseAccess } from '../domain/warehouseAccessGuards';
import type {
  ActionResult, FgTrackingMode, FinishedGoodsBatch, FinishedGoodsUnit,
  GarmentSize, PieceRateLedgerRow, QcInspection, QcSizeMatrix,
  RemnantPermakStock, SteamEntry, UserProfile,
} from '../types';
import { hasRoleCapability } from '../utils/formatters';
import { hasSizedBreakdownValues, isAllSizeOnlyBreakdown } from '../utils/sizeBreakdownFormatters';
import { allocateNextFgBatchQr, allocateNextFgUnitQrs, createUniqueEntityId } from '../utils/idGenerator';
import { makeAuditLog } from './fabricActions';
import { createRejectInventoryRecord, sanitizeQcEvidencePhotos } from './rejectDispositionActions';
import type { AloraDataset, RecordQcInspectionPayload } from './storeTypes';

export { sanitizeQcEvidencePhotos };

function allocateFgBatchAndUnits(
  existingBatches: readonly FinishedGoodsBatch[],
  existingUnits: readonly FinishedGoodsUnit[],
  p: {
    spkId: string; spkMotifId: string; grade: 'A' | 'B'; trackingMode: FgTrackingMode;
    sizeLabel: GarmentSize | 'MIX'; rackLocation: string; warehouseId?: string; qtyPcs: number; nowIso: string;
  },
): { batch: FinishedGoodsBatch; units: FinishedGoodsUnit[] } {
  const { seq, batchQr } = allocateNextFgBatchQr(existingBatches);
  const id = createUniqueEntityId(p.grade === 'B' ? 'fgb-B' : 'fgb', new Set(existingBatches.map((b) => b.id)));
  const batch: FinishedGoodsBatch = {
    id, batchQr, spkId: p.spkId, spkMotifId: p.spkMotifId, grade: p.grade,
    trackingMode: p.trackingMode, sizeLabel: p.sizeLabel, rackLocation: p.rackLocation,
    ...(p.warehouseId ? { warehouseId: p.warehouseId } : {}),
    initialPcs: p.qtyPcs, inStockPcs: 0, shippedPcs: 0, status: 'pending_scan_in', createdAt: p.nowIso,
  };
  const units: FinishedGoodsUnit[] = [];
  if (p.trackingMode === 'per_pcs') {
    const usedIds = new Set(existingUnits.map((u) => u.id));
    for (const unitQr of allocateNextFgUnitQrs(existingUnits, seq, p.qtyPcs)) {
      const unitId = createUniqueEntityId('fgu', usedIds);
      usedIds.add(unitId);
      units.push({ id: unitId, unitQr, batchId: batch.id, sizeLabel: p.sizeLabel, status: 'pending_scan_in' });
    }
  }
  return { batch, units };
}

export function applyRecordQcInspection(
  state: AloraDataset,
  actor: UserProfile | null,
  params: RecordQcInspectionPayload,
): ActionResult<{ next: AloraDataset; qc: QcInspection }> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return { ok: false, message: 'Pemeriksaan Final QC hanya diizinkan untuk Admin Produksi.' };
  }
  const cleanKey = params.idempotencyKey?.trim();
  if (cleanKey && state.qcInspections.some((q) => q.idempotencyKey === cleanKey)) {
    return { ok: false, message: 'Pemeriksaan QC ini sudah tersimpan sebelumnya (cegah simpan ganda).' };
  }

  const sa = state.sewingAssignments.find((s) => s.id === params.sewingAssignmentId);
  if (!sa) return { ok: false, message: 'Garapan jahit tidak ditemukan.' };
  const sm = state.spkMotifs.find((m) => m.id === sa.spkMotifId);
  const spk = state.spks.find((s) => s.id === sa.spkId);
  const model = spk ? state.models.find((m) => m.id === spk.modelId) : undefined;
  if (!sm || !spk || !model) return { ok: false, message: 'Data SPK/Model tidak ditemukan.' };
  if (spk.status === 'completed' || spk.status === 'cancelled') {
    return { ok: false, message: `${spk.spkCode} sudah ${spk.status === 'completed' ? 'selesai' : 'dibatalkan'} sehingga tidak dapat mencatat Final QC.` };
  }
  const spkWhAccess = validateSpkActorWarehouseAccess(actor, spk, state.warehouses, 'Pemeriksaan Final QC');
  if (!spkWhAccess.ok) return { ok: false, message: spkWhAccess.message };
  const fgWhCheck = validateWarehouseForAsset(state.warehouses, spk.warehouseId ?? actor.defaultWarehouseId, 'fg_batch', {
    allowFallbackToDefault: spk.warehouseId === undefined, fallbackWarehouseId: actor.defaultWarehouseId,
  });
  if (!fgWhCheck.ok || !fgWhCheck.data) return { ok: false, message: fgWhCheck.message };
  const fgWarehouseId = fgWhCheck.data.id;

  const isPerSize = Boolean(params.sizeMatrix || params.autoCreateFgBatches);
  let matrixAgg: QcSizeMatrixSummary | undefined;
  let cleanSizeMatrix: Partial<QcSizeMatrix> | undefined;
  if (params.sizeMatrix) {
    const matrixCheck = validateQcSizeMatrix(params.sizeMatrix);
    if (!matrixCheck.ok) return { ok: false, message: matrixCheck.message };
    matrixAgg = aggregateQcSizeMatrix(params.sizeMatrix);
    cleanSizeMatrix = {};
    const matrixTotals: Partial<Record<GarmentSize, number>> = {};
    for (const sz of GARMENT_SIZE_ORDER) {
      const c = params.sizeMatrix[sz];
      const sum = c ? c.gradeA + c.gradeB + c.rework + c.reject : 0;
      if (!c || sum <= 0) continue;
      cleanSizeMatrix[sz] = { gradeA: c.gradeA, gradeB: c.gradeB, rework: c.rework, reject: c.reject };
      matrixTotals[sz] = sum;
    }
    const modeCheck = validateSizeBreakdownMatchesMotifMode(sm.sizeCutBreakdown, matrixTotals);
    if (!modeCheck.ok) return { ok: false, message: modeCheck.message };
  }

  const resolvedReworkInput = normalizeSizeCounts(params.resolvesReworkBySize);
  if (!resolvedReworkInput.ok) return { ok: false, message: resolvedReworkInput.message };

  const cleanCustomLabel = params.gradeBCustomReasonLabel?.trim() || undefined;
  const customIsTailorFault = Boolean(params.gradeBCustomIsTailorFault);
  const resolvedGradeB = resolveQcGradeBBuckets({
    gradeBKainPcs: params.gradeBKainPcs, gradeBJahitPcs: params.gradeBJahitPcs,
    gradeBReason: params.gradeBReason, gradeBReasonBreakdown: params.gradeBReasonBreakdown,
    gradeBCustomIsTailorFault: customIsTailorFault,
  });
  if (!resolvedGradeB.ok) return { ok: false, message: resolvedGradeB.errorMessage ?? 'Rincian Grade B tidak valid.' };
  if (matrixAgg) {
    const hasExplicitBreakdown = Boolean(
      params.gradeBReasonBreakdown && GRADE_B_ALL_REASONS.some((c) => params.gradeBReasonBreakdown?.[c] !== undefined),
    );
    if (matrixAgg.totalGradeB > 0 && !hasExplicitBreakdown && params.gradeBKainPcs === 0 && params.gradeBJahitPcs === 0) {
      return { ok: false, message: 'Pilih alasan Grade B terlebih dahulu.' };
    }
    if (resolvedGradeB.totalGradeB !== matrixAgg.totalGradeB) {
      return {
        ok: false,
        message: `Total rincian alasan Grade B (${resolvedGradeB.totalGradeB} Pcs) harus sama dengan total Grade B matriks ukuran (${matrixAgg.totalGradeB} Pcs).`,
      };
    }
  }
  const hasCustomGradeB = resolvedGradeB.buckets.some((b) => b.reason === 'lainnya' && b.qtyPcs > 0);
  if (hasCustomGradeB && !cleanCustomLabel) {
    return { ok: false, message: 'Tulis alasan Grade B custom terlebih dahulu.' };
  }
  const { gradeBKainPcs, gradeBJahitPcs, totalGradeB, buckets: gradeBBuckets } = resolvedGradeB;

  const effectivePermakMeters = Number.isFinite(params.permakMetersUsed) ? params.permakMetersUsed : 0;
  const effectivePassedA = matrixAgg ? matrixAgg.totalGradeA : params.passedGradeAPcs;
  const effectiveReject = matrixAgg ? matrixAgg.totalReject : (params.rejectTailorPcs ?? 0);
  const effectiveReworkPanel = matrixAgg ? (effectivePermakMeters > 0 ? matrixAgg.totalRework : 0) : params.reworkPanelPcs;
  const effectiveReworkSeam = matrixAgg ? (effectivePermakMeters > 0 ? 0 : matrixAgg.totalRework) : params.reworkSeamPcs;

  const check = validateQcInspectionInput({
    assignment: sa, motifId: sm.motifId, titikKancing: spk.titikKancing,
    buttoningAssignments: state.buttoningAssignments, qcInspections: state.qcInspections,
    pieceRateLedger: state.pieceRateLedger, remnantStocks: state.remnantPermakStocks,
    passedGradeAPcs: effectivePassedA, reworkSeamPcs: effectiveReworkSeam, reworkPanelPcs: effectiveReworkPanel,
    permakMetersUsed: effectivePermakMeters, gradeBKainPcs, gradeBJahitPcs,
    rejectTailorPcs: effectiveReject, resolvesReworkPcs: resolvedReworkInput.total, isPerSizeMode: isPerSize,
  });
  if (!check.ok) return { ok: false, message: check.message };
  const reworkResCheck = validateReworkResolution({
    assignment: sa, qcInspections: state.qcInspections, resolvedTotal: resolvedReworkInput.total,
    resolvedBySize: resolvedReworkInput.bySize, finalizedTotal: effectivePassedA + totalGradeB + effectiveReject,
  });
  if (!reworkResCheck.ok) return { ok: false, message: reworkResCheck.message };

  const preferredBtnId = params.buttoningAssignmentId?.trim() || undefined;
  const cleanRejectNote = params.rejectReasonNote?.trim() || undefined;
  const cleanGradeBNote = params.gradeBReasonNote?.trim() || undefined;
  const cleanEvidencePhotos = sanitizeQcEvidencePhotos(params.evidencePhotos);
  const resolvedGradeBReason = totalGradeB > 0 ? resolvedGradeB.primaryReason : undefined;

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const qcId = createUniqueEntityId('qc', new Set(state.qcInspections.map((q) => q.id)));
  const salt = qcId.slice(-9);
  const trackingMode: FgTrackingMode = params.fgTrackingMode ?? 'batch';

  const nextFgBatches = [...state.fgBatches];
  const nextFgUnits = [...state.fgUnits];
  let nextSteamEntries = state.steamEntries;
  const generatedBatchIds: string[] = [];

  if (isPerSize) {
    const activeSizes = getActiveSpkMotifSizes(sm);
    const fallbackSize: GarmentSize = activeSizes.length === 1 ? activeSizes[0] : 'ALL';
    const gradeSpecs: ReadonlyArray<{ grade: 'A' | 'B'; bySize: Partial<Record<GarmentSize, number>>; rack: string }> = [
      { grade: 'A', bySize: matrixAgg?.gradeABySize ?? (effectivePassedA > 0 ? { [fallbackSize]: effectivePassedA } : {}), rack: params.fgRackLocation?.trim().toUpperCase() || 'BP-FG-A1' },
      { grade: 'B', bySize: matrixAgg?.gradeBBySize ?? (totalGradeB > 0 ? { [fallbackSize]: totalGradeB } : {}), rack: params.gradeBRackLocation?.trim().toUpperCase() || 'BP-FG-GRADE-B' },
    ];
    for (const sz of GARMENT_SIZE_ORDER) {
      for (const spec of gradeSpecs) {
        const qty = spec.bySize[sz] ?? 0;
        if (qty <= 0) continue;
        const created = allocateFgBatchAndUnits(nextFgBatches, nextFgUnits, {
          spkId: spk.id, spkMotifId: sm.id, grade: spec.grade, trackingMode,
          sizeLabel: sz, rackLocation: spec.rack, warehouseId: fgWarehouseId, qtyPcs: qty, nowIso: now,
        });
        nextFgBatches.push(created.batch);
        if (created.units.length > 0) nextFgUnits.push(...created.units);
        generatedBatchIds.push(created.batch.id);
      }
    }
    if (effectivePassedA > 0) {
      nextSteamEntries = [...nextSteamEntries, {
        id: createUniqueEntityId('stm', new Set(nextSteamEntries.map((s) => s.id))),
        spkId: spk.id, spkMotifId: sm.id, steamedGradeAPcs: effectivePassedA, handedToFg: true, steamedAt: now,
      }];
    }
  } else if (totalGradeB > 0) {
    nextFgBatches.push(allocateFgBatchAndUnits(nextFgBatches, nextFgUnits, {
      spkId: spk.id, spkMotifId: sm.id, grade: 'B', trackingMode: 'batch',
      sizeLabel: isAllSizeOnlyBreakdown(sm.sizeCutBreakdown) ? 'ALL' : 'MIX', rackLocation: 'BP-FG-GRADE-B', warehouseId: fgWarehouseId, qtyPcs: totalGradeB, nowIso: now,
    }).batch);
  }

  let nextRejectRecords = state.rejectRecords;
  let generatedRejectId: string | undefined;
  if (effectiveReject > 0) {
    const rejectRecord = createRejectInventoryRecord({
      existingRecords: nextRejectRecords, qcInspectionId: qcId, spkId: spk.id, spkMotifId: sm.id,
      sewingAssignmentId: sa.id, workerId: sa.workerId, qtyPcs: effectiveReject,
      sizeBreakdown: matrixAgg?.rejectBySize, storageLocation: params.rejectStorageLocation,
      reasonNote: cleanRejectNote, nowIso: now, updatedBy: actor.fullName,
    });
    generatedRejectId = rejectRecord.id;
    nextRejectRecords = [...nextRejectRecords, rejectRecord];
  }

  const qc: QcInspection = {
    id: qcId, spkId: spk.id, spkMotifId: sm.id, sewingAssignmentId: sa.id, buttoningAssignmentId: preferredBtnId,
    passedGradeAPcs: effectivePassedA, reworkSeamPcs: effectiveReworkSeam, reworkPanelPcs: effectiveReworkPanel,
    permakMetersUsed: effectivePermakMeters, gradeBKainPcs, gradeBJahitPcs,
    ...(effectiveReject > 0 ? { rejectTailorPcs: effectiveReject } : {}),
    ...(effectiveReject > 0 && cleanRejectNote ? { rejectReasonNote: cleanRejectNote } : {}),
    ...(resolvedGradeBReason ? { gradeBReason: resolvedGradeBReason } : {}),
    ...(resolvedGradeB.normalizedBreakdown ? { gradeBReasonBreakdown: resolvedGradeB.normalizedBreakdown } : {}),
    ...(resolvedGradeBReason && cleanGradeBNote ? { gradeBReasonNote: cleanGradeBNote } : {}),
    ...(hasCustomGradeB && cleanCustomLabel ? { gradeBCustomReasonLabel: cleanCustomLabel, gradeBCustomIsTailorFault: customIsTailorFault } : {}),
    ...(cleanSizeMatrix ? { sizeMatrix: cleanSizeMatrix } : {}),
    ...(resolvedReworkInput.total > 0 ? { resolvesReworkPcs: resolvedReworkInput.total, resolvesReworkBySize: resolvedReworkInput.bySize } : {}),
    ...(isPerSize ? { fgTrackingMode: trackingMode } : {}),
    ...(generatedBatchIds.length > 0 ? { generatedBatchIds } : {}),
    ...(generatedRejectId ? { generatedRejectId } : {}),
    ...(cleanEvidencePhotos.length > 0 ? { evidencePhotos: cleanEvidencePhotos } : {}),
    ...(cleanKey ? { idempotencyKey: cleanKey } : {}),
    notes: params.notes, inspectedAt: now,
  };

  let nextRemnants: RemnantPermakStock[] = state.remnantPermakStocks;
  let nextRemnantTxs = state.remnantPermakTxs;
  if (effectivePermakMeters > 0) {
    nextRemnants = nextRemnants.map((r) =>
      r.motifId === sm.motifId ? { ...r, balanceMeters: Math.max(0, r.balanceMeters - effectivePermakMeters), updatedAt: now } : r,
    );
    nextRemnantTxs = [{
      id: createUniqueEntityId('rmtx', new Set(nextRemnantTxs.map((t) => t.id))),
      motifId: sm.motifId, spkId: spk.id, txType: 'used_in_qc_rework', meters: effectivePermakMeters,
      notes: effectiveReworkPanel > 0 ? `Permak panel ${effectiveReworkPanel} Pcs` : `Pemakaian permak QC ${effectivePermakMeters} m`,
      createdAt: now,
    }, ...nextRemnantTxs];
  }

  const newLedgerRows: PieceRateLedgerRow[] = [];
  const tailor = state.workers.find((w) => w.id === sa.workerId);
  const sewRate = tailor?.workerType === 'cmt_maklon' && model.cmtRateRp > 0 ? model.cmtRateRp : model.sewingRateRp;

  if (effectivePassedA > 0) {
    newLedgerRows.push({
      id: createUniqueEntityId('prl-sewA'), qcInspectionId: qc.id, spkId: spk.id, spkMotifId: sm.id,
      modelId: model.id, workerId: sa.workerId, roleCategory: 'sewing', gradeAttributed: 'A',
      qtyPcs: effectivePassedA, titikKancing: spk.titikKancing, unitRateRp: sewRate, adjustmentRp: 0,
      grossPayRp: computePieceRateGrossRp({
        roleCategory: 'sewing', qtyPcs: effectivePassedA, titikKancing: spk.titikKancing, unitRateRp: sewRate, adjustmentRp: 0,
      }),
      status: 'unpaid', earnedAt: now,
    });
  }
  if (gradeBBuckets.length > 0) {
    newLedgerRows.push(...buildQcGradeBSewingRows({
      buckets: gradeBBuckets, qcId: qc.id, spkId: spk.id, spkMotifId: sm.id, modelId: model.id,
      workerId: sa.workerId, titikKancing: spk.titikKancing, sewRate, cleanGradeBNote,
      gradeBCustomReasonLabel: cleanCustomLabel, gradeBCustomIsTailorFault: customIsTailorFault,
      settings: state.companySettings, timestampMs: nowMs, salt, nowIso: now,
    }));
  }

  if (spk.titikKancing > 0) {
    const btnSlices = allocateButtoningQcSlices({
      buttoningAssignments: state.buttoningAssignments, pieceRateLedger: state.pieceRateLedger,
      qcInspections: state.qcInspections, spkMotifId: sm.id, preferredButtoningAssignmentId: preferredBtnId,
      passedGradeAPcs: effectivePassedA, gradeBTotalPcs: totalGradeB,
    });
    const btnPct = state.companySettings.gradeBButtonReductionPct ?? 10;
    const btnCursor: GradeBBucketCursor = { bucketIdx: 0, usedInBucketPcs: 0 };
    btnSlices.forEach((slice) => {
      if (slice.qtyPcs <= 0) return;
      const ba = slice.assignment;
      const subParts = slice.grade === 'B'
        ? splitButtoningGradeBSliceByReasons(slice.qtyPcs, gradeBBuckets, btnCursor)
        : [{ reason: undefined, qtyPcs: slice.qtyPcs }];
      subParts.forEach((part) => {
        const pushBtn = (wId: string, roleCategory: 'button_combined' | 'button_lubang' | 'button_pasang', unitRateRp: number, tag: string) => {
          const isB = slice.grade === 'B';
          const btnReason = part.reason ?? 'cacat_kain_supplier';
          const btnReasonLabel = formatGradeBReasonText(btnReason, cleanCustomLabel);
          const adj = isB ? -Math.round((part.qtyPcs * spk.titikKancing * unitRateRp * btnPct) / 100) : 0;
          newLedgerRows.push({
            id: createUniqueEntityId(`prl-${tag}-${slice.grade}`),
            qcInspectionId: qc.id, buttoningAssignmentId: ba.id, spkId: spk.id, spkMotifId: sm.id,
            modelId: model.id, workerId: wId, roleCategory, gradeAttributed: slice.grade,
            qtyPcs: part.qtyPcs, titikKancing: spk.titikKancing, unitRateRp, adjustmentRp: adj,
            ...(isB ? {
              adjustmentNote: `Ada penyesuaian karena ada hasil Grade B (${btnReasonLabel})`,
              gradeBReason: btnReason, ...(cleanGradeBNote ? { gradeBReasonNote: cleanGradeBNote } : {}),
              ...(btnReason === 'lainnya' && cleanCustomLabel ? { gradeBCustomReasonLabel: cleanCustomLabel } : {}),
              needsTailorFaultAdjustment: false,
            } : {}),
            grossPayRp: computePieceRateGrossRp({ roleCategory, qtyPcs: part.qtyPcs, titikKancing: spk.titikKancing, unitRateRp, adjustmentRp: adj }),
            status: 'unpaid', earnedAt: now,
          });
        };
        if (ba.mode === 'combined' || ba.lubangWorkerId === ba.pasangWorkerId) {
          pushBtn(ba.lubangWorkerId, 'button_combined', model.lubangRatePerTitikRp + model.pasangRatePerTitikRp, 'btnC');
        } else {
          pushBtn(ba.lubangWorkerId, 'button_lubang', model.lubangRatePerTitikRp, 'btnL');
          pushBtn(ba.pasangWorkerId, 'button_pasang', model.pasangRatePerTitikRp, 'btnP');
        }
      });
    });
  }

  const rejectTail = effectiveReject > 0 ? `, Reject ${effectiveReject} Pcs (Tanggung Jawab Penjahit — pengingat potongan Finance)` : '';
  const log = makeAuditLog(actor, 'QC_INSPECTION', 'qc_inspections', qc.id, `QC ${spk.spkCode}: Lolos A=${effectivePassedA}, B=${totalGradeB}${rejectTail}`);
  return {
    ok: true,
    message: isPerSize && generatedBatchIds.length > 0
      ? `Hasil pemeriksaan Final QC berhasil disimpan (${generatedBatchIds.length} batch label FG diterbitkan).`
      : 'Hasil pemeriksaan Final QC berhasil disimpan.',
    data: {
      qc,
      next: syncSpkStatuses({
        ...state, qcInspections: [...state.qcInspections, qc], rejectRecords: nextRejectRecords,
        steamEntries: nextSteamEntries, remnantPermakStocks: nextRemnants, remnantPermakTxs: nextRemnantTxs,
        pieceRateLedger: [...state.pieceRateLedger, ...newLedgerRows], fgBatches: nextFgBatches,
        fgUnits: nextFgUnits, auditLogs: [log, ...state.auditLogs],
      }, now),
    },
  };
}

export function applyRecordSteamHandover(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { spkMotifId: string; steamedPcs: number; trackingMode: FgTrackingMode; sizeLabel?: GarmentSize | 'MIX'; rackLocation?: string; warehouseId?: string },
): ActionResult<{ next: AloraDataset; batch: FinishedGoodsBatch; units: FinishedGoodsUnit[] }> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return { ok: false, message: 'Penerbitan label FG hanya diizinkan untuk Admin Produksi.' };
  }
  const sm = state.spkMotifs.find((m) => m.id === params.spkMotifId);
  if (!sm) return { ok: false, message: 'Motif SPK tidak ditemukan.' };
  const spk = state.spks.find((s) => s.id === sm.spkId);
  if (!spk) return { ok: false, message: 'Data SPK tidak ditemukan.' };
  if (spk.status === 'completed' || spk.status === 'cancelled') {
    return { ok: false, message: `${spk.spkCode} sudah ${spk.status === 'completed' ? 'selesai' : 'dibatalkan'} sehingga tidak dapat menerbitkan label FG.` };
  }
  const whCheck = validateWarehouseForAsset(state.warehouses, params.warehouseId, 'fg_batch', {
    allowFallbackToDefault: params.warehouseId === undefined, fallbackWarehouseId: actor.defaultWarehouseId ?? spk.warehouseId,
  });
  if (!whCheck.ok || !whCheck.data) return { ok: false, message: whCheck.message };
  const spkWhAccess = validateSpkActorWarehouseAccess(actor, spk, state.warehouses, 'Serah terima uap', whCheck.data.id);
  if (!spkWhAccess.ok) return { ok: false, message: spkWhAccess.message };
  const check = validateSteamInput({
    spkMotifId: sm.id, qcInspections: state.qcInspections, steamEntries: state.steamEntries, steamedPcs: params.steamedPcs,
  });
  if (!check.ok) return { ok: false, message: check.message };

  const isAllOnly = isAllSizeOnlyBreakdown(sm.sizeCutBreakdown);
  if (isAllOnly && params.sizeLabel !== undefined && params.sizeLabel !== 'ALL') return { ok: false, message: 'Motif ini memakai mode All Size (1 ukuran), tidak dapat memilih label ukuran lain.' };
  if (hasSizedBreakdownValues(sm.sizeCutBreakdown) && params.sizeLabel === 'ALL') return { ok: false, message: 'Motif ini memakai mode Seri S–XL, tidak dapat memilih label All Size.' };
  const now = new Date().toISOString();
  const steam: SteamEntry = {
    id: createUniqueEntityId('stm', new Set(state.steamEntries.map((s) => s.id))),
    spkId: sm.spkId, spkMotifId: sm.id, steamedGradeAPcs: params.steamedPcs, handedToFg: true, steamedAt: now,
  };
  const { batch, units } = allocateFgBatchAndUnits(state.fgBatches, state.fgUnits, {
    spkId: sm.spkId, spkMotifId: sm.id, grade: 'A', trackingMode: params.trackingMode,
    sizeLabel: params.sizeLabel ?? (isAllOnly ? 'ALL' : 'MIX'), rackLocation: params.rackLocation?.trim() || 'BP-FG-A1',
    warehouseId: whCheck.data.id,
    qtyPcs: params.steamedPcs, nowIso: now,
  });

  const log = makeAuditLog(actor, 'STEAM_TO_FG', 'finished_goods_batches', batch.id, `Serah terima QC -> Gudang Jadi ${params.steamedPcs} Pcs (${batch.batchQr})`);
  return {
    ok: true,
    message: `${params.steamedPcs} Pcs siap Scan-In Gudang Jadi (${batch.batchQr}).`,
    data: {
      batch, units,
      next: syncSpkStatuses({
        ...state, steamEntries: [...state.steamEntries, steam], fgBatches: [...state.fgBatches, batch],
        fgUnits: [...state.fgUnits, ...units], auditLogs: [log, ...state.auditLogs],
      }, now),
    },
  };
}
