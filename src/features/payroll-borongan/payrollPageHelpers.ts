import type { SignatureColumn } from '../../components/shared/PrintA4Modal';
import type {
  CompanySettings,
  MasterModel,
  PayrollRangeSummary,
  PieceRateLedgerRow,
  UserProfile,
} from '../../types';
import { formatRp, toWibDateKey } from '../../utils/formatters';

export interface ZeroRatePayrollWorkerItem {
  workerId: string;
  workerCode: string;
  workerName: string;
  rowCount: number;
}

export interface ZeroRatePayrollModelItem {
  modelId: string;
  modelCode: string;
  modelName: string;
  samplePhotoUrl?: string;
  rowCount: number;
}

export interface ZeroRatePayrollInspection {
  hasZeroRateRows: boolean;
  zeroRateRowCount: number;
  affectedWorkers: ZeroRatePayrollWorkerItem[];
  affectedModels: ZeroRatePayrollModelItem[];
}

export function computeInitialPayrollDates(
  pieceRateLedger: readonly PieceRateLedgerRow[],
  now: Date = new Date()
): { from: string; to: string } {
  const today = toWibDateKey(now);
  const unpaidDays = pieceRateLedger
    .filter((r) => r.status === 'unpaid')
    .map((r) => toWibDateKey(r.earnedAt));
  const allDays = pieceRateLedger.map((r) => toWibDateKey(r.earnedAt));
  const source = unpaidDays.length > 0 ? unpaidDays : allDays;
  const minDay = source.length > 0 ? source.reduce((a, b) => (a < b ? a : b)) : today;
  const maxDay = source.length > 0 ? source.reduce((a, b) => (a > b ? a : b)) : today;
  return { from: minDay, to: maxDay > today ? maxDay : today };
}

export function syncPayrollDateRangeOnLedgerChange(params: {
  pieceRateLedgerCount: number;
  dateRangeCustomized: boolean;
  currentFromDate: string;
  currentToDate: string;
  initialDates: { from: string; to: string };
}): { fromDate: string; toDate: string; resetCustomized: boolean } {
  if (params.pieceRateLedgerCount === 0) {
    return {
      fromDate: params.initialDates.from,
      toDate: params.initialDates.to,
      resetCustomized: true,
    };
  }
  if (params.dateRangeCustomized) {
    return {
      fromDate: params.currentFromDate,
      toDate: params.currentToDate,
      resetCustomized: false,
    };
  }
  return {
    fromDate: params.initialDates.from,
    toDate: params.initialDates.to,
    resetCustomized: false,
  };
}

export function inspectZeroRatePayrollRows(
  unpaidSummary: PayrollRangeSummary,
  models: readonly MasterModel[]
): ZeroRatePayrollInspection {
  const modelMap = new Map(models.map((m) => [m.id, m]));
  const workerCounts = new Map<string, ZeroRatePayrollWorkerItem>();
  const modelCounts = new Map<string, ZeroRatePayrollModelItem>();
  let zeroRateRowCount = 0;

  for (const worker of [...unpaidSummary.tailors, ...unpaidSummary.buttoners]) {
    for (const row of worker.rows) {
      if (row.status !== 'unpaid' || row.unitRateRp !== 0) continue;
      zeroRateRowCount += 1;

      const existingWorker = workerCounts.get(worker.workerId);
      if (existingWorker) {
        existingWorker.rowCount += 1;
      } else {
        workerCounts.set(worker.workerId, {
          workerId: worker.workerId,
          workerCode: worker.workerCode,
          workerName: worker.workerName,
          rowCount: 1,
        });
      }

      const mdl = modelMap.get(row.modelId);
      const existingModel = modelCounts.get(row.modelId);
      if (existingModel) {
        existingModel.rowCount += 1;
      } else {
        modelCounts.set(row.modelId, {
          modelId: row.modelId,
          modelCode: mdl?.modelCode ?? row.modelId,
          modelName: mdl?.modelName ?? 'Model Belum Terdaftar',
          samplePhotoUrl: mdl?.samplePhotoUrl,
          rowCount: 1,
        });
      }
    }
  }

  return {
    hasZeroRateRows: zeroRateRowCount > 0,
    zeroRateRowCount,
    affectedWorkers: Array.from(workerCounts.values()),
    affectedModels: Array.from(modelCounts.values()),
  };
}

export function buildPayrollPrintSignatures(params: {
  currentUser?: UserProfile | null;
  users?: readonly UserProfile[];
  companySettings: CompanySettings;
}): SignatureColumn[] {
  const activePreparer =
    params.currentUser && params.currentUser.isActive
      ? params.currentUser.fullName.trim() || undefined
      : undefined;
  const activeKoord = params.users
    ?.find((u) => u.isActive && u.role === 'koordinator_produksi')
    ?.fullName.trim() || undefined;
  const activeOwner = params.users
    ?.find((u) => u.isActive && u.role === 'owner')
    ?.fullName.trim() || undefined;
  const companyLabel = params.companySettings.companyName.trim();

  return [
    {
      roleTitle: 'Disiapkan / Diperiksa Oleh',
      personName: activePreparer,
    },
    {
      roleTitle: 'Koordinator Produksi',
      personName: activeKoord,
    },
    {
      roleTitle: companyLabel ? `Disetujui Oleh (Owner — ${companyLabel})` : 'Disetujui Oleh (Owner)',
      personName: activeOwner,
    },
  ];
}

export function formatSignedAdjustmentRp(amountRp: number): string {
  const rounded = Math.round(Number.isFinite(amountRp) ? amountRp : 0);
  if (rounded === 0) return formatRp(0);
  return rounded > 0 ? `+${formatRp(rounded)}` : `-${formatRp(Math.abs(rounded))}`;
}

export function resolveRejectDeductionDraft(params: {
  pieceRateLedger: readonly PieceRateLedgerRow[];
  workerId: string;
  qcId: string;
  spkId: string;
  spkMotifId: string;
  suggestedDeductionRp: number;
  suggestedNote: string;
}): {
  draft: {
    rowId: string;
    unitRateRp: string;
    adjustmentRp: string;
    adjustmentNote: string;
    linkedRejectQcId: string;
  };
  rowWibDay: string;
} | null {
  const unpaidForWorker = params.pieceRateLedger.filter(
    (r) => r.workerId === params.workerId && r.status === 'unpaid'
  );
  const target =
    unpaidForWorker.find((r) => r.spkMotifId === params.spkMotifId) ??
    unpaidForWorker.find((r) => r.spkId === params.spkId) ??
    unpaidForWorker[0];
  if (!target) return null;
  return {
    rowWibDay: toWibDateKey(target.earnedAt),
    draft: {
      rowId: target.id,
      unitRateRp: String(target.unitRateRp),
      adjustmentRp: String(target.adjustmentRp + params.suggestedDeductionRp),
      adjustmentNote: params.suggestedNote,
      linkedRejectQcId: params.qcId,
    },
  };
}
