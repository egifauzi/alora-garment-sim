import { resolveEntityWarehouseId, validateWarehouseForAsset } from '../data/seedWarehouses';
import { isRejectRackCode, isReturRackCode } from '../domain/spkRollAndQuarantineMetrics';
import {
  resolveActorScopedDefaultWarehouseId,
  validateActorWarehouseAccess,
} from '../domain/warehouseAccessGuards';
import type {
  ActionResult,
  AuditLogEntry,
  FabricRoll,
  UserProfile,
  WarehouseSite,
} from '../types';
import {
  formatFabricRollStatus,
  hasRoleCapability,
  normalizeQrPayload,
} from '../utils/formatters';
import type { AloraDataset, ScanInFabricRollsOptions } from './storeTypes';

type MakeAuditLogFn = (
  actor: UserProfile | null,
  actionCode: string,
  entityType: string,
  entityId: string,
  summary: string,
) => AuditLogEntry;

/**
 * Anti-mix guard for good stock rolls (`supplier_receipt` & `return_from_gelar`):
 * rejects storing good rolls in `RETUR` or `REJECT` racks, or in a rack occupied by `karantina_retur` rolls.
 */
export function validateStockRackNotRetur(
  rackLocation: string | undefined,
  existingRolls: readonly FabricRoll[],
  warehouseId?: string,
  warehouses?: readonly WarehouseSite[],
): ActionResult<true> {
  const cleanRack = (rackLocation ?? '').trim().toUpperCase();
  if (!cleanRack) {
    return { ok: true, message: 'OK', data: true };
  }
  if (isReturRackCode(cleanRack) || /KARANTINA/i.test(cleanRack)) {
    return {
      ok: false,
      message: `Roll kain bagus tidak boleh disimpan di rak khusus retur (${cleanRack}). Gunakan rak stok kain bagus (mis. BP-A1).`,
    };
  }
  if (isRejectRackCode(cleanRack)) {
    return {
      ok: false,
      message: `Roll kain bagus tidak boleh disimpan di area/rak reject (${cleanRack}). Gunakan rak stok kain bagus (mis. BP-A1).`,
    };
  }
  const targetWhId = warehouseId
    ? resolveEntityWarehouseId(warehouseId, warehouses)
    : undefined;
  const occupiedByRetur = existingRolls.some((r) => {
    if (r.status !== 'karantina_retur') return false;
    if (r.rackLocation.trim().toUpperCase() !== cleanRack) return false;
    if (!targetWhId) return true;
    return resolveEntityWarehouseId(r.warehouseId, warehouses) === targetWhId;
  });
  if (occupiedByRetur) {
    return {
      ok: false,
      message: `Rak ${cleanRack} sedang digunakan untuk roll retur supplier. Pisahkan rak stok kain bagus dari rak retur.`,
    };
  }
  return { ok: true, message: 'OK', data: true };
}

/**
 * Scan 2 (`return_defective_gelar`) by Admin Gudang:
 * receives defective rolls (`menunggu_terima_retur`) from Ruang Produksi into a dedicated retur rack (`BP-RETUR-01`).
 */
export function applyScanInDefectiveReturRollsAction(
  state: AloraDataset,
  actor: UserProfile | null,
  qrCodes: string[],
  rackLocation: string | undefined,
  makeAuditLogFn: MakeAuditLogFn,
  options?: ScanInFabricRollsOptions,
): ActionResult<{ next: AloraDataset; count: number }> {
  if (!actor || !hasRoleCapability(actor, 'admin_gudang')) {
    return {
      ok: false,
      message: 'Scan terima roll cacat ke Rak Retur hanya diizinkan untuk Admin Gudang.',
    };
  }
  const normalized = Array.from(new Set(qrCodes.map(normalizeQrPayload).filter(Boolean)));
  if (normalized.length === 0) {
    return { ok: false, message: 'Tidak ada QR roll cacat yang di-scan.' };
  }
  const qrSet = new Set(normalized);
  const matching = state.fabricRolls.filter((r) => qrSet.has(r.qrCode));
  if (matching.length !== normalized.length) {
    return { ok: false, message: 'Sebagian kode QR roll tidak terdaftar di sistem.' };
  }

  const invalid = matching.find((r) => r.status !== 'menunggu_terima_retur');
  if (invalid) {
    if (invalid.status === 'karantina_retur') {
      return {
        ok: false,
        message: `Roll ${invalid.qrCode} sudah diterima di Rak Retur (${invalid.rackLocation}).`,
      };
    }
    return {
      ok: false,
      message: `Roll ${invalid.qrCode} tidak berstatus Menunggu Dijemput (Retur) (status saat ini: ${formatFabricRollStatus(invalid.status)}).`,
    };
  }

  const targetRack = (rackLocation ?? '').trim().toUpperCase();
  if (!targetRack || !isReturRackCode(targetRack) || isRejectRackCode(targetRack)) {
    return {
      ok: false,
      message: `Roll cacat wajib disimpan di rak khusus retur (mis. BP-RETUR-01), terpisah dari rak stok kain bagus${targetRack ? ` (input: ${targetRack})` : ''}.`,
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
      'Scan terima roll cacat ke Rak Retur',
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
          message: `Roll ${r.qrCode} berasal dari gudang lain dan tidak dapat dipindahkan ke gudang berbeda saat Scan Terima Retur.`,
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
    const whAccess = validateActorWarehouseAccess(
      actor,
      whCheck.data.id,
      state.warehouses,
      'Scan terima roll cacat ke Rak Retur',
    );
    if (!whAccess.ok) {
      return { ok: false, message: whAccess.message };
    }
    const occupiedByGoodStock = state.fabricRolls.some(
      (existing) =>
        !qrSet.has(existing.qrCode) &&
        existing.status === 'in_stock' &&
        existing.rackLocation.trim().toUpperCase() === targetRack &&
        resolveEntityWarehouseId(existing.warehouseId, state.warehouses) === whCheck.data!.id,
    );
    if (occupiedByGoodStock) {
      return {
        ok: false,
        message: `Rak ${targetRack} sedang ditempati roll kain bagus (Tersedia di Rak). Gunakan rak khusus retur yang tidak bercampur dengan stok bagus.`,
      };
    }
    targetWhByRollId.set(r.id, whCheck.data.id);
  }

  const now = new Date().toISOString();
  const recvLoc = options?.receivingLocation?.trim() || 'Ruang Produksi';
  const nextRolls: FabricRoll[] = state.fabricRolls.map((r) => {
    if (!qrSet.has(r.qrCode)) return r;
    const spkCode = r.spkId ? state.spks.find((s) => s.id === r.spkId)?.spkCode : undefined;
    return {
      ...r,
      status: 'karantina_retur',
      rackLocation: targetRack,
      warehouseId: targetWhByRollId.get(r.id) ?? r.warehouseId,
      lastReceivingLocation: recvLoc,
      returReceivedAt: now,
      returReceivedBy: actor.fullName,
      rollHistory: [
        ...(r.rollHistory ?? []),
        {
          at: now,
          actorName: actor.fullName,
          action: 'scan_in_retur_rack',
          spkId: r.spkId,
          spkCode,
          receivingLocation: targetRack,
          reason: r.defectReason,
          yardRemoved: r.yardReturned,
        },
      ],
    };
  });

  const log = makeAuditLogFn(
    actor,
    'SCAN_IN_RETUR_RACK',
    'fabric_rolls',
    normalized[0],
    `Terima ${normalized.length} roll cacat dari ${recvLoc} ke Rak Retur ${targetRack}`,
  );

  return {
    ok: true,
    message: `${normalized.length} roll cacat berhasil diterima ke Rak Retur ${targetRack} dan siap dibuatkan Surat Jalan Retur.`,
    data: {
      count: normalized.length,
      next: {
        ...state,
        fabricRolls: nextRolls,
        auditLogs: [log, ...state.auditLogs],
      },
    },
  };
}
