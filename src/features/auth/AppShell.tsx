import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAloraStore } from '../../store/useAloraStore';
import type { NavTabId } from '../../types';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { DevFloatingPanel } from './DevFloatingPanel';
import { GlobalQrQuickModal } from './GlobalQrQuickModal';
import { loadTabModule, preloadTabModules } from './moduleRegistry';
import { cleanupModuleTransition } from './moduleTransition';
import { PageTransitionStage } from './PageTransitionStage';
import { TopNavHeader } from './TopNavHeader';
import './pageTransition.css';

export interface AppShellProps {
  children?: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    currentUser,
    isDevSession,
    companySettings,
    activeTab,
    tabTransitionMode,
    navigateToTab,
    logout,
    minStockAlerts,
  } = useAloraStore();

  const [quickQrOpen, setQuickQrOpen] = useState(false);

  const effectiveTabs = useMemo(() => {
    const raw = getEffectiveAllowedTabs(currentUser, companySettings.enablePayrollModule);
    return raw.filter((tab) => (tab === 'pengaturan' ? currentUser?.role === 'owner' : true));
  }, [currentUser, companySettings.enablePayrollModule]);

  useEffect(() => {
    if (effectiveTabs.length === 0) return;
    return preloadTabModules(effectiveTabs);
  }, [effectiveTabs]);

  useEffect(() => {
    setQuickQrOpen(false);
  }, [activeTab]);

  useEffect(() => {
    return () => {
      cleanupModuleTransition();
    };
  }, []);

  const handlePrefetchTab = useCallback((tab: NavTabId) => {
    void loadTabModule(tab).catch(() => undefined);
  }, []);

  if (!currentUser) return null;

  return (
    <div className="alora-canvas-atelier flex min-h-screen flex-col bg-alora-stone text-[#14171A]">
      <TopNavHeader
        currentUser={currentUser}
        companySettings={companySettings}
        activeTab={activeTab}
        minStockAlerts={minStockAlerts}
        onSelectTab={navigateToTab}
        onPrefetchTab={handlePrefetchTab}
        onOpenQuickQr={() => setQuickQrOpen(true)}
        onLogout={logout}
      />

      <main
        id="alora-main-content"
        className={`mx-auto w-full max-w-7xl flex-1 px-3 pt-4 sm:px-6 sm:pt-6 ${
          isDevSession ? 'pb-24' : 'pb-4 sm:pb-6'
        }`}
      >
        <PageTransitionStage
          transitionKey={activeTab}
          transitionMode={tabTransitionMode}
        >
          {children}
        </PageTransitionStage>
      </main>

      <GlobalQrQuickModal open={quickQrOpen} onClose={() => setQuickQrOpen(false)} />
      <DevFloatingPanel />
    </div>
  );
};

export default AppShell;
