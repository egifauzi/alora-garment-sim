import type { AloraDataset } from '../store/storeTypes';
import type {
  FabricRoll,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  ProductionSpk,
  QcInspection,
  SpkMotifItem,
  SpkStatus,
  SteamEntry,
} from '../types';
import { computeSpkTotalRejectPcs, isRollUsableForSpk } from './spkRollAndQuarantineMetrics';

export function areAllActiveSpkMotifsReadyToResume(
  spkId: string,
  spkMotifs: readonly SpkMotifItem[],
  fabricRolls: readonly FabricRoll[],
): boolean {
  const activeMotifs = spkMotifs.filter((m) => m.spkId === spkId && !m.droppedAt);
  if (activeMotifs.length === 0) return true;
  return activeMotifs.every(
    (m) =>
      m.totalCutPcs > 0 ||
      fabricRolls.some(
        (r) => r.spkId === spkId && r.motifId === m.motifId && isRollUsableForSpk(r),
      ),
  );
}

export function deriveSpkStatus(
  spk: ProductionSpk,
  spkMotifs: readonly SpkMotifItem[],
  fabricRolls: readonly FabricRoll[],
  fgBatches: readonly FinishedGoodsBatch[],
  fgUnits: readonly FinishedGoodsUnit[],
  qcInspections?: readonly QcInspection[],
  steamEntries?: readonly SteamEntry[]
): SpkStatus {
  if (spk.status === 'cancelled') {
    return 'cancelled';
  }

  const motifs = spkMotifs.filter((m) => m.spkId === spk.id);
  const activeMotifs = motifs.filter((m) => !m.droppedAt);
  const totalCutPcs = motifs.reduce((sum, m) => sum + m.totalCutPcs, 0);
  const allMotifsCut = activeMotifs.length > 0 && activeMotifs.every((m) => m.totalCutPcs > 0);

  const batches = fgBatches.filter((b) => b.spkId === spk.id);
  const scannedOrShippedPcs = batches.reduce(
    (sum, b) => sum + b.inStockPcs + b.shippedPcs,
    0
  );
  const pendingFgPcs = batches.reduce((sum, b) => {
    if (b.trackingMode === 'batch') {
      return sum + (b.status === 'pending_scan_in' ? b.initialPcs : 0);
    }
    const pendingUnits = fgUnits.filter(
      (u) => u.batchId === b.id && u.status === 'pending_scan_in'
    ).length;
    return sum + pendingUnits;
  }, 0);
  const reachedFgPcs = scannedOrShippedPcs + pendingFgPcs;

  const spkQcs = qcInspections ? qcInspections.filter((q) => q.spkId === spk.id) : [];
  const totalRejectPcs = qcInspections ? computeSpkTotalRejectPcs(spk.id, qcInspections) : 0;
  const totalPassedA = spkQcs.reduce((sum, q) => sum + Math.max(0, q.passedGradeAPcs), 0);
  const totalGradeB = spkQcs.reduce(
    (sum, q) => sum + Math.max(0, q.gradeBKainPcs) + Math.max(0, q.gradeBJahitPcs),
    0
  );
  const totalSteamedA =
    steamEntries !== undefined
      ? steamEntries
          .filter((st) => st.spkId === spk.id)
          .reduce((sum, st) => sum + Math.max(0, st.steamedGradeAPcs), 0)
      : batches
          .filter((b) => b.grade === 'A')
          .reduce((sum, b) => sum + Math.max(0, b.initialPcs), 0);

  const completedByFgOnly =
    allMotifsCut &&
    totalCutPcs > 0 &&
    pendingFgPcs === 0 &&
    scannedOrShippedPcs >= totalCutPcs;

  const completedWithRejects =
    allMotifsCut &&
    totalCutPcs > 0 &&
    totalRejectPcs > 0 &&
    pendingFgPcs === 0 &&
    totalPassedA + totalGradeB + totalRejectPcs >= totalCutPcs &&
    totalSteamedA >= totalPassedA &&
    scannedOrShippedPcs + totalRejectPcs >= totalCutPcs;

  if (completedByFgOnly || completedWithRejects) {
    return 'completed';
  }
  if (spk.status === 'ditunda_kain_cacat') {
    return 'ditunda_kain_cacat';
  }
  if (totalCutPcs > 0 && reachedFgPcs > 0) {
    return 'partial_warehouse';
  }
  if (totalCutPcs > 0 || spk.status === 'in_progress') {
    return 'in_progress';
  }
  if (hasUsableRollForSpk(spk.id, fabricRolls) || spk.status === 'cutting') {
    return 'cutting';
  }
  return 'planned';
}

export function hasUsableRollForSpk(spkId: string, fabricRolls: readonly FabricRoll[]): boolean {
  return fabricRolls.some(
    (r) =>
      r.spkId === spkId &&
      (r.status === 'issued_to_cutting' || r.status === 'consumed_in_spk' || r.yardUsedInSpk > 0)
  );
}

export function syncSpkStatuses(state: AloraDataset, nowIso?: string): AloraDataset {
  const now = nowIso ?? new Date().toISOString();
  let changed = false;
  const nextSpks = state.spks.map((spk) => {
    const nextStatus = deriveSpkStatus(
      spk,
      state.spkMotifs,
      state.fabricRolls,
      state.fgBatches,
      state.fgUnits,
      state.qcInspections,
      state.steamEntries
    );
    const nextCompletedAt =
      nextStatus === 'completed' ? (spk.completedAt ?? now) : undefined;
    const clearPause = nextStatus !== 'ditunda_kain_cacat' && Boolean(spk.pausedAt || spk.pauseReason);
    if (nextStatus === spk.status && nextCompletedAt === spk.completedAt && !clearPause) {
      return spk;
    }
    changed = true;
    const updated: ProductionSpk = {
      ...spk,
      status: nextStatus,
      updatedAt: now,
      ...(nextCompletedAt ? { completedAt: nextCompletedAt } : {}),
    };
    if (!nextCompletedAt) {
      delete updated.completedAt;
    }
    if (clearPause) {
      delete updated.pausedAt;
      delete updated.pauseReason;
    }
    return updated;
  });
  return changed ? { ...state, spks: nextSpks } : state;
}
