import {
  evaluateSpkCancelEligibility,
  evaluateSpkMotifEditLock,
} from '../domain/spkMotifEditGuards';
import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import type {
  ActionResult,
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
} from '../types';
import { hasRoleCapability } from '../utils/formatters';
import { createUniqueEntityId } from '../utils/idGenerator';
import { makeAuditLog } from './fabricActions';
import type {
  AddMotifToSpkPayload,
  AloraDataset,
  CancelSpkPayload,
  RemoveMotifFromSpkPayload,
  ResumePausedSpkPayload,
  UpdateSpkMotifTargetRollsPayload,
} from './storeTypes';

export { applyDropReturnedSpkMotif } from './spkMotifDropAction';

export function applyAddMotifToSpk(
  state: AloraDataset,
  actor: UserProfile | null,
  payload: AddMotifToSpkPayload
): ActionResult<{ next: AloraDataset; spkMotif: SpkMotifItem }> {
  if (!actor || !hasRoleCapability(actor, 'koordinator_produksi')) {
    return { ok: false, message: 'Perubahan motif SPK hanya diizinkan untuk Koordinator Produksi.' };
  }
  const spk = state.spks.find((s) => s.id === payload.spkId);
  if (!spk) return { ok: false, message: 'SPK tidak ditemukan.' };
  if (spk.status === 'completed' || spk.status === 'cancelled') {
    return { ok: false, message: 'SPK sudah selesai/dibatalkan' };
  }
  const motif = state.fabricMotifs.find((m) => m.id === payload.motifId);
  if (!motif || !motif.isActive) {
    return { ok: false, message: 'Motif kain tidak ditemukan atau sedang nonaktif.' };
  }
  if (state.spkMotifs.some((m) => m.spkId === spk.id && m.motifId === motif.id)) {
    return { ok: false, message: `Motif ${motif.motifCode} — ${motif.motifName} sudah ada pada ${spk.spkCode}.` };
  }
  if (!Number.isInteger(payload.targetRolls) || payload.targetRolls < 1) {
    return { ok: false, message: 'Target roll motif harus bilangan bulat minimal 1 roll.' };
  }

  const now = new Date().toISOString();
  const spkMotif: SpkMotifItem = {
    id: createUniqueEntityId('spkm', new Set(state.spkMotifs.map((m) => m.id))),
    spkId: spk.id,
    motifId: motif.id,
    targetRolls: payload.targetRolls,
    sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 },
    totalCutPcs: 0,
  };
  const log = makeAuditLog(
    actor,
    'ADD_SPK_MOTIF',
    'spk_motifs',
    spkMotif.id,
    `Tambah motif ${motif.motifCode} (${motif.motifName}) target ${payload.targetRolls} roll ke ${spk.spkCode}`
  );
  const next = syncSpkStatuses(
    {
      ...state,
      spks: state.spks.map((s) => (s.id === spk.id ? { ...s, updatedAt: now } : s)),
      spkMotifs: [...state.spkMotifs, spkMotif],
      auditLogs: [log, ...state.auditLogs],
    },
    now
  );
  return {
    ok: true,
    message: `Motif ${motif.motifName} (${payload.targetRolls} roll) ditambahkan ke ${spk.spkCode}.`,
    data: { next, spkMotif },
  };
}

export function applyUpdateSpkMotifTargetRolls(
  state: AloraDataset,
  actor: UserProfile | null,
  payload: UpdateSpkMotifTargetRollsPayload
): ActionResult<{ next: AloraDataset; spkMotif: SpkMotifItem }> {
  if (!actor || !hasRoleCapability(actor, 'koordinator_produksi')) {
    return { ok: false, message: 'Perubahan target roll SPK hanya diizinkan untuk Koordinator Produksi.' };
  }
  const spk = state.spks.find((s) => s.id === payload.spkId);
  const sm = state.spkMotifs.find((m) => m.id === payload.spkMotifId && m.spkId === payload.spkId);
  if (!spk || !sm) return { ok: false, message: 'Data SPK atau motif SPK tidak ditemukan.' };

  const lock = evaluateSpkMotifEditLock(state, payload.spkId, payload.spkMotifId);
  if (!lock.canEditTarget) {
    return { ok: false, message: lock.lockReason ?? 'SPK sudah selesai/dibatalkan' };
  }
  if (!Number.isInteger(payload.targetRolls) || payload.targetRolls < 1) {
    return { ok: false, message: 'Target roll motif harus bilangan bulat minimal 1 roll.' };
  }
  const issued = lock.currentlyIssuedRolls;
  if (payload.targetRolls < issued) {
    return {
      ok: false,
      message: `Tidak bisa diturun di bawah ${issued} karena ${issued} roll sudah keluar dari gudang`,
    };
  }

  const now = new Date().toISOString();
  const motif = state.fabricMotifs.find((m) => m.id === sm.motifId);
  const updatedSm: SpkMotifItem = { ...sm, targetRolls: payload.targetRolls };
  const log = makeAuditLog(
    actor,
    'UPDATE_SPK_MOTIF_TARGET',
    'spk_motifs',
    sm.id,
    `Ubah target roll ${motif?.motifCode ?? sm.motifId} pada ${spk.spkCode}: ${sm.targetRolls} -> ${payload.targetRolls} roll`
  );
  return {
    ok: true,
    message: `Target roll ${motif?.motifName ?? sm.motifId} diperbarui menjadi ${payload.targetRolls} roll.`,
    data: {
      spkMotif: updatedSm,
      next: {
        ...state,
        spks: state.spks.map((s) => (s.id === spk.id ? { ...s, updatedAt: now } : s)),
        spkMotifs: state.spkMotifs.map((m) => (m.id === sm.id ? updatedSm : m)),
        auditLogs: [log, ...state.auditLogs],
      },
    },
  };
}

export function applyRemoveMotifFromSpk(
  state: AloraDataset,
  actor: UserProfile | null,
  payload: RemoveMotifFromSpkPayload
): ActionResult<AloraDataset> {
  if (!actor || !hasRoleCapability(actor, 'koordinator_produksi')) {
    return { ok: false, message: 'Penghapusan motif SPK hanya diizinkan untuk Koordinator Produksi.' };
  }
  const spk = state.spks.find((s) => s.id === payload.spkId);
  const sm = state.spkMotifs.find((m) => m.id === payload.spkMotifId && m.spkId === payload.spkId);
  if (!spk || !sm) return { ok: false, message: 'Data SPK atau motif SPK tidak ditemukan.' };

  const lock = evaluateSpkMotifEditLock(state, payload.spkId, payload.spkMotifId);
  if (!lock.canRemove) {
    return { ok: false, message: lock.lockReason ?? 'Motif tidak dapat dihapus dari SPK.' };
  }

  const now = new Date().toISOString();
  const motif = state.fabricMotifs.find((m) => m.id === sm.motifId);
  const cleanReason = payload.reason?.trim();
  const log = makeAuditLog(
    actor,
    'REMOVE_SPK_MOTIF',
    'spk_motifs',
    sm.id,
    `Hapus motif ${motif?.motifCode ?? sm.motifId} dari ${spk.spkCode}${cleanReason ? ` (${cleanReason})` : ''}`
  );
  const next = syncSpkStatuses(
    {
      ...state,
      spks: state.spks.map((s) => (s.id === spk.id ? { ...s, updatedAt: now } : s)),
      spkMotifs: state.spkMotifs.filter((m) => m.id !== sm.id),
      auditLogs: [log, ...state.auditLogs],
    },
    now
  );
  return {
    ok: true,
    message: `Motif ${motif?.motifName ?? sm.motifId} berhasil dihapus dari ${spk.spkCode}.`,
    data: next,
  };
}

export function applyCancelSpk(
  state: AloraDataset,
  actor: UserProfile | null,
  payload: CancelSpkPayload
): ActionResult<{ next: AloraDataset; spk: ProductionSpk }> {
  if (!actor || !hasRoleCapability(actor, 'koordinator_produksi')) {
    return { ok: false, message: 'Pembatalan SPK hanya diizinkan untuk Koordinator Produksi.' };
  }
  const spk = state.spks.find((s) => s.id === payload.spkId);
  if (!spk) return { ok: false, message: 'SPK tidak ditemukan.' };

  const cleanReason = payload.cancelReason.trim();
  if (!cleanReason) {
    return { ok: false, message: 'Alasan pembatalan SPK wajib diisi.' };
  }

  const elig = evaluateSpkCancelEligibility(state, payload.spkId);
  if (!elig.canCancel) {
    return { ok: false, message: elig.reason ?? 'SPK tidak memenuhi syarat pembatalan.' };
  }

  const now = new Date().toISOString();
  const updatedSpk: ProductionSpk = {
    ...spk,
    status: 'cancelled',
    cancelledAt: now,
    cancelReason: cleanReason,
    updatedAt: now,
  };
  delete updatedSpk.pausedAt;
  delete updatedSpk.pauseReason;

  const log = makeAuditLog(
    actor,
    'CANCEL_SPK',
    'production_spk',
    spk.id,
    `Batalkan ${spk.spkCode}: ${cleanReason}`
  );
  return {
    ok: true,
    message: `${spk.spkCode} berhasil dibatalkan.`,
    data: {
      spk: updatedSpk,
      next: {
        ...state,
        spks: state.spks.map((s) => (s.id === spk.id ? updatedSpk : s)),
        auditLogs: [log, ...state.auditLogs],
      },
    },
  };
}

export function applyResumePausedSpk(
  state: AloraDataset,
  actor: UserProfile | null,
  payload: ResumePausedSpkPayload
): ActionResult<{ next: AloraDataset; spk: ProductionSpk }> {
  if (!actor || !hasRoleCapability(actor, 'koordinator_produksi')) {
    return { ok: false, message: 'Melanjutkan SPK ditunda hanya diizinkan untuk Koordinator Produksi.' };
  }
  const spk = state.spks.find((s) => s.id === payload.spkId);
  if (!spk) return { ok: false, message: 'SPK tidak ditemukan.' };
  if (spk.status !== 'ditunda_kain_cacat') {
    return { ok: false, message: `${spk.spkCode} tidak sedang dalam status Ditunda (Kain Cacat).` };
  }

  const now = new Date().toISOString();
  const hasActiveRolls = state.fabricRolls.some(
    (r) =>
      r.spkId === spk.id &&
      (r.status === 'issued_to_cutting' || r.status === 'consumed_in_spk' || r.yardUsedInSpk > 0)
  );
  const baseSpk: ProductionSpk = {
    ...spk,
    status: hasActiveRolls ? 'cutting' : 'planned',
    updatedAt: now,
  };
  delete baseSpk.pausedAt;
  delete baseSpk.pauseReason;

  const cleanNote = payload.note?.trim();
  const log = makeAuditLog(
    actor,
    'RESUME_PAUSED_SPK',
    'production_spk',
    spk.id,
    `Lanjutkan ${spk.spkCode} dari status Ditunda${cleanNote ? ` (${cleanNote})` : ''}`
  );
  const synced = syncSpkStatuses(
    {
      ...state,
      spks: state.spks.map((s) => (s.id === spk.id ? baseSpk : s)),
      auditLogs: [log, ...state.auditLogs],
    },
    now
  );
  const resumedSpk = synced.spks.find((s) => s.id === spk.id) ?? baseSpk;
  return {
    ok: true,
    message: `${spk.spkCode} berhasil dilanjutkan.`,
    data: { spk: resumedSpk, next: synced },
  };
}
