import { resolveDefaultWarehouseId, validateWarehouseForAsset } from '../data/seedWarehouses';
import { GARMENT_SIZE_ORDER } from '../domain/qcSizeAndReworkEngine';
import {
  canActorAccessWarehouse,
  filterWarehousesForActor,
  isWarehouseUnrestrictedActor,
  validateActorWarehouseAccess,
} from '../domain/warehouseAccessGuards';
import type {
  ActionResult,
  ButtoningMode,
  MasterModel,
  ProductionSpk,
  RemnantPermakStock,
  RemnantPermakTx,
  SizeCutBreakdown,
  SpkMotifItem,
  UserProfile,
  WarehouseSite,
  Worker,
  WorkerType,
} from '../types';
import { toWibDateKey } from '../utils/formatters';
import { allocateNextSequentialCode, createUniqueEntityId } from '../utils/idGenerator';
import type { AloraDataset, CreateSpkPayload } from './storeTypes';

export function validateSpkCreateInputs(
  state: AloraDataset,
  actorOrDefaultWarehouseId: UserProfile | string | undefined,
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

  const whCheck = resolveSpkProductionWarehouse(
    state.warehouses,
    payload.warehouseId,
    actorOrDefaultWarehouseId,
  );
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
  actorOrDefaultWarehouseId: UserProfile | string | undefined,
): ActionResult<WarehouseSite> {
  const actor = typeof actorOrDefaultWarehouseId === 'string' ? undefined : actorOrDefaultWarehouseId;
  const actorDefaultWarehouseId =
    typeof actorOrDefaultWarehouseId === 'string'
      ? actorOrDefaultWarehouseId
      : actorOrDefaultWarehouseId?.defaultWarehouseId;

  if (explicitWarehouseId !== undefined) {
    const explicitCheck = validateWarehouseForAsset(warehouses, explicitWarehouseId, 'production_floor', {
      allowFallbackToDefault: false,
    });
    if (!explicitCheck.ok || !explicitCheck.data) {
      return explicitCheck;
    }
    if (actor) {
      const access = validateActorWarehouseAccess(
        actor,
        explicitCheck.data.id,
        warehouses,
        'Pembuatan SPK di lokasi',
      );
      if (!access.ok) return { ok: false, message: access.message };
    }
    return explicitCheck;
  }

  const cleanActorWh = actorDefaultWarehouseId?.trim();
  if (cleanActorWh) {
    const actorCheck = validateWarehouseForAsset(warehouses, cleanActorWh, 'production_floor', {
      allowFallbackToDefault: false,
    });
    if (
      actorCheck.ok &&
      actorCheck.data &&
      (!actor || canActorAccessWarehouse(actor, actorCheck.data.id, warehouses))
    ) {
      return actorCheck;
    }
  }

  if (actor && !isWarehouseUnrestrictedActor(actor)) {
    const allowedSites = filterWarehousesForActor(actor, warehouses);
    const allowedProd = allowedSites.find((w) => w.supportsProductionFloor);
    if (allowedProd) {
      return { ok: true, message: 'OK', data: allowedProd };
    }
    if (allowedSites.length > 0) {
      return validateWarehouseForAsset(warehouses, allowedSites[0].id, 'production_floor', {
        allowFallbackToDefault: false,
      });
    }
    return {
      ok: false,
      message: 'Akun Anda tidak memiliki akses ke lokasi gudang produksi aktif untuk membuat SPK.',
    };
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

export function pickWorkerCandidate(
  workers: readonly Worker[],
  workerId: string,
  preferredTypes: readonly WorkerType[],
): Worker | undefined {
  const candidates = workers.filter((w) => w.id === workerId);
  return candidates.find((w) => w.isActive && preferredTypes.includes(w.workerType)) ?? candidates[0];
}

export function validateSewingWorkerEligibility(
  worker: Worker,
  mode: 'assign' | 'transfer',
): ActionResult<true> {
  if (!worker.isActive) {
    return {
      ok: false,
      message: `${mode === 'assign' ? 'Penjahit' : 'Penjahit tujuan'} ${worker.fullName} sedang berstatus nonaktif.`,
    };
  }
  if (worker.workerType !== 'penjahit_internal' && worker.workerType !== 'cmt_maklon') {
    return {
      ok: false,
      message: `${mode === 'assign' ? 'Pekerja' : 'Pekerja tujuan'} ${worker.fullName} bukan penjahit internal atau CMT maklon.`,
    };
  }
  return { ok: true, message: 'OK', data: true };
}

export function resolveButtoningOperators(
  workers: readonly Worker[],
  mode: ButtoningMode,
  lubangWorkerId: string,
  pasangWorkerId: string,
): ActionResult<{ lubangWorker: Worker; pasangWorker: Worker; effectivePasangId: string }> {
  const effectivePasangId = mode === 'combined' ? lubangWorkerId : pasangWorkerId;
  const lubangWorker = pickWorkerCandidate(workers, lubangWorkerId, ['operator_kancing']);
  const pasangWorker = pickWorkerCandidate(workers, effectivePasangId, ['operator_kancing']);
  if (!lubangWorker || !pasangWorker) {
    return { ok: false, message: 'Operator kancing tidak ditemukan.' };
  }
  if (!lubangWorker.isActive || !pasangWorker.isActive) {
    return { ok: false, message: 'Operator kancing yang dipilih sedang berstatus nonaktif.' };
  }
  if (lubangWorker.workerType !== 'operator_kancing' || pasangWorker.workerType !== 'operator_kancing') {
    return { ok: false, message: 'Proses Kancing hanya dapat ditugaskan kepada Operator Kancing.' };
  }
  return { ok: true, message: 'OK', data: { lubangWorker, pasangWorker, effectivePasangId } };
}

export function appendRemnantPermakStock(params: {
  stocks: readonly RemnantPermakStock[];
  txs: readonly RemnantPermakTx[];
  motifId: string;
  spkId?: string;
  meters: number;
  notes: string;
  now: string;
}): { nextStocks: RemnantPermakStock[]; nextTxs: RemnantPermakTx[]; tx: RemnantPermakTx } {
  const existing = params.stocks.find((rs) => rs.motifId === params.motifId);
  const nextStocks = existing
    ? params.stocks.map((rs) =>
        rs.motifId === params.motifId
          ? { ...rs, balanceMeters: rs.balanceMeters + params.meters, updatedAt: params.now }
          : rs,
      )
    : [...params.stocks, { motifId: params.motifId, balanceMeters: params.meters, updatedAt: params.now }];
  const tx: RemnantPermakTx = {
    id: createUniqueEntityId('rmtx', new Set(params.txs.map((t) => t.id))),
    motifId: params.motifId,
    spkId: params.spkId,
    txType: 'in_from_cutting',
    meters: params.meters,
    notes: params.notes,
    createdAt: params.now,
  };
  return { nextStocks, nextTxs: [tx, ...params.txs], tx };
}

export function buildCreateSpkRecords(params: {
  state: AloraDataset;
  actor: UserProfile;
  model: MasterModel;
  motifs: Array<{ motifId: string; targetRolls: number }>;
  warehouseId: string;
  titikKancing: number;
  isUrgent?: boolean;
  notes?: string;
  now?: Date | string;
}): { spk: ProductionSpk; newSpkMotifs: SpkMotifItem[] } {
  const parsedNow =
    params.now === undefined
      ? new Date()
      : typeof params.now === 'string'
        ? new Date(params.now)
        : params.now;
  const validNow = Number.isNaN(parsedNow.getTime()) ? new Date() : parsedNow;
  const now = validNow.toISOString();
  const wibKey = toWibDateKey(validNow);
  const yymm = `${wibKey.slice(2, 4)}${wibKey.slice(5, 7)}`;
  const { code: spkCode } = allocateNextSequentialCode(
    params.state.spks.map((s) => s.spkCode),
    (seq) => `SPK-${yymm}-${String(seq).padStart(3, '0')}`,
    params.state.spks.length + 1,
  );
  const spk: ProductionSpk = {
    id: createUniqueEntityId('spk', new Set(params.state.spks.map((s) => s.id))),
    spkCode,
    modelId: params.model.id,
    titikKancing: params.titikKancing,
    status: 'planned',
    ...(params.isUrgent !== undefined ? { isUrgent: Boolean(params.isUrgent) } : {}),
    warehouseId: params.warehouseId,
    notes: params.notes,
    createdBy: params.actor.fullName ?? 'Koordinator Produksi',
    createdAt: now,
    updatedAt: now,
  };
  const usedSpkmIds = new Set(params.state.spkMotifs.map((m) => m.id));
  const newSpkMotifs: SpkMotifItem[] = params.motifs.map((m) => {
    const spkmId = createUniqueEntityId('spkm', usedSpkmIds);
    usedSpkmIds.add(spkmId);
    return {
      id: spkmId,
      spkId: spk.id,
      motifId: m.motifId,
      targetRolls: m.targetRolls,
      sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 },
      totalCutPcs: 0,
    };
  });
  return { spk, newSpkMotifs };
}
