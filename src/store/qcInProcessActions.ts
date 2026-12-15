import type {
  ActionResult,
  QcInProcessLog,
  RecordQcInProcessParams,
  UserProfile,
} from '../types';
import { hasRoleCapability } from '../utils/formatters';
import { createUniqueEntityId } from '../utils/idGenerator';
import { makeAuditLog } from './fabricActions';
import type { AloraDataset } from './storeTypes';

export function applyRecordQcInProcessLog(
  state: AloraDataset,
  actor: UserProfile | null,
  params: RecordQcInProcessParams
): ActionResult<{ next: AloraDataset; entry: QcInProcessLog }> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return {
      ok: false,
      message: 'Pencatatan QC In-Process hanya diizinkan untuk Admin Produksi.',
    };
  }

  const spkMotif = state.spkMotifs.find((m) => m.id === params.spkMotifId);
  const spk = spkMotif ? state.spks.find((s) => s.id === spkMotif.spkId) : undefined;
  if (!spkMotif || !spk) {
    return { ok: false, message: 'Motif SPK tidak ditemukan.' };
  }

  let resolvedAssignmentId: string | undefined;
  let resolvedWorkerId: string | undefined = params.workerId?.trim() || undefined;
  const cleanAssignmentId = params.sewingAssignmentId?.trim();
  if (cleanAssignmentId) {
    const assignment = state.sewingAssignments.find((s) => s.id === cleanAssignmentId);
    if (!assignment || assignment.spkMotifId !== spkMotif.id) {
      return {
        ok: false,
        message: 'Garapan penjahit tidak sesuai dengan motif SPK yang dipilih.',
      };
    }
    resolvedAssignmentId = assignment.id;
    resolvedWorkerId = assignment.workerId;
  } else if (resolvedWorkerId && !state.workers.some((w) => w.id === resolvedWorkerId)) {
    return { ok: false, message: 'Data penjahit tidak ditemukan.' };
  }

  if (!Number.isInteger(params.sampledPcs) || params.sampledPcs < 1) {
    return { ok: false, message: 'Jumlah sampel periksa wajib bilangan bulat minimal 1 Pcs.' };
  }
  if (!Number.isInteger(params.passedPcs) || params.passedPcs < 0 || !Number.isInteger(params.defectPcs) || params.defectPcs < 0) {
    return { ok: false, message: 'Jumlah lolos dan temuan cacat wajib bilangan bulat minimal 0 Pcs.' };
  }
  if (params.passedPcs + params.defectPcs > params.sampledPcs) {
    return {
      ok: false,
      message: `Total lolos (${params.passedPcs}) dan temuan (${params.defectPcs}) melebihi sampel periksa (${params.sampledPcs} Pcs).`,
    };
  }

  const cleanActionNote = params.actionNote.trim();
  if (!cleanActionNote) {
    return { ok: false, message: 'Catatan tindak lanjut wajib diisi.' };
  }
  const cleanNotes = params.notes?.trim() || undefined;

  const now = new Date().toISOString();
  const entry: QcInProcessLog = {
    id: createUniqueEntityId('qcip', new Set(state.qcInProcessLogs.map((l) => l.id))),
    spkId: spk.id,
    spkMotifId: spkMotif.id,
    ...(resolvedAssignmentId ? { sewingAssignmentId: resolvedAssignmentId } : {}),
    ...(resolvedWorkerId ? { workerId: resolvedWorkerId } : {}),
    sampledPcs: params.sampledPcs,
    passedPcs: params.passedPcs,
    defectPcs: params.defectPcs,
    actionNote: cleanActionNote,
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    loggedByName: actor.fullName,
    loggedByRole: actor.role,
    inspectedAt: now,
  };

  const motif = state.fabricMotifs.find((fm) => fm.id === spkMotif.motifId);
  const worker = resolvedWorkerId ? state.workers.find((w) => w.id === resolvedWorkerId) : undefined;
  const log = makeAuditLog(
    actor,
    'QC_INPROCESS_LOGGED',
    'qc_in_process_logs',
    entry.id,
    `QC In-Process ${spk.spkCode}${motif ? ` (${motif.motifName})` : ''}${worker ? ` — ${worker.fullName}` : ''}: sampel ${entry.sampledPcs} Pcs (Lolos ${entry.passedPcs}, Temuan ${entry.defectPcs}) — ${cleanActionNote}.`
  );

  return {
    ok: true,
    message: `Sampling QC In-Process (${entry.sampledPcs} Pcs) berhasil dicatat.`,
    data: {
      entry,
      next: {
        ...state,
        qcInProcessLogs: [entry, ...state.qcInProcessLogs],
        auditLogs: [log, ...state.auditLogs],
      },
    },
  };
}
