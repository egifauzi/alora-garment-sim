import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface MockSubs { ready?: () => void; frame?: (ev: { currentFrame: number }) => void; complete?: () => void; error?: () => void; }
interface MockLottieHandle {
  animationItem?: { goToAndPlay: (f: number, isFrame?: boolean) => void; goToAndStop: (f: number, isFrame?: boolean) => void };
  seek: (f: number) => void; play: () => void; pause: () => void;
}
interface MockLottieProps { lottieRef?: { current: MockLottieHandle | null }; subscriptions?: MockSubs; }

const lottieProbe = vi.hoisted(() => ({
  mounts: 0, unmounts: 0, goToAndPlayCalls: 0, goToAndStopCalls: 0, latestSubs: null as MockSubs | null,
}));

vi.mock('lottie-react', () => {
  const LottieLight: React.FC<MockLottieProps> = (props) => {
    React.useEffect(() => {
      lottieProbe.mounts += 1;
      if (props.lottieRef) {
        props.lottieRef.current = {
          animationItem: {
            goToAndPlay: () => { lottieProbe.goToAndPlayCalls += 1; },
            goToAndStop: () => { lottieProbe.goToAndStopCalls += 1; },
          },
          seek: () => undefined, play: () => undefined, pause: () => undefined,
        };
      }
      return () => { lottieProbe.unmounts += 1; };
    }, []);
    lottieProbe.latestSubs = props.subscriptions ?? null;
    return React.createElement('div', { 'data-mock-lottie-light': 'true' });
  };
  return { LottieLight };
});

import { AtelierMicroLottie, getAtelierMicroLottieJson } from '../../components/shared';
import { auditGoLiveSecurityReadiness } from '../../config/runtimeMode';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { GoLiveSecurityGateCard } from '../../features/auth/GoLiveSecurityGateCard';
import { ProductionFlowInfographic } from '../../features/dashboard/ProductionFlowInfographic';
import { RoleWorkspaceHomeSection } from '../../features/dashboard/RoleWorkspaceHomeSection';
import { buildRoleWorkspaceHome } from '../roleWorkspaceBlueprint';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';
import { assertZeroConservationDrift } from '../../services/demoLedgerSync';
import { buildValuationInput } from '../../store/valuationMemoCache';
import { classifyCameraError } from '../../utils/cameraErrorHelper';
import { getEffectiveAllowedTabs } from '../../utils/formatters';

interface NodeDirEntry { name: string; isDirectory(): boolean; isFile(): boolean; }
interface NodeFs { readdirSync(d: string, o: { withFileTypes: true }): NodeDirEntry[]; readFileSync(p: string, e: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...s: string[]): string; resolve(...s: string[]): string; relative(from: string, to: string): string; }
interface NodeUrl { fileURLToPath(u: string): string; }
interface NodeCp { execSync(cmd: string, opts: { cwd: string; encoding: 'utf8' }): string; }
const importBuiltin = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

class MiniNode {
  nodeType: number; parentNode: MiniNode | null = null; childNodes: MiniNode[] = []; ownerDocument: MiniDoc | null = null;
  constructor(nodeType: number, doc: MiniDoc | null = null) { this.nodeType = nodeType; this.ownerDocument = doc; }
  get isConnected(): boolean { let cur: MiniNode | null = this; while (cur) { if (cur === this.ownerDocument?.body) return true; cur = cur.parentNode; } return false; }
  appendChild(c: MiniNode): MiniNode { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; c.ownerDocument = this.ownerDocument; this.childNodes.push(c); return c; }
  insertBefore(c: MiniNode, r: MiniNode | null): MiniNode {
    if (!r) return this.appendChild(c);
    if (c.parentNode) c.parentNode.removeChild(c);
    const i = this.childNodes.indexOf(r); c.parentNode = this; c.ownerDocument = this.ownerDocument;
    if (i === -1) this.childNodes.push(c); else this.childNodes.splice(i, 0, c);
    return c;
  }
  removeChild(c: MiniNode): MiniNode { const i = this.childNodes.indexOf(c); if (i !== -1) { this.childNodes.splice(i, 1); c.parentNode = null; } return c; }
}
class MiniText extends MiniNode { data: string; constructor(data: string, doc: MiniDoc | null) { super(3, doc); this.data = data; } }
class MiniElement extends MiniNode {
  tagName: string; nodeName: string; attrs = new Map<string, string>();
  listeners = new Map<string, Set<(e: unknown) => void>>(); style: Record<string, string> = {};
  constructor(tag: string, doc: MiniDoc | null) { super(1, doc); this.tagName = tag.toUpperCase(); this.nodeName = this.tagName; }
  setAttribute(k: string, v: string): void { this.attrs.set(k, String(v)); }
  getAttribute(k: string): string | null { return this.attrs.get(k) ?? null; }
  hasAttribute(k: string): boolean { return this.attrs.has(k); }
  removeAttribute(k: string): void { this.attrs.delete(k); }
  addEventListener(ev: string, fn: (e: unknown) => void): void { const s = this.listeners.get(ev) ?? new Set(); s.add(fn); this.listeners.set(ev, s); }
  removeEventListener(ev: string, fn: (e: unknown) => void): void { this.listeners.get(ev)?.delete(fn); }
  dispatchEvent(ev: { type: string; target?: unknown; currentTarget?: unknown; bubbles?: boolean }): boolean {
    ev.target ??= this; let cur: MiniNode | null = this;
    while (cur) { if (cur instanceof MiniElement) { ev.currentTarget = cur; for (const fn of cur.listeners.get(ev.type) ?? []) fn(ev); } cur = ev.bubbles ? cur.parentNode : null; }
    return true;
  }
  querySelectorAll(sel: string): MiniElement[] {
    const out: MiniElement[] = [];
    const attr = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(sel);
    const walk = (n: MiniNode) => {
      for (const c of n.childNodes) {
        if (c instanceof MiniElement) {
          const hit = attr ? (attr[2] !== undefined ? c.getAttribute(attr[1]) === attr[2] : c.hasAttribute(attr[1])) : c.tagName === sel.toUpperCase();
          if (hit) out.push(c);
          walk(c);
        }
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel: string): MiniElement | null { return this.querySelectorAll(sel)[0] ?? null; }
}
class MiniDoc {
  body: MiniElement; activeElement: MiniElement | null = null; defaultView: Record<string, unknown> = {}; listeners = new Map<string, Set<(e: unknown) => void>>();
  constructor() { this.body = new MiniElement('body', this); }
  createElement(tag: string): MiniElement { return new MiniElement(tag, this); }
  createElementNS(_ns: string, tag: string): MiniElement { return new MiniElement(tag, this); }
  createTextNode(t: string): MiniText { return new MiniText(t, this); }
  createComment(t: string): MiniNode { return new MiniText(`<!--${t}-->`, this); }
  addEventListener(ev: string, fn: (e: unknown) => void): void { const s = this.listeners.get(ev) ?? new Set(); s.add(fn); this.listeners.set(ev, s); }
  removeEventListener(ev: string, fn: (e: unknown) => void): void { this.listeners.get(ev)?.delete(fn); }
}

const origGlobals = {
  window: (globalThis as { window?: unknown }).window, document: (globalThis as { document?: unknown }).document,
  Node: (globalThis as { Node?: unknown }).Node, Element: (globalThis as { Element?: unknown }).Element,
  HTMLElement: (globalThis as { HTMLElement?: unknown }).HTMLElement,
  HTMLInputElement: (globalThis as { HTMLInputElement?: unknown }).HTMLInputElement,
  HTMLIFrameElement: (globalThis as { HTMLIFrameElement?: unknown }).HTMLIFrameElement,
  IntersectionObserver: (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver,
  IS_REACT_ACT_ENVIRONMENT: (globalThis as { IS_REACT_ACT_ENVIRONMENT?: unknown }).IS_REACT_ACT_ENVIRONMENT,
};
function installDom(): MiniDoc {
  const doc = new MiniDoc();
  const win = {
    document: doc, HTMLIFrameElement: MiniElement, HTMLInputElement: MiniElement,
    addEventListener: doc.addEventListener.bind(doc), removeEventListener: doc.removeEventListener.bind(doc),
    setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis),
    matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
  };
  doc.defaultView = win;
  Object.assign(globalThis, {
    window: win, document: doc, Node: MiniNode, Element: MiniElement, HTMLElement: MiniElement,
    HTMLInputElement: MiniElement, HTMLIFrameElement: MiniElement, IS_REACT_ACT_ENVIRONMENT: true,
  });
  return doc;
}

function collectFiles(fs: NodeFs, path: NodePath, dir: string, exts: readonly string[]): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '__tests__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(fs, path, full, exts));
    else if (entry.isFile() && exts.some((x) => entry.name.endsWith(x)) && !/\.test\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function findAllMediaBlocks(css: string, mediaHeader: string): string {
  const blocks: string[] = [];
  let pos = 0;
  while (pos < css.length) {
    const idx = css.indexOf(mediaHeader, pos);
    if (idx === -1) break;
    const open = css.indexOf('{', idx);
    if (open === -1) break;
    let depth = 0;
    for (let i = open; i < css.length; i += 1) {
      if (css[i] === '{') depth += 1;
      else if (css[i] === '}') {
        depth -= 1;
        if (depth === 0) { blocks.push(css.slice(open + 1, i)); pos = i + 1; break; }
      }
    }
    if (depth !== 0) break;
  }
  return blocks.join('\n');
}

afterEach(() => {
  for (const [k, v] of Object.entries(origGlobals)) {
    if (v === undefined) delete (globalThis as Record<string, unknown>)[k];
    else Object.defineProperty(globalThis, k, { configurable: true, value: v });
  }
  lottieProbe.mounts = 0; lottieProbe.unmounts = 0; lottieProbe.goToAndPlayCalls = 0; lottieProbe.goToAndStopCalls = 0; lottieProbe.latestSubs = null;
});

describe('S4 Gate 2 Challenger Adversarial Probes (F-20..F-23, E2, R2)', () => {
  it('F-20 probe: SVG fallback before ready, triggerSeq replay without unmount, external-only RoleWorkspace/Flow triggers & Lottie geometry', () => {
    const doc = installDom();
    let ioCb: ((entries: Array<{ isIntersecting: boolean; intersectionRatio: number }>) => void) | null = null;
    (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = class {
      constructor(cb: (entries: Array<{ isIntersecting: boolean; intersectionRatio: number }>) => void) { ioCb = cb; }
      observe() { /* noop */ }
      disconnect() { /* noop */ }
    };
    const container = doc.createElement('div');
    doc.body.appendChild(container);
    const root = createRoot(container as unknown as HTMLElement);
    act(() => { root.render(React.createElement(AtelierMicroLottie, { kind: 'fabric_roll', triggerOn: 'external', triggerSeq: 0 })); });
    const lottieHost = container.querySelector('[data-atelier-lottie="fabric_roll"]')!;
    const animWrap = lottieHost.childNodes[0] as MiniElement;
    const fallbackWrap = lottieHost.childNodes[1] as MiniElement;
    const firstLottieDomNode = container.querySelector('[data-mock-lottie-light="true"]');
    expect(firstLottieDomNode).not.toBeNull();
    expect(lottieHost.listeners.has('pointerenter')).toBe(false);
    expect(lottieHost.listeners.has('click')).toBe(false);
    expect([lottieProbe.mounts, lottieProbe.unmounts]).toEqual([1, 0]);
    act(() => {
      ioCb?.([{ isIntersecting: true, intersectionRatio: 0.6 }]);
      root.render(React.createElement(AtelierMicroLottie, { kind: 'fabric_roll', triggerOn: 'external', triggerSeq: 1 }));
    });
    expect(animWrap.getAttribute('class') ?? '').toContain('opacity-0');
    expect(fallbackWrap.getAttribute('class') ?? '').toContain('opacity-100');
    act(() => { lottieProbe.latestSubs?.ready?.(); });
    expect(lottieProbe.goToAndPlayCalls).toBe(1);
    expect(animWrap.getAttribute('class') ?? '').toContain('opacity-100');
    expect(fallbackWrap.getAttribute('class') ?? '').toContain('opacity-0');
    act(() => { lottieProbe.latestSubs?.complete?.(); });
    expect([lottieProbe.goToAndStopCalls, lottieProbe.mounts, lottieProbe.unmounts]).toEqual([1, 1, 0]);
    expect(container.querySelector('[data-mock-lottie-light="true"]')).toBe(firstLottieDomNode);
    expect(animWrap.getAttribute('class') ?? '').toContain('opacity-0');
    expect(fallbackWrap.getAttribute('class') ?? '').toContain('opacity-100');
    act(() => { root.render(React.createElement(AtelierMicroLottie, { kind: 'fabric_roll', triggerOn: 'external', triggerSeq: 2 })); });
    expect([lottieProbe.goToAndPlayCalls, lottieProbe.mounts, lottieProbe.unmounts]).toEqual([2, 1, 0]);
    expect(container.querySelector('[data-mock-lottie-light="true"]')).toBe(firstLottieDomNode);
    expect(animWrap.getAttribute('class') ?? '').toContain('opacity-100');
    act(() => { root.unmount(); });
    const rollDoc = getAtelierMicroLottieJson('fabric_roll');
    const boltLayer = rollDoc.layers.find((l) => l.nm === 'FabricBolt') as {
      shapes: Array<{ nm: string; it: Array<{ ty: string; ks?: { k?: { c?: boolean; v?: number[][] } } }> }>;
    };
    const boltShapes = boltLayer.shapes.find((s) => s.nm === 'Bolt')!.it.filter((x) => x.ty === 'sh');
    expect(boltShapes.length).toBe(4);
    expect([boltShapes[0].ks?.k?.c, boltShapes[1].ks?.k?.c, boltShapes[2].ks?.k?.c, boltShapes[3].ks?.k?.c]).toEqual([false, false, false, true]);
    expect(boltShapes[0].ks?.k?.v).toEqual([[11, 13], [33, 13]]);
    expect(boltShapes[1].ks?.k?.v).toEqual([[11, 29], [33, 29]]);
    const hangerDoc = getAtelierMicroLottieJson('garment_hanger');
    const hangerLayer = hangerDoc.layers.find((l) => l.nm === 'AtelierHanger') as { ks: { a: { k: number[] }; p: { k: number[] } } };
    expect(hangerLayer.ks.a.k).toEqual([24, 11, 0]);
    expect(hangerLayer.ks.p.k).toEqual([24, 11, 0]);
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const roleHome = buildRoleWorkspaceHome({
      viewer: owner, allowedTabs: getEffectiveAllowedTabs(owner, seed.companySettings.enablePayrollModule),
      enablePayrollModule: seed.companySettings.enablePayrollModule, fabricRolls: seed.fabricRolls,
      suratJalanReturs: seed.suratJalanReturs, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
      sewingAssignments: seed.sewingAssignments, qcInspections: seed.qcInspections, steamEntries: seed.steamEntries,
      fgBatches: seed.fgBatches, fgUnits: seed.fgUnits, customerReturns: seed.customerReturns,
      inventoryItems: seed.inventoryItems, minStockAlerts: [], pieceRateLedger: seed.pieceRateLedger,
      valuationReport: calculateFactoryValuation(buildValuationInput(seed)),
    });
    for (const showHeroBanner of [true, false]) {
      lottieProbe.mounts = 0; lottieProbe.unmounts = 0; lottieProbe.goToAndPlayCalls = 0;
      const homeRoot = createRoot(container as unknown as HTMLElement);
      act(() => {
        homeRoot.render(React.createElement(RoleWorkspaceHomeSection, {
          model: roleHome, viewerRole: 'owner', showHeroBanner, unitBalanced: true, onNavigateTab: () => undefined,
        }));
      });
      act(() => { lottieProbe.latestSubs?.ready?.(); });
      act(() => { lottieProbe.latestSubs?.complete?.(); });
      const childSpan = container.querySelector('[data-atelier-lottie="garment_hanger"]')!;
      expect(childSpan.listeners.has('pointerenter')).toBe(false);
      expect(childSpan.listeners.has('click')).toBe(false);
      const beforeCalls = lottieProbe.goToAndPlayCalls;
      act(() => { childSpan.dispatchEvent({ type: 'click', bubbles: true }); });
      expect(lottieProbe.goToAndPlayCalls - beforeCalls).toBe(1);
      act(() => { homeRoot.unmount(); });
    }
    const flowRoot = createRoot(container as unknown as HTMLElement);
    act(() => {
      flowRoot.render(React.createElement(ProductionFlowInfographic, {
        readyRollCount: 4, readyYards: 240, pendingScanRolls: 0, quarantineRollCount: 0,
        cutPcs: 100, activeSpkCount: 2, preQcPcs: 20, transitPcs: 10, fgTotalPcs: 70,
        fgGradeA: 65, fgGradeB: 5, shippedPcs: 0, allowedTabs: ['dashboard', 'gudang_kain', 'produksi_cutting_jahit', 'gudang_jadi'],
        onNavigateTab: () => undefined,
      }));
    });
    const flowLotties = container.querySelectorAll('[data-atelier-lottie]');
    expect(flowLotties.length).toBe(3);
    for (const el of flowLotties) { expect(el.listeners.has('pointerenter')).toBe(false); expect(el.listeners.has('click')).toBe(false); }
    act(() => { flowRoot.unmount(); });
  });

  it('F-21 & F-22 probe: index.css media nesting, zero unprefixed max-h-[65vh], zero slate-*, zero JSX ->, and zero min-h-8/9 on mobile S4 buttons', async () => {
    const [fs, path, url, cp] = await Promise.all([
      importBuiltin<NodeFs>('node:fs'), importBuiltin<NodePath>('node:path'),
      importBuiltin<NodeUrl>('node:url'), importBuiltin<NodeCp>('node:child_process'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const repoRoot = path.resolve(srcRoot, '..');
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');

    expect(css).not.toMatch(/\.alora-tactile-surface\s*:(active|hover)/);
    expect(findAllMediaBlocks(css, '@media (hover: hover) {')).toContain('.alora-tactile-card:hover');
    expect(findAllMediaBlocks(css, '@media (min-width: 768px) {')).toContain('.md\\:max-h-\\[65vh\\]');
    expect(findAllMediaBlocks(css, '@media (min-width: 1024px) {')).toContain('.alora-odd-last-full-lg');

    const uiFiles = [
      ...collectFiles(fs, path, path.join(srcRoot, 'components'), ['.ts', '.tsx']),
      ...collectFiles(fs, path, path.join(srcRoot, 'features'), ['.ts', '.tsx']),
    ];
    for (const f of uiFiles) {
      const content = fs.readFileSync(f, 'utf8');
      const rel = path.relative(repoRoot, f).replace(/\\/g, '/');
      expect(content, `${rel} unprefixed max-h-[65vh] overflow-y-auto`).not.toMatch(/(?<![a-z0-9:-])max-h-\[65vh\]\s+overflow-y-auto/);
      expect(content, `${rel} slate-* class`).not.toMatch(/(bg|text|border)-slate-\d+/);
      if (f.endsWith('.tsx')) {
        expect(content, `${rel} -&gt;`).not.toContain('-&gt;');
        const cleaned = content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
        expect(cleaned, `${rel} UI ->`).not.toMatch(/["'`][^"'`\n]*->[^"'`\n]*["'`]|>[^<\n]*->[^<\n]*</);
      }
    }

    const changedS4Ui = cp.execSync('git diff --name-only --diff-filter=d 7a34768 -- src/components src/features', { cwd: repoRoot, encoding: 'utf8' })
      .trim().split(/\r?\n/).filter(Boolean);
    const mobileTapViolations: string[] = [];
    for (const rel of changedS4Ui) {
      const lines = fs.readFileSync(path.join(repoRoot, rel), 'utf8').split(/\r?\n/);
      let desktopOnly = false;
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        if (/\bhidden\b[^"'\n]*\b(?:md|lg):block\b/.test(line)) desktopOnly = true;
        const isDesktopBranch = line.includes("? '") && line.includes("'min-h-9'");
        if (!desktopOnly && !isDesktopBranch && /(?<![a-z0-9:-])min-h-[89]\b/.test(line)) {
          mobileTapViolations.push(`${rel}:${i + 1}`);
        }
      }
    }
    expect(mobileTapViolations, 'Updated S4 mobile buttons with <44px tap target (min-h-8/min-h-9)').toEqual([]);
  });

  it('F-23 & R2 preservation probe: wholeSystemFlowData R27 clean copy (zero Karantina/jargon + kamus tab), jargon-free audit, cameraErrorHelper, GoLive 6 SQL strings, Ringkas/Kaya Rp 0', async () => {
    const [fs, path, url] = await Promise.all([
      importBuiltin<NodeFs>('node:fs'), importBuiltin<NodePath>('node:path'),
      importBuiltin<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');

    // R27 intentionally updated wholeSystemFlowData.ts to remove "Karantina" & developer jargon, update BP-* rack examples, and add the 'kamus' tab.
    const flowDataSrc = fs.readFileSync(path.join(srcRoot, 'features/dashboard/wholeSystemFlowData.ts'), 'utf8');
    expect(flowDataSrc).toContain("'kamus'");
    expect(flowDataSrc).not.toMatch(/karantina/i);
    expect(flowDataSrc).not.toMatch(/extra_capabilities|titik_kancing|return_from_spk/);

    const seed = createInitialAloraState();
    const audit = auditGoLiveSecurityReadiness({
      users: seed.users, companySettings: seed.companySettings, buildDevFlag: true, isCloudLedgerActive: false,
    });
    const auditText = audit.checklist.map((c) => `${c.label} ${c.detail}`).join(' ');
    expect(auditText).not.toMatch(/VITE_ENABLE_DEV_PANEL|bypass login dev\/9999|lokal browser/i);

    const camInsecure = classifyCameraError(new Error('insecure'), { isSecureContext: false });
    const camPermIos = classifyCameraError({ name: 'NotAllowedError' }, { isStandalone: true, userAgent: 'iPhone' });
    const camPermMac = classifyCameraError({ name: 'NotAllowedError' }, { userAgent: 'Mozilla/5.0 Macintosh Safari/605.1.15' });
    expect(camInsecure.message.toLowerCase()).toContain('https');
    expect(camPermIos.steps.join(' ')).toContain('Pengaturan');
    expect(camPermMac.steps.join(' ')).toContain('Safari');

    const gateHtmlCutover = renderToStaticMarkup(React.createElement(GoLiveSecurityGateCard, {
      users: seed.users, companySettings: seed.companySettings, isCloudLedgerActive: true, supabaseAuthEnabled: true,
      onUpdateCompanySettings: () => ({ ok: true, message: 'ok' }), onJumpToUsers: () => undefined, onFeedback: () => undefined,
    })).replace(/&#x27;/g, "'");
    for (const s3Req of [
      "SELECT alora_demo.set_go_live_security_mode(TRUE, FALSE, 'Owner Demo Lock');",
      'Salin Perintah SQL Tahap 1',
      'require_authenticated_rpc = TRUE',
      'VITE_ENABLE_SUPABASE_AUTH=true',
      "SELECT alora_demo.set_go_live_security_mode(TRUE, TRUE, 'Owner Cutover');",
      'Salin Perintah SQL Tahap 2',
    ]) {
      expect(gateHtmlCutover).toContain(s3Req);
    }

    for (const [dataset, expectedRp, expectedPcs] of [
      [seed, 18_074_200, 150],
      [createRichDemoAloraState(), RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS],
    ] as const) {
      expect(assertZeroConservationDrift(dataset).ok).toBe(true);
      const val = calculateFactoryValuation(buildValuationInput(dataset));
      expect(val.conservationDriftExactRp).toBe(0);
      expect(getReconciledAssetDisplayBuckets(val).totalFactoryAssetRp).toBe(expectedRp);
      expect(dataset.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(expectedPcs);
    }

    const selfLines = fs.readFileSync(url.fileURLToPath(import.meta.url), 'utf8').split(/\r?\n/).length;
    expect(selfLines).toBeLessThanOrEqual(400);
  });
});
