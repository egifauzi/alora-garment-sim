import type { ThermalLabelItem } from '../../components/shared';
import type { FgBatchTraceDetail, RollTraceDetail } from '../../domain/warehouseTraceTypes';
import type {
  FabricMotif,
  FabricRoll,
  FabricType,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  MasterModel,
  ProductionSpk,
  WarehouseSite,
} from '../../types';
import { buildBatchThermalLabel, buildUnitThermalLabel } from '../gudang-jadi/fgUiHelpers';
import { buildRollThermalLabel } from '../gudang-kain/fabricUiHelpers';

export interface TraceThermalSource {
  fabricRolls: readonly FabricRoll[];
  fabricMotifs: readonly FabricMotif[];
  fabricTypes: readonly FabricType[];
  fgBatches: readonly FinishedGoodsBatch[];
  fgUnits: readonly FinishedGoodsUnit[];
  spks: readonly ProductionSpk[];
  models: readonly MasterModel[];
  warehouses: readonly WarehouseSite[];
  multiWh: boolean;
}

export function buildTraceThermalItems(
  detail: RollTraceDetail | FgBatchTraceDetail,
  source: TraceThermalSource,
  unitQr?: string,
): ThermalLabelItem[] {
  const whArg = source.multiWh ? source.warehouses : '';
  if (detail.kind === 'roll') {
    const roll = source.fabricRolls.find((r) => r.id === detail.rollId);
    if (!roll) return [];
    const motif = source.fabricMotifs.find((m) => m.id === roll.motifId);
    const fabricType = motif ? source.fabricTypes.find((t) => t.id === motif.fabricTypeId) : undefined;
    return [buildRollThermalLabel(roll, motif, fabricType, whArg)];
  }
  const batch = source.fgBatches.find((b) => b.id === detail.batchId);
  if (!batch) return [];
  const spk = source.spks.find((s) => s.id === batch.spkId);
  const model = source.models.find((m) => m.id === detail.model?.id);
  const motif = source.fabricMotifs.find((m) => m.id === detail.motif?.id);
  if (unitQr) {
    const unit = source.fgUnits.find((u) => u.unitQr === unitQr && u.batchId === batch.id);
    return unit ? [buildUnitThermalLabel(unit, batch, spk, model, motif, whArg)] : [];
  }
  return [buildBatchThermalLabel(batch, spk, model, motif, whArg)];
}
