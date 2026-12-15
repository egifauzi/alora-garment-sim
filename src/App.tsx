import React, { Suspense, lazy } from 'react';
import { CloudLedgerAlertBanner } from './components/shared';
import { AppShell } from './features/auth/AppShell';
import { LoginPage } from './features/auth/LoginPage';
import { getLoadedModule } from './features/auth/moduleRegistry';
import { useQuietBootSplashLock } from './features/auth/quietBootLock';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { AloraStoreProvider, useAloraStore } from './store/useAloraStore';
import type { NavTabId } from './types';
import { getEffectiveAllowedTabs } from './utils/formatters';

const AloraSplashScreen = lazy(() => import('./components/splash/AloraSplashScreen'));

const AuthenticatedRouter: React.FC = () => {
  const {
    currentUser, activeTab, datasetEpoch, companySettings, splashReplayCount,
    isCloudLedgerActive, cloudStatus, cloudVersion, cloudNotice,
  } = useAloraStore();
  const awaitingCloudUserVerify = isCloudLedgerActive && cloudStatus === 'booting' && cloudVersion === 0;
  const { splashBlocking, handleSplashComplete } = useQuietBootSplashLock(!currentUser, splashReplayCount);

  if (!currentUser || awaitingCloudUserVerify) {
    if (awaitingCloudUserVerify && currentUser) {
      return (
        <>
          <Suspense fallback={<div className="fixed inset-0 z-[100] bg-alora-navy" />}>
            <AloraSplashScreen oncePerSession={false} replayTrigger={splashReplayCount} destinationContext="app" />
          </Suspense>
          <div role="status" aria-live="polite" aria-busy="true" className="fixed inset-0 z-40 flex items-center justify-center bg-alora-navy px-6 text-center text-white">
            <p className="text-sm font-medium text-alora-linen">Memverifikasi sesi akun dari server...</p>
          </div>
        </>
      );
    }
    return (
      <>
        <Suspense fallback={<div className="fixed inset-0 z-[100] bg-alora-navy" />}>
          <AloraSplashScreen oncePerSession={false} replayTrigger={splashReplayCount} destinationContext="login" onComplete={handleSplashComplete} />
        </Suspense>
        {isCloudLedgerActive && (cloudStatus === 'offline_error' || cloudNotice) && (
          <div className="no-print alora-shell-container pt-3">
            <CloudLedgerAlertBanner />
          </div>
        )}
        <LoginPage quietBoot splashActive={splashBlocking} />
      </>
    );
  }

  const allowedTabs = getEffectiveAllowedTabs(currentUser, companySettings.enablePayrollModule);
  const safeTab: NavTabId = allowedTabs.includes(activeTab) ? activeTab : (allowedTabs[0] ?? 'dashboard');
  const ActivePage = getLoadedModule(safeTab) ?? DashboardPage;

  return (
    <>
      <Suspense fallback={<div className="fixed inset-0 z-[100] bg-alora-navy" />}>
        <AloraSplashScreen oncePerSession={false} replayTrigger={splashReplayCount} destinationContext="app" />
      </Suspense>
      <AppShell>
        <ActivePage key={`${safeTab}-${datasetEpoch}`} />
      </AppShell>
    </>
  );
};

export function App(): React.ReactElement {
  return <AloraStoreProvider><AuthenticatedRouter /></AloraStoreProvider>;
}

export default App;
