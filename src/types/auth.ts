export type UserRole =
  | 'owner'
  | 'admin_finance'
  | 'koordinator_produksi'
  | 'admin_gudang'
  | 'admin_produksi'
  | 'admin_inventory';

export type NavTabId =
  | 'dashboard'
  | 'gudang_kain'
  | 'perencanaan_spk'
  | 'produksi_cutting_jahit'
  | 'gudang_jadi'
  | 'aksesoris_sparepart'
  | 'laporan_valuasi'
  | 'payroll_borongan'
  | 'pengaturan';

export interface NavIntent {
  subTab?: string;
  openScanner?: 'fabric_scan_in' | 'fg_scan_in';
  focusSection?:
    | 'buttoning'
    | 'pending_roll_price'
    | 'scan_out_spk'
    | 'smart_subtab'
    | 'inventory_directory';
  spkId?: string;
  statusFilter?: string;
  directoryCategory?: string;
  directoryStockStatus?: string;
  directoryWarehouseId?: string;
}

export interface ActiveNavIntent extends NavIntent {
  tab: NavTabId;
  seq: number;
}

export interface UserProfile {
  id: string;
  username?: string;
  email: string;
  fullName: string;
  role: UserRole;
  extraCapabilities: UserRole[];
  isActive: boolean;
  pinCode?: string;
  defaultWarehouseId?: string;
  assignedWarehouseIds?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CompanySettings {
  id: string;
  companyName: string;
  address: string;
  phone: string;
  enablePayrollModule: boolean;
  enableMultiWarehouse?: boolean;
  gradeBTailorFaultReductionPct?: number;
  gradeBNonFaultReductionPct?: number;
  gradeBButtonReductionPct?: number;
  goLiveLockdown?: boolean;
  goLiveActivatedAt?: string;
  updatedAt: string;
}

export interface RolePermissionSpec {
  role: UserRole;
  label: string;
  shortBadge: string;
  canViewFinancials: boolean;
  canEditTariffs: boolean;
  canManagePayroll: boolean;
  canManageUsers: boolean;
  canCreateSpk: boolean;
  canManageRawFabric: boolean;
  canManageFloorProduction: boolean;
  canManageFinishedGoods: boolean;
  canManageAccessories: boolean;
  allowedTabs: NavTabId[];
}

export interface AuditLogEntry {
  id: string;
  actorName: string;
  actorRole: UserRole;
  actionCode: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  message: string;
  data?: T;
}

export function isMultiWarehouseEnabled(
  settings?: Pick<CompanySettings, 'enableMultiWarehouse'> | null,
): boolean {
  return Boolean(settings?.enableMultiWarehouse);
}
