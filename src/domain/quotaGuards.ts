import type {
  ActionResult,
  ButtoningAssignment,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  PieceRateLedgerRow,
  QcInspection,
  RemnantPermakStock,
  SewingAssignment,
  SpkMotifItem,
  SteamEntry,
} from '../types';
import { normalizeQrPayload } from '../utils/formatters';
import {
  computeButtoningBatchFifoStatuses,
  getUnbuttonedFinalizedPcsOnMotif,
} from './buttoningFifoEngine';

export { resolveRepeatOrderMotif } from './repeatOrderMotif';

/**
 * Real-time Remaining Sewing Quota for an SPK Motif:
 * Remaining = totalCutPcs - SUM(assignedPcs - returnedUnsewnPcs)
 */
export function getRemainingSewingQuota(
  spkMotif: SpkMotifItem,
  sewingAssignments: readonly SewingAssignment[]
): number {
  const netAssigned = sewingAssignments
    .filter((sa) => sa.spkMotifId === spkMotif.id)
    .reduce(
      (sum, sa) => sum + Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs),
      0
    );
  return Math.max(0, spkMotif.totalCutPcs - netAssigned);
}

export function validateSewingAssignment(params: {
  spkMotif: SpkMotifItem;
  sewingAssignments: SewingAssignment[];
  requestedPcs: number;
}): ActionResult<{ remainingAfter: number }> {
  if (!Number.isInteger(params.requestedPcs) || params.requestedPcs <= 0) {
    return { ok: false, message: 'Jumlah bagi garapan jahit harus bilangan bulat > 0 Pcs.' };
  }
  const remaining = getRemainingSewingQuota(params.spkMotif, params.sewingAssignments);
  if (params.requestedPcs > remaining) {
    return {
      ok: false,
      message: `Melebihi sisa hasil potong motif ini (tersedia ${remaining} Pcs, diminta ${params.requestedPcs} Pcs).`,
    };
  }
  return {
    ok: true,
    message: 'Kuota jahit valid.',
    data: { remainingAfter: remaining - params.requestedPcs },
  };
}

/**
 * Oper Sisa Garapan: transfer unsewn/unfinished pcs from Tailor A to Tailor B
 * without exceeding Tailor A's uninspected net balance minus open rework (held on source).
 */
export function getOpenReworkAssignmentPcs(
  assignment: SewingAssignment,
  qcInspections: readonly QcInspection[]
): number {
  const uninspected = getUninspectedAssignmentPcs(assignment, qcInspections);
  if (uninspected <= 0) return 0;
  let recorded = 0;
  let resolved = 0;
  for (const q of qcInspections) {
    if (q.sewingAssignmentId !== assignment.id) continue;
    recorded += Math.max(0, q.reworkSeamPcs) + Math.max(0, q.reworkPanelPcs);
    resolved += Math.max(0, q.resolvesReworkPcs ?? 0);
  }
  return Math.min(uninspected, Math.max(0, recorded - resolved));
}

export function validateSewingTransfer(params: {
  sourceAssignment: SewingAssignment;
  qcInspections: QcInspection[];
  transferPcs: number;
}): ActionResult {
  if (!Number.isInteger(params.transferPcs) || params.transferPcs <= 0) {
    return { ok: false, message: 'Jumlah oper garapan harus > 0 Pcs.' };
  }
  const uninspected = getUninspectedAssignmentPcs(
    params.sourceAssignment,
    params.qcInspections
  );
  const heldRework = getOpenReworkAssignmentPcs(
    params.sourceAssignment,
    params.qcInspections
  );
  const transferable = Math.max(0, uninspected - heldRework);
  if (params.transferPcs > transferable) {
    return {
      ok: false,
      message:
        heldRework > 0
          ? `Sisa garapan yang dapat dioper hanya ${transferable} Pcs (${heldRework} Pcs sedang dalam antrean rework dan ditahan pada penjahit asal).`
          : `Sisa garapan penjahit asal yang belum selesai QC hanya ${transferable} Pcs.`,
    };
  }
  return { ok: true, message: 'Oper garapan valid.' };
}

export function getRemainingButtoningQuota(params: {
  spkMotifId: string;
  sewingAssignments: readonly SewingAssignment[];
  buttoningAssignments: readonly ButtoningAssignment[];
  qcInspections?: readonly QcInspection[];
  pieceRateLedger?: readonly PieceRateLedgerRow[];
}): number {
  const totalNetSewn = params.sewingAssignments
    .filter((sa) => sa.spkMotifId === params.spkMotifId)
    .reduce((s, sa) => s + Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs), 0);
  const alreadyButtoned = params.buttoningAssignments
    .filter((ba) => ba.spkMotifId === params.spkMotifId)
    .reduce((s, ba) => s + ba.qtyPcs, 0);
  const unbuttonedFinalized = getUnbuttonedFinalizedPcsOnMotif(
    params.spkMotifId,
    params.qcInspections ?? [],
    params.pieceRateLedger,
    params.buttoningAssignments
  );
  return Math.max(0, totalNetSewn - alreadyButtoned - unbuttonedFinalized);
}

export function validateButtoningQuota(params: {
  titikKancing: number;
  spkMotifId: string;
  sewingAssignments: readonly SewingAssignment[];
  buttoningAssignments: readonly ButtoningAssignment[];
  qcInspections?: readonly QcInspection[];
  pieceRateLedger?: readonly PieceRateLedgerRow[];
  requestedPcs: number;
}): ActionResult {
  if (params.titikKancing <= 0) {
    return {
      ok: false,
      message: 'Model ini tanpa kancing (0 titik). Langsung lanjut ke Final QC.',
    };
  }
  if (!Number.isInteger(params.requestedPcs) || params.requestedPcs <= 0) {
    return { ok: false, message: 'Jumlah masuk Proses Kancing harus > 0 Pcs.' };
  }
  const available = getRemainingButtoningQuota(params);
  if (params.requestedPcs > available) {
    return {
      ok: false,
      message: `Melebihi kuota garapan jahit motif ini (maksimal ${available} Pcs tersedia untuk kancing).`,
    };
  }
  return { ok: true, message: 'Kuota Proses Kancing valid.' };
}

export function getUninspectedAssignmentPcs(
  assignment: SewingAssignment,
  qcInspections: readonly QcInspection[]
): number {
  const netAssigned = Math.max(
    0,
    assignment.assignedPcs - assignment.returnedUnsewnPcs
  );
  // Finalized outcomes consume permanent quota; rework stays inspectable on re-pass!
  const finalized = qcInspections
    .filter((q) => q.sewingAssignmentId === assignment.id)
    .reduce(
      (s, q) =>
        s + q.passedGradeAPcs + q.gradeBKainPcs + q.gradeBJahitPcs + (q.rejectTailorPcs ?? 0),
      0
    );
  return Math.max(0, netAssigned - finalized);
}

export function validateQcInspectionInput(params: {
  assignment: SewingAssignment;
  motifId: string;
  titikKancing: number;
  buttoningAssignments: ButtoningAssignment[];
  qcInspections: QcInspection[];
  pieceRateLedger?: PieceRateLedgerRow[];
  remnantStocks: RemnantPermakStock[];
  passedGradeAPcs: number;
  reworkSeamPcs: number;
  reworkPanelPcs: number;
  permakMetersUsed: number;
  gradeBKainPcs: number;
  gradeBJahitPcs: number;
  rejectTailorPcs?: number;
  resolvesReworkPcs?: number;
  isPerSizeMode?: boolean;
}): ActionResult {
  const {
    passedGradeAPcs,
    reworkSeamPcs,
    reworkPanelPcs,
    permakMetersUsed,
    gradeBKainPcs,
    gradeBJahitPcs,
  } = params;
  const rejectTailorPcs = params.rejectTailorPcs ?? 0;
  const resolvesReworkPcs = params.resolvesReworkPcs ?? 0;

  if (
    [passedGradeAPcs, reworkSeamPcs, reworkPanelPcs, gradeBKainPcs, gradeBJahitPcs, rejectTailorPcs, resolvesReworkPcs]
      .some((v) => !Number.isInteger(v) || v < 0) ||
    !Number.isFinite(permakMetersUsed) ||
    permakMetersUsed < 0
  ) {
    return { ok: false, message: 'Angka input QC tidak boleh negatif.' };
  }

  const totalActioned =
    passedGradeAPcs +
    reworkSeamPcs +
    reworkPanelPcs +
    gradeBKainPcs +
    gradeBJahitPcs +
    rejectTailorPcs;
  if (totalActioned <= 0) {
    return { ok: false, message: 'Masukkan minimal 1 Pcs hasil pemeriksaan QC.' };
  }

  const uninspected = getUninspectedAssignmentPcs(
    params.assignment,
    params.qcInspections
  );
  const finalizingNow = passedGradeAPcs + gradeBKainPcs + gradeBJahitPcs + rejectTailorPcs;
  if (finalizingNow > uninspected || totalActioned > uninspected) {
    return {
      ok: false,
      message: `Melebihi sisa garapan belum lolos QC (${uninspected} Pcs tersedia).`,
    };
  }

  const newRework = reworkSeamPcs + reworkPanelPcs;
  if (newRework > 0) {
    const openRework = getOpenReworkAssignmentPcs(params.assignment, params.qcInspections);
    const effectiveResolved = Math.min(openRework, finalizingNow, resolvesReworkPcs);
    const maxNewRework = Math.max(0, (uninspected - finalizingNow) - (openRework - effectiveResolved));
    if (newRework > maxNewRework) {
      return {
        ok: false,
        message: `Rework baru (${newRework} Pcs) melebihi sisa garapan di luar antrean rework (${maxNewRework} Pcs tersedia; ${openRework} Pcs sedang dalam rework).`,
      };
    }
  }
  if (params.titikKancing > 0 && passedGradeAPcs > 0) {
    const motifBtnAssignments = params.buttoningAssignments.filter(
      (b) => b.spkMotifId === params.assignment.spkMotifId
    );
    const totalButtoned = motifBtnAssignments.reduce((s, b) => s + b.qtyPcs, 0);
    const statusMap = computeButtoningBatchFifoStatuses({
      buttoningAssignments: motifBtnAssignments,
      qcInspections: params.qcInspections,
      pieceRateLedger: params.pieceRateLedger,
    });
    const availableButtoned = motifBtnAssignments.reduce(
      (s, b) => s + (statusMap.get(b.id)?.remainingPcs ?? b.qtyPcs),
      0
    );
    const consumedButtoned = totalButtoned - availableButtoned;
    if (passedGradeAPcs > availableButtoned) {
      return {
        ok: false,
        message: `Model berkancing (${params.titikKancing} titik): sisa kuota kancing siap QC hanya ${availableButtoned} Pcs (tercatat kancing ${totalButtoned} Pcs, sudah diproses QC ${consumedButtoned} Pcs).`,
      };
    }
  }

  // Check quantitative Cadangan Permak meter balance for Rework Ganti Panel (legacy flat mode only)
  if (!params.isPerSizeMode && reworkPanelPcs > 0 && permakMetersUsed <= 0) {
    return {
      ok: false,
      message: 'Rework ganti panel wajib mengisi pemakaian meter Cadangan Permak (> 0 m). Jika kain habis, masukkan ke Grade B.',
    };
  }
  if (permakMetersUsed > 0) {
    const stock =
      params.remnantStocks.find((r) => r.motifId === params.motifId)
        ?.balanceMeters ?? 0;
    if (permakMetersUsed > stock + 1e-6) {
      return {
        ok: false,
        message: `Saldo Cadangan Permak motif ini tidak cukup (tersedia ${stock.toFixed(2)} m, dibutuhkan ${permakMetersUsed.toFixed(2)} m). Arahkan baju cacat ke Grade B.`,
      };
    }
  }

  return { ok: true, message: 'Pemeriksaan Final QC valid.' };
}

export function validateSteamInput(params: {
  spkMotifId: string;
  qcInspections: QcInspection[];
  steamEntries: SteamEntry[];
  steamedPcs: number;
}): ActionResult<{ remainingForSteam: number }> {
  if (!Number.isInteger(params.steamedPcs) || params.steamedPcs <= 0) {
    return { ok: false, message: 'Jumlah masuk Tempat Uap harus > 0 Pcs.' };
  }
  const passedA = params.qcInspections
    .filter((q) => q.spkMotifId === params.spkMotifId)
    .reduce((s, q) => s + q.passedGradeAPcs, 0);
  const alreadySteamed = params.steamEntries
    .filter((st) => st.spkMotifId === params.spkMotifId)
    .reduce((s, st) => s + st.steamedGradeAPcs, 0);
  const available = Math.max(0, passedA - alreadySteamed);
  if (params.steamedPcs > available) {
    return {
      ok: false,
      message: `Melebihi stok Lolos QC Grade A yang belum diuap (${available} Pcs tersedia).`,
    };
  }
  return {
    ok: true,
    message: 'Kuota Tempat Uap valid.',
    data: { remainingForSteam: available - params.steamedPcs },
  };
}

/**
 * Dual-Mode Finished Goods Outbound Validator:
 * - 'batch': manual/batch qty <= batch.inStockPcs
 * - 'per_pcs': requires exact physical unit QR codes, all unique & currently 'in_stock'
 *   (strict anti-double-scan & prevents slice desync!).
 */
export function validateFgOutbound(params: {
  batch: FinishedGoodsBatch;
  allUnits: FinishedGoodsUnit[];
  qtyPcs: number;
  scannedUnitQrs?: string[];
}): ActionResult<{ normalizedQrs: string[] }> {
  if (params.batch.status !== 'in_stock' || params.batch.inStockPcs <= 0) {
    return { ok: false, message: 'Batch barang jadi belum Scan-In atau stok sudah 0 Pcs.' };
  }
  if (!Number.isInteger(params.qtyPcs) || params.qtyPcs <= 0) {
    return { ok: false, message: 'Jumlah barang keluar harus > 0 Pcs.' };
  }
  if (params.qtyPcs > params.batch.inStockPcs) {
    return {
      ok: false,
      message: `Stok batch tidak mencukupi (tersedia ${params.batch.inStockPcs} Pcs).`,
    };
  }

  if (params.batch.trackingMode === 'batch') {
    return { ok: true, message: 'Outbound Per-Batch valid.', data: { normalizedQrs: [] } };
  }

  const rawQrs = params.scannedUnitQrs ?? [];
  const normalized = rawQrs.map(normalizeQrPayload).filter(Boolean);
  if (normalized.length !== params.qtyPcs) {
    return {
      ok: false,
      message: `Pelacakan Per-Pcs wajib scan QR polybag sejumlah ${params.qtyPcs} Pcs (baru di-scan ${normalized.length} QR).`,
    };
  }

  const uniqueSet = new Set(normalized);
  if (uniqueSet.size !== normalized.length) {
    return {
      ok: false,
      message: 'Terdeteksi QR polybag duplikat (anti double-scan aktif).',
    };
  }

  const batchUnitsByQr = new Map(
    params.allUnits
      .filter((u) => u.batchId === params.batch.id)
      .map((u) => [u.unitQr, u])
  );

  for (const qr of normalized) {
    const unit = batchUnitsByQr.get(qr);
    if (!unit) {
      return {
        ok: false,
        message: `QR ${qr} tidak terdaftar pada batch ${params.batch.batchQr}.`,
      };
    }
    if (unit.status !== 'in_stock') {
      return {
        ok: false,
        message: `QR ${qr} berstatus "${unit.status}" (sudah keluar atau belum Scan-In).`,
      };
    }
  }

  return {
    ok: true,
    message: 'Outbound Per-Pcs valid.',
    data: { normalizedQrs: normalized },
  };
}
