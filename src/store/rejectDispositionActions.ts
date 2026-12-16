import {
  REJECT_DISPOSITION_LABELS,
  type ActionResult, type GarmentSize, type RejectDispositionStatus,
  type RejectInventoryRecord, type UserProfile,
} from '../types';
import { hasRoleCapability } from '../utils/formatters';
import { allocateNextSequentialCode, createUniqueEntityId } from '../utils/idGenerator';
import { makeAuditLog } from './fabricActions';
import type { AloraDataset, UpdateRejectDispositionPayload } from './storeTypes';

const VALID_REJECT_STATUSES = new Set<RejectDispositionStatus>(
  Object.keys(REJECT_DISPOSITION_LABELS) as RejectDispositionStatus[],
);

export function createRejectInventoryRecord(params: {
  existingRecords: readonly RejectInventoryRecord[];
  qcInspectionId: string;
  spkId: string;
  spkMotifId: string;
  sewingAssignmentId: string;
  workerId: string;
  qtyPcs: number;
  sizeBreakdown?: Partial<Record<GarmentSize, number>>;
  storageLocation?: string;
  reasonNote?: string;
  nowIso: string;
  updatedBy?: string;
}): RejectInventoryRecord {
  let maxSeq = 0;
  for (const rec of params.existingRecords) {
    const match = /^REJ-(\d+)$/i.exec(rec.rejectCode.trim());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
    }
  }
  const alloc = allocateNextSequentialCode(
    params.existingRecords.map((r) => r.rejectCode),
    (seq) => `REJ-${String(seq).padStart(5, '0')}`,
    Math.max(params.existingRecords.length + 1, maxSeq + 1),
  );
  const id = createUniqueEntityId('rej', new Set(params.existingRecords.map((r) => r.id)));
  const cleanLocation = params.storageLocation?.trim().toUpperCase() || 'KARANTINA-REJECT';
  const cleanReason = params.reasonNote?.trim() || undefined;
  const hasSizes = Boolean(
    params.sizeBreakdown && Object.values(params.sizeBreakdown).some((qty) => (qty ?? 0) > 0),
  );
  return {
    id,
    rejectCode: alloc.code,
    qcInspectionId: params.qcInspectionId,
    spkId: params.spkId,
    spkMotifId: params.spkMotifId,
    sewingAssignmentId: params.sewingAssignmentId,
    workerId: params.workerId,
    qtyPcs: params.qtyPcs,
    ...(hasSizes ? { sizeBreakdown: params.sizeBreakdown } : {}),
    storageLocation: cleanLocation,
    dispositionStatus: 'di_karantina',
    ...(cleanReason ? { reasonNote: cleanReason } : {}),
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
    ...(params.updatedBy ? { updatedBy: params.updatedBy } : {}),
  };
}

export function applyUpdateRejectDisposition(
  state: AloraDataset,
  actor: UserProfile | null,
  params: UpdateRejectDispositionPayload,
): ActionResult<{ next: AloraDataset; record: RejectInventoryRecord }> {
  if (!actor || (!hasRoleCapability(actor, 'admin_produksi') && !hasRoleCapability(actor, 'admin_gudang'))) {
    return { ok: false, message: 'Pengaturan disposisi reject hanya diizinkan untuk Admin Produksi atau Admin Gudang.' };
  }
  const existing = state.rejectRecords.find((r) => r.id === params.rejectId);
  if (!existing) return { ok: false, message: 'Catatan karantina reject tidak ditemukan.' };

  const cleanLocation = params.storageLocation.trim().toUpperCase();
  if (!cleanLocation) return { ok: false, message: 'Lokasi simpan fisik reject wajib diisi.' };
  if (!VALID_REJECT_STATUSES.has(params.dispositionStatus)) {
    return { ok: false, message: 'Status disposisi reject tidak valid.' };
  }

  const now = new Date().toISOString();
  const cleanNote = params.dispositionNote?.trim() || undefined;
  const baseWithoutNote: RejectInventoryRecord = { ...existing };
  delete baseWithoutNote.dispositionNote;

  const updated: RejectInventoryRecord = {
    ...baseWithoutNote,
    storageLocation: cleanLocation,
    dispositionStatus: params.dispositionStatus,
    ...(cleanNote ? { dispositionNote: cleanNote } : {}),
    updatedAt: now,
    updatedBy: actor.fullName,
  };
  const nextRecords = state.rejectRecords.map((r) => (r.id === updated.id ? updated : r));
  const statusLabel = REJECT_DISPOSITION_LABELS[updated.dispositionStatus];
  const log = makeAuditLog(
    actor, 'REJECT_DISPOSITION', 'reject_records', updated.id,
    `Disposisi ${updated.rejectCode} (${updated.qtyPcs} Pcs): ${statusLabel} di ${updated.storageLocation}`,
  );
  return {
    ok: true,
    message: `Disposisi ${updated.rejectCode} diperbarui ke ${statusLabel} (${updated.storageLocation}).`,
    data: {
      record: updated,
      next: { ...state, rejectRecords: nextRecords, auditLogs: [log, ...state.auditLogs] },
    },
  };
}
