import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, WifiOff, X } from 'lucide-react';
import { useOptionalAloraStore } from '../../store/useAloraStore';

type NavigatorWithConnection = Navigator & { connection?: { effectiveType?: string } };

const MAX_PULL_PX = 72;
const TRIGGER_PULL_PX = 54;
const SLOW_NETWORK_THRESHOLD_MS = 2200;

const OFFLINE_MESSAGE =
  'Koneksi internet sedang terputus atau lemah. Tidak dapat memuat ulang data terbaru dari server; periksa sinyal Anda lalu coba lagi.';
const SLOW_NETWORK_MESSAGE =
  'Koneksi internet terdeteksi lambat atau tidak stabil saat memuat ulang data dari server. Periksa sinyal Anda lalu coba lagi jika data belum diperbarui.';

function isConnectionSlow(): boolean {
  if (typeof navigator === 'undefined') return false;
  const effectiveType = (navigator as NavigatorWithConnection).connection?.effectiveType;
  return effectiveType === 'slow-2g' || effectiveType === '2g';
}

function hasOpenModalDialog(): boolean {
  return typeof document !== 'undefined' && Boolean(document.querySelector('[role="dialog"]'));
}

export const MobilePullToRefresh: React.FC = () => {
  const store = useOptionalAloraStore();
  const [pullPx, setPullPx] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [networkAlert, setNetworkAlert] = useState<string | null>(null);

  const startYRef = useRef<number | null>(null);
  const pullPxRef = useRef<number>(0);
  const refreshingRef = useRef<boolean>(false);
  const slowTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const mountedRef = useRef<boolean>(true);

  const clearSlowTimer = useCallback(() => {
    if (slowTimerRef.current !== null) {
      globalThis.clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearSlowTimer();
    };
  }, [clearSlowTimer]);

  const triggerRefresh = useCallback(async () => {
    if (refreshingRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setNetworkAlert(OFFLINE_MESSAGE);
      return;
    }

    refreshingRef.current = true;
    setIsRefreshing(true);
    setNetworkAlert(isConnectionSlow() ? SLOW_NETWORK_MESSAGE : null);

    clearSlowTimer();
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
      clearSlowTimer();
      refreshingRef.current = false;
      if (mountedRef.current) setIsRefreshing(false);
    }
  }, [clearSlowTimer, store]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const handleTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current || e.touches.length !== 1) return;
      startYRef.current = window.scrollY <= 0 && !hasOpenModalDialog() ? e.touches[0].clientY : null;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (startYRef.current === null || refreshingRef.current || e.touches.length !== 1) return;
      if (window.scrollY > 0 || hasOpenModalDialog()) {
        startYRef.current = null;
        pullPxRef.current = 0;
        setPullPx(0);
        return;
      }
      const deltaY = e.touches[0].clientY - startYRef.current;
      if (deltaY <= 0) {
        if (pullPxRef.current !== 0) {
          pullPxRef.current = 0;
          setPullPx(0);
        }
        return;
      }
      const damped = Math.min(MAX_PULL_PX, Math.round(deltaY * 0.55));
      pullPxRef.current = damped;
      setPullPx(damped);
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
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [triggerRefresh]);

  const statusCopy = isRefreshing
    ? 'Memuat ulang data...'
    : pullPx >= TRIGGER_PULL_PX
      ? 'Lepaskan untuk memuat ulang data'
      : 'Tarik ke bawah untuk memuat ulang';

  return (
    <div className="no-print md:hidden">
      <div
        className="border-b border-alora-gold/20 bg-alora-navy text-[#E6DEC8] transition-[padding] duration-150"
        style={pullPx > 0 ? { paddingTop: `${Math.round(pullPx * 0.45)}px`, paddingBottom: `${Math.round(pullPx * 0.25)}px` } : undefined}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-1">
          <span data-testid="mobile-pull-refresh-hint" className="text-xs font-medium tracking-wide text-[#E6DEC8]">
            {statusCopy}
          </span>
          <button
            type="button"
            onClick={() => void triggerRefresh()}
            disabled={isRefreshing}
            aria-label="Muat ulang data dan layar pembuka"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-alora-gold/30 bg-white/5 text-alora-gold-light transition-colors hover:bg-white/10 disabled:opacity-60"
          >
            <RefreshCw
              className={`alora-pull-refresh-icon h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              style={pullPx > 0 && !isRefreshing ? { transform: `rotate(${Math.min(180, pullPx * 3)}deg)` } : undefined}
              aria-hidden="true"
            />
          </button>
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
            <button
              type="button"
              onClick={() => setNetworkAlert(null)}
              aria-label="Tutup peringatan koneksi lemah"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-alora-danger-ink hover:bg-alora-danger-badge"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
