import type { NavTabId } from '../types';

export const NAV_STATE_STORAGE_KEY = 'alora_nav_state_v1';

export interface PersistedNavState {
  userId: string;
  activeTab: NavTabId;
  subTabs: Partial<Record<NavTabId, string>>;
}

const ALL_NAV_TABS: ReadonlySet<NavTabId> = new Set<NavTabId>([
  'dashboard', 'gudang_kain', 'perencanaan_spk', 'produksi_cutting_jahit',
  'gudang_jadi', 'aksesoris_sparepart', 'laporan_valuasi', 'payroll_borongan', 'pengaturan',
]);

export function isValidNavTabId(value: unknown): value is NavTabId {
  return typeof value === 'string' && ALL_NAV_TABS.has(value as NavTabId);
}

function readNavHashParams(): { tab: string | null; sub: string | null } {
  if (typeof window === 'undefined') return { tab: null, sub: null };
  try {
    const rawHash = window.location?.hash;
    if (typeof rawHash !== 'string' || rawHash.length <= 1) return { tab: null, sub: null };
    const params = new URLSearchParams(rawHash.startsWith('#') ? rawHash.slice(1) : rawHash);
    return { tab: params.get('tab'), sub: params.get('sub') };
  } catch {
    return { tab: null, sub: null };
  }
}

function writeNavHash(tab: NavTabId, subTab?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const loc = window.location;
    const hist = window.history;
    if (!loc || !hist || typeof hist.replaceState !== 'function') return;
    const nextHash = subTab
      ? `#tab=${encodeURIComponent(tab)}&sub=${encodeURIComponent(subTab)}`
      : `#tab=${encodeURIComponent(tab)}`;
    if (loc.hash === nextHash) return;
    hist.replaceState(hist.state ?? null, '', `${loc.pathname ?? '/'}${loc.search ?? ''}${nextHash}`);
  } catch { /* Safari Private Mode / restricted History API */ }
}

function readSessionNavState(): PersistedNavState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage?.getItem(NAV_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const rec = parsed as Record<string, unknown>;
    if (typeof rec.userId !== 'string' || !rec.userId || !isValidNavTabId(rec.activeTab)) return null;
    const subTabs: Partial<Record<NavTabId, string>> = {};
    if (typeof rec.subTabs === 'object' && rec.subTabs !== null) {
      for (const [k, v] of Object.entries(rec.subTabs as Record<string, unknown>)) {
        if (isValidNavTabId(k) && typeof v === 'string' && v.length > 0) subTabs[k] = v;
      }
    }
    return { userId: rec.userId, activeTab: rec.activeTab, subTabs };
  } catch {
    return null;
  }
}

function writeSessionNavState(state: PersistedNavState): void {
  if (typeof window === 'undefined') return;
  try { window.sessionStorage?.setItem(NAV_STATE_STORAGE_KEY, JSON.stringify(state)); } catch { /* Safari Private Mode */ }
}

export function resolvePersistedActiveTab(userId: string | null | undefined, allowedTabs: readonly NavTabId[]): NavTabId {
  const fallback: NavTabId = allowedTabs[0] ?? 'dashboard';
  if (!userId || allowedTabs.length === 0) return fallback;
  const stored = readSessionNavState();
  if (!stored || stored.userId === userId) {
    const { tab: hashTab } = readNavHashParams();
    if (hashTab !== null && hashTab !== '') {
      return isValidNavTabId(hashTab) && allowedTabs.includes(hashTab) ? hashTab : fallback;
    }
  }
  return stored && stored.userId === userId && allowedTabs.includes(stored.activeTab) ? stored.activeTab : fallback;
}

export function persistActiveTab(userId: string | null | undefined, tab: NavTabId, subTab?: string): void {
  if (!userId) return;
  const stored = readSessionNavState();
  const baseSubTabs = stored && stored.userId === userId ? { ...stored.subTabs } : {};
  const { tab: hashTab, sub: hashSub } = readNavHashParams();
  const effectiveSub = subTab ?? ((!stored || stored.userId === userId) && hashTab === tab && hashSub ? hashSub : baseSubTabs[tab]);
  if (effectiveSub) baseSubTabs[tab] = effectiveSub;
  writeSessionNavState({ userId, activeTab: tab, subTabs: baseSubTabs });
  writeNavHash(tab, effectiveSub);
}

export function resolvePersistedSubTab<T extends string>(
  tab: NavTabId, userId: string | null | undefined, validValues: readonly T[], fallback: T,
): T {
  if (!userId || validValues.length === 0) return fallback;
  const stored = readSessionNavState();
  if (!stored || stored.userId === userId) {
    const { tab: hashTab, sub: hashSub } = readNavHashParams();
    if (hashTab === tab && hashSub !== null && hashSub !== '') {
      return validValues.includes(hashSub as T) ? (hashSub as T) : fallback;
    }
  }
  const saved = stored && stored.userId === userId ? stored.subTabs[tab] : undefined;
  return saved && validValues.includes(saved as T) ? (saved as T) : fallback;
}

export function persistSubTab(tab: NavTabId, userId: string | null | undefined, subTab: string): void {
  if (!userId || !subTab) return;
  const stored = readSessionNavState();
  const sameUser = Boolean(stored && stored.userId === userId);
  const prevActive = sameUser && stored ? stored.activeTab : tab;
  const nextSubTabs = sameUser && stored ? { ...stored.subTabs, [tab]: subTab } : { [tab]: subTab };
  writeSessionNavState({ userId, activeTab: prevActive, subTabs: nextSubTabs });
  const { tab: hashTab } = readNavHashParams();
  if (!hashTab || hashTab === tab) writeNavHash(tab, subTab);
}

export function clearPersistedNavState(): void {
  if (typeof window === 'undefined') return;
  try { window.sessionStorage?.removeItem(NAV_STATE_STORAGE_KEY); } catch { /* ignore */ }
  try {
    const loc = window.location;
    const hist = window.history;
    if (!loc || !hist || typeof hist.replaceState !== 'function' || !loc.hash) return;
    const params = new URLSearchParams(loc.hash.startsWith('#') ? loc.hash.slice(1) : loc.hash);
    if (!params.has('tab') && !params.has('sub')) return;
    params.delete('tab');
    params.delete('sub');
    const rest = params.toString();
    hist.replaceState(hist.state ?? null, '', `${loc.pathname ?? '/'}${loc.search ?? ''}${rest ? `#${rest}` : ''}`);
  } catch { /* ignore */ }
}

export function clearPersistedNavIfDifferentUser(nextUserId: string | null | undefined): void {
  if (!nextUserId) return;
  const stored = readSessionNavState();
  if (stored && stored.userId !== nextUserId) clearPersistedNavState();
}

export function subscribeNavHashChange(onHashTab: (tab: NavTabId) => void): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return () => undefined;
  const handle = () => { const { tab } = readNavHashParams(); if (isValidNavTabId(tab)) onHashTab(tab); };
  window.addEventListener('hashchange', handle);
  window.addEventListener('popstate', handle);
  return () => {
    if (typeof window.removeEventListener === 'function') {
      window.removeEventListener('hashchange', handle);
      window.removeEventListener('popstate', handle);
    }
  };
}
