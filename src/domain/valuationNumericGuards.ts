import type {
  CustomerReturn,
  FabricRoll,
  FinishedGoodsBatch,
  InventoryItem,
  InventoryTransaction,
  MasterModel,
  OutboundLog,
  PieceRateLedgerRow,
  QcInspection,
  SpkMotifItem,
  SuratJalanRetur,
  WasteLog,
} from '../types';

export interface LedgerNumericCheckInput {
  fabricRolls?: readonly Pick<FabricRoll, 'yardInitial' | 'pricePerYardRp' | 'yardReturned' | 'yardUsedInSpk'>[];
  rolls?: readonly Pick<FabricRoll, 'yardInitial' | 'pricePerYardRp' | 'yardReturned' | 'yardUsedInSpk'>[];
  inventoryItems: readonly Pick<InventoryItem, 'currentStock' | 'unitPriceRp'>[];
  inventoryTransactions: readonly Pick<InventoryTransaction, 'qty' | 'unitPriceRp'>[];
  spkMotifs: readonly Pick<SpkMotifItem, 'targetRolls' | 'totalCutPcs' | 'sizeCutBreakdown'>[];
  qcInspections?: readonly Pick<
    QcInspection,
    'passedGradeAPcs' | 'reworkSeamPcs' | 'reworkPanelPcs' | 'permakMetersUsed' | 'gradeBKainPcs' | 'gradeBJahitPcs' | 'rejectTailorPcs'
  >[];
  fgBatches: readonly Pick<FinishedGoodsBatch, 'initialPcs' | 'inStockPcs' | 'shippedPcs'>[];
  outboundLogs?: readonly Pick<OutboundLog, 'qtyPcs'>[];
  customerReturns?: readonly Pick<CustomerReturn, 'qtyPcs'>[];
  pieceRateLedger: readonly Pick<PieceRateLedgerRow, 'grossPayRp'>[];
  wasteLogs?: readonly Pick<WasteLog, 'soldAmountRp' | 'weightKg'>[];
  suratJalanReturs?: readonly Pick<SuratJalanRetur, 'settlementAmountRp'>[];
  models?: readonly Pick<MasterModel, 'sellingPriceEstimateRp'>[];
}

const isFin = (value: number | undefined | null): boolean =>
  typeof value === 'number' && Number.isFinite(value);

const isOptFin = (value: number | undefined | null): boolean =>
  value === undefined || isFin(value);

export function hasNonFiniteLedgerInput(input: LedgerNumericCheckInput): boolean {
  const rolls = input.fabricRolls ?? input.rolls ?? [];
  for (const r of rolls) {
    if (!isFin(r.yardInitial) || !isFin(r.pricePerYardRp) || !isFin(r.yardReturned) || !isFin(r.yardUsedInSpk)) return true;
  }
  for (const item of input.inventoryItems) {
    if (!isFin(item.currentStock) || !isFin(item.unitPriceRp)) return true;
  }
  for (const tx of input.inventoryTransactions) {
    if (!isFin(tx.qty) || !isFin(tx.unitPriceRp)) return true;
  }
  for (const sm of input.spkMotifs) {
    if (!isFin(sm.targetRolls) || !isFin(sm.totalCutPcs)) return true;
    if (sm.sizeCutBreakdown && Object.values(sm.sizeCutBreakdown).some((v) => !isFin(v))) return true;
  }
  for (const qc of input.qcInspections ?? []) {
    if (
      !isFin(qc.passedGradeAPcs) || !isFin(qc.reworkSeamPcs) || !isFin(qc.reworkPanelPcs) ||
      !isFin(qc.permakMetersUsed) || !isFin(qc.gradeBKainPcs) || !isFin(qc.gradeBJahitPcs) ||
      !isOptFin(qc.rejectTailorPcs)
    ) return true;
  }
  for (const b of input.fgBatches) {
    if (!isFin(b.initialPcs) || !isFin(b.inStockPcs) || !isFin(b.shippedPcs)) return true;
  }
  for (const ob of input.outboundLogs ?? []) {
    if (!isFin(ob.qtyPcs)) return true;
  }
  for (const cr of input.customerReturns ?? []) {
    if (!isFin(cr.qtyPcs)) return true;
  }
  for (const lr of input.pieceRateLedger) {
    if (!isFin(lr.grossPayRp)) return true;
  }
  for (const w of input.wasteLogs ?? []) {
    if (!isFin(w.soldAmountRp) || !isFin(w.weightKg)) return true;
  }
  for (const sj of input.suratJalanReturs ?? []) {
    if (!isFin(sj.settlementAmountRp)) return true;
  }
  for (const m of input.models ?? []) {
    if (!isFin(m.sellingPriceEstimateRp)) return true;
  }
  return false;
}

export function finiteNumber(value: number | undefined | null, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function finiteNonNegative(value: number | undefined | null): number {
  const n = finiteNumber(value, 0);
  return n > 0 ? n : 0;
}

export function prorateExact(totalRp: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  const safeTotal = finiteNumber(totalRp, 0);
  const safeWeights = weights.map((w) => finiteNonNegative(w));
  const sumW = safeWeights.reduce((acc, w) => acc + w, 0);
  const shares: number[] = [];
  let running = 0;
  for (let i = 0; i < safeWeights.length; i++) {
    if (i === safeWeights.length - 1) {
      shares.push(safeTotal - running);
    } else {
      const part =
        sumW > 0 ? (safeTotal * safeWeights[i]) / sumW : safeTotal / safeWeights.length;
      shares.push(part);
      running += part;
    }
  }
  return shares;
}

export function reconcileRoundedBuckets(exactValues: number[], exactTotal: number): number[] {
  const safeValues = exactValues.map((v) => finiteNumber(v, 0));
  const rounded = safeValues.map((v) => Math.round(v));
  const targetTotal = Math.round(finiteNumber(exactTotal, 0));
  const diff = targetTotal - rounded.reduce((s, v) => s + v, 0);
  if (diff !== 0 && rounded.length > 0) {
    let maxIdx = 0;
    for (let i = 1; i < rounded.length; i++) {
      if (Math.abs(safeValues[i]) > Math.abs(safeValues[maxIdx])) maxIdx = i;
    }
    rounded[maxIdx] += diff;
  }
  return rounded;
}
