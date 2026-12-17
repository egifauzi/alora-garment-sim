import type {
  BadgeTone,
  StagedScanValidation,
  ThermalLabelItem,
} from '../../components/shared';
import type {
  CustomerReturn,
  FabricMotif,
  FgBatchStatus,
  FgTrackingMode,
  FgUnitStatus,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  GarmentGrade,
  MasterModel,
  OutboundLog,
  ProductionSpk,
  SpkMotifItem,
  WarehouseSite,
} from '../../types';
import { resolveEntityWarehouseId, SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { resolveActualFgBatchLocation } from '../../domain/actualLocationResolver';
import { normalizeQrPayload } from '../../utils/formatters';
import { isKnownCatalogQr } from '../../utils/scanSoundClassifier';
import {
  formatMotifWithColor,
  formatThermalSizeLabel,
  joinThermalParts,
} from '../../utils/thermalLabelLayout';

export const FG_LIST_PAGE_STEP = 25;

export const FG_BATCH_STATUS_META: Record<
  FgBatchStatus,
  { label: string; tone: BadgeTone }
> = {
  pending_scan_in: { label: 'Menunggu Scan Masuk', tone: 'warning' },
  in_stock: { label: 'Siap Jual', tone: 'success' },
  depleted: { label: 'Habis Terkirim', tone: 'neutral' },
  in_transit_warehouse: { label: 'Transit Antar Gudang', tone: 'warning' },
};

export function resolveFgBatchDisplayStatus(
  batch: Pick<FinishedGoodsBatch, 'status' | 'trackingMode' | 'inStockPcs'>,
  pendingUnitCount = 0,
): { label: string; tone: BadgeTone } {
  if (batch.trackingMode === 'per_pcs' && pendingUnitCount > 0) {
    if (batch.inStockPcs > 0) {
      return { label: 'Siap Jual', tone: 'success' };
    }
    return { label: 'Menunggu Scan Masuk', tone: 'warning' };
  }
  return FG_BATCH_STATUS_META[batch.status];
}

export const FG_UNIT_STATUS_META: Record<
  FgUnitStatus,
  { label: string; tone: BadgeTone }
> = {
  pending_scan_in: { label: 'Menunggu Scan', tone: 'warning' },
  in_stock: { label: 'Siap Jual', tone: 'success' },
  shipped: { label: 'Terkirim', tone: 'neutral' },
  return_pending_qc: { label: 'Pemeriksaan Retur', tone: 'danger' },
};

export const OUTBOUND_CHANNELS = [
  'Shopee',
  'TikTok Shop',
  'Grosir/PO',
  'Agen/Reseller',
  'Live Sample',
] as const;

function resolveFgLabelWhCode(
  warehouseId: string | undefined,
  warehouseCodeOrSites?: string | readonly WarehouseSite[],
): string {
  if (typeof warehouseCodeOrSites === 'string') return warehouseCodeOrSites.trim();
  const pool =
    warehouseCodeOrSites && warehouseCodeOrSites.length > 0 ? warehouseCodeOrSites : SEED_WAREHOUSES;
  return pool.find((w) => w.id === resolveEntityWarehouseId(warehouseId, pool))?.code ?? '';
}

export function buildBatchThermalLabel(
  batch: FinishedGoodsBatch,
  spk?: ProductionSpk,
  model?: MasterModel,
  motif?: FabricMotif,
  warehouseCodeOrSites?: string | readonly WarehouseSite[],
): ThermalLabelItem {
  const modelPart = model?.modelName ?? spk?.spkCode ?? batch.spkId;
  const motifPart = motif ? formatMotifWithColor(motif.motifName, motif.colorVariant) : '';
  const isGradeB = batch.grade === 'B';
  const whCode = resolveFgLabelWhCode(batch.warehouseId, warehouseCodeOrSites);
  return {
    qrCode: batch.batchQr,
    title: motifPart ? `${modelPart} • ${motifPart}` : modelPart,
    subtitle: joinThermalParts(
      [
        spk?.spkCode,
        formatThermalSizeLabel(batch.sizeLabel, 'subtitle'),
        `Grade ${batch.grade}`,
        `${batch.initialPcs} Pcs`,
        batch.rackLocation,
      ],
      whCode,
    ),
    metaRight: `GRADE ${batch.grade}`,
    isFinishedGoods: !isGradeB,
    thermalHandling: isGradeB ? 'grade_b_direct' : 'steam_cooldown',
  };
}

export function buildUnitThermalLabel(
  unit: FinishedGoodsUnit,
  batch: FinishedGoodsBatch,
  spk?: ProductionSpk,
  model?: MasterModel,
  motif?: FabricMotif,
  warehouseCodeOrSites?: string | readonly WarehouseSite[],
): ThermalLabelItem {
  const modelPart = model?.modelName ?? spk?.spkCode ?? batch.spkId;
  const motifPart = motif ? formatMotifWithColor(motif.motifName, motif.colorVariant) : '';
  const isGradeB = batch.grade === 'B';
  const whCode = resolveFgLabelWhCode(batch.warehouseId, warehouseCodeOrSites);
  return {
    qrCode: unit.unitQr,
    title: motifPart ? `${modelPart} • ${motifPart}` : modelPart,
    subtitle: joinThermalParts(
      [
        spk?.spkCode,
        formatThermalSizeLabel(unit.sizeLabel, 'subtitle'),
        `Grade ${batch.grade}`,
        `Batch ${batch.batchQr}`,
        batch.rackLocation,
      ],
      whCode,
    ),
    metaRight: `${formatThermalSizeLabel(unit.sizeLabel, 'compact')} • GRD-${batch.grade}`,
    isFinishedGoods: !isGradeB,
    thermalHandling: isGradeB ? 'grade_b_direct' : 'steam_cooldown',
  };
}

export function validateFgScanInCode(
  scanTargetBatch: FinishedGoodsBatch | null,
  fgUnits: readonly FinishedGoodsUnit[],
  qrCode: string,
  knownCatalogQrs?: ReadonlySet<string>,
): StagedScanValidation {
  if (!scanTargetBatch) {
    return { valid: false, failureKind: 'error', errorMessage: 'Batch tujuan belum dipilih.' };
  }
  const clean = normalizeQrPayload(qrCode);
  if (scanTargetBatch.trackingMode === 'batch') {
    if (clean !== normalizeQrPayload(scanTargetBatch.batchQr)) {
      const isSwapped =
        fgUnits.some((u) => normalizeQrPayload(u.unitQr) === clean) ||
        isKnownCatalogQr(clean, knownCatalogQrs);
      return {
        valid: false,
        failureKind: isSwapped ? 'wrong_item' : 'invalid_qr',
        errorMessage: `Kode QR tidak cocok dengan Batch (${scanTargetBatch.batchQr}).`,
      };
    }
    return {
      valid: true,
      label: `Batch ${scanTargetBatch.batchQr} (${scanTargetBatch.initialPcs} Pcs)`,
    };
  }

  const unit = fgUnits.find(
    (u) => u.batchId === scanTargetBatch.id && normalizeQrPayload(u.unitQr) === clean,
  );
  if (!unit) {
    const isSwapped =
      fgUnits.some((u) => normalizeQrPayload(u.unitQr) === clean) ||
      isKnownCatalogQr(clean, knownCatalogQrs);
    return {
      valid: false,
      failureKind: isSwapped ? 'wrong_item' : 'invalid_qr',
      errorMessage: `QR polybag ${qrCode} bukan milik batch ${scanTargetBatch.batchQr}.`,
    };
  }
  if (unit.status !== 'pending_scan_in') {
    return {
      valid: false,
      failureKind: 'wrong_item',
      errorMessage: `Polybag ${qrCode} sudah di-scan sebelumnya.`,
    };
  }
  return {
    valid: true,
    label: `Polybag Ukuran ${unit.sizeLabel} (${scanTargetBatch.batchQr})`,
  };
}

export function filterFgBatches(params: {
  fgBatches: readonly FinishedGoodsBatch[];
  pendingUnitCountByBatch: ReadonlyMap<string, number>;
  viewMode: 'ready_stock' | 'scan_in';
  gradeFilter: GarmentGrade | 'ALL';
  modeFilter: FgTrackingMode | 'ALL';
  search: string;
  spkMap: ReadonlyMap<string, ProductionSpk>;
  modelMap: ReadonlyMap<string, MasterModel>;
  spkMotifMap: ReadonlyMap<string, SpkMotifItem>;
  motifMap: ReadonlyMap<string, FabricMotif>;
}): { modeScopedCount: number; filteredBatches: FinishedGoodsBatch[] } {
  const q = params.search.trim().toLowerCase();
  const modeScoped = [...params.fgBatches].reverse().filter((b) => {
    const hasPendingScan =
      b.trackingMode === 'batch'
        ? b.status === 'pending_scan_in'
        : (params.pendingUnitCountByBatch.get(b.id) ?? 0) > 0;
    return params.viewMode === 'scan_in' ? hasPendingScan : true;
  });

  const filteredBatches = modeScoped.filter((b) => {
    if (params.gradeFilter !== 'ALL' && b.grade !== params.gradeFilter) return false;
    if (params.modeFilter !== 'ALL' && b.trackingMode !== params.modeFilter) return false;
    if (!q) return true;
    const spk = params.spkMap.get(b.spkId);
    const mdl = spk ? params.modelMap.get(spk.modelId) : undefined;
    const sm = params.spkMotifMap.get(b.spkMotifId);
    const mtf = sm ? params.motifMap.get(sm.motifId) : undefined;
    const pendingCount = params.pendingUnitCountByBatch.get(b.id) ?? 0;
    const fgLoc = resolveActualFgBatchLocation(b, pendingCount);
    return (
      b.batchQr.toLowerCase().includes(q) ||
      b.rackLocation.toLowerCase().includes(q) ||
      fgLoc.currentLocation.toLowerCase().includes(q) ||
      b.sizeLabel.toLowerCase().includes(q) ||
      (spk?.spkCode.toLowerCase().includes(q) ?? false) ||
      (mdl?.modelCode.toLowerCase().includes(q) ?? false) ||
      (mdl?.modelName.toLowerCase().includes(q) ?? false) ||
      (mtf?.motifCode.toLowerCase().includes(q) ?? false) ||
      (mtf?.motifName.toLowerCase().includes(q) ?? false) ||
      (mtf?.colorVariant.toLowerCase().includes(q) ?? false)
    );
  });

  return { modeScopedCount: modeScoped.length, filteredBatches };
}

export function filterOutboundLogs(params: {
  outboundLogs: readonly OutboundLog[];
  query: string;
  batchMap: ReadonlyMap<string, FinishedGoodsBatch>;
  spkMap: ReadonlyMap<string, ProductionSpk>;
  spkMotifMap: ReadonlyMap<string, SpkMotifItem>;
  modelMap: ReadonlyMap<string, MasterModel>;
  motifMap: ReadonlyMap<string, FabricMotif>;
}): OutboundLog[] {
  const q = params.query.trim().toLowerCase();
  if (!q) return [...params.outboundLogs];
  return params.outboundLogs.filter((out) => {
    const batch = params.batchMap.get(out.batchId);
    const spk = params.spkMap.get(out.spkId);
    const mdl = spk ? params.modelMap.get(spk.modelId) : undefined;
    const sm = params.spkMotifMap.get(out.spkMotifId);
    const mtf = sm ? params.motifMap.get(sm.motifId) : undefined;
    const haystack = [
      batch?.batchQr ?? out.batchId,
      spk?.spkCode ?? '',
      mdl?.modelCode ?? '',
      mdl?.modelName ?? '',
      mtf?.motifCode ?? '',
      mtf?.motifName ?? '',
      mtf?.colorVariant ?? '',
      out.destination,
      `grade ${out.grade}`,
      out.unitQrs.join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function filterCustomerReturns(params: {
  customerReturns: readonly CustomerReturn[];
  query: string;
  batchMap: ReadonlyMap<string, FinishedGoodsBatch>;
  outboundMap: ReadonlyMap<string, OutboundLog>;
  spkMap: ReadonlyMap<string, ProductionSpk>;
  spkMotifMap: ReadonlyMap<string, SpkMotifItem>;
  modelMap: ReadonlyMap<string, MasterModel>;
  motifMap: ReadonlyMap<string, FabricMotif>;
}): CustomerReturn[] {
  const q = params.query.trim().toLowerCase();
  if (!q) return [...params.customerReturns];
  return params.customerReturns.filter((cr) => {
    const batch = params.batchMap.get(cr.batchId);
    const out = cr.outboundId ? params.outboundMap.get(cr.outboundId) : undefined;
    const spk = params.spkMap.get(cr.spkId);
    const mdl = spk ? params.modelMap.get(spk.modelId) : undefined;
    const sm = params.spkMotifMap.get(cr.spkMotifId);
    const mtf = sm ? params.motifMap.get(sm.motifId) : undefined;
    const statusText =
      cr.status === 'pending_qc'
        ? 'Menunggu QC Produksi'
        : `Siap Jual Masuk Grade ${cr.finalGrade ?? ''}`;
    const haystack = [
      batch?.batchQr ?? cr.batchId,
      spk?.spkCode ?? '',
      mdl?.modelCode ?? '',
      mdl?.modelName ?? '',
      mtf?.motifCode ?? '',
      mtf?.motifName ?? '',
      mtf?.colorVariant ?? '',
      out?.destination ?? '',
      cr.reason,
      statusText,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}
