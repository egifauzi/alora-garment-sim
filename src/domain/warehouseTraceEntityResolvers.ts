import type { PreviewSwatchItem } from '../components/shared/SwatchPreviewModal';
import {
  normalizeInventoryStockByWarehouse, resolveDefaultWarehouseId, resolveEntityWarehouseId,
} from '../data/seedWarehouses';
import type { InventoryItem } from '../types';
import { formatQty, formatRp, normalizeQrPayload } from '../utils/formatters';
import { formatGarmentSizeDisplay } from '../utils/sizeBreakdownFormatters';
import { resolveActualFgBatchLocation } from './actualLocationResolver';
import { computeFabricAgeDays } from './fabricAgingHelper';
import {
  collectUniqueSuppliers, formatAgeBadgeLabel, resolveAccessoryWarehouseMeta,
  resolveAgingTierFromDays, resolveFgWarehouseMeta, resolveInventoryRackLocation,
  resolveModelWarehouseMeta,
} from './warehouseDirectoryHelpers';
import {
  ACCESSORY_CATEGORY_LABELS, DEFAULT_SUPPLIER_PLACEHOLDER, DIRECTORY_STATUS_LABELS,
} from './warehouseDirectoryTypes';
import {
  buildOriginRollItems, buildSpkAccessoryItems, buildSpkLinkItem,
  formatClosureSummary, formatWibStamp, getFgStatusTone, getFgUnitStatusMeta,
  getStockStatusTone, sanitizeTraceText, stripTraceQrPrefix,
} from './warehouseTraceLinks';
import {
  buildAccessoryTimeline, buildFgBatchTimeline, buildModelTimeline,
  type TraceTimelineContext,
} from './warehouseTraceTimeline';
import type {
  AccessoryTraceDetail, FgBatchTraceDetail, ModelTraceDetail,
  ResolveWarehouseTraceParams, TraceFgUnitItem, TraceLinkedMotifItem,
  TraceOutboundSummaryItem, TraceReadyBatchItem, TraceSpkLinkItem, TraceTarget,
} from './warehouseTraceTypes';

export function matchesTraceQr(candidate: string | undefined, clean: string, stripped: string): boolean {
  if (!candidate) return false;
  const norm = normalizeQrPayload(candidate);
  if (!norm) return false;
  return norm === clean || norm === stripped || stripTraceQrPrefix(norm) === stripped;
}

export function resolveFgBatchTrace(
  target: TraceTarget,
  params: ResolveWarehouseTraceParams,
  tlCtx: TraceTimelineContext,
  now: Date | string,
): FgBatchTraceDetail | null {
  const batch = params.fgBatches.find((b) => b.id === target.id);
  if (!batch || !tlCtx.scope.isBatchAllowed(batch)) return null;
  const typeMap = new Map(params.fabricTypes.map((t) => [t.id, t]));
  const motifMap = new Map(params.fabricMotifs.map((m) => [m.id, m]));
  const invMap = new Map(params.inventoryItems.map((i) => [i.id, i]));
  const sm = params.spkMotifs.find((s) => s.id === batch.spkMotifId);
  const spk = tlCtx.spkMap.get(batch.spkId);
  const model = spk ? tlCtx.modelMap.get(spk.modelId) : undefined;
  const motif = sm ? motifMap.get(sm.motifId) : undefined;
  const batchUnits = (params.fgUnits ?? []).filter((u) => u.batchId === batch.id);
  const pendingUnits = batchUnits.filter((u) => u.status === 'pending_scan_in').length;
  const isArchived = batch.inStockPcs <= 0 && batch.status !== 'pending_scan_in' && pendingUnits <= 0;
  const isPendingOnly = batch.status === 'pending_scan_in' || (batch.inStockPcs <= 0 && pendingUnits > 0);
  const fgLoc = resolveActualFgBatchLocation(batch, pendingUnits);
  const gradeLabel = batch.grade === 'B' ? 'Grade B (Obral)' : 'Grade A';
  const sizeLabel = formatGarmentSizeDisplay(batch.sizeLabel);
  const statusLabel = isArchived
    ? DIRECTORY_STATUS_LABELS.shipped
    : isPendingOnly
      ? DIRECTORY_STATUS_LABELS.pendingScanIn
      : batch.status === 'in_transit_warehouse' ? 'Transit Antar Gudang' : DIRECTORY_STATUS_LABELS.safe;

  const allowedSpkRolls = params.fabricRolls.filter((r) => r.spkId === batch.spkId && tlCtx.scope.isRollAllowed(r));
  const matchRolls = sm ? allowedSpkRolls.filter((r) => r.motifId === sm.motifId) : [];
  const { suppliers, supplierSummary } = collectUniqueSuppliers(
    (matchRolls.length > 0 ? matchRolls : allowedSpkRolls).map((r) => r.supplierName),
  );
  const ageDays = isArchived ? null : computeFabricAgeDays(batch.scannedInAt ?? batch.createdAt, now);
  const ageMeta = resolveAgingTierFromDays(ageDays ?? 0, ageDays !== null);
  const hlClean = target.highlightUnitQr ? normalizeQrPayload(target.highlightUnitQr) : '';
  const hlStripped = hlClean ? stripTraceQrPrefix(hlClean) : '';
  const units: TraceFgUnitItem[] = batch.trackingMode === 'per_pcs'
    ? batchUnits.map((u) => {
        const st = getFgUnitStatusMeta(u.status);
        return {
          id: u.id, unitQr: u.unitQr, sizeLabel: formatGarmentSizeDisplay(u.sizeLabel),
          status: u.status, statusLabel: st.label, statusTone: st.tone,
          isHighlighted: Boolean(hlClean && matchesTraceQr(u.unitQr, hlClean, hlStripped)),
          scannedInAtWib: u.scannedInAt ? formatWibStamp(u.scannedInAt).dateTimeWib : undefined,
          shippedAtWib: u.shippedAt ? formatWibStamp(u.shippedAt).dateTimeWib : undefined,
        };
      })
    : [];
  const outboundSummaries: TraceOutboundSummaryItem[] = (params.outboundLogs ?? [])
    .filter((l) => l.batchId === batch.id && (!l.warehouseId || tlCtx.scope.hasAnyAllowed([l.warehouseId])))
    .map((l) => ({
      id: l.id,
      destination: sanitizeTraceText(l.destination, tlCtx.includeFinancials) ?? 'Tujuan',
      qtyPcs: l.qtyPcs, qtyLabel: formatQty(l.qtyPcs, 'Pcs'),
      shippedAt: l.shippedAt, shippedAtWib: formatWibStamp(l.shippedAt).dateTimeWib,
      unitCount: l.unitQrs.length,
    }));
  const whMeta = resolveFgWarehouseMeta({
    batch, baseRackSummary: fgLoc.currentLocation,
    warehouses: tlCtx.scope.showWh ? tlCtx.scope.pool : undefined,
  });
  const allowedTxs = (params.inventoryTransactions ?? []).filter(tlCtx.scope.isInvTxAllowed);
  const { events, hasFallback } = buildFgBatchTimeline(batch, tlCtx);
  const modelName = model?.modelName ?? spk?.spkCode ?? batch.batchQr;
  const motifName = motif?.motifName ?? batch.spkMotifId;
  const swatches: PreviewSwatchItem[] = [
    ...(model?.samplePhotoUrl ? [{ src: model.samplePhotoUrl, code: model.modelCode, name: model.modelName }] : []),
    ...(motif?.photoUrl ? [{ src: motif.photoUrl, code: motif.motifCode, name: motif.motifName, colorVariant: motif.colorVariant }] : []),
  ];

  return {
    kind: 'fg_batch', id: batch.id,
    target: { kind: 'fg_batch', id: batch.id, highlightUnitQr: target.highlightUnitQr },
    batchId: batch.id, batchQr: batch.batchQr, code: batch.batchQr, name: modelName,
    subtitle: `${motifName}${motif?.colorVariant ? ` (${motif.colorVariant})` : ''} • ${gradeLabel} • ${batch.sizeLabel === 'ALL' || batch.sizeLabel === 'MIX' ? sizeLabel : `Size ${sizeLabel}`}`,
    categoryLabel: 'Barang Jadi',
    photoUrl: model?.samplePhotoUrl || motif?.photoUrl || undefined,
    secondaryPhotoUrl: motif?.photoUrl || undefined,
    colorHint: motif?.colorVariant ?? model?.category, swatches,
    statusLabel, statusTone: getFgStatusTone(batch.status, isArchived, isPendingOnly), isArchived,
    aging: {
      agingDays: ageDays, agingTier: ageMeta.tier,
      agingLabel: ageDays !== null ? formatAgeBadgeLabel(ageDays, ageMeta.statusLabel) : undefined,
      agingHighlighted: ageMeta.isHighlighted,
    },
    warehouseSummary: tlCtx.scope.showWh ? whMeta.warehouseSummary : undefined,
    modelName, modelTarget: model ? { kind: 'model', id: model.id } : undefined,
    motifName, colorVariant: motif?.colorVariant,
    fabricTypeName: motif ? typeMap.get(motif.fabricTypeId)?.name : undefined,
    motifTarget: motif ? { kind: 'motif', id: motif.id } : undefined,
    grade: batch.grade, gradeLabel, sizeLabel, trackingMode: batch.trackingMode,
    trackingModeLabel: batch.trackingMode === 'per_pcs' ? 'Per Pcs (Polybag)' : 'Per Batch / Seri',
    currentLocation: fgLoc.currentLocation, locationHistoryLabel: fgLoc.historyLabel,
    initialPcs: batch.initialPcs, inStockPcs: batch.inStockPcs,
    shippedPcs: batch.shippedPcs, pendingUnits, suppliers, supplierSummary, units,
    spk: spk ? buildSpkLinkItem(spk, model) : undefined,
    model: model ? { id: model.id, code: model.modelCode, name: model.modelName, target: { kind: 'model', id: model.id } } : undefined,
    motif: motif ? { id: motif.id, code: motif.motifCode, name: motif.motifName, target: { kind: 'motif', id: motif.id } } : undefined,
    originRolls: buildOriginRollItems(allowedSpkRolls, sm?.motifId, motifMap),
    spkAccessories: buildSpkAccessoryItems(batch.spkId, allowedTxs, invMap),
    outboundSummaries, highlightUnitQr: target.highlightUnitQr, canPrintQr: !isArchived,
    targetTab: 'gudang_jadi', targetIntent: { subTab: isPendingOnly ? 'scan_masuk_uap' : 'stok_ready' },
    actionLabel: 'Buka Gudang Jadi', timeline: events, timelineHasFallback: hasFallback,
  };
}

export function resolveAccessoryTrace(
  id: string,
  params: ResolveWarehouseTraceParams,
  tlCtx: TraceTimelineContext,
  now: Date | string,
): AccessoryTraceDetail | null {
  const rawInv = params.inventoryItems.find((i) => i.id === id);
  if (!rawInv) return null;
  let inv: InventoryItem = rawInv;
  if (tlCtx.scope.allowedSet !== null) {
    const defaultWhId = resolveDefaultWarehouseId(tlCtx.scope.pool);
    const rawMap = normalizeInventoryStockByWarehouse(rawInv, defaultWhId);
    const scopedMap: Record<string, number> = {};
    let scopedStock = 0;
    let hasKey = Object.keys(rawInv.stockByWarehouse ?? {}).some((k) =>
      tlCtx.scope.allowedSet!.has(resolveEntityWarehouseId(k, tlCtx.scope.pool)),
    );
    for (const [k, qty] of Object.entries(rawMap)) {
      const rk = resolveEntityWarehouseId(k, tlCtx.scope.pool);
      if (!tlCtx.scope.allowedSet.has(rk)) continue;
      scopedMap[rk] = (scopedMap[rk] ?? 0) + qty;
      scopedStock += Math.max(0, qty);
      hasKey = true;
    }
    if (!hasKey && rawInv.currentStock > 0) return null;
    inv = { ...rawInv, currentStock: scopedStock, stockByWarehouse: scopedMap, inTransitQty: Math.min(scopedStock, Math.max(0, rawInv.inTransitQty ?? 0)) };
  }
  const rack = resolveInventoryRackLocation(inv);
  const whMeta = resolveAccessoryWarehouseMeta({
    inv, rack, warehouses: tlCtx.scope.pool, fallbackWarehouseIds: tlCtx.scope.fallbackWarehouseIds,
  });
  if (tlCtx.scope.allowedSet && !tlCtx.scope.hasAnyAllowed(whMeta.warehouseIds)) return null;
  const txs = (params.inventoryTransactions ?? [])
    .filter((t) => t.itemId === inv.id && tlCtx.scope.isInvTxAllowed(t));
  const isZero = inv.currentStock <= 0;
  const isLow = isZero || inv.currentStock <= inv.minStock;
  const stockStatus = isZero ? 'habis' : isLow ? 'minimum' : 'aman';
  const statusLabel = isZero ? DIRECTORY_STATUS_LABELS.depleted : isLow ? DIRECTORY_STATUS_LABELS.low : DIRECTORY_STATUS_LABELS.safe;
  let latestInIso: string | undefined;
  let latestInMs = 0;
  for (const tx of txs) {
    if (tx.txType !== 'in') continue;
    const ms = formatWibStamp(tx.createdAt).atMs;
    if (ms >= latestInMs) { latestInMs = ms; latestInIso = tx.createdAt; }
  }
  const latestAnyIso = txs.map((t) => t.createdAt).sort().at(-1);
  const ageDays = isZero ? null : computeFabricAgeDays(latestInIso ?? latestAnyIso ?? inv.updatedAt, now);
  const ageMeta = resolveAgingTierFromDays(ageDays ?? 0, ageDays !== null);
  const netBySpk = new Map<string, number>();
  for (const tx of txs) {
    if (!tx.spkId) continue;
    if (tx.txType === 'out') netBySpk.set(tx.spkId, (netBySpk.get(tx.spkId) ?? 0) + tx.qty);
    else if (tx.txType === 'return_from_spk') netBySpk.set(tx.spkId, (netBySpk.get(tx.spkId) ?? 0) - tx.qty);
  }
  const linkedSpks: TraceSpkLinkItem[] = [];
  for (const [spkId, netQty] of netBySpk.entries()) {
    const spk = tlCtx.spkMap.get(spkId);
    if (spk) linkedSpks.push(buildSpkLinkItem(spk, tlCtx.modelMap.get(spk.modelId), { netQtyLabel: formatQty(netQty, inv.unit) }));
  }
  const { events, hasFallback } = buildAccessoryTimeline(inv, txs, tlCtx);
  const subCategoryLabel = ACCESSORY_CATEGORY_LABELS[inv.category];

  return {
    kind: 'aksesoris', id: inv.id, target: { kind: 'aksesoris', id: inv.id },
    skuCode: inv.skuCode, code: inv.skuCode, name: inv.name,
    subtitle: `${subCategoryLabel} • Satuan ${inv.unit}`, categoryLabel: 'Aksesoris & Part',
    photoUrl: inv.photoUrl || undefined, colorHint: subCategoryLabel,
    swatches: inv.photoUrl ? [{ src: inv.photoUrl, code: inv.skuCode, name: inv.name }] : [],
    statusLabel, statusTone: getStockStatusTone(stockStatus), isArchived: false,
    aging: {
      agingDays: ageDays, agingTier: ageMeta.tier,
      agingLabel: ageDays !== null ? formatAgeBadgeLabel(ageDays, ageMeta.statusLabel) : undefined,
      agingHighlighted: ageMeta.isHighlighted,
    },
    warehouseSummary: tlCtx.scope.showWh ? whMeta.warehouseSummary : undefined,
    subCategory: inv.category, subCategoryLabel, stockStatus, rackLocation: rack,
    currentStock: inv.currentStock, unit: inv.unit, minStock: inv.minStock,
    inTransitQty: Math.min(Math.max(0, inv.currentStock), Math.max(0, inv.inTransitQty ?? 0)),
    supplierSummary: DEFAULT_SUPPLIER_PLACEHOLDER,
    ...(tlCtx.includeFinancials ? { unitPriceRp: inv.unitPriceRp, priceLabel: `${formatRp(inv.unitPriceRp)}/${inv.unit}` } : {}),
    linkedSpks, canPrintQr: false,
    targetTab: 'aksesoris_sparepart', targetIntent: { subTab: 'daftar_barang' },
    actionLabel: 'Buka Aksesoris', timeline: events, timelineHasFallback: hasFallback,
  };
}

export function resolveModelTrace(
  id: string,
  params: ResolveWarehouseTraceParams,
  tlCtx: TraceTimelineContext,
  now: Date | string,
): ModelTraceDetail | null {
  const model = tlCtx.modelMap.get(id);
  if (!model) return null;
  const typeMap = new Map(params.fabricTypes.map((t) => [t.id, t]));
  const motifMap = new Map(params.fabricMotifs.map((m) => [m.id, m]));
  const modelSpks = params.spks.filter((s) => s.modelId === model.id && s.status !== 'cancelled');
  const spkIdSet = new Set(modelSpks.map((s) => s.id));
  const allReadyFg = params.fgBatches.filter((b) => spkIdSet.has(b.spkId) && b.status === 'in_stock' && b.inStockPcs > 0);
  const readyFg = allReadyFg.filter(tlCtx.scope.isBatchAllowed);
  const whCheck = resolveModelWarehouseMeta({
    readyFgBatches: allReadyFg, baseRackSummary: '',
    warehouses: tlCtx.scope.pool, fallbackWarehouseIds: tlCtx.scope.fallbackWarehouseIds,
  });
  if (tlCtx.scope.allowedSet && readyFg.length === 0 && !tlCtx.scope.hasAnyAllowed(whCheck.warehouseIds)) return null;
  const activeSpkCount = modelSpks.filter((s) => s.status !== 'completed').length;
  const readyFgPcs = readyFg.reduce((s, b) => s + b.inStockPcs, 0);
  const locSet = new Set(readyFg.map((b) => b.rackLocation?.trim() ?? '').filter(Boolean));
  if (activeSpkCount > 0 && locSet.size === 0) locSet.add('Ruang Produksi');
  const activeLocations = Array.from(locSet);
  const modelRolls = params.fabricRolls.filter((r) => r.spkId && spkIdSet.has(r.spkId) && tlCtx.scope.isRollAllowed(r));
  const { suppliers, supplierSummary } = collectUniqueSuppliers(modelRolls.map((r) => r.supplierName));
  const linkedMotifs: TraceLinkedMotifItem[] = [];
  const seenMotif = new Set<string>();
  for (const sm of params.spkMotifs) {
    if (!spkIdSet.has(sm.spkId) || seenMotif.has(sm.motifId)) continue;
    const m = motifMap.get(sm.motifId);
    if (!m) continue;
    seenMotif.add(m.id);
    linkedMotifs.push({
      motifId: m.id, target: { kind: 'motif', id: m.id },
      code: m.motifCode, name: m.motifName, colorVariant: m.colorVariant,
      fabricTypeName: typeMap.get(m.fabricTypeId)?.name, photoUrl: m.photoUrl || undefined,
    });
  }
  const linkedSpks: TraceSpkLinkItem[] = modelSpks.map((spk) => {
    const cutPcs = params.spkMotifs.filter((sm) => sm.spkId === spk.id).reduce((s, sm) => s + sm.totalCutPcs, 0);
    return buildSpkLinkItem(spk, model, { cutPcs });
  });
  const readyBatches: TraceReadyBatchItem[] = readyFg.map((b) => ({
    batchId: b.id, target: { kind: 'fg_batch', id: b.id }, batchQr: b.batchQr,
    grade: b.grade, gradeLabel: b.grade === 'B' ? 'Grade B (Obral)' : 'Grade A',
    sizeLabel: formatGarmentSizeDisplay(b.sizeLabel), inStockPcs: b.inStockPcs,
    qtyLabel: formatQty(b.inStockPcs, 'Pcs'),
    rackLocation: b.rackLocation?.trim() || 'Gudang Jadi',
    statusLabel: DIRECTORY_STATUS_LABELS.safe, statusTone: 'success',
  }));
  const ageDays = computeFabricAgeDays(model.createdAt, now);
  const { events, hasFallback } = buildModelTimeline(model, modelSpks, params.spkMotifs, tlCtx.includeFinancials);
  const whMeta = resolveModelWarehouseMeta({
    readyFgBatches: readyFg, baseRackSummary: activeLocations.join(', ') || 'Katalog Master',
    warehouses: tlCtx.scope.showWh ? tlCtx.scope.pool : undefined,
  });
  const swatches: PreviewSwatchItem[] = [
    ...(model.samplePhotoUrl ? [{ src: model.samplePhotoUrl, code: model.modelCode, name: model.modelName }] : []),
    ...linkedMotifs.filter((m) => m.photoUrl).map((m) => ({ src: m.photoUrl, code: m.code, name: m.name, colorVariant: m.colorVariant })),
  ];

  return {
    kind: 'model', id: model.id, target: { kind: 'model', id: model.id },
    modelCode: model.modelCode, modelName: model.modelName,
    code: model.modelCode, name: model.modelName,
    subtitle: `${model.category} • ${activeSpkCount} SPK Aktif`, categoryLabel: 'Model',
    photoUrl: model.samplePhotoUrl || linkedMotifs[0]?.photoUrl || undefined,
    colorHint: model.category, swatches,
    statusLabel: DIRECTORY_STATUS_LABELS.safe, statusTone: 'navy', isArchived: false,
    aging: { agingDays: ageDays, agingTier: 'normal', agingLabel: `Umur: ${ageDays} hari`, agingHighlighted: false },
    warehouseSummary: tlCtx.scope.showWh ? whMeta.warehouseSummary : undefined,
    category: model.category, closureType: model.closureType, titikKancing: model.titikKancing,
    closureSummary: formatClosureSummary(model.closureType, model.titikKancing),
    activeLocations, readyFgPcs, activeSpkCount, suppliers, supplierSummary,
    linkedSpks, linkedMotifs, readyBatches, canPrintQr: false,
    targetTab: 'perencanaan_spk', targetIntent: { subTab: 'katalog_model' },
    actionLabel: 'Buka Katalog Model', timeline: events, timelineHasFallback: hasFallback,
  };
}
