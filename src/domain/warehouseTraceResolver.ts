import type { PreviewSwatchItem } from '../components/shared/SwatchPreviewModal';
import type { FabricRoll } from '../types';
import { formatQty, normalizeQrPayload } from '../utils/formatters';
import { resolveActualFabricRollLocation } from './actualLocationResolver';
import { ACTIVE_WAREHOUSE_AGING_STATUSES, getFabricAgingMeta } from './fabricAgingHelper';
import {
  ACTIVE_MOTIF_LOCATION_STATUSES, collectUniqueSuppliers,
  resolveAccessoryWarehouseMeta, resolveInventoryRackLocation,
  resolveKainWarehouseMeta, resolveMotifAging, resolveMotifPriceMeta,
  resolveRollPriceMeta, resolveRollWarehouseMeta,
} from './warehouseDirectoryHelpers';
import { DEFAULT_SUPPLIER_PLACEHOLDER, DIRECTORY_STATUS_LABELS } from './warehouseDirectoryTypes';
import {
  matchesTraceQr, resolveAccessoryTrace, resolveFgBatchTrace, resolveModelTrace,
} from './warehouseTraceEntityResolvers';
import {
  buildMotifRollItems, buildSpkLinkItem, buildTraceWarehouseScope,
  formatRollNumberLabel, formatRollPriceStatusLabel, formatTraceRollStatus,
  getRollStatusTone, getStockStatusTone, isRollArchived, sanitizeTraceText,
  stripTraceQrPrefix,
} from './warehouseTraceLinks';
import {
  buildMotifTimeline, buildRollTimeline, type TraceTimelineContext,
} from './warehouseTraceTimeline';
import type {
  MotifTraceDetail, ResolveWarehouseTraceParams, RollTraceDetail,
  TraceSpkLinkItem, TraceTarget, WarehouseTraceDetail,
} from './warehouseTraceTypes';

export * from './warehouseTraceTypes';

function findOldestActiveRollQr(rolls: readonly FabricRoll[], now: Date | string): string | undefined {
  let oldestQr: string | undefined;
  let maxDays = -1;
  for (const roll of rolls) {
    if (!ACTIVE_WAREHOUSE_AGING_STATUSES.has(roll.status)) continue;
    const { ageDays } = getFabricAgingMeta(roll, now);
    if (ageDays > maxDays) { maxDays = ageDays; oldestQr = roll.qrCode; }
  }
  return oldestQr;
}

function resolveMotifTrace(
  id: string,
  params: ResolveWarehouseTraceParams,
  tlCtx: TraceTimelineContext,
  now: Date | string,
): MotifTraceDetail | null {
  const motif = params.fabricMotifs.find((m) => m.id === id);
  if (!motif) return null;
  const allMotifRolls = params.fabricRolls.filter((r) => r.motifId === motif.id);
  const motifRolls = allMotifRolls.filter(tlCtx.scope.isRollAllowed);
  const inStockRolls = motifRolls.filter((r) => r.status === 'in_stock');
  const pendingScanInRolls = motifRolls.filter((r) => r.status === 'pending_scan_in');
  const activeRolls = [...inStockRolls, ...pendingScanInRolls];
  const inTransitRolls = motifRolls.filter((r) => r.status === 'in_transit_warehouse');
  const cuttingRolls = motifRolls.filter((r) => r.status === 'issued_to_cutting');
  const floorRolls = motifRolls.filter((r) => r.status === 'menunggu_kembali_rak' || r.status === 'ditahan_meja_gelar');
  const pickupRolls = motifRolls.filter((r) => r.status === 'menunggu_terima_retur');
  const returRolls = motifRolls.filter((r) => r.status === 'karantina_retur');
  const supReturRolls = motifRolls.filter((r) => r.status === 'dikirim_ke_supplier');
  const permakMeters = params.remnantPermakStocks
    .filter((p) => p.motifId === motif.id)
    .reduce((sum, p) => sum + p.balanceMeters, 0);

  const whCheck = resolveKainWarehouseMeta({
    activeRolls: allMotifRolls.filter((r) => r.status === 'in_stock' || r.status === 'pending_scan_in'),
    inTransitRolls: allMotifRolls.filter((r) => r.status === 'in_transit_warehouse'),
    trackedRolls: allMotifRolls.filter((r) => !isRollArchived(r)),
    archivedRolls: allMotifRolls.filter(isRollArchived),
    fallbackWarehouseIds: tlCtx.scope.fallbackWarehouseIds,
    extraZones: [], baseRackSummary: '', warehouses: tlCtx.scope.pool,
  });
  if (tlCtx.scope.allowedSet && motifRolls.length === 0 && !tlCtx.scope.hasAnyAllowed(whCheck.warehouseIds)) {
    return null;
  }

  const inStockYards = inStockRolls.reduce((s, r) => s + r.yardInitial, 0);
  const pendingScanInYards = pendingScanInRolls.reduce((s, r) => s + r.yardInitial, 0);
  const inTransitYards = inTransitRolls.reduce((s, r) => s + r.yardInitial, 0);
  const totalYards = inStockYards + pendingScanInYards + inTransitYards;
  const isZero = totalYards <= 0;
  const isLow = isZero || totalYards < motif.minStockYards;
  const stockStatus = isZero ? 'habis' : isLow ? 'minimum' : 'aman';
  const statusLabel = isZero ? DIRECTORY_STATUS_LABELS.depleted : isLow ? DIRECTORY_STATUS_LABELS.low : DIRECTORY_STATUS_LABELS.safe;

  const activeLocSet = new Set<string>();
  for (const r of motifRolls) {
    if (!ACTIVE_MOTIF_LOCATION_STATUSES.has(r.status)) continue;
    const loc = resolveActualFabricRollLocation(r).currentLocation.trim();
    if (loc) activeLocSet.add(loc);
  }
  if (permakMeters > 0) activeLocSet.add('Ruang Produksi');
  if (activeLocSet.size === 0) {
    for (const r of motifRolls.filter(isRollArchived)) {
      const loc = resolveActualFabricRollLocation(r).currentLocation.trim();
      if (loc) activeLocSet.add(loc);
    }
  }
  const activeLocations = Array.from(activeLocSet);
  const offRackQtyParts: string[] = [];
  if (pendingScanInRolls.length > 0) offRackQtyParts.push(`Area Terima ${pendingScanInRolls.length} Roll (${formatQty(pendingScanInYards, 'Yd')})`);
  if (inTransitRolls.length > 0) offRackQtyParts.push(`Transit ${inTransitRolls.length} Roll (${formatQty(inTransitYards, 'Yd')})`);
  if (cuttingRolls.length > 0) offRackQtyParts.push(`Cutting ${cuttingRolls.length} Roll`);
  if (floorRolls.length > 0) offRackQtyParts.push(`Produksi ${floorRolls.length} Roll`);
  if (pickupRolls.length > 0) offRackQtyParts.push(`Tunggu Jemput Retur ${pickupRolls.length} Roll`);
  if (returRolls.length > 0) offRackQtyParts.push(`Rak Retur ${returRolls.length} Roll`);
  if (supReturRolls.length > 0) offRackQtyParts.push(`Retur Supplier ${supReturRolls.length} Roll`);
  if (permakMeters > 0) offRackQtyParts.push(`Permak ${formatQty(permakMeters, 'm')}`);

  const fTypeName = params.fabricTypes.find((t) => t.id === motif.fabricTypeId)?.name ?? 'Kain';
  const { suppliers, supplierSummary } = collectUniqueSuppliers(motifRolls.map((r) => r.supplierName));
  const aging = resolveMotifAging(motifRolls, now);
  const priceMeta = tlCtx.includeFinancials
    ? resolveMotifPriceMeta(activeRolls.length + inTransitRolls.length > 0 ? [...activeRolls, ...inTransitRolls] : motifRolls)
    : null;
  const whMeta = resolveKainWarehouseMeta({
    activeRolls, inTransitRolls,
    trackedRolls: [...cuttingRolls, ...floorRolls, ...pickupRolls, ...returRolls, ...supReturRolls],
    archivedRolls: motifRolls.filter(isRollArchived),
    fallbackWarehouseIds: tlCtx.scope.fallbackWarehouseIds,
    extraZones: [], baseRackSummary: activeLocations.join(', ') || 'Stok Rak Kosong',
    warehouses: tlCtx.scope.showWh ? tlCtx.scope.pool : undefined,
  });

  const spkLinks: TraceSpkLinkItem[] = [];
  const seenSpk = new Set<string>();
  for (const sm of params.spkMotifs) {
    if (sm.motifId !== motif.id || seenSpk.has(sm.spkId)) continue;
    const spk = tlCtx.spkMap.get(sm.spkId);
    if (!spk) continue;
    seenSpk.add(spk.id);
    spkLinks.push(buildSpkLinkItem(spk, tlCtx.modelMap.get(spk.modelId), { targetRolls: sm.targetRolls, cutPcs: sm.totalCutPcs }));
  }
  const { events, hasFallback } = buildMotifTimeline(motif, motifRolls, tlCtx);
  const swatches: PreviewSwatchItem[] = motif.photoUrl
    ? [{ src: motif.photoUrl, code: motif.motifCode, name: motif.motifName, colorVariant: motif.colorVariant }]
    : [];

  return {
    kind: 'motif', id: motif.id, target: { kind: 'motif', id: motif.id },
    code: motif.motifCode, name: motif.motifName,
    subtitle: `${fTypeName} • ${motif.colorVariant}`, categoryLabel: 'Kain & Motif',
    photoUrl: motif.photoUrl || undefined, colorHint: motif.colorVariant, swatches,
    statusLabel, statusTone: getStockStatusTone(stockStatus), isArchived: false,
    aging: { ...aging, oldestActiveRollQr: findOldestActiveRollQr(motifRolls, now) },
    warehouseSummary: tlCtx.scope.showWh ? whMeta.warehouseSummary : undefined,
    fabricTypeName: fTypeName, colorVariant: motif.colorVariant, stockStatus, activeLocations,
    readyQtyLabel: `${inStockRolls.length} Roll • ${formatQty(inStockYards, 'Yd')}`,
    offRackQtyParts, minStockLabel: `Min ${formatQty(motif.minStockYards, 'Yd')}`,
    permakMeters, permakLabel: permakMeters > 0 ? formatQty(permakMeters, 'm') : undefined,
    suppliers, supplierSummary,
    ...(priceMeta?.pricePerYardRp !== undefined ? { pricePerYardRp: priceMeta.pricePerYardRp } : {}),
    ...(priceMeta?.priceLabel ? { priceLabel: priceMeta.priceLabel } : {}),
    rolls: buildMotifRollItems(motifRolls, now, tlCtx.includeFinancials),
    linkedSpks: spkLinks, canPrintQr: false,
    targetTab: 'gudang_kain', targetIntent: { subTab: 'stok_masuk' },
    actionLabel: 'Buka Gudang Kain', timeline: events, timelineHasFallback: hasFallback,
  };
}

function resolveRollTrace(
  id: string,
  params: ResolveWarehouseTraceParams,
  tlCtx: TraceTimelineContext,
  now: Date | string,
): RollTraceDetail | null {
  const roll = params.fabricRolls.find((r) => r.id === id);
  if (!roll || !tlCtx.scope.isRollAllowed(roll)) return null;
  const motif = params.fabricMotifs.find((m) => m.id === roll.motifId);
  const fTypeName = motif ? (params.fabricTypes.find((t) => t.id === motif.fabricTypeId)?.name ?? 'Kain') : 'Kain';
  const loc = resolveActualFabricRollLocation(roll);
  const archived = isRollArchived(roll);
  const agingMeta = getFabricAgingMeta(roll, now);
  const rollNumberLabel = formatRollNumberLabel(roll.rollNumber);
  const yardRemaining =
    roll.status === 'consumed_in_spk' || roll.status === 'selesai_retur' || roll.status === 'dikirim_ke_supplier'
      ? 0
      : Math.max(0, roll.yardInitial - roll.yardUsedInSpk - roll.yardReturned);
  const spk = roll.spkId ? tlCtx.spkMap.get(roll.spkId) : undefined;
  const model = spk ? tlCtx.modelMap.get(spk.modelId) : undefined;
  const prevIds = new Set<string>();
  if (roll.previousSpkIdBeforeReturn && roll.previousSpkIdBeforeReturn !== roll.spkId) {
    prevIds.add(roll.previousSpkIdBeforeReturn);
  }
  for (const prevId of roll.everIssuedSpkIds ?? []) {
    if (prevId && prevId !== roll.spkId) prevIds.add(prevId);
  }
  const previousSpks: TraceSpkLinkItem[] = [];
  for (const prevId of prevIds) {
    const prevSpk = tlCtx.spkMap.get(prevId);
    if (prevSpk) previousSpks.push(buildSpkLinkItem(prevSpk, tlCtx.modelMap.get(prevSpk.modelId)));
  }
  const sj = tlCtx.sjReturs.find((s) => s.id === roll.sjReturId || s.rollIds.includes(roll.id));
  const priceMeta = tlCtx.includeFinancials ? resolveRollPriceMeta(roll) : null;
  const whMeta = resolveRollWarehouseMeta({
    roll, baseRackSummary: loc.currentLocation,
    warehouses: tlCtx.scope.showWh ? tlCtx.scope.pool : undefined,
  });
  const { events, hasFallback } = buildRollTimeline(roll, tlCtx);
  const motifName = motif?.motifName ?? roll.motifId;
  const isReturFlow =
    roll.status === 'karantina_retur' || roll.status === 'menunggu_terima_retur' ||
    roll.status === 'dikirim_ke_supplier' || roll.status === 'selesai_retur';

  return {
    kind: 'roll', id: roll.id, target: { kind: 'roll', id: roll.id },
    rollId: roll.id, qrCode: roll.qrCode, code: roll.qrCode, name: motifName,
    subtitle: [fTypeName, motif?.colorVariant, rollNumberLabel].filter(Boolean).join(' • '),
    categoryLabel: 'Roll Kain', photoUrl: motif?.photoUrl || undefined,
    colorHint: motif?.colorVariant,
    swatches: motif?.photoUrl ? [{ src: motif.photoUrl, code: roll.qrCode, name: motifName, colorVariant: motif.colorVariant }] : [],
    statusLabel: formatTraceRollStatus(roll), statusTone: getRollStatusTone(roll), isArchived: archived,
    aging: {
      agingDays: archived ? null : agingMeta.ageDays,
      agingTier: archived ? 'normal' : agingMeta.tier,
      agingLabel: archived ? undefined : agingMeta.badgeLabel,
      agingHighlighted: archived ? false : agingMeta.isHighlighted,
    },
    warehouseSummary: tlCtx.scope.showWh ? whMeta.warehouseSummary : undefined,
    rollNumber: roll.rollNumber, rollNumberLabel,
    motifId: roll.motifId, motifTarget: { kind: 'motif', id: roll.motifId },
    motifName, colorVariant: motif?.colorVariant, fabricTypeName: fTypeName,
    rollStatus: roll.status, agingMeta, currentLocation: loc.currentLocation,
    locationHistoryLabel: loc.historyLabel,
    yardInitial: roll.yardInitial, yardUsedInSpk: roll.yardUsedInSpk,
    yardReturned: roll.yardReturned, yardRemaining,
    supplierName: roll.supplierName?.trim() || DEFAULT_SUPPLIER_PLACEHOLDER,
    ...(priceMeta?.pricePerYardRp !== undefined ? { pricePerYardRp: priceMeta.pricePerYardRp } : {}),
    ...(priceMeta ? { priceLabel: priceMeta.priceLabel, priceStatusLabel: formatRollPriceStatusLabel(roll.priceStatus) } : {}),
    defectReason: sanitizeTraceText(roll.defectReason, tlCtx.includeFinancials),
    sjReturNumber: sj?.sjNumber,
    spk: spk ? buildSpkLinkItem(spk, model) : undefined,
    model: model ? { id: model.id, code: model.modelCode, name: model.modelName, target: { kind: 'model', id: model.id } } : undefined,
    previousSpks, canPrintQr: !archived,
    targetTab: 'gudang_kain', targetIntent: { subTab: isReturFlow ? 'retur_supplier' : 'stok_masuk' },
    actionLabel: 'Buka Gudang Kain', timeline: events, timelineHasFallback: hasFallback,
  };
}

export function resolveWarehouseTraceDetail(
  target: TraceTarget,
  params: ResolveWarehouseTraceParams,
): WarehouseTraceDetail | null {
  const now = params.now ?? new Date();
  const scope = buildTraceWarehouseScope(params);
  const tlCtx: TraceTimelineContext = {
    spkMap: new Map(params.spks.map((s) => [s.id, s])),
    modelMap: new Map(params.models.map((m) => [m.id, m])),
    sjReturs: params.suratJalanReturs ?? [],
    transfers: params.warehouseTransfers ?? [],
    outboundLogs: params.outboundLogs ?? [],
    customerReturns: params.customerReturns ?? [],
    scope,
    includeFinancials: Boolean(params.includeFinancials),
  };
  switch (target.kind) {
    case 'motif': return resolveMotifTrace(target.id, params, tlCtx, now);
    case 'roll': return resolveRollTrace(target.id, params, tlCtx, now);
    case 'fg_batch': return resolveFgBatchTrace(target, params, tlCtx, now);
    case 'aksesoris': {
      const detail = resolveAccessoryTrace(target.id, params, tlCtx, now);
      if (!detail) return null;
      const supplier = params.inventoryItems.find((i) => i.id === target.id)?.supplierName?.trim();
      return supplier ? { ...detail, supplierSummary: supplier } : detail;
    }
    case 'model': return resolveModelTrace(target.id, params, tlCtx, now);
  }
}

export function resolveQrToTraceTarget(
  rawCode: string,
  params: ResolveWarehouseTraceParams,
): TraceTarget | null {
  const clean = normalizeQrPayload(rawCode);
  if (!clean) return null;
  const stripped = stripTraceQrPrefix(clean);
  const scope = buildTraceWarehouseScope(params);
  const unit = (params.fgUnits ?? []).find((u) => matchesTraceQr(u.unitQr, clean, stripped));
  if (unit) {
    const parent = params.fgBatches.find((b) => b.id === unit.batchId);
    return parent && scope.isBatchAllowed(parent)
      ? { kind: 'fg_batch', id: unit.batchId, highlightUnitQr: unit.unitQr }
      : null;
  }
  const roll = params.fabricRolls.find((r) => matchesTraceQr(r.qrCode, clean, stripped));
  if (roll) return scope.isRollAllowed(roll) ? { kind: 'roll', id: roll.id } : null;
  const batch = params.fgBatches.find((b) => matchesTraceQr(b.batchQr, clean, stripped));
  if (batch) return scope.isBatchAllowed(batch) ? { kind: 'fg_batch', id: batch.id } : null;
  const motif = params.fabricMotifs.find((m) => matchesTraceQr(m.motifCode, clean, stripped));
  if (motif) {
    const candidate: TraceTarget = { kind: 'motif', id: motif.id };
    return resolveWarehouseTraceDetail(candidate, params) ? candidate : null;
  }
  const inv = params.inventoryItems.find((i) => matchesTraceQr(i.skuCode, clean, stripped));
  if (inv) {
    const whMeta = resolveAccessoryWarehouseMeta({
      inv, rack: resolveInventoryRackLocation(inv),
      warehouses: scope.pool, fallbackWarehouseIds: scope.fallbackWarehouseIds,
    });
    return scope.hasAnyAllowed(whMeta.warehouseIds) ? { kind: 'aksesoris', id: inv.id } : null;
  }
  const model = params.models.find((m) => matchesTraceQr(m.modelCode, clean, stripped));
  if (model) {
    const candidate: TraceTarget = { kind: 'model', id: model.id };
    return resolveWarehouseTraceDetail(candidate, params) ? candidate : null;
  }
  return null;
}
