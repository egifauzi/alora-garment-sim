import {
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
  resolveEntityWarehouseId,
  SEED_WAREHOUSES,
} from '../data/seedWarehouses';
import type { FabricMotif, FabricRoll, InventoryItem, InventoryTransaction, WarehouseSite } from '../types';
import { formatQty } from '../utils/formatters';
import { resolveActualFabricRollLocation } from './actualLocationResolver';
import {
  buildAccessoryDirectoryItem, buildFgDirectoryItem,
  buildModelDirectoryItem, buildRollDirectoryItem,
  type DirectoryBuilderContext,
} from './warehouseDirectoryBuilders';
import {
  ACTIVE_MOTIF_LOCATION_STATUSES, collectUniqueSuppliers,
  extractRollRackCodes, getRollLatestTimestampMs, parseTimestampMs,
  resolveInventoryRackLocation, resolveKainWarehouseMeta,
  resolveMotifAging, resolveMotifPriceMeta, resolveRollPositionZone,
} from './warehouseDirectoryHelpers';
import {
  DIRECTORY_STATUS_LABELS, type BuildWarehouseDirectoryParams,
  type DirectoryPositionZone, type WarehouseDirectoryItem,
} from './warehouseDirectoryTypes';

export * from './warehouseDirectoryTypes';
export * from './warehouseDirectoryFilter';
export { resolveInventoryRackLocation };

function buildKainDirectoryItem(
  motif: FabricMotif,
  motifRolls: readonly FabricRoll[],
  permakMeters: number,
  permakUpdatedAt: string | undefined,
  ctx: DirectoryBuilderContext,
): WarehouseDirectoryItem {
  const fType = ctx.typeMap.get(motif.fabricTypeId);
  const inStockRolls: FabricRoll[] = [];
  const pendingScanInRolls: FabricRoll[] = [];
  const inTransitRolls: FabricRoll[] = [];
  const cuttingRolls: FabricRoll[] = [];
  const floorHoldRolls: FabricRoll[] = [];
  const pickupReturRolls: FabricRoll[] = [];
  const returRackRolls: FabricRoll[] = [];
  const supplierReturnRolls: FabricRoll[] = [];
  const consumedRolls: FabricRoll[] = [];
  const settledReturRolls: FabricRoll[] = [];

  for (const roll of motifRolls) {
    if (roll.status === 'in_stock') inStockRolls.push(roll);
    else if (roll.status === 'pending_scan_in') pendingScanInRolls.push(roll);
    else if (roll.status === 'in_transit_warehouse') inTransitRolls.push(roll);
    else if (roll.status === 'issued_to_cutting') cuttingRolls.push(roll);
    else if (roll.status === 'menunggu_kembali_rak' || roll.status === 'ditahan_meja_gelar') floorHoldRolls.push(roll);
    else if (roll.status === 'menunggu_terima_retur') pickupReturRolls.push(roll);
    else if (roll.status === 'karantina_retur') returRackRolls.push(roll);
    else if (roll.status === 'dikirim_ke_supplier') supplierReturnRolls.push(roll);
    else if (roll.status === 'consumed_in_spk') consumedRolls.push(roll);
    else if (roll.status === 'selesai_retur') settledReturRolls.push(roll);
  }

  const activeRolls = motifRolls.filter(
    (r) => r.status === 'in_stock' || r.status === 'pending_scan_in',
  );
  const inStockYards = inStockRolls.reduce((sum, r) => sum + r.yardInitial, 0);
  const pendingScanInYards = pendingScanInRolls.reduce((sum, r) => sum + r.yardInitial, 0);
  const inTransitYards = inTransitRolls.reduce((sum, r) => sum + r.yardInitial, 0);
  const totalYards = inStockYards + pendingScanInYards + inTransitYards;
  const isZero = totalYards <= 0;
  const isLowStock = isZero || totalYards < motif.minStockYards;
  const stockStatus = isZero ? 'habis' : isLowStock ? 'minimum' : 'aman';
  const statusLabel = isZero
    ? DIRECTORY_STATUS_LABELS.depleted
    : isLowStock
      ? DIRECTORY_STATUS_LABELS.low
      : DIRECTORY_STATUS_LABELS.safe;

  const rackSet = new Set(
    activeRolls.map((r) => resolveActualFabricRollLocation(r).currentLocation).filter(Boolean),
  );
  const extraZones: string[] = [];
  if (inTransitRolls.length > 0) { rackSet.add('Transit Antar Gudang'); extraZones.push('Transit Antar Gudang'); }
  if (cuttingRolls.length > 0) { rackSet.add('Di Meja Cutting'); extraZones.push('Di Meja Cutting'); }
  if (floorHoldRolls.length > 0 || pickupReturRolls.length > 0 || permakMeters > 0) {
    rackSet.add('Ruang Produksi');
    extraZones.push('Ruang Produksi');
  }
  if (returRackRolls.length > 0) { rackSet.add('Rak Retur'); extraZones.push('Rak Retur'); }
  if (supplierReturnRolls.length > 0) { rackSet.add('Dikirim ke Supplier'); extraZones.push('Dikirim ke Supplier'); }
  if (rackSet.size === 0 && consumedRolls.length > 0) rackSet.add('Terpakai SPK');

  const activeLocationSet = new Set<string>();
  const zoneSet = new Set<DirectoryPositionZone>();
  const rackCodeSet = new Set<string>();
  for (const roll of motifRolls) {
    for (const code of extractRollRackCodes(roll)) rackCodeSet.add(code);
    if (!ACTIVE_MOTIF_LOCATION_STATUSES.has(roll.status)) continue;
    const loc = resolveActualFabricRollLocation(roll).currentLocation.trim();
    if (loc) activeLocationSet.add(loc);
    zoneSet.add(resolveRollPositionZone(roll.status));
  }
  if (permakMeters > 0) {
    activeLocationSet.add('Ruang Produksi');
    zoneSet.add('ruang_produksi');
  }
  if (activeLocationSet.size === 0) {
    for (const roll of [...consumedRolls, ...settledReturRolls]) {
      const loc = resolveActualFabricRollLocation(roll).currentLocation.trim();
      if (loc) activeLocationSet.add(loc);
      zoneSet.add(resolveRollPositionZone(roll.status));
    }
  }

  const rackLocations = Array.from(rackSet);
  const activeLocations = Array.from(activeLocationSet);
  const baseRackSummary = rackLocations.length > 0 ? rackLocations.join(', ') : 'Stok Rak Kosong';
  const whMeta = resolveKainWarehouseMeta({
    activeRolls,
    inTransitRolls,
    trackedRolls: [
      ...cuttingRolls, ...floorHoldRolls, ...pickupReturRolls,
      ...returRackRolls, ...supplierReturnRolls,
    ],
    archivedRolls: [...consumedRolls, ...settledReturRolls],
    fallbackWarehouseIds: ctx.fallbackWarehouseIds,
    extraZones,
    baseRackSummary,
    warehouses: ctx.warehouses,
  });

  const readyQtyLabel = `${inStockRolls.length} Roll • ${formatQty(inStockYards, 'Yd')}`;
  const offRackQtyParts: string[] = [];
  if (pendingScanInRolls.length > 0) {
    offRackQtyParts.push(`Area Terima ${pendingScanInRolls.length} Roll (${formatQty(pendingScanInYards, 'Yd')})`);
  }
  if (inTransitRolls.length > 0) {
    offRackQtyParts.push(`Transit ${inTransitRolls.length} Roll (${formatQty(inTransitYards, 'Yd')})`);
  }
  if (cuttingRolls.length > 0) offRackQtyParts.push(`Cutting ${cuttingRolls.length} Roll`);
  if (floorHoldRolls.length > 0) offRackQtyParts.push(`Produksi ${floorHoldRolls.length} Roll`);
  if (pickupReturRolls.length > 0) offRackQtyParts.push(`Tunggu Jemput Retur ${pickupReturRolls.length} Roll`);
  if (returRackRolls.length > 0) offRackQtyParts.push(`Rak Retur ${returRackRolls.length} Roll`);
  if (supplierReturnRolls.length > 0) offRackQtyParts.push(`Retur Supplier ${supplierReturnRolls.length} Roll`);
  if (permakMeters > 0) offRackQtyParts.push(`Permak ${formatQty(permakMeters, 'm')}`);
  const qtyLabel = [`${inStockRolls.length} Roll (${formatQty(inStockYards, 'Yd')})`, ...offRackQtyParts].join(' • ');

  const { suppliers, supplierSummary } = collectUniqueSuppliers(motifRolls.map((r) => r.supplierName));
  const aging = resolveMotifAging(motifRolls, ctx.now);
  const priceSource = activeRolls.length + inTransitRolls.length > 0
    ? [...activeRolls, ...inTransitRolls]
    : motifRolls;
  const priceMeta = ctx.includeFinancials ? resolveMotifPriceMeta(priceSource) : null;
  let sortUpdatedMs = parseTimestampMs(motif.createdAt, permakUpdatedAt);
  for (const roll of motifRolls) {
    const ms = getRollLatestTimestampMs(roll);
    if (ms > sortUpdatedMs) sortUpdatedMs = ms;
  }

  return {
    id: `dir-kain-${motif.id}`,
    entityId: motif.id,
    entityKind: 'motif',
    category: 'kain',
    categoryLabel: 'Kain & Motif',
    isPrimaryEntity: true,
    isArchivedDepleted: false,
    code: motif.motifCode,
    name: motif.motifName,
    subtitle: `${fType?.name ?? 'Kain'} • ${motif.colorVariant}`,
    qtyLabel,
    readyQtyLabel,
    offRackQtyParts,
    minLabel: `Min ${formatQty(motif.minStockYards, 'Yd')}`,
    rackLocations,
    activeLocations,
    rackCodes: Array.from(rackCodeSet),
    rackSummary: whMeta.rackSummary,
    warehouseIds: whMeta.warehouseIds,
    warehouseSummary: ctx.showWh ? whMeta.warehouseSummary : undefined,
    isLowStock,
    stockStatus,
    statusLabel,
    fabricTypeId: motif.fabricTypeId,
    fabricTypeName: fType?.name,
    motifId: motif.id,
    suppliers,
    supplierSummary,
    positionZones: Array.from(zoneSet),
    agingDays: aging.agingDays,
    agingTier: aging.agingTier,
    agingLabel: aging.agingLabel,
    agingRangeLabel: aging.agingRangeLabel,
    agingHighlighted: aging.agingHighlighted,
    sortQty: totalYards,
    sortUpdatedMs,
    canPrintQr: false,
    ...(priceMeta?.pricePerYardRp !== undefined ? { pricePerYardRp: priceMeta.pricePerYardRp } : {}),
    ...(priceMeta?.priceLabel ? { priceLabel: priceMeta.priceLabel } : {}),
    photoUrl: motif.photoUrl || undefined,
    motifStack: [],
    colorHint: motif.colorVariant,
    previewKind: 'motif',
    previewFacts: [
      { label: 'Stok & Posisi Roll', value: qtyLabel },
      { label: 'Batas Minimum', value: `${formatQty(motif.minStockYards, 'Yd')} (${statusLabel})` },
      { label: 'Supplier', value: supplierSummary },
      ...(ctx.showWh ? [{ label: 'Lokasi Gudang', value: whMeta.warehouseSummary }] : []),
      { label: 'Lokasi Aktual', value: whMeta.rackSummary },
      ...(permakMeters > 0 ? [{ label: 'Cadangan Permak', value: formatQty(permakMeters, 'm') }] : []),
      ...(aging.agingLabel ? [{ label: 'Umur Stok', value: aging.agingLabel }] : []),
      ...(priceMeta?.priceLabel ? [{ label: 'Harga Kain / Yard', value: priceMeta.priceLabel }] : []),
    ],
    swatches: [],
    targetTab: 'gudang_kain',
    targetIntent: { subTab: 'stok_masuk' },
    actionLabel: 'Buka Gudang Kain',
    searchText: [
      'kain motif', motif.motifCode, motif.motifName, motif.colorVariant,
      fType?.name ?? '', supplierSummary, statusLabel, whMeta.rackSummary,
      ...activeLocations, ...whMeta.searchTokens,
      ...motifRolls.map((r) => `${r.qrCode} ${r.rackLocation}`),
    ].join(' ').toLowerCase(),
  };
}

function resolveEffectiveWarehouseSet(
  showWh: boolean,
  allowedWarehouseIds: readonly string[] | null | undefined,
  selectedWarehouseId: string | undefined,
  pool: readonly WarehouseSite[],
): ReadonlySet<string> | null {
  if (!showWh) return null;
  let set: Set<string> | null =
    allowedWarehouseIds != null
      ? new Set(allowedWarehouseIds.map((id) => resolveEntityWarehouseId(id, pool)))
      : null;
  const sel = selectedWarehouseId?.trim();
  if (sel && sel.toLowerCase() !== 'all') {
    const resolvedSel = resolveEntityWarehouseId(sel, pool);
    set = set === null ? new Set([resolvedSel]) : new Set([...set].filter((id) => id === resolvedSel));
  }
  return set;
}

export function buildWarehouseDirectoryItems(
  params: BuildWarehouseDirectoryParams,
): WarehouseDirectoryItem[] {
  const {
    fabricTypes, fabricMotifs, fabricRolls, remnantPermakStocks, fgBatches,
    fgUnits = [], inventoryItems, inventoryTransactions = [], models, spks,
    spkMotifs, warehouses, includeWarehouseMeta, allowedWarehouseIds,
    selectedWarehouseId, includeFinancials = false, now = new Date(),
  } = params;
  const showWh = includeWarehouseMeta ?? Boolean(warehouses && warehouses.length > 0);
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const defaultWhId = resolveDefaultWarehouseId(pool);
  const allowedSet = resolveEffectiveWarehouseSet(showWh, allowedWarehouseIds, selectedWarehouseId, pool);
  const fallbackWarehouseIds = !showWh
    ? undefined
    : allowedSet !== null
      ? Array.from(allowedSet)
      : pool.filter((w) => w.isActive).map((w) => w.id);

  const isWhAllowed = (id?: string, transit?: boolean, targetId?: string) => {
    if (!allowedSet) return true;
    if (allowedSet.has(resolveEntityWarehouseId(id, pool))) return true;
    return Boolean(transit && targetId && allowedSet.has(resolveEntityWarehouseId(targetId, pool)));
  };

  const allRollCountByMotif = new Map<string, number>();
  const rollsByMotif = new Map<string, FabricRoll[]>();
  const rollsBySpk = new Map<string, FabricRoll[]>();
  const scopedRolls: FabricRoll[] = [];
  for (const roll of fabricRolls) {
    allRollCountByMotif.set(roll.motifId, (allRollCountByMotif.get(roll.motifId) ?? 0) + 1);
    if (!isWhAllowed(roll.warehouseId, roll.status === 'in_transit_warehouse', roll.transitTargetWarehouseId)) continue;
    scopedRolls.push(roll);
    const byMotif = rollsByMotif.get(roll.motifId) ?? [];
    byMotif.push(roll);
    rollsByMotif.set(roll.motifId, byMotif);
    if (roll.spkId) {
      const bySpk = rollsBySpk.get(roll.spkId) ?? [];
      bySpk.push(roll);
      rollsBySpk.set(roll.spkId, bySpk);
    }
  }

  const allReadyBatchBySpk = new Set<string>();
  const scopedBatches = fgBatches.filter((batch) => {
    if (batch.status === 'in_stock' && batch.inStockPcs > 0) allReadyBatchBySpk.add(batch.spkId);
    return isWhAllowed(batch.warehouseId, batch.status === 'in_transit_warehouse', batch.transitTargetWarehouseId);
  });
  const scopedBatchIds = new Set(scopedBatches.map((b) => b.id));
  const scopedReadyBatchBySpk = new Set(
    scopedBatches.filter((b) => b.status === 'in_stock' && b.inStockPcs > 0).map((b) => b.spkId),
  );
  const pendingUnitsByBatch = new Map<string, number>();
  for (const unit of fgUnits) {
    if (unit.status === 'pending_scan_in' && scopedBatchIds.has(unit.batchId)) {
      pendingUnitsByBatch.set(unit.batchId, (pendingUnitsByBatch.get(unit.batchId) ?? 0) + 1);
    }
  }

  const permakByMotif = new Map<string, number>();
  const permakUpdatedByMotif = new Map<string, string>();
  for (const reserve of remnantPermakStocks) {
    permakByMotif.set(reserve.motifId, (permakByMotif.get(reserve.motifId) ?? 0) + reserve.balanceMeters);
    const prev = permakUpdatedByMotif.get(reserve.motifId);
    if (!prev || parseTimestampMs(reserve.updatedAt) >= parseTimestampMs(prev)) {
      permakUpdatedByMotif.set(reserve.motifId, reserve.updatedAt);
    }
  }

  const invTxByItem = new Map<string, InventoryTransaction[]>();
  for (const tx of inventoryTransactions) {
    if (allowedSet && (tx.warehouseId || tx.toWarehouseId)) {
      const okFrom = Boolean(tx.warehouseId && allowedSet.has(resolveEntityWarehouseId(tx.warehouseId, pool)));
      const okTo = Boolean(tx.toWarehouseId && allowedSet.has(resolveEntityWarehouseId(tx.toWarehouseId, pool)));
      if (!okFrom && !okTo) continue;
    }
    const list = invTxByItem.get(tx.itemId) ?? [];
    list.push(tx);
    invTxByItem.set(tx.itemId, list);
  }

  const motifMap = new Map(fabricMotifs.map((m) => [m.id, m]));
  const ctx: DirectoryBuilderContext = {
    fabricMotifs, fgBatches: scopedBatches, spks, spkMotifs,
    typeMap: new Map(fabricTypes.map((t) => [t.id, t])),
    motifMap,
    modelMap: new Map(models.map((m) => [m.id, m])),
    spkMap: new Map(spks.map((s) => [s.id, s])),
    spkMotifMap: new Map(spkMotifs.map((sm) => [sm.id, sm])),
    rollsBySpk, pendingUnitsByBatch, invTxByItem,
    warehouses: showWh ? pool : undefined,
    fallbackWarehouseIds, showWh, includeFinancials, now,
  };

  const items: WarehouseDirectoryItem[] = [];
  for (const motif of fabricMotifs) {
    if (motif.isActive === false) continue;
    const motifRolls = rollsByMotif.get(motif.id) ?? [];
    const totalGlobalRolls = allRollCountByMotif.get(motif.id) ?? 0;
    if (allowedSet !== null && motifRolls.length === 0 && totalGlobalRolls > 0) continue;
    items.push(buildKainDirectoryItem(
      motif, motifRolls,
      permakByMotif.get(motif.id) ?? 0, permakUpdatedByMotif.get(motif.id), ctx,
    ));
  }
  for (const roll of scopedRolls) {
    const motif = motifMap.get(roll.motifId);
    if (motif && motif.isActive === false) continue;
    items.push(buildRollDirectoryItem(roll, ctx));
  }
  for (const batch of scopedBatches) {
    items.push(buildFgDirectoryItem(batch, ctx));
  }
  for (const inv of inventoryItems) {
    let targetInv: InventoryItem = inv;
    if (allowedSet !== null) {
      const rawMap = normalizeInventoryStockByWarehouse(inv, defaultWhId);
      const scopedMap: Record<string, number> = {};
      let scopedStock = 0;
      let hasKeyInScope = Object.keys(inv.stockByWarehouse ?? {}).some((k) =>
        allowedSet.has(resolveEntityWarehouseId(k, pool)),
      );
      for (const [k, qty] of Object.entries(rawMap)) {
        const rk = resolveEntityWarehouseId(k, pool);
        if (!allowedSet.has(rk)) continue;
        scopedMap[rk] = (scopedMap[rk] ?? 0) + qty;
        scopedStock += Math.max(0, qty);
        hasKeyInScope = true;
      }
      if (!hasKeyInScope && inv.currentStock > 0) continue;
      targetInv = {
        ...inv, currentStock: scopedStock, stockByWarehouse: scopedMap,
        inTransitQty: Math.min(scopedStock, Math.max(0, inv.inTransitQty ?? 0)),
      };
    }
    items.push(buildAccessoryDirectoryItem(targetInv, ctx));
  }
  for (const model of models) {
    if (!model.isActive) continue;
    if (allowedSet !== null) {
      const modelSpkIds = spks.filter((s) => s.modelId === model.id && s.status !== 'cancelled').map((s) => s.id);
      const hasGlobalReady = modelSpkIds.some((id) => allReadyBatchBySpk.has(id));
      const hasScopedReady = modelSpkIds.some((id) => scopedReadyBatchBySpk.has(id));
      if (hasGlobalReady && !hasScopedReady) continue;
    }
    items.push(buildModelDirectoryItem(model, ctx));
  }
  return items;
}
