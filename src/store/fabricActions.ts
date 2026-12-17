import { validateWarehouseForAsset } from '../data/seedWarehouses';
import { resolveRepeatOrderMotif } from '../domain/quotaGuards';
import {
  resolveActorScopedDefaultWarehouseId,
  validateActorWarehouseAccess,
} from '../domain/warehouseAccessGuards';
import type {
  ActionResult,
  AuditLogEntry,
  FabricMotif,
  FabricRoll,
  FabricType,
  SupplierReturnStatus,
  SupplierSettlementType,
  SuratJalanRetur,
  UserProfile,
} from '../types';
import { canViewFinancials, hasRoleCapability } from '../utils/formatters';
import { allocateNextRollQrs, createUniqueEntityId } from '../utils/idGenerator';
import {
  applyCreateSuratJalanReturAction,
  applyUpdateSuratJalanStatusAction,
} from './fabricReturActions';
import type {
  AloraDataset,
  ReceiveFabricRollsPayload,
  ScanInFabricRollsOptions,
} from './storeTypes';
import { applyScanInFabricRollsAction, applyScanOutRollsToSpkAction, type ScanOutRollsOptions } from './fabricScanOutAction';
import { validateStockRackNotRetur } from './fabricReturScanInAction';

export type { ScanOutRollsOptions };

export function makeAuditLog(
  actor: UserProfile | null,
  actionCode: string,
  entityType: string,
  entityId: string,
  summary: string
): AuditLogEntry {
  return {
    id: createUniqueEntityId('aud'),
    actorName: actor?.fullName ?? 'Sistem',
    actorRole: actor?.role ?? 'owner',
    actionCode,
    entityType,
    entityId,
    summary,
    createdAt: new Date().toISOString(),
  };
}

export function applyAddFabricType(
  state: AloraDataset,
  code: string,
  name: string,
  description?: string,
  actor?: UserProfile | null
): ActionResult<{ next: AloraDataset; fabricType: FabricType }> {
  const cleanCode = code.trim().toUpperCase();
  const cleanName = name.trim();
  if (!cleanCode && !cleanName) {
    return { ok: false, message: 'Kode dan nama jenis bahan wajib diisi.' };
  }
  if (!cleanCode) {
    return { ok: false, message: 'Kode jenis bahan wajib diisi.' };
  }
  if (!cleanName) {
    return { ok: false, message: 'Nama jenis bahan wajib diisi.' };
  }
  const duplicate = state.fabricTypes.find(
    (item) => item.code.trim().toUpperCase() === cleanCode
  );
  if (duplicate) {
    return {
      ok: false,
      message:
        duplicate.isActive === false
          ? `Kode jenis bahan ${cleanCode} sudah terdaftar di Arsip (${duplicate.name}). Pulihkan melalui Kelola Jenis Bahan.`
          : `Kode jenis bahan ${cleanCode} sudah digunakan oleh ${duplicate.name}.`,
    };
  }
  const ft: FabricType = {
    id: createUniqueEntityId('ft', new Set(state.fabricTypes.map((t) => t.id))),
    code: cleanCode,
    name: cleanName,
    description,
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  const nextAuditLogs = actor
    ? [
        makeAuditLog(
          actor,
          'ADD_FABRIC_TYPE',
          'fabric_types',
          ft.id,
          `Tambah jenis bahan ${ft.code} (${ft.name})`
        ),
        ...state.auditLogs,
      ]
    : state.auditLogs;
  return {
    ok: true,
    message: `Jenis bahan ${ft.name} ditambahkan.`,
    data: {
      fabricType: ft,
      next: {
        ...state,
        fabricTypes: [...state.fabricTypes, ft],
        auditLogs: nextAuditLogs,
      },
    },
  };
}

export function applyDeleteFabricType(
  state: AloraDataset,
  actor: UserProfile | null,
  fabricTypeId: string
): ActionResult<AloraDataset> {
  if (!actor || !hasRoleCapability(actor, 'admin_gudang')) {
    return { ok: false, message: 'Pengelolaan jenis bahan hanya diizinkan untuk Admin Gudang.' };
  }
  const ft = state.fabricTypes.find((t) => t.id === fabricTypeId);
  if (!ft) return { ok: false, message: 'Jenis bahan tidak ditemukan.' };
  const usedCount = state.fabricMotifs.filter((m) => m.fabricTypeId === fabricTypeId).length;
  if (usedCount > 0) {
    return {
      ok: false,
      message: `Jenis bahan ${ft.code} (${ft.name}) tidak dapat dihapus karena digunakan oleh ${usedCount} motif. Arsipkan bila tidak dipakai lagi.`,
    };
  }
  const log = makeAuditLog(actor, 'DELETE_FABRIC_TYPE', 'fabric_types', ft.id, `Hapus jenis bahan ${ft.code} (${ft.name})`);
  return {
    ok: true,
    message: `Jenis bahan ${ft.name} (${ft.code}) berhasil dihapus permanen.`,
    data: {
      ...state,
      fabricTypes: state.fabricTypes.filter((t) => t.id !== fabricTypeId),
      auditLogs: [log, ...state.auditLogs],
    },
  };
}

export function applySetFabricTypeActive(
  state: AloraDataset,
  actor: UserProfile | null,
  fabricTypeId: string,
  isActive: boolean
): ActionResult<AloraDataset> {
  if (!actor || !hasRoleCapability(actor, 'admin_gudang')) {
    return { ok: false, message: 'Pengelolaan jenis bahan hanya diizinkan untuk Admin Gudang.' };
  }
  const ft = state.fabricTypes.find((t) => t.id === fabricTypeId);
  if (!ft) return { ok: false, message: 'Jenis bahan tidak ditemukan.' };
  const nextTypes = state.fabricTypes.map((t) => (t.id === fabricTypeId ? { ...t, isActive } : t));
  const actionCode = isActive ? 'RESTORE_FABRIC_TYPE' : 'ARCHIVE_FABRIC_TYPE';
  const summary = `${isActive ? 'Pulihkan' : 'Arsipkan'} jenis bahan ${ft.code} (${ft.name})`;
  const log = makeAuditLog(actor, actionCode, 'fabric_types', ft.id, summary);
  return {
    ok: true,
    message: isActive
      ? `Jenis bahan ${ft.name} (${ft.code}) berhasil dipulihkan ke daftar aktif.`
      : `Jenis bahan ${ft.name} (${ft.code}) berhasil diarsipkan.`,
    data: { ...state, fabricTypes: nextTypes, auditLogs: [log, ...state.auditLogs] },
  };
}

export function applyReceiveFabricRolls(
  state: AloraDataset,
  actor: UserProfile | null,
  payload: ReceiveFabricRollsPayload,
  options?: { enforceFinancialPriceGuard?: boolean }
): ActionResult<{ next: AloraDataset; motif: FabricMotif; rolls: FabricRoll[] }> {
  if (!actor || !hasRoleCapability(actor, 'admin_gudang')) {
    return { ok: false, message: 'Penerimaan roll kain hanya diizinkan untuk Admin Gudang.' };
  }
  const fType = state.fabricTypes.find((t) => t.id === payload.fabricTypeId);
  if (!fType) return { ok: false, message: 'Jenis bahan tidak ditemukan.' };
  if (fType.isActive === false) {
    return { ok: false, message: 'Jenis bahan ini sedang diarsipkan. Pulihkan dari Kelola Jenis Bahan untuk input kain baru.' };
  }
  if (!payload.motifName.trim()) return { ok: false, message: 'Nama motif wajib diisi.' };

  if (!Number.isFinite(payload.rollCount) || !Number.isFinite(payload.yardPerRoll)) {
    return { ok: false, message: 'Jumlah roll dan yard per roll wajib berupa angka valid.' };
  }
  const hasCustomYards = Array.isArray(payload.rollYards) && payload.rollYards.length > 0;
  if (!hasCustomYards && (!Number.isInteger(payload.rollCount) || payload.rollCount <= 0 || payload.yardPerRoll <= 0)) {
    return { ok: false, message: 'Jumlah roll dan yard per roll harus > 0.' };
  }
  const yardList = hasCustomYards
    ? payload.rollYards!
    : Array.from({ length: payload.rollCount }, () => payload.yardPerRoll);

  if (yardList.length <= 0 || yardList.some((y) => !Number.isFinite(y) || y <= 0)) {
    return { ok: false, message: 'Jumlah roll dan yard per roll harus > 0.' };
  }
  if (payload.minStockYards !== undefined && (!Number.isFinite(payload.minStockYards) || payload.minStockYards < 0)) {
    return { ok: false, message: 'Minimum stok motif wajib berupa angka valid >= 0.' };
  }
  const mustDeferToFinance =
    payload.priceStatus === 'pending_finance' ||
    (Boolean(options?.enforceFinancialPriceGuard) && !canViewFinancials(actor));
  if (
    !Number.isFinite(payload.pricePerYardRp) ||
    (mustDeferToFinance ? payload.pricePerYardRp < 0 : payload.pricePerYardRp <= 0)
  ) {
    return {
      ok: false,
      message: mustDeferToFinance
        ? 'Harga per yard wajib berupa angka valid >= 0.'
        : 'Harga per yard wajib berupa angka valid > 0 Rp.',
    };
  }
  const whCheck = validateWarehouseForAsset(
    state.warehouses,
    payload.warehouseId,
    'fabric_roll',
    {
      allowFallbackToDefault: payload.warehouseId === undefined,
      fallbackWarehouseId: resolveActorScopedDefaultWarehouseId(actor, state.warehouses, {
        assetKind: 'fabric_roll',
      }),
    },
  );
  if (!whCheck.ok || !whCheck.data) {
    return { ok: false, message: whCheck.message };
  }
  const targetWarehouseId = whCheck.data.id;
  const whAccess = validateActorWarehouseAccess(
    actor,
    targetWarehouseId,
    state.warehouses,
    'Penerimaan roll kain',
  );
  if (!whAccess.ok) {
    return { ok: false, message: whAccess.message };
  }
  const grnRackCheck = validateStockRackNotRetur(
    payload.rackLocation.trim() || 'BP-A1',
    state.fabricRolls,
    targetWarehouseId,
    state.warehouses,
  );
  if (!grnRackCheck.ok) {
    return { ok: false, message: grnRackCheck.message };
  }

  const res = resolveRepeatOrderMotif({
    motifName: payload.motifName,
    fabricTypeCode: fType.code,
    fabricTypeId: fType.id,
    colorVariant: payload.colorVariant,
    incomingRollCount: yardList.length,
    existingMotifs: state.fabricMotifs,
    existingRolls: state.fabricRolls,
    forceNewLot: payload.forceNewLot,
  });

  const now = new Date().toISOString();
  let targetMotif: FabricMotif;
  let nextMotifs = state.fabricMotifs;

  if (res.mode === 'continue_existing_code' && res.motifId) {
    const existing = state.fabricMotifs.find((m) => m.id === res.motifId)!;
    targetMotif = {
      ...existing,
      photoUrl: payload.photoUrl || existing.photoUrl,
      minStockYards: payload.minStockYards ?? existing.minStockYards,
    };
    nextMotifs = state.fabricMotifs.map((m) => (m.id === targetMotif.id ? targetMotif : m));
  } else {
    targetMotif = {
      id: createUniqueEntityId('mtf', new Set(state.fabricMotifs.map((m) => m.id))),
      fabricTypeId: fType.id,
      motifCode: res.motifCode,
      motifName: payload.motifName.trim(),
      colorVariant: payload.colorVariant.trim() || 'Standar',
      photoUrl: payload.photoUrl ?? '',
      minStockYards: payload.minStockYards ?? 120,
      isActive: true,
      createdAt: now,
    };
    nextMotifs = [...state.fabricMotifs, targetMotif];
  }

  const allocatedQrs = allocateNextRollQrs(state.fabricRolls, yardList.length);
  const usedRollIds = new Set(state.fabricRolls.map((r) => r.id));
  const newRolls: FabricRoll[] = yardList.map((yardVal, i) => {
    const rackLoc = payload.rackLocation.trim() || 'BP-A1';
    const rollId = createUniqueEntityId('roll', usedRollIds);
    usedRollIds.add(rollId);
    return {
      id: rollId,
      qrCode: allocatedQrs[i],
      motifId: targetMotif.id,
      rollNumber: res.startRollNumber + i,
      supplierName: payload.supplierName.trim() || 'Supplier Kain',
      rackLocation: rackLoc,
      warehouseId: targetWarehouseId,
      yardInitial: yardVal,
      yardUsedInSpk: 0,
      yardReturned: 0,
      pricePerYardRp: mustDeferToFinance ? 0 : Math.max(0, payload.pricePerYardRp),
      priceStatus: mustDeferToFinance ? 'pending_finance' : (payload.priceStatus ?? 'confirmed'),
      status: 'pending_scan_in',
      receivedAt: now,
      rollHistory: [{ at: now, actorName: actor.fullName, action: 'grn', receivingLocation: rackLoc }],
    };
  });

  const log = makeAuditLog(
    actor,
    'GRN_FABRIC_ROLLS',
    'fabric_motifs',
    targetMotif.id,
    `Terima ${newRolls.length} roll ${targetMotif.motifName} (${targetMotif.motifCode})`
  );

  return {
    ok: true,
    message: res.reason,
    data: {
      motif: targetMotif,
      rolls: newRolls,
      next: {
        ...state,
        fabricMotifs: nextMotifs,
        fabricRolls: [...state.fabricRolls, ...newRolls],
        auditLogs: [log, ...state.auditLogs],
      },
    },
  };
}

export function applyScanInFabricRolls(
  state: AloraDataset,
  actor: UserProfile | null,
  qrCodes: string[],
  rackLocation?: string,
  options?: ScanInFabricRollsOptions
): ActionResult<{ next: AloraDataset; count: number }> {
  return applyScanInFabricRollsAction(state, actor, qrCodes, rackLocation, makeAuditLog, options);
}

export function applyScanOutRollsToSpk(
  state: AloraDataset,
  actor: UserProfile | null,
  spkId: string,
  qrCodes: string[],
  options?: ScanOutRollsOptions
): ActionResult<{ next: AloraDataset; count: number }> {
  return applyScanOutRollsToSpkAction(state, actor, spkId, qrCodes, makeAuditLog, options);
}

export function applyCreateSuratJalanRetur(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { supplierName: string; rollIds: string[]; notes?: string }
): ActionResult<{ next: AloraDataset; sj: SuratJalanRetur }> {
  return applyCreateSuratJalanReturAction(state, actor, params, makeAuditLog);
}

export function applyUpdateSuratJalanStatus(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { sjId: string; status: SupplierReturnStatus; settlementType?: SupplierSettlementType; settlementAmountRp?: number }
): ActionResult<AloraDataset> {
  return applyUpdateSuratJalanStatusAction(state, actor, params, makeAuditLog);
}
