import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import { describeFabricRollState } from '../features/gudang-kain/fabricUiHelpers';
import {
  buildScanOutSummaryToast,
  detectOverTargetScanOut,
} from '../features/gudang-kain/spkScanOutHelper';
import type { ActionResult, AuditLogEntry, UserProfile } from '../types';
import { hasRoleCapability, normalizeQrPayload } from '../utils/formatters';
import type { AloraDataset } from './storeTypes';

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
  const allowedMotifs = new Set(
    state.spkMotifs.filter((sm) => sm.spkId === spkId).map((sm) => sm.motifId)
  );
  const normalized = Array.from(new Set(qrCodes.map(normalizeQrPayload).filter(Boolean)));
  if (normalized.length === 0) return { ok: false, message: 'Scan minimal 1 QR roll.' };

  const qrSet = new Set(normalized);
  const matching = state.fabricRolls.filter((r) => qrSet.has(r.qrCode));
  if (matching.length !== normalized.length) {
    return { ok: false, message: 'Sebagian kode QR roll tidak ditemukan.' };
  }

  for (const r of matching) {
    if (r.status !== 'in_stock') {
      return { ok: false, message: describeFabricRollState(r, state.spks, state.suratJalanReturs) };
    }
    if (!allowedMotifs.has(r.motifId)) {
      return { ok: false, message: `Motif roll ${r.qrCode} di luar daftar motif ${spk.spkCode}.` };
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
  const nextRolls = state.fabricRolls.map((r) =>
    qrSet.has(r.qrCode)
      ? {
          ...r,
          status: 'issued_to_cutting' as const,
          spkId,
          yardUsedInSpk: r.yardInitial,
          issuedAt: now,
        }
      : r
  );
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
        { ...state, fabricRolls: nextRolls, auditLogs: [log, ...state.auditLogs] },
        now
      ),
    },
  };
}
