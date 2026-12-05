import type { BadgeTone, ThermalLabelItem } from '../../components/shared';
import type {
  FabricMotif,
  FgBatchStatus,
  FgUnitStatus,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  MasterModel,
  ProductionSpk,
} from '../../types';

export const FG_BATCH_STATUS_META: Record<
  FgBatchStatus,
  { label: string; tone: BadgeTone }
> = {
  pending_scan_in: { label: 'Menunggu Scan Masuk', tone: 'warning' },
  in_stock: { label: 'Siap Jual', tone: 'success' },
  depleted: { label: 'Habis Terkirim', tone: 'neutral' },
};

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

export function buildBatchThermalLabel(
  batch: FinishedGoodsBatch,
  spk?: ProductionSpk,
  model?: MasterModel,
  motif?: FabricMotif
): ThermalLabelItem {
  const modelPart = model?.modelName ?? spk?.spkCode ?? batch.spkId;
  const motifPart = motif ? `${motif.motifName} (${motif.colorVariant})` : '';
  return {
    qrCode: batch.batchQr,
    title: `${modelPart} — ${motifPart}`.trim(),
    subtitle: `${spk?.spkCode ?? ''} | Ukuran ${batch.sizeLabel} | ${batch.initialPcs} Pcs | ${batch.rackLocation}`,
    metaRight: `GRADE ${batch.grade}`,
    isFinishedGoods: true,
  };
}

export function buildUnitThermalLabel(
  unit: FinishedGoodsUnit,
  batch: FinishedGoodsBatch,
  spk?: ProductionSpk,
  model?: MasterModel,
  motif?: FabricMotif
): ThermalLabelItem {
  const modelPart = model?.modelName ?? spk?.spkCode ?? batch.spkId;
  const motifPart = motif ? `${motif.motifName}` : '';
  return {
    qrCode: unit.unitQr,
    title: `${modelPart} • ${motifPart}`.trim(),
    subtitle: `${spk?.spkCode ?? ''} | Ukuran ${unit.sizeLabel} | Batch ${batch.batchQr}`,
    metaRight: `GRADE ${batch.grade}`,
    isFinishedGoods: true,
  };
}
