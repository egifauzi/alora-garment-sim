import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NavTabId } from '../../../types';
import { getLoadedModule, loadTabModule, preloadTabModules } from '../moduleRegistry';
import {
  cleanupModuleTransition,
  runModuleTransition,
  type TransitionMode,
} from '../moduleTransition';
import { PageTransitionStage } from '../PageTransitionStage';

interface NodeFsModule {
  readFileSync(filePath: string, encoding: 'utf8'): string;
}
interface NodePathModule {
  dirname(filePath: string): string;
  resolve(...segments: string[]): string;
}
interface NodeUrlModule {
  fileURLToPath(url: string): string;
}

async function importNodeBuiltin<T>(specifier: string): Promise<T> {
  return (await import(/* @vite-ignore */ specifier)) as T;
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createMockDoc(): {
  doc: Document;
  dataset: Record<string, string | undefined>;
  startViewTransitionSpy: ReturnType<typeof vi.fn>;
} {
  const dataset: Record<string, string | undefined> = {};
  const startViewTransitionSpy = vi.fn(() => {
    throw new Error('Root View Transitions must remain retired (Fix #10)');
  });
  const docLike = {
    documentElement: { dataset },
    startViewTransition: startViewTransitionSpy,
  };
  return { doc: docLike as unknown as Document, dataset, startViewTransitionSpy };
}

function createMockWindow(): { win: Window; scrollCalls: Array<unknown> } {
  const scrollCalls: Array<unknown> = [];
  const winLike = {
    scrollTo: (...args: unknown[]) => {
      scrollCalls.push(args.length === 1 ? args[0] : args);
    },
  };
  return { win: winLike as unknown as Window, scrollCalls };
}

afterEach(() => {
  cleanupModuleTransition(null);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('WS2 + R15 Fix #10 Live-DOM Stationary Header Module Transitions', () => {
  describe('1. Single-Driver Law (PageTransitionStage)', () => {
    it('omits .alora-page-enter when transitionMode is "none" or "vt"', () => {
      const noneHtml = renderToStaticMarkup(
        React.createElement(
          PageTransitionStage,
          { transitionKey: 'dashboard', transitionMode: 'none' },
          React.createElement('section', null, 'Dashboard')
        )
      );
      const vtHtml = renderToStaticMarkup(
        React.createElement(
          PageTransitionStage,
          { transitionKey: 'gudang_kain', transitionMode: 'vt' },
          React.createElement('section', null, 'Gudang Kain')
        )
      );

      expect(noneHtml).toContain('alora-page-stage');
      expect(noneHtml).not.toContain('alora-page-enter');
      expect(vtHtml).toContain('alora-page-stage');
      expect(vtHtml).not.toContain('alora-page-enter');
    });

    it('attaches .alora-page-enter strictly when transitionMode is "css"', () => {
      const cssHtml = renderToStaticMarkup(
        React.createElement(
          PageTransitionStage,
          { transitionKey: 'gudang_jadi', transitionMode: 'css' },
          React.createElement('section', null, 'Gudang Jadi')
        )
      );

      expect(cssHtml).toContain('alora-page-stage');
      expect(cssHtml).toContain('class="alora-page-enter"');
    });
  });

  describe('2. moduleRegistry Eager Cache & Preloading', () => {
    it('keeps DashboardPage eagerly available synchronously', () => {
      expect(getLoadedModule('dashboard')).not.toBeNull();
    });

    it('loads and caches lazy tab modules on demand', async () => {
      const mod1 = await loadTabModule('pengaturan');
      expect(typeof mod1).toBe('function');
      expect(getLoadedModule('pengaturan')).toBe(mod1);
      expect(await loadTabModule('pengaturan')).toBe(mod1);
    });

    it('schedules preload via 150ms fallback when requestIdleCallback is absent and supports cancel', () => {
      vi.useFakeTimers();
      const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
      const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
      const g = globalThis as { window?: unknown };
      const originalWindow = g.window;
      g.window = {
        setTimeout: globalThis.setTimeout.bind(globalThis),
        clearTimeout: globalThis.clearTimeout.bind(globalThis),
      };

      try {
        const cancel = preloadTabModules(['dashboard', 'aksesoris_sparepart']);
        expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 150);
        cancel();
        expect(clearTimeoutSpy).toHaveBeenCalled();
      } finally {
        if (originalWindow === undefined) delete g.window;
        else g.window = originalWindow;
      }
    });
  });

  describe('3. runModuleTransition (Live-DOM CSS Only, Preload Gate, navSeq, Instant Top Scroll)', () => {
    it('commits directly with "css", NEVER calls doc.startViewTransition, NEVER sets dataset.aloraVt, and scrolls instantly to top', async () => {
      let currentTab: NavTabId = 'dashboard';
      const commits: Array<{ tab: NavTabId; mode: TransitionMode }> = [];
      const { doc, dataset, startViewTransitionSpy } = createMockDoc();
      const { win, scrollCalls } = createMockWindow();

      await runModuleTransition({
        nextTab: 'gudang_kain',
        getCurrentTab: () => currentTab,
        commitTab: (tab, mode) => {
          currentTab = tab;
          commits.push({ tab, mode });
        },
        getLoaded: () => () => null,
        doc,
        win,
      });

      expect(startViewTransitionSpy).not.toHaveBeenCalled();
      expect(dataset.aloraVt).toBeUndefined();
      expect(commits).toEqual([{ tab: 'gudang_kain', mode: 'css' }]);
      expect(scrollCalls).toEqual([{ top: 0, left: 0, behavior: 'instant' }]);
    });

    it('preloads uncached modules before committing "css" and discards stale clicks via navSeq', async () => {
      let currentTab: NavTabId = 'dashboard';
      const commits: Array<{ tab: NavTabId; mode: TransitionMode }> = [];
      const slowA = createDeferred<void>();
      const fastB = createDeferred<void>();
      const { doc, dataset, startViewTransitionSpy } = createMockDoc();
      const { win, scrollCalls } = createMockWindow();

      const p1 = runModuleTransition({
        nextTab: 'gudang_kain',
        getCurrentTab: () => currentTab,
        commitTab: (tab, mode) => {
          currentTab = tab;
          commits.push({ tab, mode });
        },
        getLoaded: () => null,
        loadModule: () => slowA.promise,
        doc,
        win,
      });

      expect(commits).toEqual([]);

      const p2 = runModuleTransition({
        nextTab: 'gudang_jadi',
        getCurrentTab: () => currentTab,
        commitTab: (tab, mode) => {
          currentTab = tab;
          commits.push({ tab, mode });
        },
        getLoaded: () => null,
        loadModule: () => fastB.promise,
        doc,
        win,
      });

      fastB.resolve();
      await p2;
      expect(commits).toEqual([{ tab: 'gudang_jadi', mode: 'css' }]);

      slowA.resolve();
      await p1;
      expect(commits).toEqual([{ tab: 'gudang_jadi', mode: 'css' }]);
      expect(startViewTransitionSpy).not.toHaveBeenCalled();
      expect(dataset.aloraVt).toBeUndefined();
      expect(scrollCalls).toEqual([{ top: 0, left: 0, behavior: 'instant' }]);
    });

    it('skips no-op clicks on the active tab and handles failed module loads cleanly', async () => {
      let currentTab: NavTabId = 'dashboard';
      const commits: Array<{ tab: NavTabId; mode: TransitionMode }> = [];
      const { doc, startViewTransitionSpy } = createMockDoc();
      const { win, scrollCalls } = createMockWindow();

      await runModuleTransition({
        nextTab: 'dashboard',
        getCurrentTab: () => currentTab,
        commitTab: (tab, mode) => {
          currentTab = tab;
          commits.push({ tab, mode });
        },
        getLoaded: () => () => null,
        doc,
        win,
      });

      await runModuleTransition({
        nextTab: 'laporan_valuasi',
        getCurrentTab: () => currentTab,
        commitTab: (tab, mode) => {
          currentTab = tab;
          commits.push({ tab, mode });
        },
        getLoaded: () => null,
        loadModule: () => Promise.reject(new Error('chunk failed')),
        doc,
        win,
      });

      expect(commits).toEqual([]);
      expect(scrollCalls).toEqual([]);
      expect(startViewTransitionSpy).not.toHaveBeenCalled();
    });
  });

  describe('4. Static Regression Guards (Retired Root VT & Zero Flicker)', () => {
    it('verifies pageTransition.css has zero view-transition-name or ::view-transition rules and preserves reduced-motion/print', async () => {
      const fs = await importNodeBuiltin<NodeFsModule>('node:fs');
      const path = await importNodeBuiltin<NodePathModule>('node:path');
      const url = await importNodeBuiltin<NodeUrlModule>('node:url');
      const srcDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');

      const appSrc = fs.readFileSync(path.resolve(srcDir, 'App.tsx'), 'utf8');
      const cssSrc = fs.readFileSync(path.resolve(srcDir, 'features/auth/pageTransition.css'), 'utf8');
      const shellSrc = fs.readFileSync(path.resolve(srcDir, 'features/auth/AppShell.tsx'), 'utf8');
      const indexCss = fs.readFileSync(path.resolve(srcDir, 'index.css'), 'utf8');

      expect(appSrc).not.toContain('<PageLoader');
      expect(appSrc).not.toContain('PageLoader');
      expect(cssSrc).not.toContain('data-vt-active');
      expect(cssSrc).not.toContain('alora-module');
      expect(cssSrc).not.toContain('view-transition-name');
      expect(cssSrc).not.toContain('::view-transition-old(alora-header)');
      expect(cssSrc).not.toContain('::view-transition');
      expect(cssSrc).not.toContain('option_c');
      expect(shellSrc).not.toContain('vtActive');
      expect(shellSrc).not.toContain('data-vt-active');

      expect(cssSrc).toContain('translate3d(0, 8px, 0)');
      expect(cssSrc).toContain('animation: aloraPageEnter 180ms var(--ease-out-atelier) backwards;');
      expect(cssSrc).toContain('@media (prefers-reduced-motion: reduce)');
      expect(cssSrc).toContain('@media print');

      expect(indexCss).toContain('scrollbar-gutter: stable');
      expect(indexCss).not.toContain('.alora-tab-enter');
    });
  });
});
