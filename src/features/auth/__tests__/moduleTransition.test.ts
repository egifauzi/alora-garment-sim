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

interface MockViewTransition {
  ready: Promise<void>;
  finished: Promise<void>;
  updateCallbackDone: Promise<void>;
  skipTransition: () => void;
}

function createMockDoc(
  startViewTransition?: (cb: () => void) => MockViewTransition
): { doc: Document; dataset: Record<string, string | undefined> } {
  const dataset: Record<string, string | undefined> = {};
  const docLike: {
    documentElement: { dataset: Record<string, string | undefined> };
    startViewTransition?: (cb: () => void) => MockViewTransition;
  } = { documentElement: { dataset } };
  if (startViewTransition) docLike.startViewTransition = startViewTransition;
  return { doc: docLike as unknown as Document, dataset };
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

function makeVt(ready = Promise.resolve(), finished = Promise.resolve()): MockViewTransition {
  return {
    ready,
    finished,
    updateCallbackDone: Promise.resolve(),
    skipTransition: () => undefined,
  };
}

afterEach(() => {
  cleanupModuleTransition(null);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('WS2 Zero-Flicker Module Transitions', () => {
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

  describe('3. runModuleTransition (VT, Preload Gate, navSeq, AbortError, CSS Fallback)', () => {
    it('runs VT synchronously when cached, scrolls instantly in callback, and clears data-alora-vt', async () => {
      let currentTab: NavTabId = 'dashboard';
      const commits: Array<{ tab: NavTabId; mode: TransitionMode }> = [];
      const order: string[] = [];
      const finished = createDeferred<void>();

      const { doc, dataset } = createMockDoc((cb) => {
        expect(dataset.aloraVt).toBe('1');
        order.push('vt-start');
        cb();
        order.push('vt-done');
        return makeVt(Promise.resolve(), finished.promise);
      });
      const { win, scrollCalls } = createMockWindow();

      await runModuleTransition({
        nextTab: 'gudang_kain',
        getCurrentTab: () => currentTab,
        commitTab: (tab, mode) => {
          currentTab = tab;
          commits.push({ tab, mode });
          order.push(`commit:${tab}:${mode}`);
        },
        getLoaded: () => () => null,
        flush: (fn) => {
          order.push('flushSync');
          fn();
        },
        doc,
        win,
      });

      expect(commits).toEqual([{ tab: 'gudang_kain', mode: 'vt' }]);
      expect(order).toEqual(['vt-start', 'flushSync', 'commit:gudang_kain:vt', 'vt-done']);
      expect(scrollCalls).toEqual([{ top: 0, left: 0, behavior: 'instant' }]);
      expect(dataset.aloraVt).toBe('1');

      finished.resolve();
      await Promise.resolve();
      await Promise.resolve();
      expect(dataset.aloraVt).toBeUndefined();
    });

    it('awaits uncached module before VT and discards stale clicks via navSeq', async () => {
      let currentTab: NavTabId = 'dashboard';
      const commits: Array<{ tab: NavTabId; mode: TransitionMode }> = [];
      const slowA = createDeferred<void>();
      const fastB = createDeferred<void>();
      const { doc } = createMockDoc((cb) => {
        cb();
        return makeVt();
      });
      const { win } = createMockWindow();

      const p1 = runModuleTransition({
        nextTab: 'gudang_kain',
        getCurrentTab: () => currentTab,
        commitTab: (tab, mode) => {
          currentTab = tab;
          commits.push({ tab, mode });
        },
        getLoaded: () => null,
        loadModule: () => slowA.promise,
        flush: (fn) => fn(),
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
        flush: (fn) => fn(),
        doc,
        win,
      });

      fastB.resolve();
      await p2;
      expect(commits).toEqual([{ tab: 'gudang_jadi', mode: 'vt' }]);

      slowA.resolve();
      await p1;
      expect(commits).toEqual([{ tab: 'gudang_jadi', mode: 'vt' }]);
    });

    it('handles rapid-click AbortError safely without clearing active VT attribute prematurely', async () => {
      let currentTab: NavTabId = 'dashboard';
      const commits: Array<{ tab: NavTabId; mode: TransitionMode }> = [];
      const vt1Ready = createDeferred<void>();
      const vt1Finished = createDeferred<void>();
      const vt2Finished = createDeferred<void>();
      let callIdx = 0;

      const { doc, dataset } = createMockDoc((cb) => {
        callIdx += 1;
        cb();
        return callIdx === 1
          ? makeVt(vt1Ready.promise, vt1Finished.promise)
          : makeVt(Promise.resolve(), vt2Finished.promise);
      });
      const { win } = createMockWindow();

      const run = (nextTab: NavTabId) =>
        runModuleTransition({
          nextTab,
          getCurrentTab: () => currentTab,
          commitTab: (tab, mode) => {
            currentTab = tab;
            commits.push({ tab, mode });
          },
          getLoaded: () => () => null,
          flush: (fn) => fn(),
          doc,
          win,
        });

      await run('gudang_kain');
      await run('laporan_valuasi');

      const abortErr = new DOMException('Transition was skipped', 'AbortError');
      vt1Ready.reject(abortErr);
      vt1Finished.reject(abortErr);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      expect(dataset.aloraVt).toBe('1');
      expect(commits).toEqual([
        { tab: 'gudang_kain', mode: 'vt' },
        { tab: 'laporan_valuasi', mode: 'vt' },
      ]);

      vt2Finished.resolve();
      await Promise.resolve();
      await Promise.resolve();
      expect(dataset.aloraVt).toBeUndefined();
    });

    it('falls back cleanly to "css" mode when VT is unavailable or throws', async () => {
      let currentTab: NavTabId = 'dashboard';
      const commits: Array<{ tab: NavTabId; mode: TransitionMode }> = [];
      const { doc: noVtDoc } = createMockDoc();
      const { win, scrollCalls } = createMockWindow();

      await runModuleTransition({
        nextTab: 'gudang_kain',
        getCurrentTab: () => currentTab,
        commitTab: (tab, mode) => {
          currentTab = tab;
          commits.push({ tab, mode });
        },
        getLoaded: () => () => null,
        flush: (fn) => fn(),
        doc: noVtDoc,
        win,
      });

      expect(commits).toEqual([{ tab: 'gudang_kain', mode: 'css' }]);
      expect(scrollCalls).toHaveLength(1);

      const { doc: throwingDoc, dataset } = createMockDoc(() => {
        throw new Error('VT unsupported');
      });

      await runModuleTransition({
        nextTab: 'gudang_jadi',
        getCurrentTab: () => currentTab,
        commitTab: (tab, mode) => {
          currentTab = tab;
          commits.push({ tab, mode });
        },
        getLoaded: () => () => null,
        flush: (fn) => fn(),
        doc: throwingDoc,
        win,
      });

      expect(commits).toEqual([
        { tab: 'gudang_kain', mode: 'css' },
        { tab: 'gudang_jadi', mode: 'css' },
      ]);
      expect(dataset.aloraVt).toBeUndefined();
    });
  });

  describe('4. Static Regression Guards (No <PageLoader /> or data-vt-active)', () => {
    it('verifies <PageLoader, data-vt-active, and old alora-module VT are completely gone', async () => {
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
      expect(shellSrc).not.toContain('vtActive');
      expect(shellSrc).not.toContain('data-vt-active');

      expect(cssSrc).toContain("html[data-alora-vt='1'] .alora-vt-header");
      expect(cssSrc).toContain("html[data-alora-vt='1'] .alora-vt-dev");
      expect(cssSrc).toContain('::view-transition-old(root)');
      expect(cssSrc).toContain('::view-transition-new(root)');
      expect(cssSrc).toContain('@media (prefers-reduced-motion: reduce)');
      expect(cssSrc).toContain('@media print');

      expect(indexCss).toContain('scrollbar-gutter: stable');
      expect(indexCss).not.toContain('.alora-tab-enter');
    });
  });
});
