import type { FabricMotif, FabricRoll, InventoryTransaction } from '../types';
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
  const activeRolls: FabricRoll[] = [];
  const inTransitRolls: FabricRoll[] = [];
  const cuttingRolls: FabricRoll[] = [];
  const floorHoldRolls: FabricRoll[] = [];
  const pickupReturRolls: FabricRoll[] = [];
  const returRackRolls: FabricRoll[] = [];
  const supplierReturnRolls: FabricRoll[] = [];
  const consumedRolls: FabricRoll[] = [];
  const settledReturRolls: FabricRoll[] = [];

  for (const roll of motifRolls) {
    if (roll.status === 'in_stock' || roll.status === 'pending_scan_in') activeRolls.push(roll);
    else if (roll.status === 'in_transit_warehouse') inTransitRolls.push(roll);
    else if (roll.status === 'issued_to_cutting') cuttingRolls.push(roll);
    else if (roll.status === 'menunggu_kembali_rak' || roll.status === 'ditahan_meja_gelar') floorHoldRolls.push(roll);
    else if (roll.status === 'menunggu_terima_retur') pickupReturRolls.push(roll);
    else if (roll.status === 'karantina_retur') returRackRolls.push(roll);
    else if (roll.status === 'dikirim_ke_supplier') supplierReturnRolls.push(roll);
    else if (roll.status === 'consumed_in_spk') consumedRolls.push(roll);
    else if (roll.status === 'selesai_retur') settledReturRolls.push(roll);
  }

  const rackYards = activeRolls.reduce((sum, r) => sum + r.yardInitial, 0);
  const inTransitYards = inTransitRolls.reduce((sum, r) => sum + r.yardInitial, 0);
  const totalYards = rackYards + inTransitYards;
  const isZero = activeRolls.length === 0 && totalYards <= 0;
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
    extraZones,
    baseRackSummary,
    warehouses: ctx.warehouses,
  });

  const readyQtyLabel = `${activeRolls.length} Roll • ${formatQty(rackYards, 'Yd')}`;
  const offRackQtyParts: string[] = [];
  if (inTransitRolls.length > 0) {
    offRackQtyParts.push(`Transit ${inTransitRolls.length} Roll (${formatQty(inTransitYards, 'Yd')})`);
  }
  if (cuttingRolls.length > 0) offRackQtyParts.push(`Cutting ${cuttingRolls.length} Roll`);
  if (floorHoldRolls.length > 0) offRackQtyParts.push(`Produksi ${floorHoldRolls.length} Roll`);
  if (pickupReturRolls.length > 0) offRackQtyParts.push(`Tunggu Jemput Retur ${pickupReturRolls.length} Roll`);
  if (returRackRolls.length > 0) offRackQtyParts.push(`Rak Retur ${returRackRolls.length} Roll`);
  if (supplierReturnRolls.length > 0) offRackQtyParts.push(`Retur Supplier ${supplierReturnRolls.length} Roll`);
  if (permakMeters > 0) offRackQtyParts.push(`Permak ${formatQty(permakMeters, 'm')}`);
  const qtyLabel = [`${activeRolls.length} Roll (${formatQty(rackYards, 'Yd')})`, ...offRackQtyParts].join(' • ');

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

export function buildWarehouseDirectoryItems(
  params: BuildWarehouseDirectoryParams,
): WarehouseDirectoryItem[] {
  const {
    fabricTypes, fabricMotifs, fabricRolls, remnantPermakStocks, fgBatches,
    fgUnits = [], inventoryItems, inventoryTransactions = [], models, spks,
    spkMotifs, warehouses, includeWarehouseMeta, includeFinancials = false,
    now = new Date(),
  } = params;
  const showWh = includeWarehouseMeta ?? Boolean(warehouses && warehouses.length > 0);
  const motifMap = new Map(fabricMotifs.map((m) => [m.id, m]));
  const rollsByMotif = new Map<string, FabricRoll[]>();
  const rollsBySpk = new Map<string, FabricRoll[]>();
  for (const roll of fabricRolls) {
    const byMotif = rollsByMotif.get(roll.motifId) ?? [];
    byMotif.push(roll);
    rollsByMotif.set(roll.motifId, byMotif);
    if (roll.spkId) {
      const bySpk = rollsBySpk.get(roll.spkId) ?? [];
      bySpk.push(roll);
      rollsBySpk.set(roll.spkId, bySpk);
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
  const pendingUnitsByBatch = new Map<string, number>();
  for (const unit of fgUnits) {
    if (unit.status === 'pending_scan_in') {
      pendingUnitsByBatch.set(unit.batchId, (pendingUnitsByBatch.get(unit.batchId) ?? 0) + 1);
    }
  }
  const invTxByItem = new Map<string, InventoryTransaction[]>();
  for (const tx of inventoryTransactions) {
    const list = invTxByItem.get(tx.itemId) ?? [];
    list.push(tx);
    invTxByItem.set(tx.itemId, list);
  }

  const ctx: DirectoryBuilderContext = {
    fabricMotifs, fgBatches, spks, spkMotifs,
    typeMap: new Map(fabricTypes.map((t) => [t.id, t])),
    motifMap,
    modelMap: new Map(models.map((m) => [m.id, m])),
    spkMap: new Map(spks.map((s) => [s.id, s])),
    spkMotifMap: new Map(spkMotifs.map((sm) => [sm.id, sm])),
    rollsBySpk, pendingUnitsByBatch, invTxByItem,
    warehouses, showWh, includeFinancials, now,
  };

  const items: WarehouseDirectoryItem[] = [];
  for (const motif of fabricMotifs) {
    if (motif.isActive === false) continue;
    items.push(buildKainDirectoryItem(
      motif, rollsByMotif.get(motif.id) ?? [],
      permakByMotif.get(motif.id) ?? 0, permakUpdatedByMotif.get(motif.id), ctx,
    ));
  }
  for (const roll of fabricRolls) {
    const motif = motifMap.get(roll.motifId);
    if (motif && motif.isActive === false) continue;
    items.push(buildRollDirectoryItem(roll, ctx));
  }
  for (const batch of fgBatches) {
    items.push(buildFgDirectoryItem(batch, ctx));
  }
  for (const inv of inventoryItems) {
    items.push(buildAccessoryDirectoryItem(inv, ctx));
  }
  for (const model of models) {
    if (!model.isActive) continue;
    items.push(buildModelDirectoryItem(model, ctx));
  }
  return items;
}
