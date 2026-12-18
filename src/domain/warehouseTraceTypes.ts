import type { BadgeTone } from '../components/shared';
import type { PreviewSwatchItem } from '../components/shared/SwatchPreviewModal';
import type {
  ClosureType,
  CustomerReturn,
  FabricMotif,
  FabricRoll,
  FabricRollStatus,
  FabricType,
  FgTrackingMode,
  FgUnitStatus,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  GarmentGrade,
  InventoryCategory,
  InventoryItem,
  InventoryTransaction,
  MasterModel,
  NavIntent,
  NavTabId,
  OutboundLog,
  ProductionSpk,
  RemnantPermakStock,
  SpkMotifItem,
  SpkStatus,
  SuratJalanRetur,
  WarehouseSite,
  WarehouseTransferRecord,
} from '../types';
import type { FabricAgingMeta, FabricAgingTier } from './fabricAgingHelper';
import type { DirectoryEntityKind, DirectoryItemStockStatus } from './warehouseDirectoryTypes';

export interface TraceTarget {
  kind: DirectoryEntityKind;
  id: string;
  highlightUnitQr?: string;
}

export interface TraceAgingInfo {
  agingDays: number | null;
  agingTier: FabricAgingTier;
  agingLabel?: string;
  agingRangeLabel?: string;
  agingHighlighted: boolean;
  oldestActiveRollQr?: string;
}

export interface TraceTimelineEvent {
  id: string;
  at: string;
  atMs: number;
  dateWib: string;
  timeWib: string;
  dateTimeWib: string;
  title: string;
  detail?: string;
  actorName?: string;
  location?: string;
  tone: BadgeTone;
  isEstimatedFallback: boolean;
  target?: TraceTarget;
  removedValueLabel?: string;
}

export interface TraceMotifRollItem {
  rollId: string;
  target: TraceTarget;
  qrCode: string;
  rollNumberLabel: string;
  statusLabel: string;
  statusTone: BadgeTone;
  locationLabel: string;
  yardLabel: string;
  ageLabel?: string;
  supplierName: string;
  isArchived: boolean;
  priceLabel?: string;
}

export interface TraceSpkLinkItem {
  spkId: string;
  spkCode: string;
  status: SpkStatus;
  statusLabel: string;
  statusTone: BadgeTone;
  modelId?: string;
  modelName?: string;
  modelTarget?: TraceTarget;
  targetRolls?: number;
  cutPcs?: number;
  createdAtWib?: string;
  netQtyLabel?: string;
}

export interface TraceEntityRef {
  id: string;
  code: string;
  name: string;
  target: TraceTarget;
}

export interface TraceFgUnitItem {
  id: string;
  unitQr: string;
  sizeLabel: string;
  status: FgUnitStatus;
  statusLabel: string;
  statusTone: BadgeTone;
  isHighlighted: boolean;
  scannedInAtWib?: string;
  shippedAtWib?: string;
}

export interface TraceOriginRollItem {
  rollId: string;
  target: TraceTarget;
  qrCode: string;
  rollNumberLabel: string;
  motifName: string;
  supplierName: string;
  statusLabel: string;
  statusTone: BadgeTone;
  yardLabel: string;
  isMatchingMotif: boolean;
  isArchived: boolean;
}

export interface TraceSpkAccessoryItem {
  itemId: string;
  target: TraceTarget;
  skuCode: string;
  name: string;
  categoryLabel: string;
  netQty: number;
  unit: string;
  qtyLabel: string;
}

export interface TraceOutboundSummaryItem {
  id: string;
  destination: string;
  qtyPcs: number;
  qtyLabel: string;
  shippedAt: string;
  shippedAtWib: string;
  unitCount: number;
}

export interface TraceLinkedMotifItem {
  motifId: string;
  target: TraceTarget;
  code: string;
  name: string;
  colorVariant: string;
  fabricTypeName?: string;
  photoUrl?: string;
}

export interface TraceReadyBatchItem {
  batchId: string;
  target: TraceTarget;
  batchQr: string;
  grade: GarmentGrade;
  gradeLabel: string;
  sizeLabel: string;
  inStockPcs: number;
  qtyLabel: string;
  rackLocation: string;
  statusLabel: string;
  statusTone: BadgeTone;
}

export interface ResolveWarehouseTraceParams {
  fabricTypes: readonly FabricType[];
  fabricMotifs: readonly FabricMotif[];
  fabricRolls: readonly FabricRoll[];
  remnantPermakStocks: readonly RemnantPermakStock[];
  fgBatches: readonly FinishedGoodsBatch[];
  fgUnits?: readonly FinishedGoodsUnit[];
  outboundLogs?: readonly OutboundLog[];
  customerReturns?: readonly CustomerReturn[];
  suratJalanReturs?: readonly SuratJalanRetur[];
  warehouseTransfers?: readonly WarehouseTransferRecord[];
  inventoryItems: readonly InventoryItem[];
  inventoryTransactions?: readonly InventoryTransaction[];
  models: readonly MasterModel[];
  spks: readonly ProductionSpk[];
  spkMotifs: readonly SpkMotifItem[];
  warehouses?: readonly WarehouseSite[];
  includeWarehouseMeta?: boolean;
  allowedWarehouseIds?: readonly string[] | null;
  includeFinancials?: boolean;
  now?: Date | string;
}

export interface WarehouseTraceBase {
  kind: DirectoryEntityKind;
  id: string;
  target: TraceTarget;
  code: string;
  name: string;
  subtitle: string;
  categoryLabel: string;
  photoUrl?: string;
  secondaryPhotoUrl?: string;
  colorHint?: string;
  swatches: PreviewSwatchItem[];
  statusLabel: string;
  statusTone: BadgeTone;
  isArchived: boolean;
  aging: TraceAgingInfo;
  warehouseSummary?: string;
  canPrintQr: boolean;
  targetTab: NavTabId;
  targetIntent?: NavIntent;
  actionLabel: string;
  timeline: TraceTimelineEvent[];
  timelineHasFallback: boolean;
}

export interface MotifTraceDetail extends WarehouseTraceBase {
  kind: 'motif';
  fabricTypeName: string;
  colorVariant: string;
  stockStatus: DirectoryItemStockStatus;
  activeLocations: string[];
  readyQtyLabel: string;
  offRackQtyParts: string[];
  minStockLabel: string;
  permakMeters: number;
  permakLabel?: string;
  suppliers: string[];
  supplierSummary: string;
  pricePerYardRp?: number;
  priceLabel?: string;
  rolls: TraceMotifRollItem[];
  linkedSpks: TraceSpkLinkItem[];
  canPrintQr: false;
}

export interface RollTraceDetail extends WarehouseTraceBase {
  kind: 'roll';
  rollId: string;
  qrCode: string;
  rollNumber: number;
  rollNumberLabel: string;
  motifId: string;
  motifTarget: TraceTarget;
  motifName: string;
  colorVariant?: string;
  fabricTypeName: string;
  rollStatus: FabricRollStatus;
  agingMeta: FabricAgingMeta;
  currentLocation: string;
  locationHistoryLabel?: string;
  yardInitial: number;
  yardUsedInSpk: number;
  yardReturned: number;
  yardRemaining: number;
  supplierName: string;
  pricePerYardRp?: number;
  priceLabel?: string;
  priceStatusLabel?: string;
  defectReason?: string;
  sjReturNumber?: string;
  spk?: TraceSpkLinkItem;
  model?: TraceEntityRef;
  previousSpks: TraceSpkLinkItem[];
  canPrintQr: boolean;
}

export interface FgBatchTraceDetail extends WarehouseTraceBase {
  kind: 'fg_batch';
  batchId: string;
  batchQr: string;
  modelName: string;
  modelTarget?: TraceTarget;
  motifName: string;
  colorVariant?: string;
  fabricTypeName?: string;
  motifTarget?: TraceTarget;
  grade: GarmentGrade;
  gradeLabel: string;
  sizeLabel: string;
  trackingMode: FgTrackingMode;
  trackingModeLabel: string;
  currentLocation: string;
  locationHistoryLabel?: string;
  initialPcs: number;
  inStockPcs: number;
  shippedPcs: number;
  pendingUnits: number;
  suppliers: string[];
  supplierSummary: string;
  units: TraceFgUnitItem[];
  spk?: TraceSpkLinkItem;
  model?: TraceEntityRef;
  motif?: TraceEntityRef;
  originRolls: TraceOriginRollItem[];
  spkAccessories: TraceSpkAccessoryItem[];
  outboundSummaries: TraceOutboundSummaryItem[];
  highlightUnitQr?: string;
  canPrintQr: boolean;
}

export interface AccessoryTraceDetail extends WarehouseTraceBase {
  kind: 'aksesoris';
  skuCode: string;
  subCategory: InventoryCategory;
  subCategoryLabel: string;
  stockStatus: DirectoryItemStockStatus;
  rackLocation: string;
  currentStock: number;
  unit: string;
  minStock: number;
  inTransitQty: number;
  supplierSummary: string;
  unitPriceRp?: number;
  priceLabel?: string;
  linkedSpks: TraceSpkLinkItem[];
  canPrintQr: false;
}

export interface ModelTraceDetail extends WarehouseTraceBase {
  kind: 'model';
  modelCode: string;
  modelName: string;
  category: string;
  closureType: ClosureType;
  titikKancing: number;
  closureSummary: string;
  activeLocations: string[];
  readyFgPcs: number;
  activeSpkCount: number;
  suppliers: string[];
  supplierSummary: string;
  linkedSpks: TraceSpkLinkItem[];
  linkedMotifs: TraceLinkedMotifItem[];
  readyBatches: TraceReadyBatchItem[];
  canPrintQr: false;
}

export type WarehouseTraceDetail =
  | MotifTraceDetail
  | RollTraceDetail
  | FgBatchTraceDetail
  | AccessoryTraceDetail
  | ModelTraceDetail;
