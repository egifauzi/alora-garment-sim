import { resolveDefaultWarehouseId, validateWarehouseForAsset } from '../data/seedWarehouses';
import { GARMENT_SIZE_ORDER } from '../domain/qcSizeAndReworkEngine';
import type { ActionResult, MasterModel, SizeCutBreakdown, WarehouseSite } from '../types';
import type { AloraDataset, CreateSpkPayload } from './storeTypes';

export function validateSpkCreateInputs(
  state: AloraDataset,
  actorDefaultWarehouseId: string | undefined,
  payload: CreateSpkPayload,
): ActionResult<{
  model: MasterModel;
  motifs: Array<{ motifId: string; targetRolls: number }>;
  warehouseId: string;
  titikKancing: number;
}> {
  const model = state.models.find((m) => m.id === payload.modelId);
  if (!model) return { ok: false, message: 'Master model tidak ditemukan.' };
  if (payload.motifs.length === 0) return { ok: false, message: 'Pilih minimal 1 motif kain untuk SPK.' };

  const seenMotifIds = new Set<string>();
  const sanitizedMotifs: Array<{ motifId: string; targetRolls: number }> = [];
  for (const entry of payload.motifs) {
    if (seenMotifIds.has(entry.motifId)) {
      return { ok: false, message: 'Motif kain tidak boleh duplikat dalam satu SPK yang sama.' };
    }
    seenMotifIds.add(entry.motifId);
    const motif = state.fabricMotifs.find((fm) => fm.id === entry.motifId);
    if (!motif) return { ok: false, message: 'Motif kain tidak ditemukan di katalog.' };
    if (motif.isActive === false) {
      return { ok: false, message: `Motif ${motif.motifCode} berstatus nonaktif dan tidak dapat dipilih untuk SPK.` };
    }
    if (!Number.isFinite(entry.targetRolls) || entry.targetRolls < 1) {
      return { ok: false, message: 'Target roll setiap motif SPK wajib berupa angka valid minimal 1 roll.' };
    }
    sanitizedMotifs.push({ motifId: entry.motifId, targetRolls: Math.floor(entry.targetRolls) });
  }

  const whCheck = resolveSpkProductionWarehouse(state.warehouses, payload.warehouseId, actorDefaultWarehouseId);
  if (!whCheck.ok || !whCheck.data) {
    return { ok: false, message: whCheck.message };
  }

  const rawTitik =
    model.closureType === 'button'
      ? (payload.titikKancing !== undefined ? payload.titikKancing : model.titikKancing)
      : 0;
  if (model.closureType === 'button' && (!Number.isFinite(rawTitik) || Math.floor(rawTitik) < 1)) {
    return { ok: false, message: 'Model berkancing wajib memiliki minimal 1 titik kancing pada SPK.' };
  }

  return {
    ok: true,
    message: 'OK',
    data: {
      model,
      motifs: sanitizedMotifs,
      warehouseId: whCheck.data.id,
      titikKancing: model.closureType === 'button' ? Math.floor(rawTitik) : 0,
    },
  };
}

export function resolveSpkProductionWarehouse(
  warehouses: readonly WarehouseSite[],
  explicitWarehouseId: string | undefined,
  actorDefaultWarehouseId: string | undefined,
): ActionResult<WarehouseSite> {
  if (explicitWarehouseId !== undefined) {
    return validateWarehouseForAsset(warehouses, explicitWarehouseId, 'production_floor', {
      allowFallbackToDefault: false,
    });
  }
  const cleanActorWh = actorDefaultWarehouseId?.trim();
  if (cleanActorWh) {
    const actorCheck = validateWarehouseForAsset(warehouses, cleanActorWh, 'production_floor', {
      allowFallbackToDefault: false,
    });
    if (actorCheck.ok && actorCheck.data) {
      return actorCheck;
    }
  }
  const defaultId = resolveDefaultWarehouseId(warehouses);
  const defaultCheck = validateWarehouseForAsset(warehouses, defaultId, 'production_floor', {
    allowFallbackToDefault: false,
  });
  if (defaultCheck.ok && defaultCheck.data) {
    return defaultCheck;
  }
  const fallbackProdSite = warehouses.find((w) => w.isActive && w.supportsProductionFloor);
  if (fallbackProdSite) {
    return { ok: true, message: 'OK', data: fallbackProdSite };
  }
  return defaultCheck;
}

export function sanitizeCuttingBreakdownInput(params: {
  sizeCutBreakdown: SizeCutBreakdown;
  permakMetersAdded?: number;
}): ActionResult<{
  sanitizedBreakdown: SizeCutBreakdown;
  totalCut: number;
  permakMeters: number;
}> {
  const sanitizedBreakdown: SizeCutBreakdown = { ALL: 0, S: 0, M: 0, L: 0, XL: 0 };
  let totalCut = 0;

  for (const sz of GARMENT_SIZE_ORDER) {
    const raw = params.sizeCutBreakdown[sz];
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
      return {
        ok: false,
        message: `Jumlah hasil potong ukuran ${sz} wajib berupa angka valid >= 0.`,
      };
    }
    const floored = Math.floor(raw);
    sanitizedBreakdown[sz] = floored;
    totalCut += floored;
  }

  let permakMeters = 0;
  if (params.permakMetersAdded !== undefined) {
    if (
      typeof params.permakMetersAdded !== 'number' ||
      !Number.isFinite(params.permakMetersAdded) ||
      params.permakMetersAdded < 0
    ) {
      return {
        ok: false,
        message: 'Meter cadangan permak wajib berupa angka valid >= 0.',
      };
    }
    permakMeters = params.permakMetersAdded;
  }

  return {
    ok: true,
    message: 'OK',
    data: { sanitizedBreakdown, totalCut, permakMeters },
  };
}
