import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useAloraStore } from '../../store/useAloraStore';
import type { NavTabId } from '../../types';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { DevFloatingPanel } from './DevFloatingPanel';
import { GlobalQrQuickModal } from './GlobalQrQuickModal';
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
    setActiveTab,
    logout,
    minStockAlerts,
  } = useAloraStore();

  const [quickQrOpen, setQuickQrOpen] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const vtSeqRef = useRef(0);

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

  useEffect(() => {
    return () => {
      vtSeqRef.current += 1;
      if (stageRef.current) {
        stageRef.current.style.viewTransitionName = '';
      }
      if (typeof document !== 'undefined') {
        delete document.documentElement.dataset.vtActive;
      }
    };
  }, []);

  const handleSelectTab = useCallback(
    (nextTab: NavTabId) => {
      if (nextTab === activeTab) return;

      const doc = typeof document !== 'undefined' ? document : null;
      const stageEl = stageRef.current;

      if (doc && typeof doc.startViewTransition === 'function' && stageEl) {
        const seq = ++vtSeqRef.current;
        try {
          stageEl.style.viewTransitionName = 'alora-module';
          doc.documentElement.dataset.vtActive = '1';

          const vt = doc.startViewTransition(() => {
            flushSync(() => {
              setActiveTab(nextTab);
            });
          });

          void vt.finished.finally(() => {
            if (vtSeqRef.current !== seq) return;
            if (stageRef.current) {
              stageRef.current.style.viewTransitionName = '';
            }
            delete doc.documentElement.dataset.vtActive;
          });
          return;
        } catch {
          if (vtSeqRef.current === seq) {
            stageEl.style.viewTransitionName = '';
            delete doc.documentElement.dataset.vtActive;
          }
        }
      }

      setActiveTab(nextTab);
    },
    [activeTab, setActiveTab]
  );

  if (!currentUser) return null;

  return (
    <div className="flex min-h-screen flex-col bg-alora-stone text-[#14171A]">
      <TopNavHeader
        currentUser={currentUser}
        companySettings={companySettings}
        activeTab={activeTab}
        minStockAlerts={minStockAlerts}
        onSelectTab={handleSelectTab}
        onOpenQuickQr={() => setQuickQrOpen(true)}
        onLogout={logout}
      />

      <main
        id="alora-main-content"
        className={`mx-auto w-full max-w-7xl flex-1 px-3 pt-4 sm:px-6 sm:pt-6 ${
          isDevSession ? 'pb-24' : 'pb-4 sm:pb-6'
        }`}
      >
        <PageTransitionStage ref={stageRef} transitionKey={activeTab}>
          {children}
        </PageTransitionStage>
      </main>

      <GlobalQrQuickModal open={quickQrOpen} onClose={() => setQuickQrOpen(false)} />
      <DevFloatingPanel />
    </div>
  );
};

export default AppShell;
