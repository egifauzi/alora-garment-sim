import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import {
  AloraSurfaceSkeleton,
  AloraTopLoadBar,
  AuditSyncAlertBanner,
  CloudLedgerAlertBanner,
  MobilePullToRefresh,
  OverflowMarqueeText,
} from '../../components/shared';
import { AppErrorBoundary } from '../../components/shared/AppErrorBoundary';
import { useAtelierChoreography } from '../../hooks/useAtelierChoreography';
import { useAloraStore } from '../../store/useAloraStore';
import type { NavTabId } from '../../types';
import { isChunkLoadError, tryOneShotChunkReload } from '../../utils/chunkPreloadRecovery';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { useBrowserChromeSync } from './browserChromeSync';
import { DevFloatingPanel } from './DevFloatingPanel';

const LazyWholeSystemFlowModal = lazy(() =>
  import('../dashboard/WholeSystemFlowModal').then((m) => ({ default: m.WholeSystemFlowModal })),
);
import { FooterGuideButton } from './FooterGuideButton';
import { GlobalQrQuickModal } from './GlobalQrQuickModal';
import { loadTabModule, preloadTabModules, retryLoadTabModule } from './moduleRegistry';
import { cleanupModuleTransition } from './moduleTransition';
import { PageTransitionStage } from './PageTransitionStage';
import { TopNavHeader } from './TopNavHeader';
import { countScopedPickupRetur } from './topNavBadgeHelpers';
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
    fabricRolls,
    warehouses,
    isCloudLedgerActive,
    cloudStatus,
    cloudVersion,
    isDevToolsEnabled,
    isDevSession,
    storageQuotaExceeded,
    dismissStorageQuotaAlert,
    moduleLoadErrorTab,
    dismissModuleLoadError,
    isModuleTransitioning,
  } = useAloraStore();

  const [quickQrOpen, setQuickQrOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [moduleRetryNonce, setModuleRetryNonce] = useState(0);
  const [retryErrorTab, setRetryErrorTab] = useState<NavTabId | null>(null);
  const [shimmerSeq, setShimmerSeq] = useState(0);
  const [syncPulseSeq, setSyncPulseSeq] = useState(0);
  const headerRef = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const prevDatasetEpochRef = useRef<number>(datasetEpoch);
  const prevCloudVersionRef = useRef<number>(cloudVersion);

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

  useEffect(() => {
    const prev = prevCloudVersionRef.current;
    prevCloudVersionRef.current = cloudVersion;
    if (cloudVersion > prev) setSyncPulseSeq((seq) => seq + 1);
  }, [cloudVersion]);

  useEffect(() => {
    if (syncPulseSeq <= 0 || typeof window === 'undefined') return;
    const timer = window.setTimeout(() => setSyncPulseSeq(0), 900);
    return () => window.clearTimeout(timer);
  }, [syncPulseSeq]);

  const isLoadingActive =
    cloudStatus === 'booting' || cloudStatus === 'saving' || isModuleTransitioning;

  const loadingLabel =
    cloudStatus === 'booting'
      ? 'Menghubungkan server...'
      : cloudStatus === 'saving'
        ? 'Menyimpan data...'
        : 'Memuat modul...';

  const effectiveTabs = useMemo(
    () => getEffectiveAllowedTabs(currentUser, companySettings.enablePayrollModule),
    [currentUser, companySettings.enablePayrollModule]
  );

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

  const pickupReturCount = useMemo(
    () => countScopedPickupRetur(fabricRolls, currentUser, warehouses),
    [fabricRolls, currentUser, warehouses],
  );

  const handlePrefetchTab = useCallback((tab: NavTabId) => {
    void loadTabModule(tab).catch(() => undefined);
  }, []);

  const handleRetryModule = useCallback((targetTab: NavTabId) => {
    dismissModuleLoadError();
    setRetryErrorTab(null);
    setModuleRetryNonce((n) => n + 1);
    void retryLoadTabModule(targetTab)
      .then(() => {
        setModuleRetryNonce((n) => n + 1);
        navigateToTab(targetTab);
      })
      .catch((err: unknown) => {
        console.error('[AloraModuleRetry] Gagal memuat ulang modul:', targetTab, err);
        if (isChunkLoadError(err) && tryOneShotChunkReload('module-retry', err)) return;
        setRetryErrorTab(targetTab);
      });
  }, [dismissModuleLoadError, navigateToTab]);

  const activeErrorTab = moduleLoadErrorTab ?? retryErrorTab;

  if (!currentUser) return null;

  return (
    <div className="alora-canvas-atelier alora-app-shell-root flex min-h-screen flex-col bg-alora-stone text-[#14171A]">
      <MobilePullToRefresh />
      <TopNavHeader
        currentUser={currentUser}
        companySettings={companySettings}
        activeTab={activeTab}
        minStockAlerts={minStockAlerts}
        pickupReturCount={pickupReturCount}
        headerRef={headerRef}
        onSelectTab={navigateToTab}
        onPrefetchTab={handlePrefetchTab}
        onOpenQuickQr={() => setQuickQrOpen(true)}
        onOpenGuide={() => setGuideOpen(true)}
        onLogout={logout}
      />

      <div className="no-print alora-shell-container space-y-2 pt-3 empty:hidden">
        <CloudLedgerAlertBanner />
        <AuditSyncAlertBanner />
        {storageQuotaExceeded && (
          <div
            role="alert"
            data-testid="storage-quota-alert-banner"
            className="flex flex-col gap-2.5 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-4 py-3 text-xs text-alora-danger-ink shadow-2xs sm:flex-row sm:items-start sm:justify-between sm:gap-3"
          >
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
              <div className="min-w-0">
                <div className="font-semibold">Memori perangkat penuh</div>
                <p className="mt-0.5 leading-relaxed">
                  Perubahan terbaru belum tersimpan secara lokal di perangkat ini. Hapus sebagian foto atau cadangkan data terlebih dahulu.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissStorageQuotaAlert}
              aria-label="Tutup peringatan memori perangkat penuh"
              className="inline-flex min-h-11 shrink-0 self-start items-center gap-1 rounded-lg border border-alora-danger-border bg-white px-2.5 py-1.5 text-xs font-semibold text-alora-danger-ink hover:bg-alora-danger-badge sm:self-auto"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tutup</span>
            </button>
          </div>
        )}
        {activeErrorTab && (
          <div
            role="alert"
            data-testid="module-load-error-banner"
            className="flex flex-col gap-2.5 rounded-xl border border-alora-warning-border bg-alora-warning-soft px-4 py-3 text-xs text-alora-warning-ink shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:gap-3"
          >
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-alora-warning" aria-hidden="true" />
              <p className="min-w-0 leading-relaxed">
                Gagal memuat tampilan modul yang dipilih. Periksa koneksi jaringan atau coba muat ulang.
              </p>
            </div>
            <div className="alora-odd-last-full grid w-full shrink-0 grid-cols-2 items-center gap-1.5 sm:flex sm:w-auto sm:gap-2">
              <button
                type="button"
                onClick={() => handleRetryModule(activeErrorTab)}
                className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg bg-alora-navy px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-linen hover:bg-alora-navy-light sm:px-3 sm:text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" aria-hidden="true" />
                <span>Coba Muat Ulang Modul</span>
              </button>
              <button
                type="button"
                onClick={() => { if (typeof window !== 'undefined') window.location.reload(); }}
                className="inline-flex min-h-11 min-w-0 items-center justify-center rounded-lg border border-alora-border-strong bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-[#14171A] hover:bg-alora-linen sm:px-3 sm:text-xs"
              >
                Muat Ulang Halaman
              </button>
              <button
                type="button"
                onClick={() => { dismissModuleLoadError(); setRetryErrorTab(null); }}
                aria-label="Tutup peringatan gagal memuat modul"
                className="inline-flex h-11 w-full items-center justify-center gap-1 rounded-lg border border-alora-warning-border bg-white text-xs font-semibold text-alora-warning-ink hover:bg-alora-warning-badge sm:w-11"
              >
                <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">Tutup</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <main
        id="alora-main-content"
        ref={mainRef}
        className="relative alora-shell-container flex-1 pt-4 sm:pt-6 pb-4 sm:pb-6 lg:pt-7 lg:pb-9"
      >
        {isLoadingActive ? (
          <div
            aria-hidden="true"
            data-alora-data-load-bar="true"
            data-loading-active="true"
            className="alora-data-load-bar alora-data-load-bar-active alora-load-bar-indeterminate pointer-events-none no-print"
          />
        ) : shimmerSeq > 0 ? (
          <div
            key={shimmerSeq}
            aria-hidden="true"
            data-alora-data-load-bar="true"
            className="alora-data-load-bar pointer-events-none no-print"
          />
        ) : null}
        <AloraTopLoadBar active={isLoadingActive} label={loadingLabel} hairline={false} />
        <PageTransitionStage
          transitionKey={activeTab}
          transitionMode={tabTransitionMode}
        >
          <AppErrorBoundary
            scope="module"
            resetKey={`${activeTab}-${datasetEpoch}-${moduleRetryNonce}`}
            onReset={() => handleRetryModule(activeTab)}
          >
            <React.Fragment key={moduleRetryNonce}>{children}</React.Fragment>
          </AppErrorBoundary>
        </PageTransitionStage>
      </main>

      <GlobalQrQuickModal open={quickQrOpen} onClose={() => setQuickQrOpen(false)} />
      {guideOpen && (
        <Suspense
          fallback={
            <div className="alora-scrim-frost no-print fixed inset-0 z-[85] flex items-center justify-center p-4">
              <div className="w-full max-w-2xl space-y-3 rounded-2xl border border-alora-border bg-white p-5 shadow-xl">
                <AloraSurfaceSkeleton label="Memuat Panduan Alur Sistem" tone="navy" className="h-10 w-2/3" />
                <AloraSurfaceSkeleton className="h-44 w-full" />
                <div className="grid grid-cols-2 gap-3">
                  <AloraSurfaceSkeleton className="h-20 w-full" />
                  <AloraSurfaceSkeleton className="h-20 w-full" />
                </div>
              </div>
            </div>
          }
        >
          <LazyWholeSystemFlowModal open={guideOpen} onClose={() => setGuideOpen(false)} />
        </Suspense>
      )}
      {(!isDevToolsEnabled || !isDevSession) && (
        isCloudLedgerActive ? (
          <footer
            aria-label="Status Data Server Tersambung"
            data-testid="cloud-ledger-live-footer"
            data-cloud-status={cloudStatus}
            className={`alora-bottom-bar-clearance no-print mt-auto w-full border-t border-alora-border bg-alora-linen py-2 transition-colors ${
              syncPulseSeq > 0 ? 'alora-confirm-flash' : ''
            }`.trim()}
          >
            <div className="alora-shell-container flex items-center justify-between gap-2 text-xs font-medium tabular-nums text-[#334155]">
              <span className="inline-flex min-w-0 flex-1 items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    cloudStatus === 'saving'
                      ? 'animate-pulse bg-alora-gold'
                      : cloudStatus === 'booting'
                        ? 'animate-pulse bg-alora-info'
                        : 'bg-alora-success'
                  }`}
                />
                <OverflowMarqueeText
                  text={
                    cloudStatus === 'saving'
                      ? 'Menyimpan perubahan ke server...'
                      : cloudStatus === 'booting'
                        ? 'Menghubungkan ke server data pabrik...'
                        : `Data Server Tersambung • Versi #${cloudVersion}`
                  }
                />
              </span>
              <FooterGuideButton onClick={() => setGuideOpen(true)} />
            </div>
          </footer>
        ) : (
          <footer
            aria-label="Informasi Aplikasi Alora Garment"
            data-testid="app-status-footer"
            className="alora-bottom-bar-clearance no-print mt-auto w-full border-t border-alora-border bg-alora-linen py-2 lg:hidden"
          >
            <div className="alora-shell-container flex items-center justify-between gap-2 text-xs font-medium text-[#334155]">
              <OverflowMarqueeText text={`${companySettings.companyName} SIM`} className="min-w-0 flex-1" />
              <FooterGuideButton onClick={() => setGuideOpen(true)} />
            </div>
          </footer>
        )
      )}
      <DevFloatingPanel onOpenGuide={() => setGuideOpen(true)} />
    </div>
  );
};

export default AppShell;
