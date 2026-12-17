import { evaluateSpkMotifDropEligibility } from '../domain/spkMotifEditGuards';
import { isRollUsableForSpk } from '../domain/spkRollAndQuarantineMetrics';
import {
  areAllActiveSpkMotifsReadyToResume,
  syncSpkStatuses,
} from '../domain/spkStatusDerivation';
import { validateSpkActorWarehouseAccess } from '../domain/warehouseAccessGuards';
import type {
  ActionResult,
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
} from '../types';
import { hasRoleCapability } from '../utils/formatters';
import { makeAuditLog } from './fabricActions';
import type { AloraDataset, DropReturnedSpkMotifPayload } from './storeTypes';

/**
 * Allows `Koordinator Produksi` to cancel/drop an SPK motif whose rolls were returned 100% defective
 * (or already released back to warehouse rack) with 0 cut pieces and 0 downstream activity,
 * so the remaining active motifs on the SPK can proceed and reach `completed` cleanly (Bug D4).
 */
export function applyDropReturnedSpkMotif(
  state: AloraDataset,
  actor: UserProfile | null,
  payload: DropReturnedSpkMotifPayload,
): ActionResult<{ next: AloraDataset; spkMotif: SpkMotifItem }> {
  if (!actor || !hasRoleCapability(actor, 'koordinator_produksi')) {
    return {
      ok: false,
      message: 'Pembatalan motif SPK (retur penuh) hanya diizinkan untuk Koordinator Produksi.',
    };
  }
  const spk = state.spks.find((s) => s.id === payload.spkId);
  const sm = state.spkMotifs.find(
    (m) => m.id === payload.spkMotifId && m.spkId === payload.spkId,
  );
  if (!spk || !sm) {
    return { ok: false, message: 'Data SPK atau motif SPK tidak ditemukan.' };
  }

  const whAccess = validateSpkActorWarehouseAccess(
    actor,
    spk,
    state.warehouses,
    `Batalkan motif ${spk.spkCode}`,
  );
  if (!whAccess.ok) {
    return { ok: false, message: whAccess.message };
  }

  const eligibility = evaluateSpkMotifDropEligibility(state, payload.spkId, payload.spkMotifId);
  if (!eligibility.canDrop) {
    return {
      ok: false,
      message: eligibility.reason ?? 'Motif tidak memenuhi syarat pembatalan retur penuh.',
    };
  }

  const now = new Date().toISOString();
  const cleanReason =
    payload.reason?.trim() || 'Motif dibatalkan karena seluruh roll diretur ke supplier';
  const motif = state.fabricMotifs.find((m) => m.id === sm.motifId);
  const updatedSm: SpkMotifItem = {
    ...sm,
    droppedAt: now,
    droppedReason: cleanReason,
  };
  const nextSpkMotifs = state.spkMotifs.map((m) => (m.id === sm.id ? updatedSm : m));

  const canResumeFromPause =
    spk.status === 'ditunda_kain_cacat' &&
    areAllActiveSpkMotifsReadyToResume(spk.id, nextSpkMotifs, state.fabricRolls);
  const hasUsableRolls = state.fabricRolls.some(
    (r) => r.spkId === spk.id && isRollUsableForSpk(r),
  );

  const nextSpks: ProductionSpk[] = state.spks.map((s) => {
    if (s.id !== spk.id) return s;
    if (!canResumeFromPause) {
      return { ...s, updatedAt: now };
    }
    const resumed: ProductionSpk = {
      ...s,
      status: hasUsableRolls ? 'cutting' : 'planned',
      updatedAt: now,
    };
    delete resumed.pausedAt;
    delete resumed.pauseReason;
    return resumed;
  });

  const log = makeAuditLog(
    actor,
    'DROP_SPK_MOTIF',
    'spk_motifs',
    sm.id,
    `Batalkan motif ${motif?.motifCode ?? sm.motifId} (${motif?.motifName ?? sm.motifId}) pada ${spk.spkCode}: ${cleanReason}`,
  );

  const next = syncSpkStatuses(
    {
      ...state,
      spks: nextSpks,
      spkMotifs: nextSpkMotifs,
      auditLogs: [log, ...state.auditLogs],
    },
    now,
  );

  return {
    ok: true,
    message: `Motif ${motif?.motifName ?? sm.motifId} pada ${spk.spkCode} berhasil dibatalkan (retur penuh).`,
    data: { next, spkMotif: updatedSm },
  };
}
