import type { GarmentSize } from './production';

export type GarmentGrade = 'A' | 'B';
export type FgTrackingMode = 'batch' | 'per_pcs';
export type FgBatchStatus = 'pending_scan_in' | 'in_stock' | 'depleted' | 'in_transit_warehouse';
export type FgUnitStatus =
  | 'pending_scan_in'
  | 'in_stock'
  | 'shipped'
  | 'return_pending_qc';

export interface FinishedGoodsBatch {
  id: string;
  batchQr: string;
  spkId: string;
  spkMotifId: string;
  grade: GarmentGrade;
  trackingMode: FgTrackingMode;
  sizeLabel: GarmentSize | 'MIX';
  rackLocation: string;
  initialPcs: number;
  inStockPcs: number;
  shippedPcs: number;
  status: FgBatchStatus;
  createdAt: string;
  scannedInAt?: string;
  warehouseId?: string;
  transitTargetWarehouseId?: string;
  transitTransferId?: string;
  parentBatchId?: string;
}

export interface FinishedGoodsUnit {
  id: string;
  unitQr: string;
  batchId: string;
  sizeLabel: GarmentSize | 'MIX';
  status: FgUnitStatus;
  scannedInAt?: string;
  shippedAt?: string;
}

export interface OutboundLog {
  id: string;
  batchId: string;
  spkId: string;
  spkMotifId: string;
  grade: GarmentGrade;
  qtyPcs: number;
  destination: string;
  unitQrs: string[];
  warehouseId?: string;
  shippedAt: string;
}

export interface CustomerReturn {
  id: string;
  outboundId?: string;
  batchId: string;
  spkId: string;
  spkMotifId: string;
  originalGrade: GarmentGrade;
  finalGrade?: GarmentGrade;
  qtyPcs: number;
  status: 'pending_qc' | 'restocked';
  reason: string;
  returnedAt: string;
  resolvedAt?: string;
}

export type InventoryCategory = 'aksesoris' | 'sparepart' | 'kemasan';
export type InventoryTxType = 'in' | 'out' | 'return_from_spk' | 'opname' | 'transfer';
export type InventoryAllocationTarget = 'spk' | 'umum';

export interface InventoryItem {
  id: string;
  skuCode: string;
  name: string;
  category: InventoryCategory;
  unit: string;
  currentStock: number;
  minStock: number;
  unitPriceRp: number;
  /** Optional sample photo per-SKU (Supabase Storage https:// URL or compressed WebP data URI). */
  photoUrl?: string;
  /** Optional physical storage rack/bin code (e.g. RAK-ACC-01). */
  rackLocation?: string;
  /** Optional supplier/vendor name for procurement traceability. */
  supplierName?: string;
  stockByWarehouse?: Record<string, number>;
  inTransitQty?: number;
  updatedAt: string;
}

export interface InventoryTransaction {
  id: string;
  itemId: string;
  txType: InventoryTxType;
  allocationTarget: InventoryAllocationTarget;
  spkId?: string;
  qty: number;
  unitPriceRp: number;
  warehouseId?: string;
  toWarehouseId?: string;
  transferId?: string;
  notes?: string;
  createdAt: string;
}

export interface MinStockAlert {
  id: string;
  source: 'kain' | 'aksesoris' | 'sparepart' | 'kemasan';
  code: string;
  name: string;
  currentQty: number;
  minQty: number;
  unit: string;
  deficitQty: number;
  photoUrl?: string;
}
