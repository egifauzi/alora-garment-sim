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

export const MAX_QC_EVIDENCE_PHOTOS = 3;

export function sanitizeQcEvidencePhotos(raw: readonly unknown[] | undefined): string[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const isAllowed =
      /^data:image\/[a-z0-9.+-]+[,;]/i.test(trimmed) ||
      /^https:\/\/\S+$/i.test(trimmed);
    if (!isAllowed) continue;
    if (!cleaned.includes(trimmed)) {
      cleaned.push(trimmed);
      if (cleaned.length >= MAX_QC_EVIDENCE_PHOTOS) break;
    }
  }
  return cleaned;
}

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
  evidencePhotos?: string[];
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
  const cleanLocation = params.storageLocation?.trim().toUpperCase() || 'BP-REJECT-01';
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
    ...(params.evidencePhotos && params.evidencePhotos.length > 0
      ? { evidencePhotos: [...params.evidencePhotos] }
      : {}),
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
    return { ok: false, message: 'Pengaturan tindak lanjut Reject hanya diizinkan untuk Admin Produksi atau Admin Gudang.' };
  }
  const existing = state.rejectRecords.find((r) => r.id === params.rejectId);
  if (!existing) return { ok: false, message: 'Catatan area reject tidak ditemukan.' };

  const cleanLocation = params.storageLocation.trim().toUpperCase();
  if (!cleanLocation) return { ok: false, message: 'Lokasi simpan fisik reject wajib diisi.' };
  if (!VALID_REJECT_STATUSES.has(params.dispositionStatus)) {
    return { ok: false, message: 'Status tindak lanjut Reject tidak valid.' };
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
    `Tindak lanjut ${updated.rejectCode} (${updated.qtyPcs} Pcs): ${statusLabel} di ${updated.storageLocation}`,
  );
  return {
    ok: true,
    message: `Tindak lanjut ${updated.rejectCode} diperbarui ke ${statusLabel} (${updated.storageLocation}).`,
    data: {
      record: updated,
      next: { ...state, rejectRecords: nextRecords, auditLogs: [log, ...state.auditLogs] },
    },
  };
}
