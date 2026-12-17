import type { UserRole } from './auth';

export type GarmentSize = 'ALL' | 'S' | 'M' | 'L' | 'XL';

export type SizeCutBreakdown = Record<GarmentSize, number>;

export type SpkStatus =
  | 'planned'
  | 'cutting'
  | 'ditunda_kain_cacat'
  | 'in_progress'
  | 'partial_warehouse'
  | 'completed'
  | 'cancelled';

export interface SpkMotifItem {
  id: string;
  spkId: string;
  motifId: string;
  targetRolls: number;
  sizeCutBreakdown: SizeCutBreakdown;
  totalCutPcs: number;
  cuttingCompletedAt?: string;
  droppedAt?: string;
  droppedReason?: string;
}

export interface ProductionSpk {
  id: string;
  spkCode: string;
  modelId: string;
  titikKancing: number;
  status: SpkStatus;
  isUrgent?: boolean;
  warehouseId?: string;
  notes?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  pausedAt?: string;
  pauseReason?: string;
  cancelledAt?: string;
  cancelReason?: string;
}

export interface RemnantPermakStock {
  motifId: string;
  balanceMeters: number;
  updatedAt: string;
}

export interface RemnantPermakTx {
  id: string;
  motifId: string;
  spkId?: string;
  txType: 'in_from_cutting' | 'used_in_qc_rework' | 'adjustment';
  meters: number;
  notes?: string;
  createdAt: string;
}

export interface WasteLog {
  id: string;
  spkId?: string;
  weightKg: number;
  status: 'stored' | 'sold';
  soldDate?: string;
  soldAmountRp: number;
  buyerNotes?: string;
  createdAt: string;
}

export interface SewingAssignment {
  id: string;
  spkId: string;
  spkMotifId: string;
  workerId: string;
  assignedPcs: number;
  returnedUnsewnPcs: number;
  sizeBreakdown?: Partial<Record<GarmentSize, number>>;
  returnedSizeBreakdown?: Partial<Record<GarmentSize, number>>;
  transferredFromId?: string;
  notes?: string;
  assignedAt: string;
}

export type ButtoningMode = 'combined' | 'split';

export interface ButtoningAssignment {
  id: string;
  spkId: string;
  spkMotifId: string;
  sewingAssignmentId?: string;
  mode: ButtoningMode;
  lubangWorkerId: string;
  pasangWorkerId: string;
  qtyPcs: number;
  titikKancing: number;
  completedAt?: string;
  createdAt: string;
}

export type GradeBReasonCode =
  | 'habis_bahan'
  | 'kesalahan_penjahit'
  | 'cacat_kain_supplier'
  | 'rework'
  | 'lainnya';

export type GradeBReasonBreakdown = Partial<Record<GradeBReasonCode, number>>;

export const GRADE_B_REASON_LABELS: Record<GradeBReasonCode, string> = {
  habis_bahan: 'Habis bahan / kain permak habis',
  kesalahan_penjahit: 'Kesalahan penjahit',
  cacat_kain_supplier: 'Cacat kain dari supplier',
  rework: 'Rework',
  lainnya: 'Alasan lainnya',
};

export interface QcSizeCell {
  gradeA: number;
  gradeB: number;
  rework: number;
  reject: number;
}

export type QcSizeMatrix = Record<GarmentSize, QcSizeCell>;

export type RejectDispositionStatus =
  | 'di_karantina'
  | 'diambil_penjahit'
  | 'dialihkan_majun_bs'
  | 'dimusnahkan';

export const REJECT_DISPOSITION_LABELS: Record<RejectDispositionStatus, string> = {
  di_karantina: 'Di Area Reject',
  diambil_penjahit: 'Diambil Penjahit',
  dialihkan_majun_bs: 'Dialihkan ke Majun / BS',
  dimusnahkan: 'Dimusnahkan',
};

export interface RejectInventoryRecord {
  id: string;
  rejectCode: string;
  qcInspectionId: string;
  spkId: string;
  spkMotifId: string;
  sewingAssignmentId: string;
  workerId: string;
  qtyPcs: number;
  sizeBreakdown?: Partial<Record<GarmentSize, number>>;
  storageLocation: string;
  dispositionStatus: RejectDispositionStatus;
  reasonNote?: string;
  dispositionNote?: string;
  evidencePhotos?: string[];
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface QcInspection {
  id: string;
  spkId: string;
  spkMotifId: string;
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
  rejectCompensatedLedgerRowId?: string;
  gradeBReason?: GradeBReasonCode;
  gradeBReasonBreakdown?: GradeBReasonBreakdown;
  gradeBReasonNote?: string;
  gradeBCustomReasonLabel?: string;
  gradeBCustomIsTailorFault?: boolean;
  sizeMatrix?: Partial<QcSizeMatrix>;
  resolvesReworkPcs?: number;
  resolvesReworkBySize?: Partial<Record<GarmentSize, number>>;
  fgTrackingMode?: 'batch' | 'per_pcs';
  generatedBatchIds?: string[];
  generatedRejectId?: string;
  idempotencyKey?: string;
  evidencePhotos?: string[];
  notes?: string;
  inspectedAt: string;
}

export interface SteamEntry {
  id: string;
  spkId: string;
  spkMotifId: string;
  steamedGradeAPcs: number;
  handedToFg: boolean;
  steamedAt: string;
}

export interface QcInProcessLog {
  id: string;
  spkId: string;
  spkMotifId: string;
  sewingAssignmentId?: string;
  workerId?: string;
  sampledPcs: number;
  passedPcs: number;
  defectPcs: number;
  actionNote: string;
  notes?: string;
  loggedByName: string;
  loggedByRole: UserRole;
  inspectedAt: string;
}

export interface RecordQcInProcessParams {
  spkMotifId: string;
  sewingAssignmentId?: string;
  workerId?: string;
  sampledPcs: number;
  passedPcs: number;
  defectPcs: number;
  actionNote: string;
  notes?: string;
}
