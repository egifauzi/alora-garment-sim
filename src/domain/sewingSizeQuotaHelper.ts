import type {
  ActionResult,
  QcInspection,
  SewingAssignment,
  SizeCutBreakdown,
  SpkMotifItem,
} from '../types';
import { formatGarmentSizeDisplay } from '../utils/sizeBreakdownFormatters';
import { GARMENT_SIZE_ORDER, getAssignmentOpenRework } from './qcSizeAndReworkEngine';
import { getRemainingSewingQuota, getUninspectedAssignmentPcs } from './quotaGuards';
import {
  getAssignmentQcRemainingSummary,
  getFinalizedQcBySizeForAssignment,
  getNetAssignmentSizeBreakdown,
  hasPositiveSizeBreakdown,
  posIntSize,
  validateSizeBreakdownMatchesMotifMode,
  type AssignmentQcRemainingSummary,
  type SizeCountMap,
} from './sewingSizeQuotaCore';

export {
  getAssignmentQcRemainingSummary,
  getNetAssignmentSizeBreakdown,
  hasPositiveSizeBreakdown,
  validateSizeBreakdownMatchesMotifMode,
  type AssignmentQcRemainingSummary,
  type SizeCountMap,
};

export type NormalizedSizeBreakdownResult =
  | { ok: true; total: number; bySize: SizeCountMap }
  | { ok: false; total: number; bySize: SizeCountMap; message: string };

export interface RemainingSewingQuotaBySize {
  totalRemaining: number;
  untypedAssignedTotal: number;
  bySize: SizeCountMap;
}

export interface TransferableAssignmentSizeBreakdown {
  totalTransferable: number;
  heldReworkPcs: number;
  heldReworkBySize: SizeCountMap;
  hasTypedBreakdown: boolean;
  bySize: SizeCountMap;
}

export function normalizePositiveSizeBreakdown(
  input?: SizeCountMap,
): NormalizedSizeBreakdownResult {
  const bySize: SizeCountMap = {};
  let total = 0;
  if (!input) return { ok: true, total: 0, bySize };
  for (const sz of GARMENT_SIZE_ORDER) {
    const raw = input[sz];
    if (raw === undefined) continue;
    if (typeof raw !== 'number' || !Number.isFinite(raw) || !Number.isInteger(raw) || raw < 0) {
      return {
        ok: false,
        total: 0,
        bySize: {},
        message: `Jumlah ukuran ${formatGarmentSizeDisplay(sz)} wajib berupa bilangan bulat >= 0.`,
      };
    }
    if (raw > 0) {
      bySize[sz] = raw;
      total += raw;
    }
  }
  return { ok: true, total, bySize };
}

export function getTypedAssignedBySizeOnMotif(
  spkMotifId: string,
  sewingAssignments: readonly SewingAssignment[],
): SizeCountMap {
  const totals: SizeCountMap = {};
  for (const sa of sewingAssignments) {
    if (sa.spkMotifId !== spkMotifId) continue;
    const net = getNetAssignmentSizeBreakdown(sa);
    if (!net) continue;
    for (const sz of GARMENT_SIZE_ORDER) {
      const qty = posIntSize(net[sz]);
      if (qty > 0) totals[sz] = (totals[sz] ?? 0) + qty;
    }
  }
  return totals;
}

export function getRemainingSewingQuotaBySize(
  spkMotif: SpkMotifItem,
  sewingAssignments: readonly SewingAssignment[],
): RemainingSewingQuotaBySize {
  const totalRemaining = getRemainingSewingQuota(spkMotif, sewingAssignments);
  const typedNetAssigned = getTypedAssignedBySizeOnMotif(spkMotif.id, sewingAssignments);
  let untypedAssignedTotal = 0;
  for (const sa of sewingAssignments) {
    if (sa.spkMotifId !== spkMotif.id) continue;
    if (getNetAssignmentSizeBreakdown(sa) === undefined) {
      untypedAssignedTotal += Math.max(0, posIntSize(sa.assignedPcs) - posIntSize(sa.returnedUnsewnPcs));
    }
  }
  const bySize: SizeCountMap = {};
  for (const sz of GARMENT_SIZE_ORDER) {
    const cutQty = posIntSize(spkMotif.sizeCutBreakdown?.[sz]);
    const raw = Math.max(0, cutQty - (typedNetAssigned[sz] ?? 0));
    const capped = Math.min(raw, totalRemaining);
    if (capped > 0) bySize[sz] = capped;
  }
  return { totalRemaining, untypedAssignedTotal, bySize };
}

export function getRemainingAssignmentQcBySize(
  sa: SewingAssignment,
  qcInspections: readonly QcInspection[],
): SizeCountMap | undefined {
  const summary = getAssignmentQcRemainingSummary(sa, qcInspections);
  return summary.hasTypedBreakdown ? summary.remainingBySize : undefined;
}

export function getTransferableAssignmentSizeBreakdown(
  sa: SewingAssignment,
  qcInspections: readonly QcInspection[],
): TransferableAssignmentSizeBreakdown {
  const uninspected = getUninspectedAssignmentPcs(sa, qcInspections);
  const { openReworkPcs: heldReworkPcs, openReworkBySize: heldReworkBySize } =
    getAssignmentOpenRework(sa, qcInspections);
  const totalTransferable = Math.max(0, uninspected - heldReworkPcs);
  const netBySize = getNetAssignmentSizeBreakdown(sa);
  if (netBySize === undefined) {
    return { totalTransferable, heldReworkPcs, heldReworkBySize, hasTypedBreakdown: false, bySize: {} };
  }
  const finalizedBySize = getFinalizedQcBySizeForAssignment(sa.id, qcInspections);
  const bySize: SizeCountMap = {};
  for (const sz of GARMENT_SIZE_ORDER) {
    const rem = Math.min(
      totalTransferable,
      Math.max(0, posIntSize(netBySize[sz]) - posIntSize(finalizedBySize[sz]) - posIntSize(heldReworkBySize[sz])),
    );
    if (rem > 0) bySize[sz] = rem;
  }
  return { totalTransferable, heldReworkPcs, heldReworkBySize, hasTypedBreakdown: true, bySize };
}

export function incrementSizeBreakdown(base: SizeCountMap | undefined, delta: SizeCountMap): SizeCountMap {
  const out: SizeCountMap = {};
  for (const sz of GARMENT_SIZE_ORDER) {
    const sum = posIntSize(base?.[sz]) + posIntSize(delta[sz]);
    if (sum > 0) out[sz] = sum;
  }
  return out;
}

export function validateSewingSizeBreakdownRequest(params: {
  spkMotif: SpkMotifItem;
  sewingAssignments: readonly SewingAssignment[];
  requestedPcs: number;
  sizeBreakdown: SizeCountMap;
}): ActionResult<{ normalized: SizeCountMap; total: number }> {
  const norm = normalizePositiveSizeBreakdown(params.sizeBreakdown);
  if (!norm.ok) return { ok: false, message: norm.message };
  if (norm.total <= 0) {
    return { ok: false, message: 'Rincian ukuran garapan jahit wajib diisi minimal 1 Pcs.' };
  }
  const modeCheck = validateSizeBreakdownMatchesMotifMode(params.spkMotif.sizeCutBreakdown, norm.bySize);
  if (!modeCheck.ok) return { ok: false, message: modeCheck.message };
  if (norm.total !== params.requestedPcs) {
    return {
      ok: false,
      message: `Total rincian ukuran (${norm.total} Pcs) harus sama dengan jumlah bagi garapan (${params.requestedPcs} Pcs).`,
    };
  }
  const quota = getRemainingSewingQuotaBySize(params.spkMotif, params.sewingAssignments);
  if (norm.total > quota.totalRemaining) {
    return {
      ok: false,
      message: `Melebihi sisa hasil potong motif ini (tersedia ${quota.totalRemaining} Pcs, diminta ${norm.total} Pcs).`,
    };
  }
  for (const sz of GARMENT_SIZE_ORDER) {
    const reqSz = norm.bySize[sz] ?? 0;
    const remSz = quota.bySize[sz] ?? 0;
    if (reqSz > remSz) {
      const label = formatGarmentSizeDisplay(sz);
      return {
        ok: false,
        message: `Jumlah ukuran ${label} (${reqSz} Pcs) melebihi sisa kuota potong ukuran ${label} (${remSz} Pcs).`,
      };
    }
  }
  return { ok: true, message: 'Rincian ukuran garapan jahit valid.', data: { normalized: norm.bySize, total: norm.total } };
}

export function getUntypedTransferCapsBySize(
  spkMotif: Pick<SpkMotifItem, 'id' | 'sizeCutBreakdown'>,
  sewingAssignments: readonly SewingAssignment[],
  totalTransferable: number,
  qcInspections: readonly QcInspection[] = [],
): SizeCountMap {
  const safeTotal = posIntSize(totalTransferable);
  const out: SizeCountMap = {};
  if (safeTotal <= 0) return out;
  const typedAssigned = getTypedAssignedBySizeOnMotif(spkMotif.id, sewingAssignments);
  const untypedConsumed: SizeCountMap = {};
  for (const sa of sewingAssignments) {
    if (sa.spkMotifId !== spkMotif.id || getNetAssignmentSizeBreakdown(sa) !== undefined) continue;
    const fin = getFinalizedQcBySizeForAssignment(sa.id, qcInspections);
    const { openReworkBySize } = getAssignmentOpenRework(sa, qcInspections);
    for (const sz of GARMENT_SIZE_ORDER) {
      const used = posIntSize(fin[sz]) + posIntSize(openReworkBySize[sz]);
      if (used > 0) untypedConsumed[sz] = (untypedConsumed[sz] ?? 0) + used;
    }
  }
  for (const sz of GARMENT_SIZE_ORDER) {
    const cutQty = posIntSize(spkMotif.sizeCutBreakdown?.[sz]);
    const used = (typedAssigned[sz] ?? 0) + (untypedConsumed[sz] ?? 0);
    const cap = Math.min(safeTotal, Math.max(0, cutQty - used));
    if (cap > 0) out[sz] = cap;
  }
  return out;
}

export function validateSewingTransferSizeBreakdownRequest(params: {
  sourceAssignment: SewingAssignment;
  qcInspections: readonly QcInspection[];
  transferPcs: number;
  transferSizeBreakdown: SizeCountMap;
  spkMotif?: SpkMotifItem;
  sewingAssignments?: readonly SewingAssignment[];
}): ActionResult<{ normalized: SizeCountMap; total: number }> {
  const norm = normalizePositiveSizeBreakdown(params.transferSizeBreakdown);
  if (!norm.ok) return { ok: false, message: norm.message };
  if (norm.total <= 0) {
    return { ok: false, message: 'Rincian ukuran oper garapan wajib diisi minimal 1 Pcs.' };
  }
  if (params.spkMotif) {
    const modeCheck = validateSizeBreakdownMatchesMotifMode(params.spkMotif.sizeCutBreakdown, norm.bySize);
    if (!modeCheck.ok) return { ok: false, message: modeCheck.message };
  }
  if (norm.total !== params.transferPcs) {
    return {
      ok: false,
      message: `Total rincian ukuran oper (${norm.total} Pcs) harus sama dengan jumlah oper garapan (${params.transferPcs} Pcs).`,
    };
  }
  const transferable = getTransferableAssignmentSizeBreakdown(params.sourceAssignment, params.qcInspections);
  if (norm.total > transferable.totalTransferable) {
    return {
      ok: false,
      message:
        transferable.heldReworkPcs > 0
          ? `Sisa garapan yang dapat dioper hanya ${transferable.totalTransferable} Pcs (${transferable.heldReworkPcs} Pcs sedang dalam antrean rework dan ditahan pada penjahit asal).`
          : `Sisa garapan penjahit asal yang belum selesai QC hanya ${transferable.totalTransferable} Pcs.`,
    };
  }
  const caps = transferable.hasTypedBreakdown
    ? transferable.bySize
    : params.spkMotif && params.sewingAssignments
      ? getUntypedTransferCapsBySize(params.spkMotif, params.sewingAssignments, transferable.totalTransferable, params.qcInspections)
      : undefined;
  if (caps) {
    for (const sz of GARMENT_SIZE_ORDER) {
      const reqSz = norm.bySize[sz] ?? 0;
      const capSz = caps[sz] ?? 0;
      if (reqSz > capSz) {
        const label = formatGarmentSizeDisplay(sz);
        return {
          ok: false,
          message: transferable.hasTypedBreakdown
            ? `Jumlah oper ukuran ${label} (${reqSz} Pcs) melebihi sisa ukuran ${label} yang dapat dioper (${capSz} Pcs).`
            : `Jumlah oper ukuran ${label} (${reqSz} Pcs) melebihi sisa kuota potong ukuran ${label} (${capSz} Pcs).`,
        };
      }
    }
  }
  return { ok: true, message: 'Rincian ukuran oper garapan valid.', data: { normalized: norm.bySize, total: norm.total } };
}

export function validateCuttingBreakdownAgainstTypedSewing(
  spkMotifId: string,
  sanitizedBreakdown: SizeCutBreakdown,
  sewingAssignments: readonly SewingAssignment[],
): ActionResult {
  const typedAssigned = getTypedAssignedBySizeOnMotif(spkMotifId, sewingAssignments);
  for (const sz of GARMENT_SIZE_ORDER) {
    const assignedSz = typedAssigned[sz] ?? 0;
    const cutSz = sanitizedBreakdown[sz] ?? 0;
    if (cutSz < assignedSz) {
      const label = formatGarmentSizeDisplay(sz);
      return {
        ok: false,
        message: `Hasil potong ukuran ${label} (${cutSz} Pcs) tidak boleh kurang dari garapan jahit ukuran ${label} yang sudah dibagikan (${assignedSz} Pcs).`,
      };
    }
  }
  return { ok: true, message: 'OK' };
}
