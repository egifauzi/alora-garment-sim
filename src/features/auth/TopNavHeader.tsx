import React, { useMemo } from 'react';
import {
  ClipboardList, FileSpreadsheet, Layers, LayoutGrid, LogOut, PackageCheck,
  QrCode, Scissors, Settings, ShieldCheck, Wallet, Wrench,
} from 'lucide-react';
import { AloraLogo } from '../../components/brand/AloraLogo';
import { BRAND_WORDMARK_FONT_FAMILY } from '../../components/brand/AloraPrintBrandLockup';
import { HorizontalScrollSlider, OverflowMarqueeText } from '../../components/shared';
import type { CompanySettings, MinStockAlert, NavTabId, UserProfile, UserRole } from '../../types';
import {
  ROLE_DOMAIN_BADGE,
  ROLE_PERMISSIONS,
  canViewFinancials,
  getEffectiveAllowedTabs,
  hasRoleCapability,
} from '../../utils/formatters';
import { TopNavGuideButton } from './TopNavGuideButton';
import { computeTopNavBadge } from './topNavBadgeHelpers';

interface TopNavHeaderProps {
  currentUser: UserProfile;
  companySettings: CompanySettings;
  activeTab: NavTabId;
  minStockAlerts: MinStockAlert[];
  pickupReturCount?: number;
  headerRef?: React.RefObject<HTMLElement | null>;
  onSelectTab: (tab: NavTabId) => void;
  onPrefetchTab?: (tab: NavTabId) => void;
  onOpenQuickQr: () => void;
  onOpenGuide?: () => void;
  onLogout: () => void;
}

interface CoreTabMeta {
  id: Exclude<NavTabId, 'pengaturan'>;
  label: string;
  group: 'overview' | 'ops' | 'finance';
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>;
}

const CORE_TABS: CoreTabMeta[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'overview', icon: LayoutGrid },
  { id: 'perencanaan_spk', label: 'SPK & Model', group: 'ops', icon: ClipboardList },
  { id: 'gudang_kain', label: 'Gudang Kain', group: 'ops', icon: Layers },
  { id: 'produksi_cutting_jahit', label: 'Produksi & QC', group: 'ops', icon: Scissors },
  { id: 'gudang_jadi', label: 'Gudang Jadi', group: 'ops', icon: PackageCheck },
  { id: 'aksesoris_sparepart', label: 'Aksesoris', group: 'ops', icon: Wrench },
  { id: 'laporan_valuasi', label: 'Laporan & HPP', group: 'finance', icon: FileSpreadsheet },
  { id: 'payroll_borongan', label: 'Payroll', group: 'finance', icon: Wallet },
];

const SCAN_CAPABLE_ROLES: UserRole[] = [
  'owner', 'koordinator_produksi', 'admin_gudang', 'admin_produksi', 'admin_inventory',
];

const STOCK_ALERT_ROLES: UserRole[] = [
  'owner', 'admin_finance', 'koordinator_produksi', 'admin_gudang', 'admin_inventory',
];

export const TopNavHeader: React.FC<TopNavHeaderProps> = ({
  currentUser,
  companySettings,
  activeTab,
  minStockAlerts,
  pickupReturCount = 0,
  headerRef,
  onSelectTab,
  onPrefetchTab,
  onOpenQuickQr,
  onOpenGuide,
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

  const getBadgeForTab = (tabId: NavTabId): number =>
    computeTopNavBadge(tabId, { canSeeStockAlerts, allowedTabs: allowedSet, fabricAlerts, accAlerts, pickupReturCount });

  const isOwner = currentUser.role === 'owner';
  const isSettingsActive = activeTab === 'pengaturan';

  return (
    <header ref={headerRef} className="alora-vt-header no-print sticky top-0 z-30">
      <div
        aria-hidden="true"
        className="no-print pointer-events-none absolute inset-x-0 bottom-full h-[100vh] bg-alora-navy"
      />
      {/* Row 1: Deep Navy Atelier Brand & Actions */}
      <div
        data-alora-topbar-navy="true"
        className="alora-topbar-safe-top border-b border-alora-gold/30 bg-alora-navy text-white"
      >
        <div className="alora-shell-container flex flex-nowrap items-center justify-between gap-2 py-2 sm:gap-3 sm:py-2.5">
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="alora-topbar-brand-btn alora-topnav-brand-lockup flex min-h-11 min-w-0 items-center gap-2 text-left sm:gap-3"
          >
            <span
              data-testid="topbar-brand-emblem"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center sm:h-9 sm:w-9"
            >
              <AloraLogo
                variant="navy"
                size="md"
                showWordmark={false}
                className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
              />
            </span>
            <span
              aria-hidden="true"
              className="hidden h-8 w-px shrink-0 bg-alora-gold/35 sm:block"
            />
            <div
              data-testid="topbar-brand-text-stack"
              className="flex min-h-[2rem] min-w-0 flex-col justify-center sm:min-h-[2.25rem]"
            >
              <div
                className="alora-brand-wordmark whitespace-nowrap text-[0.875rem] font-semibold uppercase leading-[0.85] tracking-[0.08em] text-white sm:text-[1.25rem] sm:tracking-[0.14em]"
                style={{ fontFamily: BRAND_WORDMARK_FONT_FAMILY }}
              >
                {companySettings.companyName}
              </div>
              <div className="min-w-0 text-[0.6875rem] font-medium leading-none tracking-[0.045em] text-alora-gold-light md:hidden">
                <OverflowMarqueeText text={roleSpec.shortBadge} className="pb-[0.0625rem]" />
              </div>
              <div className="hidden min-w-0 text-[0.6875rem] font-medium leading-none tracking-[0.06em] text-alora-gold-light md:block">
                <OverflowMarqueeText text="Inventory & Production System" className="pb-[0.0625rem]">
                  Inventory &amp; Production System
                </OverflowMarqueeText>
              </div>
            </div>
          </button>

          <div className="alora-topnav-utility-pills flex shrink-0 items-center gap-1.5 sm:gap-2">
            {canScanQuick && (
              <button
                type="button"
                aria-label="Scan QR Cepat"
                title="Scan QR Cepat"
                onClick={onOpenQuickQr}
                className="alora-topnav-action inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-alora-gold/45 bg-alora-navy-light text-xs font-semibold text-alora-linen transition-colors hover:border-alora-gold lg:w-auto lg:px-3"
              >
                <QrCode className="h-4 w-4 shrink-0 text-alora-gold-light lg:h-3.5 lg:w-3.5" />
                <span className="hidden lg:inline">Scan QR Cepat</span>
              </button>
            )}

            {onOpenGuide && <TopNavGuideButton onClick={onOpenGuide} />}

            {isOwner && (
              <button
                type="button"
                aria-label="Pengaturan & User"
                title="Pengaturan & User"
                aria-current={isSettingsActive ? 'page' : undefined}
                onClick={() => onSelectTab('pengaturan')}
                onPointerEnter={() => onPrefetchTab?.('pengaturan')}
                onFocus={() => onPrefetchTab?.('pengaturan')}
                className={`alora-topnav-action inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors lg:w-auto lg:px-3 ${
                  isSettingsActive
                    ? 'border-alora-gold bg-alora-gold text-alora-navy-dark'
                    : 'border-alora-gold/35 bg-white/5 text-alora-linen hover:bg-white/10'
                }`}
              >
                <Settings className="h-4 w-4 shrink-0 lg:h-3.5 lg:w-3.5" />
                <span className="hidden lg:inline">Pengaturan &amp; User</span>
              </button>
            )}

            <div className="hidden h-5 w-px bg-white/15 md:block" />

            <div className="flex items-center gap-2">
              <div className="hidden text-right md:block">
                <div className="text-xs font-semibold leading-none text-alora-linen">
                  {currentUser.fullName}
                </div>
                <div className="mt-1 text-xs leading-none text-[#E6DEC8]">
                  {roleSpec.label}
                </div>
              </div>

              <button
                type="button"
                aria-label="Keluar dari sistem"
                title="Keluar dari sistem"
                onClick={onLogout}
                className="alora-topnav-action inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-alora-danger-on-dark/40 bg-alora-danger/20 text-xs font-semibold text-alora-danger-on-dark transition-colors hover:bg-alora-danger/35 lg:w-auto lg:px-3"
              >
                <LogOut className="h-4 w-4 shrink-0 lg:h-3.5 lg:w-3.5" />
                <span className="hidden lg:inline">Keluar</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Frosted Warm Linen Horizontal Touch-Scrollable Tab Bar */}
      <div className="alora-glass-linen relative border-b border-alora-border">
        <div className="alora-shell-container flex items-center justify-between gap-3 py-1.5 xl:gap-2 2xl:gap-3">
          <HorizontalScrollSlider
            as="nav"
            ariaLabel="Navigasi Modul"
            className="flex-1"
            trackClassName="no-scrollbar flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5 scroll-px-10 xl:gap-1 2xl:gap-1.5"
            activeKey={activeTab}
            leftTestId="topnav-chevron-left"
            rightTestId="topnav-chevron-right"
            leftAriaLabel="Geser menu modul ke kiri"
            rightAriaLabel="Geser menu modul ke kanan"
            fadeBg="linen"
          >
            {visibleTabs.map((tab, idx) => {
              const isActive = activeTab === tab.id;
              const badgeCount = getBadgeForTab(tab.id);
              const Icon = tab.icon;
              const showDivider = idx > 0 && visibleTabs[idx - 1].group !== tab.group;

              return (
                <React.Fragment key={tab.id}>
                  {showDivider && <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-alora-border/70 xl:mx-0 2xl:mx-0.5" />}
                  <button
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onSelectTab(tab.id)}
                    onPointerEnter={() => onPrefetchTab?.(tab.id)}
                    onFocus={() => onPrefetchTab?.(tab.id)}
                    className={`alora-topnav-tab relative inline-flex min-h-11 flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors duration-150 sm:flex-none sm:px-3.5 xl:gap-1 xl:px-2 2xl:gap-1.5 2xl:px-3.5 ${
                      isActive ? 'text-white' : 'border border-transparent text-alora-muted hover:bg-[#E2DDD2] hover:text-[#14171A]'
                    }`}
                  >
                    {isActive && (
                      <span aria-hidden="true" data-alora-glide-pill="true" className="alora-glide-pill border border-alora-gold/40 bg-alora-navy shadow-2xs" />
                    )}
                    <Icon
                      aria-hidden="true"
                      strokeWidth={1.85}
                      className={`relative z-10 h-3.5 w-3.5 shrink-0 ${isActive ? 'text-alora-gold-light opacity-100' : 'opacity-70'}`}
                    />
                    <span className="relative z-10">{tab.label}</span>
                    {badgeCount > 0 && (
                      <span
                        className={`relative z-10 rounded-full px-1.5 py-0.5 text-[0.6875rem] font-bold leading-none tabular-nums ${
                          isActive ? 'bg-alora-gold text-alora-navy-dark' : 'bg-alora-danger-badge text-alora-danger-ink'
                        }`}
                      >
                        {badgeCount}
                      </span>
                    )}
                  </button>
                </React.Fragment>
              );
            })}
          </HorizontalScrollSlider>

          <div className="hidden shrink-0 items-center gap-1.5 xl:flex">
            <span className="inline-flex items-center rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold leading-none text-alora-navy xl:px-2 2xl:px-2.5">
              {roleSpec.shortBadge}
            </span>
            {currentUser.extraCapabilities.map((cap) => (
              <span
                key={cap}
                className="inline-flex items-center rounded-lg border border-alora-gold/45 bg-alora-gold-muted px-2 py-1 text-xs font-semibold leading-none text-alora-gold-ink"
              >
                + {ROLE_PERMISSIONS[cap].shortBadge}
              </span>
            ))}
            {canViewFinancials(currentUser) ? (
              <span className="inline-flex items-center gap-1 rounded-lg border border-alora-success-border bg-alora-success-soft px-2.5 py-1 text-xs font-semibold leading-none text-alora-success-ink xl:px-2 2xl:px-2.5">
                <ShieldCheck className="h-3 w-3 text-alora-success" />
                <span>Akses Finansial</span>
              </span>
            ) : (
              <span className="inline-flex items-center rounded-lg border border-alora-gold/35 bg-alora-gold-muted px-2.5 py-1 text-xs font-semibold leading-none text-alora-gold-ink xl:px-2 2xl:px-2.5">
                <span>{ROLE_DOMAIN_BADGE[currentUser.role]}</span>
              </span>
            )}
          </div>
        </div>
        <div aria-hidden="true" className="alora-scroll-filament no-print" />
      </div>
    </header>
  );
};
