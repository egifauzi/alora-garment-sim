import {
  validateButtoningQuota,
  validateSewingAssignment,
  validateSewingTransfer,
} from '../domain/quotaGuards';
import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import type {
  ActionResult,
  ButtoningAssignment,
  ButtoningMode,
  FabricRoll,
  ProductionSpk,
  RemnantPermakStock,
  RemnantPermakTx,
  SewingAssignment,
  SizeCutBreakdown,
  SpkMotifItem,
  UserProfile,
  WasteLog,
} from '../types';
import {
  formatFabricRollStatus,
  hasRoleCapability,
  normalizeQrPayload,
} from '../utils/formatters';
import { makeAuditLog } from './fabricActions';
import type { AloraDataset, CreateSpkPayload } from './storeTypes';

export function applyCreateMultiMotifSpk(
  state: AloraDataset,
  actor: UserProfile | null,
  payload: CreateSpkPayload
): ActionResult<{ next: AloraDataset; spk: ProductionSpk }> {
  if (!actor || !hasRoleCapability(actor, 'koordinator_produksi')) {
    return { ok: false, message: 'Pembuatan SPK hanya diizinkan untuk Koordinator Produksi.' };
  }
  const model = state.models.find((m) => m.id === payload.modelId);
  if (!model) return { ok: false, message: 'Master model tidak ditemukan.' };
  if (payload.motifs.length === 0) return { ok: false, message: 'Pilih minimal 1 motif kain untuk SPK.' };

  const rawTitik =
    model.closureType === 'button'
      ? (payload.titikKancing !== undefined ? payload.titikKancing : model.titikKancing)
      : 0;
  if (model.closureType === 'button' && (!Number.isFinite(rawTitik) || Math.floor(rawTitik) < 1)) {
    return { ok: false, message: 'Model berkancing wajib memiliki minimal 1 titik kancing pada SPK.' };
  }

  const now = new Date().toISOString();
  const seq = state.spks.length + 1;
  const spkSalt = Math.random().toString(36).slice(2, 6);
  const spk: ProductionSpk = {
    id: `spk-${Date.now()}-${seq}-${spkSalt}`,
    spkCode: `SPK-2612-${String(seq).padStart(3, '0')}`,
    modelId: model.id,
    titikKancing: model.closureType === 'button' ? Math.floor(rawTitik) : 0,
    status: 'planned',
    notes: payload.notes,
    createdBy: actor?.fullName ?? 'Koordinator Produksi',
    createdAt: now,
    updatedAt: now,
  };

  const newSpkMotifs: SpkMotifItem[] = payload.motifs.map((m, idx) => ({
    id: `spkm-${Date.now()}-${idx}`,
    spkId: spk.id,
    motifId: m.motifId,
    targetRolls: Math.max(1, m.targetRolls),
    sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 },
    totalCutPcs: 0,
  }));

  const log = makeAuditLog(actor, 'CREATE_SPK', 'production_spk', spk.id, `Membuat ${spk.spkCode} (${model.modelName})`);
  return {
    ok: true,
    message: `${spk.spkCode} berhasil dibuat dengan ${newSpkMotifs.length} motif.`,
    data: {
      spk,
      next: { ...state, spks: [spk, ...state.spks], spkMotifs: [...state.spkMotifs, ...newSpkMotifs], auditLogs: [log, ...state.auditLogs] },
    },
  };
}

export function applyFlagDefectiveRollAtCutting(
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
  if (params.yardReturned <= 0 || params.yardReturned > roll.yardInitial) {
    return { ok: false, message: `Yard retur harus antara 0.1 s/d ${roll.yardInitial} yard.` };
  }

  const now = new Date().toISOString();
  const updatedRoll: FabricRoll = {
    ...roll,
    yardReturned: params.yardReturned,
    yardUsedInSpk: Math.max(0, roll.yardInitial - params.yardReturned),
    status: 'karantina_retur',
    rackLocation: 'KARANTINA-RETUR',
    defectReason: params.defectReason.trim() || 'Cacat pabrik / belang',
    returnedAt: now,
  };

  const log = makeAuditLog(actor, 'KARANTINA_RETUR_CUTTING', 'fabric_rolls', roll.id, `Reject ${roll.qrCode}: ${params.yardReturned} yd masuk Karantina Retur`);
  return {
    ok: true,
    message: `Roll ${roll.qrCode} (${params.yardReturned} yd) dipindahkan ke Karantina Retur & pemakaian SPK dikurangi.`,
    data: {
      roll: updatedRoll,
      next: { ...state, fabricRolls: state.fabricRolls.map((r) => (r.id === roll.id ? updatedRoll : r)), auditLogs: [log, ...state.auditLogs] },
    },
  };
}

export function applySaveCuttingBreakdown(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { spkMotifId: string; sizeCutBreakdown: SizeCutBreakdown; permakMetersAdded?: number }
): ActionResult<AloraDataset> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return { ok: false, message: 'Pencatatan realisasi cutting hanya diizinkan untuk Admin Produksi.' };
  }
  const sm = state.spkMotifs.find((item) => item.id === params.spkMotifId);
  if (!sm) return { ok: false, message: 'Motif SPK tidak ditemukan.' };
  const totalCut = Object.values(params.sizeCutBreakdown).reduce((s, v) => s + Math.max(0, Math.floor(v)), 0);
  const alreadyAssigned = state.sewingAssignments
    .filter((sa) => sa.spkMotifId === sm.id)
    .reduce((s, sa) => s + (sa.assignedPcs - sa.returnedUnsewnPcs), 0);

  if (totalCut < alreadyAssigned) {
    return { ok: false, message: `Total potong (${totalCut} Pcs) < garapan penjahit (${alreadyAssigned} Pcs).` };
  }

  const now = new Date().toISOString();
  const nextSpkMotifs = state.spkMotifs.map((item) =>
    item.id === sm.id
      ? { ...item, sizeCutBreakdown: params.sizeCutBreakdown, totalCutPcs: totalCut, cuttingCompletedAt: totalCut > 0 ? now : item.cuttingCompletedAt }
      : item
  );
  const nextRolls = state.fabricRolls.map((r) =>
    r.spkId === sm.spkId && r.motifId === sm.motifId && r.status === 'issued_to_cutting'
      ? { ...r, status: 'consumed_in_spk' as const }
      : r
  );

  let nextRemnantStocks: RemnantPermakStock[] = state.remnantPermakStocks;
  let nextRemnantTxs: RemnantPermakTx[] = state.remnantPermakTxs;
  if (params.permakMetersAdded && params.permakMetersAdded > 0) {
    const existing = nextRemnantStocks.find((rs) => rs.motifId === sm.motifId);
    nextRemnantStocks = existing
      ? nextRemnantStocks.map((rs) => (rs.motifId === sm.motifId ? { ...rs, balanceMeters: rs.balanceMeters + params.permakMetersAdded!, updatedAt: now } : rs))
      : [...nextRemnantStocks, { motifId: sm.motifId, balanceMeters: params.permakMetersAdded, updatedAt: now }];
    nextRemnantTxs = [{ id: `rmtx-${Date.now()}`, motifId: sm.motifId, spkId: sm.spkId, txType: 'in_from_cutting', meters: params.permakMetersAdded, notes: 'Sisa cutting ke permak', createdAt: now }, ...nextRemnantTxs];
  }

  const log = makeAuditLog(actor, 'SAVE_CUTTING', 'spk_motifs', sm.id, `Simpan potong ${totalCut} Pcs`);
  const nextState = syncSpkStatuses(
    {
      ...state,
      spkMotifs: nextSpkMotifs,
      fabricRolls: nextRolls,
      remnantPermakStocks: nextRemnantStocks,
      remnantPermakTxs: nextRemnantTxs,
      auditLogs: [log, ...state.auditLogs],
    },
    now
  );
  return {
    ok: true,
    message: `Hasil potong disimpan (${totalCut} Pcs).`,
    data: nextState,
  };
}

export function applyWasteAndPermakHelpers(
  state: AloraDataset,
  actor: UserProfile | null,
  action:
    | { kind: 'permak'; motifId: string; meters: number; spkId?: string; notes?: string }
    | { kind: 'waste_add'; weightKg: number; spkId?: string; buyerNotes?: string; notes?: string }
    | { kind: 'waste_sold'; wasteId: string; soldDate: string; soldAmountRp: number; buyerNotes?: string }
): ActionResult<{ next: AloraDataset; waste?: WasteLog }> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return {
      ok: false,
      message: 'Pencatatan Cadangan Permak dan Waste/Majun hanya diizinkan untuk Admin Produksi.',
    };
  }
  const now = new Date().toISOString();
  if (action.kind === 'permak') {
    if (action.meters <= 0) return { ok: false, message: 'Meter cadangan permak harus > 0.' };
    const existing = state.remnantPermakStocks.find((r) => r.motifId === action.motifId);
    const nextStocks = existing
      ? state.remnantPermakStocks.map((r) => (r.motifId === action.motifId ? { ...r, balanceMeters: r.balanceMeters + action.meters, updatedAt: now } : r))
      : [...state.remnantPermakStocks, { motifId: action.motifId, balanceMeters: action.meters, updatedAt: now }];
    const tx: RemnantPermakTx = { id: `rmtx-${Date.now()}`, motifId: action.motifId, spkId: action.spkId, txType: 'in_from_cutting', meters: action.meters, notes: action.notes || 'Tambah cadangan permak', createdAt: now };
    return { ok: true, message: `Saldo Cadangan Permak bertambah ${action.meters} meter.`, data: { next: { ...state, remnantPermakStocks: nextStocks, remnantPermakTxs: [tx, ...state.remnantPermakTxs] } } };
  }
  if (action.kind === 'waste_add') {
    if (action.weightKg <= 0) return { ok: false, message: 'Berat karung Waste/Majun harus > 0 Kg.' };
    const cleanNote = (action.buyerNotes ?? action.notes)?.trim() || undefined;
    const spk = action.spkId ? state.spks.find((s) => s.id === action.spkId) : undefined;
    const waste: WasteLog = {
      id: `wst-${Date.now()}`,
      spkId: action.spkId,
      weightKg: action.weightKg,
      status: 'stored',
      soldAmountRp: 0,
      buyerNotes: cleanNote,
      createdAt: now,
    };
    const log = makeAuditLog(
      actor,
      'WASTE_ADDED',
      'waste_logs',
      waste.id,
      `Waste/Majun masuk ${action.weightKg} Kg (${spk ? spk.spkCode : 'Tanpa SPK'})${cleanNote ? ` — ${cleanNote}` : ''}.`
    );
    return {
      ok: true,
      message: `Waste/Majun ${action.weightKg} Kg berhasil dicatat.`,
      data: {
        waste,
        next: { ...state, wasteLogs: [waste, ...state.wasteLogs], auditLogs: [log, ...state.auditLogs] },
      },
    };
  }
  const target = state.wasteLogs.find((w) => w.id === action.wasteId);
  if (!target) return { ok: false, message: 'Data karung Waste/Majun tidak ditemukan.' };
  if (!action.soldDate || action.soldAmountRp < 0) return { ok: false, message: 'Tanggal terjual dan nominal Rupiah harus valid.' };
  const log = makeAuditLog(actor, 'WASTE_SOLD', 'waste_logs', target.id, `Penjualan Waste/Majun ${target.weightKg} Kg tgl ${action.soldDate}`);
  return {
    ok: true,
    message: 'Karung Waste/Majun ditandai Terjual.',
    data: {
      next: {
        ...state,
        wasteLogs: state.wasteLogs.map((w) => (w.id === target.id ? { ...w, status: 'sold', soldDate: action.soldDate, soldAmountRp: action.soldAmountRp, buyerNotes: action.buyerNotes ?? w.buyerNotes } : w)),
        auditLogs: [log, ...state.auditLogs],
      },
    },
  };
}

export function applyAssignSewingWork(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { spkMotifId: string; workerId: string; assignedPcs: number; notes?: string }
): ActionResult<{ next: AloraDataset; assignment: SewingAssignment }> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return { ok: false, message: 'Pembagian garapan jahit hanya diizinkan untuk Admin Produksi.' };
  }
  const sm = state.spkMotifs.find((i) => i.id === params.spkMotifId);
  const workerCandidates = state.workers.filter((w) => w.id === params.workerId);
  const worker =
    workerCandidates.find(
      (w) => w.isActive && (w.workerType === 'penjahit_internal' || w.workerType === 'cmt_maklon')
    ) ?? workerCandidates[0];
  if (!sm || !worker) return { ok: false, message: 'Motif SPK atau penjahit tidak ditemukan.' };
  if (!worker.isActive) return { ok: false, message: `Penjahit ${worker.fullName} sedang berstatus nonaktif.` };
  if (worker.workerType !== 'penjahit_internal' && worker.workerType !== 'cmt_maklon') {
    return { ok: false, message: `Pekerja ${worker.fullName} bukan penjahit internal atau CMT maklon.` };
  }

  const check = validateSewingAssignment({ spkMotif: sm, sewingAssignments: state.sewingAssignments, requestedPcs: params.assignedPcs });
  if (!check.ok) return { ok: false, message: check.message };

  const sewSalt = Math.random().toString(36).slice(2, 6);
  const assignment: SewingAssignment = {
    id: `sew-${Date.now()}-${state.sewingAssignments.length + 1}-${sewSalt}`,
    spkId: sm.spkId,
    spkMotifId: sm.id,
    workerId: worker.id,
    assignedPcs: params.assignedPcs,
    returnedUnsewnPcs: 0,
    notes: params.notes,
    assignedAt: new Date().toISOString(),
  };
  const log = makeAuditLog(actor, 'ASSIGN_SEWING', 'sewing_assignments', assignment.id, `Bagi garapan ${params.assignedPcs} Pcs ke ${worker.fullName}`);
  return {
    ok: true,
    message: `${params.assignedPcs} Pcs berhasil dibagikan ke ${worker.fullName}.`,
    data: { assignment, next: { ...state, sewingAssignments: [...state.sewingAssignments, assignment], auditLogs: [log, ...state.auditLogs] } },
  };
}

export function applyTransferSewingWork(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { sourceAssignmentId: string; targetWorkerId: string; transferPcs: number; notes?: string }
): ActionResult<AloraDataset> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return { ok: false, message: 'Oper garapan jahit hanya diizinkan untuk Admin Produksi.' };
  }
  const src = state.sewingAssignments.find((s) => s.id === params.sourceAssignmentId);
  const targetCandidates = state.workers.filter((w) => w.id === params.targetWorkerId);
  const targetWorker =
    targetCandidates.find(
      (w) => w.isActive && (w.workerType === 'penjahit_internal' || w.workerType === 'cmt_maklon')
    ) ?? targetCandidates[0];
  if (!src || !targetWorker) return { ok: false, message: 'Data garapan asal atau penjahit tujuan tidak ditemukan.' };
  if (!targetWorker.isActive) {
    return { ok: false, message: `Penjahit tujuan ${targetWorker.fullName} sedang berstatus nonaktif.` };
  }
  if (targetWorker.workerType !== 'penjahit_internal' && targetWorker.workerType !== 'cmt_maklon') {
    return { ok: false, message: `Pekerja tujuan ${targetWorker.fullName} bukan penjahit internal atau CMT maklon.` };
  }

  const check = validateSewingTransfer({ sourceAssignment: src, qcInspections: state.qcInspections, transferPcs: params.transferPcs });
  if (!check.ok) return { ok: false, message: check.message };

  const xferSalt = Math.random().toString(36).slice(2, 6);
  const newAssignment: SewingAssignment = {
    id: `sew-${Date.now()}-${state.sewingAssignments.length + 1}-${xferSalt}`,
    spkId: src.spkId,
    spkMotifId: src.spkMotifId,
    workerId: targetWorker.id,
    assignedPcs: params.transferPcs,
    returnedUnsewnPcs: 0,
    transferredFromId: src.id,
    notes: params.notes || 'Oper sisa garapan',
    assignedAt: new Date().toISOString(),
  };
  const nextSewing = state.sewingAssignments
    .map((s) => (s.id === src.id ? { ...s, returnedUnsewnPcs: s.returnedUnsewnPcs + params.transferPcs } : s))
    .concat(newAssignment);
  const log = makeAuditLog(actor, 'TRANSFER_SEWING', 'sewing_assignments', newAssignment.id, `Oper ${params.transferPcs} Pcs ke ${targetWorker.fullName}`);
  return { ok: true, message: `${params.transferPcs} Pcs berhasil dioper ke ${targetWorker.fullName}.`, data: { ...state, sewingAssignments: nextSewing, auditLogs: [log, ...state.auditLogs] } };
}

export function applyAssignButtoning(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { spkMotifId: string; sewingAssignmentId?: string; mode: ButtoningMode; lubangWorkerId: string; pasangWorkerId: string; qtyPcs: number }
): ActionResult<{ next: AloraDataset; buttoning: ButtoningAssignment }> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return { ok: false, message: 'Pencatatan proses kancing hanya diizinkan untuk Admin Produksi.' };
  }
  const sm = state.spkMotifs.find((i) => i.id === params.spkMotifId);
  const spk = sm ? state.spks.find((s) => s.id === sm.spkId) : undefined;
  if (!sm || !spk) return { ok: false, message: 'SPK / Motif tidak ditemukan.' };

  const effectivePasangId = params.mode === 'combined' ? params.lubangWorkerId : params.pasangWorkerId;
  const pickBtnOp = (wId: string) => {
    const list = state.workers.filter((w) => w.id === wId);
    return list.find((w) => w.isActive && w.workerType === 'operator_kancing') ?? list[0];
  };
  const lubangWorker = pickBtnOp(params.lubangWorkerId);
  const pasangWorker = pickBtnOp(effectivePasangId);
  if (!lubangWorker || !pasangWorker) return { ok: false, message: 'Operator kancing tidak ditemukan.' };
  if (!lubangWorker.isActive || !pasangWorker.isActive) {
    return { ok: false, message: 'Operator kancing yang dipilih sedang berstatus nonaktif.' };
  }
  if (lubangWorker.workerType !== 'operator_kancing' || pasangWorker.workerType !== 'operator_kancing') {
    return { ok: false, message: 'Proses Kancing hanya dapat ditugaskan kepada Operator Kancing.' };
  }

  const check = validateButtoningQuota({
    titikKancing: spk.titikKancing, spkMotifId: sm.id, sewingAssignments: state.sewingAssignments,
    buttoningAssignments: state.buttoningAssignments, qcInspections: state.qcInspections,
    pieceRateLedger: state.pieceRateLedger, requestedPcs: params.qtyPcs,
  });
  if (!check.ok) return { ok: false, message: check.message };

  const now = new Date().toISOString();
  const btnSalt = Math.random().toString(36).slice(2, 6);
  const buttoning: ButtoningAssignment = {
    id: `btn-${Date.now()}-${state.buttoningAssignments.length + 1}-${btnSalt}`,
    spkId: spk.id,
    spkMotifId: sm.id,
    sewingAssignmentId: params.sewingAssignmentId,
    mode: params.mode,
    lubangWorkerId: params.lubangWorkerId,
    pasangWorkerId: effectivePasangId,
    qtyPcs: params.qtyPcs,
    titikKancing: spk.titikKancing,
    createdAt: now,
  };
  const log = makeAuditLog(actor, 'ASSIGN_BUTTONING', 'buttoning_assignments', buttoning.id, `Proses Kancing ${params.qtyPcs} Pcs`);
  return {
    ok: true,
    message: `${params.qtyPcs} Pcs tercatat masuk Proses Kancing.`,
    data: { buttoning, next: { ...state, buttoningAssignments: [...state.buttoningAssignments, buttoning], auditLogs: [log, ...state.auditLogs] } },
  };
}
