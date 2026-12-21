import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../components/shared/AtelierMicroLottie', () => ({
  AtelierMicroLottie: () => null,
}));
import { createBlankAloraState, createInitialAloraState } from '../../data/seedIndex';
import { AksesorisPage } from '../../features/aksesoris/AksesorisPage';
import { LaporanValuasiPage } from '../../features/finance-hpp/LaporanValuasiPage';
import { GudangJadiPage } from '../../features/gudang-jadi/GudangJadiPage';
import { GudangKainPage } from '../../features/gudang-kain/GudangKainPage';
import { ProduksiWipPage } from '../../features/produksi-wip/ProduksiWipPage';
import { SpkKoordinatorPage } from '../../features/spk-koordinator/SpkKoordinatorPage';
import { buildCreateSpkRecords } from '../../store/cuttingInputGuards';
import { AloraStoreProvider, useAloraStore, type AloraStoreLiveValue } from '../../store/useAloraStore';
import type { DemoLedgerMetaFields, DemoLedgerSnapshot, DemoLedgerTransport } from '../../services/demoLedgerTypes';
import type { NavTabId, UserRole } from '../../types';
import { formatSpkPausedDaysBadge, getEffectiveAllowedTabs, toWibDateKey } from '../../utils/formatters';
import {
  clearPersistedNavState, NAV_STATE_STORAGE_KEY, persistActiveTab, persistSubTab,
  resolvePersistedActiveTab, resolvePersistedSubTab,
} from '../../utils/navigationPersistence';
import { findButton, findNodes, fireClick, getTreeText, mountReactTree, setMockWindow } from './reactTestHost';

interface NavMockWindow {
  localStorage: Storage;
  sessionStorage: Storage;
  location: { pathname: string; search: string; hash: string };
  history: {
    state: unknown;
    replaceState: (data: unknown, unused: string, url?: string | URL | null) => void;
  };
  scrollTo: () => void;
  matchMedia: () => { matches: boolean; addEventListener: () => void; removeEventListener: () => void };
  requestAnimationFrame: (cb: () => void) => number;
  cancelAnimationFrame: () => void;
  setTimeout: typeof globalThis.setTimeout;
  clearTimeout: typeof globalThis.clearTimeout;
  addEventListener: (type: string, cb: () => void) => void;
  removeEventListener: (type: string, cb: () => void) => void;
  dispatchNavEvent: (type: 'hashchange' | 'popstate') => void;
}

function makeFakeStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() { return map.size; },
    key: (idx: number) => Array.from(map.keys())[idx] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

function createNavTestWindow(opts?: {
  local?: Record<string, string>; session?: Record<string, string>; pathname?: string; search?: string; hash?: string;
}): NavMockWindow {
  const localStorage = makeFakeStorage(opts?.local);
  const sessionStorage = makeFakeStorage(opts?.session);
  const location = { pathname: opts?.pathname ?? '/sim', search: opts?.search ?? '?v=1', hash: opts?.hash ?? '' };
  const listeners = new Map<string, Set<() => void>>();
  const history = {
    state: { keep: true } as unknown,
    replaceState: (data: unknown, _unused: string, url?: string | URL | null) => {
      history.state = data;
      if (typeof url === 'string') {
        const hashIdx = url.indexOf('#');
        const queryIdx = url.indexOf('?');
        const pathEnd = queryIdx >= 0 ? queryIdx : hashIdx >= 0 ? hashIdx : url.length;
        location.pathname = url.slice(0, pathEnd) || '/';
        location.search = queryIdx >= 0 ? url.slice(queryIdx, hashIdx >= 0 ? hashIdx : url.length) : '';
        location.hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
      }
    },
  };
  return {
    localStorage, sessionStorage, location, history,
    scrollTo: () => undefined,
    matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
    requestAnimationFrame: (cb: () => void) => { cb(); return 1; },
    cancelAnimationFrame: () => undefined,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    addEventListener: (type: string, cb: () => void) => { const set = listeners.get(type) ?? new Set<() => void>(); set.add(cb); listeners.set(type, set); },
    removeEventListener: (type: string, cb: () => void) => { listeners.get(type)?.delete(cb); },
    dispatchNavEvent: (type: 'hashchange' | 'popstate') => { for (const cb of listeners.get(type) ?? []) cb(); },
  };
}

describe('R32.1 — Tab/Sub-Tab Persistence, Dynamic WIB SPK Prefix & Midnight WIB Safety', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    setMockWindow(originalWindow);
  });

  it('(1) handles SSR (window undefined) and Safari Private Mode exceptions safely without throwing', () => {
    setMockWindow(undefined);
    expect(resolvePersistedActiveTab('usr-1', ['dashboard', 'gudang_kain'])).toBe('dashboard');
    expect(resolvePersistedSubTab('gudang_kain', 'usr-1', ['stok_masuk', 'retur_supplier'], 'stok_masuk')).toBe('stok_masuk');
    expect(() => persistActiveTab('usr-1', 'gudang_kain', 'retur_supplier')).not.toThrow();
    expect(() => persistSubTab('gudang_kain', 'usr-1', 'retur_supplier')).not.toThrow();
    expect(() => clearPersistedNavState()).not.toThrow();

    const throwingWindow = {
      get sessionStorage(): Storage { throw new Error('SecurityError: Safari Private Mode'); },
      location: { pathname: '/', search: '', hash: '#tab=gudang_kain&sub=retur_supplier' },
      history: {
        state: null,
        replaceState: () => { throw new Error('SecurityError: replaceState throttled'); },
      },
    };
    setMockWindow(throwingWindow);
    expect(() => persistActiveTab('usr-1', 'gudang_kain', 'retur_supplier')).not.toThrow();
    expect(resolvePersistedActiveTab('usr-1', ['dashboard', 'gudang_kain'])).toBe('gudang_kain');
    expect(resolvePersistedSubTab('gudang_kain', 'usr-1', ['stok_masuk', 'retur_supplier'], 'stok_masuk')).toBe('retur_supplier');
    expect(() => clearPersistedNavState()).not.toThrow();
  });

  it('(2) persists & restores activeTab + subTabs via URL hash and sessionStorage, with disallowed fallback & cross-user isolation', () => {
    const win = createNavTestWindow();
    setMockWindow(win);

    const gudangTabs: readonly NavTabId[] = ['dashboard', 'gudang_kain', 'gudang_jadi'];
    persistActiveTab('usr-gudang', 'gudang_kain');
    persistSubTab('gudang_kain', 'usr-gudang', 'retur_supplier');
    expect(win.location.pathname).toBe('/sim');
    expect(win.location.search).toBe('?v=1');
    expect(win.location.hash).toBe('#tab=gudang_kain&sub=retur_supplier');

    persistActiveTab('usr-gudang', 'gudang_jadi', 'pengiriman');
    expect(win.location.hash).toBe('#tab=gudang_jadi&sub=pengiriman');

    // Switching back to gudang_kain restores its remembered subTab into URL hash
    persistActiveTab('usr-gudang', 'gudang_kain');
    expect(win.location.hash).toBe('#tab=gudang_kain&sub=retur_supplier');

    // Safari background reload strips URL hash -> sessionStorage restores both tab & subTab
    win.location.hash = '';
    expect(resolvePersistedActiveTab('usr-gudang', gudangTabs)).toBe('gudang_kain');
    expect(resolvePersistedSubTab('gudang_kain', 'usr-gudang', ['stok_masuk', 'scan_spk', 'retur_supplier'], 'stok_masuk')).toBe('retur_supplier');
    expect(resolvePersistedSubTab('gudang_jadi', 'usr-gudang', ['stok_ready', 'pengiriman'], 'stok_ready')).toBe('pengiriman');

    // Cross-user isolation: usr-produksi never inherits usr-gudang's sessionStorage or hash
    win.location.hash = '#tab=gudang_kain&sub=retur_supplier';
    expect(resolvePersistedActiveTab('usr-produksi', ['dashboard', 'gudang_kain', 'produksi_cutting_jahit'])).toBe('dashboard');
    expect(resolvePersistedSubTab('gudang_kain', 'usr-produksi', ['stok_masuk', 'retur_supplier'], 'stok_masuk')).toBe('stok_masuk');

    // Disallowed tab in URL hash falls back to 'dashboard'
    clearPersistedNavState();
    expect(win.sessionStorage.getItem(NAV_STATE_STORAGE_KEY)).toBeNull();
    expect(win.location.hash).toBe('');
    win.location.hash = '#tab=laporan_valuasi&sub=hpp_tarif';
    expect(resolvePersistedActiveTab('usr-gudang', gudangTabs)).toBe('dashboard');
  });

  it('(3) wires AloraStoreProvider boot restore, popstate/hashchange, logout clearing, user switch clearing, and cloud sync preservation', async () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;

    let versionCounter = 1;
    const makeMeta = (): DemoLedgerMetaFields => ({
      initialized: true, preset: 'ringkas', version: versionCounter, resetEpoch: 0,
      updatedByName: 'System', updatedByRole: 'owner', lastActionLabel: 'SYNC', updatedAt: '2026-12-20T01:00:00.000Z',
    });
    const makeSnap = (): DemoLedgerSnapshot => ({ ...makeMeta(), dataset: seed });
    const fakeCloudTransport: DemoLedgerTransport = {
      getLedger: async () => makeSnap(),
      getMeta: async () => makeMeta(),
      initIfEmpty: async () => makeSnap(),
      saveLedger: async () => ({ ok: true, code: 'SAVED', version: ++versionCounter, resetEpoch: 0, preset: 'ringkas', updatedAt: '2026-12-20T01:01:00.000Z' }),
      resetLedger: async () => ({ ok: false, code: 'INVALID_RESET_KEY', errorMessage: 'nope' }),
    };

    const win = createNavTestWindow({
      local: { alora_garment_user_v1: owner.id },
      hash: '#tab=laporan_valuasi&sub=hpp_tarif',
    });
    setMockWindow(win);

    let storeRef: AloraStoreLiveValue | null = null;
    const Probe: React.FC = () => {
      storeRef = useAloraStore();
      return React.createElement('span', null, storeRef.activeTab);
    };

    const tree = mountReactTree(
      React.createElement(AloraStoreProvider, { demoLedgerTransport: fakeCloudTransport, devPanelEnabled: true, supabaseAuthEnabled: false, children: React.createElement(Probe) }),
    );
    await Promise.resolve();
    await Promise.resolve();
    tree.flush();
    expect(storeRef!.activeTab).toBe('laporan_valuasi');

    // Remote snapshot sync & reloadCloudLedger must NOT reset activeTab
    versionCounter += 1;
    await storeRef!.reloadCloudLedger();
    tree.flush();
    expect(storeRef!.activeTab).toBe('laporan_valuasi');

    // Browser hashchange / popstate updates activeTab when allowed
    win.location.hash = '#tab=gudang_jadi&sub=pengiriman';
    win.dispatchNavEvent('hashchange');
    tree.flush();
    expect(storeRef!.activeTab).toBe('gudang_jadi');

    // Cross-user switch clears User A's persisted nav state & resets to User B's first allowed tab
    storeRef!.devSwitchRole('admin_gudang');
    tree.flush();
    expect(storeRef!.currentUser?.id).toBe(gudang.id);
    expect(storeRef!.activeTab).toBe('dashboard');
    expect(win.location.hash).toBe('#tab=dashboard');

    // Disallowed hashchange for admin_gudang is ignored
    win.location.hash = '#tab=laporan_valuasi';
    win.dispatchNavEvent('popstate');
    tree.flush();
    expect(storeRef!.activeTab).toBe('dashboard');

    // Logout clears sessionStorage and strips #tab=... hash
    storeRef!.setActiveTab('gudang_kain');
    tree.flush();
    expect(win.location.hash).toBe('#tab=gudang_kain');
    storeRef!.logout();
    tree.flush();
    expect(win.sessionStorage.getItem(NAV_STATE_STORAGE_KEY)).toBeNull();
    expect(win.location.hash).toBe('');
    tree.unmount();
  });

  it('(4) restores & persists subTab across all 6 module pages while enforcing role-restricted sub-tab fallbacks and navIntent priority', () => {
    const seed = createInitialAloraState();
    const userByRole = (role: UserRole) => seed.users.find((u) => u.role === role)!;

    const cases: ReadonlyArray<{
      tab: NavTabId;
      role: UserRole;
      clickLabel: string;
      expectedSubTab: string;
      expectedMarker: string;
      Page: React.ComponentType;
    }> = [
      { tab: 'gudang_kain', role: 'admin_gudang', clickLabel: 'Retur Supplier', expectedSubTab: 'retur_supplier', expectedMarker: 'Surat Jalan Retur', Page: GudangKainPage },
      { tab: 'produksi_cutting_jahit', role: 'admin_produksi', clickLabel: 'Final QC', expectedSubTab: 'final_qc', expectedMarker: 'Matriks Sortir QC per Ukuran', Page: ProduksiWipPage },
      { tab: 'gudang_jadi', role: 'admin_gudang', clickLabel: 'Retur Pelanggan', expectedSubTab: 'retur_pelanggan', expectedMarker: 'Retur Pelanggan', Page: GudangJadiPage },
      { tab: 'perencanaan_spk', role: 'koordinator_produksi', clickLabel: 'Katalog Model', expectedSubTab: 'katalog_model', expectedMarker: 'Katalog Model Pakaian', Page: SpkKoordinatorPage },
      { tab: 'aksesoris_sparepart', role: 'admin_inventory', clickLabel: 'Stock Opname', expectedSubTab: 'opname', expectedMarker: 'Opname', Page: AksesorisPage },
      { tab: 'laporan_valuasi', role: 'owner', clickLabel: 'HPP SPK & Tarif Model', expectedSubTab: 'hpp_tarif', expectedMarker: 'HPP', Page: LaporanValuasiPage },
    ];

    for (const c of cases) {
      const actor = userByRole(c.role);
      const win = createNavTestWindow({
        local: {
          alora_garment_sim_v1: JSON.stringify(seed),
          alora_garment_user_v1: actor.id,
        },
        hash: `#tab=${c.tab}`,
      });
      setMockWindow(win);

      const firstMount = mountReactTree(
        React.createElement(AloraStoreProvider, { demoLedgerTransport: null, supabaseAuthEnabled: false, children: React.createElement(c.Page) }),
      );
      fireClick(findButton(firstMount.root, c.clickLabel));
      firstMount.flush();
      expect(win.location.hash).toBe(`#tab=${c.tab}&sub=${c.expectedSubTab}`);
      firstMount.unmount();

      // Simulate Safari background reload (strip hash so sessionStorage proves restore, then also verify hash)
      win.location.hash = '';
      const remount = mountReactTree(
        React.createElement(AloraStoreProvider, { demoLedgerTransport: null, supabaseAuthEnabled: false, children: React.createElement(c.Page) }),
      );
      const activeTabBtns = findNodes(
        remount.root,
        (n) => n.type === 'button' && n.props.role === 'tab' && n.props['data-tab-id'] === c.expectedSubTab && n.props['aria-selected'] === true,
      );
      expect(activeTabBtns).toHaveLength(1);
      expect(getTreeText(remount.root)).toContain(c.expectedMarker);
      expect(win.location.hash).toBe(`#tab=${c.tab}&sub=${c.expectedSubTab}`);
      remount.unmount();
    }

    // Role-restricted sub-tab guard 1: Owner (read-only SPK) opening #tab=perencanaan_spk&sub=buat_spk falls back to daftar_spk
    const owner = userByRole('owner');
    const ownerWin = createNavTestWindow({
      local: { alora_garment_sim_v1: JSON.stringify(seed), alora_garment_user_v1: owner.id },
      hash: '#tab=perencanaan_spk&sub=buat_spk',
    });
    setMockWindow(ownerWin);
    const ownerSpkHtml = renderToStaticMarkup(
      React.createElement(AloraStoreProvider, { demoLedgerTransport: null, supabaseAuthEnabled: false, children: React.createElement(SpkKoordinatorPage) }),
    );
    expect(ownerSpkHtml).not.toContain('alora-create-spk-panel');
    expect(resolvePersistedActiveTab(owner.id, getEffectiveAllowedTabs(owner, true))).toBe('perencanaan_spk');

    // Role-restricted sub-tab guard 2: Admin Finance (!showSpkRackTab) opening #tab=gudang_kain&sub=scan_spk falls back to stok_masuk
    const finance = userByRole('admin_finance');
    const finWin = createNavTestWindow({
      local: { alora_garment_sim_v1: JSON.stringify(seed), alora_garment_user_v1: finance.id },
      hash: '#tab=gudang_kain&sub=scan_spk',
    });
    setMockWindow(finWin);
    const finKainTree = mountReactTree(
      React.createElement(AloraStoreProvider, { demoLedgerTransport: null, supabaseAuthEnabled: false, children: React.createElement(GudangKainPage) }),
    );
    expect(finWin.location.hash).toBe('#tab=gudang_kain&sub=stok_masuk');
    finKainTree.unmount();

    // navIntent.subTab overrides previously persisted sub-tab
    let navStore: AloraStoreLiveValue | null = null;
    const NavProbe: React.FC = () => { navStore = useAloraStore(); return null; };
    const navWin = createNavTestWindow({
      local: { alora_garment_sim_v1: JSON.stringify(seed), alora_garment_user_v1: owner.id },
      hash: '#tab=laporan_valuasi&sub=analitik_periode',
    });
    setMockWindow(navWin);
    const navTree = mountReactTree(
      React.createElement(AloraStoreProvider, {
        demoLedgerTransport: null, supabaseAuthEnabled: false,
        children: [React.createElement(NavProbe, { key: 'p' }), React.createElement(LaporanValuasiPage, { key: 'l' })],
      }),
    );
    expect(navWin.location.hash).toBe('#tab=laporan_valuasi&sub=analitik_periode');
    navStore!.navigateToTab('laporan_valuasi', { subTab: 'rekonsiliasi_aset' });
    navTree.flush();
    expect(navWin.location.hash).toBe('#tab=laporan_valuasi&sub=rekonsiliasi_aset');
    navTree.unmount();
  });

  it('(5) generates dynamic WIB SPK-YYMM-xxx codes across WIB midnight month/year rollovers and guarantees midnight WIB paused badge stability', () => {
    const blank = createBlankAloraState();
    const seed = createInitialAloraState();
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const model = seed.models[0];
    const motif = seed.fabricMotifs[0];
    const whId = seed.warehouses[0].id;

    // 2026-04-30 17:30 UTC === 2026-05-01 00:30 WIB -> YYMM must be 2605 (NOT UTC 2604 or hardcoded 2612)
    const mayWib = buildCreateSpkRecords({
      state: blank, actor: koord, model, motifs: [{ motifId: motif.id, targetRolls: 2 }],
      warehouseId: whId, titikKancing: model.titikKancing, now: '2026-04-30T17:30:00.000Z',
    });
    expect(mayWib.spk.spkCode).toBe('SPK-2605-001');

    // 2026-12-31 17:05 UTC === 2027-01-01 00:05 WIB -> YYMM must be 2701
    const janWib = buildCreateSpkRecords({
      state: { ...blank, spks: [mayWib.spk] }, actor: koord, model, motifs: [{ motifId: motif.id, targetRolls: 1 }],
      warehouseId: whId, titikKancing: model.titikKancing, now: '2026-12-31T17:05:00.000Z',
    });
    expect(janWib.spk.spkCode).toBe('SPK-2701-002');

    // Default runtime Date matches current WIB YYMM
    const liveKey = toWibDateKey(new Date());
    const expectedPrefix = `SPK-${liveKey.slice(2, 4)}${liveKey.slice(5, 7)}-`;
    const liveSpk = buildCreateSpkRecords({
      state: seed, actor: koord, model, motifs: [{ motifId: motif.id, targetRolls: 1 }],
      warehouseId: whId, titikKancing: model.titikKancing,
    });
    expect(liveSpk.spk.spkCode.startsWith(expectedPrefix)).toBe(true);

    // Midnight WIB safety (00:00:00, 00:30:00, 00:59:59, and 23:59:59 WIB) for 3 * 86_400_000 offset
    for (const nowIso of [
      '2026-12-20T17:00:00.000Z', // 00:00:00 WIB
      '2026-12-20T17:30:00.000Z', // 00:30:00 WIB
      '2026-12-20T17:59:59.000Z', // 00:59:59 WIB
      '2026-12-21T16:59:59.000Z', // 23:59:59 WIB
    ]) {
      const pausedIso = new Date(new Date(nowIso).getTime() - 3 * 86_400_000).toISOString();
      expect(formatSpkPausedDaysBadge(pausedIso, nowIso)).toBe('Ditunda (3 hari)');
    }
  });
});
