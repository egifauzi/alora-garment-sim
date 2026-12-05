import React, { useMemo } from 'react';
import { Lock, LogOut, QrCode, Settings, ShieldCheck } from 'lucide-react';
import { AloraLogo } from '../../components/brand/AloraLogo';
import type { CompanySettings, MinStockAlert, NavTabId, UserProfile, UserRole } from '../../types';
import {
  ROLE_PERMISSIONS,
  getEffectiveAllowedTabs,
  hasRoleCapability,
} from '../../utils/formatters';

interface TopNavHeaderProps {
  currentUser: UserProfile;
  companySettings: CompanySettings;
  activeTab: NavTabId;
  minStockAlerts: MinStockAlert[];
  onSelectTab: (tab: NavTabId) => void;
  onOpenQuickQr: () => void;
  onLogout: () => void;
}

interface CoreTabMeta {
  id: Exclude<NavTabId, 'pengaturan'>;
  label: string;
}

const CORE_TABS: CoreTabMeta[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'perencanaan_spk', label: 'SPK & Model' },
  { id: 'gudang_kain', label: 'Gudang Kain' },
  { id: 'produksi_cutting_jahit', label: 'Produksi & QC' },
  { id: 'gudang_jadi', label: 'Gudang Jadi' },
  { id: 'aksesoris_sparepart', label: 'Aksesoris' },
  { id: 'laporan_valuasi', label: 'Laporan & HPP' },
  { id: 'payroll_borongan', label: 'Payroll' },
];

const SCAN_CAPABLE_ROLES: UserRole[] = [
  'admin_gudang',
  'admin_produksi',
  'admin_inventory',
];

const STOCK_ALERT_ROLES: UserRole[] = [
  'owner',
  'admin_finance',
  'koordinator_produksi',
  'admin_gudang',
  'admin_inventory',
];

export const TopNavHeader: React.FC<TopNavHeaderProps> = ({
  currentUser,
  companySettings,
  activeTab,
  minStockAlerts,
  onSelectTab,
  onOpenQuickQr,
  onLogout,
}) => {
  const roleSpec = ROLE_PERMISSIONS[currentUser.role];

  const allowedSet = useMemo(
    () =>
      new Set(
        getEffectiveAllowedTabs(currentUser, companySettings.enablePayrollModule)
      ),
    [currentUser, companySettings.enablePayrollModule]
  );

  const visibleTabs = useMemo(
    () => CORE_TABS.filter((t) => allowedSet.has(t.id)),
    [allowedSet]
  );

  const canScanQuick = useMemo(
    () => SCAN_CAPABLE_ROLES.some((r) => hasRoleCapability(currentUser, r)),
    [currentUser]
  );

  const canSeeStockAlerts = useMemo(
    () => STOCK_ALERT_ROLES.some((r) => hasRoleCapability(currentUser, r)),
    [currentUser]
  );

  const fabricAlerts = useMemo(
    () => minStockAlerts.filter((a) => a.source === 'kain').length,
    [minStockAlerts]
  );
  const accAlerts = minStockAlerts.length - fabricAlerts;

  const getBadgeForTab = (tabId: NavTabId): number => {
    if (!canSeeStockAlerts) return 0;
    if (tabId === 'dashboard') return minStockAlerts.length;
    if (tabId === 'gudang_kain') return fabricAlerts;
    if (tabId === 'aksesoris_sparepart') return accAlerts;
    return 0;
  };

  const isOwner = currentUser.role === 'owner';
  const isSettingsActive = activeTab === 'pengaturan';

  return (
    <header className="no-print sticky top-0 z-30">
      {/* Row 1: Deep Navy Atelier Brand & Actions */}
      <div className="border-b border-alora-gold/30 bg-alora-navy text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-6">
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="flex min-w-0 items-center gap-2.5 text-left sm:gap-3"
          >
            <AloraLogo variant="navy" size="sm" showWordmark={false} />
            <div className="min-w-0">
              <div className="font-editorial truncate text-lg font-bold leading-none text-alora-linen sm:text-[22px]">
                {companySettings.companyName}
              </div>
              <div className="mt-1 truncate text-[9px] font-semibold uppercase tracking-[0.14em] text-alora-gold-light sm:text-[10px] sm:tracking-[0.18em]">
                Inventory &amp; Production System
              </div>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {canScanQuick && (
              <button
                type="button"
                onClick={onOpenQuickQr}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-alora-gold/45 bg-alora-navy-light px-2.5 py-1.5 text-xs font-semibold text-alora-linen transition-colors hover:border-alora-gold sm:px-3"
              >
                <QrCode className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" />
                <span className="sm:hidden">Scan QR</span>
                <span className="hidden sm:inline">Scan QR Cepat</span>
              </button>
            )}

            {isOwner && (
              <button
                type="button"
                aria-current={isSettingsActive ? 'page' : undefined}
                onClick={() => onSelectTab('pengaturan')}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                  isSettingsActive
                    ? 'border-alora-gold bg-alora-gold text-alora-navy-dark'
                    : 'border-alora-gold/35 bg-white/5 text-alora-linen hover:bg-white/10'
                }`}
              >
                <Settings className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">Pengaturan</span>
                <span className="hidden sm:inline">Pengaturan &amp; User</span>
              </button>
            )}

            <div className="hidden h-5 w-px bg-white/15 sm:block" />

            <div className="flex items-center gap-2">
              <div className="hidden text-right md:block">
                <div className="text-xs font-semibold leading-none text-alora-linen">
                  {currentUser.fullName}
                </div>
                <div className="mt-1 text-[10px] leading-none text-slate-300">
                  {roleSpec.label}
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-red-900/60 bg-red-950/60 px-2.5 py-1.5 text-xs font-semibold text-red-200 transition-colors hover:bg-red-900/70 sm:px-3"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Frosted Warm Linen Horizontal Touch-Scrollable Tab Bar */}
      <div className="alora-glass-linen border-b border-alora-border">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-3 py-1.5 sm:px-6">
          <nav
            aria-label="Navigasi Modul"
            className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5"
          >
            {visibleTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              const badgeCount = getBadgeForTab(tab.id);

              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectTab(tab.id)}
                  className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'border border-alora-gold/40 bg-alora-navy text-white shadow-2xs'
                      : 'border border-transparent text-[#334155] hover:bg-[#ECE8DD] hover:text-[#14171A]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {badgeCount > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums ${
                        isActive
                          ? 'bg-alora-gold text-alora-navy-dark'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden shrink-0 items-center gap-1.5 lg:flex">
            <span className="inline-flex items-center rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 font-mono text-[11px] font-semibold leading-none text-alora-navy">
              {currentUser.extraCapabilities.length > 0
                ? `${roleSpec.shortBadge} +${currentUser.extraCapabilities.length}`
                : roleSpec.shortBadge}
            </span>
            {roleSpec.canViewFinancials ? (
              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold leading-none text-emerald-900">
                <ShieldCheck className="h-3 w-3 text-emerald-700" />
                <span>Akses Finansial</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-lg border border-alora-gold/35 bg-alora-gold-muted px-2.5 py-1 text-[11px] font-semibold leading-none text-alora-gold-ink">
                <Lock className="h-3 w-3" />
                <span>Mode Operasional</span>
              </span>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
