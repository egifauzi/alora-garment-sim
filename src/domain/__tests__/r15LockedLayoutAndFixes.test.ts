import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import {
  cleanupLegacyViewportLayoutState,
  isSplashOverlayActive,
  isStandaloneWebAppMode,
  LEGACY_LAYOUT_STORAGE_KEY,
  observeSplashChromeTargets,
  syncBrowserThemeColor,
  THEME_COLOR_NAVY,
} from '../../features/auth/browserChromeSync';
import { DevFloatingPanel } from '../../features/auth/DevFloatingPanel';
import { AloraStoreProvider } from '../../store/useAloraStore';

interface NodeFs { existsSync(p: string): boolean; readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...parts: string[]): string; resolve(...parts: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

function createFakeStorage(initial: ReadonlyArray<readonly [string, string]> = [], blocked = false): Storage {
  const map = new Map<string, string>(initial);
  const guard = (): void => { if (blocked) throw new Error('Storage blocked'); };
  return {
    get length() { guard(); return map.size; },
    key: (i: number) => { guard(); return Array.from(map.keys())[i] ?? null; },
    getItem: (k: string) => { guard(); return map.get(k) ?? null; },
    setItem: (k: string, v: string) => { guard(); map.set(k, v); },
    removeItem: (k: string) => { guard(); map.delete(k); },
    clear: () => { guard(); map.clear(); },
  };
}

interface FakeMetaNode {
  attrs: Map<string, string>;
  setAttribute: (k: string, v: string) => void;
  getAttribute: (k: string) => string | null;
  remove: () => void;
}

function createFakeBrowserDoc(options?: { splashPresent?: boolean; initialThemeMetaCount?: number }) {
  const htmlAttrs = new Map<string, string>([['data-alora-layout-mode', 'option_c']]);
  let metas: FakeMetaNode[] = [];

  const makeMeta = (name = 'theme-color', content = THEME_COLOR_NAVY): FakeMetaNode => {
    const attrs = new Map<string, string>([['name', name], ['content', content]]);
    const node: FakeMetaNode = {
      attrs,
      setAttribute: (k: string, v: string) => { attrs.set(k, v); },
      getAttribute: (k: string) => attrs.get(k) ?? null,
      remove: () => { metas = metas.filter((m) => m !== node); },
    };
    return node;
  };

  for (let i = 0; i < (options?.initialThemeMetaCount ?? 1); i += 1) {
    metas.push(makeMeta('theme-color', THEME_COLOR_NAVY));
  }

  let splashPresent = options?.splashPresent ?? false;

  const doc = {
    documentElement: {
      getAttribute: (k: string) => htmlAttrs.get(k) ?? null,
      removeAttribute: (k: string) => { htmlAttrs.delete(k); },
    },
    head: {
      appendChild: (node: FakeMetaNode) => { metas.push(node); return node; },
    },
    createElement: () => makeMeta('', ''),
    querySelector: (sel: string) => {
      if (sel.includes('data-splash-transition-effect')) return splashPresent ? { tagName: 'DIV' } : null;
      if (sel === 'meta[name="theme-color"]') return metas.find((m) => m.getAttribute('name') === 'theme-color') ?? null;
      return null;
    },
    querySelectorAll: (sel: string) =>
      sel === 'meta[name="theme-color"]' ? metas.filter((m) => m.getAttribute('name') === 'theme-color') : [],
  } as unknown as Document;

  return {
    doc,
    htmlAttrs,
    getThemeMetas: () => metas.filter((m) => m.getAttribute('name') === 'theme-color'),
    setSplashPresent: (next: boolean) => { splashPresent = next; },
  };
}

function createFakeBrowserWin(options?: {
  iosStandalone?: boolean;
  matchStandalone?: boolean;
  localInit?: ReadonlyArray<readonly [string, string]>;
  sessionInit?: ReadonlyArray<readonly [string, string]>;
  blockLocal?: boolean;
}) {
  const localStorage = createFakeStorage(options?.localInit ?? [], options?.blockLocal ?? false);
  const sessionStorage = createFakeStorage(options?.sessionInit ?? []);
  const win = {
    localStorage,
    sessionStorage,
    navigator: { standalone: options?.iosStandalone ?? false },
    matchMedia: (q: string) => ({
      matches: q === '(display-mode: standalone)' ? Boolean(options?.matchStandalone) : false,
    }),
  } as unknown as Window;
  return { win, localStorage, sessionStorage };
}

describe('R15 — Permanent Layout B Lock, Fix #10 (Live-DOM Nav), Fix #11a (Dynamic theme-color) & Fix #12 (Opaque Nav Pills)', () => {
  it('1. removes Option C, Default 80rem, deprecated viewport files, and DEV layout selector completely', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'), importNode<NodePath>('node:path'), importNode<NodeUrl>('node:url'),
    ]);
    const rootDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');

    for (const deletedRel of [
      'src/features/auth/AtelierViewportFrame.tsx',
      'src/features/auth/DevViewportLayoutSection.tsx',
      'src/features/auth/viewportLayoutConfig.ts',
      'src/domain/__tests__/r14ViewportModes.test.ts',
    ]) {
      expect(fs.existsSync(path.join(rootDir, deletedRel)), `${deletedRel} must be deleted`).toBe(false);
    }

    const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
    const pageCss = fs.readFileSync(path.join(rootDir, 'src/features/auth/pageTransition.css'), 'utf8');
    const appShell = fs.readFileSync(path.join(rootDir, 'src/features/auth/AppShell.tsx'), 'utf8');
    const loginPage = fs.readFileSync(path.join(rootDir, 'src/features/auth/LoginPage.tsx'), 'utf8');
    const devPanel = fs.readFileSync(path.join(rootDir, 'src/features/auth/DevFloatingPanel.tsx'), 'utf8');

    for (const banned of [
      'data-alora-layout-mode', '#F5E6D0', '#F9F0E2', '#EEDDC4',
      '.alora-bottom-navy-anchor', '.alora-top-navy-crown', 'max-width: 80rem;', 'max-width: 100rem;',
    ]) {
      expect(css, `src/index.css must not contain ${banned}`).not.toContain(banned);
    }
    expect(pageCss).not.toContain('option_c');
    expect(appShell).not.toContain('AtelierViewportFrame');
    expect(loginPage).not.toContain('AtelierViewportFrame');
    expect(devPanel).not.toContain('DevViewportLayoutSection');
    expect(devPanel).not.toContain('dev-viewport-layout-selector');

    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const origWindow = globalThis.window;
    const storage = createFakeStorage([
      ['alora_garment_sim_v1', JSON.stringify(seed)],
      ['alora_garment_user_v1', owner.id],
      ['alora_garment_preset_v1', 'ringkas'],
      ['alora_garment_dev_v1', '1'],
    ]);
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage, sessionStorage: createFakeStorage() }, configurable: true, writable: true,
    });
    try {
      const openHtml = renderToStaticMarkup(
        React.createElement(AloraStoreProvider, null, React.createElement(DevFloatingPanel, { defaultOpen: true }))
      );
      expect(openHtml).not.toContain('dev-viewport-layout-selector');
      expect(openHtml).toContain('dev-splash-effect-selector');

      const closedHtml = renderToStaticMarkup(
        React.createElement(AloraStoreProvider, null, React.createElement(DevFloatingPanel, { defaultOpen: false }))
      );
      expect(closedHtml).toContain('alora-bottom-bar-clearance');
      expect(closedHtml).toContain('alora-shell-container');
    } finally {
      Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true });
    }
  });

  it('2. locks Layout B Fullscreen permanently with safe-area padding, Warm Stone #EAE6DD, opaque .alora-glass-linen & pull-navy CSS', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'), importNode<NodePath>('node:path'), importNode<NodeUrl>('node:url'),
    ]);
    const rootDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');
    const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
    const appShell = fs.readFileSync(path.join(rootDir, 'src/features/auth/AppShell.tsx'), 'utf8');
    const loginPage = fs.readFileSync(path.join(rootDir, 'src/features/auth/LoginPage.tsx'), 'utf8');
    const devPanel = fs.readFileSync(path.join(rootDir, 'src/features/auth/DevFloatingPanel.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');

    expect(indexHtml).toContain('content="width=device-width, initial-scale=1.0, viewport-fit=cover"');
    expect(indexHtml).toContain('<meta name="theme-color" content="#0B1D3A" />');
    expect(indexHtml).not.toContain('user-scalable=no');
    expect(indexHtml).not.toContain('maximum-scale=1');

    expect(css).toContain('--color-alora-stone: #EAE6DD;');
    expect(css).toContain('linear-gradient(180deg in oklab, #EFECE4 0%, #EAE6DD 48%, #E6E2D8 100%)');
    expect(css).toContain('max-width: 120rem;');
    expect(css).toContain('max-width: 76rem;');
    expect(css).toContain('env(safe-area-inset-top, 0px)');
    expect(css).toContain('env(safe-area-inset-bottom, 0px)');
    expect(css).toContain('env(safe-area-inset-left, 0px)');
    expect(css).toContain('env(safe-area-inset-right, 0px)');
    expect(css).toContain('overscroll-behavior-y: contain;');
    expect(css).toContain('html[data-alora-pull-navy="true"]');
    expect(css).toContain('[data-pull-root-active="true"] + .alora-vt-header .alora-topbar-safe-top');
    expect(css).not.toContain('html[data-alora-pull-navy="true"] .alora-topbar-safe-top');

    const glassLinenBlock = css.match(/\.alora-glass-linen\s*\{[\s\S]*?\n\}/)?.[0] ?? '';
    const scrolledGlassLinenBlock =
      css.match(/\.alora-vt-header\[data-scrolled="true"\]\s+\.alora-glass-linen\s*\{[\s\S]*?\n\}/)?.[0] ?? '';
    expect(glassLinenBlock).toContain('background-color: var(--color-alora-linen);');
    expect(glassLinenBlock).not.toContain('rgba(245, 243, 236, 0.');
    expect(glassLinenBlock).not.toContain('backdrop-filter');
    expect(scrolledGlassLinenBlock).toContain('background-color: var(--color-alora-linen);');
    expect(scrolledGlassLinenBlock).not.toContain('rgba(245, 243, 236, 0.');

    expect(appShell).toContain('useBrowserChromeSync()');
    expect(loginPage).toContain('useBrowserChromeSync()');

    const pullIdx = appShell.indexOf('<MobilePullToRefresh');
    const navIdx = appShell.indexOf('<TopNavHeader');
    expect(pullIdx).toBeGreaterThan(-1);
    expect(navIdx).toBeGreaterThan(pullIdx);

    expect(appSrc.split(/\r?\n/).length).toBeLessThanOrEqual(75);
    expect(devPanel.split(/\r?\n/).length).toBeLessThanOrEqual(290);
  });

  it('3. syncs browser theme-color (navy during splash & standalone PWA, removed in normal browser) and cleans legacy layout state', () => {
    const fakeDom = createFakeBrowserDoc({ splashPresent: true, initialThemeMetaCount: 2 });
    const browserWin = createFakeBrowserWin({
      localInit: [[LEGACY_LAYOUT_STORAGE_KEY, 'option_c']],
      sessionInit: [[LEGACY_LAYOUT_STORAGE_KEY, 'option_b']],
    });

    cleanupLegacyViewportLayoutState(fakeDom.doc, browserWin.win);
    expect(fakeDom.htmlAttrs.has('data-alora-layout-mode')).toBe(false);
    expect(browserWin.localStorage.getItem(LEGACY_LAYOUT_STORAGE_KEY)).toBeNull();
    expect(browserWin.sessionStorage.getItem(LEGACY_LAYOUT_STORAGE_KEY)).toBeNull();

    expect(isSplashOverlayActive(fakeDom.doc)).toBe(true);
    expect(syncBrowserThemeColor({ doc: fakeDom.doc, win: browserWin.win })).toBe('navy');
    expect(fakeDom.getThemeMetas()[0]?.getAttribute('content')).toBe(THEME_COLOR_NAVY);

    fakeDom.setSplashPresent(false);
    expect(isSplashOverlayActive(fakeDom.doc)).toBe(false);
    expect(syncBrowserThemeColor({ doc: fakeDom.doc, win: browserWin.win })).toBe('removed');
    expect(fakeDom.getThemeMetas()).toHaveLength(0);

    expect(syncBrowserThemeColor({ doc: fakeDom.doc, win: browserWin.win, forceSplashActive: true })).toBe('navy');
    expect(fakeDom.getThemeMetas()).toHaveLength(1);
    expect(fakeDom.getThemeMetas()[0]?.getAttribute('content')).toBe(THEME_COLOR_NAVY);

    const iosPwa = createFakeBrowserWin({ iosStandalone: true });
    expect(isStandaloneWebAppMode(iosPwa.win)).toBe(true);
    expect(syncBrowserThemeColor({ doc: fakeDom.doc, win: iosPwa.win })).toBe('navy');

    const mediaPwa = createFakeBrowserWin({
      matchStandalone: true,
      blockLocal: true,
      sessionInit: [[LEGACY_LAYOUT_STORAGE_KEY, 'option_c']],
    });
    cleanupLegacyViewportLayoutState(fakeDom.doc, mediaPwa.win);
    expect(mediaPwa.sessionStorage.getItem(LEGACY_LAYOUT_STORAGE_KEY)).toBeNull();
    expect(isStandaloneWebAppMode(mediaPwa.win)).toBe(true);
    expect(syncBrowserThemeColor({ doc: fakeDom.doc, win: mediaPwa.win })).toBe('navy');
  });

  it('4. observes #root childList so mounting/unmounting splash inside #root transitions theme-color navy -> removed -> navy', () => {
    const fakeDom = createFakeBrowserDoc({ splashPresent: true, initialThemeMetaCount: 1 });
    const browserWin = createFakeBrowserWin();
    const rootNode = { id: 'root' } as unknown as HTMLElement;
    const bodyNode = { tagName: 'BODY' } as unknown as HTMLElement;
    const docWithRoot = Object.assign(fakeDom.doc, {
      body: bodyNode,
      getElementById: (id: string) => (id === 'root' ? rootNode : null),
    }) as Document;

    const observed = new Map<Node, MutationObserverInit>();
    const transitions: Array<'navy' | 'removed'> = [];
    const handleSync = () => { transitions.push(syncBrowserThemeColor({ doc: docWithRoot, win: browserWin.win })); };
    observeSplashChromeTargets(docWithRoot, { observe: (t: Node, o?: MutationObserverInit) => { observed.set(t, o ?? {}); } });

    expect(observed.get(rootNode)).toEqual({ childList: true });
    expect(observed.get(bodyNode)).toEqual({ childList: true });
    const mutateChildList = (target: Node, splashMounted: boolean) => {
      fakeDom.setSplashPresent(splashMounted);
      if (observed.get(target)?.childList) handleSync();
    };

    handleSync();
    expect(transitions).toEqual(['navy']);
    expect(fakeDom.getThemeMetas()[0]?.getAttribute('content')).toBe(THEME_COLOR_NAVY);

    mutateChildList(rootNode, false);
    expect(transitions).toEqual(['navy', 'removed']);
    expect(fakeDom.getThemeMetas()).toHaveLength(0);

    mutateChildList(rootNode, true);
    expect(transitions).toEqual(['navy', 'removed', 'navy']);
    expect(fakeDom.getThemeMetas()).toHaveLength(1);
    expect(fakeDom.getThemeMetas()[0]?.getAttribute('content')).toBe(THEME_COLOR_NAVY);
  });
});
