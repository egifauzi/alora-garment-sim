import type { FabricRollStatus } from './fabric';
import type { GradeBReasonCode } from './production';
import type { GarmentGrade } from './warehouse';

export type PieceRateRoleCategory =
  | 'sewing'
  | 'button_lubang'
  | 'button_pasang'
  | 'button_combined';

export type LedgerPayStatus = 'unpaid' | 'paid';

export interface PieceRateLedgerRow {
  id: string;
  qcInspectionId?: string;
  buttoningAssignmentId?: string;
  spkId: string;
  spkMotifId: string;
  modelId: string;
  workerId: string;
  roleCategory: PieceRateRoleCategory;
  gradeAttributed: GarmentGrade;
  qtyPcs: number;
  titikKancing: number;
  unitRateRp: number;
  isManualRateOverride?: boolean;
  adjustmentRp: number;
  isManualAdjustmentOverride?: boolean;
  adjustmentNote?: string;
  gradeBReason?: GradeBReasonCode;
  gradeBReasonNote?: string;
  gradeBCustomReasonLabel?: string;
  needsTailorFaultAdjustment?: boolean;
  grossPayRp: number;
  status: LedgerPayStatus;
  payrollRunId?: string;
  earnedAt: string;
  paidAt?: string;
}

export interface PayrollRun {
  id: string;
  runCode: string;
  startDate: string;
  endDate: string;
  totalTailorRp: number;
  totalButtonRp: number;
  totalAdjustmentRp: number;
  grandTotalRp: number;
  ledgerRowIds: string[];
  notes?: string;
  paidAt: string;
  paidBy: string;
}

export interface WorkerPayrollSummary {
  workerId: string;
  workerCode: string;
  workerName: string;
  workerType: string;
  mandorGroup: string;
  rows: PieceRateLedgerRow[];
  totalPcs: number;
  totalPoints: number;
  basePayRp: number;
  adjustmentRp: number;
  effectiveAdjustmentRp?: number;
  netPayRp: number;
}

export interface PayrollRangeSummary {
  fromDate: string;
  toDate: string;
  tailors: WorkerPayrollSummary[];
  buttoners: WorkerPayrollSummary[];
  totalTailorRp: number;
  totalButtonRp: number;
  totalAdjustmentRp: number;
  effectiveTotalAdjustmentRp?: number;
  grandTotalRp: number;
  rowIds: string[];
}

export interface DefectiveRollRemovalEvent {
  rollId: string;
  qrCode: string;
  motifId: string;
  motifName: string;
  supplierName: string;
  spkId?: string;
  spkCode?: string;
  yardInitial: number;
  yardRemoved: number;
  pricePerYardRp: number;
  removedValueRp: number;
  reason: string;
  status: FabricRollStatus;
  removedAt: string;
}

export interface SpkMotifValuation {
  spkId: string;
  spkCode: string;
  spkMotifId: string;
  motifId: string;
  motifName: string;
  cutPcs: number;
  netFabricYards: number;
  grossFabricIssuedRp: number;
  removedDefectiveRp: number;
  netFabricUsedRp: number;
  allocatedAccessoriesRp: number;
  materialPoolRp: number;
  earnedLaborGradeARp: number;
  earnedLaborGradeBRp: number;
  unitMaterialCostExact: number;
  unitHppGradeAExact: number;
  unitHppGradeBExact: number;
  preQcPcs: number;
  transitGradeAPcs: number;
  transitGradeBPcs: number;
  fgReadyGradeAPcs: number;
  fgReadyGradeBPcs: number;
  netShippedGradeAPcs: number;
  netShippedGradeBPcs: number;
  returnPendingQcPcs: number;
  rejectTailorPcs?: number;
  preQcWipRp: number;
  postQcTransitAndReturnRp: number;
  scrappedRejectMaterialRp: number;
  fgReadyGradeARp: number;
  fgReadyGradeBRp: number;
  shippedCogsRp: number;
}

export interface FactoryValuationReport {
  rawFabricInStockRp: number;
  accessoriesInStockRp: number;
  grossFabricIssuedToSpkRp: number;
  removedDefectiveFabricRp: number;
  netFabricUsedInSpkRp: number;
  netAllocatedSpkAccessoriesRp: number;
  totalEarnedPieceRateLaborRp: number;
  removedDefectiveRollsRp: number;
  removedDefectiveRollEvents: DefectiveRollRemovalEvent[];
  supplierRefundReceivedRp: number;
  preQcWipRp: number;
  postQcTransitAndReturnRp: number;
  scrappedRejectMaterialRp: number;
  fgReadyGradeARp: number;
  fgReadyGradeBRp: number;
  fgReadyTotalRp: number;
  netShippedCogsRp: number;
  totalSpkInputsExactRp: number;
  totalSpkAccountedExactRp: number;
  conservationDriftExactRp: number;
  unallocatedFloorSuppliesRp: number;
  wasteMajunSoldRevenueRp: number;
  unpaidPayrollLiabilityRp: number;
  paidPayrollDisbursedRp: number;
  motifBreakdowns: SpkMotifValuation[];
  bestSellerModels: Array<{
    modelId: string;
    modelCode: string;
    modelName: string;
    shippedPcs: number;
    estimatedRevenueRp: number;
  }>;
}
