import type { TransitionMode } from '../features/auth/moduleTransition';
import type { AuditSyncQueueItem } from '../services/auditLogSync';
import type { StorageQuotaSnapshot } from '../utils/storageQuota';
import type {
  AddMotifToSpkPayload,
  AdjustPieceRateLedgerRowPayload,
  CancelSpkPayload,
  RecordQcInspectionPayload,
  RemoveMotifFromSpkPayload,
  ResumePausedSpkPayload,
  ScanInFabricRollsOptions,
  SubmitGelarBatchInspectionPayload,
  UpdateRejectDispositionPayload,
  UpdateSpkMotifTargetRollsPayload,
} from './storeActionPayloads';
import type {
  ActionResult,
  ActiveNavIntent,
  AuditLogEntry,
  ButtoningAssignment,
  ButtoningMode,
  ClosureType,
  CompanySettings,
  CustomerReturn,
  FabricMotif,
  FabricRoll,
  FabricType,
  FactoryValuationReport,
  FgTrackingMode,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  GarmentGrade,
  GarmentSize,
  InventoryAllocationTarget,
  InventoryCategory,
  InventoryItem,
  InventoryTransaction,
  InventoryTxType,
  MasterModel,
  MinStockAlert,
  NavIntent,
  NavTabId,
  OutboundLog,
  PayrollRangeSummary,
  PayrollRun,
  PieceRateLedgerRow,
  ProductionSpk,
  QcInProcessLog,
  QcInspection,
  RecordQcInProcessParams,
  RejectInventoryRecord,
  RemnantPermakStock,
  RemnantPermakTx,
  SewingAssignment,
  SizeCutBreakdown,
  SpkMotifItem,
  SteamEntry,
  SupplierReturnStatus,
  SupplierSettlementType,
  SuratJalanRetur,
  UserProfile,
  UserRole,
  WasteLog,
  Worker,
  WorkerType,
} from '../types';

export interface AloraDataset {
  users: UserProfile[];
  companySettings: CompanySettings;
  models: MasterModel[];
  workers: Worker[];
  fabricTypes: FabricType[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  suratJalanReturs: SuratJalanRetur[];
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  remnantPermakStocks: RemnantPermakStock[];
  remnantPermakTxs: RemnantPermakTx[];
  wasteLogs: WasteLog[];
  sewingAssignments: SewingAssignment[];
  buttoningAssignments: ButtoningAssignment[];
  qcInProcessLogs: QcInProcessLog[];
  qcInspections: QcInspection[];
  rejectRecords: RejectInventoryRecord[];
  steamEntries: SteamEntry[];
  fgBatches: FinishedGoodsBatch[];
  fgUnits: FinishedGoodsUnit[];
  outboundLogs: OutboundLog[];
  customerReturns: CustomerReturn[];
  inventoryItems: InventoryItem[];
  inventoryTransactions: InventoryTransaction[];
  pieceRateLedger: PieceRateLedgerRow[];
  payrollRuns: PayrollRun[];
  auditLogs: AuditLogEntry[];
}

export type AloraState = AloraDataset;
export type SimulationPresetId = 'ringkas' | 'kaya';
export type SimulationPreset = SimulationPresetId | null;
export type { RecordQcInProcessParams };
export * from './storeActionPayloads';

export interface ReceiveFabricRollsPayload {
  fabricTypeId: string;
  motifName: string;
  colorVariant: string;
  photoUrl?: string;
  minStockYards?: number;
  supplierName: string;
  rackLocation: string;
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
  lubangRatePerTitikRp: number;
  pasangRatePerTitikRp: number;
  sellingPriceEstimateRp: number;
  effectiveFromDate?: string;
}

export interface AloraStoreContextValue extends AloraDataset {
  currentUser: UserProfile | null;
  isDevSession: boolean;
  splashReplayCount: number;
  activeTab: NavTabId;
  tabTransitionMode: TransitionMode;
  navIntent: ActiveNavIntent | null;
  setActiveTab: (tab: NavTabId) => void;
  navigateToTab: (tab: NavTabId, intent?: NavIntent) => void;
  clearNavIntent: () => void;
  loginWithCredentials: (identifier: string, pinOrPassword: string) => ActionResult<UserProfile>;
  loginAsRole: (roleOrUserId: UserRole | string) => ActionResult<UserProfile>;
  devSwitchRole: (role: UserRole) => ActionResult<UserProfile>;
  simulationPreset?: SimulationPreset;
  datasetEpoch?: number;
  loadSimulationDataset?: (preset: SimulationPresetId) => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
  resetSimulationData: () => void;
  clearAllOperationalData: () => void;
  replaySplashScreen: () => void;
  logout: () => void;

  // Computed live selectors
  minStockAlerts: MinStockAlert[];
  storageQuota: StorageQuotaSnapshot;
  storageQuotaExceeded: boolean;
  isAuditSyncActive: boolean;
  auditSyncQueue: AuditSyncQueueItem[];
  auditSyncPendingCount: number;
  auditSyncFailedCount: number;
  auditSyncLastError: string | null;
  retryFailedAuditSync: () => Promise<void>;
  dismissAuditSyncError: () => void;
  valuationReport: FactoryValuationReport;
  getValuationByPeriod: (fromDate?: string, toDate?: string) => FactoryValuationReport;
  getPayrollSummary: (fromDate: string, toDate: string, includePaid?: boolean) => PayrollRangeSummary;

  // 1. Gudang Kain & Retur Supplier
  addFabricType: (code: string, name: string, description?: string) => ActionResult<FabricType>;
  deleteFabricType: (fabricTypeId: string) => ActionResult;
  setFabricTypeActive: (fabricTypeId: string, isActive: boolean) => ActionResult;
  receiveFabricRolls: (payload: ReceiveFabricRollsPayload) => ActionResult<{ motif: FabricMotif; rolls: FabricRoll[] }>;
  scanInFabricRolls: (
    qrCodes: string[],
    rackLocation?: string,
    options?: ScanInFabricRollsOptions
  ) => ActionResult<{ count: number }>;
  scanOutRollsToSpk: (
    spkId: string,
    qrCodes: string[],
    options?: { allowOverTarget?: boolean; overTargetReason?: string }
  ) => ActionResult<{ count: number }>;
  createSuratJalanRetur: (params: {
    supplierName: string;
    rollIds: string[];
    notes?: string;
  }) => ActionResult<SuratJalanRetur>;
  updateSuratJalanReturStatus: (params: {
    sjId: string;
    status: SupplierReturnStatus;
    settlementType?: SupplierSettlementType;
    settlementAmountRp?: number;
  }) => ActionResult;
  settleRollFinancePrice: (rollIds: string[], pricePerYardRp: number) => ActionResult;
  correctConfirmedRollPrice: (params: {
    rollIds: string[];
    newPricePerYardRp: number;
    reason?: string;
  }) => ActionResult;

  // 2. Perencanaan SPK & Cutting / Meja Gelar
  createMultiMotifSpk: (payload: CreateSpkPayload) => ActionResult<ProductionSpk>;
  addMotifToSpk: (payload: AddMotifToSpkPayload) => ActionResult<SpkMotifItem>;
  updateSpkMotifTargetRolls: (payload: UpdateSpkMotifTargetRollsPayload) => ActionResult<SpkMotifItem>;
  removeMotifFromSpk: (payload: RemoveMotifFromSpkPayload) => ActionResult;
  cancelSpk: (payload: CancelSpkPayload) => ActionResult<ProductionSpk>;
  resumePausedSpk: (payload: ResumePausedSpkPayload) => ActionResult<ProductionSpk>;
  submitGelarBatchInspection: (
    payload: SubmitGelarBatchInspectionPayload
  ) => ActionResult<{ processedCount: number; paused: boolean }>;
  flagDefectiveRollAtCutting: (params: {
    qrCode: string;
    yardReturned: number;
    defectReason: string;
  }) => ActionResult<FabricRoll>;
  saveSpkCuttingBreakdown: (params: {
    spkMotifId: string;
    sizeCutBreakdown: SizeCutBreakdown;
    permakMetersAdded?: number;
  }) => ActionResult;
  logRemnantPermakManual: (params: {
    motifId: string;
    meters: number;
    spkId?: string;
    notes?: string;
  }) => ActionResult;
  logWasteMajun: (params: { weightKg: number; spkId?: string; buyerNotes?: string }) => ActionResult<WasteLog>;
  markWasteSold: (params: {
    wasteId: string;
    soldDate: string;
    soldAmountRp: number;
    buyerNotes?: string;
  }) => ActionResult;

  // 3. Jahit, Proses Kancing, Final QC & Label FG
  assignSewingWork: (params: {
    spkMotifId: string;
    workerId: string;
    assignedPcs: number;
    notes?: string;
  }) => ActionResult<SewingAssignment>;
  transferSewingWork: (params: {
    sourceAssignmentId: string;
    targetWorkerId: string;
    transferPcs: number;
    notes?: string;
  }) => ActionResult;
  assignButtoningWork: (params: {
    spkMotifId: string;
    sewingAssignmentId?: string;
    mode: ButtoningMode;
    lubangWorkerId: string;
    pasangWorkerId: string;
    qtyPcs: number;
  }) => ActionResult<ButtoningAssignment>;
  recordQcInProcessLog: (params: RecordQcInProcessParams) => ActionResult<QcInProcessLog>;
  recordQcInspection: (params: RecordQcInspectionPayload) => ActionResult<QcInspection>;
  updateRejectDisposition: (params: UpdateRejectDispositionPayload) => ActionResult<RejectInventoryRecord>;
  recordSteamHandover: (params: {
    spkMotifId: string;
    steamedPcs: number;
    trackingMode: FgTrackingMode;
    sizeLabel?: GarmentSize | 'MIX';
    rackLocation?: string;
  }) => ActionResult<{ batch: FinishedGoodsBatch; units: FinishedGoodsUnit[] }>;

  // 4. Gudang Barang Jadi Dual-Mode & Customer Returns
  scanInFgBatchOrUnits: (params: {
    batchId: string;
    scannedQrs: string[];
    rackLocation?: string;
  }) => ActionResult<{ count: number }>;
  recordFgOutbound: (params: {
    batchId: string;
    qtyPcs: number;
    destination: string;
    scannedUnitQrs?: string[];
  }) => ActionResult<OutboundLog>;
  logCustomerReturn: (params: {
    batchId: string;
    outboundId?: string;
    qtyPcs: number;
    reason: string;
  }) => ActionResult<CustomerReturn>;
  resolveCustomerReturnQc: (params: {
    returnId: string;
    finalGrade: GarmentGrade;
  }) => ActionResult;

  // 5. Aksesoris & Sparepart
  addInventoryItem: (params: {
    skuCode: string;
    name: string;
    category: InventoryCategory;
    unit: string;
    minStock: number;
    unitPriceRp?: number;
    photoUrl?: string;
  }) => ActionResult<InventoryItem>;
  editInventoryItem: (params: {
    itemId: string;
    skuCode: string;
    name: string;
    category: InventoryCategory;
    unit: string;
    minStock: number;
    unitPriceRp?: number;
    photoUrl?: string | null;
  }) => ActionResult<InventoryItem>;
  setInventoryItemUnitPrice: (params: {
    itemId: string;
    unitPriceRp: number;
    reason?: string;
  }) => ActionResult<InventoryItem>;
  recordInventoryTransaction: (params: {
    itemId: string;
    txType: InventoryTxType;
    allocationTarget?: InventoryAllocationTarget;
    spkId?: string;
    qty: number;
    unitPriceRp?: number;
    notes?: string;
  }) => ActionResult;

  // 6. Owner, Finance & Toggleable Payroll Borongan
  updateCompanySettings: (patch: Partial<Omit<CompanySettings, 'id' | 'updatedAt'>>) => ActionResult;
  upsertMasterModel: (payload: UpsertModelPayload) => ActionResult<MasterModel>;
  upsertWorker: (params: {
    id?: string;
    workerCode: string;
    fullName: string;
    workerType: WorkerType;
    mandorGroup: string;
    phone: string;
    isActive?: boolean;
  }) => ActionResult<Worker>;
  updateUserRoleCapabilities: (params: {
    userId: string;
    role: UserRole;
    extraCapabilities: UserRole[];
    isActive: boolean;
  }) => ActionResult;
  createUserAccount: (params: {
    fullName: string;
    identifier: string;
    role: UserRole;
    extraCapabilities?: UserRole[];
    pinCode: string;
  }) => ActionResult<UserProfile>;
  updateUserIdentity: (params: {
    userId: string;
    fullName: string;
    identifier: string;
  }) => ActionResult<UserProfile>;
  resetUserPin: (params: { userId: string; newPinCode: string }) => ActionResult;
  adjustPieceRateLedgerRow: (params: AdjustPieceRateLedgerRowPayload) => ActionResult;
  commitPayrollRun: (params: {
    fromDate: string;
    toDate: string;
    notes?: string;
  }) => ActionResult<PayrollRun>;
}
