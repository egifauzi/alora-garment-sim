import type {
  ButtoningAssignment,
  CustomerReturn,
  FabricRoll,
  FinishedGoodsBatch,
  InventoryTransaction,
  OutboundLog,
  PieceRateLedgerRow,
  ProductionSpk,
  QcInProcessLog,
  QcInspection,
  RemnantPermakTx,
  SewingAssignment,
  SpkMotifItem,
  SteamEntry,
  WasteLog,
} from '../types';
import { isRollUsableForSpk } from './spkRollAndQuarantineMetrics';

export interface SpkMotifEditLockDataset {
  spks: readonly ProductionSpk[];
  spkMotifs: readonly SpkMotifItem[];
  fabricRolls: readonly FabricRoll[];
  sewingAssignments: readonly SewingAssignment[];
  buttoningAssignments: readonly ButtoningAssignment[];
  qcInspections: readonly QcInspection[];
  qcInProcessLogs: readonly QcInProcessLog[];
  steamEntries: readonly SteamEntry[];
  fgBatches: readonly FinishedGoodsBatch[];
  outboundLogs: readonly OutboundLog[];
  customerReturns: readonly CustomerReturn[];
  pieceRateLedger: readonly PieceRateLedgerRow[];
  remnantPermakTxs: readonly RemnantPermakTx[];
}

export interface SpkCancelEligibilityDataset extends SpkMotifEditLockDataset {
  wasteLogs: readonly WasteLog[];
  inventoryTransactions: readonly InventoryTransaction[];
}

export interface SpkMotifEditLockResult {
  canEditTarget: boolean;
  canRemove: boolean;
  currentlyIssuedRolls: number;
  minTargetRolls: number;
  lockReason?: string;
}

export interface SpkCancelEligibilityResult {
  canCancel: boolean;
  reason?: string;
}

export interface SpkMotifDropEligibilityResult {
  canDrop: boolean;
  reason?: string;
}

export function hasMotifEverScannedOut(
  fabricRolls: readonly FabricRoll[],
  spkId: string,
  motifId: string
): boolean {
  return fabricRolls.some(
    (r) =>
      r.motifId === motifId &&
      (r.spkId === spkId ||
        r.previousSpkIdBeforeReturn === spkId ||
        Boolean(r.everIssuedSpkIds?.includes(spkId)))
  );
}

export function countActiveIssuedRollsForSpkMotif(
  fabricRolls: readonly FabricRoll[],
  spkId: string,
  motifId: string
): number {
  return fabricRolls.filter(
    (r) => r.spkId === spkId && r.motifId === motifId && isRollUsableForSpk(r)
  ).length;
}

export function evaluateSpkMotifEditLock(
  dataset: SpkMotifEditLockDataset,
  spkId: string,
  spkMotifId: string
): SpkMotifEditLockResult {
  const spk = dataset.spks.find((s) => s.id === spkId);
  const sm = dataset.spkMotifs.find(
    (m) => m.id === spkMotifId && m.spkId === spkId
  );

  if (!spk || !sm || spk.status === 'completed' || spk.status === 'cancelled') {
    return {
      canEditTarget: false,
      canRemove: false,
      currentlyIssuedRolls: 0,
      minTargetRolls: 1,
      lockReason: 'SPK sudah selesai/dibatalkan',
    };
  }

  if (sm.droppedAt) {
    return {
      canEditTarget: false,
      canRemove: false,
      currentlyIssuedRolls: 0,
      minTargetRolls: 1,
      lockReason: 'Motif sudah dibatalkan (retur penuh)',
    };
  }

  const spkMotifsInSpk = dataset.spkMotifs.filter((m) => m.spkId === spkId && !m.droppedAt);
  const currentlyIssuedRolls = countActiveIssuedRollsForSpkMotif(
    dataset.fabricRolls,
    spkId,
    sm.motifId
  );
  const minTargetRolls = Math.max(1, currentlyIssuedRolls);

  if (currentlyIssuedRolls > 0) {
    return {
      canEditTarget: true,
      canRemove: false,
      currentlyIssuedRolls,
      minTargetRolls,
      lockReason: `Sudah scan-out: ${currentlyIssuedRolls} roll`,
    };
  }

  if (hasMotifEverScannedOut(dataset.fabricRolls, spkId, sm.motifId)) {
    return {
      canEditTarget: true,
      canRemove: false,
      currentlyIssuedRolls,
      minTargetRolls,
      lockReason: 'Sudah pernah scan-out dari gudang',
    };
  }

  const breakdownSum = Object.values(sm.sizeCutBreakdown).reduce(
    (sum, v) => sum + Math.max(0, v),
    0
  );
  const effectiveCut = Math.max(sm.totalCutPcs, breakdownSum);
  if (effectiveCut > 0) {
    return {
      canEditTarget: true,
      canRemove: false,
      currentlyIssuedRolls,
      minTargetRolls,
      lockReason: `Sudah tercatat potong: ${effectiveCut} pcs`,
    };
  }

  const hasDownstream =
    dataset.sewingAssignments.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.buttoningAssignments.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.qcInspections.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.qcInProcessLogs.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.steamEntries.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.fgBatches.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.outboundLogs.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.customerReturns.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.pieceRateLedger.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.remnantPermakTxs.some((tx) => tx.spkId === spkId && tx.motifId === sm.motifId);

  if (hasDownstream) {
    return {
      canEditTarget: true,
      canRemove: false,
      currentlyIssuedRolls,
      minTargetRolls,
      lockReason: 'Sudah ada aktivitas lanjutan',
    };
  }

  if (spkMotifsInSpk.length <= 1) {
    return {
      canEditTarget: true,
      canRemove: false,
      currentlyIssuedRolls,
      minTargetRolls,
      lockReason: 'Motif terakhir SPK',
    };
  }

  return {
    canEditTarget: true,
    canRemove: true,
    currentlyIssuedRolls,
    minTargetRolls,
  };
}

export function evaluateSpkCancelEligibility(
  dataset: SpkCancelEligibilityDataset,
  spkId: string
): SpkCancelEligibilityResult {
  const spk = dataset.spks.find((s) => s.id === spkId);
  if (!spk) return { canCancel: false, reason: 'SPK tidak ditemukan.' };
  if (spk.status === 'completed' || spk.status === 'cancelled') {
    return { canCancel: false, reason: 'SPK sudah selesai/dibatalkan' };
  }

  const motifs = dataset.spkMotifs.filter((m) => m.spkId === spkId);
  const totalCut = motifs.reduce((sum, m) => {
    const bd = Object.values(m.sizeCutBreakdown).reduce((s, v) => s + Math.max(0, v), 0);
    return sum + Math.max(m.totalCutPcs, bd);
  }, 0);
  if (totalCut > 0) {
    return { canCancel: false, reason: `SPK sudah tercatat potong: ${totalCut} pcs.` };
  }

  const hasDownstream =
    dataset.sewingAssignments.some((r) => r.spkId === spkId) ||
    dataset.buttoningAssignments.some((r) => r.spkId === spkId) ||
    dataset.qcInspections.some((r) => r.spkId === spkId) ||
    dataset.qcInProcessLogs.some((r) => r.spkId === spkId) ||
    dataset.steamEntries.some((r) => r.spkId === spkId) ||
    dataset.fgBatches.some((r) => r.spkId === spkId) ||
    dataset.outboundLogs.some((r) => r.spkId === spkId) ||
    dataset.customerReturns.some((r) => r.spkId === spkId) ||
    dataset.pieceRateLedger.some((r) => r.spkId === spkId) ||
    dataset.remnantPermakTxs.some((tx) => tx.spkId === spkId) ||
    dataset.wasteLogs.some((w) => w.spkId === spkId);
  if (hasDownstream) {
    return { canCancel: false, reason: 'SPK sudah memiliki aktivitas produksi lanjutan.' };
  }

  const netAccByItem = new Map<string, number>();
  for (const tx of dataset.inventoryTransactions) {
    if (tx.spkId !== spkId) continue;
    const cur = netAccByItem.get(tx.itemId) ?? 0;
    if (tx.txType === 'out' && tx.allocationTarget === 'spk') {
      netAccByItem.set(tx.itemId, cur + tx.qty);
    } else if (tx.txType === 'return_from_spk') {
      netAccByItem.set(tx.itemId, cur - tx.qty);
    }
  }
  for (const netQty of netAccByItem.values()) {
    if (netQty > 1e-6) {
      return {
        canCancel: false,
        reason: 'Masih ada pemakaian aksesoris SPK yang belum dikembalikan ke gudang inventory.',
      };
    }
  }

  for (const r of dataset.fabricRolls) {
    const activeOnSpk =
      r.spkId === spkId &&
      (r.status === 'issued_to_cutting' || r.status === 'consumed_in_spk');
    const pendingTransitOrHeld =
      (r.spkId === spkId || r.previousSpkIdBeforeReturn === spkId) &&
      (r.status === 'menunggu_kembali_rak' || r.status === 'ditahan_meja_gelar');
    if (activeOnSpk || pendingTransitOrHeld) {
      return {
        canCancel: false,
        reason: 'Masih ada roll kain SPK di meja gelar, ditahan di ruang produksi, atau menunggu Scan-In kembali ke rak.',
      };
    }
    if (
      r.spkId === spkId &&
      (r.status === 'menunggu_terima_retur' ||
        r.status === 'karantina_retur' ||
        r.status === 'dikirim_ke_supplier' ||
        r.status === 'selesai_retur') &&
      r.yardReturned < r.yardInitial
    ) {
      return {
        canCancel: false,
        reason: 'Terdapat roll retur sebagian yang yard-nya sudah terpakai pada SPK ini.',
      };
    }
  }

  return { canCancel: true };
}

export function evaluateSpkMotifDropEligibility(
  dataset: SpkMotifEditLockDataset,
  spkId: string,
  spkMotifId: string,
): SpkMotifDropEligibilityResult {
  const spk = dataset.spks.find((s) => s.id === spkId);
  const sm = dataset.spkMotifs.find((m) => m.id === spkMotifId && m.spkId === spkId);
  if (!spk || !sm) {
    return { canDrop: false, reason: 'Data SPK atau motif SPK tidak ditemukan.' };
  }
  if (spk.status === 'completed' || spk.status === 'cancelled') {
    return { canDrop: false, reason: 'SPK sudah selesai/dibatalkan.' };
  }
  if (sm.droppedAt) {
    return { canDrop: false, reason: 'Motif ini sudah dibatalkan sebelumnya.' };
  }

  const breakdownSum = Object.values(sm.sizeCutBreakdown).reduce(
    (sum, v) => sum + Math.max(0, v),
    0,
  );
  const effectiveCut = Math.max(sm.totalCutPcs, breakdownSum);
  if (effectiveCut > 0) {
    return { canDrop: false, reason: `Motif sudah tercatat potong: ${effectiveCut} pcs.` };
  }

  const hasDownstream =
    dataset.sewingAssignments.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.buttoningAssignments.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.qcInspections.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.qcInProcessLogs.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.steamEntries.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.fgBatches.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.outboundLogs.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.customerReturns.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.pieceRateLedger.some((r) => r.spkId === spkId && r.spkMotifId === spkMotifId) ||
    dataset.remnantPermakTxs.some((tx) => tx.spkId === spkId && tx.motifId === sm.motifId);
  if (hasDownstream) {
    return { canDrop: false, reason: 'Motif sudah memiliki aktivitas produksi lanjutan.' };
  }

  const otherActiveMotifs = dataset.spkMotifs.filter(
    (m) => m.spkId === spkId && m.id !== spkMotifId && !m.droppedAt,
  );
  if (otherActiveMotifs.length < 1) {
    return {
      canDrop: false,
      reason: 'Minimal harus tersisa 1 motif aktif lain pada SPK. Gunakan Batalkan SPK bila seluruh motif dibatalkan.',
    };
  }

  if (!hasMotifEverScannedOut(dataset.fabricRolls, spkId, sm.motifId)) {
    return {
      canDrop: false,
      reason: 'Motif belum pernah memiliki roll scan-out atau retur; gunakan Hapus Motif.',
    };
  }

  for (const r of dataset.fabricRolls) {
    if (r.motifId !== sm.motifId || r.spkId !== spkId) continue;
    if (r.status === 'issued_to_cutting' || r.status === 'consumed_in_spk') {
      return { canDrop: false, reason: `Roll ${r.qrCode} masih aktif di meja gelar pada SPK ini.` };
    }
    if (r.status === 'ditahan_meja_gelar') {
      return { canDrop: false, reason: `Roll ${r.qrCode} masih ditahan di ruang produksi pada SPK ini.` };
    }
    if (
      r.status === 'menunggu_terima_retur' ||
      r.status === 'karantina_retur' ||
      r.status === 'dikirim_ke_supplier' ||
      r.status === 'selesai_retur'
    ) {
      if (r.yardReturned < r.yardInitial || r.yardUsedInSpk > 0) {
        return {
          canDrop: false,
          reason: `Roll ${r.qrCode} merupakan retur sebagian (${r.yardUsedInSpk} yd sudah terpakai pada SPK).`,
        };
      }
      continue;
    }
    if (r.status !== 'menunggu_kembali_rak') {
      return { canDrop: false, reason: `Roll ${r.qrCode} masih terikat pada SPK ini.` };
    }
  }

  return { canDrop: true };
}
