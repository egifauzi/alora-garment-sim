import { useSyncExternalStore } from 'react';

export type ViewportLayoutMode = 'default' | 'option_b' | 'option_c';

export interface ViewportLayoutOption {
  readonly id: ViewportLayoutMode;
  readonly label: string;
  readonly badge: string;
  readonly description: string;
  readonly isDefault?: boolean;
}

export const VIEWPORT_LAYOUT_STORAGE_KEY = 'alora_dev_viewport_layout_mode';
export const DEFAULT_VIEWPORT_LAYOUT_MODE: ViewportLayoutMode = 'default';

const VIEWPORT_CONTENT_DEFAULT = 'width=device-width, initial-scale=1.0';
const VIEWPORT_CONTENT_COVER = 'width=device-width, initial-scale=1.0, viewport-fit=cover';
const THEME_COLOR_NAVY = '#0B1D3A';

export const VIEWPORT_LAYOUT_OPTIONS: readonly ViewportLayoutOption[] = [
  {
    id: 'default',
    label: 'Standar Saat Ini',
    badge: 'Default',
    description: 'Kontainer terpusat 1280px & latar Warm Stone standar saat ini.',
    isDefault: true,
  },
  {
    id: 'option_b',
    label: 'Opsi B — Penuh Layar (Full-Bleed)',
    badge: 'Opsi B',
    description: 'Melebar penuh di landscape, tablet & desktop (batas aman 1920px) dengan padding notch.',
  },
  {
    id: 'option_c',
    label: 'Opsi C — Hybrid + Jangkar Navy',
    badge: 'Opsi C',
    description: 'Melebar hingga 1600px + kanvas terang #F5E6D0 berbingkai Deep Navy atas & bawah Safari/PWA.',
  },
] as const;

const VALID_MODES = new Set<ViewportLayoutMode>(VIEWPORT_LAYOUT_OPTIONS.map((o) => o.id));

export function isViewportLayoutMode(value: unknown): value is ViewportLayoutMode {
  return typeof value === 'string' && VALID_MODES.has(value as ViewportLayoutMode);
}

let cachedMode: ViewportLayoutMode | null = null;
const listeners = new Set<() => void>();

function readStoredLayoutMode(): ViewportLayoutMode {
  if (typeof window === 'undefined') return DEFAULT_VIEWPORT_LAYOUT_MODE;
  try {
    const fromLocal = window.localStorage?.getItem(VIEWPORT_LAYOUT_STORAGE_KEY);
    if (isViewportLayoutMode(fromLocal)) return fromLocal;
  } catch { /* fallback to sessionStorage */ }
  try {
    const fromSession = window.sessionStorage?.getItem(VIEWPORT_LAYOUT_STORAGE_KEY);
    if (isViewportLayoutMode(fromSession)) return fromSession;
  } catch { /* ignore restricted storage */ }
  return DEFAULT_VIEWPORT_LAYOUT_MODE;
}

function writeStoredLayoutMode(mode: ViewportLayoutMode): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage?.setItem(VIEWPORT_LAYOUT_STORAGE_KEY, mode); } catch { /* ignore */ }
  try { window.sessionStorage?.setItem(VIEWPORT_LAYOUT_STORAGE_KEY, mode); } catch { /* ignore */ }
}

function upsertHeadMeta(name: string, content: string): void {
  if (typeof document === 'undefined') return;
  const existing = document.querySelector?.(`meta[name="${name}"]`);
  if (existing) {
    existing.setAttribute('content', content);
    return;
  }
  if (!document.head || typeof document.createElement !== 'function') return;
  const meta = document.createElement('meta');
  meta.setAttribute('name', name);
  meta.setAttribute('content', content);
  document.head.appendChild(meta);
}

export function syncDocumentViewportLayout(mode: ViewportLayoutMode): void {
  if (typeof document === 'undefined') return;
  const safeMode: ViewportLayoutMode = isViewportLayoutMode(mode) ? mode : DEFAULT_VIEWPORT_LAYOUT_MODE;
  document.documentElement?.setAttribute('data-alora-layout-mode', safeMode);
  upsertHeadMeta('viewport', safeMode === 'default' ? VIEWPORT_CONTENT_DEFAULT : VIEWPORT_CONTENT_COVER);
  upsertHeadMeta('theme-color', THEME_COLOR_NAVY);
}

export function getViewportLayoutMode(): ViewportLayoutMode {
  if (cachedMode === null) cachedMode = readStoredLayoutMode();
  return cachedMode;
}

export function setViewportLayoutMode(mode: ViewportLayoutMode): void {
  const next: ViewportLayoutMode = isViewportLayoutMode(mode) ? mode : DEFAULT_VIEWPORT_LAYOUT_MODE;
  cachedMode = next;
  writeStoredLayoutMode(next);
  syncDocumentViewportLayout(next);
  listeners.forEach((listener) => listener());
}

export function subscribeViewportLayoutMode(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useViewportLayoutMode(): ViewportLayoutMode {
  return useSyncExternalStore(
    subscribeViewportLayoutMode,
    getViewportLayoutMode,
    getViewportLayoutMode
  );
}

export function resetViewportLayoutModeCacheForTests(): void {
  cachedMode = null;
}

if (typeof document !== 'undefined') syncDocumentViewportLayout(getViewportLayoutMode());
