import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  MobilePullToRefresh,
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

describe('R14 Native Above-Top-Bar Pull-to-Refresh', () => {
  it('resolves all 5 visual lifecycle states accurately', () => {
    // 1. Idle (0px, hidden)
    expect(
      resolvePullRefreshVisualState({ pullPx: 0, isRefreshing: false, showRefreshHold: false }),
    ).toEqual({
      statusCopy: 'Tarik ke bawah untuk memuat ulang',
      isTrayVisible: false,
      trayHeightPx: 0,
      trayOpacity: 0,
    });

    // Negative pullPx also remains cleanly collapsed at 0px
    expect(
      resolvePullRefreshVisualState({ pullPx: -12, isRefreshing: false, showRefreshHold: false }),
    ).toEqual({
      statusCopy: 'Tarik ke bawah untuk memuat ulang',
      isTrayVisible: false,
      trayHeightPx: 0,
      trayOpacity: 0,
    });

    // 2. Partial pull (< 52px trigger threshold)
    expect(
      resolvePullRefreshVisualState({ pullPx: 18, isRefreshing: false, showRefreshHold: false }),
    ).toEqual({
      statusCopy: 'Tarik ke bawah untuk memuat ulang',
      isTrayVisible: true,
      trayHeightPx: 18,
      trayOpacity: 0.75,
    });

    // Partial pull near threshold still shows Tarik copy and full opacity
    expect(
      resolvePullRefreshVisualState({ pullPx: 51, isRefreshing: false, showRefreshHold: false }),
    ).toEqual({
      statusCopy: 'Tarik ke bawah untuk memuat ulang',
      isTrayVisible: true,
      trayHeightPx: 51,
      trayOpacity: 1,
    });

    // 3. Threshold pull (>= 52px trigger threshold, clamped to 72px max)
    expect(
      resolvePullRefreshVisualState({ pullPx: 52, isRefreshing: false, showRefreshHold: false }),
    ).toEqual({
      statusCopy: 'Lepaskan untuk memuat ulang data',
      isTrayVisible: true,
      trayHeightPx: 52,
      trayOpacity: 1,
    });
    expect(
      resolvePullRefreshVisualState({ pullPx: 96, isRefreshing: false, showRefreshHold: false }),
    ).toEqual({
      statusCopy: 'Lepaskan untuk memuat ulang data',
      isTrayVisible: true,
      trayHeightPx: 72,
      trayOpacity: 1,
    });

    // 4. Release hold (46px fixed hold while splash screen fades in)
    expect(
      resolvePullRefreshVisualState({ pullPx: 0, isRefreshing: true, showRefreshHold: true }),
    ).toEqual({
      statusCopy: 'Memuat ulang data...',
      isTrayVisible: true,
      trayHeightPx: 46,
      trayOpacity: 1,
    });

    // 5. Post-hold splash collapse (0px hidden before FLIP exit measures emblem)
    expect(
      resolvePullRefreshVisualState({ pullPx: 0, isRefreshing: true, showRefreshHold: false }),
    ).toEqual({
      statusCopy: 'Memuat ulang data...',
      isTrayVisible: false,
      trayHeightPx: 0,
      trayOpacity: 0,
    });
  });

  it('renders hidden 0px tray at rest with zero permanent refresh button and navy overscroll curtain', () => {
    const html = renderToStaticMarkup(React.createElement(MobilePullToRefresh));

    expect(html).toContain('data-testid="mobile-pull-refresh-tray"');
    expect(html).toContain('data-pull-active="false"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('height:0px');
    expect(html).toContain('opacity:0');
    expect(html).toContain('pointer-events-none');
    expect(html).toContain('overflow-hidden');
    expect(html).toContain('bottom-full h-[100vh] bg-alora-navy');
    expect(html).toContain('data-testid="mobile-pull-refresh-hint"');
    expect(html).toContain('Tarik ke bawah untuk memuat ulang');

    // Zero permanent strip button or alert banner at rest
    expect(html).not.toContain('<button');
    expect(html).not.toContain('data-testid="pull-refresh-poor-network"');
    expect(html).not.toContain('border-b border-alora-gold/25');
  });

  it('paints MobilePullToRefresh root at z-[31] strictly above TopNavHeader z-30 bottom-full overscroll curtain', async () => {
    const html = renderToStaticMarkup(React.createElement(MobilePullToRefresh));
    const rootMatch = html.match(/^<div class="([^"]+)">/);
    expect(rootMatch).not.toBeNull();

    const rootClasses = (rootMatch?.[1] ?? '').split(/\s+/);
    expect(rootClasses).toContain('relative');
    expect(rootClasses).toContain('z-[31]');
    expect(rootClasses).toContain('md:hidden');

    // Regression guard: ensure z-[31] remains strictly above TopNavHeader's z-30 stacking context
    // (which contains a bottom-full h-[100vh] navy overscroll curtain) and below FeedbackBanner (z-40) / modals (z-50)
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

  it('preserves offline/slow-network handling, splash replay, hold collapse timer, and iOS overscroll listeners', async () => {
    const fs = await importNode<NodeFs>('node:fs');
    const path = await importNode<NodePath>('node:path');
    const url = await importNode<NodeUrl>('node:url');
    const rootDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');
    const src = fs.readFileSync(path.join(rootDir, 'src/components/shared/MobilePullToRefresh.tsx'), 'utf8');

    expect(src).toContain('data-testid="pull-refresh-poor-network"');
    expect(src).toContain('navigator.onLine === false');
    expect(src).toContain('SLOW_NETWORK_MESSAGE');
    expect(src).toContain('OFFLINE_MESSAGE');
    expect(src).toContain('Tutup peringatan koneksi lemah');
    expect(src).toContain('replaySplashScreen');
    expect(src).toContain('REFRESH_HOLD_MS = 220');
    expect(src).toContain('PULL_DEADZONE_PX = 6');
    expect(src).toContain('TRIGGER_PULL_PX = 52');
    expect(src).toContain('MAX_PULL_PX = 72');
    expect(src).toContain("window.addEventListener('scroll', handleScroll, { passive: true })");
  });
});
