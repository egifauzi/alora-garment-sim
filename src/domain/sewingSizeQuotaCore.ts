import type { GarmentSize, QcInspection, SewingAssignment, SizeCutBreakdown } from '../types';
import {
  hasAllSizeBreakdownValue,
  hasMixedAllAndSizedBreakdown,
  hasSizedBreakdownValues,
  isAllSizeOnlyBreakdown,
} from '../utils/sizeBreakdownFormatters';
import { GARMENT_SIZE_ORDER } from './qcSizeAndReworkEngine';
import { getUninspectedAssignmentPcs } from './quotaGuards';

export type SizeCountMap = Partial<Record<GarmentSize, number>>;

export interface AssignmentQcRemainingSummary {
  totalRemaining: number;
  hasTypedBreakdown: boolean;
  remainingBySize: SizeCountMap;
  overshootBySize: SizeCountMap;
  hasReconciliationDrift: boolean;
}

export function posIntSize(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function hasPositiveSizeBreakdown(map?: SizeCountMap): boolean {
  if (!map) return false;
  return GARMENT_SIZE_ORDER.some((sz) => posIntSize(map[sz]) > 0);
}

export function getNetAssignmentSizeBreakdown(sa: SewingAssignment): SizeCountMap | undefined {
  if (!hasPositiveSizeBreakdown(sa.sizeBreakdown)) return undefined;
  const netTotal = Math.max(0, posIntSize(sa.assignedPcs) - posIntSize(sa.returnedUnsewnPcs));
  const out: SizeCountMap = {};
  if (netTotal <= 0) return out;
  for (const sz of GARMENT_SIZE_ORDER) {
    const assigned = posIntSize(sa.sizeBreakdown?.[sz]);
    const returned = posIntSize(sa.returnedSizeBreakdown?.[sz]);
    const net = Math.min(netTotal, Math.max(0, assigned - returned));
    if (net > 0) out[sz] = net;
  }
  return out;
}

export function getFinalizedQcBySizeForAssignment(
  assignmentId: string,
  qcInspections: readonly QcInspection[],
): SizeCountMap {
  const finalizedBySize: SizeCountMap = {};
  for (const qc of qcInspections) {
    if (qc.sewingAssignmentId !== assignmentId || !qc.sizeMatrix) continue;
    for (const sz of GARMENT_SIZE_ORDER) {
      const cell = qc.sizeMatrix[sz];
      if (!cell) continue;
      const done = posIntSize(cell.gradeA) + posIntSize(cell.gradeB) + posIntSize(cell.reject);
      if (done > 0) finalizedBySize[sz] = (finalizedBySize[sz] ?? 0) + done;
    }
  }
  return finalizedBySize;
}

export function getAssignmentQcRemainingSummary(
  sa: SewingAssignment,
  qcInspections: readonly QcInspection[],
): AssignmentQcRemainingSummary {
  const totalRemaining = getUninspectedAssignmentPcs(sa, qcInspections);
  const netBySize = getNetAssignmentSizeBreakdown(sa);
  if (netBySize === undefined) {
    return {
      totalRemaining,
      hasTypedBreakdown: false,
      remainingBySize: {},
      overshootBySize: {},
      hasReconciliationDrift: false,
    };
  }
  const finalizedBySize = getFinalizedQcBySizeForAssignment(sa.id, qcInspections);
  const remainingBySize: SizeCountMap = {};
  const overshootBySize: SizeCountMap = {};
  let sumRemaining = 0;
  for (const sz of GARMENT_SIZE_ORDER) {
    const net = posIntSize(netBySize[sz]);
    const done = posIntSize(finalizedBySize[sz]);
    if (done > net) {
      overshootBySize[sz] = done - net;
    } else {
      const rem = Math.min(totalRemaining, net - done);
      if (rem > 0) {
        remainingBySize[sz] = rem;
        sumRemaining += rem;
      }
    }
  }
  const hasOvershoot = GARMENT_SIZE_ORDER.some((sz) => posIntSize(overshootBySize[sz]) > 0);
  return {
    totalRemaining,
    hasTypedBreakdown: true,
    remainingBySize,
    overshootBySize,
    hasReconciliationDrift: hasOvershoot || sumRemaining !== totalRemaining,
  };
}

export function validateSizeBreakdownMatchesMotifMode(
  cutBreakdown: SizeCutBreakdown,
  requested: SizeCountMap,
): { ok: true; message: string } | { ok: false; message: string } {
  if (hasMixedAllAndSizedBreakdown(requested)) {
    return {
      ok: false,
      message: 'Tidak boleh mencampur All Size (1 ukuran) dengan seri S–XL pada garapan yang sama.',
    };
  }
  if (isAllSizeOnlyBreakdown(cutBreakdown) && hasSizedBreakdownValues(requested)) {
    return {
      ok: false,
      message: 'Motif ini memakai mode All Size (1 ukuran), tidak dapat memilih ukuran S–XL.',
    };
  }
  if (hasSizedBreakdownValues(cutBreakdown) && hasAllSizeBreakdownValue(requested)) {
    return {
      ok: false,
      message: 'Motif ini memakai mode Seri S–XL, tidak dapat memilih All Size.',
    };
  }
  return { ok: true, message: 'OK' };
}
