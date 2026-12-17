import type {
  ClosureType,
  FgTrackingMode,
  GarmentSize,
  GelarRollDisposition,
  GradeBReasonBreakdown,
  GradeBReasonCode,
  QcSizeMatrix,
  RejectDispositionStatus,
  ScanInEntryType,
  WarehouseTransferAssetKind,
  WarehouseTransferMode,
} from '../types';

export interface ScanInFabricRollsOptions {
  entryType?: ScanInEntryType;
  receivingLocation?: string;
  warehouseId?: string;
}

export interface ReceiveFabricRollsPayload {
  fabricTypeId: string;
  motifName: string;
  colorVariant: string;
  photoUrl?: string;
  minStockYards?: number;
  supplierName: string;
  rackLocation: string;
  warehouseId?: string;
  rollCount: number;
  yardPerRoll: number;
  rollYards?: number[];
  pricePerYardRp: number;
  priceStatus?: 'confirmed' | 'pending_finance';
  forceNewLot?: boolean;
}

export interface CreateSpkPayload {
  modelId: string;
  titikKancing?: number;
  warehouseId?: string;
  isUrgent?: boolean;
  notes?: string;
  motifs: Array<{ motifId: string; targetRolls: number }>;
}

export interface UpsertModelPayload {
  id?: string;
  modelCode: string;
  modelName: string;
  category: string;
  samplePhotoUrl?: string;
  closureType: ClosureType;
  titikKancing: number;
  sewingRateRp: number;
  cmtRateRp: number;
  cuttingRateRp?: number;
  lubangRatePerTitikRp: number;
  pasangRatePerTitikRp: number;
  sellingPriceEstimateRp: number;
  effectiveFromDate?: string;
}

export interface UpsertWarehouseSitePayload {
  id?: string;
  code: string;
  name: string;
  address: string;
  isDefault?: boolean;
  isActive?: boolean;
  supportsRawFabric?: boolean;
  supportsFinishedGoods?: boolean;
  supportsAccessories?: boolean;
  supportsProductionFloor?: boolean;
}

export interface CreateWarehouseTransferPayload {
  fromWarehouseId: string;
  toWarehouseId: string;
  assetKind: WarehouseTransferAssetKind;
  mode: WarehouseTransferMode;
  targetRackLocation?: string;
  rollIds?: string[];
  fgBatchId?: string;
  fgQtyPcs?: number;
  fgUnitQrs?: string[];
  inventoryItemId?: string;
  accessoryQty?: number;
  notes?: string;
}

export interface ReceiveWarehouseTransferPayload {
  transferId: string;
  targetRackLocation?: string;
  scannedQr?: string;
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

export interface DropReturnedSpkMotifPayload {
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
  gradeBCustomReasonLabel?: string;
  gradeBCustomIsTailorFault?: boolean;
  sizeMatrix?: Partial<QcSizeMatrix>;
  resolvesReworkBySize?: Partial<Record<GarmentSize, number>>;
  fgTrackingMode?: FgTrackingMode;
  fgRackLocation?: string;
  gradeBRackLocation?: string;
  rejectStorageLocation?: string;
  autoCreateFgBatches?: boolean;
  evidencePhotos?: string[];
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
