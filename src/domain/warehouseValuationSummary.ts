import {
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
  resolveEntityWarehouseId,
  SEED_WAREHOUSES,
} from '../data/seedWarehouses';
import type { AloraDataset } from '../store/storeTypes';
import type { FabricRoll, FactoryValuationReport, WarehouseSite } from '../types';

export interface WarehouseAssetSiteRow {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  isDefault: boolean;
  isActive: boolean;
  rawFabricRollCount: number;
  rawFabricYards: number;
  rawFabricRp: number;
  fgReadyPcs: number;
  fgReadyGradeAPcs: number;
  fgReadyGradeBPcs: number;
  fgReadyRp: number;
  accessorySkuCount: number;
  accessoryTotalUnits: number;
  accessoryRp: number;
  totalWarehouseAssetRp: number;
}

export interface WarehouseInTransitSummary {
  activeTransferCount: number;
  rawFabricRollCount: number;
  rawFabricYards: number;
  rawFabricRp: number;
  fgBatchCount: number;
  fgPcs: number;
  fgRp: number;
  accessoryItemCount: number;
  accessoryUnits: number;
  accessoryRp: number;
  totalInTransitRp: number;
}

export interface WarehouseAssetBreakdown {
  sites: WarehouseAssetSiteRow[];
  inTransit: WarehouseInTransitSummary;
  totalRawFabricRp: number;
  totalFgReadyRp: number;
  totalAccessoriesRp: number;
  totalWarehouseAndTransitAssetsRp: number;
  reconcilesWithReport: boolean;
  reconciliationDriftRp: number;
}

const isRawWarehouseStockStatus = (st: FabricRoll['status']): boolean =>
  st === 'in_stock' ||
  st === 'pending_scan_in' ||
  st === 'menunggu_kembali_rak' ||
  st === 'ditahan_meja_gelar' ||
  st === 'in_transit_warehouse';

const makeEmptySite = (wh: Pick<WarehouseSite, 'id' | 'code' | 'name' | 'isDefault' | 'isActive'>): WarehouseAssetSiteRow => ({
  warehouseId: wh.id, warehouseCode: wh.code, warehouseName: wh.name,
  isDefault: Boolean(wh.isDefault), isActive: wh.isActive,
  rawFabricRollCount: 0, rawFabricYards: 0, rawFabricRp: 0,
  fgReadyPcs: 0, fgReadyGradeAPcs: 0, fgReadyGradeBPcs: 0, fgReadyRp: 0,
  accessorySkuCount: 0, accessoryTotalUnits: 0, accessoryRp: 0, totalWarehouseAssetRp: 0,
});

export function computeWarehouseAssetBreakdown(
  dataset: AloraDataset,
  report: FactoryValuationReport,
): WarehouseAssetBreakdown {
  const warehouses = dataset.warehouses.length > 0 ? dataset.warehouses : SEED_WAREHOUSES;
  const defaultWhId = resolveDefaultWarehouseId(warehouses);
  const siteMap = new Map<string, WarehouseAssetSiteRow>(warehouses.map((w) => [w.id, makeEmptySite(w)]));

  const ensureSite = (whId: string): WarehouseAssetSiteRow => {
    const resolved = resolveEntityWarehouseId(whId, warehouses);
    const hit = siteMap.get(resolved) ?? siteMap.get(defaultWhId);
    if (hit) return hit;
    const created = makeEmptySite({ id: resolved, code: resolved.toUpperCase(), name: resolved, isDefault: false, isActive: true });
    siteMap.set(resolved, created);
    return created;
  };

  const inTransit: WarehouseInTransitSummary = {
    activeTransferCount: dataset.warehouseTransfers.filter((t) => t.status === 'in_transit').length,
    rawFabricRollCount: 0, rawFabricYards: 0, rawFabricRp: 0,
    fgBatchCount: 0, fgPcs: 0, fgRp: 0,
    accessoryItemCount: 0, accessoryUnits: 0, accessoryRp: 0, totalInTransitRp: 0,
  };

  for (const roll of dataset.fabricRolls) {
    if (!isRawWarehouseStockStatus(roll.status)) continue;
    const valueRp = roll.yardInitial * roll.pricePerYardRp;
    if (roll.status === 'in_transit_warehouse') {
      inTransit.rawFabricRollCount += 1;
      inTransit.rawFabricYards += roll.yardInitial;
      inTransit.rawFabricRp += valueRp;
    } else {
      const row = ensureSite(resolveEntityWarehouseId(roll.warehouseId, warehouses));
      row.rawFabricRollCount += 1;
      row.rawFabricYards += roll.yardInitial;
      row.rawFabricRp += valueRp;
    }
  }

  const motifValMap = new Map(report.motifBreakdowns.map((mb) => [mb.spkMotifId, mb]));
  const inStockByMotifGrade = new Map<string, number>();
  for (const b of dataset.fgBatches) {
    if ((b.status !== 'in_stock' && b.status !== 'in_transit_warehouse') || !(b.inStockPcs > 0)) continue;
    const k = `${b.spkMotifId}::${b.grade}`;
    inStockByMotifGrade.set(k, (inStockByMotifGrade.get(k) ?? 0) + b.inStockPcs);
  }

  for (const batch of dataset.fgBatches) {
    if (!(batch.inStockPcs > 0)) continue;
    if (batch.status !== 'in_stock' && batch.status !== 'in_transit_warehouse') continue;
    const mv = motifValMap.get(batch.spkMotifId);
    const denom = inStockByMotifGrade.get(`${batch.spkMotifId}::${batch.grade}`) ?? 0;
    const totalRp = mv ? (batch.grade === 'A' ? mv.fgReadyGradeARp : mv.fgReadyGradeBRp) : 0;
    const batchRp = denom > 0 ? (totalRp * batch.inStockPcs) / denom : 0;
    if (batch.status === 'in_transit_warehouse') {
      inTransit.fgBatchCount += 1;
      inTransit.fgPcs += batch.inStockPcs;
      inTransit.fgRp += batchRp;
      continue;
    }
    const row = ensureSite(resolveEntityWarehouseId(batch.warehouseId, warehouses));
    row.fgReadyPcs += batch.inStockPcs;
    if (batch.grade === 'A') row.fgReadyGradeAPcs += batch.inStockPcs;
    else row.fgReadyGradeBPcs += batch.inStockPcs;
    row.fgReadyRp += batchRp;
  }

  for (const item of dataset.inventoryItems) {
    const stockMap = normalizeInventoryStockByWarehouse(item, defaultWhId);
    for (const [whId, qty] of Object.entries(stockMap)) {
      if (qty <= 0) continue;
      const row = ensureSite(whId);
      row.accessorySkuCount += 1;
      row.accessoryTotalUnits += qty;
      row.accessoryRp += qty * item.unitPriceRp;
    }
    const transitQty = Math.min(Math.max(0, item.currentStock), Math.max(0, item.inTransitQty ?? 0));
    if (transitQty > 0) {
      inTransit.accessoryItemCount += 1;
      inTransit.accessoryUnits += transitQty;
      inTransit.accessoryRp += transitQty * item.unitPriceRp;
    }
  }

  const sites = Array.from(siteMap.values()).map((r) => ({
    ...r, totalWarehouseAssetRp: r.rawFabricRp + r.fgReadyRp + r.accessoryRp,
  }));
  inTransit.totalInTransitRp = inTransit.rawFabricRp + inTransit.fgRp + inTransit.accessoryRp;

  const totalRawFabricRp = sites.reduce((s, r) => s + r.rawFabricRp, 0) + inTransit.rawFabricRp;
  const totalFgReadyRp = sites.reduce((s, r) => s + r.fgReadyRp, 0) + inTransit.fgRp;
  const totalAccessoriesRp = sites.reduce((s, r) => s + r.accessoryRp, 0) + inTransit.accessoryRp;
  const totalWarehouseAndTransitAssetsRp =
    sites.reduce((s, r) => s + r.totalWarehouseAssetRp, 0) + inTransit.totalInTransitRp;
  const rawDrift =
    Math.abs(totalRawFabricRp - report.rawFabricInStockRp) +
    Math.abs(totalFgReadyRp - report.fgReadyTotalRp) +
    Math.abs(totalAccessoriesRp - report.accessoriesInStockRp);
  const reconciliationDriftRp = rawDrift < 1e-6 ? 0 : rawDrift;

  return {
    sites, inTransit, totalRawFabricRp, totalFgReadyRp, totalAccessoriesRp,
    totalWarehouseAndTransitAssetsRp,
    reconcilesWithReport: reconciliationDriftRp === 0,
    reconciliationDriftRp,
  };
}
