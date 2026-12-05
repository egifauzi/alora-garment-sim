import React, { Suspense, lazy } from 'react';
import { AppShell } from './features/auth/AppShell';
import { LoginPage } from './features/auth/LoginPage';
import { AloraStoreProvider, useAloraStore } from './store/useAloraStore';
import type { NavTabId } from './types';
import { getEffectiveAllowedTabs } from './utils/formatters';

const AloraSplashScreen = lazy(() => import('./components/splash/AloraSplashScreen'));
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage'));
const GudangKainPage = lazy(() => import('./features/gudang-kain/GudangKainPage'));
const SpkKoordinatorPage = lazy(() => import('./features/spk-koordinator/SpkKoordinatorPage'));
const ProduksiWipPage = lazy(() => import('./features/produksi-wip/ProduksiWipPage'));
const GudangJadiPage = lazy(() => import('./features/gudang-jadi/GudangJadiPage'));
const AksesorisPage = lazy(() => import('./features/aksesoris/AksesorisPage'));
const LaporanValuasiPage = lazy(() => import('./features/finance-hpp/LaporanValuasiPage'));
const PayrollBoronganPage = lazy(() => import('./features/payroll-borongan/PayrollBoronganPage'));
const PengaturanPage = lazy(() => import('./features/auth/PengaturanPage'));

const PAGE_BY_TAB: Record<NavTabId, React.LazyExoticComponent<React.ComponentType>> = {
  dashboard: DashboardPage,
  gudang_kain: GudangKainPage,
  perencanaan_spk: SpkKoordinatorPage,
  produksi_cutting_jahit: ProduksiWipPage,
  gudang_jadi: GudangJadiPage,
  aksesoris_sparepart: AksesorisPage,
  laporan_valuasi: LaporanValuasiPage,
  payroll_borongan: PayrollBoronganPage,
  pengaturan: PengaturanPage,
};

const PageLoader: React.FC = () => (
  <div className="flex min-h-[260px] items-center justify-center rounded-xl border border-alora-border bg-white p-8">
    <div className="flex items-center gap-3 text-xs font-medium text-[#334155]">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-alora-navy border-t-transparent" />
      <span>Memuat modul Alora Garment...</span>
    </div>
  </div>
);

const AuthenticatedRouter: React.FC = () => {
  const { currentUser, activeTab, companySettings, splashReplayCount } = useAloraStore();

  const willShowSplash =
    (typeof window !== 'undefined' &&
      window.sessionStorage.getItem('alora_splash_seen_v1') !== '1') ||
    splashReplayCount > 0;

  const splashOverlay = (
    <Suspense
      fallback={
        willShowSplash ? <div className="fixed inset-0 z-[100] bg-alora-navy" /> : null
      }
    >
      <AloraSplashScreen oncePerSession replayTrigger={splashReplayCount} />
    </Suspense>
  );

  if (!currentUser) {
    return (
      <>
        {splashOverlay}
        <LoginPage />
      </>
    );
  }

  const allowedTabs = getEffectiveAllowedTabs(
    currentUser,
    companySettings.enablePayrollModule
  ).filter((tab) => (tab === 'pengaturan' ? currentUser.role === 'owner' : true));

  const safeTab: NavTabId = allowedTabs.includes(activeTab)
    ? activeTab
    : (allowedTabs[0] ?? 'dashboard');

  const ActivePage = PAGE_BY_TAB[safeTab] ?? DashboardPage;

  return (
    <>
      {splashOverlay}
      <AppShell>
        <Suspense fallback={<PageLoader />}>
          <ActivePage />
        </Suspense>
      </AppShell>
    </>
  );
};

export function App(): React.ReactElement {
  return (
    <AloraStoreProvider>
      <AuthenticatedRouter />
    </AloraStoreProvider>
  );
}

export default App;
