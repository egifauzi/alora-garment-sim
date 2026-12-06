import type { AloraDataset } from '../store/storeTypes';
import type {
  FabricRoll,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  ProductionSpk,
  SpkMotifItem,
  SpkStatus,
} from '../types';

export function deriveSpkStatus(
  spk: ProductionSpk,
  spkMotifs: SpkMotifItem[],
  fabricRolls: FabricRoll[],
  fgBatches: FinishedGoodsBatch[],
  fgUnits: FinishedGoodsUnit[]
): SpkStatus {
  if (spk.status === 'cancelled') {
    return 'cancelled';
  }

  const motifs = spkMotifs.filter((m) => m.spkId === spk.id);
  const totalCutPcs = motifs.reduce((sum, m) => sum + m.totalCutPcs, 0);
  const allMotifsCut = motifs.length > 0 && motifs.every((m) => m.totalCutPcs > 0);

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

  if (allMotifsCut && totalCutPcs > 0 && scannedOrShippedPcs >= totalCutPcs) {
    return 'completed';
  }
  if (totalCutPcs > 0 && reachedFgPcs > 0) {
    return 'partial_warehouse';
  }
  if (totalCutPcs > 0 || spk.status === 'in_progress') {
    return 'in_progress';
  }
  if (fabricRolls.some((r) => r.spkId === spk.id) || spk.status === 'cutting') {
    return 'cutting';
  }
  return 'planned';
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
      state.fgUnits
    );
    const nextCompletedAt =
      nextStatus === 'completed' ? (spk.completedAt ?? now) : undefined;
    if (nextStatus === spk.status && nextCompletedAt === spk.completedAt) {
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
    return updated;
  });
  return changed ? { ...state, spks: nextSpks } : state;
}
