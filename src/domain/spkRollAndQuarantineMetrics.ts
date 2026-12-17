import { resolveEntityWarehouseId, SEED_WAREHOUSES } from '../data/seedWarehouses';
import type {
  FabricRoll,
  FinishedGoodsBatch,
  QcInspection,
  SpkMotifItem,
  SteamEntry,
  WarehouseSite,
} from '../types';

export type SteamOrFgBatchRecord =
  | Pick<SteamEntry, 'spkMotifId' | 'steamedGradeAPcs'>
  | Pick<FinishedGoodsBatch, 'spkMotifId' | 'grade' | 'initialPcs'>;

export function isRollUsableForSpk(
  r: Pick<FabricRoll, 'status' | 'yardUsedInSpk'>
): boolean {
  return (
    r.status === 'issued_to_cutting' ||
    r.status === 'consumed_in_spk' ||
    r.yardUsedInSpk > 0
  );
}

export function isRollPendingWarehouseScanIn(
  r: Pick<FabricRoll, 'status'>
): boolean {
  return r.status === 'pending_scan_in' || r.status === 'menunggu_kembali_rak';
}

export function isRollAwaitingReturPickup(
  r: Pick<FabricRoll, 'status'>
): boolean {
  return r.status === 'menunggu_terima_retur';
}

export function isRollAwaitingSjRetur(
  r: Pick<FabricRoll, 'status' | 'sjReturId'>
): boolean {
  return r.status === 'karantina_retur' && !r.sjReturId;
}

const NON_RACK_RETUR_PLACEHOLDERS = new Set([
  'KARANTINA-RETUR',
  'RETUR-SUPPLIER',
  'DIKIRIM-SUPPLIER',
  'SELESAI-RETUR',
  'RUANG-PRODUKSI',
  'AREA-TERIMA',
]);

export function isReturRackCode(code: string | undefined): boolean {
  const norm = (code ?? '').trim().toUpperCase();
  if (!norm || NON_RACK_RETUR_PLACEHOLDERS.has(norm)) return false;
  return /(?:^|[-_\s])(?:RETUR|RET)(?:$|[-_\s]|\d)/i.test(norm);
}

export function isRejectRackCode(code: string | undefined): boolean {
  const norm = (code ?? '').trim().toUpperCase();
  if (!norm) return false;
  return /(?:^|[-_\s])(?:REJECT|REJ)(?:$|[-_\s]|\d)/i.test(norm);
}

export function resolveDefaultReturRackCode(
  warehouseId?: string,
  warehouses?: readonly WarehouseSite[],
): string {
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const resolvedId = resolveEntityWarehouseId(warehouseId, pool);
  const site = pool.find((w) => w.id === resolvedId);
  const rawCode = (site?.code ?? 'WH-BP').trim().toUpperCase();
  const prefix = rawCode.replace(/^WH[-_]?/, '').replace(/[^A-Z0-9]/g, '') || 'BP';
  return `${prefix}-RETUR-01`;
}

export function computePerMotifReadyForSteamPcs(
  spkMotifs: readonly Pick<SpkMotifItem, 'id'>[],
  qcInspections: readonly Pick<QcInspection, 'spkMotifId' | 'passedGradeAPcs'>[],
  steamedRecords: readonly SteamOrFgBatchRecord[]
): number {
  const passedByMotif = new Map<string, number>();
  for (const qc of qcInspections) {
    passedByMotif.set(
      qc.spkMotifId,
      (passedByMotif.get(qc.spkMotifId) ?? 0) + Math.max(0, qc.passedGradeAPcs)
    );
  }

  const steamedByMotif = new Map<string, number>();
  for (const rec of steamedRecords) {
    const qty =
      'steamedGradeAPcs' in rec
        ? Math.max(0, rec.steamedGradeAPcs)
        : rec.grade === 'A'
          ? Math.max(0, rec.initialPcs)
          : 0;
    steamedByMotif.set(
      rec.spkMotifId,
      (steamedByMotif.get(rec.spkMotifId) ?? 0) + qty
    );
  }

  let totalReady = 0;
  for (const sm of spkMotifs) {
    const passedA = passedByMotif.get(sm.id) ?? 0;
    const steamed = steamedByMotif.get(sm.id) ?? 0;
    totalReady += Math.max(0, passedA - steamed);
  }
  return totalReady;
}

export function computeSpkTotalRejectPcs(
  spkId: string,
  qcInspections: readonly Pick<QcInspection, 'spkId' | 'rejectTailorPcs'>[]
): number {
  return qcInspections
    .filter((q) => q.spkId === spkId)
    .reduce((sum, q) => sum + Math.max(0, q.rejectTailorPcs ?? 0), 0);
}

export function computeSpkActiveWipPcs(
  totalCutPcs: number,
  totalPassedA: number,
  totalGradeB: number,
  totalRejectPcs: number
): number {
  return Math.max(0, totalCutPcs - totalPassedA - totalGradeB - totalRejectPcs);
}
