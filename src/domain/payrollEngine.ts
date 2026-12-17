import type {
  ActionResult,
  CompanySettings,
  MasterModel,
  PayrollRangeSummary,
  PayrollRun,
  PieceRateLedgerRow,
  Worker,
  WorkerPayrollSummary,
} from '../types';
import { toWibDateKey } from '../utils/formatters';
import { allocateNextSequentialCode, createUniqueEntityId } from '../utils/idGenerator';

export function computePieceRateBaseRp(row: {
  roleCategory: PieceRateLedgerRow['roleCategory'];
  qtyPcs: number;
  titikKancing: number;
  unitRateRp: number;
}): number {
  return row.roleCategory === 'sewing'
    ? row.qtyPcs * row.unitRateRp
    : row.qtyPcs * row.titikKancing * row.unitRateRp;
}

/**
 * Pure calculator for Gross Pay of a single piece-rate row:
 * - sewing: qtyPcs * unitRateRp + adjustmentRp
 * - button_*: qtyPcs * titikKancing * unitRateRp + adjustmentRp
 */
export function computePieceRateGrossRp(row: {
  roleCategory: PieceRateLedgerRow['roleCategory'];
  qtyPcs: number;
  titikKancing: number;
  unitRateRp: number;
  adjustmentRp: number;
}): number {
  return Math.max(0, computePieceRateBaseRp(row) + row.adjustmentRp);
}

/**
 * Reconciled per-row adjustment (`grossPayRp - basePayRp`) so negative deductions
 * clamped at `Rp 0` reconcile cleanly (`basePayRp + effectiveAdjustmentRp === grossPayRp`).
 */
export function computeEffectiveRowAdjustmentRp(row: {
  roleCategory: PieceRateLedgerRow['roleCategory'];
  qtyPcs: number;
  titikKancing: number;
  unitRateRp: number;
  grossPayRp: number;
}): number {
  return row.grossPayRp - computePieceRateBaseRp(row);
}

export function resolveWorkerEffectiveAdjustmentRp(worker: {
  basePayRp: number;
  netPayRp: number;
  effectiveAdjustmentRp?: number;
}): number {
  return worker.effectiveAdjustmentRp ?? worker.netPayRp - worker.basePayRp;
}

export function resolveExpectedModelUnitRateRp(
  model: MasterModel,
  roleCategory: PieceRateLedgerRow['roleCategory'],
  workerType?: Worker['workerType']
): number {
  if (roleCategory === 'sewing') {
    return workerType === 'cmt_maklon' && model.cmtRateRp > 0
      ? model.cmtRateRp
      : model.sewingRateRp;
  }
  if (roleCategory === 'button_lubang') return model.lubangRatePerTitikRp;
  if (roleCategory === 'button_pasang') return model.pasangRatePerTitikRp;
  return model.lubangRatePerTitikRp + model.pasangRatePerTitikRp;
}

type GradeBReductionSettings = Pick<
  CompanySettings,
  'gradeBTailorFaultReductionPct' | 'gradeBNonFaultReductionPct' | 'gradeBButtonReductionPct'
>;

export function computeAutoGradeBAdjustmentRp(
  row: Pick<
    PieceRateLedgerRow,
    'gradeAttributed' | 'roleCategory' | 'gradeBReason' | 'qtyPcs' | 'titikKancing'
  > & { needsTailorFaultAdjustment?: boolean },
  unitRateRp: number,
  settings?: GradeBReductionSettings
): number {
  if (row.gradeAttributed !== 'B') return 0;
  const baseRp = computePieceRateBaseRp({
    roleCategory: row.roleCategory,
    qtyPcs: row.qtyPcs,
    titikKancing: row.titikKancing,
    unitRateRp,
  });
  const isTailorFault =
    row.gradeBReason === 'kesalahan_penjahit' ||
    (row.gradeBReason === 'lainnya' && row.needsTailorFaultAdjustment === true);
  const pct =
    row.roleCategory === 'sewing'
      ? isTailorFault
        ? (settings?.gradeBTailorFaultReductionPct ?? 20)
        : (settings?.gradeBNonFaultReductionPct ?? 0)
      : (settings?.gradeBButtonReductionPct ?? 10);
  const reduction = pct > 0 ? Math.round((baseRp * pct) / 100) : 0;
  return reduction > 0 ? -reduction : 0;
}

/**
 * Propagate tariff updates on a MasterModel to eligible UNPAID piece_rate_ledger rows
 * of that model:
 * - PAID rows stay locked & immutable.
 * - Rows with manual rate overrides (`isManualRateOverride` or `unitRateRp > 0` differing
 *   from `previousModel` expected rate) stay protected.
 * - When `effectiveFromDate` (`YYYY-MM-DD` WIB) is set, rows earned before that WIB date
 *   stay untouched.
 */
export function recalculateUnpaidLedgerForModel(params: {
  ledger: PieceRateLedgerRow[];
  model: MasterModel;
  workers: Worker[];
  effectiveFromDate?: string;
  previousModel?: MasterModel;
  companySettings?: GradeBReductionSettings;
}): PieceRateLedgerRow[] {
  const workerMap = new Map(params.workers.map((w) => [w.id, w]));
  const cutoffDate = params.effectiveFromDate?.trim() || undefined;

  return params.ledger.map((row) => {
    if (row.status === 'paid' || row.modelId !== params.model.id) {
      return row;
    }
    if (row.isManualRateOverride === true) {
      return row;
    }
    const worker = workerMap.get(row.workerId);
    if (params.previousModel && row.unitRateRp > 0) {
      const prevExpected = resolveExpectedModelUnitRateRp(
        params.previousModel,
        row.roleCategory,
        worker?.workerType
      );
      if (row.unitRateRp !== prevExpected) {
        return row;
      }
    }
    if (cutoffDate && toWibDateKey(row.earnedAt) < cutoffDate) {
      return row;
    }

    const unitRateRp = resolveExpectedModelUnitRateRp(
      params.model,
      row.roleCategory,
      worker?.workerType
    );
    let nextAdjustmentRp = row.adjustmentRp;
    if (row.gradeAttributed === 'B' && row.isManualAdjustmentOverride !== true) {
      const prevAutoAdj = computeAutoGradeBAdjustmentRp(
        row,
        row.unitRateRp,
        params.companySettings
      );
      if (row.adjustmentRp === prevAutoAdj) {
        nextAdjustmentRp = computeAutoGradeBAdjustmentRp(
          row,
          unitRateRp,
          params.companySettings
        );
      }
    }
    const grossPayRp = computePieceRateGrossRp({
      roleCategory: row.roleCategory,
      qtyPcs: row.qtyPcs,
      titikKancing: row.titikKancing,
      unitRateRp,
      adjustmentRp: nextAdjustmentRp,
    });

    return {
      ...row,
      unitRateRp,
      adjustmentRp: nextAdjustmentRp,
      grossPayRp,
    };
  });
}

/**
 * Flexible Date-Range Aggregator (`fromDate`..`toDate` inclusive in Asia/Jakarta WIB).
 * Pulls ONLY `status === 'unpaid'` rows by default so previously paid rows can NEVER double-pay.
 */
export function buildPayrollRangeSummary(params: {
  ledger: PieceRateLedgerRow[];
  workers: Worker[];
  fromDate: string;
  toDate: string;
  includePaid?: boolean;
}): PayrollRangeSummary {
  const workerMap = new Map(params.workers.map((w) => [w.id, w]));

  const filtered = params.ledger.filter((row) => {
    if (!params.includePaid && row.status !== 'unpaid') return false;
    const wibDay = toWibDateKey(row.earnedAt);
    return wibDay >= params.fromDate && wibDay <= params.toDate;
  });

  const groupRows = (rows: PieceRateLedgerRow[]): WorkerPayrollSummary[] => {
    const byWorker = new Map<string, PieceRateLedgerRow[]>();
    for (const r of rows) {
      const arr = byWorker.get(r.workerId) ?? [];
      arr.push(r);
      byWorker.set(r.workerId, arr);
    }

    return Array.from(byWorker.entries())
      .map(([workerId, wRows]) => {
        const w = workerMap.get(workerId);
        let totalPcs = 0;
        let totalPoints = 0;
        let basePayRp = 0;
        let adjustmentRp = 0;
        let netPayRp = 0;
        for (const r of wRows) {
          totalPcs += r.qtyPcs;
          totalPoints += r.qtyPcs * r.titikKancing;
          basePayRp += computePieceRateBaseRp(r);
          adjustmentRp += r.adjustmentRp;
          netPayRp += r.grossPayRp;
        }
        return {
          workerId,
          workerCode: w?.workerCode ?? workerId,
          workerName: w?.fullName ?? 'Pekerja',
          workerType: w?.workerType ?? 'penjahit_internal',
          mandorGroup: w?.mandorGroup ?? '-',
          rows: wRows,
          totalPcs,
          totalPoints,
          basePayRp,
          adjustmentRp,
          effectiveAdjustmentRp: netPayRp - basePayRp,
          netPayRp,
        };
      })
      .sort((a, b) => b.netPayRp - a.netPayRp);
  };

  const tailorRows = filtered.filter((r) => r.roleCategory === 'sewing');
  const buttonRows = filtered.filter((r) => r.roleCategory !== 'sewing');

  const tailors = groupRows(tailorRows);
  const buttoners = groupRows(buttonRows);

  const totalTailorRp = tailors.reduce((s, t) => s + t.netPayRp, 0);
  const totalButtonRp = buttoners.reduce((s, b) => s + b.netPayRp, 0);
  const totalAdjustmentRp = filtered.reduce((s, r) => s + r.adjustmentRp, 0);
  const effectiveTotalAdjustmentRp = filtered.reduce(
    (s, r) => s + computeEffectiveRowAdjustmentRp(r),
    0
  );

  return {
    fromDate: params.fromDate,
    toDate: params.toDate,
    tailors,
    buttoners,
    totalTailorRp,
    totalButtonRp,
    totalAdjustmentRp,
    effectiveTotalAdjustmentRp,
    grandTotalRp: totalTailorRp + totalButtonRp,
    rowIds: filtered.map((r) => r.id),
  };
}

/**
 * Atomic Mark-Paid Locking:
 * Transitions matching unpaid rows in `[fromDate..toDate]`
 * to `status: 'paid'`, attaches `payrollRunId`, and creates an immutable `PayrollRun`.
 * Re-running on an overlapping date range yields 0% double-pay!
 */
export function markPayrollRangePaid(params: {
  ledger: PieceRateLedgerRow[];
  existingRuns: PayrollRun[];
  workers: Worker[];
  fromDate: string;
  toDate: string;
  paidBy: string;
  notes?: string;
  nowIso?: string;
}): ActionResult<{ updatedLedger: PieceRateLedgerRow[]; payrollRun: PayrollRun }> {
  if (!params.fromDate || !params.toDate || params.toDate < params.fromDate) {
    return {
      ok: false,
      message: 'Rentang tanggal payroll tidak valid (Sampai >= Dari).',
    };
  }

  const summary = buildPayrollRangeSummary({
    ledger: params.ledger,
    workers: params.workers,
    fromDate: params.fromDate,
    toDate: params.toDate,
  });

  if (summary.rowIds.length === 0) {
    return {
      ok: false,
      message: 'Tidak ada item upah borongan berstatus Belum Dibayar pada rentang tanggal ini.',
    };
  }

  const nowIso = params.nowIso ?? new Date().toISOString();
  const dateStamp = params.toDate.replace(/-/g, '');
  const { code: runCode } = allocateNextSequentialCode(
    params.existingRuns.map((r) => r.runCode),
    (seq) => `PAY-${dateStamp}-${String(seq).padStart(3, '0')}`,
    params.existingRuns.length + 1
  );
  const runId = createUniqueEntityId('prun', new Set(params.existingRuns.map((r) => r.id)));
  const targetSet = new Set(summary.rowIds);

  const updatedLedger = params.ledger.map((row) =>
    targetSet.has(row.id) && row.status === 'unpaid'
      ? {
          ...row,
          status: 'paid' as const,
          payrollRunId: runId,
          paidAt: nowIso,
        }
      : row
  );

  const payrollRun: PayrollRun = {
    id: runId,
    runCode,
    startDate: params.fromDate,
    endDate: params.toDate,
    totalTailorRp: summary.totalTailorRp,
    totalButtonRp: summary.totalButtonRp,
    totalAdjustmentRp: summary.effectiveTotalAdjustmentRp ?? summary.totalAdjustmentRp,
    grandTotalRp: summary.grandTotalRp,
    ledgerRowIds: summary.rowIds,
    notes: params.notes,
    paidAt: nowIso,
    paidBy: params.paidBy,
  };

  return {
    ok: true,
    message: `Payroll ${runCode} berhasil dikunci Dibayar (${summary.rowIds.length} item, total Rp ${summary.grandTotalRp.toLocaleString('id-ID')}).`,
    data: { updatedLedger, payrollRun },
  };
}
