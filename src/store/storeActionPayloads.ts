import type {
  FgTrackingMode,
  GarmentSize,
  GelarRollDisposition,
  GradeBReasonBreakdown,
  GradeBReasonCode,
  QcSizeMatrix,
  RejectDispositionStatus,
} from '../types';

export interface ScanInFabricRollsOptions {
  entryType?: 'supplier_receipt' | 'return_from_gelar';
  receivingLocation?: string;
}

export interface AddMotifToSpkPayload {
  spkId: string;
  motifId: string;
  targetRolls: number;
}

export interface UpdateSpkMotifTargetRollsPayload {
  spkId: string;
  spkMotifId: string;
  targetRolls: number;
}

export interface RemoveMotifFromSpkPayload {
  spkId: string;
  spkMotifId: string;
  reason?: string;
}

export interface CancelSpkPayload {
  spkId: string;
  cancelReason: string;
}

export interface ResumePausedSpkPayload {
  spkId: string;
  note?: string;
}

export interface GelarRollInspectionItem {
  rollId?: string;
  qrCode?: string;
  disposition: GelarRollDisposition;
  reason?: string;
  defectReason?: string;
  yardReturned?: number;
  returnReason?: string;
  targetSpkId?: string;
  allowOverTarget?: boolean;
  overTargetReason?: string;
  holdReason?: string;
}

export interface SubmitGelarBatchInspectionPayload {
  spkId: string;
  items: GelarRollInspectionItem[];
}

export interface RecordQcInspectionPayload {
  sewingAssignmentId: string;
  buttoningAssignmentId?: string;
  passedGradeAPcs: number;
  reworkSeamPcs: number;
  reworkPanelPcs: number;
  permakMetersUsed: number;
  gradeBKainPcs: number;
  gradeBJahitPcs: number;
  rejectTailorPcs?: number;
  rejectReasonNote?: string;
  gradeBReason?: GradeBReasonCode;
  gradeBReasonBreakdown?: GradeBReasonBreakdown;
  gradeBReasonNote?: string;
  sizeMatrix?: Partial<QcSizeMatrix>;
  resolvesReworkBySize?: Partial<Record<GarmentSize, number>>;
  fgTrackingMode?: FgTrackingMode;
  fgRackLocation?: string;
  gradeBRackLocation?: string;
  rejectStorageLocation?: string;
  autoCreateFgBatches?: boolean;
  idempotencyKey?: string;
  notes?: string;
}

export interface UpdateRejectDispositionPayload {
  rejectId: string;
  storageLocation: string;
  dispositionStatus: RejectDispositionStatus;
  dispositionNote?: string;
}

export interface AdjustPieceRateLedgerRowPayload {
  rowId: string;
  unitRateRp?: number;
  adjustmentRp: number;
  adjustmentNote?: string;
  linkedRejectQcId?: string;
}
