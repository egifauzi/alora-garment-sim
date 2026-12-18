import { buildSpkMotifSwatchStack } from '../components/shared/EntityThumbnail';
import { buildModelMotifSwatchStack } from '../components/shared/MotifSwatchStrip';
import type { PreviewSwatchItem } from '../components/shared/SwatchPreviewModal';
import type {
  FabricMotif, FabricRoll, FabricType, FinishedGoodsBatch, InventoryItem,
  InventoryTransaction, MasterModel, ProductionSpk, SpkMotifItem, WarehouseSite,
} from '../types';
import { formatFabricRollStatus, formatQty, formatRp } from '../utils/formatters';
import { formatGarmentSizeDisplay } from '../utils/sizeBreakdownFormatters';
import {
  isStoredWarehouseRackCode, resolveActualFabricRollLocation, resolveActualFgBatchLocation,
} from './actualLocationResolver';
import { computeFabricAgeDays, getFabricAgingMeta } from './fabricAgingHelper';
import {
  collectUniqueSuppliers, extractRollRackCodes, formatAgeBadgeLabel,
  getRollLatestTimestampMs, parseTimestampMs, resolveAccessoryWarehouseMeta,
  resolveAgingTierFromDays, resolveFgWarehouseMeta, resolveInventoryRackLocation,
  resolveModelWarehouseMeta, resolveRollPositionZone, resolveRollPriceMeta,
  resolveRollWarehouseMeta,
} from './warehouseDirectoryHelpers';
import {
  ACCESSORY_CATEGORY_LABELS, DIRECTORY_STATUS_LABELS,
  type DirectoryPositionZone, type WarehouseDirectoryItem,
} from './warehouseDirectoryTypes';

export interface DirectoryBuilderContext {
  fabricMotifs: readonly FabricMotif[];
  fgBatches: readonly FinishedGoodsBatch[];
  spks: readonly ProductionSpk[];
  spkMotifs: readonly SpkMotifItem[];
  typeMap: ReadonlyMap<string, FabricType>;
  motifMap: ReadonlyMap<string, FabricMotif>;
  modelMap: ReadonlyMap<string, MasterModel>;
  spkMap: ReadonlyMap<string, ProductionSpk>;
  spkMotifMap: ReadonlyMap<string, SpkMotifItem>;
  rollsBySpk: ReadonlyMap<string, readonly FabricRoll[]>;
  pendingUnitsByBatch: ReadonlyMap<string, number>;
  invTxByItem: ReadonlyMap<string, readonly InventoryTransaction[]>;
  warehouses?: readonly WarehouseSite[];
  fallbackWarehouseIds?: readonly string[];
  showWh: boolean;
  includeFinancials: boolean;
  now: Date | string;
}

const RETURN_QTY_STATUSES = new Set([
  'menunggu_terima_retur', 'karantina_retur', 'dikirim_ke_supplier', 'selesai_retur',
]);

function formatRollStatusLabel(roll: FabricRoll): string {
  if (roll.status === 'consumed_in_spk') return DIRECTORY_STATUS_LABELS.consumedSpk;
  if (roll.status === 'selesai_retur') return DIRECTORY_STATUS_LABELS.settledRetur;
  if (roll.status === 'pending_scan_in') return DIRECTORY_STATUS_LABELS.pendingScanIn;
  return formatFabricRollStatus(roll.status);
}

export function buildRollDirectoryItem(
  roll: FabricRoll,
  ctx: DirectoryBuilderContext,
): WarehouseDirectoryItem {
  const motif = ctx.motifMap.get(roll.motifId);
  const fType = motif ? ctx.typeMap.get(motif.fabricTypeId) : undefined;
  const spk = roll.spkId ? ctx.spkMap.get(roll.spkId) : undefined;
  const isArchived = roll.status === 'consumed_in_spk' || roll.status === 'selesai_retur';
  const loc = resolveActualFabricRollLocation(roll);
  const baseRack = loc.historyLabel ? `${loc.currentLocation} (${loc.historyLabel})` : loc.currentLocation;
  const whMeta = resolveRollWarehouseMeta({ roll, baseRackSummary: baseRack, warehouses: ctx.warehouses });
  const qtyYards = RETURN_QTY_STATUSES.has(roll.status) && roll.yardReturned > 0 ? roll.yardReturned : roll.yardInitial;
  const qtyLabel = formatQty(qtyYards, 'Yd');
  const offRackQtyParts = RETURN_QTY_STATUSES.has(roll.status) && roll.yardUsedInSpk > 0
    ? [`Terpakai ${formatQty(roll.yardUsedInSpk, 'Yd')}`, `Awal ${formatQty(roll.yardInitial, 'Yd')}`]
    : [];
  const rollTag = `R${String(roll.rollNumber).padStart(2, '0')}`;
  const { suppliers, supplierSummary } = collectUniqueSuppliers([roll.supplierName]);
  const statusLabel = formatRollStatusLabel(roll);
  const agingMeta = getFabricAgingMeta(roll, ctx.now);
  const priceMeta = ctx.includeFinancials ? resolveRollPriceMeta(roll) : null;

  return {
    id: `dir-roll-${roll.id}`, entityId: roll.id, entityKind: 'roll',
    category: 'roll_kain', categoryLabel: 'Roll Kain',
    isPrimaryEntity: false, isArchivedDepleted: isArchived,
    code: roll.qrCode, name: motif?.motifName ?? roll.motifId,
    subtitle: [fType?.name ?? 'Kain', motif?.colorVariant, rollTag].filter(Boolean).join(' • '),
    qtyLabel, readyQtyLabel: qtyLabel, offRackQtyParts,
    minLabel: spk ? `${spk.spkCode} • ${supplierSummary}` : supplierSummary,
    rackLocations: [loc.currentLocation], activeLocations: [loc.currentLocation],
    rackCodes: extractRollRackCodes(roll), rackSummary: whMeta.rackSummary,
    locationHistoryLabel: loc.historyLabel,
    warehouseIds: whMeta.warehouseIds,
    warehouseSummary: ctx.showWh ? whMeta.warehouseSummary : undefined,
    isLowStock: false, stockStatus: isArchived ? 'habis' : 'aman', statusLabel,
    fabricTypeId: motif?.fabricTypeId, fabricTypeName: fType?.name,
    motifId: roll.motifId, spkId: roll.spkId, spkCode: spk?.spkCode,
    supplierName: suppliers[0], suppliers, supplierSummary,
    positionZones: [resolveRollPositionZone(roll.status)],
    agingDays: isArchived ? null : agingMeta.ageDays,
    agingTier: isArchived ? 'normal' : agingMeta.tier,
    agingLabel: isArchived ? undefined : agingMeta.badgeLabel,
    agingHighlighted: isArchived ? false : agingMeta.isHighlighted,
    agingMeta, sortQty: isArchived ? 0 : qtyYards,
    sortUpdatedMs: getRollLatestTimestampMs(roll), canPrintQr: !isArchived,
    ...(priceMeta?.pricePerYardRp !== undefined ? { pricePerYardRp: priceMeta.pricePerYardRp } : {}),
    ...(priceMeta ? { priceLabel: priceMeta.priceLabel } : {}),
    photoUrl: motif?.photoUrl || undefined, motifStack: [], colorHint: motif?.colorVariant,
    previewKind: 'motif',
    previewFacts: [
      { label: 'Panjang Roll', value: qtyLabel },
      { label: 'Status Roll', value: statusLabel },
      ...(spk ? [{ label: 'SPK Terkait', value: spk.spkCode }] : []),
      { label: 'Supplier', value: supplierSummary },
      ...(ctx.showWh ? [{ label: 'Lokasi Gudang', value: whMeta.warehouseSummary }] : []),
      { label: 'Lokasi Aktual', value: whMeta.rackSummary },
      ...(!isArchived ? [{ label: 'Umur Stok', value: agingMeta.badgeLabel }] : []),
      ...(priceMeta ? [{ label: 'Harga / Yard', value: priceMeta.priceLabel }] : []),
    ],
    swatches: [], targetTab: 'gudang_kain',
    targetIntent: { subTab: 'stok_masuk' }, actionLabel: 'Buka Gudang Kain',
    searchText: [
      'roll kain', roll.qrCode, rollTag, motif?.motifCode ?? '', motif?.motifName ?? '',
      motif?.colorVariant ?? '', fType?.name ?? '', spk?.spkCode ?? '', supplierSummary,
      statusLabel, loc.currentLocation, loc.historyLabel ?? '', roll.rackLocation,
      whMeta.rackSummary, ...whMeta.searchTokens,
    ].join(' ').toLowerCase(),
  };
}

export function buildFgDirectoryItem(
  batch: FinishedGoodsBatch,
  ctx: DirectoryBuilderContext,
): WarehouseDirectoryItem {
  const pendingUnits = ctx.pendingUnitsByBatch.get(batch.id) ?? 0;
  const isArchived = batch.inStockPcs <= 0 && batch.status !== 'pending_scan_in' && pendingUnits <= 0;
  const spk = ctx.spkMap.get(batch.spkId);
  const model = spk ? ctx.modelMap.get(spk.modelId) : undefined;
  const sm = ctx.spkMotifMap.get(batch.spkMotifId);
  const motif = sm ? ctx.motifMap.get(sm.motifId) : undefined;
  const fgLoc = resolveActualFgBatchLocation(batch, pendingUnits);
  const baseRack = fgLoc.historyLabel ? `${fgLoc.currentLocation} (${fgLoc.historyLabel})` : fgLoc.currentLocation;
  const whMeta = resolveFgWarehouseMeta({ batch, baseRackSummary: baseRack, warehouses: ctx.warehouses });
  const rackLocations = fgLoc.historyLabel && batch.rackLocation
    ? Array.from(new Set([fgLoc.currentLocation, pendingUnits > 0 ? 'Transit QC' : batch.rackLocation]))
    : [fgLoc.currentLocation];
  const isPendingBatch = batch.status === 'pending_scan_in';
  const isPendingOnly = isPendingBatch || (batch.inStockPcs <= 0 && pendingUnits > 0);
  const isTransit = batch.status === 'in_transit_warehouse';
  const pendingQty = batch.trackingMode === 'per_pcs'
    ? (pendingUnits > 0 ? pendingUnits : Math.max(0, batch.initialPcs - batch.shippedPcs))
    : batch.initialPcs;
  const qtyDisplay = isArchived ? 0 : isPendingBatch ? pendingQty : isPendingOnly ? pendingUnits : batch.inStockPcs;
  const gradeLabel = batch.grade === 'B' ? 'Grade B (Obral)' : 'Grade A';
  const sizeDisplay = formatGarmentSizeDisplay(batch.sizeLabel);
  const sizeText = batch.sizeLabel === 'ALL' || batch.sizeLabel === 'MIX' ? sizeDisplay : `Size ${sizeDisplay}`;
  const statusLabel = isArchived
    ? DIRECTORY_STATUS_LABELS.shipped
    : isPendingOnly
      ? DIRECTORY_STATUS_LABELS.pendingScanIn
      : isTransit ? 'Transit Antar Gudang' : DIRECTORY_STATUS_LABELS.safe;
  const offRackQtyParts: string[] = [];
  if (isPendingOnly) offRackQtyParts.push('Antre Scan Masuk');
  else if (pendingUnits > 0) offRackQtyParts.push(`Transit QC ${formatQty(pendingUnits, 'Pcs')}`);
  else if (isTransit) offRackQtyParts.push('Transit Antar Gudang');
  else if (isArchived) offRackQtyParts.push(`Terkirim ${formatQty(batch.shippedPcs, 'Pcs')}`);

  const zones = new Set<DirectoryPositionZone>();
  if (isArchived) zones.add('terkirim');
  else if (isPendingBatch) zones.add('area_terima');
  else if (isTransit) zones.add('transit');
  else {
    if (batch.inStockPcs > 0) zones.add('siap_jual');
    if (pendingUnits > 0) zones.add('area_terima');
  }

  const spkRolls = ctx.rollsBySpk.get(batch.spkId) ?? [];
  const motifRolls = sm ? spkRolls.filter((r) => r.motifId === sm.motifId) : [];
  const { suppliers, supplierSummary } = collectUniqueSuppliers(
    (motifRolls.length > 0 ? motifRolls : spkRolls).map((r) => r.supplierName),
  );
  const ageDays = isArchived ? null : computeFabricAgeDays(batch.scannedInAt ?? batch.createdAt, ctx.now);
  const ageMeta = resolveAgingTierFromDays(ageDays ?? 0, ageDays !== null);
  const fgMotifStack = buildSpkMotifSwatchStack({
    spkId: batch.spkId, spkMotifs: ctx.spkMotifs, fabricMotifs: ctx.fabricMotifs, activeSpkMotifId: batch.spkMotifId,
  });
  const swatches: PreviewSwatchItem[] = fgMotifStack.map((sw, idx) => ({
    src: sw.src, code: sw.fallbackCode, name: sw.alt, colorVariant: sw.colorHint,
    meta: idx === 0
      ? `${formatQty(qtyDisplay, 'Pcs')} • ${gradeLabel} • Lokasi ${whMeta.rackSummary}`
      : `Motif SPK ${spk?.spkCode ?? ''}`.trim(),
  }));
  const qtyLabel = isArchived
    ? `0 Pcs (Terkirim ${formatQty(batch.shippedPcs, 'Pcs')})`
    : `${formatQty(qtyDisplay, 'Pcs')}${isPendingOnly ? ' (Antre Scan Masuk)' : ''}`;

  return {
    id: `dir-fg-${batch.id}`, entityId: batch.id, entityKind: 'fg_batch',
    category: 'barang_jadi', categoryLabel: 'Barang Jadi',
    isPrimaryEntity: true, isArchivedDepleted: isArchived,
    code: batch.batchQr, name: model?.modelName ?? spk?.spkCode ?? batch.batchQr,
    subtitle: `${motif ? `${motif.motifName} (${motif.colorVariant})` : batch.spkMotifId} • ${gradeLabel} • ${sizeText}`,
    qtyLabel, readyQtyLabel: formatQty(qtyDisplay, 'Pcs'), offRackQtyParts,
    minLabel: spk?.spkCode ?? 'Seri Barang Jadi',
    rackLocations, activeLocations: [fgLoc.currentLocation],
    rackCodes: !isArchived && batch.status === 'in_stock' && isStoredWarehouseRackCode(batch.rackLocation)
      ? [batch.rackLocation.trim()] : [],
    rackSummary: whMeta.rackSummary, locationHistoryLabel: fgLoc.historyLabel,
    warehouseIds: whMeta.warehouseIds,
    warehouseSummary: ctx.showWh ? whMeta.warehouseSummary : undefined,
    isLowStock: false, stockStatus: isArchived ? 'habis' : 'aman', statusLabel,
    fgGrade: batch.grade, fgSizeLabel: sizeDisplay,
    motifId: sm?.motifId, spkId: batch.spkId, spkCode: spk?.spkCode,
    suppliers, supplierSummary, positionZones: Array.from(zones),
    agingDays: ageDays, agingTier: ageMeta.tier,
    agingLabel: ageDays !== null ? formatAgeBadgeLabel(ageDays, ageMeta.statusLabel) : undefined,
    agingHighlighted: ageMeta.isHighlighted,
    sortQty: isArchived ? 0 : qtyDisplay,
    sortUpdatedMs: parseTimestampMs(batch.scannedInAt, batch.createdAt), canPrintQr: !isArchived,
    photoUrl: model?.samplePhotoUrl || motif?.photoUrl || undefined,
    secondaryPhotoUrl: motif?.photoUrl || undefined,
    motifStack: fgMotifStack, colorHint: motif?.colorVariant ?? model?.category,
    previewKind: 'barang_jadi',
    previewFacts: [
      { label: 'Jumlah Fisik', value: `${formatQty(qtyDisplay, 'Pcs')} (${gradeLabel} • ${sizeText})` },
      ...(isArchived ? [{ label: 'Total Terkirim', value: formatQty(batch.shippedPcs, 'Pcs') }] : []),
      { label: 'Supplier Kain', value: supplierSummary },
      ...(ctx.showWh ? [{ label: 'Lokasi Gudang', value: whMeta.warehouseSummary }] : []),
      { label: 'Lokasi Aktual', value: whMeta.rackSummary },
      ...(ageDays !== null ? [{ label: 'Umur Stok', value: formatAgeBadgeLabel(ageDays, ageMeta.statusLabel) }] : []),
    ],
    swatches, targetTab: 'gudang_jadi',
    targetIntent: { subTab: isPendingOnly ? 'scan_masuk_uap' : 'stok_ready' },
    actionLabel: 'Buka Gudang Jadi',
    searchText: [
      'barang jadi fg', batch.batchQr, spk?.spkCode ?? '', model?.modelCode ?? '',
      model?.modelName ?? '', motif?.motifCode ?? '', motif?.motifName ?? '',
      motif?.colorVariant ?? '', gradeLabel, batch.sizeLabel, sizeDisplay,
      statusLabel, supplierSummary, fgLoc.currentLocation, whMeta.rackSummary,
      ...whMeta.searchTokens,
    ].join(' ').toLowerCase(),
  };
}

export function buildAccessoryDirectoryItem(
  inv: InventoryItem,
  ctx: DirectoryBuilderContext,
): WarehouseDirectoryItem {
  const rack = resolveInventoryRackLocation(inv);
  const whMeta = resolveAccessoryWarehouseMeta({
    inv, rack, warehouses: ctx.warehouses, fallbackWarehouseIds: ctx.fallbackWarehouseIds,
  });
  const isZero = inv.currentStock <= 0;
  const isLowStock = isZero || inv.currentStock <= inv.minStock;
  const stockStatus = isZero ? 'habis' : isLowStock ? 'minimum' : 'aman';
  const statusLabel = isZero ? DIRECTORY_STATUS_LABELS.depleted : isLowStock ? DIRECTORY_STATUS_LABELS.low : DIRECTORY_STATUS_LABELS.safe;
  const catName = ACCESSORY_CATEGORY_LABELS[inv.category];
  const inTransit = Math.min(Math.max(0, inv.currentStock), Math.max(0, inv.inTransitQty ?? 0));
  const zones: DirectoryPositionZone[] = [];
  if (inv.currentStock > 0) zones.push('di_rak');
  if (inTransit > 0) zones.push('transit');
  const txs = ctx.invTxByItem.get(inv.id) ?? [];
  let latestInIso: string | undefined;
  let latestInMs = 0;
  for (const tx of txs) {
    if (tx.txType !== 'in') continue;
    const ms = parseTimestampMs(tx.createdAt);
    if (ms >= latestInMs) { latestInMs = ms; latestInIso = tx.createdAt; }
  }
  const ageDays = isZero ? null : computeFabricAgeDays(latestInIso ?? inv.updatedAt, ctx.now);
  const ageMeta = resolveAgingTierFromDays(ageDays ?? 0, ageDays !== null);
  const qtyLabel = formatQty(inv.currentStock, inv.unit);
  const priceLabel = ctx.includeFinancials ? `${formatRp(inv.unitPriceRp)}/${inv.unit}` : undefined;
  const { suppliers, supplierSummary } = collectUniqueSuppliers([inv.supplierName]);

  return {
    id: `dir-acc-${inv.id}`, entityId: inv.id, entityKind: 'aksesoris',
    category: 'aksesoris', categoryLabel: 'Aksesoris & Part',
    isPrimaryEntity: true, isArchivedDepleted: false,
    code: inv.skuCode, name: inv.name, subtitle: `${catName} • Satuan ${inv.unit}`,
    qtyLabel, readyQtyLabel: qtyLabel,
    offRackQtyParts: inTransit > 0 ? [`Transit ${formatQty(inTransit, inv.unit)}`] : [],
    minLabel: `Min ${formatQty(inv.minStock, inv.unit)}`,
    rackLocations: [rack], activeLocations: inTransit > 0 ? [rack, 'Transit Antar Gudang'] : [rack],
    rackCodes: isStoredWarehouseRackCode(rack) ? [rack] : [],
    rackSummary: whMeta.rackSummary, warehouseIds: whMeta.warehouseIds,
    warehouseSummary: ctx.showWh ? whMeta.warehouseSummary : undefined,
    isLowStock, stockStatus, statusLabel, accessoryCategory: inv.category,
    supplierName: suppliers[0], suppliers, supplierSummary,
    positionZones: zones, agingDays: ageDays, agingTier: ageMeta.tier,
    agingLabel: ageDays !== null ? formatAgeBadgeLabel(ageDays, ageMeta.statusLabel) : undefined,
    agingHighlighted: ageMeta.isHighlighted,
    sortQty: Math.max(0, inv.currentStock),
    sortUpdatedMs: parseTimestampMs(inv.updatedAt, ...txs.map((t) => t.createdAt)),
    canPrintQr: false,
    ...(ctx.includeFinancials ? { unitPriceRp: inv.unitPriceRp, priceLabel } : {}),
    photoUrl: inv.photoUrl || undefined, motifStack: [], colorHint: catName,
    previewKind: 'aksesoris',
    previewFacts: [
      { label: 'Stok Tersedia', value: qtyLabel },
      { label: 'Batas Minimum', value: `${formatQty(inv.minStock, inv.unit)} (${statusLabel})` },
      { label: 'Supplier', value: supplierSummary },
      ...(ctx.showWh ? [{ label: 'Lokasi Gudang', value: whMeta.warehouseSummary }] : []),
      { label: 'Lokasi Penyimpanan', value: whMeta.rackSummary },
      ...(ageDays !== null ? [{ label: 'Umur Stok', value: formatAgeBadgeLabel(ageDays, ageMeta.statusLabel) }] : []),
      ...(priceLabel ? [{ label: 'Harga Satuan', value: priceLabel }] : []),
    ],
    swatches: [], targetTab: 'aksesoris_sparepart',
    targetIntent: { subTab: 'daftar_barang' }, actionLabel: 'Buka Aksesoris',
    searchText: [
      'aksesoris sparepart kemasan', catName, inv.skuCode, inv.name, inv.unit,
      supplierSummary, rack, statusLabel, whMeta.rackSummary, ...whMeta.searchTokens,
    ].join(' ').toLowerCase(),
  };
}

export function buildModelDirectoryItem(
  model: MasterModel,
  ctx: DirectoryBuilderContext,
): WarehouseDirectoryItem {
  const modelSpks = ctx.spks.filter((s) => s.modelId === model.id && s.status !== 'cancelled');
  const activeSpkCount = modelSpks.filter((s) => s.status !== 'completed').length;
  const spkIdSet = new Set(modelSpks.map((s) => s.id));
  const readyFg = ctx.fgBatches.filter((b) => spkIdSet.has(b.spkId) && b.status === 'in_stock' && b.inStockPcs > 0);
  const readyPcs = readyFg.reduce((sum, b) => sum + b.inStockPcs, 0);
  const rackSet = new Set(readyFg.map((b) => b.rackLocation).filter(Boolean));
  if (activeSpkCount > 0 && rackSet.size === 0) rackSet.add('LANTAI-PRODUKSI');
  const rackLocations = Array.from(rackSet);
  const whMeta = resolveModelWarehouseMeta({
    readyFgBatches: readyFg,
    baseRackSummary: rackLocations.length > 0 ? rackLocations.join(', ') : 'Katalog Master',
    warehouses: ctx.warehouses,
    fallbackWarehouseIds: ctx.fallbackWarehouseIds,
  });
  const zones: DirectoryPositionZone[] = [];
  if (readyPcs > 0) zones.push('siap_jual');
  if (activeSpkCount > 0) zones.push('ruang_produksi');
  const { suppliers, supplierSummary } = collectUniqueSuppliers(
    modelSpks.flatMap((s) => ctx.rollsBySpk.get(s.id) ?? []).map((r) => r.supplierName),
  );
  const linkedMotifIds = Array.from(
    new Set(ctx.spkMotifs.filter((sm) => spkIdSet.has(sm.spkId)).map((sm) => sm.motifId)),
  );
  const swatches: PreviewSwatchItem[] = linkedMotifIds.map((mId) => {
    const m = ctx.motifMap.get(mId);
    return { src: m?.photoUrl || undefined, code: m?.motifCode ?? mId, name: m?.motifName ?? mId, colorVariant: m?.colorVariant };
  });
  const qtyLabel = readyPcs > 0 ? `${formatQty(readyPcs, 'Pcs')} Siap Jual` : `${activeSpkCount} SPK Berjalan`;
  const ageDays = computeFabricAgeDays(model.createdAt, ctx.now);
  const agingLabel = `Umur: ${ageDays} hari`;

  return {
    id: `dir-mdl-${model.id}`, entityId: model.id, entityKind: 'model',
    category: 'model', categoryLabel: 'Model',
    isPrimaryEntity: true, isArchivedDepleted: false,
    code: model.modelCode, name: model.modelName,
    subtitle: `${model.category} • ${activeSpkCount} SPK Aktif`,
    qtyLabel, readyQtyLabel: qtyLabel, offRackQtyParts: [],
    minLabel: `${linkedMotifIds.length} Motif Terhubung`,
    rackLocations,
    activeLocations: rackLocations.map((r) => (r === 'LANTAI-PRODUKSI' ? 'Ruang Produksi' : r)),
    rackCodes: Array.from(new Set(readyFg.map((b) => b.rackLocation?.trim() ?? '').filter(isStoredWarehouseRackCode))),
    rackSummary: whMeta.rackSummary, warehouseIds: whMeta.warehouseIds,
    warehouseSummary: ctx.showWh ? whMeta.warehouseSummary : undefined,
    isLowStock: false, stockStatus: 'aman', statusLabel: DIRECTORY_STATUS_LABELS.safe,
    suppliers, supplierSummary, positionZones: zones,
    agingDays: ageDays, agingTier: 'normal', agingLabel, agingHighlighted: false,
    sortQty: readyPcs,
    sortUpdatedMs: parseTimestampMs(model.updatedAt, model.createdAt, ...modelSpks.map((s) => s.updatedAt)),
    canPrintQr: false, photoUrl: model.samplePhotoUrl || swatches[0]?.src || undefined,
    motifStack: buildModelMotifSwatchStack({
      modelId: model.id, spks: ctx.spks, spkMotifs: ctx.spkMotifs, fabricMotifs: ctx.fabricMotifs,
    }),
    colorHint: model.category, previewKind: 'model',
    previewFacts: [
      { label: 'Status Produksi', value: `${activeSpkCount} SPK Aktif • ${readyPcs > 0 ? `${formatQty(readyPcs, 'Pcs')} Siap Jual` : '0 Pcs Siap Jual'}` },
      { label: 'Supplier Kain', value: supplierSummary },
      ...(ctx.showWh ? [{ label: 'Lokasi Gudang', value: whMeta.warehouseSummary }] : []),
      { label: 'Lokasi Aktual', value: whMeta.rackSummary },
      { label: 'Usia Katalog', value: agingLabel },
    ],
    swatches, targetTab: 'perencanaan_spk',
    targetIntent: { subTab: 'katalog_model' }, actionLabel: 'Buka Katalog Model',
    searchText: [
      'model katalog pakaian', model.modelCode, model.modelName, model.category,
      supplierSummary, whMeta.rackSummary, ...whMeta.searchTokens,
      ...swatches.map((s) => `${s.code ?? ''} ${s.name} ${s.colorVariant ?? ''}`),
    ].join(' ').toLowerCase(),
  };
}
