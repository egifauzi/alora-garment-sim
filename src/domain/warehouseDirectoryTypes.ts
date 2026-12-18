import type { EntitySecondarySwatch } from '../components/shared';
import type {
  PreviewEntityKind,
  PreviewFactItem,
  PreviewSwatchItem,
} from '../components/shared/SwatchPreviewModal';
import type {
  FabricMotif,
  FabricRoll,
  FabricType,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  GarmentGrade,
  InventoryCategory,
  InventoryItem,
  InventoryTransaction,
  MasterModel,
  NavIntent,
  NavTabId,
  ProductionSpk,
  RemnantPermakStock,
  SpkMotifItem,
  WarehouseSite,
} from '../types';
import type { FabricAgingMeta, FabricAgingTier } from './fabricAgingHelper';

export type DirectoryCategory =
  | 'all'
  | 'kain'
  | 'roll_kain'
  | 'barang_jadi'
  | 'aksesoris'
  | 'model';

export type DirectoryItemCategory = Exclude<DirectoryCategory, 'all'>;

export type DirectoryStockStatus = 'all' | 'aman' | 'minimum' | 'habis';
export type DirectoryItemStockStatus = Exclude<DirectoryStockStatus, 'all'>;

export type DirectoryEntityKind = 'motif' | 'roll' | 'fg_batch' | 'aksesoris' | 'model';

export type DirectoryPositionZone =
  | 'area_terima'
  | 'di_rak'
  | 'di_meja_cutting'
  | 'ruang_produksi'
  | 'rak_retur'
  | 'siap_jual'
  | 'terkirim'
  | 'transit'
  | 'dikirim_supplier'
  | 'terpakai_spk';

export type DirectorySortBy =
  | 'newest'
  | 'oldest_aging'
  | 'location_asc'
  | 'supplier_asc'
  | 'low_stock_first'
  | 'qty_asc'
  | 'qty_desc'
  | 'name_asc'
  | 'category';

export interface DirectoryLabeledOption<T extends string = string> {
  value: T;
  label: string;
  count: number;
}

export interface WarehouseDirectoryItem {
  id: string;
  entityId: string;
  entityKind: DirectoryEntityKind;
  category: DirectoryItemCategory;
  categoryLabel: string;
  isPrimaryEntity: boolean;
  isArchivedDepleted: boolean;
  code: string;
  name: string;
  subtitle: string;
  qtyLabel: string;
  readyQtyLabel: string;
  offRackQtyParts: string[];
  minLabel: string;
  rackLocations: string[];
  activeLocations: string[];
  rackCodes: string[];
  rackSummary: string;
  locationHistoryLabel?: string;
  warehouseIds: string[];
  warehouseSummary?: string;
  isLowStock: boolean;
  stockStatus: DirectoryItemStockStatus;
  statusLabel: string;
  fabricTypeId?: string;
  fabricTypeName?: string;
  accessoryCategory?: InventoryCategory;
  fgGrade?: GarmentGrade;
  fgSizeLabel?: string;
  motifId?: string;
  spkId?: string;
  spkCode?: string;
  supplierName?: string;
  suppliers: string[];
  supplierSummary: string;
  positionZones: DirectoryPositionZone[];
  agingDays: number | null;
  agingTier: FabricAgingTier;
  agingLabel?: string;
  agingRangeLabel?: string;
  agingHighlighted: boolean;
  agingMeta?: FabricAgingMeta;
  sortQty: number;
  sortUpdatedMs: number;
  canPrintQr: boolean;
  pricePerYardRp?: number;
  unitPriceRp?: number;
  priceLabel?: string;
  photoUrl?: string;
  secondaryPhotoUrl?: string;
  motifStack: EntitySecondarySwatch[];
  colorHint?: string;
  previewKind: PreviewEntityKind;
  previewFacts: PreviewFactItem[];
  swatches: PreviewSwatchItem[];
  targetTab: NavTabId;
  targetIntent?: NavIntent;
  actionLabel: string;
  searchText: string;
}

export interface BuildWarehouseDirectoryParams {
  fabricTypes: readonly FabricType[];
  fabricMotifs: readonly FabricMotif[];
  fabricRolls: readonly FabricRoll[];
  remnantPermakStocks: readonly RemnantPermakStock[];
  fgBatches: readonly FinishedGoodsBatch[];
  fgUnits?: readonly FinishedGoodsUnit[];
  inventoryItems: readonly InventoryItem[];
  inventoryTransactions?: readonly InventoryTransaction[];
  models: readonly MasterModel[];
  spks: readonly ProductionSpk[];
  spkMotifs: readonly SpkMotifItem[];
  warehouses?: readonly WarehouseSite[];
  includeWarehouseMeta?: boolean;
  allowedWarehouseIds?: readonly string[] | null;
  selectedWarehouseId?: string;
  includeFinancials?: boolean;
  now?: Date | string;
}

export interface WarehouseDirectoryFilterState {
  category: DirectoryCategory;
  stockStatus: DirectoryStockStatus;
  warehouseId: string;
  positionZone: 'all' | DirectoryPositionZone;
  rackCode: 'all' | string;
  supplier: 'all' | string;
  agingTier: 'all' | FabricAgingTier;
  fabricTypeId: 'all' | string;
  accessoryCategory: 'all' | InventoryCategory;
  sortBy: DirectorySortBy;
  query: string;
  includeSecondary?: boolean;
  includeArchived?: boolean;
}

export interface WarehouseDirectoryFilterOptions {
  suppliers: DirectoryLabeledOption<string>[];
  racks: DirectoryLabeledOption<string>[];
  fabricTypes: DirectoryLabeledOption<string>[];
  positions: DirectoryLabeledOption<DirectoryPositionZone>[];
  accessoryCategories: DirectoryLabeledOption<InventoryCategory>[];
}

export const DEFAULT_SUPPLIER_PLACEHOLDER = 'Belum tercatat';

export const DIRECTORY_STATUS_LABELS = {
  safe: 'Persediaan Aman',
  low: 'Stok Menipis',
  depleted: 'Habis',
  pendingScanIn: 'Antre Scan Masuk',
  shipped: 'Terkirim',
  consumedSpk: 'Terpakai SPK',
  settledRetur: 'Selesai Retur',
} as const;

export const DIRECTORY_CATEGORY_ORDER: Record<DirectoryItemCategory, number> = {
  kain: 0,
  roll_kain: 1,
  barang_jadi: 2,
  aksesoris: 3,
  model: 4,
};

export const POSITION_ZONE_LABELS: Record<DirectoryPositionZone, string> = {
  area_terima: 'Area Terima',
  di_rak: 'Di Rak',
  di_meja_cutting: 'Di Meja Cutting',
  ruang_produksi: 'Ruang Produksi',
  rak_retur: 'Rak Retur',
  siap_jual: 'Siap Jual',
  terkirim: 'Terkirim',
  transit: 'Transit Antar Gudang',
  dikirim_supplier: 'Dikirim ke Supplier',
  terpakai_spk: 'Terpakai SPK',
};

export const PRIMARY_POSITION_ZONES: readonly DirectoryPositionZone[] = [
  'area_terima',
  'di_rak',
  'di_meja_cutting',
  'ruang_produksi',
  'rak_retur',
  'siap_jual',
  'terkirim',
];

export const DYNAMIC_POSITION_ZONES: readonly DirectoryPositionZone[] = [
  'transit',
  'dikirim_supplier',
  'terpakai_spk',
];

export const ACCESSORY_CATEGORY_LABELS: Record<InventoryCategory, string> = {
  aksesoris: 'Aksesoris',
  sparepart: 'Sparepart',
  kemasan: 'Kemasan',
};

export const DIRECTORY_SORT_OPTIONS: ReadonlyArray<{ value: DirectorySortBy; label: string }> = [
  { value: 'newest', label: 'Terbaru diperbarui' },
  { value: 'oldest_aging', label: 'Umur stok tertua' },
  { value: 'location_asc', label: 'Lokasi / Rak (A–Z)' },
  { value: 'supplier_asc', label: 'Supplier (A–Z)' },
  { value: 'low_stock_first', label: 'Stok menipis dulu' },
  { value: 'qty_asc', label: 'Jumlah terkecil' },
  { value: 'qty_desc', label: 'Jumlah terbesar' },
  { value: 'name_asc', label: 'Nama (A–Z)' },
  { value: 'category', label: 'Kategori' },
];

export const DEFAULT_DIRECTORY_FILTER_STATE: WarehouseDirectoryFilterState = {
  category: 'all',
  stockStatus: 'all',
  warehouseId: 'all',
  positionZone: 'all',
  rackCode: 'all',
  supplier: 'all',
  agingTier: 'all',
  fabricTypeId: 'all',
  accessoryCategory: 'all',
  sortBy: 'newest',
  query: '',
};
