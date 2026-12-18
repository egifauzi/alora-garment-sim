import { computePieceRateGrossRp, markPayrollRangePaid } from '../domain/payrollEngine';
import { formatGradeBReasonText } from '../domain/qcGradeBHelper';
import { reconcileAssignedAndDefaultWarehouse } from '../domain/warehouseAccessGuards';
import { validateDisableMultiWarehouse } from './warehouseTransferHelpers';
import type {
  ActionResult,
  CompanySettings,
  MasterModel,
  PayrollRun,
  UserProfile,
  UserRole,
  Worker,
  WorkerType,
} from '../types';
import { formatRp, hasRoleCapability } from '../utils/formatters';
import { createUniqueEntityId } from '../utils/idGenerator';
import {
  applyCorrectRollPriceOp,
  applySettleRollPriceOp,
  applyUpsertModelOp,
  canActorManagePayroll,
} from './adminAndPayrollHelpers';
import { makeAuditLog } from './fabricActions';
import type { AloraDataset, UpsertModelPayload } from './storeTypes';

export function applyAdminAndPayrollHelpers(
  state: AloraDataset,
  actor: UserProfile | null,
  op:
    | { kind: 'settings'; patch: Partial<Omit<CompanySettings, 'id' | 'updatedAt'>> }
    | { kind: 'settle_roll_price'; rollIds: string[]; pricePerYardRp: number }
    | { kind: 'correct_roll_price'; rollIds: string[]; newPricePerYardRp: number; reason?: string }
    | { kind: 'upsert_model'; payload: UpsertModelPayload }
    | {
        kind: 'upsert_worker';
        id?: string;
        workerCode: string;
        fullName: string;
        workerType: WorkerType;
        mandorGroup: string;
        phone: string;
        isActive?: boolean;
      }
    | {
        kind: 'update_user';
        userId: string;
        role: UserRole;
        extraCapabilities: UserRole[];
        isActive: boolean;
        defaultWarehouseId?: string;
        assignedWarehouseIds?: string[];
      }
    | {
        kind: 'adjust_ledger';
        rowId: string;
        unitRateRp?: number;
        adjustmentRp: number;
        adjustmentNote?: string;
        linkedRejectQcId?: string;
      }
    | { kind: 'commit_payroll'; fromDate: string; toDate: string; notes?: string }
): ActionResult<{
  next: AloraDataset;
  model?: MasterModel;
  worker?: Worker;
  payrollRun?: PayrollRun;
}> {
  const now = new Date().toISOString();

  if (op.kind === 'settings') {
    const GRADE_B_RULE_KEYS = new Set<string>([
      'gradeBTailorFaultReductionPct',
      'gradeBNonFaultReductionPct',
      'gradeBButtonReductionPct',
    ]);
    const patchKeys = Object.entries(op.patch)
      .filter(([, value]) => value !== undefined)
      .map(([key]) => key);
    const isGradeBRuleOnlyPatch =
      patchKeys.length > 0 && patchKeys.every((key) => GRADE_B_RULE_KEYS.has(key));
    const canApplySettings =
      Boolean(actor) &&
      (hasRoleCapability(actor, 'owner') ||
        (isGradeBRuleOnlyPatch && canActorManagePayroll(actor)));
    if (!actor || !canApplySettings) {
      return {
        ok: false,
        message: 'Pengaturan perusahaan dan wewenang pengguna hanya diizinkan untuk Owner.',
      };
    }
    const pctChecks = [
      op.patch.gradeBTailorFaultReductionPct,
      op.patch.gradeBNonFaultReductionPct,
      op.patch.gradeBButtonReductionPct,
    ];
    if (pctChecks.some((v) => v !== undefined && (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100))) {
      return { ok: false, message: 'Persentase penyesuaian Grade B harus antara 0% sampai 100%.' };
    }
    if (op.patch.enableMultiWarehouse === false) {
      const disableCheck = validateDisableMultiWarehouse(state);
      if (!disableCheck.ok) return { ok: false, message: disableCheck.message };
    }
    const nextGoLiveLockdown =
      op.patch.goLiveLockdown !== undefined
        ? op.patch.goLiveLockdown
        : state.companySettings.goLiveLockdown;
    const nextGoLiveActivatedAt =
      op.patch.goLiveLockdown === true
        ? (op.patch.goLiveActivatedAt ?? state.companySettings.goLiveActivatedAt ?? now)
        : op.patch.goLiveLockdown === false
          ? undefined
          : (op.patch.goLiveActivatedAt ?? state.companySettings.goLiveActivatedAt);
    const nextSettings: CompanySettings = {
      ...state.companySettings,
      ...op.patch,
      ...(nextGoLiveLockdown !== undefined ? { goLiveLockdown: nextGoLiveLockdown } : {}),
      ...(nextGoLiveActivatedAt ? { goLiveActivatedAt: nextGoLiveActivatedAt } : {}),
      updatedAt: now,
    };
    if (op.patch.goLiveLockdown === false) delete nextSettings.goLiveActivatedAt;
    const summary = isGradeBRuleOnlyPatch
      ? `Perbarui aturan penyesuaian Grade B (Kesalahan Penjahit ${nextSettings.gradeBTailorFaultReductionPct ?? 20}%, Non-Penjahit ${nextSettings.gradeBNonFaultReductionPct ?? 0}%, Op. Kancing ${nextSettings.gradeBButtonReductionPct ?? 10}%)`
      : op.patch.goLiveLockdown !== undefined && op.patch.goLiveLockdown !== state.companySettings.goLiveLockdown
        ? `${op.patch.goLiveLockdown ? 'Aktifkan' : 'Nonaktifkan'} Mode Produksi Go-Live (${nextSettings.companyName})`
        : op.patch.enableMultiWarehouse !== undefined && op.patch.enableMultiWarehouse !== state.companySettings.enableMultiWarehouse
          ? `${op.patch.enableMultiWarehouse ? 'Aktifkan' : 'Nonaktifkan'} Modul Multi-Gudang (${nextSettings.companyName})`
          : `Perbarui pengaturan perusahaan (${nextSettings.companyName})`;
    const log = makeAuditLog(
      actor,
      'UPDATE_COMPANY_SETTINGS',
      'company_settings',
      nextSettings.id,
      summary
    );
    return {
      ok: true,
      message: isGradeBRuleOnlyPatch
        ? 'Aturan penyesuaian otomatis Grade B berhasil disimpan.'
        : 'Pengaturan perusahaan Alora Garment berhasil diperbarui.',
      data: {
        next: {
          ...state,
          companySettings: nextSettings,
          auditLogs: [log, ...state.auditLogs],
        },
      },
    };
  }

  if (op.kind === 'settle_roll_price') {
    return applySettleRollPriceOp(state, actor, op.rollIds, op.pricePerYardRp);
  }

  if (op.kind === 'correct_roll_price') {
    return applyCorrectRollPriceOp(state, actor, op.rollIds, op.newPricePerYardRp, op.reason);
  }

  if (op.kind === 'upsert_model') {
    return applyUpsertModelOp(state, actor, op.payload, now);
  }

  if (op.kind === 'upsert_worker') {
    if (!actor || !(hasRoleCapability(actor, 'admin_produksi') || canActorManagePayroll(actor))) {
      return {
        ok: false,
        message:
          'Pengelolaan data pekerja hanya diizinkan untuk Admin Produksi, Admin Finance, atau Owner.',
      };
    }
    if (!op.workerCode.trim() || !op.fullName.trim()) {
      return { ok: false, message: 'Kode dan nama pekerja wajib diisi.' };
    }
    const normalizedCode = op.workerCode.trim().toUpperCase();
    const existing = op.id ? state.workers.find((w) => w.id === op.id) : undefined;
    const duplicateWorker = state.workers.find(
      (w) => w.id !== existing?.id && w.workerCode.trim().toUpperCase() === normalizedCode
    );
    if (duplicateWorker) {
      return {
        ok: false,
        message: `Kode pekerja ${normalizedCode} sudah digunakan oleh ${duplicateWorker.fullName}.`,
      };
    }
    const worker: Worker = {
      id: existing?.id ?? createUniqueEntityId('wrk', new Set(state.workers.map((w) => w.id))),
      workerCode: normalizedCode,
      fullName: op.fullName.trim(),
      workerType: op.workerType,
      mandorGroup: op.mandorGroup.trim() || 'Mandor Blok A',
      phone: op.phone.trim(),
      isActive: op.isActive ?? existing?.isActive ?? true,
      createdAt: existing?.createdAt ?? now,
    };
    const nextWorkers = existing
      ? state.workers.map((w) => (w.id === worker.id ? worker : w))
      : [...state.workers, worker];
    const log = makeAuditLog(
      actor,
      'UPSERT_WORKER',
      'workers',
      worker.id,
      `${existing ? 'Perbarui' : 'Tambah'} pekerja ${worker.workerCode} — ${worker.fullName}`
    );
    return {
      ok: true,
      message: `Data pekerja ${worker.fullName} berhasil disimpan.`,
      data: {
        worker,
        next: { ...state, workers: nextWorkers, auditLogs: [log, ...state.auditLogs] },
      },
    };
  }

  if (op.kind === 'update_user') {
    if (!actor || !hasRoleCapability(actor, 'owner')) {
      return { ok: false, message: 'Pengaturan perusahaan dan wewenang pengguna hanya diizinkan untuk Owner.' };
    }
    const target = state.users.find((u) => u.id === op.userId);
    if (!target) return { ok: false, message: 'Akun pengguna tidak ditemukan.' };
    const activeOwners = state.users.filter((u) => u.role === 'owner' && u.isActive);
    if (activeOwners.length <= 1 && target.role === 'owner' && target.isActive && (!op.isActive || op.role !== 'owner')) {
      return { ok: false, message: 'Tidak dapat menonaktifkan atau mengubah peran satu-satunya Owner aktif.' };
    }
    const cleanExtras = Array.from(new Set(op.extraCapabilities.filter((cap) => cap !== op.role && cap !== 'owner')));
    const nextDefaultWhId =
      op.defaultWarehouseId !== undefined
        ? op.defaultWarehouseId.trim() || undefined
        : target.defaultWarehouseId;
    if (nextDefaultWhId && !state.warehouses.some((w) => w.id === nextDefaultWhId)) {
      return { ok: false, message: 'Lokasi gudang default yang dipilih tidak ditemukan.' };
    }
    const whReconciled = reconcileAssignedAndDefaultWarehouse({
      role: op.role,
      assignedWarehouseIds: op.assignedWarehouseIds !== undefined ? op.assignedWarehouseIds : target.assignedWarehouseIds,
      defaultWarehouseId: nextDefaultWhId,
      warehouses: state.warehouses,
    });
    const log = makeAuditLog(
      actor,
      'UPDATE_USER_ACCESS',
      'profiles',
      target.id,
      `Perbarui wewenang ${target.fullName}: peran ${op.role}${
        cleanExtras.length > 0 ? ` (+${cleanExtras.join(', ')})` : ''
      }, status ${op.isActive ? 'aktif' : 'nonaktif'}`
    );
    return {
      ok: true,
      message: 'Hak akses pengguna berhasil diperbarui.',
      data: {
        next: {
          ...state,
          users: state.users.map((u) =>
            u.id === op.userId
              ? {
                  ...u,
                  role: op.role,
                  extraCapabilities: cleanExtras,
                  isActive: op.isActive,
                  ...(whReconciled.defaultWarehouseId ? { defaultWarehouseId: whReconciled.defaultWarehouseId } : { defaultWarehouseId: undefined }),
                  ...(op.assignedWarehouseIds !== undefined || whReconciled.assignedWarehouseIds.length > 0
                    ? { assignedWarehouseIds: whReconciled.assignedWarehouseIds }
                    : {}),
                  updatedAt: now,
                }
              : u
          ),
          auditLogs: [log, ...state.auditLogs],
        },
      },
    };
  }

  if (op.kind === 'adjust_ledger') {
    if (!actor || !canActorManagePayroll(actor)) {
      return {
        ok: false,
        message:
          'Penyesuaian buku upah borongan hanya diizinkan untuk Owner atau Admin Finance.',
      };
    }
    const row = state.pieceRateLedger.find((r) => r.id === op.rowId);
    if (!row) return { ok: false, message: 'Baris upah borongan tidak ditemukan.' };
    if (row.status === 'paid') return { ok: false, message: 'Baris yang sudah Dibayar terkunci.' };
    const unitRate = op.unitRateRp !== undefined ? op.unitRateRp : row.unitRateRp;
    if (!Number.isFinite(unitRate) || unitRate < 0 || !Number.isFinite(op.adjustmentRp)) {
      return {
        ok: false,
        message: 'Tarif satuan dan nominal penyesuaian harus berupa angka Rupiah yang valid.',
      };
    }
    const cleanNote = op.adjustmentNote?.trim() || undefined;
    if (op.adjustmentRp === 0 && cleanNote) {
      return {
        ok: false,
        message: 'Catatan penyesuaian wajib disertai nominal (bukan Rp 0).',
      };
    }
    const storedNote = op.adjustmentRp === 0 ? undefined : cleanNote;
    const gross = computePieceRateGrossRp({
      roleCategory: row.roleCategory,
      qtyPcs: row.qtyPcs,
      titikKancing: row.titikKancing,
      unitRateRp: unitRate,
      adjustmentRp: op.adjustmentRp,
    });
    const workerName = state.workers.find((w) => w.id === row.workerId)?.fullName ?? row.workerId;
    const spkCode = state.spks.find((s) => s.id === row.spkId)?.spkCode ?? row.spkId;
    const modelName = state.models.find((m) => m.id === row.modelId)?.modelName ?? row.modelId;
    const gradeLabel =
      row.gradeAttributed === 'B' && row.gradeBReason
        ? `Grade B (${formatGradeBReasonText(row.gradeBReason, row.gradeBCustomReasonLabel)})`
        : `Grade ${row.gradeAttributed}`;
    const auditSummary = `Penyesuaian upah borongan ${workerName} • ${spkCode} (${modelName}) • ${gradeLabel}: Tarif ${formatRp(row.unitRateRp)} -> ${formatRp(unitRate)}, Koreksi ${formatRp(row.adjustmentRp)} -> ${formatRp(op.adjustmentRp)}, Total ${formatRp(row.grossPayRp)} -> ${formatRp(gross)} | Alasan: ${cleanNote ?? 'Tanpa catatan'}`;
    const log = makeAuditLog(
      actor,
      'ADJUST_PAYROLL_LEDGER',
      'piece_rate_ledger',
      row.id,
      auditSummary
    );
    const nextManualFlag = unitRate !== row.unitRateRp ? true : row.isManualRateOverride;
    const nextManualAdjFlag =
      op.adjustmentRp !== row.adjustmentRp ? true : row.isManualAdjustmentOverride;
    const nextQcInspections = op.linkedRejectQcId
      ? state.qcInspections.map((q) =>
          q.id === op.linkedRejectQcId ? { ...q, rejectCompensatedLedgerRowId: row.id } : q
        )
      : state.qcInspections;
    return {
      ok: true,
      message: 'Tarif / koreksi item borongan diperbarui.',
      data: {
        next: {
          ...state,
          qcInspections: nextQcInspections,
          pieceRateLedger: state.pieceRateLedger.map((r) =>
            r.id === row.id
              ? {
                  ...r,
                  unitRateRp: unitRate,
                  ...(nextManualFlag ? { isManualRateOverride: true } : {}),
                  adjustmentRp: op.adjustmentRp,
                  ...(nextManualAdjFlag ? { isManualAdjustmentOverride: true } : {}),
                  adjustmentNote: storedNote,
                  grossPayRp: gross,
                }
              : r
          ),
          auditLogs: [log, ...state.auditLogs],
        },
      },
    };
  }

  if (!actor || !canActorManagePayroll(actor)) {
    return {
      ok: false,
      message: 'Pelunasan periode payroll borongan hanya diizinkan untuk Owner atau Admin Finance.',
    };
  }
  const paidRes = markPayrollRangePaid({
    ledger: state.pieceRateLedger,
    existingRuns: state.payrollRuns,
    workers: state.workers,
    fromDate: op.fromDate,
    toDate: op.toDate,
    paidBy: actor.fullName,
    notes: op.notes,
    nowIso: now,
  });
  if (!paidRes.ok || !paidRes.data) return { ok: false, message: paidRes.message };
  const log = makeAuditLog(
    actor,
    'COMMIT_PAYROLL',
    'payroll_runs',
    paidRes.data.payrollRun.id,
    paidRes.message
  );
  return {
    ok: true,
    message: paidRes.message,
    data: {
      payrollRun: paidRes.data.payrollRun,
      next: {
        ...state,
        pieceRateLedger: paidRes.data.updatedLedger,
        payrollRuns: [paidRes.data.payrollRun, ...state.payrollRuns],
        auditLogs: [log, ...state.auditLogs],
      },
    },
  };
}
