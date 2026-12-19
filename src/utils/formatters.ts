import type {
  FabricRollStatus,
  RolePermissionSpec,
  SupplierReturnStatus,
  UserProfile,
  UserRole,
} from '../types';

export const WIB_TIMEZONE = 'Asia/Jakarta';

export const ROLE_PERMISSIONS: Record<UserRole, RolePermissionSpec> = {
  owner: {
    role: 'owner',
    label: 'Owner',
    shortBadge: 'Owner',
    canViewFinancials: true,
    canEditTariffs: true,
    canManagePayroll: true,
    canManageUsers: true,
    canCreateSpk: false,
    canManageRawFabric: false,
    canManageFloorProduction: false,
    canManageFinishedGoods: false,
    canManageAccessories: false,
    allowedTabs: [
      'dashboard',
      'perencanaan_spk',
      'gudang_kain',
      'produksi_cutting_jahit',
      'gudang_jadi',
      'aksesoris_sparepart',
      'laporan_valuasi',
      'payroll_borongan',
      'pengaturan',
    ],
  },
  admin_finance: {
    role: 'admin_finance',
    label: 'Admin Finance',
    shortBadge: 'Finance',
    canViewFinancials: true,
    canEditTariffs: true,
    canManagePayroll: true,
    canManageUsers: false,
    canCreateSpk: false,
    canManageRawFabric: false,
    canManageFloorProduction: false,
    canManageFinishedGoods: false,
    canManageAccessories: false,
    allowedTabs: [
      'dashboard',
      'gudang_kain',
      'laporan_valuasi',
      'payroll_borongan',
    ],
  },
  koordinator_produksi: {
    role: 'koordinator_produksi',
    label: 'Koordinator Produksi',
    shortBadge: 'Koord. Produksi',
    canViewFinancials: false,
    canEditTariffs: false,
    canManagePayroll: false,
    canManageUsers: false,
    canCreateSpk: true,
    canManageRawFabric: false,
    canManageFloorProduction: false,
    canManageFinishedGoods: false,
    canManageAccessories: false,
    allowedTabs: [
      'dashboard',
      'perencanaan_spk',
      'gudang_kain',
      'produksi_cutting_jahit',
      'gudang_jadi',
      'aksesoris_sparepart',
    ],
  },
  admin_gudang: {
    role: 'admin_gudang',
    label: 'Admin Gudang',
    shortBadge: 'Gudang',
    canViewFinancials: false,
    canEditTariffs: false,
    canManagePayroll: false,
    canManageUsers: false,
    canCreateSpk: false,
    canManageRawFabric: true,
    canManageFloorProduction: false,
    canManageFinishedGoods: true,
    canManageAccessories: false,
    allowedTabs: ['dashboard', 'gudang_kain', 'gudang_jadi'],
  },
  admin_produksi: {
    role: 'admin_produksi',
    label: 'Admin Produksi',
    shortBadge: 'Produksi',
    canViewFinancials: false,
    canEditTariffs: false,
    canManagePayroll: false,
    canManageUsers: false,
    canCreateSpk: false,
    canManageRawFabric: false,
    canManageFloorProduction: true,
    canManageFinishedGoods: false,
    canManageAccessories: false,
    allowedTabs: ['dashboard', 'perencanaan_spk', 'produksi_cutting_jahit'],
  },
  admin_inventory: {
    role: 'admin_inventory',
    label: 'Admin Inventory Aksesoris',
    shortBadge: 'Inventory',
    canViewFinancials: false,
    canEditTariffs: false,
    canManagePayroll: false,
    canManageUsers: false,
    canCreateSpk: false,
    canManageRawFabric: false,
    canManageFloorProduction: false,
    canManageFinishedGoods: false,
    canManageAccessories: true,
    allowedTabs: ['dashboard', 'aksesoris_sparepart'],
  },
};

export const ROLE_DOMAIN_BADGE: Record<UserRole, string> = {
  owner: 'Valuasi & Tata Kelola',
  admin_finance: 'Valuasi, HPP & Payroll',
  koordinator_produksi: 'Kendali SPK & Alur',
  admin_gudang: 'Logistik Kain & Barang Jadi',
  admin_produksi: 'Lantai Produksi & QC',
  admin_inventory: 'Stok Aksesoris & Part',
};

export function hasRoleCapability(user: UserProfile | null, target: UserRole): boolean {
  if (!user || !user.isActive) return false;
  return user.role === target || user.extraCapabilities.includes(target);
}

export function canViewFinancials(roleOrUser: UserRole | UserProfile | null): boolean {
  if (!roleOrUser) return false;
  if (typeof roleOrUser === 'string') return ROLE_PERMISSIONS[roleOrUser].canViewFinancials;
  if (roleOrUser.isActive === false) return false;
  return (
    ROLE_PERMISSIONS[roleOrUser.role].canViewFinancials ||
    (roleOrUser.extraCapabilities ?? []).some((cap) => ROLE_PERMISSIONS[cap].canViewFinancials)
  );
}

export function canViewWasteMajunNominal(user: UserProfile | null): boolean {
  return canViewFinancials(user);
}

export function getEffectiveAllowedTabs(
  user: UserProfile | null,
  enablePayrollModule: boolean
): RolePermissionSpec['allowedTabs'] {
  if (!user || !user.isActive) return [];
  const base = new Set(ROLE_PERMISSIONS[user.role].allowedTabs);
  for (const extra of user.extraCapabilities) {
    for (const tab of ROLE_PERMISSIONS[extra].allowedTabs) {
      base.add(tab);
    }
  }
  if (user.role !== 'owner') {
    base.delete('pengaturan');
  }
  if (!enablePayrollModule) {
    base.delete('payroll_borongan');
  }
  return Array.from(base);
}

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

const numFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 2,
});

export function formatRp(amount: number, viewer?: UserRole | UserProfile | null): string {
  if (viewer !== undefined && !canViewFinancials(viewer)) {
    return '—';
  }
  return idrFormatter.format(Math.round(Number.isFinite(amount) ? amount : 0));
}

export function formatQty(value: number, unit?: string): string {
  const formatted = numFormatter.format(Number.isFinite(value) ? value : 0);
  return unit ? `${formatted} ${unit}` : formatted;
}

export function toWibDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return String(isoOrDate).slice(0, 10);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: WIB_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${day}`;
}

export function formatDateWib(isoString?: string, includeTime = false): string {
  if (!isoString) return '-';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(d);
}

export function formatDateTimeSecondsWib(isoString?: string): string {
  if (!isoString) return '-';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  const parts = new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  const rawHour = get('hour');
  const hour = rawHour === '24' ? '00' : rawHour.padStart(2, '0');
  const minute = get('minute').padStart(2, '0');
  const second = get('second').padStart(2, '0');
  return `${get('day')} ${get('month')} ${get('year')}, ${hour}:${minute}:${second} WIB`;
}

export function formatDateTimePartsWib(isoString?: string): { date: string; time: string } {
  if (!isoString) return { date: '-', time: '-' };
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return { date: isoString, time: '—' };
  const parts = new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  const date = `${get('day')} ${get('month')} ${get('year')}`;
  if (!/T\d{2}:\d{2}/.test(isoString)) {
    return { date, time: '—' };
  }
  const rawHour = get('hour');
  const hour = rawHour === '24' ? '00' : rawHour.padStart(2, '0');
  const minute = get('minute').padStart(2, '0');
  const second = get('second').padStart(2, '0');
  return { date, time: `${hour}:${minute}:${second} WIB` };
}

function parseWibDateKeyToUtcMs(dateKey: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return Number.NaN;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function formatSpkPausedDaysBadge(pausedAt?: string, nowIso?: string): string | null {
  if (!pausedAt) return null;
  const pausedDate = new Date(pausedAt);
  if (Number.isNaN(pausedDate.getTime())) return null;
  const nowDate = nowIso ? new Date(nowIso) : new Date();
  if (Number.isNaN(nowDate.getTime())) return null;
  const pausedDayMs = parseWibDateKeyToUtcMs(toWibDateKey(pausedDate));
  const nowDayMs = parseWibDateKeyToUtcMs(toWibDateKey(nowDate));
  if (Number.isNaN(pausedDayMs) || Number.isNaN(nowDayMs)) return null;
  const days = Math.max(0, Math.round((nowDayMs - pausedDayMs) / 86_400_000));
  return `Ditunda (${days} hari)`;
}

export function normalizeQrPayload(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}

const SUPPLIER_RETURN_STATUS_LABELS: Record<SupplierReturnStatus, string> = {
  karantina_retur: 'Di Rak Retur',
  dikirim_ke_supplier: 'Dikirim ke Supplier',
  selesai_retur: 'Selesai Retur',
};

export function formatSupplierReturnStatus(status: SupplierReturnStatus): string {
  return SUPPLIER_RETURN_STATUS_LABELS[status] ?? status;
}

const FABRIC_ROLL_STATUS_LABELS: Record<FabricRollStatus, string> = {
  pending_scan_in: 'Menunggu Scan Masuk',
  in_stock: 'Tersedia di Rak',
  issued_to_cutting: 'Di Meja Cutting',
  consumed_in_spk: 'Terpakai SPK',
  menunggu_kembali_rak: 'Menunggu Diterima Kembali di Rak',
  ditahan_meja_gelar: 'Ditahan di Ruang Produksi',
  menunggu_terima_retur: 'Menunggu Dijemput (Retur)',
  karantina_retur: 'Di Rak Retur (Siap SJ)',
  dikirim_ke_supplier: 'Dikirim ke Supplier',
  selesai_retur: 'Selesai Retur',
  in_transit_warehouse: 'Transit Antar Gudang',
};

export function formatFabricRollStatus(status: FabricRollStatus): string {
  return FABRIC_ROLL_STATUS_LABELS[status] ?? status;
}
