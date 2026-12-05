import { resolveRepeatOrderMotif } from '../domain/quotaGuards';
import { describeFabricRollState } from '../features/gudang-kain/fabricUiHelpers';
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
import {
  formatSupplierReturnStatus,
  normalizeQrPayload,
} from '../utils/formatters';
import type { AloraDataset, ReceiveFabricRollsPayload } from './storeTypes';

export function makeAuditLog(
  actor: UserProfile | null,
  actionCode: string,
  entityType: string,
  entityId: string,
  summary: string
): AuditLogEntry {
  return {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
  description?: string
): ActionResult<{ next: AloraDataset; fabricType: FabricType }> {
  const cleanCode = code.trim().toUpperCase();
  const cleanName = name.trim();
  if (!cleanCode && !cleanName) {
    return { ok: false, message: 'Kode dan nama jenis kain wajib diisi.' };
  }
  if (!cleanCode) {
    return { ok: false, message: 'Kode jenis kain wajib diisi.' };
  }
  if (!cleanName) {
    return { ok: false, message: 'Nama jenis kain wajib diisi.' };
  }
  const duplicate = state.fabricTypes.find(
    (item) => item.code.trim().toUpperCase() === cleanCode
  );
  if (duplicate) {
    return {
      ok: false,
      message:
        duplicate.isActive === false
          ? `Kode jenis bahan ${cleanCode} sudah terdaftar di Arsip (${duplicate.name}). Pulihkan melalui Kelola Bahan.`
          : `Kode jenis bahan ${cleanCode} sudah digunakan oleh ${duplicate.name}.`,
    };
  }
  const ft: FabricType = {
    id: `ft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    code: cleanCode,
    name: cleanName,
    description,
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  return {
    ok: true,
    message: `Jenis kain ${ft.name} ditambahkan.`,
    data: { fabricType: ft, next: { ...state, fabricTypes: [...state.fabricTypes, ft] } },
  };
}

export function applyDeleteFabricType(
  state: AloraDataset,
  actor: UserProfile | null,
  fabricTypeId: string
): ActionResult<AloraDataset> {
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
  payload: ReceiveFabricRollsPayload
): ActionResult<{ next: AloraDataset; motif: FabricMotif; rolls: FabricRoll[] }> {
  const fType = state.fabricTypes.find((t) => t.id === payload.fabricTypeId);
  if (!fType) return { ok: false, message: 'Jenis kain tidak ditemukan.' };
  if (fType.isActive === false) {
    return { ok: false, message: 'Jenis bahan ini sedang diarsipkan. Pulihkan dari Kelola Bahan untuk input kain baru.' };
  }
  if (!payload.motifName.trim()) return { ok: false, message: 'Nama motif wajib diisi.' };

  const hasCustomYards = Array.isArray(payload.rollYards) && payload.rollYards.length > 0;
  const yardList = hasCustomYards
    ? payload.rollYards!
    : Array.from({ length: payload.rollCount }, () => payload.yardPerRoll);

  if (yardList.length <= 0 || yardList.some((y) => !Number.isFinite(y) || y <= 0)) {
    return { ok: false, message: 'Jumlah roll dan yard per roll harus > 0.' };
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
      id: `mtf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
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

  const maxQrSeq = state.fabricRolls.reduce((mx, r) => {
    const num = Number.parseInt(r.qrCode.replace(/\D/g, ''), 10);
    return Number.isFinite(num) ? Math.max(mx, num) : mx;
  }, 0);
  const baseSeq = Math.max(state.fabricRolls.length + 1, maxQrSeq + 1);
  const uidSalt = Math.random().toString(36).slice(2, 5);
  const newRolls: FabricRoll[] = yardList.map((yardVal, i) => ({
    id: `roll-${Date.now()}-${uidSalt}-${i}`,
    qrCode: normalizeQrPayload(`ALR-R-${String(baseSeq + i).padStart(6, '0')}`),
    motifId: targetMotif.id,
    rollNumber: res.startRollNumber + i,
    supplierName: payload.supplierName.trim() || 'Supplier Kain',
    rackLocation: payload.rackLocation.trim() || 'RAK-A1',
    yardInitial: yardVal,
    yardUsedInSpk: 0,
    yardReturned: 0,
    pricePerYardRp: Math.max(0, payload.pricePerYardRp),
    priceStatus: payload.priceStatus ?? 'confirmed',
    status: 'pending_scan_in',
    receivedAt: now,
  }));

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
  rackLocation?: string
): ActionResult<{ next: AloraDataset; count: number }> {
  const normalized = Array.from(new Set(qrCodes.map(normalizeQrPayload).filter(Boolean)));
  if (normalized.length === 0) return { ok: false, message: 'Tidak ada QR roll yang di-scan.' };
  const qrSet = new Set(normalized);
  const matching = state.fabricRolls.filter((r) => qrSet.has(r.qrCode));
  if (matching.length !== normalized.length) {
    return { ok: false, message: 'Sebagian kode QR roll tidak terdaftar di sistem.' };
  }
  const invalid = matching.find((r) => r.status !== 'pending_scan_in');
  if (invalid) {
    return {
      ok: false,
      message: describeFabricRollState(invalid, state.spks, state.suratJalanReturs),
    };
  }

  const now = new Date().toISOString();
  const nextRolls = state.fabricRolls.map((r) =>
    qrSet.has(r.qrCode)
      ? { ...r, status: 'in_stock' as const, rackLocation: rackLocation?.trim() || r.rackLocation, scannedInAt: now }
      : r
  );
  const log = makeAuditLog(actor, 'SCAN_IN_FABRIC', 'fabric_rolls', normalized[0], `Scan-In ${normalized.length} roll kain`);
  return {
    ok: true,
    message: `${normalized.length} roll kain berhasil Scan-In ke stok gudang.`,
    data: { count: normalized.length, next: { ...state, fabricRolls: nextRolls, auditLogs: [log, ...state.auditLogs] } },
  };
}

export function applyScanOutRollsToSpk(
  state: AloraDataset,
  actor: UserProfile | null,
  spkId: string,
  qrCodes: string[]
): ActionResult<{ next: AloraDataset; count: number }> {
  const spk = state.spks.find((s) => s.id === spkId);
  if (!spk) return { ok: false, message: 'SPK tidak ditemukan.' };
  const allowedMotifs = new Set(state.spkMotifs.filter((sm) => sm.spkId === spkId).map((sm) => sm.motifId));
  const normalized = Array.from(new Set(qrCodes.map(normalizeQrPayload).filter(Boolean)));
  if (normalized.length === 0) return { ok: false, message: 'Scan minimal 1 QR roll.' };

  const qrSet = new Set(normalized);
  const matching = state.fabricRolls.filter((r) => qrSet.has(r.qrCode));
  if (matching.length !== normalized.length) return { ok: false, message: 'Sebagian kode QR roll tidak ditemukan.' };

  for (const r of matching) {
    if (r.status !== 'in_stock') {
      return { ok: false, message: describeFabricRollState(r, state.spks, state.suratJalanReturs) };
    }
    if (!allowedMotifs.has(r.motifId)) return { ok: false, message: `Motif roll ${r.qrCode} di luar daftar motif ${spk.spkCode}.` };
  }

  const now = new Date().toISOString();
  const nextRolls = state.fabricRolls.map((r) =>
    qrSet.has(r.qrCode)
      ? { ...r, status: 'issued_to_cutting' as const, spkId, yardUsedInSpk: r.yardInitial, issuedAt: now }
      : r
  );
  const nextSpks = state.spks.map((s) =>
    s.id === spkId && s.status === 'planned' ? { ...s, status: 'cutting' as const, updatedAt: now } : s
  );
  const log = makeAuditLog(actor, 'SCAN_OUT_FABRIC_SPK', 'production_spk', spkId, `Scan-Out ${normalized.length} roll ke ${spk.spkCode}`);
  return {
    ok: true,
    message: `${normalized.length} roll berhasil dikeluarkan ke Meja Gelar ${spk.spkCode}.`,
    data: { count: normalized.length, next: { ...state, fabricRolls: nextRolls, spks: nextSpks, auditLogs: [log, ...state.auditLogs] } },
  };
}

export function applyCreateSuratJalanRetur(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { supplierName: string; rollIds: string[]; notes?: string }
): ActionResult<{ next: AloraDataset; sj: SuratJalanRetur }> {
  if (params.rollIds.length === 0) return { ok: false, message: 'Pilih minimal 1 roll berstatus Karantina Retur.' };
  const idSet = new Set(params.rollIds);
  const rolls = state.fabricRolls.filter((r) => idSet.has(r.id));
  if (rolls.some((r) => r.status !== 'karantina_retur')) {
    return { ok: false, message: 'Hanya roll berstatus Karantina Retur yang bisa dikirim ke supplier.' };
  }

  const now = new Date().toISOString();
  const seq = state.suratJalanReturs.length + 1;
  const sj: SuratJalanRetur = {
    id: `sjr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sjNumber: `SJR-ALR-${String(seq).padStart(4, '0')}`,
    supplierName: params.supplierName.trim() || rolls[0].supplierName,
    status: 'dikirim_ke_supplier',
    settlementType: 'pending',
    settlementAmountRp: rolls.reduce((s, r) => s + r.yardReturned * r.pricePerYardRp, 0),
    rollIds: params.rollIds,
    notes: params.notes,
    shippedAt: now,
    createdAt: now,
  };

  const nextRolls = state.fabricRolls.map((r) =>
    idSet.has(r.id) ? { ...r, status: 'dikirim_ke_supplier' as const, sjReturId: sj.id } : r
  );
  const log = makeAuditLog(actor, 'SURAT_JALAN_RETUR', 'surat_jalan_retur', sj.id, `Cetak ${sj.sjNumber} ke ${sj.supplierName}`);
  return {
    ok: true,
    message: `Surat Jalan Retur ${sj.sjNumber} berhasil dibuat.`,
    data: { sj, next: { ...state, fabricRolls: nextRolls, suratJalanReturs: [sj, ...state.suratJalanReturs], auditLogs: [log, ...state.auditLogs] } },
  };
}

export function applyUpdateSuratJalanStatus(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { sjId: string; status: SupplierReturnStatus; settlementType?: SupplierSettlementType; settlementAmountRp?: number }
): ActionResult<AloraDataset> {
  const sj = state.suratJalanReturs.find((s) => s.id === params.sjId);
  if (!sj) return { ok: false, message: 'Surat Jalan Retur tidak ditemukan.' };
  const now = new Date().toISOString();
  const idSet = new Set(sj.rollIds);

  const nextSjs = state.suratJalanReturs.map((s) =>
    s.id === sj.id
      ? {
          ...s,
          status: params.status,
          settlementType: params.settlementType ?? s.settlementType,
          settlementAmountRp: params.settlementAmountRp ?? s.settlementAmountRp,
          settledAt: params.status === 'selesai_retur' ? now : s.settledAt,
        }
      : s
  );
  const nextRolls = state.fabricRolls.map((r) => (idSet.has(r.id) ? { ...r, status: params.status } : r));
  const statusLabel = formatSupplierReturnStatus(params.status);
  const log = makeAuditLog(actor, 'UPDATE_RETUR_SUPPLIER', 'surat_jalan_retur', sj.id, `Update ${sj.sjNumber} -> ${statusLabel}`);
  return {
    ok: true,
    message: `Status retur ${sj.sjNumber} diperbarui menjadi ${statusLabel}.`,
    data: { ...state, fabricRolls: nextRolls, suratJalanReturs: nextSjs, auditLogs: [log, ...state.auditLogs] },
  };
}
