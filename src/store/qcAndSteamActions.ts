import { allocateButtoningQcSlices } from '../domain/buttoningFifoEngine';
import { computePieceRateGrossRp } from '../domain/payrollEngine';
import {
  buildQcGradeBSewingRows,
  resolveQcGradeBBuckets,
  splitButtoningGradeBSliceByReasons,
  type GradeBBucketCursor,
} from '../domain/qcGradeBHelper';
import { validateQcInspectionInput, validateSteamInput } from '../domain/quotaGuards';
import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import {
  GRADE_B_REASON_LABELS,
  type ActionResult, type FgTrackingMode, type FinishedGoodsBatch, type FinishedGoodsUnit,
  type GarmentSize, type PieceRateLedgerRow, type QcInspection,
  type RemnantPermakStock, type SteamEntry, type UserProfile,
} from '../types';
import { hasRoleCapability } from '../utils/formatters';
import {
  allocateNextFgBatchQr,
  allocateNextFgUnitQrs,
  createUniqueEntityId,
} from '../utils/idGenerator';
import { makeAuditLog } from './fabricActions';
import type { AloraDataset, RecordQcInspectionPayload } from './storeTypes';

export function applyRecordQcInspection(
  state: AloraDataset,
  actor: UserProfile | null,
  params: RecordQcInspectionPayload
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

  const resolvedGradeB = resolveQcGradeBBuckets({
    gradeBKainPcs: params.gradeBKainPcs,
    gradeBJahitPcs: params.gradeBJahitPcs,
    gradeBReason: params.gradeBReason,
    gradeBReasonBreakdown: params.gradeBReasonBreakdown,
  });
  if (!resolvedGradeB.ok) {
    return { ok: false, message: resolvedGradeB.errorMessage ?? 'Rincian Grade B tidak valid.' };
  }
  const { gradeBKainPcs, gradeBJahitPcs, totalGradeB, buckets: gradeBBuckets } = resolvedGradeB;

  const check = validateQcInspectionInput({
    assignment: sa,
    motifId: sm.motifId,
    titikKancing: spk.titikKancing,
    buttoningAssignments: state.buttoningAssignments,
    qcInspections: state.qcInspections,
    pieceRateLedger: state.pieceRateLedger,
    remnantStocks: state.remnantPermakStocks,
    ...params,
    gradeBKainPcs,
    gradeBJahitPcs,
  });
  if (!check.ok) return { ok: false, message: check.message };

  const preferredBtnId = params.buttoningAssignmentId?.trim() || undefined;
  const rejectPcs = params.rejectTailorPcs ?? 0;
  const cleanRejectNote = params.rejectReasonNote?.trim() || undefined;
  const cleanGradeBNote = params.gradeBReasonNote?.trim() || undefined;
  const resolvedGradeBReason = totalGradeB > 0 ? resolvedGradeB.primaryReason : undefined;

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const qcId = createUniqueEntityId('qc', new Set(state.qcInspections.map((q) => q.id)));
  const salt = qcId.slice(-9);
  const qc: QcInspection = {
    id: qcId,
    spkId: spk.id,
    spkMotifId: sm.id,
    sewingAssignmentId: sa.id,
    buttoningAssignmentId: preferredBtnId,
    passedGradeAPcs: params.passedGradeAPcs,
    reworkSeamPcs: params.reworkSeamPcs,
    reworkPanelPcs: params.reworkPanelPcs,
    permakMetersUsed: params.permakMetersUsed,
    gradeBKainPcs,
    gradeBJahitPcs,
    ...(rejectPcs > 0 ? { rejectTailorPcs: rejectPcs } : {}),
    ...(rejectPcs > 0 && cleanRejectNote ? { rejectReasonNote: cleanRejectNote } : {}),
    ...(resolvedGradeBReason ? { gradeBReason: resolvedGradeBReason } : {}),
    ...(resolvedGradeB.normalizedBreakdown ? { gradeBReasonBreakdown: resolvedGradeB.normalizedBreakdown } : {}),
    ...(resolvedGradeBReason && cleanGradeBNote ? { gradeBReasonNote: cleanGradeBNote } : {}),
    ...(cleanKey ? { idempotencyKey: cleanKey } : {}),
    notes: params.notes,
    inspectedAt: now,
  };

  let nextRemnants: RemnantPermakStock[] = state.remnantPermakStocks;
  let nextRemnantTxs = state.remnantPermakTxs;
  if (params.permakMetersUsed > 0) {
    nextRemnants = nextRemnants.map((r) =>
      r.motifId === sm.motifId
        ? { ...r, balanceMeters: Math.max(0, r.balanceMeters - params.permakMetersUsed), updatedAt: now }
        : r
    );
    nextRemnantTxs = [
      {
        id: createUniqueEntityId('rmtx', new Set(nextRemnantTxs.map((t) => t.id))),
        motifId: sm.motifId,
        spkId: spk.id,
        txType: 'used_in_qc_rework',
        meters: params.permakMetersUsed,
        notes: `Permak panel ${params.reworkPanelPcs} Pcs`,
        createdAt: now,
      },
      ...nextRemnantTxs,
    ];
  }

  const newLedgerRows: PieceRateLedgerRow[] = [];
  const tailor = state.workers.find((w) => w.id === sa.workerId);
  const sewRate =
    tailor?.workerType === 'cmt_maklon' && model.cmtRateRp > 0
      ? model.cmtRateRp
      : model.sewingRateRp;

  if (params.passedGradeAPcs > 0) {
    newLedgerRows.push({
      id: createUniqueEntityId('prl-sewA'), qcInspectionId: qc.id, spkId: spk.id, spkMotifId: sm.id,
      modelId: model.id, workerId: sa.workerId, roleCategory: 'sewing', gradeAttributed: 'A',
      qtyPcs: params.passedGradeAPcs, titikKancing: spk.titikKancing, unitRateRp: sewRate, adjustmentRp: 0,
      grossPayRp: computePieceRateGrossRp({
        roleCategory: 'sewing', qtyPcs: params.passedGradeAPcs, titikKancing: spk.titikKancing, unitRateRp: sewRate, adjustmentRp: 0,
      }),
      status: 'unpaid', earnedAt: now,
    });
  }

  if (gradeBBuckets.length > 0) {
    newLedgerRows.push(
      ...buildQcGradeBSewingRows({
        buckets: gradeBBuckets,
        qcId: qc.id,
        spkId: spk.id,
        spkMotifId: sm.id,
        modelId: model.id,
        workerId: sa.workerId,
        titikKancing: spk.titikKancing,
        sewRate,
        cleanGradeBNote,
        settings: state.companySettings,
        timestampMs: nowMs,
        salt,
        nowIso: now,
      })
    );
  }

  if (spk.titikKancing > 0) {
    const btnSlices = allocateButtoningQcSlices({
      buttoningAssignments: state.buttoningAssignments,
      pieceRateLedger: state.pieceRateLedger,
      qcInspections: state.qcInspections,
      spkMotifId: sm.id,
      preferredButtoningAssignmentId: preferredBtnId,
      passedGradeAPcs: params.passedGradeAPcs,
      gradeBTotalPcs: totalGradeB,
    });
    const btnPct = state.companySettings.gradeBButtonReductionPct ?? 10;
    const btnCursor: GradeBBucketCursor = { bucketIdx: 0, usedInBucketPcs: 0 };
    btnSlices.forEach((slice) => {
      if (slice.qtyPcs <= 0) return;
      const ba = slice.assignment;
      const subParts =
        slice.grade === 'B'
          ? splitButtoningGradeBSliceByReasons(slice.qtyPcs, gradeBBuckets, btnCursor)
          : [{ reason: undefined, qtyPcs: slice.qtyPcs }];
      subParts.forEach((part) => {
        const pushBtnRow = (
          workerId: string,
          roleCategory: 'button_combined' | 'button_lubang' | 'button_pasang',
          unitRateRp: number,
          tag: string
        ) => {
          const isGradeB = slice.grade === 'B';
          const btnReason = part.reason ?? 'cacat_kain_supplier';
          const baseBtn = part.qtyPcs * spk.titikKancing * unitRateRp;
          const btnAdj = isGradeB ? -Math.round((baseBtn * btnPct) / 100) : 0;
          newLedgerRows.push({
            id: createUniqueEntityId(`prl-${tag}-${slice.grade}`),
            qcInspectionId: qc.id, buttoningAssignmentId: ba.id, spkId: spk.id, spkMotifId: sm.id,
            modelId: model.id, workerId, roleCategory, gradeAttributed: slice.grade,
            qtyPcs: part.qtyPcs, titikKancing: spk.titikKancing, unitRateRp, adjustmentRp: btnAdj,
            ...(isGradeB
              ? {
                  adjustmentNote: `Ada penyesuaian karena ada hasil Grade B (${GRADE_B_REASON_LABELS[btnReason]})`,
                  gradeBReason: btnReason,
                  ...(cleanGradeBNote ? { gradeBReasonNote: cleanGradeBNote } : {}),
                  needsTailorFaultAdjustment: false,
                }
              : {}),
            grossPayRp: computePieceRateGrossRp({
              roleCategory, qtyPcs: part.qtyPcs, titikKancing: spk.titikKancing, unitRateRp, adjustmentRp: btnAdj,
            }),
            status: 'unpaid', earnedAt: now,
          });
        };
        if (ba.mode === 'combined' || ba.lubangWorkerId === ba.pasangWorkerId) {
          pushBtnRow(ba.lubangWorkerId, 'button_combined', model.lubangRatePerTitikRp + model.pasangRatePerTitikRp, 'btnC');
        } else {
          pushBtnRow(ba.lubangWorkerId, 'button_lubang', model.lubangRatePerTitikRp, 'btnL');
          pushBtnRow(ba.pasangWorkerId, 'button_pasang', model.pasangRatePerTitikRp, 'btnP');
        }
      });
    });
  }

  let nextFgBatches = state.fgBatches;
  if (totalGradeB > 0) {
    const batchAlloc = allocateNextFgBatchQr(nextFgBatches);
    nextFgBatches = [
      ...nextFgBatches,
      {
        id: createUniqueEntityId('fgb-B', new Set(nextFgBatches.map((b) => b.id))),
        batchQr: batchAlloc.batchQr,
        spkId: spk.id,
        spkMotifId: sm.id,
        grade: 'B',
        trackingMode: 'batch',
        sizeLabel: 'MIX',
        rackLocation: 'FG-GRADE-B',
        initialPcs: totalGradeB,
        inStockPcs: 0,
        shippedPcs: 0,
        status: 'pending_scan_in',
        createdAt: now,
      },
    ];
  }

  const rejectAuditTail =
    rejectPcs > 0
      ? `, Reject ${rejectPcs} Pcs (Tanggung Jawab Penjahit — pengingat potongan Finance)`
      : '';
  const log = makeAuditLog(
    actor,
    'QC_INSPECTION',
    'qc_inspections',
    qc.id,
    `QC ${spk.spkCode}: Lolos A=${params.passedGradeAPcs}, B=${totalGradeB}${rejectAuditTail}`
  );
  return {
    ok: true,
    message: 'Hasil pemeriksaan Final QC berhasil disimpan.',
    data: {
      qc,
      next: syncSpkStatuses(
        {
          ...state,
          qcInspections: [...state.qcInspections, qc],
          remnantPermakStocks: nextRemnants,
          remnantPermakTxs: nextRemnantTxs,
          pieceRateLedger: [...state.pieceRateLedger, ...newLedgerRows],
          fgBatches: nextFgBatches,
          auditLogs: [log, ...state.auditLogs],
        },
        now
      ),
    },
  };
}

export function applyRecordSteamHandover(
  state: AloraDataset,
  actor: UserProfile | null,
  params: {
    spkMotifId: string;
    steamedPcs: number;
    trackingMode: FgTrackingMode;
    sizeLabel?: GarmentSize | 'MIX';
    rackLocation?: string;
  }
): ActionResult<{ next: AloraDataset; batch: FinishedGoodsBatch; units: FinishedGoodsUnit[] }> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return { ok: false, message: 'Serah terima uap hanya diizinkan untuk Admin Produksi.' };
  }
  const sm = state.spkMotifs.find((m) => m.id === params.spkMotifId);
  if (!sm) return { ok: false, message: 'Motif SPK tidak ditemukan.' };
  const check = validateSteamInput({
    spkMotifId: sm.id,
    qcInspections: state.qcInspections,
    steamEntries: state.steamEntries,
    steamedPcs: params.steamedPcs,
  });
  if (!check.ok) return { ok: false, message: check.message };

  const now = new Date().toISOString();
  const steam: SteamEntry = {
    id: createUniqueEntityId('stm', new Set(state.steamEntries.map((s) => s.id))),
    spkId: sm.spkId,
    spkMotifId: sm.id,
    steamedGradeAPcs: params.steamedPcs,
    handedToFg: true,
    steamedAt: now,
  };

  const batchAlloc = allocateNextFgBatchQr(state.fgBatches);
  const batch: FinishedGoodsBatch = {
    id: createUniqueEntityId('fgb', new Set(state.fgBatches.map((b) => b.id))),
    batchQr: batchAlloc.batchQr,
    spkId: sm.spkId,
    spkMotifId: sm.id,
    grade: 'A',
    trackingMode: params.trackingMode,
    sizeLabel: params.sizeLabel ?? 'MIX',
    rackLocation: params.rackLocation?.trim() || 'FG-A1',
    initialPcs: params.steamedPcs,
    inStockPcs: 0,
    shippedPcs: 0,
    status: 'pending_scan_in',
    createdAt: now,
  };

  const units: FinishedGoodsUnit[] = [];
  if (params.trackingMode === 'per_pcs') {
    const unitQrs = allocateNextFgUnitQrs(state.fgUnits, batchAlloc.seq, params.steamedPcs);
    const usedUnitIds = new Set(state.fgUnits.map((u) => u.id));
    for (let i = 0; i < unitQrs.length; i++) {
      const unitId = createUniqueEntityId('fgu', usedUnitIds);
      usedUnitIds.add(unitId);
      units.push({
        id: unitId,
        unitQr: unitQrs[i],
        batchId: batch.id,
        sizeLabel: params.sizeLabel ?? 'MIX',
        status: 'pending_scan_in',
      });
    }
  }

  const log = makeAuditLog(actor, 'STEAM_TO_FG', 'finished_goods_batches', batch.id, `Tempat Uap -> Gudang Jadi ${params.steamedPcs} Pcs (${batch.batchQr})`);
  return {
    ok: true,
    message: `${params.steamedPcs} Pcs selesai Uap & siap Scan-In (${batch.batchQr}). Tempel stiker QR setelah uap dingin.`,
    data: {
      batch,
      units,
      next: syncSpkStatuses(
        {
          ...state,
          steamEntries: [...state.steamEntries, steam],
          fgBatches: [...state.fgBatches, batch],
          fgUnits: [...state.fgUnits, ...units],
          auditLogs: [log, ...state.auditLogs],
        },
        now
      ),
    },
  };
}
