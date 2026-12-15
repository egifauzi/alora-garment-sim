import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, WifiOff, X } from 'lucide-react';
import { useOptionalAloraStore } from '../../store/useAloraStore';

type NavigatorWithConnection = Navigator & { connection?: { effectiveType?: string } };
type TimerHandle = ReturnType<typeof globalThis.setTimeout>;

const PULL_DEADZONE_PX = 6;
const TRIGGER_PULL_PX = 56;
const MAX_PULL_PX = 168;
const REFRESH_HOLD_MS = 220;
const SLOW_NETWORK_THRESHOLD_MS = 2200;
const DESKTOP_BREAKPOINT_PX = 768;

const OFFLINE_MESSAGE =
  'Koneksi internet sedang terputus atau lemah. Tidak dapat memuat ulang data terbaru dari server; periksa sinyal Anda lalu coba lagi.';
const SLOW_NETWORK_MESSAGE =
  'Koneksi internet terdeteksi lambat atau tidak stabil saat memuat ulang data dari server. Periksa sinyal Anda lalu coba lagi jika data belum diperbarui.';

export interface PullRefreshVisualState {
  statusCopy: string;
  isTrayVisible: boolean;
  trayHeightPx: number;
  trayOpacity: number;
  contentOpacity: number;
  contentOffsetY: number;
}

export function computeDampedPullPx(rawDeltaPx: number): number {
  if (rawDeltaPx <= PULL_DEADZONE_PX) return 0;
  const eff = rawDeltaPx - PULL_DEADZONE_PX;
  const damped = eff <= 80 ? eff * 0.65 : 52 + (eff - 80) * 0.42;
  return Math.min(MAX_PULL_PX, Math.round(damped));
}

export function resolvePullRefreshVisualState({
  pullPx, isRefreshing, showRefreshHold, overscrollTopPx = 0,
}: { pullPx: number; isRefreshing: boolean; showRefreshHold: boolean; overscrollTopPx?: number }): PullRefreshVisualState {
  if (showRefreshHold) {
    return { statusCopy: 'Memuat ulang data...', isTrayVisible: true, trayHeightPx: 52, trayOpacity: 1, contentOpacity: 1, contentOffsetY: 0 };
  }
  if (pullPx <= 0) {
    const statusCopy = isRefreshing ? 'Memuat ulang data...' : 'Tarik ke bawah untuk memuat ulang';
    return { statusCopy, isTrayVisible: false, trayHeightPx: 0, trayOpacity: 0, contentOpacity: 0, contentOffsetY: 0 };
  }
  const statusCopy = isRefreshing
    ? 'Memuat ulang data...'
    : pullPx >= TRIGGER_PULL_PX
      ? 'Lepaskan untuk memuat ulang data'
      : 'Tarik ke bawah untuk memuat ulang';
  return {
    statusCopy,
    isTrayVisible: true,
    trayHeightPx: Math.min(MAX_PULL_PX, pullPx),
    trayOpacity: 1,
    contentOpacity: Math.min(1, Number((pullPx / 22).toFixed(2))),
    contentOffsetY: overscrollTopPx > 0 ? -Math.round(overscrollTopPx * 0.5) : 0,
  };
}

export function syncPullNavyDocumentFlag(active: boolean): void {
  if (typeof document === 'undefined') return;
  if (active) document.documentElement.setAttribute('data-alora-pull-navy', 'true');
  else document.documentElement.removeAttribute('data-alora-pull-navy');
}

function isConnectionSlow(): boolean {
  if (typeof navigator === 'undefined') return false;
  const effectiveType = (navigator as NavigatorWithConnection).connection?.effectiveType;
  return effectiveType === 'slow-2g' || effectiveType === '2g';
}

function hasOpenModalDialog(): boolean {
  return typeof document !== 'undefined' && Boolean(document.querySelector('[role="dialog"]'));
}

function clearTimerRef(ref: React.MutableRefObject<TimerHandle | null>): void {
  if (ref.current !== null) {
    globalThis.clearTimeout(ref.current);
    ref.current = null;
  }
}

export const MobilePullToRefresh: React.FC = () => {
  const store = useOptionalAloraStore();
  const [pullPx, setPullPx] = useState(0);
  const [overscrollTopPx, setOverscrollTopPx] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showRefreshHold, setShowRefreshHold] = useState(false);
  const [networkAlert, setNetworkAlert] = useState<string | null>(null);

  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const pullPxRef = useRef<number>(0);
  const overscrollTopRef = useRef<number>(0);
  const refreshingRef = useRef<boolean>(false);
  const showRefreshHoldRef = useRef<boolean>(false);
  const slowTimerRef = useRef<TimerHandle | null>(null);
  const holdTimerRef = useRef<TimerHandle | null>(null);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimerRef(slowTimerRef);
      clearTimerRef(holdTimerRef);
      syncPullNavyDocumentFlag(false);
    };
  }, []);

  const triggerRefresh = useCallback(async () => {
    if (refreshingRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setNetworkAlert(OFFLINE_MESSAGE);
      syncPullNavyDocumentFlag(false);
      return;
    }

    refreshingRef.current = true;
    showRefreshHoldRef.current = true;
    syncPullNavyDocumentFlag(true);
    setIsRefreshing(true);
    setShowRefreshHold(true);
    clearTimerRef(holdTimerRef);
    holdTimerRef.current = globalThis.setTimeout(() => {
      holdTimerRef.current = null;
      showRefreshHoldRef.current = false;
      if (mountedRef.current) setShowRefreshHold(false);
      if (pullPxRef.current === 0 && (typeof window === 'undefined' || window.scrollY >= 0)) syncPullNavyDocumentFlag(false);
    }, REFRESH_HOLD_MS);
    setNetworkAlert(isConnectionSlow() ? SLOW_NETWORK_MESSAGE : null);

    clearTimerRef(slowTimerRef);
    slowTimerRef.current = globalThis.setTimeout(() => {
      if (mountedRef.current) setNetworkAlert(SLOW_NETWORK_MESSAGE);
    }, SLOW_NETWORK_THRESHOLD_MS);

    try {
      store?.replaySplashScreen();
      if (store?.isCloudLedgerActive) {
        const ok = await store.reloadCloudLedger();
        if (!ok && mountedRef.current) setNetworkAlert(OFFLINE_MESSAGE);
      }
    } catch {
      if (mountedRef.current) setNetworkAlert(OFFLINE_MESSAGE);
    } finally {
      clearTimerRef(slowTimerRef);
      refreshingRef.current = false;
      if (mountedRef.current) setIsRefreshing(false);
    }
  }, [store]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const updatePull = (next: number) => {
      if (pullPxRef.current !== next) {
        pullPxRef.current = next;
        setPullPx(next);
      }
    };
    const clearOrigin = () => { startYRef.current = null; startXRef.current = null; };
    const isDesktopViewport = () => window.innerWidth >= DESKTOP_BREAKPOINT_PX;
    const abortActivePull = () => {
      clearOrigin();
      updatePull(0);
      if (!refreshingRef.current && !showRefreshHoldRef.current) syncPullNavyDocumentFlag(false);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (isDesktopViewport()) {
        if (startYRef.current !== null || pullPxRef.current > 0) abortActivePull();
        return;
      }
      if (e.touches.length > 1) {
        abortActivePull();
        return;
      }
      if (refreshingRef.current || e.touches.length !== 1) return;
      if (window.scrollY <= 0 && !hasOpenModalDialog()) {
        startYRef.current = e.touches[0].clientY;
        startXRef.current = e.touches[0].clientX;
      } else clearOrigin();
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (isDesktopViewport()) {
        if (startYRef.current !== null || pullPxRef.current > 0) abortActivePull();
        return;
      }
      if (e.touches.length > 1) {
        abortActivePull();
        return;
      }
      if (startYRef.current === null || refreshingRef.current || e.touches.length !== 1) return;
      if (window.scrollY > 0 || hasOpenModalDialog()) {
        clearOrigin();
        updatePull(0);
        return syncPullNavyDocumentFlag(false);
      }
      const deltaY = e.touches[0].clientY - startYRef.current;
      const deltaX = e.touches[0].clientX - (startXRef.current ?? e.touches[0].clientX);
      if (pullPxRef.current === 0 && Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 4) {
        clearOrigin();
        return syncPullNavyDocumentFlag(false);
      }
      const damped = computeDampedPullPx(deltaY);
      if (damped <= 0) {
        updatePull(0);
        if (window.scrollY >= 0 && !showRefreshHoldRef.current) syncPullNavyDocumentFlag(false);
        return;
      }
      syncPullNavyDocumentFlag(true);
      if (e.cancelable) e.preventDefault();
      updatePull(damped);
    };

    const handleScroll = () => {
      if (isDesktopViewport()) {
        if (overscrollTopRef.current !== 0) {
          overscrollTopRef.current = 0;
          setOverscrollTopPx(0);
        }
        if (startYRef.current !== null || pullPxRef.current > 0) abortActivePull();
        return;
      }
      const nextOverscroll = window.scrollY < 0 ? Math.round(-window.scrollY) : 0;
      if (overscrollTopRef.current !== nextOverscroll) {
        overscrollTopRef.current = nextOverscroll;
        setOverscrollTopPx(nextOverscroll);
      }
      if (window.scrollY < 0) syncPullNavyDocumentFlag(true);
      else if (pullPxRef.current === 0 && !showRefreshHoldRef.current) syncPullNavyDocumentFlag(false);
      if (startYRef.current !== null && !refreshingRef.current && !hasOpenModalDialog() && window.scrollY < -PULL_DEADZONE_PX) {
        const overscrollDamped = computeDampedPullPx(-window.scrollY);
        if (overscrollDamped > pullPxRef.current) updatePull(overscrollDamped);
      }
    };

    const handleTouchEnd = () => {
      if (isDesktopViewport()) {
        if (startYRef.current !== null || pullPxRef.current > 0) abortActivePull();
        return;
      }
      if (startYRef.current === null) return;
      const reachedThreshold = pullPxRef.current >= TRIGGER_PULL_PX;
      clearOrigin();
      updatePull(0);
      if (reachedThreshold) void triggerRefresh();
      else if (!refreshingRef.current && !showRefreshHoldRef.current && window.scrollY >= 0) syncPullNavyDocumentFlag(false);
    };

    const handleTouchCancel = () => {
      abortActivePull();
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchCancel, { passive: true });
    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, [triggerRefresh]);

  const visual = resolvePullRefreshVisualState({ pullPx, isRefreshing, showRefreshHold, overscrollTopPx });
  const spinning = isRefreshing || showRefreshHold;
  const trayClasses = [
    'overflow-hidden bg-alora-navy text-[#E6DEC8]',
    visual.isTrayVisible ? 'border-b border-alora-gold/25' : 'pointer-events-none',
    pullPx > 0 ? '' : 'transition-[height,opacity] duration-150 ease-out',
  ].filter(Boolean).join(' ');
  const trayStyle: React.CSSProperties = visual.isTrayVisible
    ? { height: `calc(${visual.trayHeightPx}px + env(safe-area-inset-top, 0px))`, paddingTop: 'env(safe-area-inset-top, 0px)', opacity: 1 }
    : { height: '0px', opacity: 0 };

  return (
    <div className="no-print relative z-[31] md:hidden" data-pull-root-active={visual.isTrayVisible ? 'true' : 'false'}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-full h-[100vh] bg-alora-navy" />
      <div data-testid="mobile-pull-refresh-tray" data-pull-active={visual.isTrayVisible ? 'true' : 'false'} aria-hidden={!visual.isTrayVisible} className={trayClasses} style={trayStyle}>
        <div className="alora-shell-container flex h-full items-center justify-center gap-2" style={{ opacity: visual.contentOpacity, transform: visual.contentOffsetY !== 0 ? `translate3d(0, ${visual.contentOffsetY}px, 0)` : undefined }}>
          <RefreshCw className={`alora-pull-refresh-icon h-3.5 w-3.5 shrink-0 text-alora-gold-light ${spinning ? 'animate-spin' : ''}`} style={pullPx > 0 && !spinning ? { transform: `rotate(${Math.min(180, pullPx * 3)}deg)` } : undefined} aria-hidden="true" />
          <span data-testid="mobile-pull-refresh-hint" className="text-xs font-medium tracking-wide text-[#E6DEC8]">{visual.statusCopy}</span>
        </div>
      </div>

      {networkAlert ? (
        <div role="alert" aria-live="assertive" data-testid="pull-refresh-poor-network" className="border-b border-alora-danger-border bg-alora-danger-soft px-3 py-2.5 text-xs text-alora-danger-ink">
          <div className="mx-auto flex max-w-7xl items-start justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
              <p className="leading-relaxed font-medium">{networkAlert}</p>
            </div>
            <button type="button" onClick={() => setNetworkAlert(null)} aria-label="Tutup peringatan koneksi lemah" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-alora-danger-ink hover:bg-alora-danger-badge">
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
