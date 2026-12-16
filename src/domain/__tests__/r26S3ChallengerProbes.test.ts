import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuditSyncAlertBanner } from '../../components/shared/AuditSyncAlertBanner';
import { auditGoLiveSecurityReadiness } from '../../config/runtimeMode';
import { createInitialAloraState } from '../../data/seedIndex';
import { ManageFabricTypesModal } from '../../features/gudang-kain/ManageFabricTypesModal';
import { CuttingMatrixCard } from '../../features/produksi-wip/CuttingMatrixCard';
import { SpkMonitoringTable } from '../../features/spk-koordinator/SpkMonitoringTable';
import type { AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import { createSupabaseAuditRpcTransport, redactFinancialAuditSummary, syncAuditEntryViaRpc } from '../../services/auditLogSync';
import { createDemoLedgerSession, createSupabaseDemoLedgerTransport } from '../../services/demoLedgerSync';
import { GO_LIVE_AUTH_REQUIRED_MESSAGE } from '../../services/supabaseAuthBridge';
import { DEV_SESSION_EVICTED_MESSAGE, INACTIVE_SESSION_LOGOUT_MESSAGE, resolveActiveSessionGuard } from '../../store/authSessionHelpers';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { FabricType, ProductionSpk, SpkMotifItem } from '../../types';

interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...s: string[]): string; resolve(...s: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }
const importNode = async <T,>(s: string): Promise<T> => (await import(/* @vite-ignore */ s)) as T;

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
  contains(o: MiniNode | null): boolean { let cur = o; while (cur) { if (cur === this) return true; cur = cur.parentNode; } return false; }
  get textContent(): string { return this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v: string) { this.childNodes = v ? [new MiniText(v, this.ownerDocument)] : []; }
}
class MiniText extends MiniNode {
  data: string;
  constructor(data: string, doc: MiniDoc | null) { super(3, doc); this.data = data; }
  override get textContent(): string { return this.data; }
  override set textContent(v: string) { this.data = v; }
  set nodeValue(v: string) { this.data = v; }
  get nodeValue(): string { return this.data; }
}
class MiniElement extends MiniNode {
  tagName: string; nodeName: string; attrs = new Map<string, string>();
  listeners = new Map<string, Set<(e: unknown) => void>>();
  style: Record<string, string> = {}; tabIndex = 0; value = ''; disabled = false;
  type = ''; name = ''; readOnly = false; offsetParent: MiniElement | null = this;
  constructor(tag: string, doc: MiniDoc | null) { super(1, doc); this.tagName = tag.toUpperCase(); this.nodeName = this.tagName; }
  setAttribute(k: string, v: string): void {
    const val = String(v); this.attrs.set(k, val);
    if (k === 'disabled') this.disabled = true; else if (k === 'value') this.value = val;
    else if (k === 'type') this.type = val; else if (k === 'name') this.name = val;
  }
  getAttribute(k: string): string | null { return this.attrs.get(k) ?? null; }
  hasAttribute(k: string): boolean { return this.attrs.has(k); }
  removeAttribute(k: string): void { this.attrs.delete(k); if (k === 'disabled') this.disabled = false; }
  addEventListener(ev: string, fn: (e: unknown) => void): void { const s = this.listeners.get(ev) ?? new Set(); s.add(fn); this.listeners.set(ev, s); }
  removeEventListener(ev: string, fn: (e: unknown) => void): void { this.listeners.get(ev)?.delete(fn); }
  dispatchEvent(ev: { type: string; target?: unknown; currentTarget?: unknown; bubbles?: boolean; preventDefault?: () => void; stopPropagation?: () => void }): boolean {
    ev.target ??= this; let cur: MiniNode | null = this;
    while (cur) { if (cur instanceof MiniElement) { ev.currentTarget = cur; for (const fn of cur.listeners.get(ev.type) ?? []) fn(ev); } cur = ev.bubbles ? cur.parentNode : null; }
    return true;
  }
  focus(): void { if (this.ownerDocument) this.ownerDocument.activeElement = this; }
  blur(): void { if (this.ownerDocument?.activeElement === this) this.ownerDocument.activeElement = null; }
  click(): void {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', bubbles: true, preventDefault: () => undefined, stopPropagation: () => undefined });
    if (this.tagName === 'BUTTON' && (!this.type || this.type === 'submit')) {
      this.closest('form')?.dispatchEvent({ type: 'submit', bubbles: true, preventDefault: () => undefined, stopPropagation: () => undefined });
    }
  }
  closest(sel: string): MiniElement | null { let cur: MiniNode | null = this; while (cur) { if (cur instanceof MiniElement && matchesSimple(cur, sel)) return cur; cur = cur.parentNode; } return null; }
  querySelectorAll<T = MiniElement>(sel: string): T[] {
    const parts = sel.split(',').map((s) => s.trim()).filter(Boolean); const out: MiniElement[] = [];
    const walk = (n: MiniNode) => { for (const c of n.childNodes) if (c instanceof MiniElement) { if (parts.some((p) => matchesSimple(c, p))) out.push(c); walk(c); } };
    walk(this); return out as unknown as T[];
  }
  querySelector<T = MiniElement>(sel: string): T | null { return this.querySelectorAll<T>(sel)[0] ?? null; }
  getBoundingClientRect() { return { top: 150, bottom: 200, left: 0, right: 100, width: 100, height: 50 }; }
  getClientRects() { return [this.getBoundingClientRect()]; }
  scrollIntoView() { return undefined; }
  scrollTo() { return undefined; }
}
class MiniIframeElement extends MiniElement {}
class MiniInputElement extends MiniElement {}
function matchesSimple(el: MiniElement, sel: string): boolean {
  if (sel.includes(':not(')) { const b = sel.split(':not(')[0].trim(); return (!b || matchesSimple(el, b)) && !el.disabled && !el.hasAttribute('disabled') && !el.hasAttribute('hidden'); }
  const attr = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(sel);
  return attr ? (attr[2] !== undefined ? el.getAttribute(attr[1]) === attr[2] : el.hasAttribute(attr[1])) : el.tagName === sel.toUpperCase();
}
class MiniDoc {
  body: MiniElement; activeElement: MiniElement | null = null; visibilityState = 'visible';
  defaultView: Record<string, unknown> = {}; listeners = new Map<string, Set<(e: unknown) => void>>();
  constructor() { this.body = new MiniElement('body', this); }
  createElement(tag: string): MiniElement { return new MiniElement(tag, this); }
  createElementNS(_ns: string, tag: string): MiniElement { return new MiniElement(tag, this); }
  createTextNode(t: string): MiniText { return new MiniText(t, this); }
  createComment(t: string): MiniNode { return new MiniText(`<!--${t}-->`, this); }
  getElementById(id: string): MiniElement | null { return this.body.querySelector(`[id="${id}"]`); }
  addEventListener(ev: string, fn: (e: unknown) => void): void { const s = this.listeners.get(ev) ?? new Set(); s.add(fn); this.listeners.set(ev, s); }
  removeEventListener(ev: string, fn: (e: unknown) => void): void { this.listeners.get(ev)?.delete(fn); }
}

const origGlobals = {
  window: (globalThis as { window?: unknown }).window, document: (globalThis as { document?: unknown }).document,
  Node: (globalThis as { Node?: unknown }).Node, Element: (globalThis as { Element?: unknown }).Element,
  HTMLElement: (globalThis as { HTMLElement?: unknown }).HTMLElement, HTMLInputElement: (globalThis as { HTMLInputElement?: unknown }).HTMLInputElement,
  HTMLIFrameElement: (globalThis as { HTMLIFrameElement?: unknown }).HTMLIFrameElement,
  IS_REACT_ACT_ENVIRONMENT: (globalThis as { IS_REACT_ACT_ENVIRONMENT?: unknown }).IS_REACT_ACT_ENVIRONMENT,
};
function installMiniDom(): MiniDoc {
  const doc = new MiniDoc();
  const win = {
    document: doc, HTMLIFrameElement: MiniIframeElement, HTMLInputElement: MiniInputElement,
    addEventListener: doc.addEventListener.bind(doc), removeEventListener: doc.removeEventListener.bind(doc),
    setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis),
    setInterval: globalThis.setInterval.bind(globalThis), clearInterval: globalThis.clearInterval.bind(globalThis),
    requestAnimationFrame: (cb: () => void) => setTimeout(cb, 0) as unknown as number, cancelAnimationFrame: (id: number) => clearTimeout(id),
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', position: 'static' }),
    matchMedia: () => ({ matches: true }), location: { href: 'http://localhost/' },
  };
  doc.defaultView = win;
  Object.assign(globalThis, {
    window: win, document: doc, Node: MiniNode, Element: MiniElement, HTMLElement: MiniElement,
    HTMLInputElement: MiniInputElement, HTMLIFrameElement: MiniIframeElement, IS_REACT_ACT_ENVIRONMENT: true,
  });
  return doc;
}
afterEach(() => {
  vi.useRealTimers();
  for (const [k, v] of Object.entries(origGlobals)) {
    if (v === undefined) delete (globalThis as Record<string, unknown>)[k];
    else Object.defineProperty(globalThis, k, { configurable: true, value: v });
  }
});

describe('S3 Gate 2 Challenger Adversarial Probes (F-17..F-19)', () => {
  it('F-17 probe 1: GO_LIVE_AUTH_REQUIRED & CUTOVER_BLOCKED_NO_AUTH_OWNER in ledger & audit sync', async () => {
    const authErrClient = { rpc: vi.fn(async () => ({ data: null, error: { message: 'GO_LIVE_AUTH_REQUIRED', code: '42501' } })) } as unknown as Parameters<typeof createSupabaseDemoLedgerTransport>[0];
    const ledgerTransport = createSupabaseDemoLedgerTransport(authErrClient)!;
    const notices: Array<{ title?: string; message?: string } | null> = [];
    const session = createDemoLedgerSession({
      transport: ledgerTransport, initialDataset: createInitialAloraState(),
      onStateChange: (s) => notices.push(s.cloudNotice), onApplyRemoteSnapshot: () => undefined, onApplyDatasetOnly: () => undefined,
    });
    expect(await session.boot()).toBe(false);
    expect(notices.at(-1)?.title).toBe('Autentikasi Server Diperlukan');
    expect(notices.at(-1)?.message).toBe(GO_LIVE_AUTH_REQUIRED_MESSAGE);
    const saveRes = await ledgerTransport.saveLedger({
      expectedVersion: 1, expectedResetEpoch: 1, dataset: createInitialAloraState(), actorName: 'Salas', actorRole: 'owner', actionLabel: 'SAVE',
    });
    expect(saveRes.ok).toBe(false);
    if (!saveRes.ok) expect(saveRes.errorMessage).toBe(GO_LIVE_AUTH_REQUIRED_MESSAGE);

    const cutoverClient = { rpc: vi.fn(async () => ({ data: null, error: { message: 'CUTOVER_BLOCKED_NO_AUTH_OWNER: missing owner', code: '22023' } })) } as unknown as Parameters<typeof createSupabaseAuditRpcTransport>[0];
    const auditRes = await syncAuditEntryViaRpc(createSupabaseAuditRpcTransport(cutoverClient)!, {
      id: 'a1', actorName: 'Salas', actorRole: 'owner', actionCode: 'CREATE_SPK', entityType: 'spks', entityId: 'spk-1', summary: 'Buat SPK-1', createdAt: '2026-12-16T10:00:00+07:00',
    });
    expect(auditRes.ok).toBe(false);
    if (!auditRes.ok) expect(auditRes.errorMessage).toContain('CUTOVER_BLOCKED_NO_AUTH_OWNER');
  });

  it('F-17 probe 2: empty pinCode, UUID/email session reconciliation, dev-session eviction & SQL static safety', async () => {
    const base = createInitialAloraState();
    const scrubbed = base.users.map((u) => ({ ...u, pinCode: '' }));
    const withoutAuth = auditGoLiveSecurityReadiness({
      users: scrubbed, companySettings: { ...base.companySettings, goLiveLockdown: true },
      buildDevFlag: false, isCloudLedgerActive: true, supabaseAuthEnabled: false,
    });
    expect(withoutAuth.weakPinUsers.length).toBe(scrubbed.filter((u) => u.isActive).length);
    expect(withoutAuth.readyForGoLive).toBe(false);

    const withAuth = auditGoLiveSecurityReadiness({
      users: scrubbed, companySettings: { ...base.companySettings, goLiveLockdown: true },
      buildDevFlag: true, isCloudLedgerActive: true, supabaseAuthEnabled: true,
    });
    expect(withAuth.weakPinUsers).toEqual([]);
    expect(withAuth.devPanelActive).toBe(false);
    expect(withAuth.readyForGoLive).toBe(true);

    const ownerSeed = base.users.find((u) => u.id === 'usr-owner-salas')!;
    const uuidMatch = resolveActiveSessionGuard({
      currentUserId: '550e8400-e29b-41d4-a716-446655440000', users: base.users, isCloudLedgerActive: true,
      cloudStatus: 'synced', cloudHydrated: true, isSupabaseAuthEnabled: true, authenticatedAuthEmail: ownerSeed.email.toUpperCase(),
    });
    expect(uuidMatch.shouldEvictSession).toBe(false);
    expect(uuidMatch.activeUser?.id).toBe('usr-owner-salas');

    const uuidInactive = resolveActiveSessionGuard({
      currentUserId: '550e8400-e29b-41d4-a716-446655440000',
      users: base.users.map((u) => (u.id === 'usr-owner-salas' ? { ...u, isActive: false } : u)),
      isCloudLedgerActive: true, cloudStatus: 'synced', cloudHydrated: true, isSupabaseAuthEnabled: true, authenticatedAuthEmail: ownerSeed.email,
    });
    expect(uuidInactive.shouldEvictSession).toBe(true);
    expect(uuidInactive.logoutNotice).toBe(INACTIVE_SESSION_LOGOUT_MESSAGE);

    for (const override of [{ effectiveDevToolsEnabled: false }, { isSupabaseAuthEnabled: true }]) {
      const evicted = resolveActiveSessionGuard({
        currentUserId: ownerSeed.id, users: base.users, isCloudLedgerActive: false, cloudStatus: 'idle',
        isDevSession: true, effectiveDevToolsEnabled: true, isSupabaseAuthEnabled: false, ...override,
      });
      expect(evicted.shouldEvictSession).toBe(true);
      expect(evicted.activeUser).toBeNull();
      expect(evicted.logoutNotice).toBe(DEV_SESSION_EVICTED_MESSAGE);
    }

    const [fs, path, url] = await Promise.all([importNode<NodeFs>('node:fs'), importNode<NodePath>('node:path'), importNode<NodeUrl>('node:url')]);
    const rootDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');
    for (const sqlRel of ['supabase/migrations/20261216180000_s3_safe_go_live_auth_cutover.sql', 'supabase/schema.sql']) {
      const sql = fs.readFileSync(path.join(rootDir, sqlRel), 'utf8');
      expect((sql.match(/\$\$/g) ?? []).length % 2, `${sqlRel} $$ balance`).toBe(0);
      expect((sql.match(/\$func\$/g) ?? []).length % 2, `${sqlRel} $func$ balance`).toBe(0);
      expect(sql.split(/\r?\n/).filter((l) => !l.trim().startsWith('--')).join('\n')).not.toMatch(/set_go_live_security_mode\s*\(\s*TRUE\s*,\s*TRUE/i);
      expect(sql).toContain('SET search_path = public,');
      expect(sql).toContain('REVOKE ALL ON FUNCTION');
      expect(sql).toContain('GRANT EXECUTE ON FUNCTION');
    }
  });

  it('F-18 probe: redacts supplier price notes & prevents financial/count/error leaks in AuditSyncAlertBanner', () => {
    for (const n of [
      'Konfirmasi harga faktur 2 roll @ Rp 25.000/yard — naik dari 1500 ke 2500/yard',
      'Konfirmasi harga faktur roll R-01 — diskon 15%',
      'Harga faktur roll R-01 (alasan: harga beli naik)',
    ]) {
      expect(redactFinancialAuditSummary(n, false)).not.toMatch(/1500|2500|25\.000|15%|harga beli naik|Rp/i);
    }
    const base = createInitialAloraState();
    const queue = [
      {
        entry: { id: 'pay-1', actorName: 'Rina', actorRole: 'admin_finance' as const, actionCode: 'COMMIT_PAYROLL', entityType: 'payroll_runs', entityId: 'pr-1', summary: 'Bayar payroll Rp 9.800.000', createdAt: '2026-12-16T10:00:00+07:00' },
        status: 'failed' as const, errorMessage: 'Gagal simpan payroll Rp 9.800.000', attempts: 1, updatedAt: '2026-12-16T10:00:00+07:00',
      },
      ...Array.from({ length: 7 }, (_, i) => ({
        entry: { id: `spk-${i}`, actorName: 'Budi', actorRole: 'koordinator_produksi' as const, actionCode: 'CREATE_SPK', entityType: 'spks', entityId: `spk-${i}`, summary: `Buat SPK-${i + 1}`, createdAt: '2026-12-16T10:01:00+07:00' },
        status: 'failed' as const, errorMessage: `Timeout SPK-${i + 1}`, attempts: 1, updatedAt: '2026-12-16T10:01:00+07:00',
      })),
    ];
    const storageMap = new Map<string, string>([
      ['alora_garment_sim_session_user_v1', base.users.find((u) => u.role === 'admin_gudang')!.id],
      ['alora_garment_audit_sync_queue_v1', JSON.stringify(queue)],
    ]);
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { localStorage: { getItem: (k: string) => storageMap.get(k) ?? null, setItem: (k: string, v: string) => storageMap.set(k, v), removeItem: (k: string) => storageMap.delete(k) } },
    });
    const html = renderToStaticMarkup(React.createElement(AloraStoreProvider, {
      demoLedgerTransport: null, auditRpcTransport: async () => ({ data: null, error: { message: 'Timeout' } }),
      children: React.createElement(AuditSyncAlertBanner),
    }));
    expect(html).not.toContain('9.800.000');
    expect(html).not.toContain('COMMIT_PAYROLL');
    expect(html).toContain('+1 catatan audit lainnya');
    expect(html).not.toContain('+2 catatan audit lainnya');
  });

  it('F-19 probe: real createRoot/act mount keeps ConfirmDialog & drafts intact through 1500ms latency + VERSION_CONFLICT', async () => {
    vi.useFakeTimers();
    const doc = installMiniDom();
    const container = doc.createElement('div');
    doc.body.appendChild(container);
    const root = createRoot(container as unknown as Element);

    const base = createInitialAloraState();
    const spk: ProductionSpk = { ...base.spks[0], id: 'spk-probe-1', spkCode: 'SPK-PROBE-1', status: 'planned' };
    const motifs: SpkMotifItem[] = [{ ...base.spkMotifs[0], id: 'sm-probe-1', spkId: spk.id, totalCutPcs: 0, sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 } }];
    const delayedRejectConfirm = (): AfterServerConfirmFn => (_ok, onRejected) => {
      setTimeout(() => onRejected?.('Data bentrok (VERSION_CONFLICT)'), 1500);
    };
    const triggerChange = (el: MiniElement, val: string) => {
      const rp = Object.keys(el).find((k) => k.startsWith('__reactProps$'))!;
      (el as unknown as Record<string, { onChange?: (e: { target: { value: string } }) => void }>)[rp].onChange?.({ target: { value: val } });
    };

    // 1. SpkMonitoringTable + SpkMonitoringDesktopCards cancel & paused-resume optimistic flip + revert
    let currentSpk: ProductionSpk = spk;
    const renderSpk = async () => act(async () => {
      root.render(React.createElement(SpkMonitoringTable, {
        spks: [currentSpk], spkMotifs: motifs, models: base.models, fabricMotifs: base.fabricMotifs,
        fabricRolls: [], sewingAssignments: [], buttoningAssignments: [], qcInspections: [],
        steamEntries: [], fgBatches: [], canWriteSpk: true, afterServerConfirm: delayedRejectConfirm(),
        onCancelSpk: ({ spkId }) => { currentSpk = { ...currentSpk, id: spkId, status: 'cancelled' }; return { ok: true, message: 'Batal', data: currentSpk }; },
        onResumePausedSpk: ({ spkId }) => { currentSpk = { ...currentSpk, id: spkId, status: 'cutting' }; return { ok: true, message: 'Lanjut', data: currentSpk }; },
      }));
    });
    await renderSpk();
    await act(async () => container.querySelectorAll('button').find((b) => b.textContent.includes('Batalkan SPK'))!.click());
    await act(async () => triggerChange(container.querySelectorAll('input').find((i) => i.name.startsWith('cancelSpkReason_'))!, 'Revisi PO'));
    await act(async () => container.querySelectorAll('button').find((b) => b.textContent.includes('Lanjut Batalkan SPK'))!.click());
    await act(async () => container.querySelector('[role="dialog"]')!.querySelectorAll('button').at(-1)!.click());
    await renderSpk();
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.textContent).toContain('Menyimpan...');
    currentSpk = { ...currentSpk, status: 'planned' };
    await act(async () => { vi.advanceTimersByTime(500); });
    await renderSpk();
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.textContent).toContain('VERSION_CONFLICT');

    currentSpk = { ...spk, status: 'ditunda_kain_cacat', pauseReason: 'Kain cacat' };
    await renderSpk();
    await act(async () => container.querySelectorAll('button').find((b) => b.textContent.includes('Lanjutkan SPK'))!.click());
    await act(async () => container.querySelector('[role="dialog"]')!.querySelectorAll('button').at(-1)!.click());
    await renderSpk();
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.textContent).toContain('Menyimpan...');
    currentSpk = { ...spk, status: 'ditunda_kain_cacat', pauseReason: 'Kain cacat' };
    await act(async () => { vi.advanceTimersByTime(500); });
    await renderSpk();
    expect(container.textContent).toContain('VERSION_CONFLICT');

    // 2. CuttingMatrixCard draft preservation through 1500ms latency + revert
    let currentMotifs: SpkMotifItem[] = [motifs[0]];
    const renderCut = async () => act(async () => {
      root.render(React.createElement(CuttingMatrixCard, {
        canWrite: true, activeSpk: { ...spk, status: 'cutting' }, motifsInSpk: currentMotifs,
        fabricMotifs: base.fabricMotifs, fabricRolls: [], remnantPermakStocks: base.remnantPermakStocks,
        afterServerConfirm: delayedRejectConfirm(), onFeedback: () => undefined,
        onSaveCuttingBreakdown: ({ spkMotifId, sizeCutBreakdown }) => {
          currentMotifs = currentMotifs.map((m) => (m.id === spkMotifId ? { ...m, sizeCutBreakdown } : m));
          return { ok: true, message: 'Tersimpan' };
        },
      }));
    });
    await renderCut();
    await act(async () => triggerChange(container.querySelectorAll('input').find((i) => i.name.endsWith('_S'))!, '77'));
    await act(async () => container.querySelectorAll('button').find((b) => b.textContent.includes('Simpan'))!.click());
    await act(async () => container.querySelector('[role="dialog"]')!.querySelectorAll('button').at(-1)!.click());
    await renderCut();
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    currentMotifs = [motifs[0]];
    await act(async () => { vi.advanceTimersByTime(500); });
    await renderCut();
    expect(container.textContent).toContain('VERSION_CONFLICT');
    expect(container.querySelectorAll('input').find((i) => i.name.endsWith('_S'))!.value).toBe('77');

    // 3. ManageFabricTypesModal blocked delete & 1500ms ConfirmDialog survival
    const onDeleteSpy = vi.fn(() => ({ ok: true, message: 'Dihapus' }));
    const ftUsed = base.fabricTypes[0];
    const ftUnused: FabricType = { id: 'ft-unused', code: 'TST', name: 'Unused Test', isActive: true, createdAt: '2026-12-16T00:00:00Z' };
    let typesList: FabricType[] = [ftUsed, ftUnused];
    const renderModal = async () => act(async () => {
      root.render(React.createElement(ManageFabricTypesModal, {
        open: true, fabricTypes: typesList, fabricMotifs: base.fabricMotifs,
        onDeleteFabricType: (id) => { onDeleteSpy(); typesList = typesList.filter((t) => t.id !== id); return { ok: true, message: 'Dihapus' }; },
        onSetFabricTypeActive: () => ({ ok: true, message: 'OK' }), onAddFabricType: () => ({ ok: true, message: 'OK' }),
        onNotify: () => undefined, onClose: () => undefined, afterServerConfirm: delayedRejectConfirm(),
      }));
    });
    await renderModal();
    const deleteBtns = container.querySelectorAll('button').filter((b) => b.textContent.trim() === 'Hapus');
    await act(async () => deleteBtns[0].click());
    expect(onDeleteSpy).not.toHaveBeenCalled();
    expect(container.textContent).toContain('tidak dapat dihapus');
    await act(async () => deleteBtns[1].click());
    await act(async () => container.querySelectorAll('button').find((b) => b.textContent.includes('Hapus Permanen'))!.click());
    await renderModal();
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(container.textContent).toContain('Menyimpan...');
    typesList = [ftUsed, ftUnused];
    await act(async () => { vi.advanceTimersByTime(500); });
    await renderModal();
    expect(container.textContent).toContain('VERSION_CONFLICT');
    await act(async () => root.unmount());
  });
});
