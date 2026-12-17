import type {
  CustomerReturn, DefectiveRollRemovalEvent, FabricMotif, FabricRoll, FactoryValuationReport,
  FinishedGoodsBatch, InventoryItem, InventoryTransaction, MasterModel, OutboundLog,
  PieceRateLedgerRow, ProductionSpk, QcInspection, SpkMotifItem, SpkMotifValuation,
  SuratJalanRetur, WasteLog,
} from '../types';
import { toWibDateKey } from '../utils/formatters';
import {
  finiteNonNegative,
  finiteNumber,
  prorateExact,
  reconcileRoundedBuckets,
} from './valuationNumericGuards';

export interface ValuationLedgerInput {
  models: MasterModel[];
  motifs: FabricMotif[];
  rolls: FabricRoll[];
  suratJalanReturs?: SuratJalanRetur[];
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  qcInspections: QcInspection[];
  fgBatches: FinishedGoodsBatch[];
  outboundLogs: OutboundLog[];
  customerReturns: CustomerReturn[];
  inventoryItems: InventoryItem[];
  inventoryTransactions: InventoryTransaction[];
  pieceRateLedger: PieceRateLedgerRow[];
  wasteLogs: WasteLog[];
  periodFilter?: { fromDate?: string; toDate?: string };
}

function withinPeriod(isoOrDate: string, filter?: { fromDate?: string; toDate?: string }): boolean {
  if (!filter?.fromDate && !filter?.toDate) return true;
  const key = isoOrDate.length === 10 ? isoOrDate : toWibDateKey(isoOrDate);
  if (filter.fromDate && key < filter.fromDate) return false;
  if (filter.toDate && key > filter.toDate) return false;
  return true;
}

export function calculateFactoryValuation(input: ValuationLedgerInput): FactoryValuationReport {
  const motifMap = new Map(input.motifs.map((m) => [m.id, m]));
  const modelMap = new Map(input.models.map((m) => [m.id, m]));
  const spkMap = new Map(input.spks.map((s) => [s.id, s]));
  const validSpkIds = new Set(input.spks.map((s) => s.id));

  const isRawStockRoll = (st: FabricRoll['status']) =>
    st === 'in_stock' ||
    st === 'pending_scan_in' ||
    st === 'menunggu_kembali_rak' ||
    st === 'ditahan_meja_gelar' ||
    st === 'in_transit_warehouse';
  const rawFabricInStockRp = input.rolls
    .filter((r) => isRawStockRoll(r.status))
    .reduce((sum, r) => sum + finiteNonNegative(r.yardInitial) * finiteNonNegative(r.pricePerYardRp), 0);

  const accessoriesInStockRp = input.inventoryItems.reduce(
    (sum, item) => sum + finiteNonNegative(item.currentStock) * finiteNonNegative(item.unitPriceRp),
    0
  );

  const unallocatedFloorSuppliesRp = input.inventoryTransactions
    .filter((tx) => tx.txType === 'out' && tx.allocationTarget === 'umum')
    .reduce((sum, tx) => sum + finiteNonNegative(tx.qty) * finiteNonNegative(tx.unitPriceRp), 0);

  const wasteMajunSoldRevenueRp = input.wasteLogs
    .filter((w) => w.status === 'sold' && withinPeriod(w.soldDate ?? w.createdAt, input.periodFilter))
    .reduce((sum, w) => sum + finiteNonNegative(w.soldAmountRp), 0);

  const supplierRefundReceivedRp = (input.suratJalanReturs ?? [])
    .filter((sj) => sj.status === 'selesai_retur' && sj.settlementType === 'refund' && withinPeriod(sj.settledAt ?? sj.createdAt, input.periodFilter))
    .reduce((sum, sj) => sum + finiteNonNegative(sj.settlementAmountRp), 0);

  let grossFabricIssuedToSpkRp = 0;
  let netAllocatedSpkAccessoriesRp = 0;
  let totalEarnedPieceRateLaborRp = 0;
  let removedDefectiveFabricRp = 0;
  let preQcWipRp = 0;
  let postQcTransitAndReturnRp = 0;
  let scrappedRejectMaterialRp = 0;
  let fgReadyGradeARp = 0;
  let fgReadyGradeBRp = 0;
  let netShippedCogsRp = 0;
  const motifBreakdowns: SpkMotifValuation[] = [];

  for (const spk of input.spks) {
    const motifsInSpk = input.spkMotifs.filter((sm) => sm.spkId === spk.id);
    const spkRolls = input.rolls.filter((r) => r.spkId === spk.id && !isRawStockRoll(r.status));
    const spkAccNetRp = input.inventoryTransactions
      .filter((tx) => tx.allocationTarget === 'spk' && tx.spkId === spk.id)
      .reduce((sum, tx) => {
        const lineRp = finiteNonNegative(tx.qty) * finiteNonNegative(tx.unitPriceRp);
        if (tx.txType === 'out') return sum + lineRp;
        if (tx.txType === 'return_from_spk') return sum - lineRp;
        return sum;
      }, 0);
    netAllocatedSpkAccessoriesRp += spkAccNetRp;

    if (motifsInSpk.length === 0) {
      for (const r of spkRolls) {
        const yInit = finiteNonNegative(r.yardInitial);
        const price = finiteNonNegative(r.pricePerYardRp);
        const gross = yInit * price;
        const retRp = Math.min(finiteNonNegative(r.yardReturned), yInit) * price;
        grossFabricIssuedToSpkRp += gross;
        removedDefectiveFabricRp += retRp;
        preQcWipRp += gross - retRp;
      }
      preQcWipRp += spkAccNetRp;
      continue;
    }

    const rollsBySpkMotif = new Map<string, FabricRoll[]>(motifsInSpk.map((sm) => [sm.id, []]));
    for (const r of spkRolls) {
      const target = motifsInSpk.find((sm) => sm.motifId === r.motifId) ?? motifsInSpk[0];
      rollsBySpkMotif.get(target.id)!.push(r);
    }

    const motifStats = motifsInSpk.map((sm) => {
      let grossRp = 0;
      let retRp = 0;
      let netYards = 0;
      for (const r of rollsBySpkMotif.get(sm.id) ?? []) {
        const yInit = finiteNonNegative(r.yardInitial);
        const price = finiteNonNegative(r.pricePerYardRp);
        const rGross = yInit * price;
        const rRetYards = Math.min(finiteNonNegative(r.yardReturned), yInit);
        grossRp += rGross;
        retRp += rRetYards * price;
        netYards += yInit - rRetYards;
      }
      return { sm, grossRp, retRp, netFabricRp: grossRp - retRp, netYards, cutPcs: finiteNonNegative(sm.totalCutPcs) };
    });

    const activeMotifStats = motifStats.filter((st) => !st.sm.droppedAt);
    const allCut = activeMotifStats.length > 0 && activeMotifStats.every((st) => st.cutPcs > 0);
    const accShares = prorateExact(
      spkAccNetRp,
      allCut ? motifStats.map((s) => s.cutPcs) : motifStats.map((s) => s.netYards)
    );

    motifStats.forEach((st, idx) => {
      const { sm, grossRp, retRp, netFabricRp, netYards, cutPcs } = st;
      const allocAccRp = accShares[idx];
      const materialPoolRp = netFabricRp + allocAccRp;
      grossFabricIssuedToSpkRp += grossRp;
      removedDefectiveFabricRp += retRp;

      const qcs = input.qcInspections.filter((q) => q.spkMotifId === sm.id);
      const rawQa = qcs.reduce((s, q) => s + finiteNonNegative(q.passedGradeAPcs), 0);
      const rawQb = qcs.reduce((s, q) => s + finiteNonNegative(q.gradeBKainPcs) + finiteNonNegative(q.gradeBJahitPcs), 0);
      const rawQr = qcs.reduce((s, q) => s + finiteNonNegative(q.rejectTailorPcs), 0);
      const qa0 = Math.min(rawQa, cutPcs);
      const qb0 = Math.min(rawQb, Math.max(0, cutPcs - qa0));
      const qr0 = Math.min(rawQr, Math.max(0, cutPcs - qa0 - qb0));
      const preQcPcs = Math.max(0, cutPcs - qa0 - qb0 - qr0);

      const ledgerRows = input.pieceRateLedger.filter((lr) => lr.spkId === spk.id && lr.spkMotifId === sm.id);
      const laborARp = ledgerRows.filter((lr) => lr.gradeAttributed === 'A').reduce((s, lr) => s + finiteNonNegative(lr.grossPayRp), 0);
      const laborBRp = ledgerRows.filter((lr) => lr.gradeAttributed === 'B').reduce((s, lr) => s + finiteNonNegative(lr.grossPayRp), 0);
      totalEarnedPieceRateLaborRp += laborARp + laborBRp;

      const matARp = cutPcs > 0 ? (materialPoolRp * qa0) / cutPcs : 0;
      const matBRp = cutPcs > 0 ? (materialPoolRp * qb0) / cutPcs : 0;
      const matRejectRp = cutPcs > 0 ? (materialPoolRp * qr0) / cutPcs : 0;
      const matPreRp = materialPoolRp - matARp - matBRp - matRejectRp;
      const poolA0 = matARp + laborARp;
      const poolB0 = matBRp + laborBRp;

      const mRets = input.customerReturns.filter((cr) => cr.spkMotifId === sm.id);
      const retPendA = mRets.filter((c) => c.status === 'pending_qc' && c.originalGrade === 'A').reduce((s, c) => s + finiteNonNegative(c.qtyPcs), 0);
      const retPendB = mRets.filter((c) => c.status === 'pending_qc' && c.originalGrade === 'B').reduce((s, c) => s + finiteNonNegative(c.qtyPcs), 0);
      const retSameA = mRets.filter((c) => c.status === 'restocked' && c.originalGrade === 'A' && (c.finalGrade ?? 'A') === 'A').reduce((s, c) => s + finiteNonNegative(c.qtyPcs), 0);
      const retSameB = mRets.filter((c) => c.status === 'restocked' && c.originalGrade === 'B' && (c.finalGrade ?? 'B') === 'B').reduce((s, c) => s + finiteNonNegative(c.qtyPcs), 0);
      const downAToB = Math.min(qa0, mRets.filter((c) => c.status === 'restocked' && c.originalGrade === 'A' && c.finalGrade === 'B').reduce((s, c) => s + finiteNonNegative(c.qtyPcs), 0));

      const xferCost = qa0 > 0 ? (poolA0 * downAToB) / qa0 : 0;
      const qaFinal = qa0 - downAToB;
      const qbFinal = qb0 + downAToB;
      const poolA = poolA0 - xferCost;
      const poolB = poolB0 + xferCost;

      const outA = input.outboundLogs.filter((o) => o.spkMotifId === sm.id && o.grade === 'A').reduce((s, o) => s + finiteNonNegative(o.qtyPcs), 0);
      const outB = input.outboundLogs.filter((o) => o.spkMotifId === sm.id && o.grade === 'B').reduce((s, o) => s + finiteNonNegative(o.qtyPcs), 0);
      const netShipA = Math.min(qaFinal, Math.max(0, outA - retPendA - retSameA - downAToB));
      const netShipB = Math.min(qbFinal, Math.max(0, outB - retPendB - retSameB));

      const bStockA = input.fgBatches
        .filter((b) => b.spkMotifId === sm.id && b.grade === 'A' && (b.status === 'in_stock' || b.status === 'in_transit_warehouse'))
        .reduce((s, b) => s + finiteNonNegative(b.inStockPcs), 0);
      const bStockB = input.fgBatches
        .filter((b) => b.spkMotifId === sm.id && b.grade === 'B' && (b.status === 'in_stock' || b.status === 'in_transit_warehouse'))
        .reduce((s, b) => s + finiteNonNegative(b.inStockPcs), 0);
      const readyA = Math.min(Math.max(0, qaFinal - netShipA), bStockA);
      const readyB = Math.min(Math.max(0, qbFinal - netShipB), bStockB);

      const shipARp = qaFinal > 0 ? (poolA * netShipA) / qaFinal : 0;
      const readyARp = qaFinal > 0 ? (poolA * readyA) / qaFinal : 0;
      const transitARp = poolA - shipARp - readyARp;
      const shipBRp = qbFinal > 0 ? (poolB * netShipB) / qbFinal : 0;
      const readyBRp = qbFinal > 0 ? (poolB * readyB) / qbFinal : 0;
      const transitBRp = poolB - shipBRp - readyBRp;

      preQcWipRp += matPreRp;
      postQcTransitAndReturnRp += transitARp + transitBRp + matRejectRp;
      scrappedRejectMaterialRp += matRejectRp;
      fgReadyGradeARp += readyARp;
      fgReadyGradeBRp += readyBRp;
      netShippedCogsRp += shipARp + shipBRp;

      motifBreakdowns.push({
        spkId: spk.id, spkCode: spk.spkCode, spkMotifId: sm.id, motifId: sm.motifId,
        motifName: motifMap.get(sm.motifId)?.motifName ?? sm.motifId,
        cutPcs, netFabricYards: netYards, grossFabricIssuedRp: grossRp,
        removedDefectiveRp: retRp, netFabricUsedRp: netFabricRp,
        allocatedAccessoriesRp: allocAccRp, materialPoolRp,
        earnedLaborGradeARp: laborARp, earnedLaborGradeBRp: laborBRp,
        unitMaterialCostExact: cutPcs > 0 ? materialPoolRp / cutPcs : 0,
        unitHppGradeAExact: qaFinal > 0 ? poolA / qaFinal : 0,
        unitHppGradeBExact: qbFinal > 0 ? poolB / qbFinal : 0,
        preQcPcs,
        transitGradeAPcs: Math.max(0, qaFinal - netShipA - readyA - retPendA),
        transitGradeBPcs: Math.max(0, qbFinal - netShipB - readyB - retPendB),
        fgReadyGradeAPcs: readyA, fgReadyGradeBPcs: readyB,
        netShippedGradeAPcs: netShipA, netShippedGradeBPcs: netShipB,
        returnPendingQcPcs: retPendA + retPendB, rejectTailorPcs: qr0,
        preQcWipRp: matPreRp, postQcTransitAndReturnRp: transitARp + transitBRp + matRejectRp,
        scrappedRejectMaterialRp: matRejectRp,
        fgReadyGradeARp: readyARp, fgReadyGradeBRp: readyBRp, shippedCogsRp: shipARp + shipBRp,
      });
    });
  }

  for (const lr of input.pieceRateLedger) {
    if (validSpkIds.has(lr.spkId) && !input.spkMotifs.some((sm) => sm.id === lr.spkMotifId && sm.spkId === lr.spkId)) {
      const pay = finiteNonNegative(lr.grossPayRp);
      totalEarnedPieceRateLaborRp += pay;
      postQcTransitAndReturnRp += pay;
    }
  }

  const removedDefectiveRollEvents: DefectiveRollRemovalEvent[] = input.rolls
    .filter((r) => finiteNonNegative(r.yardReturned) > 0 || r.status === 'menunggu_terima_retur' || r.status === 'karantina_retur' || r.status === 'dikirim_ke_supplier' || r.status === 'selesai_retur')
    .map((r) => {
      const yInit = finiteNonNegative(r.yardInitial);
      const yRet = finiteNonNegative(r.yardReturned);
      const yUsed = finiteNonNegative(r.yardUsedInSpk);
      const price = finiteNonNegative(r.pricePerYardRp);
      const yardRemoved = yRet > 0 ? Math.min(yRet, yInit) : Math.max(0, yInit - Math.min(yUsed, yInit));
      const spkObj = r.spkId ? spkMap.get(r.spkId) : undefined;
      return {
        rollId: r.id, qrCode: r.qrCode, motifId: r.motifId,
        motifName: motifMap.get(r.motifId)?.motifName ?? r.motifId, supplierName: r.supplierName,
        ...(r.spkId ? { spkId: r.spkId } : {}), ...(spkObj ? { spkCode: spkObj.spkCode } : {}),
        yardInitial: yInit, yardRemoved, pricePerYardRp: price,
        removedValueRp: yardRemoved * price, reason: r.defectReason || 'Cacat kain',
        status: r.status, removedAt: r.returnedAt ?? r.receivedAt,
      };
    });
  const removedDefectiveRollsRp = removedDefectiveRollEvents.reduce((s, e) => s + e.removedValueRp, 0);

  const netFabricUsedInSpkRp = grossFabricIssuedToSpkRp - removedDefectiveFabricRp;
  const totalSpkInputsExactRp = netFabricUsedInSpkRp + netAllocatedSpkAccessoriesRp + totalEarnedPieceRateLaborRp;
  const totalSpkAccountedExactRp = preQcWipRp + postQcTransitAndReturnRp + fgReadyGradeARp + fgReadyGradeBRp + netShippedCogsRp;

  const spkToModel = new Map(input.spks.map((s) => [s.id, s.modelId]));
  const shippedByModel = new Map<string, number>();
  for (const ob of input.outboundLogs) {
    if (!withinPeriod(ob.shippedAt, input.periodFilter)) continue;
    const mId = spkToModel.get(ob.spkId);
    if (mId) shippedByModel.set(mId, (shippedByModel.get(mId) ?? 0) + finiteNonNegative(ob.qtyPcs));
  }

  const rawConservationDriftRp = finiteNumber(totalSpkInputsExactRp - totalSpkAccountedExactRp, 0);

  return {
    rawFabricInStockRp,
    accessoriesInStockRp,
    grossFabricIssuedToSpkRp,
    removedDefectiveFabricRp,
    netFabricUsedInSpkRp,
    netAllocatedSpkAccessoriesRp,
    totalEarnedPieceRateLaborRp,
    removedDefectiveRollsRp,
    removedDefectiveRollEvents,
    supplierRefundReceivedRp,
    preQcWipRp,
    postQcTransitAndReturnRp,
    scrappedRejectMaterialRp,
    fgReadyGradeARp,
    fgReadyGradeBRp,
    fgReadyTotalRp: fgReadyGradeARp + fgReadyGradeBRp,
    netShippedCogsRp,
    totalSpkInputsExactRp,
    totalSpkAccountedExactRp,
    conservationDriftExactRp: Math.abs(rawConservationDriftRp) < 1e-6 ? 0 : rawConservationDriftRp,
    unallocatedFloorSuppliesRp,
    wasteMajunSoldRevenueRp,
    unpaidPayrollLiabilityRp: input.pieceRateLedger.filter((r) => r.status === 'unpaid').reduce((s, r) => s + finiteNonNegative(r.grossPayRp), 0),
    paidPayrollDisbursedRp: input.pieceRateLedger.filter((r) => r.status === 'paid').reduce((s, r) => s + finiteNonNegative(r.grossPayRp), 0),
    motifBreakdowns,
    bestSellerModels: Array.from(shippedByModel.entries())
      .map(([modelId, shippedPcs]) => ({
        modelId,
        modelCode: modelMap.get(modelId)?.modelCode ?? modelId,
        modelName: modelMap.get(modelId)?.modelName ?? 'Model',
        shippedPcs,
        estimatedRevenueRp: shippedPcs * finiteNonNegative(modelMap.get(modelId)?.sellingPriceEstimateRp),
      }))
      .sort((a, b) => b.shippedPcs - a.shippedPcs),
  };
}

export interface ReconciledAssetDisplayBuckets {
  inGrossKainRp: number;
  removedDefectiveKainRp: number;
  inNetKainRp: number;
  inNetAccRp: number;
  inLaborRp: number;
  totalSpkInputsRp: number;
  preQcWipRp: number;
  postQcTransitRp: number;
  fgReadyGradeARp: number;
  fgReadyGradeBRp: number;
  shippedCogsRp: number;
  totalSpkAccountedRp: number;
  rawFabricInStockRp: number;
  accessoriesInStockRp: number;
  fabricAssetRp: number;
  accAssetRp: number;
  wipAssetRp: number;
  fgAssetRp: number;
  totalFactoryAssetRp: number;
}

export function getReconciledAssetDisplayBuckets(
  report: FactoryValuationReport
): ReconciledAssetDisplayBuckets {
  const [inNetKainRp, inNetAccRp, inLaborRp] = reconcileRoundedBuckets(
    [
      report.netFabricUsedInSpkRp,
      report.netAllocatedSpkAccessoriesRp,
      report.totalEarnedPieceRateLaborRp,
    ],
    report.totalSpkInputsExactRp
  );
  const removedDefectiveKainRp = Math.round(report.removedDefectiveFabricRp);
  const inGrossKainRp = inNetKainRp + removedDefectiveKainRp;
  const [preQcWipRp, postQcTransitRp, fgReadyGradeARp, fgReadyGradeBRp, shippedCogsRp] =
    reconcileRoundedBuckets(
      [
        report.preQcWipRp,
        report.postQcTransitAndReturnRp,
        report.fgReadyGradeARp,
        report.fgReadyGradeBRp,
        report.netShippedCogsRp,
      ],
      report.totalSpkAccountedExactRp
    );
  const rawFabricInStockRp = Math.round(report.rawFabricInStockRp);
  const accessoriesInStockRp = Math.round(report.accessoriesInStockRp);
  const fabricAssetRp = rawFabricInStockRp;
  const accAssetRp = accessoriesInStockRp;
  const wipAssetRp = preQcWipRp + postQcTransitRp;
  const fgAssetRp = fgReadyGradeARp + fgReadyGradeBRp;

  return {
    inGrossKainRp, removedDefectiveKainRp, inNetKainRp, inNetAccRp, inLaborRp,
    totalSpkInputsRp: Math.round(report.totalSpkInputsExactRp),
    preQcWipRp, postQcTransitRp, fgReadyGradeARp, fgReadyGradeBRp, shippedCogsRp,
    totalSpkAccountedRp: Math.round(report.totalSpkAccountedExactRp),
    rawFabricInStockRp, accessoriesInStockRp, fabricAssetRp, accAssetRp, wipAssetRp, fgAssetRp,
    totalFactoryAssetRp: fabricAssetRp + accAssetRp + wipAssetRp + fgAssetRp,
  };
}
