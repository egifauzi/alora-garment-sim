import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createRichDemoAloraState } from '../../data/seedIndex';
import { WarehouseDirectoryActiveChips } from '../../features/dashboard/WarehouseDirectoryActiveChips';
import { WarehouseDirectoryFilterPanel } from '../../features/dashboard/WarehouseDirectoryFilterPanel';
import { WarehouseDirectoryViews } from '../../features/dashboard/WarehouseDirectoryViews';
import { WarehouseInventoryDirectoryPanel } from '../../features/dashboard/WarehouseInventoryDirectoryPanel';
import {
  DIRECTORY_FILTER_RESET_PATCH,
  describeActiveDirectoryFilters,
} from '../../features/dashboard/warehouseDirectoryFilterLabels';
import { resolveDirectoryIntent } from '../../features/dashboard/warehouseDirectoryNavIntent';
import { findDirectoryItemByQr } from '../../features/dashboard/warehouseDirectoryQrLookup';
import { CATEGORY_BADGE_TONE } from '../../features/dashboard/warehouseDirectoryTones';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { UserRole } from '../../types';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import {
  DEFAULT_DIRECTORY_FILTER_STATE,
  DIRECTORY_SORT_OPTIONS,
  buildWarehouseDirectoryItems,
  collectDirectoryFilterOptions,
  countActiveDirectoryFilters,
  type WarehouseDirectoryFilterState,
} from '../warehouseDirectoryEngine';

interface NodeFs { readFileSync(p: string, e: 'utf8'): string; }
interface NodePath { dirname(p: string): string; resolve(...s: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }
const importBuiltin = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

async function readSrc(rel: string): Promise<string> {
  const [fs, path, url] = await Promise.all([
    importBuiltin<NodeFs>('node:fs'), importBuiltin<NodePath>('node:path'), importBuiltin<NodeUrl>('node:url'),
  ]);
  return fs.readFileSync(path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..', rel), 'utf8');
}

const noop = () => undefined;
const ALL_TABS = ['dashboard', 'gudang_kain', 'gudang_jadi', 'aksesoris_sparepart', 'perencanaan_spk'] as const;

function renderPanelAsRole(dataset: AloraDataset, role: UserRole): string {
  const user = dataset.users.find((u) => u.role === role)!;
  const store = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
    ['alora_garment_preset_v1', 'kaya'],
  ]);
  const fakeStorage = {
    get length() { return store.size; },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(),
  };
  Object.defineProperty(globalThis, 'window', { value: { localStorage: fakeStorage }, configurable: true, writable: true });
  return renderToStaticMarkup(
    React.createElement(
      AloraStoreProvider,
      null,
      React.createElement(WarehouseInventoryDirectoryPanel, {
        allowedTabs: getEffectiveAllowedTabs(user, false),
        onNavigateTab: noop,
      }),
    ),
  );
}

function buildItems(state: AloraDataset, includeFinancials = false) {
  return buildWarehouseDirectoryItems({
    fabricTypes: state.fabricTypes, fabricMotifs: state.fabricMotifs, fabricRolls: state.fabricRolls,
    remnantPermakStocks: state.remnantPermakStocks, fgBatches: state.fgBatches, fgUnits: state.fgUnits,
    inventoryItems: state.inventoryItems, inventoryTransactions: state.inventoryTransactions,
    models: state.models, spks: state.spks, spkMotifs: state.spkMotifs,
    warehouses: state.warehouses, includeFinancials,
  });
}

describe('R29.1 Directory UI: slider, collapsible filter, 1-col cards', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('1. panel defaults to Kartu, has one Stok Menipis pill, 6-category slider, Scan QR, collapsed filter and zero Rp for floor roles', () => {
    const kaya = createRichDemoAloraState();
    for (const role of ['admin_gudang', 'admin_produksi'] as const) {
      const html = renderPanelAsRole(kaya, role);
      expect(html).toContain('Direktori &amp; Pelacakan Persediaan');
      expect(html).toContain('data-testid="directory-view-grid" aria-pressed="true"');
      expect(html).toContain('data-testid="directory-view-list" aria-pressed="false"');
      expect(html.indexOf('>Kartu<')).toBeGreaterThan(-1);
      expect(html.indexOf('>Kartu<')).toBeLessThan(html.indexOf('>Daftar<'));
      expect(html.match(/data-testid="directory-lens-low"/g)).toHaveLength(1);
      expect(html).toMatch(/Stok Menipis \(\d+\)/);
      expect(html).not.toContain('Semua Persediaan');
      expect(html).toContain('role="tablist" aria-label="Kategori persediaan gudang"');
      for (const label of ['Semua', 'Kain &amp; Motif', 'Roll Kain', 'Barang Jadi', 'Aksesoris &amp; Part', 'Model']) {
        expect(html).toContain(`>${label}</span>`);
      }
      expect(html).toContain('data-testid="directory-scan-qr"');
      expect(html).toContain('Scan QR');
      expect(html).toContain('Cari kode QR, SKU, SPK, motif, bahan, warna, supplier, atau rak...');
      expect(html).toContain('Filter &amp; Urutkan');
      expect(html).toContain('aria-expanded="false"');
      expect(html).not.toContain('data-testid="directory-filter-panel"');
      expect(html).toContain('grid-cols-1');
      expect(html).toContain('data-testid="directory-grid-card"');
      expect(html).toContain('lucide-truck');
      expect(html).not.toContain('Rp ');
      expect(html).not.toMatch(/karantina/i);
    }
  });

  it('2. filter panel exposes 9 sorts, all controls and contextual selects, with Reset Filter + Tutup pair', () => {
    expect(DIRECTORY_SORT_OPTIONS).toHaveLength(9);
    const state = createRichDemoAloraState();
    const items = buildItems(state);
    const render = (category: WarehouseDirectoryFilterState['category'], open = true) => {
      const options = collectDirectoryFilterOptions(items, { multiWh: false, warehouseId: 'all', category });
      return renderToStaticMarkup(
        React.createElement(WarehouseDirectoryFilterPanel, {
          open, category, filter: { ...DEFAULT_DIRECTORY_FILTER_STATE, category }, options,
          activeCount: 0, resultCount: 3, onChange: noop, onReset: noop, onClose: noop,
        }),
      );
    };
    expect(render('all', false)).toBe('');
    const html = render('all');
    for (const text of ['Status Stok', 'Persediaan Aman', 'Stok Menipis', 'Habis', 'Posisi / Lokasi', 'Rak Spesifik',
      'Supplier', 'Umur Stok', 'Urutkan', 'Reset Filter', 'Tutup', 'Terbaru diperbarui']) {
      expect(html).toContain(text);
    }
    expect(html).toContain('Jenis Bahan');
    expect(html).toContain('Sub-kategori Aksesoris');
    expect(html).toContain('grid grid-cols-2 gap-1.5 sm:flex');
    const fg = render('barang_jadi');
    expect(fg).not.toContain('Jenis Bahan');
    expect(fg).not.toContain('Sub-kategori Aksesoris');
    const options = collectDirectoryFilterOptions(items, { multiWh: false, warehouseId: 'all', category: 'all' });
    expect(options.positions.map((p) => p.label)).toEqual(
      expect.arrayContaining(['Area Terima', 'Di Rak', 'Di Meja Cutting', 'Ruang Produksi', 'Rak Retur', 'Siap Jual', 'Terkirim']),
    );
  });

  it('3. active filters become removable chips with a quiet Reset', () => {
    const options = collectDirectoryFilterOptions([], { multiWh: false, warehouseId: 'all', category: 'all' });
    const filter: WarehouseDirectoryFilterState = {
      ...DEFAULT_DIRECTORY_FILTER_STATE,
      stockStatus: 'minimum', supplier: 'PT Sinar Sandang', agingTier: 'stale', sortBy: 'oldest_aging',
    };
    expect(countActiveDirectoryFilters(filter)).toBe(4);
    const chips = describeActiveDirectoryFilters(filter, options);
    expect(chips.map((c) => c.label)).toEqual([
      'Status: Stok Menipis', 'Supplier: PT Sinar Sandang', 'Aging: Stok Lama', 'Urut: Umur stok tertua',
    ]);
    expect(chips[0]!.patch).toEqual({ stockStatus: 'all' });
    const html = renderToStaticMarkup(
      React.createElement(WarehouseDirectoryActiveChips, { chips, onRemove: noop, onReset: noop }),
    );
    expect(html).toContain('Status: Stok Menipis');
    expect(html).toContain('data-testid="directory-chip-reset"');
    expect(html).toContain('>Reset<');
    expect(renderToStaticMarkup(React.createElement(WarehouseDirectoryActiveChips, { chips: [], onRemove: noop, onReset: noop }))).toBe('');
    const reset = { ...filter, ...DIRECTORY_FILTER_RESET_PATCH };
    expect(countActiveDirectoryFilters(reset)).toBe(0);
  });

  it('4. Kartu separates readyQtyLabel from off-rack parts and shows supplier, aging and roll_kain tone', () => {
    const state = createRichDemoAloraState();
    const items = buildItems(state);
    const withOffRack = items.filter((i) => i.offRackQtyParts.length > 0).slice(0, 2);
    const withAging = items.filter((i) => i.agingLabel).slice(0, 2);
    expect(withOffRack.length).toBeGreaterThan(0);
    expect(withAging.length).toBeGreaterThan(0);
    const sample = [...withOffRack, ...withAging, ...items.filter((i) => i.category === 'roll_kain').slice(0, 1)];
    const html = renderToStaticMarkup(
      React.createElement(WarehouseDirectoryViews, {
        items: sample, viewStyle: 'grid', allowedTabs: [...ALL_TABS], onNavigateTab: noop, onPreviewItem: noop,
      }),
    );
    expect(html).toContain('grid-cols-1 gap-3');
    expect(html).toContain('md:grid-cols-2');
    expect(html).toContain('alora-directory-card');
    expect(html).toContain('data-testid="directory-off-rack-parts"');
    for (const item of sample) {
      expect(html).toContain(item.readyQtyLabel);
      expect(html).toContain(item.supplierSummary);
      for (const part of item.offRackQtyParts) expect(html).toContain(part);
      if (item.agingLabel) expect(html).toContain(item.agingLabel);
      expect(item.readyQtyLabel).not.toContain(item.offRackQtyParts[0] ?? '\u0000');
    }
    expect(CATEGORY_BADGE_TONE.roll_kain).toBe('info');
    expect(html).not.toContain('Rp ');
    const listHtml = renderToStaticMarkup(
      React.createElement(WarehouseDirectoryViews, {
        items: sample, viewStyle: 'list', allowedTabs: [...ALL_TABS], onNavigateTab: noop, onPreviewItem: noop,
      }),
    );
    expect(listHtml).toContain('after:z-[1]');
    expect(listHtml).toContain('Pratinjau');
    expect(listHtml).not.toContain('Rp ');
  });

  it('5. QR scan resolves rolls, polybag units (to parent batch) and rejects unknown codes', () => {
    const state = createRichDemoAloraState();
    const items = buildItems(state);
    const roll = items.find((i) => i.category === 'roll_kain')!;
    expect(findDirectoryItemByQr(roll.code.toLowerCase(), items, state.fgUnits, state.fgBatches)?.id).toBe(roll.id);
    const unit = state.fgUnits[0];
    if (unit) {
      const parent = state.fgBatches.find((b) => b.id === unit.batchId)!;
      const found = findDirectoryItemByQr(unit.unitQr, items, state.fgUnits, state.fgBatches);
      expect(found?.code).toBe(parent.batchQr);
    }
    expect(findDirectoryItemByQr('ZZ-TIDAK-ADA-999', items, state.fgUnits, state.fgBatches)).toBeNull();
    expect(findDirectoryItemByQr('   ', items, state.fgUnits, state.fgBatches)).toBeNull();
  });

  it('6. navIntent deep link validates category and stock status, defaulting to all', () => {
    expect(resolveDirectoryIntent(null)).toBeNull();
    expect(resolveDirectoryIntent({ tab: 'gudang_kain', focusSection: 'inventory_directory' })).toBeNull();
    expect(resolveDirectoryIntent({ tab: 'dashboard', focusSection: 'inventory_directory', directoryCategory: 'roll_kain', directoryStockStatus: 'minimum' }))
      .toEqual({ category: 'roll_kain', stockStatus: 'minimum' });
    expect(resolveDirectoryIntent({ tab: 'dashboard', focusSection: 'inventory_directory', subTab: 'aksesoris', statusFilter: 'habis' }))
      .toEqual({ category: 'aksesoris', stockStatus: 'habis' });
    expect(resolveDirectoryIntent({ tab: 'dashboard', focusSection: 'inventory_directory', subTab: 'ngawur', statusFilter: 'x' }))
      .toEqual({ category: 'all', stockStatus: 'all' });
  });

  it('7. source contracts: page step 24, zero truncate / px text / Karantina, file caps', async () => {
    const panel = await readSrc('features/dashboard/WarehouseInventoryDirectoryPanel.tsx');
    expect(panel).toContain('DIRECTORY_PAGE_STEP = 24');
    for (const rel of [
      'WarehouseInventoryDirectoryPanel', 'WarehouseDirectoryFilterPanel', 'WarehouseDirectoryToolbar',
      'WarehouseDirectoryActiveChips', 'WarehouseDirectoryViews', 'WarehouseDirectoryTable',
      'WarehouseDirectoryGridCard', 'WarehouseDirectoryMobileRow',
    ]) {
      const src = await readSrc(`features/dashboard/${rel}.tsx`);
      expect(src.split('\n').length, rel).toBeLessThanOrEqual(400);
      expect(src, rel).not.toMatch(/\btruncate\b|line-clamp|textOverflow/);
      expect(src, rel).not.toMatch(/text-\[\d+px\]/);
      expect(src, rel).not.toMatch(/karantina/i);
    }
    const css = await readSrc('index.css');
    expect(css).toContain('.alora-directory-card');
  });
});
