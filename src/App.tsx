import React, { Suspense, lazy, useCallback, useState } from 'react';
import { CloudLedgerAlertBanner } from './components/shared';
import { loadSplashScreenSafe } from './components/splash/loadSplashScreenSafe';
import { AppShell } from './features/auth/AppShell';
import { LoginPage } from './features/auth/LoginPage';
import { getLoadedModule } from './features/auth/moduleRegistry';
import { POST_SPLASH_SHIELD_MS, useQuietBootSplashLock } from './features/auth/quietBootLock';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { AloraStoreProvider, useAloraStore } from './store/useAloraStore';
import type { NavTabId } from './types';
import { getEffectiveAllowedTabs } from './utils/formatters';

const AloraSplashScreen = lazy(loadSplashScreenSafe);

const AuthenticatedRouter: React.FC = () => {
  const {
    currentUser, activeTab, datasetEpoch, companySettings, splashReplayCount,
    isCloudLedgerActive, cloudStatus, cloudVersion, cloudNotice,
  } = useAloraStore();
  const awaitingCloudUserVerify = isCloudLedgerActive && cloudStatus === 'booting' && cloudVersion === 0;
  const [doneSplashTrigger, setDoneSplashTrigger] = useState<number | null>(null);
  const { splashBlocking, handleSplashComplete } = useQuietBootSplashLock(!currentUser && doneSplashTrigger !== splashReplayCount, splashReplayCount);
  const handleSplashDone = useCallback(() => {
    handleSplashComplete();
    if (currentUser || typeof window === 'undefined') setDoneSplashTrigger(splashReplayCount);
    else window.setTimeout(() => setDoneSplashTrigger(splashReplayCount), POST_SPLASH_SHIELD_MS);
  }, [currentUser, splashReplayCount, handleSplashComplete]);

  if (!currentUser || awaitingCloudUserVerify) {
    if (awaitingCloudUserVerify && currentUser) {
      return (
        <>
          <Suspense fallback={<div className="fixed inset-0 z-[100] bg-alora-navy" />}><AloraSplashScreen oncePerSession={false} replayTrigger={splashReplayCount} destinationContext="app" onComplete={handleSplashDone} /></Suspense>
          <div role="status" aria-live="polite" aria-busy="true" data-testid="atelier-boot-plaque" className="fixed inset-0 z-40 flex items-center justify-center bg-alora-navy px-6 text-white">
            <div className="alora-glass-dark relative w-full max-w-sm overflow-hidden rounded-2xl px-6 py-6 text-center">
              <div aria-hidden="true" className="alora-data-load-bar alora-data-load-bar-active" />
              <p className="alora-brand-wordmark text-sm font-semibold uppercase tracking-[0.14em] text-alora-gold-light">{companySettings.companyName}</p>
              <p className="mt-2 text-sm font-medium text-alora-linen">Memverifikasi sesi akun dari server...</p>
              <div aria-hidden="true" className="mt-5 space-y-2">
                <div className="alora-skeleton mx-auto h-2 w-4/5 rounded-full opacity-30" />
                <div className="alora-skeleton mx-auto h-2 w-3/5 rounded-full opacity-20" />
              </div>
            </div>
          </div>
        </>
      );
    }
    return (
      <>
        <Suspense fallback={<div className="fixed inset-0 z-[100] bg-alora-navy" />}><AloraSplashScreen oncePerSession={false} replayTrigger={splashReplayCount} destinationContext="login" onComplete={handleSplashDone} /></Suspense>
        {isCloudLedgerActive && (cloudStatus === 'offline_error' || cloudNotice) && (
          <div className="no-print alora-shell-container pt-3"><CloudLedgerAlertBanner /></div>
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
      <Suspense fallback={<div className="fixed inset-0 z-[100] bg-alora-navy" />}><AloraSplashScreen oncePerSession={false} replayTrigger={splashReplayCount} destinationContext="app" onComplete={handleSplashDone} /></Suspense>
      <AppShell><ActivePage key={`${safeTab}-${datasetEpoch}`} /></AppShell>
    </>
  );
};

export function App(): React.ReactElement { return <AloraStoreProvider><AuthenticatedRouter /></AloraStoreProvider>; }

export default App;
