import type {
  ActionResult,
  MasterModel,
  PayrollRangeSummary,
  PayrollRun,
  PieceRateLedgerRow,
  Worker,
  WorkerPayrollSummary,
} from '../types';
import { toWibDateKey } from '../utils/formatters';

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
  const base =
    row.roleCategory === 'sewing'
      ? row.qtyPcs * row.unitRateRp
      : row.qtyPcs * row.titikKancing * row.unitRateRp;
  return Math.max(0, base + row.adjustmentRp);
}

/**
 * Propagate tariff updates on a MasterModel to all UNPAID piece_rate_ledger rows
 * of that model (PAID rows stay locked & immutable!).
 */
export function recalculateUnpaidLedgerForModel(params: {
  ledger: PieceRateLedgerRow[];
  model: MasterModel;
  workers: Worker[];
}): PieceRateLedgerRow[] {
  const workerMap = new Map(params.workers.map((w) => [w.id, w]));

  return params.ledger.map((row) => {
    if (row.status === 'paid' || row.modelId !== params.model.id) {
      return row;
    }

    const worker = workerMap.get(row.workerId);
    let unitRateRp = row.unitRateRp;
    if (row.roleCategory === 'sewing') {
      unitRateRp =
        worker?.workerType === 'cmt_maklon' && params.model.cmtRateRp > 0
          ? params.model.cmtRateRp
          : params.model.sewingRateRp;
    } else if (row.roleCategory === 'button_lubang') {
      unitRateRp = params.model.lubangRatePerTitikRp;
    } else if (row.roleCategory === 'button_pasang') {
      unitRateRp = params.model.pasangRatePerTitikRp;
    } else if (row.roleCategory === 'button_combined') {
      unitRateRp =
        params.model.lubangRatePerTitikRp + params.model.pasangRatePerTitikRp;
    }

    const grossPayRp = computePieceRateGrossRp({
      roleCategory: row.roleCategory,
      qtyPcs: row.qtyPcs,
      titikKancing: row.titikKancing,
      unitRateRp,
      adjustmentRp: row.adjustmentRp,
    });

    return {
      ...row,
      unitRateRp,
      grossPayRp,
    };
  });
}

/**
 * Flexible Date-Range Aggregator (`fromDate`..`toDate` inclusive in Asia/Jakarta WIB).
 * Pulls ONLY `status === 'unpaid'` rows so previously paid rows can NEVER double-pay.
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
          const rowBase =
            r.roleCategory === 'sewing'
              ? r.qtyPcs * r.unitRateRp
              : r.qtyPcs * r.titikKancing * r.unitRateRp;
          basePayRp += rowBase;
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

  return {
    fromDate: params.fromDate,
    toDate: params.toDate,
    tailors,
    buttoners,
    totalTailorRp,
    totalButtonRp,
    totalAdjustmentRp,
    grandTotalRp: totalTailorRp + totalButtonRp,
    rowIds: filtered.map((r) => r.id),
  };
}

/**
 * Atomic Mark-Paid Locking:
 * Transitions matching unpaid rows in `[fromDate..toDate]` (or explicit `rowIds`)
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
  const runSeq = params.existingRuns.length + 1;
  const runId = `prun-${Date.now()}-${runSeq}`;
  const runCode = `PAY-${params.toDate.replace(/-/g, '')}-${String(runSeq).padStart(3, '0')}`;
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
    totalAdjustmentRp: summary.totalAdjustmentRp,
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
