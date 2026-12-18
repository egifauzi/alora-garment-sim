import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createRichDemoAloraState } from '../../data/seedIndex';
import { TraceInspectorDrawer } from '../../features/dashboard/TraceInspectorDrawer';
import { TraceInspectorTimeline } from '../../features/dashboard/TraceInspectorTimeline';
import { WarehouseDirectoryToolbar } from '../../features/dashboard/WarehouseDirectoryToolbar';
import { WarehouseDirectoryViews } from '../../features/dashboard/WarehouseDirectoryViews';
import { describeActiveDirectoryFilters } from '../../features/dashboard/warehouseDirectoryFilterLabels';
import { resolveDirectoryIntent } from '../../features/dashboard/warehouseDirectoryNavIntent';
import { WarehouseInventoryDirectoryPanel } from '../../features/dashboard/WarehouseInventoryDirectoryPanel';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { DEFAULT_DIRECTORY_FILTER_STATE, collectDirectoryFilterOptions } from '../warehouseDirectoryEngine';
import { resolveWarehouseTraceDetail } from '../warehouseTraceResolver';
import type { TraceTimelineEvent } from '../warehouseTraceTypes';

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

function event(): TraceTimelineEvent {
  return {
    id: 'e1', at: '2026-12-01T01:15:00.000Z', atMs: 1, dateWib: '01 Des 2026', timeWib: '08:15:00 WIB',
    dateTimeWib: '01 Des 2026 08:15:00 WIB', title: 'Diterima dari supplier', tone: 'neutral', isEstimatedFallback: false,
  };
}

describe('R29 QA review fixes: UI layer (Part B)', () => {
  it('1. timeline shows the WIB zone once, never "WIB WIB"', () => {
    const html = renderToStaticMarkup(React.createElement(TraceInspectorTimeline, { events: [event()], hasFallback: false }));
    expect(html).toContain('08:15:00 WIB');
    expect(html).not.toContain('WIB WIB');
    const blank = renderToStaticMarkup(
      React.createElement(TraceInspectorTimeline, { events: [{ ...event(), timeWib: '' }], hasFallback: false }),
    );
    expect(blank).not.toMatch(/—\s*WIB/);
  });

  it('2. toolbar control row never crowds at 360px: grid, short Filter label, icon-only toggle', () => {
    const html = renderToStaticMarkup(
      React.createElement(WarehouseDirectoryToolbar, {
        categoryTabs: [{ id: 'all', label: 'Semua', count: 3 }], category: 'all', onSelectCategory: noop,
        query: '', onQueryChange: noop, onScanQr: noop, filterOpen: false, onToggleFilter: noop,
        activeFilterCount: 3, countLabel: '12 / 64 Item', viewStyle: 'grid', onViewStyleChange: noop,
      }),
    );
    expect(html).toContain('grid-cols-[minmax(0,1fr)_auto]');
    expect(html).toContain('data-testid="dir-filter-btn"');
    expect(html).toContain('data-testid="dir-count-badge"');
    expect(html).toContain('data-testid="dir-view-toggle"');
    expect(html).toContain('<span class="sm:hidden">Filter</span>');
    expect(html).toContain('hidden sm:inline">Filter &amp; Urutkan');
    expect(html).toContain('class="sr-only sm:not-sr-only">Kartu');
    expect(html).toContain('class="sr-only sm:not-sr-only">Daftar');
    expect(html).toContain('aria-label="Kartu"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('min-h-11 min-w-11');
  });

  it('3. copy: Umur chip label and Batas Minimum threshold label', () => {
    const options = collectDirectoryFilterOptions([], { multiWh: false, warehouseId: 'all', category: 'all' });
    const chips = describeActiveDirectoryFilters({ ...DEFAULT_DIRECTORY_FILTER_STATE, agingTier: 'stale' }, options);
    expect(chips.map((c) => c.label)).toEqual(['Umur: Stok Lama']);
    const kaya = createRichDemoAloraState();
    const detail = resolveWarehouseTraceDetail(
      { kind: 'motif', id: kaya.fabricMotifs[0]!.id },
      {
        fabricTypes: kaya.fabricTypes, fabricMotifs: kaya.fabricMotifs, fabricRolls: kaya.fabricRolls,
        remnantPermakStocks: kaya.remnantPermakStocks, fgBatches: kaya.fgBatches, fgUnits: kaya.fgUnits,
        inventoryItems: kaya.inventoryItems, models: kaya.models, spks: kaya.spks, spkMotifs: kaya.spkMotifs,
      },
    )!;
    const html = renderToStaticMarkup(
      React.createElement(TraceInspectorDrawer, {
        detail, allowedTabs: [], canPrintLabels: false, onDrill: noop, onClose: noop, onNavigateTab: noop, onPrintQr: noop,
      }),
    );
    expect(html).toContain('Batas Minimum');
    expect(html).not.toContain('>Stok Minimum<');
  });

  it('4. dialog semantics live on the inner panel; header shows code when name repeats', () => {
    const kaya = createRichDemoAloraState();
    const params = {
      fabricTypes: kaya.fabricTypes, fabricMotifs: kaya.fabricMotifs, fabricRolls: kaya.fabricRolls,
      remnantPermakStocks: kaya.remnantPermakStocks, fgBatches: kaya.fgBatches, fgUnits: kaya.fgUnits,
      inventoryItems: kaya.inventoryItems, models: kaya.models, spks: kaya.spks, spkMotifs: kaya.spkMotifs,
    };
    const roll = kaya.fabricRolls[0]!;
    const detail = resolveWarehouseTraceDetail({ kind: 'roll', id: roll.id }, params)!;
    const html = renderToStaticMarkup(
      React.createElement(TraceInspectorDrawer, {
        detail, backLabel: detail.name, allowedTabs: [], canPrintLabels: false, onDrill: noop,
        onBack: noop, onClose: noop, onNavigateTab: noop, onPrintQr: noop,
      }),
    );
    const scrimTag = html.slice(0, html.indexOf('>') + 1);
    expect(scrimTag).not.toContain('role="dialog"');
    const panelIdx = html.indexOf('role="dialog"');
    expect(panelIdx).toBeGreaterThan(html.indexOf('alora-scrim-frost'));
    expect(html.slice(panelIdx, panelIdx + 120)).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby=');
    expect(html).toContain(detail.code);
  });

  it('5. nav intent carries directoryWarehouseId into the jump request', () => {
    expect(resolveDirectoryIntent({
      tab: 'dashboard', focusSection: 'inventory_directory', directoryCategory: 'kain',
      directoryStockStatus: 'minimum', directoryWarehouseId: 'wh-sambong',
    })).toEqual({ category: 'kain', stockStatus: 'minimum', warehouseId: 'wh-sambong' });
    expect(resolveDirectoryIntent({
      tab: 'dashboard', focusSection: 'inventory_directory', directoryCategory: 'kain', directoryStockStatus: 'all',
    })).toEqual({ category: 'kain', stockStatus: 'all' });
  });

  it('6. empty Habis state offers one-tap shortcuts to used-up rolls / shipped goods', () => {
    const empty = renderToStaticMarkup(
      React.createElement(WarehouseDirectoryViews, {
        items: [], viewStyle: 'grid', allowedTabs: [], onNavigateTab: noop, onPreviewItem: noop,
        emptyActions: [{ label: 'Lihat 13 Roll Kain Habis', onClick: noop }],
      }),
    );
    expect(empty).toContain('data-testid="directory-empty-actions"');
    expect(empty).toContain('Lihat 13 Roll Kain Habis');
    const plain = renderToStaticMarkup(
      React.createElement(WarehouseDirectoryViews, {
        items: [], viewStyle: 'grid', allowedTabs: [], onNavigateTab: noop, onPreviewItem: noop,
      }),
    );
    expect(plain).not.toContain('directory-empty-actions');
  });

  it('7. panel renders with scoped data hook and the pill uses the category-scoped low-stock count', () => {
    const kaya = createRichDemoAloraState();
    const user = kaya.users.find((u) => u.role === 'owner')!;
    const store = new Map<string, string>([
      ['alora_garment_sim_v1', JSON.stringify(kaya)], ['alora_garment_user_v1', user.id], ['alora_garment_preset_v1', 'kaya'],
    ]);
    const fakeStorage = {
      get length() { return store.size; }, key: (i: number) => Array.from(store.keys())[i] ?? null,
      getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); }, clear: () => store.clear(),
    };
    const original = globalThis.window;
    Object.defineProperty(globalThis, 'window', { value: { localStorage: fakeStorage }, configurable: true, writable: true });
    try {
      const html = renderToStaticMarkup(
        React.createElement(AloraStoreProvider, null, React.createElement(WarehouseInventoryDirectoryPanel, {
          allowedTabs: getEffectiveAllowedTabs(user, false), onNavigateTab: noop,
          jumpRequest: { seq: 1, category: 'kain', stockStatus: 'minimum' },
        })),
      );
      expect(html).toMatch(/Stok Menipis \(\d+\)/);
      expect(html).toContain('data-testid="dir-count-badge"');
    } finally {
      Object.defineProperty(globalThis, 'window', { value: original, configurable: true, writable: true });
    }
  });

  it('8. source contracts: portals, tap targets, single reduced-motion block, file caps', async () => {
    const drawer = await readSrc('features/dashboard/TraceInspectorDrawer.tsx');
    expect(drawer).toContain('createPortal(node, document.body)');
    expect(drawer).toContain("typeof document !== 'undefined'");
    const panel = await readSrc('features/dashboard/WarehouseInventoryDirectoryPanel.tsx');
    expect(panel).toContain('createPortal(thermalModal, document.body)');
    expect(panel).toContain('categoryScopedLowStock');
    const hook = await readSrc('features/dashboard/useDirectoryTraceInspector.ts');
    expect(hook).toContain('setPrintItems(null)');
    expect(hook).toContain('if (!canPrintLabels');
    const css = await readSrc('index.css');
    expect(css.match(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/g)).toHaveLength(1);
    expect(css).toContain(".alora-directory-card[data-low-stock='true']:hover");
    const card = await readSrc('features/dashboard/WarehouseDirectoryGridCard.tsx');
    expect(card).not.toContain('alora-card-interactive');
    for (const rel of [
      'WarehouseInventoryDirectoryPanel.tsx', 'useWarehouseDirectoryData.ts', 'WarehouseDirectoryToolbar.tsx',
      'TraceInspectorDrawer.tsx', 'TraceInspectorGoodsSections.tsx', 'WarehouseDirectoryViews.tsx',
    ]) {
      const src = await readSrc(`features/dashboard/${rel}`);
      expect(src.split('\n').length, rel).toBeLessThanOrEqual(400);
      expect(src, rel).not.toMatch(/\btruncate\b|line-clamp|textOverflow/);
      expect(src, rel).not.toMatch(/text-\[\d+px\]/);
      expect(src, rel).not.toMatch(/karantina/i);
    }
  });
});
