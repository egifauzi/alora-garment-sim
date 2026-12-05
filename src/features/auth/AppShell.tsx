import React, { useEffect, useMemo, useState } from 'react';
import { useAloraStore } from '../../store/useAloraStore';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { DevFloatingPanel } from './DevFloatingPanel';
import { GlobalQrQuickModal } from './GlobalQrQuickModal';
import { TopNavHeader } from './TopNavHeader';

export interface AppShellProps {
  children?: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    currentUser,
    isDevSession,
    companySettings,
    activeTab,
    setActiveTab,
    logout,
    minStockAlerts,
  } = useAloraStore();

  const [quickQrOpen, setQuickQrOpen] = useState(false);

  const effectiveTabs = useMemo(() => {
    const raw = getEffectiveAllowedTabs(currentUser, companySettings.enablePayrollModule);
    return raw.filter((tab) => (tab === 'pengaturan' ? currentUser?.role === 'owner' : true));
  }, [currentUser, companySettings.enablePayrollModule]);

  useEffect(() => {
    if (effectiveTabs.length > 0 && !effectiveTabs.includes(activeTab)) {
      setActiveTab(effectiveTabs[0]);
    }
  }, [effectiveTabs, activeTab, setActiveTab]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  if (!currentUser) return null;

  return (
    <div className="flex min-h-screen flex-col bg-alora-stone text-[#14171A]">
      <TopNavHeader
        currentUser={currentUser}
        companySettings={companySettings}
        activeTab={activeTab}
        minStockAlerts={minStockAlerts}
        onSelectTab={setActiveTab}
        onOpenQuickQr={() => setQuickQrOpen(true)}
        onLogout={logout}
      />

      <main
        className={`mx-auto w-full max-w-7xl flex-1 px-3 pt-4 sm:px-6 sm:pt-6 ${
          isDevSession ? 'pb-24' : 'pb-4 sm:pb-6'
        }`}
      >
        <div key={activeTab} className="alora-tab-enter">
          {children}
        </div>
      </main>

      <GlobalQrQuickModal open={quickQrOpen} onClose={() => setQuickQrOpen(false)} />
      <DevFloatingPanel />
    </div>
  );
};

export default AppShell;
