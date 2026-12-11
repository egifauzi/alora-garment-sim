import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AuditSyncAlertBanner,
  CloudLedgerAlertBanner,
  MobilePullToRefresh,
} from '../../components/shared';
import { useAtelierChoreography } from '../../hooks/useAtelierChoreography';
import { useAloraStore } from '../../store/useAloraStore';
import type { NavTabId } from '../../types';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { useBrowserChromeSync } from './browserChromeSync';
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
    companySettings,
    activeTab,
    tabTransitionMode,
    datasetEpoch,
    navigateToTab,
    logout,
    minStockAlerts,
    isCloudLedgerActive,
    cloudVersion,
    isDevToolsEnabled,
    isDevSession,
  } = useAloraStore();

  const [quickQrOpen, setQuickQrOpen] = useState(false);
  const [shimmerSeq, setShimmerSeq] = useState(0);
  const headerRef = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const prevDatasetEpochRef = useRef<number>(datasetEpoch);

  useAtelierChoreography({
    activeTab,
    datasetEpoch,
    headerRef,
    mainRef,
  });

  useBrowserChromeSync();

  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof window === 'undefined' || typeof document === 'undefined') return;
    const syncHeaderHeight = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) {
        document.documentElement.style.setProperty('--alora-sticky-header-h', `${h}px`);
      }
    };
    syncHeaderHeight();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncHeaderHeight) : null;
    ro?.observe(el);
    window.addEventListener('resize', syncHeaderHeight);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncHeaderHeight);
    };
  }, [currentUser?.id]);

  useEffect(() => {
    if (prevDatasetEpochRef.current === datasetEpoch) return;
    prevDatasetEpochRef.current = datasetEpoch;
    setShimmerSeq((seq) => seq + 1);
  }, [datasetEpoch]);

  useEffect(() => {
    if (shimmerSeq <= 0 || typeof window === 'undefined') return;
    const timer = window.setTimeout(() => setShimmerSeq(0), 600);
    return () => window.clearTimeout(timer);
  }, [shimmerSeq]);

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
    <div className="alora-canvas-atelier alora-app-shell-root flex min-h-screen flex-col bg-alora-stone text-[#14171A]">
      <MobilePullToRefresh />
      <TopNavHeader
        currentUser={currentUser}
        companySettings={companySettings}
        activeTab={activeTab}
        minStockAlerts={minStockAlerts}
        headerRef={headerRef}
        onSelectTab={navigateToTab}
        onPrefetchTab={handlePrefetchTab}
        onOpenQuickQr={() => setQuickQrOpen(true)}
        onLogout={logout}
      />

      <div className="no-print alora-shell-container pt-3 empty:hidden">
        <CloudLedgerAlertBanner />
        <AuditSyncAlertBanner />
      </div>

      <main
        id="alora-main-content"
        ref={mainRef}
        className="relative alora-shell-container flex-1 pt-4 sm:pt-6 pb-4 sm:pb-6 lg:pt-7 lg:pb-9"
      >
        {shimmerSeq > 0 ? (
          <div
            key={shimmerSeq}
            aria-hidden="true"
            data-alora-data-load-bar="true"
            className="alora-data-load-bar no-print"
          />
        ) : null}
        <PageTransitionStage
          transitionKey={activeTab}
          transitionMode={tabTransitionMode}
        >
          {children}
        </PageTransitionStage>
      </main>

      <GlobalQrQuickModal open={quickQrOpen} onClose={() => setQuickQrOpen(false)} />
      {isCloudLedgerActive && (!isDevToolsEnabled || !isDevSession) && (
        <footer
          data-testid="cloud-ledger-live-footer"
          className="alora-bottom-bar-clearance no-print mt-auto w-full border-t border-alora-border bg-alora-linen py-2"
        >
          <div className="alora-shell-container flex items-center justify-between gap-2 text-xs font-medium tabular-nums text-[#334155]">
            <span>Buku Besar Bersama Supabase Terhubung • Versi #{cloudVersion}</span>
          </div>
        </footer>
      )}
      <DevFloatingPanel />
    </div>
  );
};

export default AppShell;
