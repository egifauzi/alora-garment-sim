import { cleanDecimalQty } from '../data/seedWarehouses';
import { isRollUsableForSpk } from '../domain/spkRollAndQuarantineMetrics';
import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import { validateRollOrSpkActorAccess } from '../domain/warehouseAccessGuards';
import type { ActionResult, FabricRoll, FabricRollHistoryEntry, ProductionSpk, UserProfile } from '../types';
import { formatFabricRollStatus, formatRp, hasRoleCapability, normalizeQrPayload } from '../utils/formatters';
import { makeAuditLog } from './fabricActions';
import type { AloraDataset, SubmitGelarBatchInspectionPayload } from './storeTypes';

export function appendUniqueSpkId(
  existing: readonly string[] | undefined,
  spkId: string | undefined
): string[] | undefined {
  if (!spkId) return existing ? [...existing] : undefined;
  const set = new Set(existing ?? []);
  set.add(spkId);
  return Array.from(set);
}

export function appendRollHistory(
  existing: readonly FabricRollHistoryEntry[] | undefined,
  entry: FabricRollHistoryEntry
): FabricRollHistoryEntry[] {
  return [...(existing ?? []), entry];
}

export function applyFlagDefectiveRollWithPause(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { qrCode: string; yardReturned: number; defectReason: string }
): ActionResult<{ next: AloraDataset; roll: FabricRoll }> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return { ok: false, message: 'Penandaan roll cacat di meja gelar hanya diizinkan untuk Admin Produksi.' };
  }
  const qr = normalizeQrPayload(params.qrCode);
  const roll = state.fabricRolls.find((r) => r.qrCode === qr);
  if (!roll) return { ok: false, message: `QR roll ${qr} tidak ditemukan.` };
  if (roll.status !== 'issued_to_cutting' && roll.status !== 'consumed_in_spk') {
    return {
      ok: false,
      message: `Roll ${qr} tidak berada di meja gelar/SPK (status: ${formatFabricRollStatus(roll.status)}).`,
    };
  }
  if (!Number.isFinite(params.yardReturned) || params.yardReturned <= 0 || params.yardReturned > roll.yardInitial) {
    return { ok: false, message: `Yard retur harus antara 0.1 s/d ${roll.yardInitial} yard.` };
  }
  if (roll.status === 'consumed_in_spk' && params.yardReturned >= roll.yardInitial) {
    return {
      ok: false,
      message: `Roll ${roll.qrCode} yang sudah dipotong hanya bisa retur sebagian (kurang dari panjang awal ${roll.yardInitial} yard).`,
    };
  }

  const spk = roll.spkId ? state.spks.find((s) => s.id === roll.spkId) : undefined;
  if (spk && (spk.status === 'completed' || spk.status === 'cancelled')) {
    return { ok: false, message: `${spk.spkCode} sudah ${spk.status === 'completed' ? 'selesai' : 'dibatalkan'} sehingga tidak dapat menandai roll cacat.` };
  }
  const whAccess = validateRollOrSpkActorAccess(actor, state.warehouses, { roll, spk, actionLabel: 'Penandaan roll cacat' });
  if (!whAccess.ok) return { ok: false, message: whAccess.message };
  const now = new Date().toISOString();
  const cleanReason = params.defectReason.trim() || 'Cacat pabrik / belang';
  const removedValueRp = Math.round(params.yardReturned * roll.pricePerYardRp);
  const updatedRoll: FabricRoll = {
    ...roll,
    yardReturned: params.yardReturned,
    yardUsedInSpk: cleanDecimalQty(Math.max(0, roll.yardInitial - params.yardReturned)),
    status: 'menunggu_terima_retur',
    rackLocation: 'RUANG-PRODUKSI',
    defectReason: cleanReason,
    returnedAt: now,
    everIssuedSpkIds: appendUniqueSpkId(roll.everIssuedSpkIds, roll.spkId),
    rollHistory: appendRollHistory(roll.rollHistory, {
      at: now, actorName: actor.fullName, action: 'gelar_defective',
      spkId: roll.spkId, spkCode: spk?.spkCode, reason: cleanReason,
      yardRemoved: params.yardReturned, removedValueRp,
    }),
  };

  const nextRolls = state.fabricRolls.map((r) => (r.id === roll.id ? updatedRoll : r));
  if (roll.spkId) {
    const spkMotif = state.spkMotifs.find(
      (m) => m.spkId === roll.spkId && m.motifId === roll.motifId && m.totalCutPcs > 0
    );
    if (spkMotif && updatedRoll.yardUsedInSpk <= 0) {
      const remainingUsableRolls = nextRolls.filter(
        (r) => r.spkId === roll.spkId && r.motifId === spkMotif.motifId && isRollUsableForSpk(r)
      ).length;
      if (remainingUsableRolls <= 0) {
        return {
          ok: false,
          message: `Motif sudah memiliki hasil potong (${spkMotif.totalCutPcs} Pcs) sehingga tidak boleh menyisakan 0 roll terpakai pada ${spk?.spkCode ?? roll.spkId}.`,
        };
      }
    }
  }

  const nextSpks = state.spks.map((s) =>
    spk && s.id === spk.id && s.status !== 'completed' && s.status !== 'cancelled'
      ? { ...s, status: 'ditunda_kain_cacat' as const, pausedAt: s.pausedAt ?? now, pauseReason: cleanReason, updatedAt: now }
      : s
  );

  const log = makeAuditLog(
    actor,
    'REMOVE_DEFECTIVE_ROLL_VALUE',
    'fabric_rolls',
    roll.id,
    `Reject ${roll.qrCode}: ${params.yardReturned} yd • Nilai dikeluarkan dari buku: ${formatRp(removedValueRp)} • Alasan: ${cleanReason}${spk ? ` (${spk.spkCode} Ditunda)` : ''}`
  );
  const next = syncSpkStatuses(
    {
      ...state,
      spks: nextSpks,
      fabricRolls: nextRolls,
      auditLogs: [log, ...state.auditLogs],
    },
    now
  );
  return {
    ok: true,
    message: `Roll ${roll.qrCode} (${params.yardReturned} yd) ditandai Menunggu Dijemput (Retur) & pemakaian SPK dikurangi.`,
    data: { roll: updatedRoll, next },
  };
}

export function applySubmitGelarBatchInspection(
  state: AloraDataset,
  actor: UserProfile | null,
  payload: SubmitGelarBatchInspectionPayload
): ActionResult<{ next: AloraDataset; processedCount: number; paused: boolean }> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return { ok: false, message: 'Pemeriksaan gelar kain hanya diizinkan untuk Admin Produksi.' };
  }
  const spk = state.spks.find((s) => s.id === payload.spkId);
  if (!spk) return { ok: false, message: 'SPK tidak ditemukan.' };
  if (spk.status === 'completed' || spk.status === 'cancelled') {
    return { ok: false, message: `${spk.spkCode} sudah selesai atau dibatalkan.` };
  }
  const spkAccess = validateRollOrSpkActorAccess(actor, state.warehouses, { spk, actionLabel: 'Pemeriksaan meja gelar' });
  if (!spkAccess.ok) return { ok: false, message: spkAccess.message };
  if (payload.items.length === 0) {
    return { ok: false, message: 'Pilih minimal 1 roll kain pada meja gelar untuk diproses.' };
  }

  const seenRollIds = new Set<string>();
  const resolvedItems: Array<{ roll: FabricRoll; item: SubmitGelarBatchInspectionPayload['items'][number] }> = [];
  for (const item of payload.items) {
    const cleanQr = item.qrCode ? normalizeQrPayload(item.qrCode) : undefined;
    const roll = item.rollId
      ? state.fabricRolls.find((r) => r.id === item.rollId)
      : cleanQr
        ? state.fabricRolls.find((r) => r.qrCode === cleanQr)
        : undefined;
    if (!roll) {
      return { ok: false, message: `Roll ${cleanQr ?? item.rollId ?? ''} tidak ditemukan.` };
    }
    if (seenRollIds.has(roll.id)) {
      return { ok: false, message: `Roll ${roll.qrCode} duplikat dalam satu pengajuan meja gelar.` };
    }
    seenRollIds.add(roll.id);

    if (item.disposition === 'hold_on_floor') {
      return {
        ok: false,
        message: `Opsi Tahan Sementara di Ruang Produksi sudah dinonaktifkan untuk roll ${roll.qrCode}. Pilih "Bagus — Kembalikan ke Rak Gudang" agar roll dipindai kembali ke rak.`,
      };
    }
    if (item.disposition === 'redirect_to_spk') {
      return {
        ok: false,
        message: `Opsi Alihkan ke SPK Lain dari Meja Gelar sudah dinonaktifkan untuk roll ${roll.qrCode}. Kembalikan roll bagus ke rak gudang terlebih dahulu, lalu lakukan Scan Keluar ke SPK tujuan.`,
      };
    }

    if (roll.status === 'consumed_in_spk') {
      if (item.disposition !== 'defective_return_supplier') {
        return {
          ok: false,
          message: `Roll ${roll.qrCode} sudah dipotong (Terpakai SPK) sehingga tidak dapat dikembalikan utuh ke rak gudang.`,
        };
      }
      if (roll.spkId !== spk.id) {
        return {
          ok: false,
          message: `Roll ${roll.qrCode} tidak terdaftar pada ${spk.spkCode}.`,
        };
      }
    } else {
      const belongsActive = roll.spkId === spk.id && roll.status === 'issued_to_cutting';
      const belongsHeld =
        roll.status === 'ditahan_meja_gelar' &&
        (roll.spkId === spk.id || roll.previousSpkIdBeforeReturn === spk.id);
      if (!belongsActive && !belongsHeld) {
        return {
          ok: false,
          message: `Roll ${roll.qrCode} tidak berada pada antrean meja gelar ${spk.spkCode} (status: ${formatFabricRollStatus(roll.status)}).`,
        };
      }
    }
    if (roll.yardReturned > 0) {
      return { ok: false, message: `Roll ${roll.qrCode} sudah tercatat retur sebagian (${roll.yardReturned} yd).` };
    }
    const rollAccess = validateRollOrSpkActorAccess(actor, state.warehouses, { roll, actionLabel: 'Pemeriksaan meja gelar' });
    if (!rollAccess.ok) return { ok: false, message: rollAccess.message };
    resolvedItems.push({ roll, item });
  }

  const now = new Date().toISOString();
  const updatedById = new Map<string, FabricRoll>();
  const defectReasons: string[] = [];
  const defectAuditItems: string[] = [];

  for (const { roll, item } of resolvedItems) {
    const reasonText = (item.reason ?? item.defectReason ?? item.returnReason ?? item.holdReason ?? '').trim();
    const everIds = appendUniqueSpkId(roll.everIssuedSpkIds, spk.id);

    if (item.disposition === 'defective_return_supplier') {
      const yardRet = item.yardReturned !== undefined ? item.yardReturned : roll.yardInitial;
      if (!Number.isFinite(yardRet) || yardRet <= 0 || yardRet > roll.yardInitial) {
        return { ok: false, message: `Yard retur roll ${roll.qrCode} harus antara 0.1 s/d ${roll.yardInitial} yard.` };
      }
      if (roll.status === 'consumed_in_spk' && yardRet >= roll.yardInitial) {
        return {
          ok: false,
          message: `Roll ${roll.qrCode} yang sudah dipotong hanya bisa retur sebagian (kurang dari panjang awal ${roll.yardInitial} yard).`,
        };
      }
      const defReason = reasonText || 'Cacat kain ditemukan saat gelar';
      const removedValueRp = Math.round(yardRet * roll.pricePerYardRp);
      defectReasons.push(`${roll.qrCode}: ${defReason}`);
      defectAuditItems.push(`${roll.qrCode} (${yardRet} yd, Nilai dikeluarkan dari buku: ${formatRp(removedValueRp)}, Alasan: ${defReason})`);
      updatedById.set(roll.id, {
        ...roll,
        spkId: spk.id,
        status: 'menunggu_terima_retur',
        rackLocation: 'RUANG-PRODUKSI',
        yardReturned: yardRet,
        yardUsedInSpk: cleanDecimalQty(Math.max(0, roll.yardInitial - yardRet)),
        defectReason: defReason,
        returnedAt: now,
        everIssuedSpkIds: everIds,
        rollHistory: appendRollHistory(roll.rollHistory, {
          at: now, actorName: actor.fullName, action: 'gelar_defective',
          spkId: spk.id, spkCode: spk.spkCode, reason: defReason,
          yardRemoved: yardRet, removedValueRp,
        }),
      });
    } else {
      const retReason = reasonText || 'Roll utuh dikembalikan ke rak dari meja gelar';
      updatedById.set(roll.id, {
        ...roll,
        status: 'menunggu_kembali_rak',
        spkId: undefined,
        previousSpkIdBeforeReturn: spk.id,
        returnToRackReason: retReason,
        yardUsedInSpk: 0,
        yardReturned: 0,
        everIssuedSpkIds: everIds,
        rollHistory: appendRollHistory(roll.rollHistory, {
          at: now,
          actorName: actor.fullName,
          action: 'gelar_return_to_rack',
          spkId: spk.id,
          spkCode: spk.spkCode,
          reason: retReason,
        }),
      });
    }
  }

  const nextRolls = state.fabricRolls.map((r) => updatedById.get(r.id) ?? r);

  // Guard: never leave 0 usable rolls on a motif that already has cut pieces!
  for (const sm of state.spkMotifs.filter((m) => m.spkId === spk.id && m.totalCutPcs > 0)) {
    const remainingUsedRolls = nextRolls.filter(
      (r) => r.spkId === spk.id && r.motifId === sm.motifId && isRollUsableForSpk(r)
    ).length;
    if (remainingUsedRolls <= 0) {
      return {
        ok: false,
        message: `Motif sudah memiliki hasil potong (${sm.totalCutPcs} Pcs) sehingga tidak boleh menyisakan 0 roll terpakai pada ${spk.spkCode}.`,
      };
    }
  }

  const shouldPause = defectReasons.length > 0;
  const nextSpks: ProductionSpk[] = state.spks.map((s) => {
    if (s.id === spk.id && shouldPause) {
      return {
        ...s,
        status: 'ditunda_kain_cacat',
        pausedAt: s.pausedAt ?? now,
        pauseReason: defectReasons.join('; '),
        updatedAt: now,
      };
    }
    return s;
  });

  const log = makeAuditLog(
    actor,
    shouldPause ? 'REMOVE_DEFECTIVE_ROLL_VALUE' : 'GELAR_BATCH_INSPECTION',
    'production_spk',
    spk.id,
    `Inspeksi meja gelar ${spk.spkCode}: ${resolvedItems.length} roll diproses${shouldPause ? ` — SPK Ditunda (Kain Cacat) | ${defectAuditItems.join('; ')}` : ''}`
  );
  const next = syncSpkStatuses(
    { ...state, spks: nextSpks, fabricRolls: nextRolls, auditLogs: [log, ...state.auditLogs] },
    now
  );
  return {
    ok: true,
    message: `Pemeriksaan meja gelar ${spk.spkCode} berhasil memproses ${resolvedItems.length} roll${shouldPause ? ' (SPK ditunda menunggu pengganti)' : ''}.`,
    data: { next, processedCount: resolvedItems.length, paused: shouldPause },
  };
}
