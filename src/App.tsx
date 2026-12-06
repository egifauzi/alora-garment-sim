import React, { Suspense, lazy } from 'react';
import { AppShell } from './features/auth/AppShell';
import { LoginPage } from './features/auth/LoginPage';
import { getLoadedModule } from './features/auth/moduleRegistry';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { AloraStoreProvider, useAloraStore } from './store/useAloraStore';
import type { NavTabId } from './types';
import { getEffectiveAllowedTabs } from './utils/formatters';

const AloraSplashScreen = lazy(() => import('./components/splash/AloraSplashScreen'));

const AuthenticatedRouter: React.FC = () => {
  const { currentUser, activeTab, datasetEpoch, companySettings, splashReplayCount } =
    useAloraStore();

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

  const ActivePage = getLoadedModule(safeTab) ?? DashboardPage;

  return (
    <>
      {splashOverlay}
      <AppShell>
        <ActivePage key={`${safeTab}-${datasetEpoch}`} />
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
