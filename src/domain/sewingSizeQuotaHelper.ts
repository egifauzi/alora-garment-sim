import type {
  ActionResult,
  GarmentSize,
  QcInspection,
  SewingAssignment,
  SizeCutBreakdown,
  SpkMotifItem,
} from '../types';
import { GARMENT_SIZE_ORDER } from './qcSizeAndReworkEngine';
import { getRemainingSewingQuota, getUninspectedAssignmentPcs } from './quotaGuards';

export type SizeCountMap = Partial<Record<GarmentSize, number>>;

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
  hasTypedBreakdown: boolean;
  bySize: SizeCountMap;
}

function posInt(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function hasPositiveSizeBreakdown(map?: SizeCountMap): boolean {
  if (!map) return false;
  return GARMENT_SIZE_ORDER.some((sz) => posInt(map[sz]) > 0);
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
        message: `Jumlah ukuran ${sz} wajib berupa bilangan bulat >= 0.`,
      };
    }
    if (raw > 0) {
      bySize[sz] = raw;
      total += raw;
    }
  }
  return { ok: true, total, bySize };
}

export function getNetAssignmentSizeBreakdown(sa: SewingAssignment): SizeCountMap | undefined {
  if (!hasPositiveSizeBreakdown(sa.sizeBreakdown)) return undefined;
  const netTotal = Math.max(0, posInt(sa.assignedPcs) - posInt(sa.returnedUnsewnPcs));
  const out: SizeCountMap = {};
  if (netTotal <= 0) return out;
  for (const sz of GARMENT_SIZE_ORDER) {
    const assigned = posInt(sa.sizeBreakdown?.[sz]);
    const returned = posInt(sa.returnedSizeBreakdown?.[sz]);
    const net = Math.min(netTotal, Math.max(0, assigned - returned));
    if (net > 0) out[sz] = net;
  }
  return out;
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
      const qty = posInt(net[sz]);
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
      untypedAssignedTotal += Math.max(0, posInt(sa.assignedPcs) - posInt(sa.returnedUnsewnPcs));
    }
  }
  const bySize: SizeCountMap = {};
  for (const sz of GARMENT_SIZE_ORDER) {
    const cutQty = posInt(spkMotif.sizeCutBreakdown?.[sz]);
    const raw = Math.max(0, cutQty - (typedNetAssigned[sz] ?? 0));
    const capped = Math.min(raw, totalRemaining);
    if (capped > 0) bySize[sz] = capped;
  }
  return { totalRemaining, untypedAssignedTotal, bySize };
}

export function getTransferableAssignmentSizeBreakdown(
  sa: SewingAssignment,
  qcInspections: readonly QcInspection[],
): TransferableAssignmentSizeBreakdown {
  const totalTransferable = getUninspectedAssignmentPcs(sa, qcInspections);
  const netBySize = getNetAssignmentSizeBreakdown(sa);
  if (netBySize === undefined) {
    return { totalTransferable, hasTypedBreakdown: false, bySize: {} };
  }
  const finalizedBySize: SizeCountMap = {};
  for (const qc of qcInspections) {
    if (qc.sewingAssignmentId !== sa.id || !qc.sizeMatrix) continue;
    for (const sz of GARMENT_SIZE_ORDER) {
      const cell = qc.sizeMatrix[sz];
      if (!cell) continue;
      const done = posInt(cell.gradeA) + posInt(cell.gradeB) + posInt(cell.reject);
      if (done > 0) finalizedBySize[sz] = (finalizedBySize[sz] ?? 0) + done;
    }
  }
  const bySize: SizeCountMap = {};
  for (const sz of GARMENT_SIZE_ORDER) {
    const rem = Math.min(
      totalTransferable,
      Math.max(0, posInt(netBySize[sz]) - posInt(finalizedBySize[sz])),
    );
    if (rem > 0) bySize[sz] = rem;
  }
  return { totalTransferable, hasTypedBreakdown: true, bySize };
}

export function getRemainingAssignmentQcBySize(
  sa: SewingAssignment,
  qcInspections: readonly QcInspection[],
): SizeCountMap | undefined {
  const res = getTransferableAssignmentSizeBreakdown(sa, qcInspections);
  return res.hasTypedBreakdown ? res.bySize : undefined;
}

export function incrementSizeBreakdown(
  base: SizeCountMap | undefined,
  delta: SizeCountMap,
): SizeCountMap {
  const out: SizeCountMap = {};
  for (const sz of GARMENT_SIZE_ORDER) {
    const sum = posInt(base?.[sz]) + posInt(delta[sz]);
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
      return {
        ok: false,
        message: `Jumlah ukuran ${sz} (${reqSz} Pcs) melebihi sisa kuota potong ukuran ${sz} (${remSz} Pcs).`,
      };
    }
  }
  return {
    ok: true,
    message: 'Rincian ukuran garapan jahit valid.',
    data: { normalized: norm.bySize, total: norm.total },
  };
}

export function getUntypedTransferCapsBySize(
  spkMotif: Pick<SpkMotifItem, 'id' | 'sizeCutBreakdown'>,
  sewingAssignments: readonly SewingAssignment[],
  totalTransferable: number,
): SizeCountMap {
  const safeTotal = posInt(totalTransferable);
  const out: SizeCountMap = {};
  if (safeTotal <= 0) return out;
  const typedAssigned = getTypedAssignedBySizeOnMotif(spkMotif.id, sewingAssignments);
  for (const sz of GARMENT_SIZE_ORDER) {
    const cutQty = posInt(spkMotif.sizeCutBreakdown?.[sz]);
    const cap = Math.min(safeTotal, Math.max(0, cutQty - (typedAssigned[sz] ?? 0)));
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
  if (norm.total !== params.transferPcs) {
    return {
      ok: false,
      message: `Total rincian ukuran oper (${norm.total} Pcs) harus sama dengan jumlah oper garapan (${params.transferPcs} Pcs).`,
    };
  }
  const transferable = getTransferableAssignmentSizeBreakdown(
    params.sourceAssignment,
    params.qcInspections,
  );
  if (norm.total > transferable.totalTransferable) {
    return {
      ok: false,
      message: `Sisa garapan penjahit asal yang belum selesai QC hanya ${transferable.totalTransferable} Pcs.`,
    };
  }
  if (transferable.hasTypedBreakdown) {
    for (const sz of GARMENT_SIZE_ORDER) {
      const reqSz = norm.bySize[sz] ?? 0;
      const availSz = transferable.bySize[sz] ?? 0;
      if (reqSz > availSz) {
        return {
          ok: false,
          message: `Jumlah oper ukuran ${sz} (${reqSz} Pcs) melebihi sisa ukuran ${sz} penjahit asal (${availSz} Pcs).`,
        };
      }
    }
  } else if (params.spkMotif && params.sewingAssignments) {
    const untypedCaps = getUntypedTransferCapsBySize(
      params.spkMotif,
      params.sewingAssignments,
      transferable.totalTransferable,
    );
    for (const sz of GARMENT_SIZE_ORDER) {
      const reqSz = norm.bySize[sz] ?? 0;
      const capSz = untypedCaps[sz] ?? 0;
      if (reqSz > capSz) {
        return {
          ok: false,
          message: `Jumlah oper ukuran ${sz} (${reqSz} Pcs) melebihi sisa kuota potong ukuran ${sz} (${capSz} Pcs).`,
        };
      }
    }
  }
  return {
    ok: true,
    message: 'Rincian ukuran oper garapan valid.',
    data: { normalized: norm.bySize, total: norm.total },
  };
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
      return {
        ok: false,
        message: `Hasil potong ukuran ${sz} (${cutSz} Pcs) tidak boleh kurang dari garapan jahit ukuran ${sz} yang sudah dibagikan (${assignedSz} Pcs).`,
      };
    }
  }
  return { ok: true, message: 'OK' };
}
