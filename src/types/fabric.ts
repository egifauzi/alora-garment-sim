export type FabricRollStatus =
  | 'pending_scan_in'
  | 'in_stock'
  | 'issued_to_cutting'
  | 'consumed_in_spk'
  | 'karantina_retur'
  | 'dikirim_ke_supplier'
  | 'selesai_retur';

export type SupplierReturnStatus =
  | 'karantina_retur'
  | 'dikirim_ke_supplier'
  | 'selesai_retur';

export type SupplierSettlementType =
  | 'pending'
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
