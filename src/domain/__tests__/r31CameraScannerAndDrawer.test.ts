import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface MockScannerProps {
  constraints?: MediaTrackConstraints;
  onScan?: (codes: Array<{ rawValue: string }>) => void;
  onError?: (err: unknown) => void;
}

const scannerProbe = vi.hoisted(() => ({
  mounts: 0,
  latestProps: null as MockScannerProps | null,
  overrides: null as { locateFile?: (path: string) => string } | null,
}));

vi.mock('zxing-wasm/reader/zxing_reader.wasm?url', () => ({ default: '/assets/zxing_reader.wasm' }));
vi.mock('@yudiel/react-qr-scanner', () => ({
  Scanner: (props: MockScannerProps) => {
    scannerProbe.latestProps = props;
    React.useEffect(() => { scannerProbe.mounts += 1; }, []);
    return React.createElement('div', { 'data-mock-scanner': 'true' }, React.createElement('video'));
  },
  setZXingModuleOverrides: (cfg: { locateFile?: (path: string) => string }) => { scannerProbe.overrides = cfg; },
}));

import LazyQrCamera from '../../components/shared/LazyQrCamera';
import { ScannerModal } from '../../components/shared/ScannerModal';
import { createInitialAloraState } from '../../data/seedIndex';
import { FgUnitInspectorDrawer } from '../../features/gudang-jadi/FgUnitInspectorDrawer';
import lazyQrCameraSrc from '../../components/shared/LazyQrCamera.tsx?raw';
import scannerModalSrc from '../../components/shared/ScannerModal.tsx?raw';
import drawerSrc from '../../features/gudang-jadi/FgUnitInspectorDrawer.tsx?raw';

type ListenerFn = (ev: unknown) => void;

function matchesSel(el: MiniEl, sel: string): boolean {
  return sel.split(',').some((part) => {
    const t = part.trim();
    const attr = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(t);
    return attr ? (attr[2] !== undefined ? el.getAttribute(attr[1]) === attr[2] : el.hasAttribute(attr[1])) : el.tagName === t.toUpperCase();
  });
}

class MiniNode {
  nodeType: number; parentNode: MiniNode | null = null; childNodes: MiniNode[] = []; ownerDocument: MiniDoc | null;
  constructor(nodeType: number, doc: MiniDoc | null = null) { this.nodeType = nodeType; this.ownerDocument = doc; }
  get isConnected(): boolean {
    for (let cur: MiniNode | null = this; cur; cur = cur.parentNode) if (cur === this.ownerDocument?.body) return true;
    return false;
  }
  appendChild(c: MiniNode): MiniNode {
    if (c.parentNode) c.parentNode.removeChild(c);
    c.parentNode = this; c.ownerDocument = this.ownerDocument; this.childNodes.push(c); return c;
  }
  insertBefore(c: MiniNode, r: MiniNode | null): MiniNode {
    if (!r) return this.appendChild(c);
    if (c.parentNode) c.parentNode.removeChild(c);
    const i = this.childNodes.indexOf(r); c.parentNode = this; c.ownerDocument = this.ownerDocument;
    if (i === -1) this.childNodes.push(c); else this.childNodes.splice(i, 0, c);
    return c;
  }
  removeChild(c: MiniNode): MiniNode {
    const i = this.childNodes.indexOf(c);
    if (i !== -1) { this.childNodes.splice(i, 1); c.parentNode = null; }
    return c;
  }
}

class MiniText extends MiniNode {
  data: string;
  constructor(data: string, doc: MiniDoc | null) { super(3, doc); this.data = data; }
  get textContent(): string { return this.data; }
}

class MiniEl extends MiniNode {
  tagName: string; nodeName: string; attrs = new Map<string, string>();
  listeners = new Map<string, Set<ListenerFn>>(); style: Record<string, string> = {};
  tabIndex = 0; disabled = false; srcObject: unknown = null; readyState = 0;
  offsetParent: unknown = {}; scrollWidth = 0; clientWidth = 0; value = '';
  constructor(tag: string, doc: MiniDoc | null) { super(1, doc); this.tagName = tag.toUpperCase(); this.nodeName = this.tagName; }
  get className(): string { return this.attrs.get('class') ?? ''; }
  set className(v: string) { this.attrs.set('class', String(v)); }
  get textContent(): string { return this.childNodes.map((c) => (c instanceof MiniText || c instanceof MiniEl ? c.textContent : '')).join(''); }
  set textContent(v: string) { this.childNodes = v ? [new MiniText(v, this.ownerDocument)] : []; }
  setAttribute(k: string, v: string): void { this.attrs.set(k, String(v)); }
  getAttribute(k: string): string | null { return this.attrs.get(k) ?? null; }
  hasAttribute(k: string): boolean { return this.attrs.has(k); }
  removeAttribute(k: string): void { this.attrs.delete(k); }
  contains(t: unknown): boolean { for (let c = t as MiniNode | null; c; c = c.parentNode) if (c === this) return true; return false; }
  closest(sel: string): MiniEl | null { for (let c: MiniNode | null = this; c; c = c.parentNode) if (c instanceof MiniEl && matchesSel(c, sel)) return c; return null; }
  focus(): void { if (this.ownerDocument) this.ownerDocument.activeElement = this; }
  blur(): void { if (this.ownerDocument?.activeElement === this) this.ownerDocument.activeElement = null; }
  getBoundingClientRect() { return { top: 120, bottom: 200, left: 0, right: 320, width: 320, height: 80 }; }
  scrollIntoView(): void { /* noop */ }
  getClientRects() { return [{ width: 10, height: 10 }]; }
  addEventListener(ev: string, fn: ListenerFn): void { const s = this.listeners.get(ev) ?? new Set(); s.add(fn); this.listeners.set(ev, s); }
  removeEventListener(ev: string, fn: ListenerFn): void { this.listeners.get(ev)?.delete(fn); }
  dispatchEvent(ev: { type: string; target?: unknown; currentTarget?: unknown; bubbles?: boolean; preventDefault?: () => void; stopPropagation?: () => void }): boolean {
    ev.target ??= this; ev.preventDefault ??= () => undefined; ev.stopPropagation ??= () => undefined;
    for (let cur: MiniNode | null = this; cur; cur = ev.bubbles ? cur.parentNode : null) {
      if (cur instanceof MiniEl) { ev.currentTarget = cur; for (const fn of Array.from(cur.listeners.get(ev.type) ?? [])) fn(ev); }
    }
    return true;
  }
  querySelectorAll(sel: string): MiniEl[] {
    const out: MiniEl[] = [];
    const walk = (n: MiniNode) => { for (const c of n.childNodes) if (c instanceof MiniEl) { if (matchesSel(c, sel)) out.push(c); walk(c); } };
    walk(this); return out;
  }
  querySelector(sel: string): MiniEl | null { return this.querySelectorAll(sel)[0] ?? null; }
}

class MiniDoc {
  body: MiniEl; documentElement: MiniEl; activeElement: MiniEl | null = null;
  defaultView: Record<string, unknown> = {}; listeners = new Map<string, Set<ListenerFn>>();
  constructor() { this.body = new MiniEl('body', this); this.documentElement = new MiniEl('html', this); this.documentElement.appendChild(this.body); }
  createElement(tag: string): MiniEl { return new MiniEl(tag, this); }
  createElementNS(_ns: string, tag: string): MiniEl { return new MiniEl(tag, this); }
  createTextNode(t: string): MiniText { return new MiniText(t, this); }
  createComment(t: string): MiniNode { return new MiniText(`<!--${t}-->`, this); }
  addEventListener(ev: string, fn: ListenerFn): void { const s = this.listeners.get(ev) ?? new Set(); s.add(fn); this.listeners.set(ev, s); }
  removeEventListener(ev: string, fn: ListenerFn): void { this.listeners.get(ev)?.delete(fn); }
  dispatchEvent(ev: { type: string }): boolean { for (const fn of Array.from(this.listeners.get(ev.type) ?? [])) fn(ev); return true; }
  querySelector(sel: string): MiniEl | null { return this.body.querySelector(sel); }
  querySelectorAll(sel: string): MiniEl[] { return this.body.querySelectorAll(sel); }
}

class FakeMediaStream {
  constructor(private readonly tracks: Array<{ kind: string; stop: ReturnType<typeof vi.fn> }>) {}
  getTracks() { return this.tracks; }
}

const origGlobals = new Map<string, PropertyDescriptor | undefined>();
function setGlobal(key: string, value: unknown): void {
  if (!origGlobals.has(key)) origGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
}
function restoreGlobals(): void {
  for (const [key, desc] of origGlobals.entries()) {
    if (desc) Object.defineProperty(globalThis, key, desc);
    else delete (globalThis as Record<string, unknown>)[key];
  }
  origGlobals.clear();
}

function installMiniDom(isDesktop = true) {
  const doc = new MiniDoc();
  const win = {
    document: doc, innerWidth: isDesktop ? 1280 : 375, isSecureContext: true,
    HTMLIFrameElement: MiniEl, HTMLInputElement: MiniEl, HTMLVideoElement: MiniEl, HTMLElement: MiniEl,
    addEventListener: doc.addEventListener.bind(doc), removeEventListener: doc.removeEventListener.bind(doc),
    dispatchEvent: doc.dispatchEvent.bind(doc), requestAnimationFrame: () => 1, cancelAnimationFrame: () => undefined,
    setTimeout: () => 1, clearTimeout: () => undefined,
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', position: 'static', font: '12px sans-serif' }),
    matchMedia: (q: string) => ({ matches: q.includes('min-width: 640px') ? isDesktop : false, addEventListener: () => undefined, removeEventListener: () => undefined }),
  };
  doc.defaultView = win;
  setGlobal('window', win); setGlobal('document', doc); setGlobal('Node', MiniNode);
  setGlobal('Element', MiniEl); setGlobal('HTMLElement', MiniEl); setGlobal('HTMLInputElement', MiniEl);
  setGlobal('HTMLIFrameElement', MiniEl); setGlobal('HTMLVideoElement', MiniEl);
  setGlobal('MediaStream', FakeMediaStream); setGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  setGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', mediaDevices: { getUserMedia: vi.fn() } });
  const container = doc.createElement('div');
  doc.body.appendChild(container);
  return { doc, win, container };
}

function makeKeyEvent(key: string, defaultPrevented = false) {
  let prevented = defaultPrevented;
  const preventDefault = vi.fn(() => { prevented = true; });
  return { type: 'keydown', key, get defaultPrevented() { return prevented; }, preventDefault, stopPropagation: vi.fn() };
}

function getButtonTag(html: string, pred: (chunk: string) => boolean): string {
  const found = (html.match(/<button\b[\s\S]*?<\/button>/g) ?? []).find(pred);
  if (!found) throw new Error('Matching <button> not found');
  return found;
}

afterEach(() => {
  scannerProbe.mounts = 0;
  scannerProbe.latestProps = null;
  restoreGlobals();
});

describe('Stage R31 — A-19 Camera Init/Cleanup, A-27 Scanner Tap Targets & A-24 Drawer Escape Guard', () => {
  it('A-19: keeps zxing_reader.wasm override, shows min-h-[200px] overlay while initializing, hides on playing, and stops MediaStream tracks on unmount', () => {
    expect(lazyQrCameraSrc).toContain("import zxingReaderWasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';");
    expect(lazyQrCameraSrc).toContain('setZXingModuleOverrides');
    expect(scannerProbe.overrides?.locateFile?.('zxing_reader.wasm')).toBe('/assets/zxing_reader.wasm');
    expect(scannerProbe.overrides?.locateFile?.('other.js')).toBe('other.js');

    const { container } = installMiniDom();
    const root = createRoot(container as unknown as HTMLElement);
    act(() => { root.render(React.createElement(LazyQrCamera)); });

    const wrapper = container.childNodes[0] as MiniEl;
    expect(wrapper.className).toContain('relative');
    expect(wrapper.className).toContain('min-h-[200px]');
    expect(wrapper.className).toContain('overflow-hidden');
    expect(wrapper.className).toContain('bg-black');

    const status = container.querySelector('[role="status"]');
    expect(status?.getAttribute('aria-live')).toBe('polite');
    expect(status?.textContent).toContain('Meminta izin kamera...');

    const video = container.querySelector('video')!;
    const stopVideo = vi.fn();
    const stopAudio = vi.fn();
    video.srcObject = new FakeMediaStream([{ kind: 'video', stop: stopVideo }, { kind: 'audio', stop: stopAudio }]);

    act(() => { video.dispatchEvent({ type: 'playing' }); });
    expect(container.querySelector('[role="status"]')).toBeNull();

    act(() => { root.unmount(); });
    expect(stopVideo).toHaveBeenCalledTimes(1);
    expect(stopAudio).toHaveBeenCalledTimes(1);
    expect(video.srcObject).toBeNull();
  });

  it('A-19: hides overlay on loadeddata/canplay/onScan, resets on overconstrained retry, stops stuck tracks on error, and retries cleanly', () => {
    for (const evName of ['loadeddata', 'canplay'] as const) {
      const { container } = installMiniDom();
      const root = createRoot(container as unknown as HTMLElement);
      act(() => { root.render(React.createElement(LazyQrCamera)); });
      expect(container.querySelector('[role="status"]')).not.toBeNull();
      act(() => { container.querySelector('video')!.dispatchEvent({ type: evName }); });
      expect(container.querySelector('[role="status"]')).toBeNull();
      act(() => { root.unmount(); });
      restoreGlobals();
    }

    const onDetected = vi.fn();
    const { container } = installMiniDom();
    const root = createRoot(container as unknown as HTMLElement);
    act(() => { root.render(React.createElement(LazyQrCamera, { onDetected })); });
    act(() => { scannerProbe.latestProps?.onScan?.([{ rawValue: 'ALR-R-000101' }]); });
    expect(onDetected).toHaveBeenCalledWith('ALR-R-000101');
    expect(container.querySelector('[role="status"]')).toBeNull();

    const firstVideo = container.querySelector('video')!;
    const stopFirst = vi.fn();
    firstVideo.srcObject = new FakeMediaStream([{ kind: 'video', stop: stopFirst }]);
    act(() => { scannerProbe.latestProps?.onError?.({ kind: 'overconstrained', message: 'OverconstrainedError' }); });
    expect(stopFirst).toHaveBeenCalledTimes(1);
    expect(firstVideo.srcObject).toBeNull();
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Meminta izin kamera...');

    const secondVideo = container.querySelector('video')!;
    const stopSecond = vi.fn();
    secondVideo.srcObject = new FakeMediaStream([{ kind: 'video', stop: stopSecond }]);
    act(() => { scannerProbe.latestProps?.onError?.({ kind: 'timeout', message: 'start timeout' }); });
    expect(stopSecond).toHaveBeenCalledTimes(1);
    expect(secondVideo.srcObject).toBeNull();
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(container.querySelector('[role="alert"]')).not.toBeNull();

    const retryBtn = container.querySelector('button')!;
    expect(retryBtn.className).toContain('min-h-11 sm:min-h-9');
    const propsKey = Object.keys(retryBtn).find((k) => k.startsWith('__reactProps$'))!;
    const onClick = (retryBtn as unknown as Record<string, { onClick?: () => void }>)[propsKey]?.onClick;
    act(() => { onClick?.(); });
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Meminta izin kamera...');
    act(() => { root.unmount(); });
  });

  it('A-27: enlarges ScannerModal Bersihkan (>=32px) and chip remove × (>=28px) tap targets with zero tiny buttons or truncate', () => {
    const html = renderToStaticMarkup(
      React.createElement(ScannerModal, {
        open: true, title: 'Scan Batch Roll', mode: 'staged_batch',
        initialStagedCodes: ['ALR-R-000101', 'ALR-R-000102'],
        onCommitBatch: () => undefined, onClose: () => undefined,
      }),
    );

    const clearBtn = getButtonTag(html, (b) => b.includes('Bersihkan'));
    expect(clearBtn).toContain('inline-flex');
    expect(clearBtn).toContain('min-h-11 sm:min-h-8');
    expect(clearBtn).toContain('items-center');
    expect(clearBtn).not.toMatch(/\btruncate\b|\bline-clamp-/);

    for (const qr of ['ALR-R-000101', 'ALR-R-000102']) {
      const removeBtn = getButtonTag(html, (b) => b.includes(`aria-label="Batal pilih ${qr}"`));
      expect(removeBtn).toContain('h-7 w-7');
      expect(removeBtn).not.toContain('h-5 w-5');
      expect(removeBtn).toContain('h-3.5 w-3.5');
    }

    const allButtons = html.match(/<button\b[^>]*>/g) ?? [];
    expect(allButtons.length).toBeGreaterThanOrEqual(7);
    for (const tag of allButtons) {
      expect(tag, `button must meet >=28px target: ${tag}`).toMatch(/\b(?:min-h-(?:8|9|10|11|12)|h-(?:7|8|9|10|11|12))\b/);
    }
    expect(scannerModalSrc).toContain('deferSingleSuccessTone');
  });

  it('A-24: desktop FgUnitInspectorDrawer ignores Escape when defaultPrevented or another dialog is open, and closes otherwise; mobile keeps dialog a11y', () => {
    const seed = createInitialAloraState();
    const onDesktopClose = vi.fn();
    const desktop = installMiniDom(true);
    const desktopRoot = createRoot(desktop.container as unknown as HTMLElement);
    act(() => {
      desktopRoot.render(React.createElement(FgUnitInspectorDrawer, { batch: seed.fgBatches[0], units: seed.fgUnits, onClose: onDesktopClose }));
    });
    expect(desktop.doc.querySelector('[role="dialog"]')).toBeNull();

    act(() => { desktop.win.dispatchEvent(makeKeyEvent('Escape', true)); });
    expect(onDesktopClose).not.toHaveBeenCalled();

    const topModal = desktop.doc.createElement('div');
    topModal.setAttribute('role', 'dialog');
    desktop.doc.body.appendChild(topModal);
    const underModalEv = makeKeyEvent('Escape', false);
    act(() => { desktop.win.dispatchEvent(underModalEv); });
    expect(onDesktopClose).not.toHaveBeenCalled();
    expect(underModalEv.preventDefault).not.toHaveBeenCalled();

    desktop.doc.body.removeChild(topModal);
    act(() => { desktop.win.dispatchEvent(makeKeyEvent('Enter', false)); });
    expect(onDesktopClose).not.toHaveBeenCalled();

    const cleanEsc = makeKeyEvent('Escape', false);
    act(() => { desktop.win.dispatchEvent(cleanEsc); });
    expect(cleanEsc.preventDefault).toHaveBeenCalledTimes(1);
    expect(onDesktopClose).toHaveBeenCalledTimes(1);
    act(() => { desktopRoot.unmount(); });
    restoreGlobals();

    const onMobileClose = vi.fn();
    const mobile = installMiniDom(false);
    const mobileRoot = createRoot(mobile.container as unknown as HTMLElement);
    act(() => {
      mobileRoot.render(React.createElement(FgUnitInspectorDrawer, { batch: seed.fgBatches[0], units: seed.fgUnits, onClose: onMobileClose }));
    });
    expect(mobile.doc.querySelector('[role="dialog"]')).not.toBeNull();
    act(() => { mobile.win.dispatchEvent(makeKeyEvent('Escape', false)); });
    expect(onMobileClose).toHaveBeenCalledTimes(1);
    act(() => { mobileRoot.unmount(); });

    expect(drawerSrc).toContain('useModalDialogA11y');
    expect(drawerSrc).toContain('OverflowMarqueeText');
  });
});
