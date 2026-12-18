import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../components/shared/AtelierMicroLottie', () => ({
  AtelierMicroLottie: () => null,
}));
import { createRichDemoAloraState } from '../../data/seedIndex';
import { resolveDirectoryIntent } from '../../features/dashboard/warehouseDirectoryNavIntent';
import { FabricStockTable } from '../../features/gudang-kain/FabricStockTable';
import { GudangKainPage } from '../../features/gudang-kain/GudangKainPage';
import { PRESET_STORAGE_KEY, SESSION_USER_KEY, STORAGE_KEY } from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider, useAloraStore } from '../../store/useAloraStore';
import type { ActiveNavIntent, UserRole } from '../../types';
import { ROLE_PERMISSIONS } from '../../utils/formatters';
import { findNodes, fireClick, mountReactTree, type RenderedChild } from './reactTestHost';

interface NodeDirent { name: string; isDirectory(): boolean; }
interface NodeFs {
  existsSync(p: string): boolean;
  readFileSync(p: string, e: 'utf8'): string;
  readdirSync(p: string, opts: { withFileTypes: true }): NodeDirent[];
}
interface NodePath { dirname(p: string): string; resolve(...s: string[]): string; join(...s: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;
const origWindow = (globalThis as { window?: unknown }).window;

function installMockWindow(dataset: AloraDataset, role: UserRole): void {
  const user = dataset.users.find((u) => u.role === role)!;
  const mem = new Map<string, string>([
    [STORAGE_KEY, JSON.stringify(dataset)],
    [SESSION_USER_KEY, user.id],
    [PRESET_STORAGE_KEY, 'kaya'],
  ]);
  const storage = {
    get length() { return mem.size; },
    key: (i: number) => [...mem.keys()][i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => mem.set(k, v),
    removeItem: (k: string) => mem.delete(k),
    clear: () => mem.clear(),
  };
  const win = {
    localStorage: storage,
    sessionStorage: storage,
    matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
    scrollTo: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => true,
  };
  Object.defineProperty(globalThis, 'window', { value: win, configurable: true, writable: true });
}

function collectText(child: RenderedChild): string {
  if (child === null || typeof child === 'undefined') return '';
  if (typeof child === 'string' || typeof child === 'number') return String(child);
  return child.children.map(collectText).join(' ');
}

afterEach(() => {
  Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true });
});

describe('R29.3 — Gudang Kain Cleanup & Deep-Link Shortcuts to Trace Directory', () => {
  it('1. removes FabricMotifSummaryGrid.tsx and eliminates all Kartu Motif toggles in src/features/gudang-kain', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const gkDir = path.join(srcRoot, 'features/gudang-kain');
    expect(fs.existsSync(path.join(gkDir, 'FabricMotifSummaryGrid.tsx'))).toBe(false);

    for (const entry of fs.readdirSync(gkDir, { withFileTypes: true })) {
      if (entry.isDirectory() || !(entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) continue;
      const content = fs.readFileSync(path.join(gkDir, entry.name), 'utf8');
      expect(content, `${entry.name} still references FabricMotifSummaryGrid`).not.toContain('FabricMotifSummaryGrid');
      expect(content, `${entry.name} still contains Kartu Motif`).not.toContain('Kartu Motif');
    }

    const tableSrc = fs.readFileSync(path.join(gkDir, 'FabricStockTable.tsx'), 'utf8');
    const pageSrc = fs.readFileSync(path.join(gkDir, 'GudangKainPage.tsx'), 'utf8');
    expect(tableSrc.split('\n').length).toBeLessThanOrEqual(400);
    expect(pageSrc.split('\n').length).toBeLessThanOrEqual(320);
    for (const [name, src] of [['FabricStockTable.tsx', tableSrc], ['GudangKainPage.tsx', pageSrc]] as const) {
      expect(src, `${name} truncate`).not.toMatch(/\btruncate\b|\bline-clamp-\d+\b/);
      expect(src, `${name} px text`).not.toMatch(/text-\[[^\]]*px\]/);
      expect(src, `${name} any`).not.toMatch(/:\s*any\b|\bas\s+any\b/);
      const noInternalKey = src.replace(/'karantina_retur'|karantinaCount|karantinaYards/g, '');
      expect(noInternalKey, `${name} Karantina copy`).not.toMatch(/karantina/i);
    }
  });

  it('2. renders Daftar Roll directly with Cetak QR and wires Lacak & Rekap Motif shortcut to dashboard directory (all)', () => {
    const kaya = createRichDemoAloraState();
    installMockWindow(kaya, 'admin_gudang');

    const html = renderToStaticMarkup(
      React.createElement(
        AloraStoreProvider,
        null,
        React.createElement(FabricStockTable, { onPrintRolls: () => undefined, canPrintQr: true }),
      ),
    );
    expect(html).toContain('<table');
    expect(html).toContain('Cetak QR');
    expect(html).toContain('Lacak &amp; Rekap Motif');
    expect(html).toContain('data-testid="fabric-open-motif-directory"');
    expect(html).not.toContain('Kartu Motif');
    expect(html).not.toContain('fabric-view-grid');

    let capturedIntent: ActiveNavIntent | null = null;
    const Probe: React.FC = () => { capturedIntent = useAloraStore().navIntent; return null; };
    const tree = mountReactTree(
      React.createElement(
        AloraStoreProvider,
        null,
        React.createElement(Probe),
        React.createElement(FabricStockTable, { onPrintRolls: () => undefined, canPrintQr: true }),
      ),
    );
    const shortcutBtn = findNodes(
      tree.root,
      (n) => n.type === 'button' && n.props['data-testid'] === 'fabric-open-motif-directory',
    )[0];
    expect(shortcutBtn).toBeDefined();
    fireClick(shortcutBtn!);
    expect(capturedIntent).toMatchObject({
      tab: 'dashboard',
      focusSection: 'inventory_directory',
      directoryCategory: 'kain',
      directoryStockStatus: 'all',
    });
    expect(resolveDirectoryIntent(capturedIntent)).toEqual({ category: 'kain', stockStatus: 'all' });
    tree.unmount();
  });

  it('3. routes both GudangKainPage Motif Stok Menipis triggers (Owner pill + floor MetricCard) to dashboard directory (minimum)', () => {
    const kaya = createRichDemoAloraState();
    const withLowStock: AloraDataset = {
      ...kaya,
      fabricMotifs: kaya.fabricMotifs.map((m, idx) => (idx === 0 ? { ...m, minStockYards: 999_999 } : m)),
    };

    // Owner header pill
    installMockWindow(withLowStock, 'owner');
    let ownerIntent: ActiveNavIntent | null = null;
    const OwnerProbe: React.FC = () => { ownerIntent = useAloraStore().navIntent; return null; };
    const ownerTree = mountReactTree(
      React.createElement(AloraStoreProvider, null, React.createElement(OwnerProbe), React.createElement(GudangKainPage)),
    );
    const pillBtn = findNodes(
      ownerTree.root,
      (n) => n.type === 'button' && n.props['data-testid'] === 'gudang-kain-low-stock-pill',
    )[0];
    expect(pillBtn).toBeDefined();
    fireClick(pillBtn!);
    expect(ownerIntent).toMatchObject({
      tab: 'dashboard',
      focusSection: 'inventory_directory',
      directoryCategory: 'kain',
      directoryStockStatus: 'minimum',
    });
    expect(resolveDirectoryIntent(ownerIntent)).toEqual({ category: 'kain', stockStatus: 'minimum' });
    ownerTree.unmount();

    // Floor role (admin_gudang) MetricCard
    installMockWindow(withLowStock, 'admin_gudang');
    let floorIntent: ActiveNavIntent | null = null;
    const FloorProbe: React.FC = () => { floorIntent = useAloraStore().navIntent; return null; };
    const floorTree = mountReactTree(
      React.createElement(AloraStoreProvider, null, React.createElement(FloorProbe), React.createElement(GudangKainPage)),
    );
    const lowStockCard = findNodes(
      floorTree.root,
      (n) => n.type === 'div' && n.props['role'] === 'button' && collectText(n).includes('Motif Stok Menipis'),
    )[0];
    expect(lowStockCard).toBeDefined();
    fireClick(lowStockCard!);
    expect(floorIntent).toMatchObject({
      tab: 'dashboard',
      focusSection: 'inventory_directory',
      directoryCategory: 'kain',
      directoryStockStatus: 'minimum',
    });
    expect(resolveDirectoryIntent(floorIntent)).toEqual({ category: 'kain', stockStatus: 'minimum' });
    floorTree.unmount();

    // All 6 roles can navigate to dashboard
    for (const role of Object.keys(ROLE_PERMISSIONS) as UserRole[]) {
      expect(ROLE_PERMISSIONS[role].allowedTabs, `${role} must allow dashboard`).toContain('dashboard');
    }
  });
});
