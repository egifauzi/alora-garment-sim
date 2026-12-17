import { resolveEntityWarehouseId, validateWarehouseForAsset } from '../data/seedWarehouses';
import { areAllActiveSpkMotifsReadyToResume, syncSpkStatuses } from '../domain/spkStatusDerivation';
import { resolveActorScopedDefaultWarehouseId, validateActorWarehouseAccess } from '../domain/warehouseAccessGuards';
import { describeFabricRollState } from '../features/gudang-kain/fabricUiHelpers';
import { buildScanOutSummaryToast, detectOverTargetScanOut } from '../features/gudang-kain/spkScanOutHelper';
import type { ActionResult, AuditLogEntry, FabricRoll, ProductionSpk, UserProfile } from '../types';
import { hasRoleCapability, normalizeQrPayload } from '../utils/formatters';
import { applyScanInDefectiveReturRollsAction, validateStockRackNotRetur } from './fabricReturScanInAction';
import type { AloraDataset, ScanInFabricRollsOptions } from './storeTypes';

export interface ScanOutRollsOptions {
  allowOverTarget?: boolean;
  overTargetReason?: string;
}

export function applyScanOutRollsToSpkAction(
  state: AloraDataset,
  actor: UserProfile | null,
  spkId: string,
  qrCodes: string[],
  makeAuditLogFn: (
    actor: UserProfile | null,
    actionCode: string,
    entityType: string,
    entityId: string,
    summary: string
  ) => AuditLogEntry,
  options?: ScanOutRollsOptions
): ActionResult<{ next: AloraDataset; count: number }> {
  if (!actor || !hasRoleCapability(actor, 'admin_gudang')) {
    return { ok: false, message: 'Scan keluar roll ke SPK hanya diizinkan untuk Admin Gudang.' };
  }
  const spk = state.spks.find((s) => s.id === spkId);
  if (!spk) return { ok: false, message: 'SPK tidak ditemukan.' };
  if (spk.status === 'cancelled' || spk.status === 'completed') {
    return {
      ok: false,
      message: `${spk.spkCode} sudah ${spk.status === 'cancelled' ? 'dibatalkan' : 'selesai'} sehingga tidak dapat menerima Scan-Out roll kain.`,
    };
  }
  const spkWhCheck = validateWarehouseForAsset(
    state.warehouses,
    spk.warehouseId,
    'production_floor',
    { allowFallbackToDefault: spk.warehouseId === undefined },
  );
  if (!spkWhCheck.ok || !spkWhCheck.data) {
    return { ok: false, message: spkWhCheck.message };
  }
  const spkWh = spkWhCheck.data;
  const spkAccess = validateActorWarehouseAccess(
    actor,
    spkWh.id,
    state.warehouses,
    'Scan-Out roll ke SPK',
  );
  if (!spkAccess.ok) {
    return { ok: false, message: spkAccess.message };
  }

  const allowedMotifs = new Set(
    state.spkMotifs.filter((sm) => sm.spkId === spkId && !sm.droppedAt).map((sm) => sm.motifId)
  );
  const normalized = Array.from(new Set(qrCodes.map(normalizeQrPayload).filter(Boolean)));
  if (normalized.length === 0) return { ok: false, message: 'Scan minimal 1 QR roll.' };

  const qrSet = new Set(normalized);
  const matching = state.fabricRolls.filter((r) => qrSet.has(r.qrCode));
  if (matching.length !== normalized.length) {
    return { ok: false, message: 'Sebagian kode QR roll tidak ditemukan.' };
  }

  for (const r of matching) {
    const canIssue =
      r.status === 'in_stock' ||
      r.status === 'menunggu_kembali_rak' ||
      r.status === 'ditahan_meja_gelar';
    if (!canIssue) {
      return { ok: false, message: describeFabricRollState(r, state.spks, state.suratJalanReturs) };
    }
    if (!allowedMotifs.has(r.motifId)) {
      return { ok: false, message: `Motif roll ${r.qrCode} di luar daftar motif ${spk.spkCode}.` };
    }
    const rollWhCheck = validateWarehouseForAsset(state.warehouses, r.warehouseId, 'fabric_roll');
    if (!rollWhCheck.ok || !rollWhCheck.data) {
      return { ok: false, message: rollWhCheck.message };
    }
    if (rollWhCheck.data.id !== spkWh.id) {
      return {
        ok: false,
        message: `Roll ${r.qrCode} berada di gudang ${rollWhCheck.data.name} dan tidak cocok dengan lokasi produksi ${spk.spkCode} (${spkWh.name}). Lakukan transfer antar gudang terlebih dahulu.`,
      };
    }
  }

  const overTargetDetails = detectOverTargetScanOut({
    spkId,
    qrCodes: normalized,
    spkMotifs: state.spkMotifs,
    fabricRolls: state.fabricRolls,
    fabricMotifs: state.fabricMotifs,
  });

  const cleanReason = options?.overTargetReason?.trim() ?? '';
  if (overTargetDetails.length > 0) {
    if (!options?.allowOverTarget) {
      const summary = overTargetDetails
        .map((d) => `${d.motifName} (+${d.overBy} roll)`)
        .join(', ');
      return {
        ok: false,
        message: `Scan-out melebihi target roll SPK (${summary}). Konfirmasi & isi alasan terlebih dahulu.`,
      };
    }
    if (!cleanReason) {
      return {
        ok: false,
        message: 'Alasan wajib diisi untuk scan-out melebihi target roll SPK.',
      };
    }
  }

  const now = new Date().toISOString();
  const nextRolls: FabricRoll[] = state.fabricRolls.map((r) => {
    if (!qrSet.has(r.qrCode)) return r;
    const everIds = Array.from(new Set([...(r.everIssuedSpkIds ?? []), spkId]));
    const updated: FabricRoll = {
      ...r,
      status: 'issued_to_cutting',
      spkId,
      yardUsedInSpk: r.yardInitial,
      yardReturned: 0,
      issuedAt: now,
      everIssuedSpkIds: everIds,
      rollHistory: [
        ...(r.rollHistory ?? []),
        {
          at: now,
          actorName: actor.fullName,
          action: 'scan_out_spk',
          spkId,
          spkCode: spk.spkCode,
        },
      ],
    };
    delete updated.previousSpkIdBeforeReturn;
    delete updated.returnToRackReason;
    return updated;
  });
  const shouldAutoResume =
    spk.status === 'ditunda_kain_cacat' &&
    areAllActiveSpkMotifsReadyToResume(spkId, state.spkMotifs, nextRolls);
  const nextSpks: ProductionSpk[] = shouldAutoResume
    ? state.spks.map((s) => {
        if (s.id !== spkId) return s;
        const resumed: ProductionSpk = { ...s, status: 'cutting', updatedAt: now };
        delete resumed.pausedAt;
        delete resumed.pauseReason;
        return resumed;
      })
    : state.spks;
  const auditSummary =
    overTargetDetails.length > 0
      ? `Scan-Out ${normalized.length} roll ke ${spk.spkCode} (Over-target: ${overTargetDetails
          .map((d) => `${d.motifCode} +${d.overBy}`)
          .join(', ')} — Alasan: ${cleanReason})`
      : `Scan-Out ${normalized.length} roll ke ${spk.spkCode}`;

  const log = makeAuditLogFn(actor, 'SCAN_OUT_FABRIC_SPK', 'production_spk', spkId, auditSummary);
  const toastMessage = buildScanOutSummaryToast({
    spkCode: spk.spkCode,
    scannedCount: normalized.length,
    spkId,
    spkMotifs: state.spkMotifs,
    nextFabricRolls: nextRolls,
    fabricMotifs: state.fabricMotifs,
  });

  return {
    ok: true,
    message: toastMessage,
    data: {
      count: normalized.length,
      next: syncSpkStatuses(
        { ...state, spks: nextSpks, fabricRolls: nextRolls, auditLogs: [log, ...state.auditLogs] },
        now
      ),
    },
  };
}

export function applyScanInFabricRollsAction(
  state: AloraDataset,
  actor: UserProfile | null,
  qrCodes: string[],
  rackLocation: string | undefined,
  makeAuditLogFn: (actor: UserProfile | null, actionCode: string, entityType: string, entityId: string, summary: string) => AuditLogEntry,
  options?: ScanInFabricRollsOptions
): ActionResult<{ next: AloraDataset; count: number }> {
  const entryType = options?.entryType ?? 'supplier_receipt';
  if (entryType === 'return_defective_gelar') {
    return applyScanInDefectiveReturRollsAction(state, actor, qrCodes, rackLocation, makeAuditLogFn, options);
  }
  if (!actor || !hasRoleCapability(actor, 'admin_gudang')) {
    return { ok: false, message: 'Scan masuk roll kain hanya diizinkan untuk Admin Gudang.' };
  }
  const normalized = Array.from(new Set(qrCodes.map(normalizeQrPayload).filter(Boolean)));
  if (normalized.length === 0) return { ok: false, message: 'Tidak ada QR roll yang di-scan.' };
  const qrSet = new Set(normalized);
  const matching = state.fabricRolls.filter((r) => qrSet.has(r.qrCode));
  if (matching.length !== normalized.length) {
    return { ok: false, message: 'Sebagian kode QR roll tidak terdaftar di sistem.' };
  }
  const now = new Date().toISOString();

  if (entryType === 'return_from_gelar') {
    const invalid = matching.find((r) => r.status !== 'menunggu_kembali_rak');
    if (invalid) {
      if (invalid.status === 'issued_to_cutting') {
        const spkCode = invalid.spkId
          ? state.spks.find((s) => s.id === invalid.spkId)?.spkCode
          : undefined;
        return {
          ok: false,
          message: `Roll ${invalid.qrCode} tidak berstatus menunggu kembali ke rak karena sedang aktif/dialihkan di ${spkCode ?? 'Meja Cutting'}.`,
        };
      }
      return {
        ok: false,
        message: `Roll ${invalid.qrCode} bukan roll kembalian dari meja gelar (${describeFabricRollState(invalid, state.spks, state.suratJalanReturs)})`,
      };
    }
    const defaultRollWhId = resolveActorScopedDefaultWarehouseId(actor, state.warehouses, {
      assetKind: 'fabric_roll',
    });
    const targetWhByRollId = new Map<string, string>();
    for (const r of matching) {
      const originAccess = validateActorWarehouseAccess(
        actor,
        r.warehouseId,
        state.warehouses,
        'Scan masuk kembali ke rak',
      );
      if (!originAccess.ok) {
        return { ok: false, message: originAccess.message };
      }
      const requestedWhId = options?.warehouseId?.trim();
      if (r.warehouseId?.trim() && requestedWhId) {
        const originWhId = resolveEntityWarehouseId(r.warehouseId, state.warehouses);
        if (requestedWhId !== originWhId) {
          return {
            ok: false,
            message: `Roll ${r.qrCode} berasal dari gudang lain dan tidak dapat dipindahkan ke gudang berbeda saat Scan-In kembali ke rak. Gunakan Transfer Antar Gudang.`,
          };
        }
      }
      const whCheck = validateWarehouseForAsset(
        state.warehouses,
        options?.warehouseId ?? r.warehouseId,
        'fabric_roll',
        {
          allowFallbackToDefault: options?.warehouseId === undefined,
          fallbackWarehouseId: defaultRollWhId,
        },
      );
      if (!whCheck.ok || !whCheck.data) {
        return { ok: false, message: whCheck.message };
      }
      const whAccess = validateActorWarehouseAccess(actor, whCheck.data.id, state.warehouses, 'Scan masuk kembali ke rak');
      if (!whAccess.ok) return { ok: false, message: whAccess.message };
      const nextRack = rackLocation?.trim() || r.rackLocation;
      const rackCheck = validateStockRackNotRetur(nextRack, state.fabricRolls, whCheck.data.id, state.warehouses);
      if (!rackCheck.ok) return { ok: false, message: rackCheck.message };
      targetWhByRollId.set(r.id, whCheck.data.id);
    }
    const recvLoc = options?.receivingLocation?.trim() || 'Ruang Produksi';
    const nextRolls = state.fabricRolls.map((r) => {
      if (!qrSet.has(r.qrCode)) return r;
      const originSpkId = r.previousSpkIdBeforeReturn ?? r.spkId;
      const prevSpkCode = originSpkId ? state.spks.find((s) => s.id === originSpkId)?.spkCode : undefined;
      return {
        ...r,
        status: 'in_stock' as const,
        spkId: undefined,
        rackLocation: rackLocation?.trim() || r.rackLocation,
        warehouseId: targetWhByRollId.get(r.id) ?? r.warehouseId,
        lastReceivingLocation: recvLoc,
        scannedInAt: now,
        rollHistory: [
          ...(r.rollHistory ?? []),
          { at: now, actorName: actor.fullName, action: 'scan_in_from_gelar' as const, spkId: originSpkId, spkCode: prevSpkCode, receivingLocation: recvLoc },
        ],
      };
    });
    const log = makeAuditLogFn(
      actor,
      'SCAN_IN_RETURN_FROM_GELAR',
      'fabric_rolls',
      normalized[0],
      `Terima kembali ${normalized.length} roll utuh dari ${recvLoc} ke rak gudang`
    );
    return {
      ok: true,
      message: `${normalized.length} roll kembalian dari ${recvLoc} berhasil Scan-In kembali ke rak gudang.`,
      data: {
        count: normalized.length,
        next: { ...state, fabricRolls: nextRolls, auditLogs: [log, ...state.auditLogs] },
      },
    };
  }

  const invalid = matching.find((r) => r.status !== 'pending_scan_in');
  if (invalid) {
    return {
      ok: false,
      message: describeFabricRollState(invalid, state.spks, state.suratJalanReturs),
    };
  }

  const defaultRollWhId = resolveActorScopedDefaultWarehouseId(actor, state.warehouses, {
    assetKind: 'fabric_roll',
  });
  const targetWhByRollId = new Map<string, string>();
  for (const r of matching) {
    const whCheck = validateWarehouseForAsset(
      state.warehouses,
      options?.warehouseId ?? r.warehouseId,
      'fabric_roll',
      {
        allowFallbackToDefault: options?.warehouseId === undefined,
        fallbackWarehouseId: defaultRollWhId,
      },
    );
    if (!whCheck.ok || !whCheck.data) {
      return { ok: false, message: whCheck.message };
    }
    const whAccess = validateActorWarehouseAccess(actor, whCheck.data.id, state.warehouses, 'Scan-In roll kain');
    if (!whAccess.ok) return { ok: false, message: whAccess.message };
    const nextRack = rackLocation?.trim() || r.rackLocation;
    const rackCheck = validateStockRackNotRetur(nextRack, state.fabricRolls, whCheck.data.id, state.warehouses);
    if (!rackCheck.ok) return { ok: false, message: rackCheck.message };
    targetWhByRollId.set(r.id, whCheck.data.id);
  }

  const recvLoc = options?.receivingLocation?.trim();
  const nextRolls = state.fabricRolls.map((r) => {
    if (!qrSet.has(r.qrCode)) return r;
    const nextRack = rackLocation?.trim() || r.rackLocation;
    return {
      ...r,
      status: 'in_stock' as const,
      rackLocation: nextRack,
      warehouseId: targetWhByRollId.get(r.id) ?? r.warehouseId,
      ...(recvLoc ? { lastReceivingLocation: recvLoc } : {}),
      scannedInAt: now,
      rollHistory: [
        ...(r.rollHistory ?? []),
        { at: now, actorName: actor.fullName, action: 'scan_in_supplier' as const, receivingLocation: recvLoc ?? nextRack },
      ],
    };
  });
  const log = makeAuditLogFn(actor, 'SCAN_IN_FABRIC', 'fabric_rolls', normalized[0], `Scan-In ${normalized.length} roll kain`);
  return {
    ok: true,
    message: `${normalized.length} roll kain berhasil Scan-In ke stok gudang.`,
    data: { count: normalized.length, next: { ...state, fabricRolls: nextRolls, auditLogs: [log, ...state.auditLogs] } },
  };
}
