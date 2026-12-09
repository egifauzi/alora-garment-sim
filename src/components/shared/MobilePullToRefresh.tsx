import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, WifiOff, X } from 'lucide-react';
import { useOptionalAloraStore } from '../../store/useAloraStore';

type NavigatorWithConnection = Navigator & { connection?: { effectiveType?: string } };
type TimerHandle = ReturnType<typeof globalThis.setTimeout>;

const PULL_DEADZONE_PX = 6;
const MAX_PULL_PX = 72;
const TRIGGER_PULL_PX = 52;
const REFRESH_HOLD_MS = 220;
const SLOW_NETWORK_THRESHOLD_MS = 2200;

const OFFLINE_MESSAGE =
  'Koneksi internet sedang terputus atau lemah. Tidak dapat memuat ulang data terbaru dari server; periksa sinyal Anda lalu coba lagi.';
const SLOW_NETWORK_MESSAGE =
  'Koneksi internet terdeteksi lambat atau tidak stabil saat memuat ulang data dari server. Periksa sinyal Anda lalu coba lagi jika data belum diperbarui.';

export interface PullRefreshVisualState {
  statusCopy: string;
  isTrayVisible: boolean;
  trayHeightPx: number;
  trayOpacity: number;
}

export function resolvePullRefreshVisualState({
  pullPx, isRefreshing, showRefreshHold,
}: { pullPx: number; isRefreshing: boolean; showRefreshHold: boolean }): PullRefreshVisualState {
  if (showRefreshHold) {
    return { statusCopy: 'Memuat ulang data...', isTrayVisible: true, trayHeightPx: 46, trayOpacity: 1 };
  }
  if (pullPx <= 0) {
    const statusCopy = isRefreshing ? 'Memuat ulang data...' : 'Tarik ke bawah untuk memuat ulang';
    return { statusCopy, isTrayVisible: false, trayHeightPx: 0, trayOpacity: 0 };
  }
  const statusCopy = isRefreshing
    ? 'Memuat ulang data...'
    : pullPx >= TRIGGER_PULL_PX
      ? 'Lepaskan untuk memuat ulang data'
      : 'Tarik ke bawah untuk memuat ulang';
  return {
    statusCopy, isTrayVisible: true,
    trayHeightPx: Math.min(MAX_PULL_PX, pullPx),
    trayOpacity: Math.min(1, Number((pullPx / 24).toFixed(2))),
  };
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
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showRefreshHold, setShowRefreshHold] = useState(false);
  const [networkAlert, setNetworkAlert] = useState<string | null>(null);

  const startYRef = useRef<number | null>(null);
  const pullPxRef = useRef<number>(0);
  const refreshingRef = useRef<boolean>(false);
  const slowTimerRef = useRef<TimerHandle | null>(null);
  const holdTimerRef = useRef<TimerHandle | null>(null);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; clearTimerRef(slowTimerRef); clearTimerRef(holdTimerRef); };
  }, []);

  const triggerRefresh = useCallback(async () => {
    if (refreshingRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setNetworkAlert(OFFLINE_MESSAGE);
      return;
    }

    refreshingRef.current = true;
    setIsRefreshing(true);
    setShowRefreshHold(true);
    clearTimerRef(holdTimerRef);
    holdTimerRef.current = globalThis.setTimeout(() => {
      holdTimerRef.current = null;
      if (mountedRef.current) setShowRefreshHold(false);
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

    const handleTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current || e.touches.length !== 1) return;
      startYRef.current = window.scrollY <= 0 && !hasOpenModalDialog() ? e.touches[0].clientY : null;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (startYRef.current === null || refreshingRef.current || e.touches.length !== 1) return;
      if (window.scrollY > 0 || hasOpenModalDialog()) {
        startYRef.current = null;
        return updatePull(0);
      }
      const deltaY = e.touches[0].clientY - startYRef.current;
      if (deltaY <= PULL_DEADZONE_PX) return updatePull(0);
      updatePull(Math.min(MAX_PULL_PX, Math.round((deltaY - PULL_DEADZONE_PX) * 0.58)));
    };

    const handleScroll = () => {
      if (startYRef.current === null || refreshingRef.current || hasOpenModalDialog()) return;
      if (window.scrollY < -PULL_DEADZONE_PX) {
        const overscrollDamped = Math.min(MAX_PULL_PX, Math.round((-window.scrollY - PULL_DEADZONE_PX) * 0.85));
        if (overscrollDamped > pullPxRef.current) updatePull(overscrollDamped);
      }
    };

    const handleTouchEnd = () => {
      if (startYRef.current === null) return;
      const reachedThreshold = pullPxRef.current >= TRIGGER_PULL_PX;
      startYRef.current = null;
      pullPxRef.current = 0;
      setPullPx(0);
      if (reachedThreshold) void triggerRefresh();
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [triggerRefresh]);

  const visual = resolvePullRefreshVisualState({ pullPx, isRefreshing, showRefreshHold });
  const spinning = isRefreshing || showRefreshHold;
  const trayClasses = [
    'overflow-hidden bg-alora-navy text-[#E6DEC8]',
    visual.isTrayVisible ? 'border-b border-alora-gold/25' : 'pointer-events-none',
    pullPx > 0 ? '' : 'transition-[height,opacity] duration-150 ease-out',
  ].filter(Boolean).join(' ');

  return (
    <div className="no-print relative z-[31] md:hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-full h-[100vh] bg-alora-navy" />
      <div
        data-testid="mobile-pull-refresh-tray"
        data-pull-active={visual.isTrayVisible ? 'true' : 'false'}
        aria-hidden={!visual.isTrayVisible}
        className={trayClasses}
        style={{ height: `${visual.trayHeightPx}px`, opacity: visual.trayOpacity }}
      >
        <div className="mx-auto flex h-full max-w-7xl items-center justify-center gap-2 px-3">
          <RefreshCw
            className={`alora-pull-refresh-icon h-3.5 w-3.5 shrink-0 text-alora-gold-light ${spinning ? 'animate-spin' : ''}`}
            style={pullPx > 0 && !spinning ? { transform: `rotate(${Math.min(180, pullPx * 3)}deg)` } : undefined}
            aria-hidden="true"
          />
          <span data-testid="mobile-pull-refresh-hint" className="text-xs font-medium tracking-wide text-[#E6DEC8]">
            {visual.statusCopy}
          </span>
        </div>
      </div>

      {networkAlert ? (
        <div
          role="alert"
          aria-live="assertive"
          data-testid="pull-refresh-poor-network"
          className="border-b border-alora-danger-border bg-alora-danger-soft px-3 py-2.5 text-xs text-alora-danger-ink"
        >
          <div className="mx-auto flex max-w-7xl items-start justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
              <p className="leading-relaxed font-medium">{networkAlert}</p>
            </div>
            <button type="button" onClick={() => setNetworkAlert(null)} aria-label="Tutup peringatan koneksi lemah" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-alora-danger-ink hover:bg-alora-danger-badge">
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
