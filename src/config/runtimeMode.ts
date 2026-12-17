import type { CompanySettings, UserProfile, UserRole } from '../types';

/**
 * Parses the VITE_ENABLE_DEV_PANEL build-time flag.
 * Defaults to enabled (true) unless explicitly set to false / 'false' / '0'.
 */
export function parseDevPanelEnabledFlag(raw: unknown): boolean {
  if (raw === false) return false;
  if (raw === undefined || raw === null) return true;
  const normalized = String(raw).trim().toLowerCase();
  if (normalized === 'false' || normalized === '0') return false;
  return true;
}

export const IS_DEV_PANEL_ENABLED: boolean = parseDevPanelEnabledFlag(
  import.meta.env.VITE_ENABLE_DEV_PANEL,
);

/**
 * Parses the VITE_ENABLE_SUPABASE_AUTH build-time flag.
 * Defaults strictly to `false` so local/demo PIN & DEV flows remain safe until explicit cutover.
 */
export function parseSupabaseAuthEnabledFlag(raw: unknown): boolean {
  if (raw === true) return true;
  if (raw === undefined || raw === null || raw === false) return false;
  const normalized = String(raw).trim().toLowerCase();
  return normalized === 'true' || normalized === '1';
}

export const IS_SUPABASE_AUTH_ENABLED: boolean = parseSupabaseAuthEnabledFlag(
  import.meta.env.VITE_ENABLE_SUPABASE_AUTH,
);

export function resolveEffectiveSupabaseAuthEnabled(
  authFlag: boolean,
  supabaseConfigured: boolean,
): boolean {
  return Boolean(authFlag) && Boolean(supabaseConfigured);
}

/**
 * Parses the VITE_DEV_SAFE_MODE build-time flag.
 * Defaults to `false` unless explicitly set to true / 'true' / '1'.
 */
export function parseDevSafeModeFlag(raw: unknown): boolean {
  if (raw === true) return true;
  if (raw === undefined || raw === null || raw === false) return false;
  const normalized = String(raw).trim().toLowerCase();
  return normalized === 'true' || normalized === '1';
}

export const IS_DEV_SAFE_MODE: boolean = parseDevSafeModeFlag(
  import.meta.env.VITE_DEV_SAFE_MODE,
);

/**
 * Returns `true` when DEV destructive dataset reset buttons must be locked:
 * active whenever `VITE_DEV_SAFE_MODE === 'true'` OR `isSupabaseAuthMode === true`.
 */
export function isDevSafeMode(
  supabaseAuthOrOptions?:
    | boolean
    | { isSupabaseAuthMode?: boolean; devSafeFlag?: unknown },
): boolean {
  const envSafeFlag = parseDevSafeModeFlag(import.meta.env.VITE_DEV_SAFE_MODE);
  if (typeof supabaseAuthOrOptions === 'boolean') {
    return envSafeFlag || supabaseAuthOrOptions;
  }
  const flagActive =
    supabaseAuthOrOptions && 'devSafeFlag' in supabaseAuthOrOptions
      ? parseDevSafeModeFlag(supabaseAuthOrOptions.devSafeFlag)
      : envSafeFlag;
  const authActive =
    supabaseAuthOrOptions?.isSupabaseAuthMode ??
    parseSupabaseAuthEnabledFlag(import.meta.env.VITE_ENABLE_SUPABASE_AUTH);
  return Boolean(flagActive) || Boolean(authActive);
}

/**
 * Effective DEV tools availability combines build-time flag AND runtime Go-Live lockdown.
 * Once `goLiveLockdown` is true, DEV tools & dataset resets are disabled even on dev builds.
 */
export function resolveEffectiveDevToolsEnabled(
  buildFlag: boolean,
  goLiveLockdown?: boolean,
): boolean {
  return Boolean(buildFlag) && !goLiveLockdown;
}

export const WEAK_DEMO_PINS: ReadonlySet<string> = new Set([
  '0000', '1111', '2222', '3333', '4444', '5555',
  '6666', '7777', '8888', '9999', '1234', '4321',
]);

export interface WeakPinUserSummary {
  id: string;
  fullName: string;
  role: UserRole;
  pinCode: string;
}

export interface GoLiveChecklistItem {
  id: string;
  label: string;
  passed: boolean;
  severity: 'blocker' | 'recommended';
  detail: string;
}

export interface GoLiveSecurityAuditReport {
  isProductionLocked: boolean;
  devPanelActive: boolean;
  weakPinUsers: WeakPinUserSummary[];
  activeOwnerCount: number;
  activeUserCount: number;
  readyForGoLive: boolean;
  checklist: GoLiveChecklistItem[];
}

export function auditGoLiveSecurityReadiness(params: {
  users: readonly UserProfile[];
  companySettings: CompanySettings;
  buildDevFlag: boolean;
  isCloudLedgerActive: boolean;
  supabaseAuthEnabled?: boolean;
}): GoLiveSecurityAuditReport {
  const isSupabaseAuthEnabled = Boolean(params.supabaseAuthEnabled);
  const isProductionLocked = Boolean(params.companySettings.goLiveLockdown);
  const devPanelActive =
    resolveEffectiveDevToolsEnabled(params.buildDevFlag, params.companySettings.goLiveLockdown) &&
    !isSupabaseAuthEnabled;
  const activeUsers = params.users.filter((u) => u.isActive);
  const activeUserCount = activeUsers.length;
  const activeOwnerCount = activeUsers.filter((u) => u.role === 'owner').length;
  const weakPinUsers: WeakPinUserSummary[] = activeUsers
    .filter((u) => {
      const pin = (u.pinCode ?? '').trim();
      if (isSupabaseAuthEnabled && pin === '') return false;
      return pin.length < 4 || WEAK_DEMO_PINS.has(pin);
    })
    .map((u) => ({
      id: u.id,
      fullName: u.fullName,
      role: u.role,
      pinCode: (u.pinCode ?? '').trim(),
    }));

  const checklist: GoLiveChecklistItem[] = [
    {
      id: 'active_owner',
      label: 'Minimal 1 akun Owner aktif',
      passed: activeOwnerCount >= 1,
      severity: 'blocker',
      detail:
        activeOwnerCount >= 1
          ? `${activeOwnerCount} akun Owner aktif tersedia.`
          : 'Tidak ada akun Owner aktif. Aktifkan minimal 1 Owner sebelum Go-Live.',
    },
    {
      id: 'strong_pins',
      label: 'Tidak ada PIN lemah atau pola uji coba berulang',
      passed: weakPinUsers.length === 0,
      severity: 'blocker',
      detail:
        weakPinUsers.length === 0
          ? isSupabaseAuthEnabled
            ? 'Autentikasi server aktif; PIN plaintext demo telah dibersihkan dari ledger.'
            : `Seluruh ${activeUserCount} akun aktif menggunakan PIN non-demo.`
          : `${weakPinUsers.length} akun aktif masih memakai PIN lemah/demo.`,
    },
    {
      id: 'dev_panel_disabled',
      label: 'Panel Uji Coba & akses cepat Uji Coba dinonaktifkan',
      passed: !devPanelActive,
      severity: 'blocker',
      detail: !devPanelActive
        ? 'Panel Uji Coba dan akses cepat Uji Coba terkunci penuh.'
        : 'Panel Uji Coba masih aktif. Kunci Mode Produksi Go-Live pada Pengaturan Perusahaan.',
    },
    {
      id: 'go_live_lockdown',
      label: 'Mode Produksi Go-Live Lockdown aktif',
      passed: isProductionLocked,
      severity: 'blocker',
      detail: isProductionLocked
        ? 'Reset simulasi & hapus data operasional terkunci di runtime.'
        : 'Mode Go-Live Lockdown belum diaktifkan pada Pengaturan Perusahaan.',
    },
    {
      id: 'cloud_ledger_active',
      label: 'Sinkronisasi Server Data Pabrik (Supabase) aktif',
      passed: params.isCloudLedgerActive,
      severity: 'recommended',
      detail: params.isCloudLedgerActive
        ? 'Buku besar bersama tersinkron ke server cloud.'
        : 'Aplikasi berjalan pada penyimpanan lokal perangkat (disarankan aktifkan server cloud).',
    },
    {
      id: 'supabase_auth_cutover',
      label: 'Cutover Autentikasi Server (Supabase Auth)',
      passed: isSupabaseAuthEnabled,
      severity: 'recommended',
      detail: isSupabaseAuthEnabled
        ? 'Autentikasi kata sandi Supabase Auth & verifikasi peran server aktif.'
        : 'Masih memakai login PIN demo lokal; siapkan akun Auth dan aktifkan autentikasi server saat cutover penuh.',
    },
  ];

  const readyForGoLive = checklist
    .filter((item) => item.severity === 'blocker')
    .every((item) => item.passed);

  return {
    isProductionLocked,
    devPanelActive,
    weakPinUsers,
    activeOwnerCount,
    activeUserCount,
    readyForGoLive,
    checklist,
  };
}
