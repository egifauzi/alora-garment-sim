export type FabricRollStatus =
  | 'pending_scan_in'
  | 'in_stock'
  | 'issued_to_cutting'
  | 'consumed_in_spk'
  | 'menunggu_kembali_rak'
  | 'ditahan_meja_gelar'
  | 'menunggu_terima_retur'
  | 'karantina_retur'
  | 'dikirim_ke_supplier'
  | 'selesai_retur'
  | 'in_transit_warehouse';

export type ScanInEntryType =
  | 'supplier_receipt'
  | 'return_from_gelar'
  | 'return_defective_gelar';

export type GelarRollDisposition =
  | 'defective_return_supplier'
  | 'return_to_rack'
  | 'redirect_to_spk'
  | 'hold_on_floor';

export type FabricRollHistoryAction =
  | 'grn'
  | 'scan_in_supplier'
  | 'scan_out_spk'
  | 'gelar_defective'
  | 'gelar_return_to_rack'
  | 'gelar_redirect_spk'
  | 'gelar_hold'
  | 'scan_in_from_gelar'
  | 'scan_in_retur_rack'
  | 'transfer_out_warehouse'
  | 'transfer_receive_warehouse'
  | 'transfer_cancel_warehouse';

export interface FabricRollHistoryEntry {
  at: string;
  actorName: string;
  action: FabricRollHistoryAction;
  spkId?: string;
  spkCode?: string;
  targetSpkId?: string;
  targetSpkCode?: string;
  receivingLocation?: string;
  reason?: string;
  yardRemoved?: number;
  removedValueRp?: number;
}

export type SupplierReturnStatus =
  | 'karantina_retur'
  | 'dikirim_ke_supplier'
  | 'selesai_retur';

export type SupplierSettlementType =
  | 'pending'
  | 'no_settlement'
  | 'replacement_roll'
  | 'credit_note'
  | 'refund';

export type RollPriceStatus = 'confirmed' | 'pending_finance';

export interface FabricType {
  id: string;
  code: string;
  name: string;
  description?: string;
  isActive?: boolean;
  createdAt: string;
}

export interface FabricMotif {
  id: string;
  fabricTypeId: string;
  motifCode: string;
  motifName: string;
  colorVariant: string;
  photoUrl: string;
  minStockYards: number;
  isActive: boolean;
  createdAt: string;
}

export interface FabricRoll {
  id: string;
  qrCode: string;
  motifId: string;
  rollNumber: number;
  supplierName: string;
  rackLocation: string;
  yardInitial: number;
  yardUsedInSpk: number;
  yardReturned: number;
  pricePerYardRp: number;
  priceStatus: RollPriceStatus;
  priceCorrectionNote?: string;
  status: FabricRollStatus;
  spkId?: string;
  defectReason?: string;
  sjReturId?: string;
  receivedAt: string;
  scannedInAt?: string;
  issuedAt?: string;
  returnedAt?: string;
  returReceivedAt?: string;
  returReceivedBy?: string;
  everIssuedSpkIds?: string[];
  previousSpkIdBeforeReturn?: string;
  returnToRackReason?: string;
  lastReceivingLocation?: string;
  warehouseId?: string;
  transitTargetWarehouseId?: string;
  transitTransferId?: string;
  rollHistory?: FabricRollHistoryEntry[];
}

export interface SuratJalanRetur {
  id: string;
  sjNumber: string;
  supplierName: string;
  status: SupplierReturnStatus;
  settlementType: SupplierSettlementType;
  settlementAmountRp: number;
  rollIds: string[];
  notes?: string;
  shippedAt?: string;
  shippedBy?: string;
  settledAt?: string;
  settledBy?: string;
  createdAt: string;
}

export interface RepeatOrderResolution {
  mode: 'new_motif_code' | 'continue_existing_code';
  motifCode: string;
  motifId?: string;
  startRollNumber: number;
  endRollNumber: number;
  hasActiveMatch?: boolean;
  activeRollCount?: number;
  reason: string;
}
