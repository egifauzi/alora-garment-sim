import { allocateButtoningQcSlices } from '../domain/buttoningFifoEngine';
import { computePieceRateGrossRp } from '../domain/payrollEngine';
import { validateQcInspectionInput, validateSteamInput } from '../domain/quotaGuards';
import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import {
  GRADE_B_REASON_LABELS,
  type ActionResult, type FgTrackingMode, type FinishedGoodsBatch, type FinishedGoodsUnit,
  type GarmentSize, type GradeBReasonCode, type PieceRateLedgerRow, type QcInspection,
  type RemnantPermakStock, type SteamEntry, type UserProfile,
} from '../types';
import { hasRoleCapability, normalizeQrPayload } from '../utils/formatters';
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

  const check = validateQcInspectionInput({
    assignment: sa,
    motifId: sm.motifId,
    titikKancing: spk.titikKancing,
    buttoningAssignments: state.buttoningAssignments,
    qcInspections: state.qcInspections,
    pieceRateLedger: state.pieceRateLedger,
    remnantStocks: state.remnantPermakStocks,
    ...params,
  });
  if (!check.ok) return { ok: false, message: check.message };

  const preferredBtnId = params.buttoningAssignmentId?.trim() || undefined;
  const rejectPcs = params.rejectTailorPcs ?? 0;
  const cleanRejectNote = params.rejectReasonNote?.trim() || undefined;
  const totalGradeB = params.gradeBKainPcs + params.gradeBJahitPcs;
  const cleanGradeBNote = params.gradeBReasonNote?.trim() || undefined;
  const resolvedGradeBReason: GradeBReasonCode | undefined =
    totalGradeB > 0
      ? (params.gradeBReason ??
        (params.gradeBJahitPcs > 0 ? 'kesalahan_penjahit' : 'cacat_kain_supplier'))
      : undefined;

  const now = new Date().toISOString();
  const salt = Math.random().toString(36).slice(2, 6);
  const qc: QcInspection = {
    id: `qc-${Date.now()}-${salt}`,
    spkId: spk.id,
    spkMotifId: sm.id,
    sewingAssignmentId: sa.id,
    buttoningAssignmentId: preferredBtnId,
    passedGradeAPcs: params.passedGradeAPcs,
    reworkSeamPcs: params.reworkSeamPcs,
    reworkPanelPcs: params.reworkPanelPcs,
    permakMetersUsed: params.permakMetersUsed,
    gradeBKainPcs: params.gradeBKainPcs,
    gradeBJahitPcs: params.gradeBJahitPcs,
    ...(rejectPcs > 0 ? { rejectTailorPcs: rejectPcs } : {}),
    ...(rejectPcs > 0 && cleanRejectNote ? { rejectReasonNote: cleanRejectNote } : {}),
    ...(resolvedGradeBReason ? { gradeBReason: resolvedGradeBReason } : {}),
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
        id: `rmtx-${Date.now()}`,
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
      id: `prl-${Date.now()}-${salt}-sewA`, qcInspectionId: qc.id, spkId: spk.id, spkMotifId: sm.id,
      modelId: model.id, workerId: sa.workerId, roleCategory: 'sewing', gradeAttributed: 'A',
      qtyPcs: params.passedGradeAPcs, titikKancing: spk.titikKancing, unitRateRp: sewRate, adjustmentRp: 0,
      grossPayRp: computePieceRateGrossRp({
        roleCategory: 'sewing', qtyPcs: params.passedGradeAPcs, titikKancing: spk.titikKancing, unitRateRp: sewRate, adjustmentRp: 0,
      }),
      status: 'unpaid', earnedAt: now,
    });
  }

  if (totalGradeB > 0 && resolvedGradeBReason) {
    const baseSewB = totalGradeB * sewRate;
    const isTailorFault = resolvedGradeBReason === 'kesalahan_penjahit';
    const sewPct = isTailorFault
      ? (state.companySettings.gradeBTailorFaultReductionPct ?? 20)
      : (state.companySettings.gradeBNonFaultReductionPct ?? 0);
    const sewAdj = sewPct > 0 ? -Math.round((baseSewB * sewPct) / 100) : 0;
    const reasonLabel = GRADE_B_REASON_LABELS[resolvedGradeBReason];
    const sewAdjNote = isTailorFault
      ? `Ada penyesuaian karena ada hasil jahitan Grade B (Kesalahan penjahit${cleanGradeBNote ? ` — ${cleanGradeBNote}` : ''})`
      : sewPct > 0
        ? `Ada penyesuaian karena hasil Grade B (${reasonLabel})`
        : `Grade B — ${reasonLabel} (bukan kesalahan penjahit)`;
    newLedgerRows.push({
      id: `prl-${Date.now()}-${salt}-sewB`,
      qcInspectionId: qc.id,
      spkId: spk.id,
      spkMotifId: sm.id,
      modelId: model.id,
      workerId: sa.workerId,
      roleCategory: 'sewing',
      gradeAttributed: 'B',
      qtyPcs: totalGradeB,
      titikKancing: spk.titikKancing,
      unitRateRp: sewRate,
      adjustmentRp: sewAdj,
      adjustmentNote: sewAdjNote,
      gradeBReason: resolvedGradeBReason,
      ...(cleanGradeBNote ? { gradeBReasonNote: cleanGradeBNote } : {}),
      needsTailorFaultAdjustment: isTailorFault,
      grossPayRp: computePieceRateGrossRp({
        roleCategory: 'sewing',
        qtyPcs: totalGradeB,
        titikKancing: spk.titikKancing,
        unitRateRp: sewRate,
        adjustmentRp: sewAdj,
      }),
      status: 'unpaid',
      earnedAt: now,
    });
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
    const btnReason = resolvedGradeBReason ?? 'cacat_kain_supplier';
    const btnLabel = GRADE_B_REASON_LABELS[btnReason];
    const btnPct = state.companySettings.gradeBButtonReductionPct ?? 10;
    btnSlices.forEach((slice, sliceIdx) => {
      if (slice.qtyPcs <= 0) return;
      const ba = slice.assignment;
      const pushBtnRow = (
        workerId: string,
        roleCategory: 'button_combined' | 'button_lubang' | 'button_pasang',
        unitRateRp: number,
        tag: string
      ) => {
        const isGradeB = slice.grade === 'B';
        const baseBtn = slice.qtyPcs * spk.titikKancing * unitRateRp;
        const btnAdj = isGradeB ? -Math.round((baseBtn * btnPct) / 100) : 0;
        newLedgerRows.push({
          id: `prl-${Date.now()}-${salt}-${tag}-${slice.grade}-${sliceIdx}`,
          qcInspectionId: qc.id,
          buttoningAssignmentId: ba.id,
          spkId: spk.id,
          spkMotifId: sm.id,
          modelId: model.id,
          workerId,
          roleCategory,
          gradeAttributed: slice.grade,
          qtyPcs: slice.qtyPcs,
          titikKancing: spk.titikKancing,
          unitRateRp,
          adjustmentRp: btnAdj,
          ...(isGradeB
            ? {
                adjustmentNote: `Ada penyesuaian karena ada hasil Grade B (${btnLabel})`,
                gradeBReason: btnReason,
                ...(cleanGradeBNote ? { gradeBReasonNote: cleanGradeBNote } : {}),
                needsTailorFaultAdjustment: false,
              }
            : {}),
          grossPayRp: computePieceRateGrossRp({
            roleCategory,
            qtyPcs: slice.qtyPcs,
            titikKancing: spk.titikKancing,
            unitRateRp,
            adjustmentRp: btnAdj,
          }),
          status: 'unpaid',
          earnedAt: now,
        });
      };
      if (ba.mode === 'combined' || ba.lubangWorkerId === ba.pasangWorkerId) {
        pushBtnRow(
          ba.lubangWorkerId,
          'button_combined',
          model.lubangRatePerTitikRp + model.pasangRatePerTitikRp,
          'btnC'
        );
      } else {
        pushBtnRow(ba.lubangWorkerId, 'button_lubang', model.lubangRatePerTitikRp, 'btnL');
        pushBtnRow(ba.pasangWorkerId, 'button_pasang', model.pasangRatePerTitikRp, 'btnP');
      }
    });
  }

  let nextFgBatches = state.fgBatches;
  if (totalGradeB > 0) {
    const bSeq = nextFgBatches.length + 101;
    nextFgBatches = [
      ...nextFgBatches,
      {
        id: `fgb-${Date.now()}-B`,
        batchQr: normalizeQrPayload(`ALR-B-${String(bSeq).padStart(5, '0')}`),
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
  const sSalt = Math.random().toString(36).slice(2, 6);
  const steam: SteamEntry = {
    id: `stm-${Date.now()}-${sSalt}`,
    spkId: sm.spkId,
    spkMotifId: sm.id,
    steamedGradeAPcs: params.steamedPcs,
    handedToFg: true,
    steamedAt: now,
  };

  const bSeq = state.fgBatches.length + 101;
  const batchQr = normalizeQrPayload(`ALR-B-${String(bSeq).padStart(5, '0')}`);
  const batch: FinishedGoodsBatch = {
    id: `fgb-${Date.now()}-${sSalt}`,
    batchQr,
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
    const uBase = state.fgUnits.length + 1;
    for (let i = 0; i < params.steamedPcs; i++) {
      units.push({
        id: `fgu-${Date.now()}-${i}`,
        unitQr: normalizeQrPayload(`ALR-U-${String(bSeq).padStart(3, '0')}${String(uBase + i).padStart(4, '0')}`),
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
