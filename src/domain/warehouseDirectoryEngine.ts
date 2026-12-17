import { buildModelMotifSwatchStack, buildSpkMotifSwatchStack, type EntitySecondarySwatch } from '../components/shared';
import type { PreviewEntityKind, PreviewFactItem, PreviewSwatchItem } from '../components/shared/SwatchPreviewModal';
import { resolveActualFabricRollLocation, resolveActualFgBatchLocation } from './actualLocationResolver';
import type {
  FabricMotif, FabricRoll, FabricType, FinishedGoodsBatch, FinishedGoodsUnit,
  InventoryItem, MasterModel, NavIntent, NavTabId, ProductionSpk,
  RemnantPermakStock, SpkMotifItem, WarehouseSite,
} from '../types';
import { formatQty } from '../utils/formatters';
import {
  resolveAccessoryWarehouseMeta, resolveFgWarehouseMeta,
  resolveKainWarehouseMeta, resolveModelWarehouseMeta,
} from './warehouseDirectoryHelpers';

export type DirectoryCategory = 'all' | 'kain' | 'barang_jadi' | 'aksesoris' | 'model';
export type DirectoryStockStatus = 'all' | 'aman' | 'minimum';

export interface WarehouseDirectoryItem {
  id: string;
  category: Exclude<DirectoryCategory, 'all'>;
  categoryLabel: string;
  code: string;
  name: string;
  subtitle: string;
  qtyLabel: string;
  minLabel: string;
  rackLocations: string[];
  rackSummary: string;
  warehouseIds: string[];
  warehouseSummary?: string;
  isLowStock: boolean;
  statusLabel: string;
  photoUrl?: string;
  secondaryPhotoUrl?: string;
  motifStack: EntitySecondarySwatch[];
  colorHint?: string;
  previewKind: PreviewEntityKind;
  previewFacts: PreviewFactItem[];
  swatches: PreviewSwatchItem[];
  targetTab: NavTabId;
  targetIntent?: NavIntent;
  actionLabel: string;
  searchText: string;
}

export interface BuildWarehouseDirectoryParams {
  fabricTypes: readonly FabricType[];
  fabricMotifs: readonly FabricMotif[];
  fabricRolls: readonly FabricRoll[];
  remnantPermakStocks: readonly RemnantPermakStock[];
  fgBatches: readonly FinishedGoodsBatch[];
  fgUnits?: readonly FinishedGoodsUnit[];
  inventoryItems: readonly InventoryItem[];
  models: readonly MasterModel[];
  spks: readonly ProductionSpk[];
  spkMotifs: readonly SpkMotifItem[];
  warehouses?: readonly WarehouseSite[];
  includeWarehouseMeta?: boolean;
}

export function resolveInventoryRackLocation(item: Pick<InventoryItem, 'category' | 'rackLocation'>): string {
  const custom = item.rackLocation?.trim();
  if (custom) return custom;
  if (item.category === 'sparepart') return 'BP-PRT';
  if (item.category === 'kemasan') return 'BP-KMS';
  return 'BP-ACC';
}

export function buildWarehouseDirectoryItems(params: BuildWarehouseDirectoryParams): WarehouseDirectoryItem[] {
  const {
    fabricTypes, fabricMotifs, fabricRolls, remnantPermakStocks, fgBatches,
    fgUnits = [], inventoryItems, models, spks, spkMotifs, warehouses, includeWarehouseMeta,
  } = params;
  const showWh = includeWarehouseMeta ?? Boolean(warehouses && warehouses.length > 0);

  const typeMap = new Map(fabricTypes.map((t) => [t.id, t]));
  const motifMap = new Map(fabricMotifs.map((m) => [m.id, m]));
  const modelMap = new Map(models.map((m) => [m.id, m]));
  const spkMap = new Map(spks.map((s) => [s.id, s]));
  const spkMotifMap = new Map(spkMotifs.map((sm) => [sm.id, sm]));

  const permakByMotif = new Map<string, number>();
  for (const reserve of remnantPermakStocks) {
    permakByMotif.set(reserve.motifId, (permakByMotif.get(reserve.motifId) ?? 0) + reserve.balanceMeters);
  }

  const items: WarehouseDirectoryItem[] = [];

  for (const motif of fabricMotifs) {
    if (motif.isActive === false) continue;
    const fType = typeMap.get(motif.fabricTypeId);
    const motifRolls = fabricRolls.filter((r) => r.motifId === motif.id);
    const activeRolls = motifRolls.filter(
      (r) => r.status === 'in_stock' || r.status === 'pending_scan_in',
    );
    const inTransitRolls = motifRolls.filter((r) => r.status === 'in_transit_warehouse');
    const cuttingRolls = motifRolls.filter((r) => r.status === 'issued_to_cutting');
    const floorHoldRolls = motifRolls.filter(
      (r) => r.status === 'menunggu_kembali_rak' || r.status === 'ditahan_meja_gelar',
    );
    const pickupReturRolls = motifRolls.filter((r) => r.status === 'menunggu_terima_retur');
    const returRackRolls = motifRolls.filter((r) => r.status === 'karantina_retur');
    const supplierReturnRolls = motifRolls.filter((r) => r.status === 'dikirim_ke_supplier');
    const consumedRolls = motifRolls.filter((r) => r.status === 'consumed_in_spk');

    const rackYards = activeRolls.reduce((sum, r) => sum + r.yardInitial, 0);
    const inTransitYards = inTransitRolls.reduce((sum, r) => sum + r.yardInitial, 0);
    const totalYards = rackYards + inTransitYards;
    const permakMeters = permakByMotif.get(motif.id) ?? 0;
    const isLowStock = totalYards < motif.minStockYards;

    const rackSet = new Set(
      activeRolls.map((r) => resolveActualFabricRollLocation(r).currentLocation).filter(Boolean),
    );
    const extraZones: string[] = [];
    if (inTransitRolls.length > 0) { rackSet.add('Transit Antar Gudang'); extraZones.push('Transit Antar Gudang'); }
    if (cuttingRolls.length > 0) { rackSet.add('Di Meja Cutting'); extraZones.push('Di Meja Cutting'); }
    if (floorHoldRolls.length > 0 || pickupReturRolls.length > 0 || permakMeters > 0) { rackSet.add('Ruang Produksi'); extraZones.push('Ruang Produksi'); }
    if (returRackRolls.length > 0) { rackSet.add('Rak Retur'); extraZones.push('Rak Retur'); }
    if (supplierReturnRolls.length > 0) { rackSet.add('Dikirim ke Supplier'); extraZones.push('Dikirim ke Supplier'); }
    if (rackSet.size === 0 && consumedRolls.length > 0) rackSet.add('Terpakai SPK');

    const rackLocations = Array.from(rackSet);
    const baseRackSummary = rackLocations.length > 0 ? rackLocations.join(', ') : 'Stok Rak Kosong';
    const whMeta = resolveKainWarehouseMeta({
      activeRolls, inTransitRolls, trackedRolls: [...cuttingRolls, ...floorHoldRolls, ...pickupReturRolls, ...returRackRolls],
      extraZones, baseRackSummary, warehouses,
    });
    const qtyParts = [`${activeRolls.length} Roll (${formatQty(rackYards, 'yd')})`];
    if (inTransitRolls.length > 0) {
      qtyParts.push(`Transit ${inTransitRolls.length} Roll (${formatQty(inTransitYards, 'yd')})`);
    }
    if (cuttingRolls.length > 0) qtyParts.push(`Cutting ${cuttingRolls.length} Roll`);
    if (floorHoldRolls.length > 0) qtyParts.push(`Produksi ${floorHoldRolls.length} Roll`);
    if (pickupReturRolls.length > 0) qtyParts.push(`Tunggu Jemput Retur ${pickupReturRolls.length} Roll`);
    if (returRackRolls.length > 0) qtyParts.push(`Rak Retur ${returRackRolls.length} Roll`);
    if (supplierReturnRolls.length > 0) qtyParts.push(`Retur ${supplierReturnRolls.length} Roll`);
    if (permakMeters > 0) qtyParts.push(`Permak ${formatQty(permakMeters, 'm')}`);

    items.push({
      id: `dir-kain-${motif.id}`,
      category: 'kain',
      categoryLabel: 'Kain & Motif',
      code: motif.motifCode,
      name: motif.motifName,
      subtitle: `${fType?.name ?? 'Kain'} • ${motif.colorVariant}`,
      qtyLabel: qtyParts.join(' • '),
      minLabel: `Min ${formatQty(motif.minStockYards, 'yd')}`,
      rackLocations,
      rackSummary: whMeta.rackSummary,
      warehouseIds: whMeta.warehouseIds,
      warehouseSummary: showWh ? whMeta.warehouseSummary : undefined,
      isLowStock,
      statusLabel: isLowStock ? 'Stok Minimum' : 'Persediaan Aman',
      photoUrl: motif.photoUrl || undefined,
      motifStack: [],
      colorHint: motif.colorVariant,
      previewKind: 'motif',
      previewFacts: [
        { label: 'Stok & Posisi Roll', value: qtyParts.join(' • ') },
        { label: 'Batas Minimum', value: `${formatQty(motif.minStockYards, 'yd')} (${isLowStock ? 'Stok Minimum' : 'Persediaan Aman'})` },
        ...(showWh ? [{ label: 'Lokasi Gudang', value: whMeta.warehouseSummary }] : []),
        { label: 'Lokasi Aktual', value: whMeta.rackSummary },
        ...(permakMeters > 0 ? [{ label: 'Cadangan Permak', value: formatQty(permakMeters, 'm') }] : []),
      ],
      swatches: [],
      targetTab: 'gudang_kain',
      targetIntent: { subTab: 'stok_masuk' },
      actionLabel: 'Buka Gudang Kain',
      searchText: ['kain motif', motif.motifCode, motif.motifName, motif.colorVariant, fType?.name ?? '', whMeta.rackSummary, ...whMeta.searchTokens, ...motifRolls.map((r) => `${r.qrCode} ${r.rackLocation}`)].join(' ').toLowerCase(),
    });
  }

  const pendingUnitsByBatch = new Map<string, number>();
  for (const unit of fgUnits) {
    if (unit.status === 'pending_scan_in') {
      pendingUnitsByBatch.set(unit.batchId, (pendingUnitsByBatch.get(unit.batchId) ?? 0) + 1);
    }
  }

  for (const batch of fgBatches) {
    const pendingUnits = pendingUnitsByBatch.get(batch.id) ?? 0;
    if (batch.inStockPcs <= 0 && batch.status !== 'pending_scan_in' && pendingUnits <= 0) continue;
    const spk = spkMap.get(batch.spkId);
    const model = spk ? modelMap.get(spk.modelId) : undefined;
    const sm = spkMotifMap.get(batch.spkMotifId);
    const motif = sm ? motifMap.get(sm.motifId) : undefined;
    const fgLoc = resolveActualFgBatchLocation(batch, pendingUnits);
    const baseRackSummary = fgLoc.historyLabel
      ? `${fgLoc.currentLocation} (${fgLoc.historyLabel})`
      : fgLoc.currentLocation;
    const whMeta = resolveFgWarehouseMeta({ batch, baseRackSummary, warehouses });
    const rackLocations = fgLoc.historyLabel && batch.rackLocation
      ? Array.from(new Set([fgLoc.currentLocation, pendingUnits > 0 ? 'Transit QC' : batch.rackLocation]))
      : [fgLoc.currentLocation];
    const isPending = batch.status === 'pending_scan_in';
    const qtyDisplay = isPending ? batch.initialPcs : batch.inStockPcs;
    const gradeLabel = batch.grade === 'B' ? 'Grade B (Obral)' : 'Grade A';

    const fgMotifStack = buildSpkMotifSwatchStack({ spkId: batch.spkId, spkMotifs, fabricMotifs, activeSpkMotifId: batch.spkMotifId });
    const spkPreviewSwatches: PreviewSwatchItem[] = fgMotifStack.map((sw, idx) => ({
      src: sw.src,
      code: sw.fallbackCode,
      name: sw.alt,
      colorVariant: sw.colorHint,
      meta: idx === 0 ? `${formatQty(qtyDisplay, 'Pcs')} • ${gradeLabel} • Lokasi ${whMeta.rackSummary}` : `Motif SPK ${spk?.spkCode ?? ''}`.trim(),
    }));

    items.push({
      id: `dir-fg-${batch.id}`,
      category: 'barang_jadi',
      categoryLabel: 'Barang Jadi',
      code: batch.batchQr,
      name: model?.modelName ?? spk?.spkCode ?? batch.batchQr,
      subtitle: `${motif ? `${motif.motifName} (${motif.colorVariant})` : batch.spkMotifId} • ${gradeLabel} • Size ${batch.sizeLabel}`,
      qtyLabel: `${formatQty(qtyDisplay, 'Pcs')}${isPending ? ' (Antre Scan Masuk)' : ''}`,
      minLabel: spk?.spkCode ?? 'Seri Barang Jadi',
      rackLocations,
      rackSummary: whMeta.rackSummary,
      warehouseIds: whMeta.warehouseIds,
      warehouseSummary: whMeta.warehouseSummary,
      isLowStock: false,
      statusLabel: isPending ? 'Antre Scan Masuk' : 'Persediaan Aman',
      photoUrl: model?.samplePhotoUrl || motif?.photoUrl || undefined,
      secondaryPhotoUrl: motif?.photoUrl || undefined,
      motifStack: fgMotifStack,
      colorHint: motif?.colorVariant ?? model?.category,
      previewKind: 'barang_jadi',
      previewFacts: [
        { label: 'Jumlah Fisik', value: `${formatQty(qtyDisplay, 'Pcs')} (${gradeLabel} • Size ${batch.sizeLabel})` },
        ...(showWh ? [{ label: 'Lokasi Gudang', value: whMeta.warehouseSummary }] : []),
        { label: 'Lokasi Aktual', value: whMeta.rackSummary },
      ],
      swatches: spkPreviewSwatches,
      targetTab: 'gudang_jadi',
      targetIntent: { subTab: isPending ? 'scan_masuk_uap' : 'stok_ready' },
      actionLabel: 'Buka Gudang Jadi',
      searchText: ['barang jadi fg', batch.batchQr, spk?.spkCode ?? '', model?.modelCode ?? '', model?.modelName ?? '', motif?.motifCode ?? '', motif?.motifName ?? '', motif?.colorVariant ?? '', gradeLabel, batch.sizeLabel, whMeta.rackSummary, ...whMeta.searchTokens].join(' ').toLowerCase(),
    });
  }

  for (const inv of inventoryItems) {
    const rack = resolveInventoryRackLocation(inv);
    const whMeta = resolveAccessoryWarehouseMeta({ inv, rack, warehouses });
    const isLowStock = inv.currentStock <= inv.minStock;
    const catName = inv.category === 'sparepart' ? 'Sparepart' : inv.category === 'kemasan' ? 'Kemasan' : 'Aksesoris';

    items.push({
      id: `dir-acc-${inv.id}`,
      category: 'aksesoris',
      categoryLabel: 'Aksesoris & Part',
      code: inv.skuCode,
      name: inv.name,
      subtitle: `${catName} • Satuan ${inv.unit}`,
      qtyLabel: formatQty(inv.currentStock, inv.unit),
      minLabel: `Min ${formatQty(inv.minStock, inv.unit)}`,
      rackLocations: [rack],
      rackSummary: whMeta.rackSummary,
      warehouseIds: whMeta.warehouseIds,
      warehouseSummary: showWh ? whMeta.warehouseSummary : undefined,
      isLowStock,
      statusLabel: isLowStock ? 'Stok Minimum' : 'Persediaan Aman',
      photoUrl: inv.photoUrl || undefined,
      motifStack: [],
      colorHint: catName,
      previewKind: 'aksesoris',
      previewFacts: [
        { label: 'Stok Tersedia', value: formatQty(inv.currentStock, inv.unit) },
        { label: 'Batas Minimum', value: `${formatQty(inv.minStock, inv.unit)} (${isLowStock ? 'Stok Minimum' : 'Persediaan Aman'})` },
        ...(showWh ? [{ label: 'Lokasi Gudang', value: whMeta.warehouseSummary }] : []),
        { label: 'Lokasi Penyimpanan', value: whMeta.rackSummary },
      ],
      swatches: [],
      targetTab: 'aksesoris_sparepart',
      targetIntent: { subTab: 'daftar_barang' },
      actionLabel: 'Buka Aksesoris',
      searchText: ['aksesoris sparepart kemasan', catName, inv.skuCode, inv.name, inv.unit, rack, whMeta.rackSummary, ...whMeta.searchTokens].join(' ').toLowerCase(),
    });
  }

  for (const model of models) {
    if (!model.isActive) continue;
    const modelSpks = spks.filter((s) => s.modelId === model.id && s.status !== 'cancelled');
    const activeSpkCount = modelSpks.filter((s) => s.status !== 'completed').length;
    const spkIdSet = new Set(modelSpks.map((s) => s.id));
    const readyFgBatches = fgBatches.filter(
      (b) => spkIdSet.has(b.spkId) && b.status === 'in_stock' && b.inStockPcs > 0,
    );
    const readyPcs = readyFgBatches.reduce((sum, b) => sum + b.inStockPcs, 0);
    const rackSet = new Set(readyFgBatches.map((b) => b.rackLocation).filter(Boolean));
    if (activeSpkCount > 0 && rackSet.size === 0) rackSet.add('LANTAI-PRODUKSI');
    const rackLocations = Array.from(rackSet);
    const baseRackSummary = rackLocations.length > 0 ? rackLocations.join(', ') : 'Katalog Master';
    const whMeta = resolveModelWarehouseMeta({ readyFgBatches, baseRackSummary, warehouses });

    const linkedMotifIds = Array.from(new Set(spkMotifs.filter((sm) => spkIdSet.has(sm.spkId)).map((sm) => sm.motifId)));
    const swatches: PreviewSwatchItem[] = linkedMotifIds.map((mId) => {
      const m = motifMap.get(mId);
      return { src: m?.photoUrl || undefined, code: m?.motifCode ?? mId, name: m?.motifName ?? mId, colorVariant: m?.colorVariant };
    });
    const modelMotifStack = buildModelMotifSwatchStack({ modelId: model.id, spks, spkMotifs, fabricMotifs });

    items.push({
      id: `dir-mdl-${model.id}`,
      category: 'model',
      categoryLabel: 'Model',
      code: model.modelCode,
      name: model.modelName,
      subtitle: `${model.category} • ${activeSpkCount} SPK Aktif`,
      qtyLabel: readyPcs > 0 ? `${formatQty(readyPcs, 'Pcs')} Siap Jual` : `${activeSpkCount} SPK Berjalan`,
      minLabel: `${linkedMotifIds.length} Motif Terhubung`,
      rackLocations,
      rackSummary: whMeta.rackSummary,
      warehouseIds: whMeta.warehouseIds,
      warehouseSummary: whMeta.warehouseSummary,
      isLowStock: false,
      statusLabel: 'Persediaan Aman',
      photoUrl: model.samplePhotoUrl || swatches[0]?.src || undefined,
      motifStack: modelMotifStack,
      colorHint: model.category,
      previewKind: 'model',
      previewFacts: [
        { label: 'Status Produksi', value: `${activeSpkCount} SPK Aktif • ${readyPcs > 0 ? `${formatQty(readyPcs, 'Pcs')} Siap Jual` : '0 Pcs Siap Jual'}` },
        ...(showWh ? [{ label: 'Lokasi Gudang', value: whMeta.warehouseSummary }] : []),
        { label: 'Lokasi Aktual', value: whMeta.rackSummary },
      ],
      swatches,
      targetTab: 'perencanaan_spk',
      targetIntent: { subTab: 'katalog_model' },
      actionLabel: 'Buka Katalog Model',
      searchText: ['model katalog pakaian', model.modelCode, model.modelName, model.category, whMeta.rackSummary, ...whMeta.searchTokens, ...swatches.map((s) => `${s.code ?? ''} ${s.name} ${s.colorVariant ?? ''}`)].join(' ').toLowerCase(),
    });
  }

  return items;
}

export function filterWarehouseDirectoryItems(
  items: readonly WarehouseDirectoryItem[],
  params: {
    category: DirectoryCategory;
    stockStatus: DirectoryStockStatus;
    query: string;
    warehouseId?: string;
  },
): WarehouseDirectoryItem[] {
  const q = params.query.trim().toLowerCase();
  const whFilter = params.warehouseId?.trim();
  const applyWarehouse = Boolean(whFilter && whFilter.toLowerCase() !== 'all');
  return items.filter((item) => {
    if (params.category !== 'all' && item.category !== params.category) return false;
    if (params.stockStatus === 'minimum' && !item.isLowStock) return false;
    if (params.stockStatus === 'aman' && item.isLowStock) return false;
    if (applyWarehouse && !item.warehouseIds.includes(whFilter!)) return false;
    if (!q) return true;
    return item.searchText.includes(q);
  });
}
