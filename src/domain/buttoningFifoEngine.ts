import type {
  ButtoningAssignment, FabricMotif, MasterModel, PieceRateLedgerRow, ProductionSpk, QcInspection, SpkMotifItem,
} from '../types';

export interface ButtoningQcSlice { assignment: ButtoningAssignment; grade: 'A' | 'B'; qtyPcs: number; }

export interface ButtoningBatchFifoStatus {
  assignmentId: string; spkMotifId: string; qtyPcs: number; consumedPcs: number;
  remainingPcs: number; statusLabel: string; statusTone: 'success' | 'warning';
}

function compareIsoChronological(isoA: string, isoB: string, idxA: number, idxB: number): number {
  const tA = Date.parse(isoA);
  const tB = Date.parse(isoB);
  if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) return tA - tB;
  const cmp = isoA.localeCompare(isoB);
  return cmp !== 0 ? cmp : idxA - idxB;
}

function isIsoOnOrBefore(createdIso: string, inspectedIso: string): boolean {
  const tCreated = Date.parse(createdIso);
  const tInspected = Date.parse(inspectedIso);
  return Number.isFinite(tCreated) && Number.isFinite(tInspected) ? tCreated <= tInspected : createdIso <= inspectedIso;
}

export function sortMotifButtoningChronological(
  buttoningAssignments: readonly ButtoningAssignment[],
  spkMotifId: string
): ButtoningAssignment[] {
  return buttoningAssignments
    .map((ba, idx) => ({ ba, idx }))
    .filter((entry) => entry.ba.spkMotifId === spkMotifId)
    .sort((a, b) => compareIsoChronological(a.ba.createdAt, b.ba.createdAt, a.idx, b.idx))
    .map((entry) => entry.ba);
}

export function getCreditedButtoningByAssignment(params: {
  buttoningAssignments: readonly ButtoningAssignment[];
  pieceRateLedger?: readonly PieceRateLedgerRow[];
  qcInspections?: readonly QcInspection[];
  spkMotifId: string;
}): Map<string, number> {
  const motifAssignments = sortMotifButtoningChronological(params.buttoningAssignments, params.spkMotifId);
  const credited = new Map<string, number>(motifAssignments.map((b) => [b.id, 0]));
  if (motifAssignments.length === 0) return credited;

  const buttonRows = (params.pieceRateLedger ?? [])
    .map((row, idx) => ({ row, idx }))
    .filter(({ row }) =>
      row.spkMotifId === params.spkMotifId &&
      (row.roleCategory === 'button_combined' || row.roleCategory === 'button_lubang') &&
      row.qtyPcs > 0
    )
    .sort((a, b) => compareIsoChronological(a.row.earnedAt, b.row.earnedAt, a.idx, b.idx))
    .map((e) => e.row);

  const motifQcs = (params.qcInspections ?? [])
    .map((qc, idx) => ({ qc, idx }))
    .filter(({ qc }) => qc.spkMotifId === params.spkMotifId)
    .sort((a, b) => compareIsoChronological(a.qc.inspectedAt, b.qc.inspectedAt, a.idx, b.idx))
    .map((e) => e.qc);
  const passedAFromQc = motifQcs.reduce((s, q) => s + Math.max(0, q.passedGradeAPcs), 0);

  if (params.pieceRateLedger !== undefined && (buttonRows.length > 0 || passedAFromQc === 0)) {
    const assignmentById = new Map(motifAssignments.map((b) => [b.id, b]));
    let legacyPoolPcs = 0;
    for (const row of buttonRows) {
      const matched = row.buttoningAssignmentId ? assignmentById.get(row.buttoningAssignmentId) : undefined;
      if (matched) {
        const take = Math.min(row.qtyPcs, Math.max(0, matched.qtyPcs - (credited.get(matched.id) ?? 0)));
        credited.set(matched.id, (credited.get(matched.id) ?? 0) + take);
        legacyPoolPcs += row.qtyPcs - take;
      } else {
        legacyPoolPcs += row.qtyPcs;
      }
    }
    for (const ba of motifAssignments) {
      if (legacyPoolPcs <= 0) break;
      const take = Math.min(Math.max(0, ba.qtyPcs - (credited.get(ba.id) ?? 0)), legacyPoolPcs);
      if (take > 0) {
        credited.set(ba.id, (credited.get(ba.id) ?? 0) + take);
        legacyPoolPcs -= take;
      }
    }
    return credited;
  }

  for (const qc of motifQcs) {
    const preferred = qc.buttoningAssignmentId
      ? motifAssignments.find((b) => b.id === qc.buttoningAssignmentId)
      : undefined;
    const ordered = preferred ? [preferred, ...motifAssignments.filter((b) => b.id !== preferred.id)] : motifAssignments;
    let remA = Math.max(0, qc.passedGradeAPcs);
    for (const ba of ordered) {
      if (remA <= 0) break;
      const take = Math.min(Math.max(0, ba.qtyPcs - (credited.get(ba.id) ?? 0)), remA);
      if (take > 0) {
        credited.set(ba.id, (credited.get(ba.id) ?? 0) + take);
        remA -= take;
      }
    }
    let remB = Math.max(0, qc.gradeBKainPcs) + Math.max(0, qc.gradeBJahitPcs);
    for (const ba of ordered) {
      if (remB <= 0) break;
      if (!isIsoOnOrBefore(ba.createdAt, qc.inspectedAt)) continue;
      const take = Math.min(Math.max(0, ba.qtyPcs - (credited.get(ba.id) ?? 0)), remB);
      if (take > 0) {
        credited.set(ba.id, (credited.get(ba.id) ?? 0) + take);
        remB -= take;
      }
    }
  }
  return credited;
}

export function allocateButtoningQcSlices(params: {
  buttoningAssignments: readonly ButtoningAssignment[];
  pieceRateLedger: readonly PieceRateLedgerRow[];
  qcInspections?: readonly QcInspection[];
  spkMotifId: string;
  preferredButtoningAssignmentId?: string;
  passedGradeAPcs: number;
  gradeBTotalPcs: number;
}): ButtoningQcSlice[] {
  const motifAssignments = sortMotifButtoningChronological(params.buttoningAssignments, params.spkMotifId);
  if (motifAssignments.length === 0) return [];
  const credited = getCreditedButtoningByAssignment({
    buttoningAssignments: params.buttoningAssignments,
    pieceRateLedger: params.pieceRateLedger,
    qcInspections: params.qcInspections,
    spkMotifId: params.spkMotifId,
  });
  const remaining = new Map(motifAssignments.map((ba) => [ba.id, Math.max(0, ba.qtyPcs - (credited.get(ba.id) ?? 0))]));
  const preferred =
    params.preferredButtoningAssignmentId && (remaining.get(params.preferredButtoningAssignmentId) ?? 0) > 0
      ? motifAssignments.find((ba) => ba.id === params.preferredButtoningAssignmentId)
      : undefined;
  const ordered = preferred ? [preferred, ...motifAssignments.filter((ba) => ba.id !== preferred.id)] : motifAssignments;

  const slices: ButtoningQcSlice[] = [];
  const consume = (grade: 'A' | 'B', rawQty: number) => {
    let needed = Number.isFinite(rawQty) ? Math.max(0, Math.floor(rawQty)) : 0;
    for (const ba of ordered) {
      if (needed <= 0) break;
      const avail = remaining.get(ba.id) ?? 0;
      if (avail <= 0) continue;
      const take = Math.min(avail, needed);
      slices.push({ assignment: ba, grade, qtyPcs: take });
      remaining.set(ba.id, avail - take);
      needed -= take;
    }
  };
  consume('A', params.passedGradeAPcs);
  consume('B', params.gradeBTotalPcs);
  return slices;
}

export function getUnbuttonedGradeBPcsOnMotif(
  spkMotifId: string,
  qcInspections: readonly QcInspection[],
  pieceRateLedger?: readonly PieceRateLedgerRow[],
  buttoningAssignments: readonly ButtoningAssignment[] = []
): number {
  const totalInspectedGradeB = qcInspections
    .filter((q) => q.spkMotifId === spkMotifId)
    .reduce((s, q) => s + Math.max(0, q.gradeBKainPcs) + Math.max(0, q.gradeBJahitPcs), 0);
  if (totalInspectedGradeB <= 0) return 0;
  if (pieceRateLedger !== undefined) {
    const motifGradeBRows = pieceRateLedger.filter(
      (lr) => lr.spkMotifId === spkMotifId && lr.gradeAttributed === 'B'
    );
    const combinedB = motifGradeBRows
      .filter((lr) => lr.roleCategory === 'button_combined')
      .reduce((s, lr) => s + Math.max(0, lr.qtyPcs), 0);
    const lubangB = motifGradeBRows
      .filter((lr) => lr.roleCategory === 'button_lubang')
      .reduce((s, lr) => s + Math.max(0, lr.qtyPcs), 0);
    const pasangB = motifGradeBRows
      .filter((lr) => lr.roleCategory === 'button_pasang')
      .reduce((s, lr) => s + Math.max(0, lr.qtyPcs), 0);
    const buttonedB = combinedB + Math.max(lubangB, pasangB);
    return Math.max(0, totalInspectedGradeB - buttonedB);
  }
  const credited = getCreditedButtoningByAssignment({ buttoningAssignments, qcInspections, spkMotifId });
  const totalConsumed = Array.from(credited.values()).reduce((s, v) => s + v, 0);
  const passedA = qcInspections.filter((q) => q.spkMotifId === spkMotifId).reduce((s, q) => s + Math.max(0, q.passedGradeAPcs), 0);
  return Math.max(0, totalInspectedGradeB - Math.max(0, totalConsumed - passedA));
}

export function getUnbuttonedFinalizedPcsOnMotif(
  spkMotifId: string,
  qcInspections: readonly QcInspection[],
  pieceRateLedger?: readonly PieceRateLedgerRow[],
  buttoningAssignments: readonly ButtoningAssignment[] = []
): number {
  const unbuttonedGradeB = getUnbuttonedGradeBPcsOnMotif(
    spkMotifId,
    qcInspections,
    pieceRateLedger,
    buttoningAssignments
  );
  const totalRejectPcs = qcInspections
    .filter((q) => q.spkMotifId === spkMotifId)
    .reduce((s, q) => s + Math.max(0, q.rejectTailorPcs ?? 0), 0);
  return unbuttonedGradeB + totalRejectPcs;
}

export function computeButtoningBatchFifoStatuses(params: {
  buttoningAssignments: readonly ButtoningAssignment[];
  qcInspections: readonly QcInspection[];
  pieceRateLedger?: readonly PieceRateLedgerRow[];
}): Map<string, ButtoningBatchFifoStatus> {
  const out = new Map<string, ButtoningBatchFifoStatus>();
  for (const spkMotifId of new Set(params.buttoningAssignments.map((ba) => ba.spkMotifId))) {
    const credited = getCreditedButtoningByAssignment({ ...params, spkMotifId });
    for (const ba of params.buttoningAssignments) {
      if (ba.spkMotifId !== spkMotifId) continue;
      const consumedPcs = Math.min(ba.qtyPcs, Math.max(0, credited.get(ba.id) ?? 0));
      const remainingPcs = Math.max(0, ba.qtyPcs - consumedPcs);
      const statusTone: 'success' | 'warning' = remainingPcs <= 0 ? 'success' : 'warning';
      const statusLabel = remainingPcs <= 0
        ? 'Selesai Lanjut QC'
        : consumedPcs > 0 ? `Menunggu QC: ${remainingPcs} / ${ba.qtyPcs} Pcs` : `Menunggu QC: ${remainingPcs} Pcs`;
      out.set(ba.id, { assignmentId: ba.id, spkMotifId, qtyPcs: ba.qtyPcs, consumedPcs, remainingPcs, statusLabel, statusTone });
    }
  }
  return out;
}

export function buildButtonMotifSelectOptions(
  buttonEligibleMotifs: SpkMotifItem[], spks: ProductionSpk[], fabricMotifs: FabricMotif[], models: MasterModel[]
) {
  return buttonEligibleMotifs.map((sm) => {
    const spk = spks.find((x) => x.id === sm.spkId);
    const m = fabricMotifs.find((x) => x.id === sm.motifId);
    const mdl = spk ? models.find((x) => x.id === spk.modelId) : undefined;
    return {
      value: sm.id, label: `${spk?.spkCode ?? ''} — ${m?.motifName ?? sm.motifId}`,
      sublabel: `${mdl?.modelName ?? ''}${m?.colorVariant ? ` • ${m.colorVariant}` : ''}`,
      badge: `${spk?.titikKancing ?? 0} ttk`,
      thumbnailSrc: m?.photoUrl, thumbnailAlt: m?.motifName, thumbnailColorHint: m?.colorVariant, showThumbnail: true,
    };
  });
}
