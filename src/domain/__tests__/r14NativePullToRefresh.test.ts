import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  MobilePullToRefresh,
  computeDampedPullPx,
  resolvePullRefreshVisualState,
} from '../../components/shared/MobilePullToRefresh';

interface NodeFs {
  readFileSync(p: string, enc: 'utf8'): string;
}
interface NodePath {
  dirname(p: string): string;
  join(...parts: string[]): string;
  resolve(...parts: string[]): string;
}
interface NodeUrl {
  fileURLToPath(u: string): string;
}

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

describe('R14/R15 Native Above-Top-Bar Pull-to-Refresh (Solid Deep Navy & Midpoint Centering)', () => {
  it('applies deadzone, two-stage progressive rubber-band damping, and 168px max clamp', () => {
    expect(computeDampedPullPx(-10)).toBe(0);
    expect(computeDampedPullPx(0)).toBe(0);
    expect(computeDampedPullPx(6)).toBe(0);

    // Stage 1: eff <= 80 -> Math.round(eff * 0.65)
    expect(computeDampedPullPx(26)).toBe(13);
    expect(computeDampedPullPx(86)).toBe(52);

    // Stage 2: eff > 80 -> Math.round(52 + (eff - 80) * 0.42), reaches TRIGGER_PULL_PX (56) at delta 96
    expect(computeDampedPullPx(96)).toBe(56);
    expect(computeDampedPullPx(206)).toBe(102);

    // Clamped to MAX_PULL_PX = 168
    expect(computeDampedPullPx(600)).toBe(168);
  });

  it('resolves all visual lifecycle states with 100% solid navy trayOpacity, smooth contentOpacity, and overscroll compensation', () => {
    // 1. Idle (0px & negative pullPx, hidden)
    expect(
      resolvePullRefreshVisualState({ pullPx: 0, isRefreshing: false, showRefreshHold: false }),
    ).toEqual({
      statusCopy: 'Tarik ke bawah untuk memuat ulang',
      isTrayVisible: false,
      trayHeightPx: 0,
      trayOpacity: 0,
      contentOpacity: 0,
      contentOffsetY: 0,
    });
    expect(
      resolvePullRefreshVisualState({ pullPx: -12, isRefreshing: false, showRefreshHold: false }),
    ).toEqual({
      statusCopy: 'Tarik ke bawah untuk memuat ulang',
      isTrayVisible: false,
      trayHeightPx: 0,
      trayOpacity: 0,
      contentOpacity: 0,
      contentOffsetY: 0,
    });

    // 2. Partial pull (< 56px trigger): trayOpacity MUST be 1 from pixel 1; only inner contentOpacity fades in
    expect(
      resolvePullRefreshVisualState({ pullPx: 11, isRefreshing: false, showRefreshHold: false }),
    ).toEqual({
      statusCopy: 'Tarik ke bawah untuk memuat ulang',
      isTrayVisible: true,
      trayHeightPx: 11,
      trayOpacity: 1,
      contentOpacity: 0.5,
      contentOffsetY: 0,
    });
    expect(
      resolvePullRefreshVisualState({ pullPx: 55, isRefreshing: false, showRefreshHold: false, overscrollTopPx: 24 }),
    ).toEqual({
      statusCopy: 'Tarik ke bawah untuk memuat ulang',
      isTrayVisible: true,
      trayHeightPx: 55,
      trayOpacity: 1,
      contentOpacity: 1,
      contentOffsetY: -12,
    });

    // 3. Threshold pull (>= 56px trigger, clamped to 168px max) with negative-scroll midpoint offset
    expect(
      resolvePullRefreshVisualState({ pullPx: 56, isRefreshing: false, showRefreshHold: false, overscrollTopPx: 15 }),
    ).toEqual({
      statusCopy: 'Lepaskan untuk memuat ulang data',
      isTrayVisible: true,
      trayHeightPx: 56,
      trayOpacity: 1,
      contentOpacity: 1,
      contentOffsetY: -8,
    });
    expect(
      resolvePullRefreshVisualState({ pullPx: 220, isRefreshing: false, showRefreshHold: false }),
    ).toEqual({
      statusCopy: 'Lepaskan untuk memuat ulang data',
      isTrayVisible: true,
      trayHeightPx: 168,
      trayOpacity: 1,
      contentOpacity: 1,
      contentOffsetY: 0,
    });

    // 4. Release hold (52px fixed solid navy hold while splash screen fades in)
    expect(
      resolvePullRefreshVisualState({ pullPx: 0, isRefreshing: true, showRefreshHold: true, overscrollTopPx: 20 }),
    ).toEqual({
      statusCopy: 'Memuat ulang data...',
      isTrayVisible: true,
      trayHeightPx: 52,
      trayOpacity: 1,
      contentOpacity: 1,
      contentOffsetY: 0,
    });

    // 5. Post-hold splash collapse (0px hidden before FLIP exit measures emblem)
    expect(
      resolvePullRefreshVisualState({ pullPx: 0, isRefreshing: true, showRefreshHold: false }),
    ).toEqual({
      statusCopy: 'Memuat ulang data...',
      isTrayVisible: false,
      trayHeightPx: 0,
      trayOpacity: 0,
      contentOpacity: 0,
      contentOffsetY: 0,
    });
  });

  it('renders hidden 0px tray at rest with zero permanent refresh button and navy overscroll curtain', () => {
    const html = renderToStaticMarkup(React.createElement(MobilePullToRefresh));

    expect(html).toContain('data-pull-root-active="false"');
    expect(html).toContain('data-testid="mobile-pull-refresh-tray"');
    expect(html).toContain('data-pull-active="false"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('height:0px');
    expect(html).toContain('opacity:0');
    expect(html).toContain('pointer-events-none');
    expect(html).toContain('overflow-hidden');
    expect(html).toContain('bottom-full h-[100vh] bg-alora-navy');
    expect(html).toContain('alora-shell-container flex h-full items-center justify-center gap-2');
    expect(html).toContain('data-testid="mobile-pull-refresh-hint"');
    expect(html).toContain('Tarik ke bawah untuk memuat ulang');

    // Zero permanent strip button or alert banner at rest
    expect(html).not.toContain('<button');
    expect(html).not.toContain('data-testid="pull-refresh-poor-network"');
    expect(html).not.toContain('border-b border-alora-gold/25');
  });

  it('paints MobilePullToRefresh root at z-[31] strictly above TopNavHeader z-30 bottom-full overscroll curtain', async () => {
    const html = renderToStaticMarkup(React.createElement(MobilePullToRefresh));
    const rootTagMatch = html.match(/^<div\b([^>]*)>/);
    expect(rootTagMatch).not.toBeNull();
    const rootAttrs = rootTagMatch?.[1] ?? '';
    expect(rootAttrs).toContain('data-pull-root-active="false"');

    const rootClasses = (rootAttrs.match(/class="([^"]+)"/)?.[1] ?? '').split(/\s+/);
    expect(rootClasses).toContain('relative');
    expect(rootClasses).toContain('z-[31]');
    expect(rootClasses).toContain('md:hidden');

    const fs = await importNode<NodeFs>('node:fs');
    const path = await importNode<NodePath>('node:path');
    const url = await importNode<NodeUrl>('node:url');
    const rootDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');
    const headerSrc = fs.readFileSync(path.join(rootDir, 'src/features/auth/TopNavHeader.tsx'), 'utf8');
    const headerZMatch = headerSrc.match(/<header[^>]*\bz-(\d+)\b/);
    expect(headerZMatch).not.toBeNull();
    const headerZ = Number(headerZMatch?.[1]);
    expect(31).toBeGreaterThan(headerZ);
    expect(31).toBeLessThan(40);
  });

  it('enforces non-passive downward preventDefault, data-alora-pull-navy sync, safe-area-inset-top, and network fallback', async () => {
    const fs = await importNode<NodeFs>('node:fs');
    const path = await importNode<NodePath>('node:path');
    const url = await importNode<NodeUrl>('node:url');
    const rootDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');
    const src = fs.readFileSync(path.join(rootDir, 'src/components/shared/MobilePullToRefresh.tsx'), 'utf8');
    const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');

    expect(src).toContain('PULL_DEADZONE_PX = 6');
    expect(src).toContain('TRIGGER_PULL_PX = 56');
    expect(src).toContain('MAX_PULL_PX = 168');
    expect(src).toContain('REFRESH_HOLD_MS = 220');
    expect(src).toContain('SLOW_NETWORK_THRESHOLD_MS = 2200');
    expect(src).toContain("window.addEventListener('touchmove', handleTouchMove, { passive: false })");
    expect(src).toContain('if (e.cancelable) e.preventDefault()');
    expect(src).toContain("setAttribute('data-alora-pull-navy', 'true')");
    expect(src).toContain("removeAttribute('data-alora-pull-navy')");
    expect(src).toContain("data-pull-root-active={visual.isTrayVisible ? 'true' : 'false'}");
    expect(css).toContain('[data-pull-root-active="true"] + .alora-vt-header .alora-topbar-safe-top');
    expect(css).not.toContain('html[data-alora-pull-navy="true"] .alora-topbar-safe-top');

    // REQ-02: deadzone (damped <= 0) must exit BEFORE syncPullNavyDocumentFlag(true) & e.preventDefault()
    const moveStart = src.indexOf('const handleTouchMove =');
    const moveEnd = src.indexOf('const handleScroll =', moveStart);
    const moveBody = src.slice(moveStart, moveEnd);
    const deadzoneIdx = moveBody.indexOf('if (damped <= 0)');
    const setNavyIdx = moveBody.indexOf('syncPullNavyDocumentFlag(true)');
    const preventIdx = moveBody.indexOf('if (e.cancelable) e.preventDefault()');
    expect(moveBody).toContain('const damped = computeDampedPullPx(deltaY);');
    expect(moveBody).toContain('if (window.scrollY >= 0 && !showRefreshHoldRef.current) syncPullNavyDocumentFlag(false);');
    expect(deadzoneIdx).toBeGreaterThan(-1);
    expect(setNavyIdx).toBeGreaterThan(deadzoneIdx);
    expect(preventIdx).toBeGreaterThan(deadzoneIdx);
    expect(src).toContain('env(safe-area-inset-top, 0px)');
    expect(src).toContain("window.addEventListener('scroll', handleScroll, { passive: true })");
    expect(src).toContain('data-testid="pull-refresh-poor-network"');
    expect(src).toContain('navigator.onLine === false');
    expect(src).toContain('SLOW_NETWORK_MESSAGE');
    expect(src).toContain('OFFLINE_MESSAGE');
    expect(src).toContain('Tutup peringatan koneksi lemah');
    expect(src).toContain('replaySplashScreen');
    expect(src).toContain('reloadCloudLedger');
    expect(src).not.toContain('font-mono');
    expect(src).not.toContain('font-extrabold');
    expect(src).not.toMatch(/text-\[\d+px\]/);
  });
});
