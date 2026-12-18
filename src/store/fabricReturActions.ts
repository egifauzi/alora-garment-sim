import { resolveEntityWarehouseId } from '../data/seedWarehouses';
import { validateActorWarehouseAccess } from '../domain/warehouseAccessGuards';
import { SETTLEMENT_LABELS } from '../features/gudang-kain/fabricUiHelpers';
import type {
  ActionResult,
  AuditLogEntry,
  SupplierReturnStatus,
  SupplierSettlementType,
  SuratJalanRetur,
  UserProfile,
} from '../types';
import {
  formatSupplierReturnStatus,
  hasRoleCapability,
} from '../utils/formatters';
import { allocateNextSequentialCode, createUniqueEntityId } from '../utils/idGenerator';
import type { AloraDataset } from './storeTypes';

type MakeAuditLogFn = (
  actor: UserProfile | null,
  actionCode: string,
  entityType: string,
  entityId: string,
  summary: string
) => AuditLogEntry;

function validateSuratJalanRollsWarehouseAccess(
  state: AloraDataset,
  actor: UserProfile,
  sj: SuratJalanRetur,
): ActionResult<true> {
  const idSet = new Set(sj.rollIds);
  const sjRolls = state.fabricRolls.filter((r) => idSet.has(r.id));
  for (const roll of sjRolls) {
    const rollWhId = resolveEntityWarehouseId(roll.warehouseId, state.warehouses);
    const whAccess = validateActorWarehouseAccess(
      actor,
      rollWhId,
      state.warehouses,
      'Mengubah status Surat Jalan Retur',
    );
    if (!whAccess.ok) {
      return { ok: false, message: whAccess.message };
    }
  }
  return { ok: true, message: 'OK', data: true };
}

export function applyCreateSuratJalanReturAction(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { supplierName: string; rollIds: string[]; notes?: string },
  makeAuditLogFn: MakeAuditLogFn
): ActionResult<{ next: AloraDataset; sj: SuratJalanRetur }> {
  if (!actor || !hasRoleCapability(actor, 'admin_gudang')) {
    return { ok: false, message: 'Penerbitan Surat Jalan Retur hanya diizinkan untuk Admin Gudang.' };
  }
  const uniqueRollIds = Array.from(new Set(params.rollIds));
  if (uniqueRollIds.length === 0) {
    return { ok: false, message: 'Pilih minimal 1 roll berstatus Di Rak Retur.' };
  }
  const idSet = new Set(uniqueRollIds);
  const rolls = state.fabricRolls.filter((r) => idSet.has(r.id));
  if (rolls.length !== idSet.size) {
    return { ok: false, message: 'Sebagian data roll retur tidak ditemukan.' };
  }
  const awaitingPickup = rolls.find((r) => r.status === 'menunggu_terima_retur');
  if (awaitingPickup) {
    return {
      ok: false,
      message: `Roll ${awaitingPickup.qrCode} masih berstatus Menunggu Dijemput (Retur) di Ruang Produksi. Lakukan Scan Masuk ke Rak Retur terlebih dahulu sebelum menerbitkan Surat Jalan Retur.`,
    };
  }
  if (rolls.some((r) => r.status !== 'karantina_retur')) {
    return { ok: false, message: 'Hanya roll berstatus Di Rak Retur yang bisa dibuatkan Surat Jalan Retur.' };
  }
  if (rolls.some((r) => Boolean(r.sjReturId))) {
    return { ok: false, message: 'Roll terpilih sudah terdaftar pada Surat Jalan Retur aktif.' };
  }
  const normalizeSupplier = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
  const firstSupplier = rolls[0].supplierName.trim();
  const firstSupplierKey = normalizeSupplier(rolls[0].supplierName);
  const requestedSupplierKey = normalizeSupplier(params.supplierName);
  if (
    rolls.some((r) => normalizeSupplier(r.supplierName) !== firstSupplierKey) ||
    (requestedSupplierKey.length > 0 && requestedSupplierKey !== firstSupplierKey)
  ) {
    return {
      ok: false,
      message: 'Satu Surat Jalan Retur hanya boleh memuat roll dari supplier yang sama.',
    };
  }
  for (const roll of rolls) {
    const rollWhId = resolveEntityWarehouseId(roll.warehouseId, state.warehouses);
    const whAccess = validateActorWarehouseAccess(
      actor,
      rollWhId,
      state.warehouses,
      'Pembuatan Surat Jalan Retur',
    );
    if (!whAccess.ok) {
      return { ok: false, message: whAccess.message };
    }
  }

  const now = new Date().toISOString();
  const { code: sjNumber } = allocateNextSequentialCode(
    state.suratJalanReturs.map((s) => s.sjNumber),
    (seq) => `SJR-ALR-${String(seq).padStart(4, '0')}`,
    state.suratJalanReturs.length + 1
  );
  const sj: SuratJalanRetur = {
    id: createUniqueEntityId('sjr', new Set(state.suratJalanReturs.map((s) => s.id))),
    sjNumber,
    supplierName: firstSupplier,
    status: 'karantina_retur',
    settlementType: 'pending',
    settlementAmountRp: 0,
    rollIds: uniqueRollIds,
    notes: params.notes,
    createdAt: now,
  };

  const nextRolls = state.fabricRolls.map((r) =>
    idSet.has(r.id) ? { ...r, status: 'karantina_retur' as const, sjReturId: sj.id } : r
  );
  const statusLabel = formatSupplierReturnStatus('karantina_retur');
  const log = makeAuditLogFn(
    actor,
    'SURAT_JALAN_RETUR',
    'surat_jalan_retur',
    sj.id,
    `Terbitkan ${sj.sjNumber} ke ${sj.supplierName} (${statusLabel})`
  );
  return {
    ok: true,
    message: `Surat Jalan Retur ${sj.sjNumber} berhasil dibuat.`,
    data: {
      sj,
      next: {
        ...state,
        fabricRolls: nextRolls,
        suratJalanReturs: [sj, ...state.suratJalanReturs],
        auditLogs: [log, ...state.auditLogs],
      },
    },
  };
}

export function applyUpdateSuratJalanStatusAction(
  state: AloraDataset,
  actor: UserProfile | null,
  params: {
    sjId: string;
    status: SupplierReturnStatus;
    settlementType?: SupplierSettlementType;
    settlementAmountRp?: number;
  },
  makeAuditLogFn: MakeAuditLogFn
): ActionResult<AloraDataset> {
  if (!actor) {
    return { ok: false, message: 'Sesi pengguna tidak valid untuk memperbarui status retur.' };
  }
  const sj = state.suratJalanReturs.find((s) => s.id === params.sjId);
  if (!sj) return { ok: false, message: 'Surat Jalan Retur tidak ditemukan.' };

  const now = new Date().toISOString();
  const idSet = new Set(sj.rollIds);

  if (params.status === 'dikirim_ke_supplier') {
    if (!hasRoleCapability(actor, 'admin_gudang')) {
      return {
        ok: false,
        message: 'Tahap 1 (Selesai Dikirim) hanya diizinkan untuk Admin Gudang.',
      };
    }
    if (sj.status !== 'karantina_retur') {
      return {
        ok: false,
        message:
          sj.status === 'dikirim_ke_supplier'
            ? 'Tahap 1 pengiriman sudah diselesaikan sebelumnya.'
            : 'Surat Jalan Retur ini sudah berstatus Selesai Retur.',
      };
    }
    const rollsWhAccess = validateSuratJalanRollsWarehouseAccess(state, actor, sj);
    if (!rollsWhAccess.ok) {
      return { ok: false, message: rollsWhAccess.message };
    }

    const statusLabel = formatSupplierReturnStatus('dikirim_ke_supplier');
    const nextSjs = state.suratJalanReturs.map((s) =>
      s.id === sj.id
        ? { ...s, status: 'dikirim_ke_supplier' as const, shippedAt: now, shippedBy: actor.fullName }
        : s
    );
    const nextRolls = state.fabricRolls.map((r) =>
      idSet.has(r.id) ? { ...r, status: 'dikirim_ke_supplier' as const } : r
    );
    const log = makeAuditLogFn(
      actor,
      'SJ_RETUR_SHIPPED',
      'surat_jalan_retur',
      sj.id,
      `Tahap Gudang selesai dikirim: ${sj.sjNumber} -> ${statusLabel} oleh ${actor.fullName}`
    );
    return {
      ok: true,
      message: `Tahap Gudang selesai dikirim: ${sj.sjNumber} diperbarui menjadi ${statusLabel}.`,
      data: { ...state, fabricRolls: nextRolls, suratJalanReturs: nextSjs, auditLogs: [log, ...state.auditLogs] },
    };
  }

  if (params.status === 'selesai_retur') {
    if (!hasRoleCapability(actor, 'admin_finance')) {
      return {
        ok: false,
        message: 'Tahap 2 (Selesai Penyelesaian) hanya diizinkan untuk Admin Finance.',
      };
    }
    if (sj.status === 'karantina_retur') {
      return {
        ok: false,
        message: 'Tahap 2 ditolak: Admin Gudang wajib menyelesaikan Tahap 1 (Selesai Dikirim) terlebih dahulu.',
      };
    }
    if (sj.status !== 'dikirim_ke_supplier') {
      return { ok: false, message: 'Surat Jalan Retur ini sudah berstatus Selesai Retur.' };
    }
    const rollsWhAccess = validateSuratJalanRollsWarehouseAccess(state, actor, sj);
    if (!rollsWhAccess.ok) {
      return { ok: false, message: rollsWhAccess.message };
    }
    if (!params.settlementType || params.settlementType === 'pending') {
      return {
        ok: false,
        message: 'Pilih skema penutupan dokumen retur (Tutup Dokumen Fisik, Catat Uang Masuk Refund, atau Nota Kredit).',
      };
    }
    const rawAmount = params.settlementAmountRp;
    if (params.settlementType === 'refund') {
      if (typeof rawAmount !== 'number' || !Number.isFinite(rawAmount) || Math.round(rawAmount) < 1) {
        return {
          ok: false,
          message: 'Pencatatan uang masuk refund supplier wajib mengisi nominal minimal Rp 1.',
        };
      }
    } else if (rawAmount !== undefined && (typeof rawAmount !== 'number' || !Number.isFinite(rawAmount) || rawAmount < 0)) {
      return {
        ok: false,
        message: 'Nominal penyelesaian retur tidak boleh bernilai negatif.',
      };
    }

    const confirmedAmount =
      params.settlementType === 'no_settlement' ? 0 : Math.round(rawAmount ?? 0);
    const statusLabel = formatSupplierReturnStatus('selesai_retur');
    const schemeLabel = SETTLEMENT_LABELS[params.settlementType];
    const nextSjs = state.suratJalanReturs.map((s) =>
      s.id === sj.id
        ? {
            ...s,
            status: 'selesai_retur' as const,
            settlementType: params.settlementType!,
            settlementAmountRp: confirmedAmount,
            settledAt: now,
            settledBy: actor.fullName,
          }
        : s
    );
    const nextRolls = state.fabricRolls.map((r) =>
      idSet.has(r.id) ? { ...r, status: 'selesai_retur' as const } : r
    );
    const log = makeAuditLogFn(
      actor,
      'SJ_RETUR_SETTLED',
      'surat_jalan_retur',
      sj.id,
      `Tahap Finance selesai penyelesaian: ${sj.sjNumber} -> ${statusLabel} (${schemeLabel}) oleh ${actor.fullName}`
    );
    return {
      ok: true,
      message: `Tahap Finance selesai penyelesaian: ${sj.sjNumber} diperbarui menjadi ${statusLabel}.`,
      data: { ...state, fabricRolls: nextRolls, suratJalanReturs: nextSjs, auditLogs: [log, ...state.auditLogs] },
    };
  }

  return { ok: false, message: 'Transisi status Surat Jalan Retur tidak diizinkan.' };
}
