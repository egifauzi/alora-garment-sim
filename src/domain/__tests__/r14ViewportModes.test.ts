import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { AtelierViewportFrame } from '../../features/auth/AtelierViewportFrame';
import { DevFloatingPanel } from '../../features/auth/DevFloatingPanel';
import {
  DEFAULT_VIEWPORT_LAYOUT_MODE, VIEWPORT_LAYOUT_OPTIONS, VIEWPORT_LAYOUT_STORAGE_KEY,
  getViewportLayoutMode, isViewportLayoutMode, resetViewportLayoutModeCacheForTests,
  setViewportLayoutMode, subscribeViewportLayoutMode, syncDocumentViewportLayout,
  type ViewportLayoutMode,
} from '../../features/auth/viewportLayoutConfig';
import { AloraStoreProvider } from '../../store/useAloraStore';

interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; }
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

function createFakeDocument() {
  const htmlAttrs = new Map<string, string>();
  const metas = new Map<string, Map<string, string>>([
    ['viewport', new Map([['name', 'viewport'], ['content', 'width=device-width, initial-scale=1.0']])],
    ['theme-color', new Map([['name', 'theme-color'], ['content', '#0B1D3A']])],
  ]);
  const makeNode = (attrs: Map<string, string>) => ({
    setAttribute: (k: string, v: string) => { attrs.set(k, v); },
    getAttribute: (k: string) => attrs.get(k) ?? null,
  });
  return {
    htmlAttrs,
    metas,
    doc: {
      documentElement: makeNode(htmlAttrs),
      head: {
        appendChild: (node: { getAttribute(k: string): string | null; _attrs?: Map<string, string> }) => {
          const name = node.getAttribute('name');
          if (name && node._attrs) metas.set(name, node._attrs);
        },
      },
      querySelector: (sel: string) => {
        const m = sel.match(/^meta\[name="([^"]+)"\]$/);
        const entry = m ? metas.get(m[1]) : undefined;
        return entry ? makeNode(entry) : null;
      },
      createElement: () => { const attrs = new Map<string, string>(); return { ...makeNode(attrs), _attrs: attrs }; },
    },
  };
}

type Rgb = readonly [number, number, number];
const hexToRgb = (hex: string): Rgb => {
  const c = hex.replace('#', '');
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
};
const blend = (fg: Rgb, a: number, bg: Rgb): Rgb => [
  fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a),
];
const relLum = (rgb: Rgb): number => {
  const l = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * l(rgb[0]) + 0.7152 * l(rgb[1]) + 0.0722 * l(rgb[2]);
};
const contrast = (a: Rgb, b: Rgb): number => {
  const la = relLum(a);
  const lb = relLum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

describe('R14 Part 2 Items 8 & 9 — Viewport Layout Modes (Default vs Option B vs Option C)', () => {
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'document', { value: origDocument, configurable: true, writable: true });
    resetViewportLayoutModeCacheForTests();
  });

  it('1. preserves default mode, switches option_b/option_c, syncs viewport-fit=cover & #0B1D3A theme-color, and handles sessionStorage fallback', () => {
    const fakeLocal = createFakeStorage();
    const fakeDom = createFakeDocument();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: fakeLocal, sessionStorage: createFakeStorage() }, configurable: true, writable: true,
    });
    Object.defineProperty(globalThis, 'document', { value: fakeDom.doc, configurable: true, writable: true });
    resetViewportLayoutModeCacheForTests();

    expect(DEFAULT_VIEWPORT_LAYOUT_MODE).toBe('default');
    expect(VIEWPORT_LAYOUT_OPTIONS.map((o) => o.id)).toEqual(['default', 'option_b', 'option_c']);
    expect(isViewportLayoutMode('option_b')).toBe(true);
    expect(isViewportLayoutMode('option_c')).toBe(true);
    expect(isViewportLayoutMode('invalid')).toBe(false);
    expect(getViewportLayoutMode()).toBe('default');

    let ticks = 0;
    const unsub = subscribeViewportLayoutMode(() => { ticks += 1; });

    setViewportLayoutMode('option_b');
    expect(getViewportLayoutMode()).toBe('option_b');
    expect(fakeLocal.getItem(VIEWPORT_LAYOUT_STORAGE_KEY)).toBe('option_b');
    expect(fakeDom.htmlAttrs.get('data-alora-layout-mode')).toBe('option_b');
    expect(fakeDom.metas.get('viewport')?.get('content')).toBe('width=device-width, initial-scale=1.0, viewport-fit=cover');
    expect(fakeDom.metas.get('viewport')?.get('content')).not.toContain('user-scalable=no');
    expect(fakeDom.metas.get('viewport')?.get('content')).not.toContain('maximum-scale=1');
    expect(fakeDom.metas.get('theme-color')?.get('content')).toBe('#0B1D3A');

    setViewportLayoutMode('option_c');
    expect(getViewportLayoutMode()).toBe('option_c');
    expect(fakeDom.htmlAttrs.get('data-alora-layout-mode')).toBe('option_c');
    expect(fakeDom.metas.get('viewport')?.get('content')).toBe('width=device-width, initial-scale=1.0, viewport-fit=cover');
    expect(fakeDom.metas.get('theme-color')?.get('content')).toBe('#0B1D3A');

    setViewportLayoutMode('unknown' as unknown as ViewportLayoutMode);
    expect(getViewportLayoutMode()).toBe('default');
    expect(fakeDom.htmlAttrs.get('data-alora-layout-mode')).toBe('default');
    expect(fakeDom.metas.get('viewport')?.get('content')).toBe('width=device-width, initial-scale=1.0');
    expect(ticks).toBe(3);
    unsub();

    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: createFakeStorage([], true), sessionStorage: createFakeStorage([[VIEWPORT_LAYOUT_STORAGE_KEY, 'option_c']]) },
      configurable: true, writable: true,
    });
    resetViewportLayoutModeCacheForTests();
    expect(getViewportLayoutMode()).toBe('option_c');
    syncDocumentViewportLayout('option_c');
    expect(fakeDom.htmlAttrs.get('data-alora-layout-mode')).toBe('option_c');
  });

  it('2. renders AtelierViewportFrame anchors strictly in option_c (bottom on app; top crown + bottom on login)', () => {
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: createFakeStorage(), sessionStorage: createFakeStorage() }, configurable: true, writable: true,
    });
    resetViewportLayoutModeCacheForTests();

    for (const silentMode of ['default', 'option_b'] as const) {
      setViewportLayoutMode(silentMode);
      expect(renderToStaticMarkup(React.createElement(AtelierViewportFrame, { surface: 'app' }))).toBe('');
      expect(renderToStaticMarkup(React.createElement(AtelierViewportFrame, { surface: 'login' }))).toBe('');
    }

    setViewportLayoutMode('option_c');
    const appFrame = renderToStaticMarkup(React.createElement(AtelierViewportFrame, { surface: 'app' }));
    expect(appFrame).toContain('data-testid="alora-bottom-navy-anchor"');
    expect(appFrame).not.toContain('data-testid="alora-top-navy-crown"');

    const loginFrame = renderToStaticMarkup(React.createElement(AtelierViewportFrame, { surface: 'login' }));
    expect(loginFrame).toContain('data-testid="alora-top-navy-crown"');
    expect(loginFrame).toContain('data-testid="alora-bottom-navy-anchor"');
  });

  it('3. renders DevFloatingPanel viewport selector with all 3 options & bottom clearance container', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const storage = createFakeStorage([
      ['alora_garment_sim_v1', JSON.stringify(seed)],
      ['alora_garment_user_v1', owner.id],
      ['alora_garment_preset_v1', 'ringkas'],
      ['alora_garment_dev_v1', '1'],
    ]);
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage, sessionStorage: createFakeStorage() }, configurable: true, writable: true,
    });
    resetViewportLayoutModeCacheForTests();
    setViewportLayoutMode('default');

    const openHtml = renderToStaticMarkup(
      React.createElement(AloraStoreProvider, null, React.createElement(DevFloatingPanel, { defaultOpen: true }))
    );
    expect(openHtml).toContain('data-testid="dev-viewport-layout-selector"');
    expect(openHtml).toContain('data-active-layout="default"');
    expect(openHtml).toContain('Tata Letak &amp; Bingkai Layar');
    for (const opt of VIEWPORT_LAYOUT_OPTIONS) {
      expect(openHtml).toContain(`data-layout-option="${opt.id}"`);
      expect(openHtml).toContain(opt.label);
    }
    expect(openHtml.indexOf('dev-viewport-layout-selector')).toBeLessThan(openHtml.indexOf('dev-splash-effect-selector'));

    const closedHtml = renderToStaticMarkup(
      React.createElement(AloraStoreProvider, null, React.createElement(DevFloatingPanel, { defaultOpen: false }))
    );
    expect(closedHtml).toContain('alora-bottom-bar-clearance');
    expect(closedHtml).toContain('alora-shell-container');
  });

  it('4. enforces CSS container caps (80rem/120rem/100rem), #0B1D3A/#F5E6D0 WCAG AA contrast (>= 4.5:1), AppShell order & line caps', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'), importNode<NodePath>('node:path'), importNode<NodeUrl>('node:url'),
    ]);
    const rootDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');
    const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
    const pageCss = fs.readFileSync(path.join(rootDir, 'src/features/auth/pageTransition.css'), 'utf8');
    const appShellSrc = fs.readFileSync(path.join(rootDir, 'src/features/auth/AppShell.tsx'), 'utf8');
    const devPanelSrc = fs.readFileSync(path.join(rootDir, 'src/features/auth/DevFloatingPanel.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');

    expect(css).toContain('max-width: 80rem;');
    expect(css).toContain('max-width: 120rem;');
    expect(css).toContain('max-width: 100rem;');
    expect(css).toContain('html[data-alora-layout-mode="option_b"]');
    expect(css).toContain('html[data-alora-layout-mode="option_c"]');
    expect(css).toContain('background-color: #F5E6D0;');
    expect(css).toContain('linear-gradient(180deg in oklab, #F9F0E2 0%, #F5E6D0 50%, #EEDDC4 100%)');
    expect(css).toContain('.alora-bottom-navy-anchor');
    expect(css).toContain('.alora-top-navy-crown');
    expect(pageCss).toContain("html[data-alora-layout-mode='option_c']::view-transition");
    expect(pageCss).toContain('background: #F5E6D0;');

    const pullIdx = appShellSrc.indexOf('<MobilePullToRefresh');
    const navIdx = appShellSrc.indexOf('<TopNavHeader');
    expect(pullIdx).toBeGreaterThan(-1);
    expect(navIdx).toBeGreaterThan(pullIdx);

    expect(devPanelSrc.split(/\r?\n/).length).toBeLessThanOrEqual(290);
    expect(appSrc.split(/\r?\n/).length).toBeLessThanOrEqual(75);
    expect(appSrc).toContain('no-print alora-shell-container pt-3');

    const surfaces: readonly Rgb[] = [
      hexToRgb('#F9F0E2'), hexToRgb('#F5E6D0'), hexToRgb('#EEDDC4'),
      blend(hexToRgb('#0B1D3A'), 0.022, hexToRgb('#EEDDC4')),
    ];
    for (const ink of ['#14171A', '#334155', '#526071', '#7A5326']) {
      for (const bg of surfaces) {
        expect(contrast(hexToRgb(ink), bg), `${ink} on Option C canvas`).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast(hexToRgb('#FFFFFF'), hexToRgb('#0B1D3A'))).toBeGreaterThanOrEqual(14);
  });
});
