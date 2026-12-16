import type {
  ActionResult,
  GarmentSize,
  QcInspection,
  QcSizeMatrix,
  SewingAssignment,
  SpkMotifItem,
} from '../types';
import { getUninspectedAssignmentPcs } from './quotaGuards';

export const GARMENT_SIZE_ORDER: readonly GarmentSize[] = ['ALL', 'S', 'M', 'L', 'XL'];

export function createEmptyQcSizeMatrix(): QcSizeMatrix {
  return {
    ALL: { gradeA: 0, gradeB: 0, rework: 0, reject: 0 },
    S: { gradeA: 0, gradeB: 0, rework: 0, reject: 0 },
    M: { gradeA: 0, gradeB: 0, rework: 0, reject: 0 },
    L: { gradeA: 0, gradeB: 0, rework: 0, reject: 0 },
    XL: { gradeA: 0, gradeB: 0, rework: 0, reject: 0 },
  };
}

export function getActiveSpkMotifSizes(
  spkMotif?: Pick<SpkMotifItem, 'sizeCutBreakdown' | 'totalCutPcs'>,
): GarmentSize[] {
  const breakdown = spkMotif?.sizeCutBreakdown;
  if (!breakdown) return ['ALL'];
  const active = GARMENT_SIZE_ORDER.filter((sz) => (breakdown[sz] ?? 0) > 0);
  return active.length > 0 ? active : ['ALL'];
}

export interface QcSizeMatrixSummary {
  totalGradeA: number;
  totalGradeB: number;
  totalRework: number;
  totalReject: number;
  gradeABySize: Partial<Record<GarmentSize, number>>;
  gradeBBySize: Partial<Record<GarmentSize, number>>;
  reworkBySize: Partial<Record<GarmentSize, number>>;
  rejectBySize: Partial<Record<GarmentSize, number>>;
}

function posInt(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function validateQcSizeMatrix(matrix?: Partial<QcSizeMatrix>): ActionResult {
  if (!matrix) return { ok: true, message: 'Matriks kosong.' };
  for (const sz of GARMENT_SIZE_ORDER) {
    const c = matrix[sz];
    if (!c) continue;
    if ([c.gradeA, c.gradeB, c.rework, c.reject].some((v) => !Number.isInteger(v) || v < 0)) {
      return { ok: false, message: `Input matriks QC ukuran ${sz} wajib berupa bilangan bulat >= 0.` };
    }
  }
  return { ok: true, message: 'Matriks QC per ukuran valid.' };
}

export function normalizeSizeCounts(
  counts?: Partial<Record<GarmentSize, number>>,
): { ok: true; total: number; bySize: Partial<Record<GarmentSize, number>> } | { ok: false; message: string } {
  const bySize: Partial<Record<GarmentSize, number>> = {};
  let total = 0;
  if (!counts) return { ok: true, total: 0, bySize };
  for (const sz of GARMENT_SIZE_ORDER) {
    const raw = counts[sz];
    if (raw === undefined) continue;
    if (!Number.isInteger(raw) || raw < 0) {
      return { ok: false, message: `Jumlah penyelesaian rework ukuran ${sz} wajib berupa bilangan bulat >= 0.` };
    }
    if (raw > 0) {
      bySize[sz] = raw;
      total += raw;
    }
  }
  return { ok: true, total, bySize };
}

export function aggregateQcSizeMatrix(matrix?: Partial<QcSizeMatrix>): QcSizeMatrixSummary {
  const gradeABySize: Partial<Record<GarmentSize, number>> = {};
  const gradeBBySize: Partial<Record<GarmentSize, number>> = {};
  const reworkBySize: Partial<Record<GarmentSize, number>> = {};
  const rejectBySize: Partial<Record<GarmentSize, number>> = {};
  let totalGradeA = 0;
  let totalGradeB = 0;
  let totalRework = 0;
  let totalReject = 0;

  if (matrix) {
    for (const sz of GARMENT_SIZE_ORDER) {
      const cell = matrix[sz];
      if (!cell) continue;
      const a = posInt(cell.gradeA);
      const b = posInt(cell.gradeB);
      const rw = posInt(cell.rework);
      const rj = posInt(cell.reject);
      if (a > 0) { gradeABySize[sz] = a; totalGradeA += a; }
      if (b > 0) { gradeBBySize[sz] = b; totalGradeB += b; }
      if (rw > 0) { reworkBySize[sz] = rw; totalRework += rw; }
      if (rj > 0) { rejectBySize[sz] = rj; totalReject += rj; }
    }
  }

  return {
    totalGradeA, totalGradeB, totalRework, totalReject,
    gradeABySize, gradeBBySize, reworkBySize, rejectBySize,
  };
}

export function formatSizeCountsCompact(counts?: Partial<Record<GarmentSize, number>>): string {
  if (!counts) return '';
  const parts: string[] = [];
  for (const sz of GARMENT_SIZE_ORDER) {
    const qty = posInt(counts[sz]);
    if (qty > 0) parts.push(`${sz}: ${qty}`);
  }
  return parts.join(' • ');
}

export interface OpenReworkQueueItem {
  sewingAssignmentId: string;
  spkId: string;
  spkMotifId: string;
  workerId: string;
  openReworkPcs: number;
  openReworkBySize: Partial<Record<GarmentSize, number>>;
  latestInspectedAt: string;
  latestNotes?: string;
}

export function computeOpenReworkQueue(params: {
  sewingAssignments: readonly SewingAssignment[];
  qcInspections: readonly QcInspection[];
}): OpenReworkQueueItem[] {
  const items: OpenReworkQueueItem[] = [];

  for (const sa of params.sewingAssignments) {
    const saQcs = params.qcInspections.filter((q) => q.sewingAssignmentId === sa.id);
    if (saQcs.length === 0) continue;

    const recordedRework = saQcs.reduce(
      (sum, q) => sum + Math.max(0, q.reworkSeamPcs) + Math.max(0, q.reworkPanelPcs),
      0,
    );
    const resolvedRework = saQcs.reduce((sum, q) => sum + Math.max(0, q.resolvesReworkPcs ?? 0), 0);
    const uninspectedCap = getUninspectedAssignmentPcs(sa, params.qcInspections);
    const openReworkPcs = Math.min(uninspectedCap, Math.max(0, recordedRework - resolvedRework));
    if (openReworkPcs <= 0) continue;

    const openReworkBySize: Partial<Record<GarmentSize, number>> = {};
    let budget = openReworkPcs;
    for (const sz of GARMENT_SIZE_ORDER) {
      if (budget <= 0) break;
      const recordedSz = saQcs.reduce((s, q) => s + posInt(q.sizeMatrix?.[sz]?.rework), 0);
      const resolvedSz = saQcs.reduce((s, q) => s + posInt(q.resolvesReworkBySize?.[sz]), 0);
      const take = Math.min(Math.max(0, recordedSz - resolvedSz), budget);
      if (take > 0) {
        openReworkBySize[sz] = take;
        budget -= take;
      }
    }

    const reworkQcs = saQcs.filter((q) => q.reworkSeamPcs + q.reworkPanelPcs > 0);
    const latestSource = (reworkQcs.length > 0 ? reworkQcs : saQcs).reduce((latest, cur) =>
      cur.inspectedAt.localeCompare(latest.inspectedAt) > 0 ? cur : latest,
    );

    items.push({
      sewingAssignmentId: sa.id,
      spkId: sa.spkId,
      spkMotifId: sa.spkMotifId,
      workerId: sa.workerId,
      openReworkPcs,
      openReworkBySize,
      latestInspectedAt: latestSource.inspectedAt,
      ...(latestSource.notes?.trim() ? { latestNotes: latestSource.notes.trim() } : {}),
    });
  }

  return items.sort((a, b) => b.latestInspectedAt.localeCompare(a.latestInspectedAt));
}

export function buildFastFillGradeASizeMatrix(params: {
  activeSizes: readonly GarmentSize[];
  spkMotif?: Pick<SpkMotifItem, 'sizeCutBreakdown'>;
  qcInspectionsOnMotif: readonly QcInspection[];
  currentMatrix: QcSizeMatrix;
  maxFillableGradeA: number;
}): QcSizeMatrix {
  const next = createEmptyQcSizeMatrix();
  for (const sz of GARMENT_SIZE_ORDER) {
    const cur = params.currentMatrix[sz];
    next[sz] = {
      gradeA: 0,
      gradeB: posInt(cur?.gradeB),
      rework: posInt(cur?.rework),
      reject: posInt(cur?.reject),
    };
  }

  const target = Math.max(0, Math.floor(params.maxFillableGradeA));
  if (target <= 0) return next;

  const activeSet = new Set(params.activeSizes);
  const filtered = GARMENT_SIZE_ORDER.filter((sz) => activeSet.has(sz));
  const sizes: GarmentSize[] = filtered.length > 0 ? filtered : ['ALL'];

  const finalizedBySize: Partial<Record<GarmentSize, number>> = {};
  for (const q of params.qcInspectionsOnMotif) {
    if (!q.sizeMatrix) continue;
    for (const sz of GARMENT_SIZE_ORDER) {
      const c = q.sizeMatrix[sz];
      if (!c) continue;
      finalizedBySize[sz] = (finalizedBySize[sz] ?? 0) + posInt(c.gradeA) + posInt(c.gradeB) + posInt(c.reject);
    }
  }

  const remWeights = sizes.map((sz) => {
    const cutSz = posInt(params.spkMotif?.sizeCutBreakdown?.[sz]);
    const nonA = next[sz].gradeB + next[sz].rework + next[sz].reject;
    return Math.max(0, cutSz - (finalizedBySize[sz] ?? 0) - nonA);
  });
  const cutWeights = sizes.map((sz) => posInt(params.spkMotif?.sizeCutBreakdown?.[sz]));
  const weights =
    remWeights.some((w) => w > 0) ? remWeights : cutWeights.some((w) => w > 0) ? cutWeights : sizes.map(() => 1);
  const totalWeight = weights.reduce((s, w) => s + w, 0);

  const allocs = sizes.map((sz, idx) => {
    const exact = (target * weights[idx]) / totalWeight;
    const base = Math.floor(exact);
    return { sz, idx, weight: weights[idx], base, frac: exact - base };
  });
  let remainder = target - allocs.reduce((s, a) => s + a.base, 0);
  const byFrac = [...allocs].sort((a, b) => b.frac - a.frac || b.weight - a.weight || a.idx - b.idx);
  for (let i = 0; i < byFrac.length && remainder > 0; i++) {
    byFrac[i].base += 1;
    remainder -= 1;
  }
  for (const item of allocs) next[item.sz].gradeA = item.base;
  return next;
}
