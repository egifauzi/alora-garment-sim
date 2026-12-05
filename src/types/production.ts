export type GarmentSize = 'ALL' | 'S' | 'M' | 'L' | 'XL';

export type SizeCutBreakdown = Record<GarmentSize, number>;

export type SpkStatus =
  | 'planned'
  | 'cutting'
  | 'in_progress'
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
}

export interface ProductionSpk {
  id: string;
  spkCode: string;
  modelId: string;
  titikKancing: number;
  status: SpkStatus;
  notes?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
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
  idempotencyKey?: string;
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
