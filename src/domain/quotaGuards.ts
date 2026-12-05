import type {
  ActionResult,
  ButtoningAssignment,
  FabricMotif,
  FabricRoll,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  QcInspection,
  RemnantPermakStock,
  RepeatOrderResolution,
  SewingAssignment,
  SpkMotifItem,
  SteamEntry,
} from '../types';
import { normalizeQrPayload } from '../utils/formatters';

/**
 * Repeat-Order Motif Rule (Pak Salas & Pak Amin):
 * - Active warehouse stock (in_stock + pending_scan_in) === 0 -> force NEW motif code & R01..Rn.
 * - Active warehouse stock > 0 -> continue existing motif code & MAX(rollNumber)+1..Rn
 *   UNLESS forceNewLot ("Pisahkan Kode Lot Baru / Beda Celupan") is checked.
 */
export function resolveRepeatOrderMotif(params: {
  motifName: string;
  fabricTypeCode: string;
  incomingRollCount: number;
  existingMotifs: FabricMotif[];
  existingRolls: FabricRoll[];
  forceNewLot?: boolean;
}): RepeatOrderResolution {
  const count = Math.max(1, Math.floor(params.incomingRollCount));
  const cleanName = params.motifName.trim().toLowerCase();
  const matching = params.existingMotifs.filter(
    (m) => m.isActive && m.motifName.trim().toLowerCase() === cleanName
  );

  // Latest matching motif by creation order
  const latestMotif = matching[matching.length - 1];

  if (latestMotif && !params.forceNewLot) {
    const motifRolls = params.existingRolls.filter(
      (r) => r.motifId === latestMotif.id
    );
    const activeStockRolls = motifRolls.filter(
      (r) => r.status === 'in_stock' || r.status === 'pending_scan_in'
    );

    if (activeStockRolls.length > 0) {
      const maxRoll = motifRolls.reduce(
        (mx, r) => Math.max(mx, r.rollNumber),
        0
      );
      const startRollNumber = maxRoll + 1;
      return {
        mode: 'continue_existing_code',
        motifCode: latestMotif.motifCode,
        motifId: latestMotif.id,
        startRollNumber,
        endRollNumber: startRollNumber + count - 1,
        reason: `Stok motif aktif (${activeStockRolls.length} roll). Melanjutkan kode ${latestMotif.motifCode} mulai R${String(startRollNumber).padStart(2, '0')}.`,
      };
    }
  }

  const nextLotSeq = params.existingMotifs.length + 1;
  const prefix = params.fabricTypeCode
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4) || 'KAIN';
  const motifCode = `MTF-${prefix}-${String(nextLotSeq).padStart(3, '0')}`;

  return {
    mode: 'new_motif_code',
    motifCode,
    startRollNumber: 1,
    endRollNumber: count,
    reason: params.forceNewLot
      ? `Pisah lot celupan baru diminta: membuat kode ${motifCode} (R01–R${String(count).padStart(2, '0')}).`
      : `Stok lama habis (0 roll di gudang): wajib kode motif baru ${motifCode} (R01–R${String(count).padStart(2, '0')}).`,
  };
}

/**
 * Real-time Remaining Sewing Quota for an SPK Motif:
 * Remaining = totalCutPcs - SUM(assignedPcs - returnedUnsewnPcs)
 */
export function getRemainingSewingQuota(
  spkMotif: SpkMotifItem,
  sewingAssignments: SewingAssignment[]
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
 * without exceeding Tailor A's uninspected net balance.
 */
export function validateSewingTransfer(params: {
  sourceAssignment: SewingAssignment;
  qcInspections: QcInspection[];
  transferPcs: number;
}): ActionResult {
  if (!Number.isInteger(params.transferPcs) || params.transferPcs <= 0) {
    return { ok: false, message: 'Jumlah oper garapan harus > 0 Pcs.' };
  }
  const netSource =
    params.sourceAssignment.assignedPcs - params.sourceAssignment.returnedUnsewnPcs;
  const alreadyFinalized = params.qcInspections
    .filter((q) => q.sewingAssignmentId === params.sourceAssignment.id)
    .reduce(
      (s, q) => s + q.passedGradeAPcs + q.gradeBKainPcs + q.gradeBJahitPcs,
      0
    );
  const transferable = Math.max(0, netSource - alreadyFinalized);
  if (params.transferPcs > transferable) {
    return {
      ok: false,
      message: `Sisa garapan penjahit asal yang belum selesai QC hanya ${transferable} Pcs.`,
    };
  }
  return { ok: true, message: 'Oper garapan valid.' };
}

export function validateButtoningQuota(params: {
  titikKancing: number;
  spkMotifId: string;
  sewingAssignments: SewingAssignment[];
  buttoningAssignments: ButtoningAssignment[];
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
  const totalNetSewn = params.sewingAssignments
    .filter((sa) => sa.spkMotifId === params.spkMotifId)
    .reduce((s, sa) => s + Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs), 0);
  const alreadyButtoned = params.buttoningAssignments
    .filter((ba) => ba.spkMotifId === params.spkMotifId)
    .reduce((s, ba) => s + ba.qtyPcs, 0);
  const available = Math.max(0, totalNetSewn - alreadyButtoned);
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
  qcInspections: QcInspection[]
): number {
  const netAssigned = Math.max(
    0,
    assignment.assignedPcs - assignment.returnedUnsewnPcs
  );
  // Finalized outcomes consume permanent quota; rework stays inspectable on re-pass!
  const finalized = qcInspections
    .filter((q) => q.sewingAssignmentId === assignment.id)
    .reduce(
      (s, q) => s + q.passedGradeAPcs + q.gradeBKainPcs + q.gradeBJahitPcs,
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
  remnantStocks: RemnantPermakStock[];
  passedGradeAPcs: number;
  reworkSeamPcs: number;
  reworkPanelPcs: number;
  permakMetersUsed: number;
  gradeBKainPcs: number;
  gradeBJahitPcs: number;
}): ActionResult {
  const {
    passedGradeAPcs,
    reworkSeamPcs,
    reworkPanelPcs,
    permakMetersUsed,
    gradeBKainPcs,
    gradeBJahitPcs,
  } = params;

  if (
    [
      passedGradeAPcs,
      reworkSeamPcs,
      reworkPanelPcs,
      gradeBKainPcs,
      gradeBJahitPcs,
    ].some((v) => !Number.isInteger(v) || v < 0) ||
    permakMetersUsed < 0
  ) {
    return { ok: false, message: 'Angka input QC tidak boleh negatif.' };
  }

  const totalActioned =
    passedGradeAPcs +
    reworkSeamPcs +
    reworkPanelPcs +
    gradeBKainPcs +
    gradeBJahitPcs;
  if (totalActioned <= 0) {
    return { ok: false, message: 'Masukkan minimal 1 Pcs hasil pemeriksaan QC.' };
  }

  const uninspected = getUninspectedAssignmentPcs(
    params.assignment,
    params.qcInspections
  );
  const finalizingNow = passedGradeAPcs + gradeBKainPcs + gradeBJahitPcs;
  if (finalizingNow > uninspected || totalActioned > uninspected) {
    return {
      ok: false,
      message: `Melebihi sisa garapan belum lolos QC (${uninspected} Pcs tersedia).`,
    };
  }

  // If model has buttons, ensure motif has sufficient buttoning logged before passing Grade A
  if (params.titikKancing > 0 && passedGradeAPcs > 0) {
    const totalButtoned = params.buttoningAssignments
      .filter((b) => b.spkMotifId === params.assignment.spkMotifId)
      .reduce((s, b) => s + b.qtyPcs, 0);
    const alreadyPassedMotif = params.qcInspections
      .filter((q) => q.spkMotifId === params.assignment.spkMotifId)
      .reduce((s, q) => s + q.passedGradeAPcs, 0);
    if (alreadyPassedMotif + passedGradeAPcs > totalButtoned) {
      return {
        ok: false,
        message: `Model berkancing (${params.titikKancing} titik): baru ${totalButtoned} Pcs tercatat di Proses Kancing (sudah lolos QC ${alreadyPassedMotif} Pcs).`,
      };
    }
  }

  // Check quantitative Cadangan Permak meter balance for Rework Ganti Panel
  if (reworkPanelPcs > 0 && permakMetersUsed <= 0) {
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
      message: `Mode Per-Pcs wajib scan QR polybag sejumlah ${params.qtyPcs} Pcs (baru di-scan ${normalized.length} QR).`,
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
