import {
  computePieceRateGrossRp,
  markPayrollRangePaid,
  recalculateUnpaidLedgerForModel,
} from '../domain/payrollEngine';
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
import { canViewFinancials, formatRp, hasRoleCapability } from '../utils/formatters';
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
      }
    | {
        kind: 'adjust_ledger';
        rowId: string;
        unitRateRp?: number;
        adjustmentRp: number;
        adjustmentNote?: string;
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
    if (!actor || !hasRoleCapability(actor, 'owner')) {
      return {
        ok: false,
        message: 'Pengaturan perusahaan dan wewenang pengguna hanya diizinkan untuk Owner.',
      };
    }
    const nextSettings: CompanySettings = {
      ...state.companySettings,
      ...op.patch,
      updatedAt: now,
    };
    const log = makeAuditLog(
      actor,
      'UPDATE_COMPANY_SETTINGS',
      'company_settings',
      nextSettings.id,
      `Perbarui pengaturan perusahaan (${nextSettings.companyName})`,
    );
    return {
      ok: true,
      message: 'Pengaturan perusahaan Alora Garment berhasil diperbarui.',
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
    if (op.pricePerYardRp < 0) return { ok: false, message: 'Harga per yard tidak valid.' };
    const idSet = new Set(op.rollIds);
    return {
      ok: true,
      message: 'Harga faktur kain berhasil dikonfirmasi Finance.',
      data: {
        next: {
          ...state,
          fabricRolls: state.fabricRolls.map((r) =>
            idSet.has(r.id) ? { ...r, pricePerYardRp: op.pricePerYardRp, priceStatus: 'confirmed' as const } : r
          ),
        },
      },
    };
  }

  if (op.kind === 'correct_roll_price') {
    if (!actor || !canViewFinancials(actor)) {
      return { ok: false, message: 'Koreksi harga roll kain khusus untuk Owner atau Admin Finance.' };
    }
    if (op.rollIds.length === 0) {
      return { ok: false, message: 'Pilih minimal 1 roll kain untuk koreksi harga.' };
    }
    if (!Number.isFinite(op.newPricePerYardRp) || op.newPricePerYardRp <= 0) {
      return { ok: false, message: 'Harga koreksi per yard harus lebih besar dari Rp 0.' };
    }
    const idSet = new Set(op.rollIds);
    const targetRolls = state.fabricRolls.filter((r) => idSet.has(r.id));
    if (targetRolls.length === 0) {
      return { ok: false, message: 'Roll kain yang dipilih tidak ditemukan.' };
    }
    const nextPrice = Math.round(op.newPricePerYardRp);
    const reason = op.reason?.trim();
    const buildCorrectionNote = (oldPrice: number): string =>
      `Dikoreksi ${formatRp(oldPrice)} -> ${formatRp(nextPrice)}${reason ? ` (${reason})` : ''}`;
    const summaryNote = buildCorrectionNote(targetRolls[0].pricePerYardRp);
    const log = makeAuditLog(
      actor,
      'CORRECT_ROLL_PRICE',
      'fabric_rolls',
      targetRolls[0].qrCode,
      summaryNote
    );
    return {
      ok: true,
      message: `Harga ${targetRolls.length} roll kain berhasil dikoreksi menjadi ${formatRp(nextPrice)}/yard.`,
      data: {
        next: {
          ...state,
          fabricRolls: state.fabricRolls.map((r) =>
            idSet.has(r.id)
              ? {
                  ...r,
                  pricePerYardRp: nextPrice,
                  priceStatus: 'confirmed' as const,
                  priceCorrectionNote: buildCorrectionNote(r.pricePerYardRp),
                }
              : r
          ),
          auditLogs: [log, ...state.auditLogs],
        },
      },
    };
  }

  if (op.kind === 'upsert_model') {
    const p = op.payload;
    if (!p.modelCode.trim() || !p.modelName.trim()) {
      return { ok: false, message: 'Kode dan nama model wajib diisi.' };
    }
    const normalizedCode = p.modelCode.trim().toUpperCase();
    const existing = p.id ? state.models.find((m) => m.id === p.id) : undefined;
    const duplicateModel = state.models.find(
      (m) => m.id !== existing?.id && m.modelCode.trim().toUpperCase() === normalizedCode
    );
    if (duplicateModel) {
      return {
        ok: false,
        message: `Kode model ${normalizedCode} sudah digunakan oleh ${duplicateModel.modelName}.`,
      };
    }
    const model: MasterModel = {
      id: existing?.id ?? `mdl-${Date.now()}`,
      modelCode: normalizedCode,
      modelName: p.modelName.trim(),
      category: p.category.trim() || 'Reguler',
      samplePhotoUrl: p.samplePhotoUrl ?? existing?.samplePhotoUrl ?? '',
      closureType: p.closureType,
      titikKancing: p.closureType === 'button' ? Math.max(0, p.titikKancing) : 0,
      sewingRateRp: Math.max(0, p.sewingRateRp),
      cmtRateRp: Math.max(0, p.cmtRateRp),
      lubangRatePerTitikRp: Math.max(0, p.lubangRatePerTitikRp),
      pasangRatePerTitikRp: Math.max(0, p.pasangRatePerTitikRp),
      sellingPriceEstimateRp: Math.max(0, p.sellingPriceEstimateRp),
      isActive: true,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    const nextModels = existing ? state.models.map((m) => (m.id === model.id ? model : m)) : [...state.models, model];
    const nextLedger = recalculateUnpaidLedgerForModel({ ledger: state.pieceRateLedger, model, workers: state.workers });
    return {
      ok: true,
      message: `Master model ${model.modelName} & tarif borongan disimpan.`,
      data: { model, next: { ...state, models: nextModels, pieceRateLedger: nextLedger } },
    };
  }

  if (op.kind === 'upsert_worker') {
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
      id: existing?.id ?? `wrk-${Date.now()}`,
      workerCode: normalizedCode,
      fullName: op.fullName.trim(),
      workerType: op.workerType,
      mandorGroup: op.mandorGroup.trim() || 'Mandor Blok A',
      phone: op.phone.trim(),
      isActive: op.isActive ?? existing?.isActive ?? true,
      createdAt: existing?.createdAt ?? now,
    };
    const nextWorkers = existing ? state.workers.map((w) => (w.id === worker.id ? worker : w)) : [...state.workers, worker];
    return { ok: true, message: `Data pekerja ${worker.fullName} berhasil disimpan.`, data: { worker, next: { ...state, workers: nextWorkers } } };
  }

  if (op.kind === 'update_user') {
    if (!actor || !hasRoleCapability(actor, 'owner')) {
      return {
        ok: false,
        message: 'Pengaturan perusahaan dan wewenang pengguna hanya diizinkan untuk Owner.',
      };
    }
    const target = state.users.find((u) => u.id === op.userId);
    if (!target) return { ok: false, message: 'Akun pengguna tidak ditemukan.' };
    const activeOwners = state.users.filter((u) => u.role === 'owner' && u.isActive);
    if (
      activeOwners.length <= 1 &&
      target.role === 'owner' &&
      target.isActive &&
      (!op.isActive || op.role !== 'owner')
    ) {
      return {
        ok: false,
        message: 'Tidak dapat menonaktifkan atau mengubah peran satu-satunya Owner aktif.',
      };
    }
    const cleanExtras = Array.from(new Set(op.extraCapabilities.filter((cap) => cap !== op.role)));
    const log = makeAuditLog(
      actor,
      'UPDATE_USER_ACCESS',
      'profiles',
      target.id,
      `Perbarui wewenang ${target.fullName}: peran ${op.role}${
        cleanExtras.length > 0 ? ` (+${cleanExtras.join(', ')})` : ''
      }, status ${op.isActive ? 'aktif' : 'nonaktif'}`,
    );
    return {
      ok: true,
      message: 'Hak akses pengguna berhasil diperbarui.',
      data: {
        next: {
          ...state,
          users: state.users.map((u) =>
            u.id === op.userId
              ? { ...u, role: op.role, extraCapabilities: cleanExtras, isActive: op.isActive, updatedAt: now }
              : u
          ),
          auditLogs: [log, ...state.auditLogs],
        },
      },
    };
  }

  if (op.kind === 'adjust_ledger') {
    const row = state.pieceRateLedger.find((r) => r.id === op.rowId);
    if (!row) return { ok: false, message: 'Baris upah borongan tidak ditemukan.' };
    if (row.status === 'paid') return { ok: false, message: 'Baris yang sudah Dibayar terkunci.' };
    const cleanNote = op.adjustmentNote?.trim() || undefined;
    if ((!Number.isFinite(op.adjustmentRp) || op.adjustmentRp === 0) && cleanNote) {
      return {
        ok: false,
        message: 'Catatan penyesuaian wajib disertai nominal (bukan Rp 0).',
      };
    }
    const safeAdjustmentRp = Number.isFinite(op.adjustmentRp) ? op.adjustmentRp : 0;
    const storedNote = safeAdjustmentRp === 0 ? undefined : cleanNote;
    const unitRate = op.unitRateRp !== undefined ? Math.max(0, op.unitRateRp) : row.unitRateRp;
    const gross = computePieceRateGrossRp({
      roleCategory: row.roleCategory,
      qtyPcs: row.qtyPcs,
      titikKancing: row.titikKancing,
      unitRateRp: unitRate,
      adjustmentRp: safeAdjustmentRp,
    });
    return {
      ok: true,
      message: 'Tarif / koreksi item borongan diperbarui.',
      data: {
        next: {
          ...state,
          pieceRateLedger: state.pieceRateLedger.map((r) =>
            r.id === row.id
              ? {
                  ...r,
                  unitRateRp: unitRate,
                  adjustmentRp: safeAdjustmentRp,
                  adjustmentNote: storedNote,
                  grossPayRp: gross,
                }
              : r
          ),
        },
      },
    };
  }

  const paidRes = markPayrollRangePaid({
    ledger: state.pieceRateLedger,
    existingRuns: state.payrollRuns,
    workers: state.workers,
    fromDate: op.fromDate,
    toDate: op.toDate,
    paidBy: actor?.fullName ?? 'Finance / Owner',
    notes: op.notes,
    nowIso: now,
  });
  if (!paidRes.ok || !paidRes.data) return { ok: false, message: paidRes.message };
  const log = makeAuditLog(actor, 'COMMIT_PAYROLL', 'payroll_runs', paidRes.data.payrollRun.id, paidRes.message);
  return {
    ok: true,
    message: paidRes.message,
    data: {
      payrollRun: paidRes.data.payrollRun,
      next: { ...state, pieceRateLedger: paidRes.data.updatedLedger, payrollRuns: [paidRes.data.payrollRun, ...state.payrollRuns], auditLogs: [log, ...state.auditLogs] },
    },
  };
}
