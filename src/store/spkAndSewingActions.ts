import { formatSizeCountsCompact, GARMENT_SIZE_ORDER } from '../domain/qcSizeAndReworkEngine';
import { validateButtoningQuota, validateSewingAssignment, validateSewingTransfer } from '../domain/quotaGuards';
import {
  hasPositiveSizeBreakdown, incrementSizeBreakdown, validateCuttingBreakdownAgainstTypedSewing,
  validateSewingSizeBreakdownRequest, validateSewingTransferSizeBreakdownRequest,
} from '../domain/sewingSizeQuotaHelper';
import { isRollUsableForSpk } from '../domain/spkRollAndQuarantineMetrics';
import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import { validateSpkActorWarehouseAccess } from '../domain/warehouseAccessGuards';
import type {
  ActionResult, ButtoningAssignment, ButtoningMode, FabricRoll, GarmentSize, ProductionSpk,
  SewingAssignment, SizeCutBreakdown, UserProfile, WasteLog,
} from '../types';
import { hasRoleCapability } from '../utils/formatters';
import { createUniqueEntityId } from '../utils/idGenerator';
import {
  appendRemnantPermakStock,
  buildCreateSpkRecords,
  pickWorkerCandidate,
  resolveButtoningOperators,
  sanitizeCuttingBreakdownInput,
  validateSewingWorkerEligibility,
  validateSpkCreateInputs,
} from './cuttingInputGuards';
import { buildUpdatedCuttingEntities, validateCuttingModeAndZeroRevert } from './cuttingAndSewingHelpers';
import { makeAuditLog } from './fabricActions';
import { applyFlagDefectiveRollWithPause } from './gelarDefectActions';
import type { AloraDataset, CreateSpkPayload } from './storeTypes';

export function applyCreateMultiMotifSpk(
  state: AloraDataset,
  actor: UserProfile | null,
  payload: CreateSpkPayload
): ActionResult<{ next: AloraDataset; spk: ProductionSpk }> {
  if (!actor || !hasRoleCapability(actor, 'koordinator_produksi')) {
    return { ok: false, message: 'Pembuatan SPK hanya diizinkan untuk Koordinator Produksi.' };
  }
  const validated = validateSpkCreateInputs(state, actor, payload);
  if (!validated.ok || !validated.data) {
    return { ok: false, message: validated.message };
  }
  const { model, motifs, warehouseId, titikKancing } = validated.data;
  const { spk, newSpkMotifs } = buildCreateSpkRecords({
    state, actor, model, motifs, warehouseId, titikKancing, isUrgent: payload.isUrgent, notes: payload.notes,
  });

  const log = makeAuditLog(actor, 'CREATE_SPK', 'production_spk', spk.id, `Membuat ${spk.spkCode} (${model.modelName})${spk.isUrgent ? ' [URGENT]' : ''}`);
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
  return applyFlagDefectiveRollWithPause(state, actor, params);
}

export function applySaveCuttingBreakdown(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { spkMotifId: string; sizeCutBreakdown: SizeCutBreakdown; permakMetersAdded?: number },
  options?: { enforceRuntimeGuards?: boolean }
): ActionResult<AloraDataset> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return { ok: false, message: 'Pencatatan realisasi cutting hanya diizinkan untuk Admin Produksi.' };
  }
  const sm = state.spkMotifs.find((item) => item.id === params.spkMotifId);
  if (!sm) return { ok: false, message: 'Motif SPK tidak ditemukan.' };
  if (sm.droppedAt) return { ok: false, message: 'Motif SPK ini sudah dibatalkan (retur penuh) sehingga tidak dapat mencatat hasil potong.' };
  const spk = state.spks.find((s) => s.id === sm.spkId);
  if (!spk) return { ok: false, message: 'Data SPK tidak ditemukan.' };
  const spkWhAccess = validateSpkActorWarehouseAccess(actor, spk, state.warehouses, `Simpan hasil potong ${spk.spkCode}`);
  if (!spkWhAccess.ok) return { ok: false, message: spkWhAccess.message };
  if (spk.status === 'completed' || spk.status === 'cancelled') {
    return { ok: false, message: `${spk.spkCode} sudah selesai atau dibatalkan sehingga hasil potong tidak dapat diubah.` };
  }
  const usableRollsForMotif = state.fabricRolls.filter(
    (r) => r.spkId === sm.spkId && r.motifId === sm.motifId && isRollUsableForSpk(r)
  ).length;
  if (spk.status === 'ditunda_kain_cacat' && usableRollsForMotif === 0) {
    return { ok: false, message: `${spk.spkCode} sedang Ditunda (Kain Cacat) tanpa roll aktif pada motif ini. Lanjutkan SPK atau scan-out roll pengganti sebelum mencatat potong.` };
  }
  const sanitized = sanitizeCuttingBreakdownInput(params);
  if (!sanitized.ok || !sanitized.data) {
    return { ok: false, message: sanitized.message };
  }
  const { sanitizedBreakdown, totalCut, permakMeters } = sanitized.data;
  if (options?.enforceRuntimeGuards === true && totalCut > 0 && usableRollsForMotif === 0) {
    return { ok: false, message: `Belum ada roll kain aktif di meja gelar untuk motif ini pada ${spk.spkCode}. Scan-out roll terlebih dahulu.` };
  }
  const alreadyAssigned = state.sewingAssignments
    .filter((sa) => sa.spkMotifId === sm.id)
    .reduce((s, sa) => s + (sa.assignedPcs - sa.returnedUnsewnPcs), 0);

  if (totalCut < alreadyAssigned) {
    return { ok: false, message: `Total potong (${totalCut} Pcs) < garapan penjahit (${alreadyAssigned} Pcs).` };
  }
  const modeAndRevert = validateCuttingModeAndZeroRevert({ state, sm, sanitizedBreakdown, totalCut, permakMeters, alreadyAssigned });
  if (!modeAndRevert.ok || !modeAndRevert.data) return { ok: false, message: modeAndRevert.message };
  const typedCutCheck = validateCuttingBreakdownAgainstTypedSewing(sm.id, sanitizedBreakdown, state.sewingAssignments);
  if (!typedCutCheck.ok) return { ok: false, message: typedCutCheck.message };
  if (permakMeters === 0 && GARMENT_SIZE_ORDER.every((sz) => (sanitizedBreakdown[sz] ?? 0) === (sm.sizeCutBreakdown[sz] ?? 0))) {
    return { ok: true, message: 'Tidak ada perubahan pada realisasi potong.', data: state };
  }

  const now = new Date().toISOString();
  const { nextSpkMotifs, nextRolls, nextSpks } = buildUpdatedCuttingEntities({
    state, sm, spk, sanitizedBreakdown, totalCut, revertRollsToIssued: modeAndRevert.data.revertRollsToIssued, now,
  });

  const permakRes =
    permakMeters > 0
      ? appendRemnantPermakStock({
          stocks: state.remnantPermakStocks,
          txs: state.remnantPermakTxs,
          motifId: sm.motifId,
          spkId: sm.spkId,
          meters: permakMeters,
          notes: 'Sisa cutting ke permak',
          now,
        })
      : null;
  const nextRemnantStocks = permakRes ? permakRes.nextStocks : state.remnantPermakStocks;
  const nextRemnantTxs = permakRes ? permakRes.nextTxs : state.remnantPermakTxs;

  const log = makeAuditLog(actor, 'SAVE_CUTTING', 'spk_motifs', sm.id, `Simpan potong ${totalCut} Pcs`);
  const nextState = syncSpkStatuses(
    { ...state, spks: nextSpks, spkMotifs: nextSpkMotifs, fabricRolls: nextRolls, remnantPermakStocks: nextRemnantStocks, remnantPermakTxs: nextRemnantTxs, auditLogs: [log, ...state.auditLogs] },
    now
  );
  return { ok: true, message: `Hasil potong disimpan (${totalCut} Pcs).`, data: nextState };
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
    if (!Number.isFinite(action.meters) || action.meters <= 0) return { ok: false, message: 'Meter cadangan permak harus > 0.' };
    const permakSpk = action.spkId ? state.spks.find((s) => s.id === action.spkId) : undefined;
    if (permakSpk) {
      const whAccess = validateSpkActorWarehouseAccess(actor, permakSpk, state.warehouses, `Catat cadangan permak ${permakSpk.spkCode}`);
      if (!whAccess.ok) return { ok: false, message: whAccess.message };
    }
    if (permakSpk?.status === 'cancelled') return { ok: false, message: `SPK ${permakSpk.spkCode} sudah dibatalkan dan tidak dapat mencatat Cadangan Permak.` };
    const { nextStocks, nextTxs, tx } = appendRemnantPermakStock({
      stocks: state.remnantPermakStocks,
      txs: state.remnantPermakTxs,
      motifId: action.motifId,
      spkId: action.spkId,
      meters: action.meters,
      notes: action.notes || 'Tambah cadangan permak',
      now,
    });
    const motif = state.fabricMotifs.find((m) => m.id === action.motifId);
    const log = makeAuditLog(actor, 'PERMAK_ADDED', 'remnant_permak_txs', tx.id, `Tambah Cadangan Permak ${action.meters} m (${motif?.motifCode ?? action.motifId}).`);
    return { ok: true, message: `Saldo Cadangan Permak bertambah ${action.meters} meter.`, data: { next: { ...state, remnantPermakStocks: nextStocks, remnantPermakTxs: nextTxs, auditLogs: [log, ...state.auditLogs] } } };
  }
  if (action.kind === 'waste_add') {
    if (!Number.isFinite(action.weightKg) || action.weightKg <= 0) return { ok: false, message: 'Berat karung Waste/Majun harus > 0 Kg.' };
    const cleanNote = (action.buyerNotes ?? action.notes)?.trim() || undefined;
    const spk = action.spkId ? state.spks.find((s) => s.id === action.spkId) : undefined;
    if (spk) {
      const whAccess = validateSpkActorWarehouseAccess(actor, spk, state.warehouses, `Catat Waste/Majun ${spk.spkCode}`);
      if (!whAccess.ok) return { ok: false, message: whAccess.message };
    }
    if (spk?.status === 'cancelled') return { ok: false, message: `SPK ${spk.spkCode} sudah dibatalkan dan tidak dapat mencatat Waste/Majun.` };
    const waste: WasteLog = {
      id: createUniqueEntityId('wst', new Set(state.wasteLogs.map((w) => w.id))),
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
  if (target.status === 'sold') return { ok: false, message: 'Karung Waste/Majun ini sudah tercatat terjual.' };
  if (!action.soldDate || !Number.isFinite(action.soldAmountRp) || action.soldAmountRp <= 0) {
    return { ok: false, message: 'Tanggal terjual dan nominal setoran (> 0) harus valid.' };
  }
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
  params: { spkMotifId: string; workerId: string; assignedPcs: number; sizeBreakdown?: Partial<Record<GarmentSize, number>>; notes?: string }
): ActionResult<{ next: AloraDataset; assignment: SewingAssignment }> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return { ok: false, message: 'Pembagian garapan jahit hanya diizinkan untuk Admin Produksi.' };
  }
  const sm = state.spkMotifs.find((i) => i.id === params.spkMotifId);
  const worker = pickWorkerCandidate(state.workers, params.workerId, ['penjahit_internal', 'cmt_maklon']);
  if (!sm || !worker) return { ok: false, message: 'Motif SPK atau penjahit tidak ditemukan.' };
  const spk = state.spks.find((s) => s.id === sm.spkId);
  if (spk) {
    const whAccess = validateSpkActorWarehouseAccess(actor, spk, state.warehouses, `Bagi garapan jahit ${spk.spkCode}`);
    if (!whAccess.ok) return { ok: false, message: whAccess.message };
  }
  if (spk && (spk.status === 'completed' || spk.status === 'cancelled')) {
    return { ok: false, message: `SPK ${spk.spkCode} sudah ${spk.status === 'completed' ? 'selesai' : 'dibatalkan'} sehingga tidak dapat dibagikan garapan baru.` };
  }
  const workerCheck = validateSewingWorkerEligibility(worker, 'assign');
  if (!workerCheck.ok) return { ok: false, message: workerCheck.message };

  const check = validateSewingAssignment({ spkMotif: sm, sewingAssignments: state.sewingAssignments, requestedPcs: params.assignedPcs });
  if (!check.ok) return { ok: false, message: check.message };
  if (!params.sizeBreakdown || !hasPositiveSizeBreakdown(params.sizeBreakdown)) {
    return { ok: false, message: 'Rincian ukuran garapan jahit wajib diisi (minimal 1 Pcs).' };
  }
  const sizeCheck = validateSewingSizeBreakdownRequest({ spkMotif: sm, sewingAssignments: state.sewingAssignments, requestedPcs: params.assignedPcs, sizeBreakdown: params.sizeBreakdown });
  if (!sizeCheck.ok || !sizeCheck.data) return { ok: false, message: sizeCheck.message };
  const normalizedSizes = sizeCheck.data.normalized;

  const assignment: SewingAssignment = {
    id: createUniqueEntityId('sew', new Set(state.sewingAssignments.map((s) => s.id))),
    spkId: sm.spkId,
    spkMotifId: sm.id,
    workerId: worker.id,
    assignedPcs: params.assignedPcs,
    returnedUnsewnPcs: 0,
    ...(normalizedSizes ? { sizeBreakdown: normalizedSizes } : {}),
    notes: params.notes,
    assignedAt: new Date().toISOString(),
  };
  const sizeTail = normalizedSizes ? ` (${formatSizeCountsCompact(normalizedSizes)})` : '';
  const log = makeAuditLog(actor, 'ASSIGN_SEWING', 'sewing_assignments', assignment.id, `Bagi garapan ${params.assignedPcs} Pcs${sizeTail} ke ${worker.fullName}`);
  return {
    ok: true,
    message: `${params.assignedPcs} Pcs berhasil dibagikan ke ${worker.fullName}.`,
    data: { assignment, next: { ...state, sewingAssignments: [...state.sewingAssignments, assignment], auditLogs: [log, ...state.auditLogs] } },
  };
}

export function applyTransferSewingWork(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { sourceAssignmentId: string; targetWorkerId: string; transferPcs: number; transferSizeBreakdown?: Partial<Record<GarmentSize, number>>; notes?: string }
): ActionResult<AloraDataset> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return { ok: false, message: 'Oper garapan jahit hanya diizinkan untuk Admin Produksi.' };
  }
  const src = state.sewingAssignments.find((s) => s.id === params.sourceAssignmentId);
  const targetWorker = pickWorkerCandidate(state.workers, params.targetWorkerId, ['penjahit_internal', 'cmt_maklon']);
  if (!src || !targetWorker) return { ok: false, message: 'Data garapan asal atau penjahit tujuan tidak ditemukan.' };
  const spk = state.spks.find((s) => s.id === src.spkId);
  if (spk) {
    const whAccess = validateSpkActorWarehouseAccess(actor, spk, state.warehouses, `Oper garapan jahit ${spk.spkCode}`);
    if (!whAccess.ok) return { ok: false, message: whAccess.message };
  }
  if (spk && (spk.status === 'completed' || spk.status === 'cancelled')) {
    return { ok: false, message: `SPK ${spk.spkCode} sudah ${spk.status === 'completed' ? 'selesai' : 'dibatalkan'} sehingga tidak dapat mengoper garapan.` };
  }
  if (targetWorker.id === src.workerId) {
    return { ok: false, message: 'Penjahit tujuan oper garapan tidak boleh sama dengan penjahit asal.' };
  }
  const workerCheck = validateSewingWorkerEligibility(targetWorker, 'transfer');
  if (!workerCheck.ok) return { ok: false, message: workerCheck.message };

  const check = validateSewingTransfer({ sourceAssignment: src, qcInspections: state.qcInspections, transferPcs: params.transferPcs });
  if (!check.ok) return { ok: false, message: check.message };
  const srcIsTyped = hasPositiveSizeBreakdown(src.sizeBreakdown);
  if (srcIsTyped && !params.transferSizeBreakdown) {
    return { ok: false, message: 'Rincian ukuran wajib diisi saat mengoper garapan yang sudah tercatat per ukuran.' };
  }
  const sm = state.spkMotifs.find((m) => m.id === src.spkMotifId);
  const sizeCheck = params.transferSizeBreakdown
    ? validateSewingTransferSizeBreakdownRequest({
        sourceAssignment: src, qcInspections: state.qcInspections, transferPcs: params.transferPcs,
        transferSizeBreakdown: params.transferSizeBreakdown, spkMotif: sm, sewingAssignments: state.sewingAssignments,
      })
    : null;
  if (sizeCheck && !sizeCheck.ok) return { ok: false, message: sizeCheck.message };
  const normalizedSizes = sizeCheck?.data?.normalized;

  const newAssignment: SewingAssignment = {
    id: createUniqueEntityId('sew', new Set(state.sewingAssignments.map((s) => s.id))),
    spkId: src.spkId,
    spkMotifId: src.spkMotifId,
    workerId: targetWorker.id,
    assignedPcs: params.transferPcs,
    returnedUnsewnPcs: 0,
    ...(normalizedSizes ? { sizeBreakdown: normalizedSizes } : {}),
    transferredFromId: src.id,
    notes: params.notes || 'Oper sisa garapan',
    assignedAt: new Date().toISOString(),
  };
  const nextReturnedSizes = normalizedSizes && srcIsTyped
    ? incrementSizeBreakdown(src.returnedSizeBreakdown, normalizedSizes)
    : src.returnedSizeBreakdown;
  const nextSewing = state.sewingAssignments
    .map((s) => (s.id === src.id ? { ...s, returnedUnsewnPcs: s.returnedUnsewnPcs + params.transferPcs, ...(nextReturnedSizes ? { returnedSizeBreakdown: nextReturnedSizes } : {}) } : s))
    .concat(newAssignment);
  const sizeTail = normalizedSizes ? ` (${formatSizeCountsCompact(normalizedSizes)})` : '';
  const log = makeAuditLog(actor, 'TRANSFER_SEWING', 'sewing_assignments', newAssignment.id, `Oper ${params.transferPcs} Pcs${sizeTail} ke ${targetWorker.fullName}`);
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
  const whAccess = validateSpkActorWarehouseAccess(actor, spk, state.warehouses, `Proses kancing ${spk.spkCode}`);
  if (!whAccess.ok) return { ok: false, message: whAccess.message };
  if (spk.status === 'completed' || spk.status === 'cancelled') {
    return { ok: false, message: `SPK ${spk.spkCode} sudah ${spk.status === 'completed' ? 'selesai' : 'dibatalkan'} sehingga tidak dapat mencatat proses kancing.` };
  }

  const ops = resolveButtoningOperators(state.workers, params.mode, params.lubangWorkerId, params.pasangWorkerId);
  if (!ops.ok || !ops.data) return { ok: false, message: ops.message };
  const { effectivePasangId } = ops.data;

  const check = validateButtoningQuota({
    titikKancing: spk.titikKancing, spkMotifId: sm.id, sewingAssignments: state.sewingAssignments,
    buttoningAssignments: state.buttoningAssignments, qcInspections: state.qcInspections,
    pieceRateLedger: state.pieceRateLedger, requestedPcs: params.qtyPcs,
  });
  if (!check.ok) return { ok: false, message: check.message };

  const now = new Date().toISOString();
  const buttoning: ButtoningAssignment = {
    id: createUniqueEntityId('btn', new Set(state.buttoningAssignments.map((b) => b.id))),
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
