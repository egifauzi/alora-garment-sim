import type { ScannerSelectableItem } from '../../components/shared';
import { resolveEntityWarehouseId, SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { getReconciledAssetDisplayBuckets } from '../../domain/valuationEngine';
import {
  filterWarehousesForActor,
  resolveActorScopedDefaultWarehouseId,
} from '../../domain/warehouseAccessGuards';
import type {
  CustomerReturn,
  FabricMotif,
  FactoryValuationReport,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  MasterModel,
  OutboundLog,
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
  WarehouseSite,
} from '../../types';
import { formatGarmentSizeDisplay } from '../../utils/sizeBreakdownFormatters';

export function resolveActorFgWarehouses(
  actor: UserProfile | null | undefined,
  warehouses: readonly WarehouseSite[],
): WarehouseSite[] {
  return filterWarehousesForActor(actor, warehouses).filter(
    (w) => w.isActive && w.supportsFinishedGoods,
  );
}

export function resolveGudangJadiWarehouseSelection(params: {
  currentSelectedId: string;
  currentUser: UserProfile | null;
  warehouses: readonly WarehouseSite[];
  actorChanged: boolean;
}): string {
  const { currentSelectedId, currentUser, warehouses, actorChanged } = params;
  const scopedDefault = resolveActorScopedDefaultWarehouseId(currentUser, warehouses, {
    allowAllWhenUnset: true,
    assetKind: 'fg_batch',
  });
  if (actorChanged) return scopedDefault;
  const allowed = resolveActorFgWarehouses(currentUser, warehouses);
  if (currentSelectedId === 'ALL') {
    return scopedDefault === 'ALL' || allowed.length > 1 ? 'ALL' : scopedDefault;
  }
  if (allowed.some((w) => w.id === currentSelectedId)) {
    return currentSelectedId;
  }
  return scopedDefault;
}

export function resolveDefaultFgScanInWarehouseId(params: {
  warehouseFilter?: string;
  currentUser: UserProfile | null | undefined;
  warehouses: readonly WarehouseSite[];
}): string {
  const actorSites = resolveActorFgWarehouses(params.currentUser, params.warehouses);
  if (
    params.warehouseFilter &&
    params.warehouseFilter !== 'ALL' &&
    actorSites.some((w) => w.id === params.warehouseFilter)
  ) {
    return params.warehouseFilter;
  }
  return resolveActorScopedDefaultWarehouseId(params.currentUser, actorSites, {
    allowAllWhenUnset: false,
    assetKind: 'fg_batch',
  });
}

export function formatFgWarehouseLabel(
  warehouseId: string | undefined,
  warehouses?: readonly WarehouseSite[],
): string {
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const resolvedId = resolveEntityWarehouseId(warehouseId, pool);
  const site = pool.find((w) => w.id === resolvedId);
  return site ? `${site.name} (${site.code})` : resolvedId;
}

export function resolveFgWarehouseCode(
  warehouseId: string | undefined,
  warehouses?: readonly WarehouseSite[],
): string {
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const resolvedId = resolveEntityWarehouseId(warehouseId, pool);
  return pool.find((w) => w.id === resolvedId)?.code ?? resolvedId;
}

export interface GudangJadiScopedSummary {
  warehouseFgCounts: Record<string, number>;
  totalFgReadyPcs: number;
  scopedBatches: FinishedGoodsBatch[];
  scopedOutboundLogs: OutboundLog[];
  scopedFgAssetRp: number;
  stats: {
    gradeAPcs: number;
    gradeBPcs: number;
    totalPendingScanIn: number;
    totalOutboundPcs: number;
    pendingReturQcCount: number;
  };
}

export function computeGudangJadiScopedSummary(params: {
  warehouses: readonly WarehouseSite[];
  fgBatches: readonly FinishedGoodsBatch[];
  fgUnits: readonly FinishedGoodsUnit[];
  outboundLogs: readonly OutboundLog[];
  customerReturns: readonly CustomerReturn[];
  selectedWarehouseId: string;
  valuationReport: FactoryValuationReport;
}): GudangJadiScopedSummary {
  const {
    warehouses,
    fgBatches,
    fgUnits,
    outboundLogs,
    customerReturns,
    selectedWarehouseId,
    valuationReport,
  } = params;

  const counts: Record<string, number> = {};
  let totalReady = 0;
  const batchMap = new Map(fgBatches.map((b) => [b.id, b]));
  for (const b of fgBatches) {
    if (b.status === 'in_stock' && b.inStockPcs > 0) {
      const whId = resolveEntityWarehouseId(b.warehouseId, warehouses);
      counts[whId] = (counts[whId] ?? 0) + b.inStockPcs;
      totalReady += b.inStockPcs;
    }
  }

  const scopedBatches =
    selectedWarehouseId === 'ALL'
      ? [...fgBatches]
      : fgBatches.filter(
          (b) =>
            resolveEntityWarehouseId(b.warehouseId, warehouses) === selectedWarehouseId ||
            b.transitTargetWarehouseId === selectedWarehouseId,
        );

  const scopedOutboundLogs =
    selectedWarehouseId === 'ALL'
      ? [...outboundLogs]
      : outboundLogs.filter(
          (o) =>
            resolveEntityWarehouseId(
              o.warehouseId ?? batchMap.get(o.batchId)?.warehouseId,
              warehouses,
            ) === selectedWarehouseId,
        );

  const scopedBatchIds = new Set(scopedBatches.map((b) => b.id));
  const gradeAPcs = scopedBatches
    .filter((b) => b.grade === 'A' && b.status === 'in_stock')
    .reduce((s, b) => s + b.inStockPcs, 0);
  const gradeBPcs = scopedBatches
    .filter((b) => b.grade === 'B' && b.status === 'in_stock')
    .reduce((s, b) => s + b.inStockPcs, 0);
  const pendingBatchPcs = scopedBatches
    .filter((b) => b.trackingMode === 'batch' && b.status === 'pending_scan_in')
    .reduce((s, b) => s + b.initialPcs, 0);
  const pendingUnitPcs = fgUnits.filter(
    (u) => u.status === 'pending_scan_in' && scopedBatchIds.has(u.batchId),
  ).length;

  let scopedFgAssetRp = getReconciledAssetDisplayBuckets(valuationReport).fgAssetRp;
  if (selectedWarehouseId !== 'ALL') {
    const motifValMap = new Map(valuationReport.motifBreakdowns.map((mb) => [mb.spkMotifId, mb]));
    const inStockByMotifGrade = new Map<string, number>();
    for (const b of fgBatches) {
      if ((b.status !== 'in_stock' && b.status !== 'in_transit_warehouse') || !(b.inStockPcs > 0)) {
        continue;
      }
      const k = `${b.spkMotifId}::${b.grade}`;
      inStockByMotifGrade.set(k, (inStockByMotifGrade.get(k) ?? 0) + b.inStockPcs);
    }
    let branchFgRp = 0;
    for (const b of fgBatches) {
      if ((b.status !== 'in_stock' && b.status !== 'in_transit_warehouse') || !(b.inStockPcs > 0)) {
        continue;
      }
      if (resolveEntityWarehouseId(b.warehouseId, warehouses) !== selectedWarehouseId) {
        continue;
      }
      const mv = motifValMap.get(b.spkMotifId);
      const denom = inStockByMotifGrade.get(`${b.spkMotifId}::${b.grade}`) ?? 0;
      const totalRp = mv ? (b.grade === 'A' ? mv.fgReadyGradeARp : mv.fgReadyGradeBRp) : 0;
      branchFgRp += denom > 0 ? (totalRp * b.inStockPcs) / denom : 0;
    }
    scopedFgAssetRp = Math.round(branchFgRp);
  }

  return {
    warehouseFgCounts: counts,
    totalFgReadyPcs: totalReady,
    scopedBatches,
    scopedOutboundLogs,
    scopedFgAssetRp,
    stats: {
      gradeAPcs,
      gradeBPcs,
      totalPendingScanIn: pendingBatchPcs + pendingUnitPcs,
      totalOutboundPcs: scopedOutboundLogs.reduce((s, o) => s + o.qtyPcs, 0),
      pendingReturQcCount: customerReturns.filter((r) => r.status === 'pending_qc').length,
    },
  };
}

export function buildFgSelectableScanInItems(params: {
  scanTargetBatch: FinishedGoodsBatch | null;
  rackInput: string;
  fgUnits: readonly FinishedGoodsUnit[];
  spkMap: ReadonlyMap<string, ProductionSpk>;
  modelMap: ReadonlyMap<string, MasterModel>;
  spkMotifMap: ReadonlyMap<string, SpkMotifItem>;
  motifMap: ReadonlyMap<string, FabricMotif>;
  fallbackModel?: MasterModel;
}): ScannerSelectableItem[] {
  const { scanTargetBatch, rackInput, fgUnits, spkMap, modelMap, spkMotifMap, motifMap, fallbackModel } = params;
  if (!scanTargetBatch) return [];
  const scanSpk = spkMap.get(scanTargetBatch.spkId);
  const scanModel = scanSpk ? modelMap.get(scanSpk.modelId) : undefined;
  const sm = spkMotifMap.get(scanTargetBatch.spkMotifId);
  const mtf = sm ? motifMap.get(sm.motifId) : undefined;
  const thumbSrc = (mtf?.photoUrl || undefined) ?? scanModel?.samplePhotoUrl ?? fallbackModel?.samplePhotoUrl;
  const thumbAlt = mtf?.motifName ?? scanModel?.modelName ?? fallbackModel?.modelName;
  const thumbInitials = mtf?.motifCode ?? scanModel?.modelCode ?? fallbackModel?.modelCode;
  const effectiveRack = rackInput.trim() || scanTargetBatch.rackLocation || 'BP-FG-A1';
  if (scanTargetBatch.trackingMode === 'batch') {
    return [{
      qrCode: scanTargetBatch.batchQr,
      title: `Master Batch ${scanTargetBatch.batchQr}`,
      subtitle: `Grade ${scanTargetBatch.grade}${mtf ? ` • ${mtf.motifName}` : ''} • Rak ${effectiveRack}`,
      metaRight: `${scanTargetBatch.initialPcs} Pcs`,
      thumbnailSrc: thumbSrc, thumbnailAlt: thumbAlt, thumbnailColorHint: mtf?.colorVariant,
      thumbnailInitials: thumbInitials, showThumbnail: true,
    }];
  }
  return fgUnits
    .filter((u) => u.batchId === scanTargetBatch.id && u.status === 'pending_scan_in')
    .map((u) => ({
      qrCode: u.unitQr,
      title: `Polybag Ukuran ${formatGarmentSizeDisplay(u.sizeLabel)}`,
      subtitle: `Batch ${scanTargetBatch.batchQr}${mtf ? ` • ${mtf.motifName}` : ''} • Grade ${scanTargetBatch.grade}`,
      metaRight: '1 Pcs',
      thumbnailSrc: thumbSrc, thumbnailAlt: thumbAlt, thumbnailColorHint: mtf?.colorVariant,
      thumbnailInitials: thumbInitials, showThumbnail: true,
    }));
}

export function collectPendingFgOriginLabels(params: {
  viewMode: 'ready_stock' | 'scan_in';
  filteredBatches: readonly FinishedGoodsBatch[];
  spkMap: ReadonlyMap<string, ProductionSpk>;
  warehouses: readonly WarehouseSite[];
}): Array<{ code: string; label: string }> {
  if (params.viewMode !== 'scan_in') return [];
  const seen = new Set<string>();
  const items: Array<{ code: string; label: string }> = [];
  for (const b of params.filteredBatches) {
    if (b.status !== 'pending_scan_in') continue;
    const whId = resolveEntityWarehouseId(params.spkMap.get(b.spkId)?.warehouseId ?? b.warehouseId, params.warehouses);
    if (seen.has(whId)) continue;
    seen.add(whId);
    items.push({ code: resolveFgWarehouseCode(whId, params.warehouses), label: formatFgWarehouseLabel(whId, params.warehouses) });
  }
  return items;
}
