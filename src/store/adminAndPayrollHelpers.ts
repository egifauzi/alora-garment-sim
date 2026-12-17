import { recalculateUnpaidLedgerForModel } from '../domain/payrollEngine';
import type { ActionResult, FabricRoll, MasterModel, UserProfile } from '../types';
import {
  ROLE_PERMISSIONS,
  formatRp,
  hasRoleCapability,
} from '../utils/formatters';
import { createUniqueEntityId } from '../utils/idGenerator';
import { makeAuditLog } from './fabricActions';
import type { AloraDataset, UpsertModelPayload } from './storeTypes';

export function canActorEditTariffs(actor: UserProfile | null): boolean {
  if (!actor || !actor.isActive) return false;
  return (
    ROLE_PERMISSIONS[actor.role].canEditTariffs ||
    actor.extraCapabilities.some((cap) => ROLE_PERMISSIONS[cap].canEditTariffs)
  );
}

export function canActorManagePayroll(actor: UserProfile | null): boolean {
  if (!actor || !actor.isActive) return false;
  return (
    ROLE_PERMISSIONS[actor.role].canManagePayroll ||
    actor.extraCapabilities.some((cap) => ROLE_PERMISSIONS[cap].canManagePayroll)
  );
}

function syncDefectiveRollHistoryValue(
  history: FabricRoll['rollHistory'],
  nextPricePerYardRp: number,
): FabricRoll['rollHistory'] {
  if (!history || history.length === 0) return history;
  let changed = false;
  const updated = history.map((entry) => {
    if (
      entry.action === 'gelar_defective' &&
      typeof entry.yardRemoved === 'number' &&
      Number.isFinite(entry.yardRemoved)
    ) {
      changed = true;
      return {
        ...entry,
        removedValueRp: Math.round(entry.yardRemoved * nextPricePerYardRp),
      };
    }
    return entry;
  });
  return changed ? updated : history;
}

export function applySettleRollPriceOp(
  state: AloraDataset,
  actor: UserProfile | null,
  rollIds: string[],
  pricePerYardRp: number
): ActionResult<{ next: AloraDataset }> {
  if (!actor || !canActorEditTariffs(actor)) {
    return {
      ok: false,
      message: 'Konfirmasi harga faktur kain hanya diizinkan untuk Owner atau Admin Finance.',
    };
  }
  if (rollIds.length === 0) {
    return { ok: false, message: 'Pilih minimal 1 roll kain untuk konfirmasi harga.' };
  }
  const nextPrice = Math.round(pricePerYardRp);
  if (!Number.isFinite(pricePerYardRp) || pricePerYardRp <= 0 || nextPrice <= 0) {
    return { ok: false, message: 'Harga per yard harus lebih besar dari Rp 0.' };
  }
  const idSet = new Set(rollIds);
  const targetRolls = state.fabricRolls.filter((r) => idSet.has(r.id));
  if (targetRolls.length !== idSet.size) {
    return {
      ok: false,
      message:
        targetRolls.length === 0
          ? 'Roll kain yang dipilih tidak ditemukan.'
          : 'Sebagian roll kain yang dipilih tidak ditemukan.',
    };
  }
  const nonPending = targetRolls.find((r) => r.priceStatus !== 'pending_finance');
  if (nonPending) {
    return {
      ok: false,
      message: `Roll ${nonPending.qrCode} sudah berstatus terkonfirmasi dan tidak dapat diselesaikan melalui konfirmasi faktur.`,
    };
  }
  const nextRolls = state.fabricRolls.map((r) =>
    idSet.has(r.id)
      ? {
          ...r,
          pricePerYardRp: nextPrice,
          priceStatus: 'confirmed' as const,
          ...(r.rollHistory
            ? { rollHistory: syncDefectiveRollHistoryValue(r.rollHistory, nextPrice) }
            : {}),
        }
      : r
  );
  const log = makeAuditLog(
    actor,
    'SETTLE_ROLL_PRICE',
    'fabric_rolls',
    targetRolls[0].qrCode,
    `Konfirmasi harga faktur ${targetRolls.length} roll @ ${formatRp(nextPrice)}/yard`
  );
  return {
    ok: true,
    message: 'Harga faktur kain berhasil dikonfirmasi Finance.',
    data: {
      next: {
        ...state,
        fabricRolls: nextRolls,
        auditLogs: [log, ...state.auditLogs],
      },
    },
  };
}

export function applyCorrectRollPriceOp(
  state: AloraDataset,
  actor: UserProfile | null,
  rollIds: string[],
  newPricePerYardRp: number,
  reason?: string
): ActionResult<{ next: AloraDataset }> {
  if (!actor || !canActorEditTariffs(actor)) {
    return {
      ok: false,
      message: 'Koreksi harga roll kain khusus untuk Owner atau Admin Finance.',
    };
  }
  if (rollIds.length === 0) {
    return { ok: false, message: 'Pilih minimal 1 roll kain untuk koreksi harga.' };
  }
  const nextPrice = Math.round(newPricePerYardRp);
  if (!Number.isFinite(newPricePerYardRp) || newPricePerYardRp <= 0 || nextPrice <= 0) {
    return { ok: false, message: 'Harga koreksi per yard harus lebih besar dari Rp 0.' };
  }
  const idSet = new Set(rollIds);
  const targetRolls = state.fabricRolls.filter((r) => idSet.has(r.id));
  if (targetRolls.length !== idSet.size) {
    return {
      ok: false,
      message:
        targetRolls.length === 0
          ? 'Roll kain yang dipilih tidak ditemukan.'
          : 'Sebagian roll kain yang dipilih tidak ditemukan.',
    };
  }
  const trimmedReason = reason?.trim();
  const buildCorrectionNote = (oldPrice: number): string =>
    `Dikoreksi ${formatRp(oldPrice)} -> ${formatRp(nextPrice)}${trimmedReason ? ` (${trimmedReason})` : ''}`;
  const summaryNote = buildCorrectionNote(targetRolls[0].pricePerYardRp);
  const nextRolls = state.fabricRolls.map((r) =>
    idSet.has(r.id)
      ? {
          ...r,
          pricePerYardRp: nextPrice,
          priceStatus: 'confirmed' as const,
          priceCorrectionNote: buildCorrectionNote(r.pricePerYardRp),
          ...(r.rollHistory
            ? { rollHistory: syncDefectiveRollHistoryValue(r.rollHistory, nextPrice) }
            : {}),
        }
      : r
  );
  const log = makeAuditLog(
    actor,
    'CORRECT_ROLL_PRICE',
    'fabric_rolls',
    targetRolls[0].qrCode,
    summaryNote
  );
  return {
    ok: true,
    message: `Harga ${targetRolls.length} roll kain berhasil dikoreksi menjadi ${formatRp(nextPrice)}/yard.`,
    data: {
      next: {
        ...state,
        fabricRolls: nextRolls,
        auditLogs: [log, ...state.auditLogs],
      },
    },
  };
}

export function applyUpsertModelOp(
  state: AloraDataset,
  actor: UserProfile | null,
  payload: UpsertModelPayload,
  now: string
): ActionResult<{ next: AloraDataset; model: MasterModel }> {
  if (!actor || !(hasRoleCapability(actor, 'koordinator_produksi') || canActorEditTariffs(actor))) {
    return {
      ok: false,
      message:
        'Pengelolaan master model hanya diizinkan untuk Koordinator Produksi, Admin Finance, atau Owner.',
    };
  }
  if (!payload.modelCode.trim() || !payload.modelName.trim()) {
    return { ok: false, message: 'Kode dan nama model wajib diisi.' };
  }
  if (
    payload.closureType === 'button' &&
    (!Number.isFinite(payload.titikKancing) || Math.floor(payload.titikKancing) < 1)
  ) {
    return {
      ok: false,
      message: 'Model berkancing wajib memiliki minimal 1 titik kancing.',
    };
  }
  const rateFields = [
    payload.sewingRateRp,
    payload.cmtRateRp,
    payload.lubangRatePerTitikRp,
    payload.pasangRatePerTitikRp,
    payload.sellingPriceEstimateRp,
    ...(payload.cuttingRateRp !== undefined ? [payload.cuttingRateRp] : []),
  ];
  if (
    rateFields.some((v) => !Number.isFinite(v) || v < 0) ||
    !Number.isFinite(payload.titikKancing) ||
    payload.titikKancing < 0
  ) {
    return {
      ok: false,
      message: 'Tarif upah, titik kancing, dan estimasi harga harus berupa angka valid (>= 0).',
    };
  }
  const trimmedEffectiveFrom = payload.effectiveFromDate?.trim() || undefined;
  if (trimmedEffectiveFrom && !/^\d{4}-\d{2}-\d{2}$/.test(trimmedEffectiveFrom)) {
    return {
      ok: false,
      message: 'Format tanggal berlaku tarif tidak valid (gunakan YYYY-MM-DD).',
    };
  }
  const normalizedCode = payload.modelCode.trim().toUpperCase();
  const existing = payload.id ? state.models.find((m) => m.id === payload.id) : undefined;
  const duplicateModel = state.models.find(
    (m) => m.id !== existing?.id && m.modelCode.trim().toUpperCase() === normalizedCode
  );
  if (duplicateModel) {
    return {
      ok: false,
      message: `Kode model ${normalizedCode} sudah digunakan oleh ${duplicateModel.modelName}.`,
    };
  }

  const canSetRates = canActorEditTariffs(actor);
  const resolvedCuttingRateRp = canSetRates
    ? (payload.cuttingRateRp !== undefined ? payload.cuttingRateRp : (existing?.cuttingRateRp ?? 0))
    : (existing?.cuttingRateRp ?? 0);
  const model: MasterModel = {
    id: existing?.id ?? createUniqueEntityId('mdl', new Set(state.models.map((m) => m.id))),
    modelCode: normalizedCode,
    modelName: payload.modelName.trim(),
    category: payload.category.trim() || 'Reguler',
    samplePhotoUrl: payload.samplePhotoUrl ?? existing?.samplePhotoUrl ?? '',
    closureType: payload.closureType,
    titikKancing: payload.closureType === 'button' ? Math.max(1, Math.floor(payload.titikKancing)) : 0,
    sewingRateRp: canSetRates ? payload.sewingRateRp : (existing?.sewingRateRp ?? 0),
    cmtRateRp: canSetRates ? payload.cmtRateRp : (existing?.cmtRateRp ?? 0),
    cuttingRateRp: resolvedCuttingRateRp,
    lubangRatePerTitikRp: canSetRates ? payload.lubangRatePerTitikRp : (existing?.lubangRatePerTitikRp ?? 0),
    pasangRatePerTitikRp: canSetRates ? payload.pasangRatePerTitikRp : (existing?.pasangRatePerTitikRp ?? 0),
    sellingPriceEstimateRp: canSetRates
      ? payload.sellingPriceEstimateRp
      : (existing?.sellingPriceEstimateRp ?? 0),
    isActive: true,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  const nextModels = existing
    ? state.models.map((m) => (m.id === model.id ? model : m))
    : [...state.models, model];
  const nextLedger = canSetRates
    ? recalculateUnpaidLedgerForModel({
        ledger: state.pieceRateLedger,
        model,
        workers: state.workers,
        effectiveFromDate: trimmedEffectiveFrom,
        previousModel: existing,
        companySettings: state.companySettings,
      })
    : state.pieceRateLedger;
  const log = makeAuditLog(
    actor,
    'UPSERT_MODEL',
    'master_models',
    model.id,
    `${existing ? 'Perbarui' : 'Tambah'} model ${model.modelCode} — ${model.modelName}`
  );
  return {
    ok: true,
    message: `Master model ${model.modelName} & tarif borongan disimpan.`,
    data: {
      model,
      next: {
        ...state,
        models: nextModels,
        pieceRateLedger: nextLedger,
        auditLogs: [log, ...state.auditLogs],
      },
    },
  };
}
