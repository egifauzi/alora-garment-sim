export const DEFAULT_WAREHOUSE_ID = 'wh-bojong-parang';
export const SECONDARY_WAREHOUSE_ID = 'wh-sambong';

export interface WarehouseSite {
  id: string;
  code: string;
  name: string;
  address: string;
  isDefault?: boolean;
  isActive: boolean;
  supportsRawFabric: boolean;
  supportsFinishedGoods: boolean;
  supportsAccessories: boolean;
  supportsProductionFloor: boolean;
  createdAt: string;
  updatedAt: string;
}

export type WarehouseTransferAssetKind = 'fabric_roll' | 'fg_batch' | 'accessory';

export type WarehouseTransferMode = 'two_step' | 'instant';

export type WarehouseTransferStatus = 'in_transit' | 'received' | 'cancelled';

export interface WarehouseTransferItem {
  kind: WarehouseTransferAssetKind;
  refId: string;
  code: string;
  label: string;
  qty: number;
  unit: string;
  targetRackLocation?: string;
  unitQrs?: string[];
  childBatchId?: string;
}

export interface WarehouseTransferRecord {
  id: string;
  sjNumber: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  assetKind: WarehouseTransferAssetKind;
  mode: WarehouseTransferMode;
  status: WarehouseTransferStatus;
  items: WarehouseTransferItem[];
  notes?: string;
  createdBy: string;
  createdAt: string;
  receivedBy?: string;
  receivedAt?: string;
  cancelledBy?: string;
  cancelledAt?: string;
  cancelReason?: string;
}
