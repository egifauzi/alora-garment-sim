import type React from 'react';
import type { NavTabId } from '../../types';
import { DashboardPage } from '../dashboard/DashboardPage';

export type ModulePageComponent = React.ComponentType;
type ModuleLoader = () => Promise<{ default: ModulePageComponent }>;

interface IdleCapableWindow {
  requestIdleCallback?: (
    callback: () => void,
    options?: { timeout?: number }
  ) => number;
  cancelIdleCallback?: (handle: number) => void;
}

const TAB_LOADERS: Record<Exclude<NavTabId, 'dashboard'>, ModuleLoader> = {
  gudang_kain: () => import('../gudang-kain/GudangKainPage'),
  perencanaan_spk: () => import('../spk-koordinator/SpkKoordinatorPage'),
  produksi_cutting_jahit: () => import('../produksi-wip/ProduksiWipPage'),
  gudang_jadi: () => import('../gudang-jadi/GudangJadiPage'),
  aksesoris_sparepart: () => import('../aksesoris/AksesorisPage'),
  laporan_valuasi: () => import('../finance-hpp/LaporanValuasiPage'),
  payroll_borongan: () => import('../payroll-borongan/PayrollBoronganPage'),
  pengaturan: () => import('./PengaturanPage'),
};

const resolvedCache: Partial<Record<NavTabId, ModulePageComponent>> = {
  dashboard: DashboardPage,
};

const inflightLoads: Partial<Record<NavTabId, Promise<ModulePageComponent>>> = {};

export function getLoadedModule(tab: NavTabId): ModulePageComponent | null {
  return resolvedCache[tab] ?? null;
}

export function loadTabModule(tab: NavTabId): Promise<ModulePageComponent> {
  const cached = resolvedCache[tab];
  if (cached) return Promise.resolve(cached);

  const pending = inflightLoads[tab];
  if (pending) return pending;

  if (tab === 'dashboard') {
    resolvedCache.dashboard = DashboardPage;
    return Promise.resolve(DashboardPage);
  }

  const loader = TAB_LOADERS[tab];
  const promise = loader()
    .then((mod) => {
      resolvedCache[tab] = mod.default;
      delete inflightLoads[tab];
      return mod.default;
    })
    .catch((err: unknown) => {
      delete inflightLoads[tab];
      throw err;
    });

  inflightLoads[tab] = promise;
  return promise;
}

export function retryLoadTabModule(tab: NavTabId): Promise<ModulePageComponent> {
  if (tab !== 'dashboard') {
    delete resolvedCache[tab];
  }
  delete inflightLoads[tab];
  return loadTabModule(tab);
}

export function preloadTabModules(tabs: ReadonlyArray<NavTabId>): () => void {
  if (typeof window === 'undefined') return () => undefined;

  const pendingTabs = tabs.filter((tab) => !resolvedCache[tab]);
  if (pendingTabs.length === 0) return () => undefined;

  const runPreload = () => {
    for (const tab of pendingTabs) {
      void loadTabModule(tab).catch(() => undefined);
    }
  };

  const idleWin = window as unknown as IdleCapableWindow;
  if (typeof idleWin.requestIdleCallback === 'function') {
    const idleId = idleWin.requestIdleCallback(runPreload, { timeout: 1000 });
    return () => {
      idleWin.cancelIdleCallback?.(idleId);
    };
  }

  const timerId = window.setTimeout(runPreload, 150);
  return () => {
    window.clearTimeout(timerId);
  };
}
