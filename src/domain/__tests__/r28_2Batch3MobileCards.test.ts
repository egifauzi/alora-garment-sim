import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { WarehouseDirectoryViews } from '../../features/dashboard/WarehouseDirectoryViews';
import { FabricMotifSummaryGrid } from '../../features/gudang-kain/FabricMotifSummaryGrid';
import { FabricStockMobileCards } from '../../features/gudang-kain/FabricStockMobileCards';
import { buildWarehouseDirectoryItems } from '../warehouseDirectoryEngine';
import { formatQty } from '../../utils/formatters';
import { findNodes, fireClick, mountReactTree } from './reactTestHost';

interface NodeFs { readFileSync(p: string, e: 'utf8'): string; }
interface NodePath { dirname(p: string): string; resolve(...s: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importBuiltin = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

async function readSrc(rel: string): Promise<string> {
  const [fs, path, url] = await Promise.all([
    importBuiltin<NodeFs>('node:fs'),
    importBuiltin<NodePath>('node:path'),
    importBuiltin<NodeUrl>('node:url'),
  ]);
  return fs.readFileSync(path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..', rel), 'utf8');
}

const OWNED_FILES = [
  'features/dashboard/WarehouseDirectoryViews.tsx',
  'features/dashboard/WarehouseDirectoryGridCard.tsx',
  'features/dashboard/WarehouseDirectoryMobileRow.tsx',
  'features/dashboard/WarehouseInventoryDirectoryPanel.tsx',
  'features/dashboard/ExecutiveAssetBanner.tsx',
  'features/gudang-kain/FabricMotifSummaryGrid.tsx',
  'features/gudang-kain/FabricStockMobileCards.tsx',
  'features/gudang-kain/FabricStockTable.tsx',
] as const;

describe('R28.2 Batch 3A: Mobile Kartu (1-col since R29.1), compact Daftar, Pratinjau label & anti-truncate guards', () => {
  it('1. renders Pratinjau (zero Lihat), 1-col spacious mobile Kartu (R29.1), compact Daftar row, all item details, and lg desktop table', () => {
    const state = createRichDemoAloraState();
    const items = buildWarehouseDirectoryItems({
      fabricTypes: state.fabricTypes,
      fabricMotifs: state.fabricMotifs,
      fabricRolls: state.fabricRolls,
      remnantPermakStocks: state.remnantPermakStocks,
      fgBatches: state.fgBatches,
      fgUnits: state.fgUnits,
      inventoryItems: state.inventoryItems,
      models: state.models,
      spks: state.spks,
      spkMotifs: state.spkMotifs,
      warehouses: state.warehouses,
    });
    const sample = [
      items.find((i) => i.category === 'kain')!,
      items.find((i) => i.category === 'barang_jadi')!,
      items.find((i) => i.category === 'aksesoris')!,
      items.find((i) => i.category === 'model')!,
    ].filter(Boolean);
    expect(sample).toHaveLength(4);

    const gridHtml = renderToStaticMarkup(
      React.createElement(WarehouseDirectoryViews, {
        items: sample,
        viewStyle: 'grid',
        allowedTabs: ['gudang_kain', 'gudang_jadi', 'aksesoris_sparepart', 'perencanaan_spk'],
        onNavigateTab: () => undefined,
        onPreviewItem: () => undefined,
      }),
    );
    expect(gridHtml).toContain('grid-cols-1');
    expect(gridHtml).toContain('md:grid-cols-2');
    expect(gridHtml).not.toMatch(/(^|\s|")grid-cols-2\s+gap-3/);
    expect(gridHtml).toContain('lg:grid-cols-[repeat(auto-fill,minmax(min(100%,268px),1fr))]');
    expect(gridHtml).toContain('alora-card-interactive');
    expect(gridHtml).toContain('Pratinjau');
    expect(gridHtml).not.toMatch(/>\s*Lihat\s*</);
    expect(gridHtml).not.toContain('Lihat');
    expect(gridHtml).not.toMatch(/karantina/i);
    expect(gridHtml).not.toContain('<table');
    for (const item of sample) {
      expect(gridHtml).toContain(item.code);
      expect(gridHtml).toContain(item.name);
      expect(gridHtml).toContain(item.readyQtyLabel);
      expect(gridHtml).toContain(item.minLabel);
      expect(
        gridHtml.includes(item.rackSummary) || item.activeLocations.every((loc) => gridHtml.includes(loc)),
      ).toBe(true);
      expect(gridHtml).toContain(`aria-label="Pratinjau ${item.name}"`);
    }

    const listHtml = renderToStaticMarkup(
      React.createElement(WarehouseDirectoryViews, {
        items: sample,
        viewStyle: 'list',
        allowedTabs: ['gudang_kain', 'gudang_jadi', 'aksesoris_sparepart', 'perencanaan_spk'],
        onNavigateTab: () => undefined,
        onPreviewItem: () => undefined,
      }),
    );
    expect(listHtml).toContain('data-testid="directory-mobile-row"');
    expect(listHtml).toContain('hidden lg:block');
    expect(listHtml).toContain('<table');
    expect(listHtml).toContain('Pratinjau');
    expect(listHtml).not.toContain('Lihat');
    expect(listHtml).not.toMatch(/karantina/i);
    for (const item of sample) {
      expect(listHtml).toContain(item.code);
      expect(listHtml).toContain(item.name);
      expect(listHtml).toContain(item.readyQtyLabel);
      expect(listHtml).toContain(item.minLabel);
      expect(listHtml).toContain(item.rackSummary);
    }

    const readOnlyGridHtml = renderToStaticMarkup(
      React.createElement(WarehouseDirectoryViews, {
        items: [sample[0]],
        viewStyle: 'grid',
        allowedTabs: [],
        onNavigateTab: () => undefined,
        onPreviewItem: () => undefined,
      }),
    );
    expect(readOnlyGridHtml).toContain('w-full');
    expect(readOnlyGridHtml).toContain('Pratinjau');
    expect(readOnlyGridHtml).not.toContain(sample[0].actionLabel);
  });

  it('2. fires onPreviewItem when tapping mobile list row overlay or Pratinjau, and onNavigateTab on jump', () => {
    const state = createInitialAloraState();
    const item = buildWarehouseDirectoryItems({
      fabricTypes: state.fabricTypes,
      fabricMotifs: state.fabricMotifs,
      fabricRolls: state.fabricRolls,
      remnantPermakStocks: state.remnantPermakStocks,
      fgBatches: [],
      fgUnits: [],
      inventoryItems: [],
      models: [],
      spks: [],
      spkMotifs: [],
    })[0]!;
    const onPreview = vi.fn();
    const onNavigate = vi.fn();

    const tree = mountReactTree(
      React.createElement(WarehouseDirectoryViews, {
        items: [item],
        viewStyle: 'list',
        allowedTabs: [item.targetTab],
        onNavigateTab: onNavigate,
        onPreviewItem: onPreview,
      }),
    );
    const overlayBtn = findNodes(tree.root, (n) => n.type === 'button' && n.props['aria-label'] === `Buka detail ${item.name}`)[0];
    const previewBtn = findNodes(tree.root, (n) => n.type === 'button' && n.props['aria-label'] === `Pratinjau ${item.name}`)[0];
    const jumpBtn = findNodes(tree.root, (n) => n.type === 'button' && n.props['aria-label'] === item.actionLabel)[0];
    expect(overlayBtn).toBeDefined();
    expect(previewBtn).toBeDefined();
    expect(jumpBtn).toBeDefined();

    fireClick(overlayBtn!);
    fireClick(previewBtn!);
    fireClick(jumpBtn!);
    expect(onPreview).toHaveBeenCalledTimes(2);
    expect(onNavigate).toHaveBeenCalledWith(item.targetTab, item.targetIntent);
    tree.unmount();
  });

  it('3. renders FabricMotifSummaryGrid as 2-col on mobile while preserving motif details, filter context, and Cetak QR', () => {
    const state = createRichDemoAloraState();
    const motif = state.fabricMotifs[0]!;
    const html = renderToStaticMarkup(
      React.createElement(FabricMotifSummaryGrid, {
        fabricMotifs: [motif],
        fabricRolls: state.fabricRolls,
        filteredRolls: state.fabricRolls.filter((r) => r.status === 'in_stock'),
        activeStatusFilter: 'in_stock',
        motifFilter: 'ALL',
        canPrintQr: true,
        onToggleMotifFilter: () => undefined,
        onPrintRolls: () => undefined,
      }),
    );
    expect(html).toContain('grid-cols-2');
    expect(html).toContain('sm:grid-cols-[repeat(auto-fill,minmax(min(100%,265px),1fr))]');
    expect(html).toContain(motif.motifCode);
    expect(html).toContain(motif.motifName);
    expect(html).toContain(motif.colorVariant);
    expect(html).toContain(`Min ${formatQty(motif.minStockYards, 'Yd')}`);
    expect(html).toContain('data-testid="motif-filter-context"');
    expect(html).toContain('Cetak QR (');
    expect(html).not.toContain('>QR (');
    expect(html).not.toMatch(/karantina/i);
  });

  it('4. preserves all FabricStockMobileCards info, compact row testid, min-h-11 Cetak QR, and financial gating', () => {
    const state = createRichDemoAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
    const roll = state.fabricRolls.find((r) => r.status === 'issued_to_cutting') ?? state.fabricRolls[0]!;
    const motif = state.fabricMotifs.find((m) => m.id === roll.motifId)!;
    const motifMap = new Map(state.fabricMotifs.map((m) => [m.id, m]));
    const typeMap = new Map(state.fabricTypes.map((t) => [t.id, t]));
    const spkMap = new Map(state.spks.map((s) => [s.id, s]));

    const hiddenHtml = renderToStaticMarkup(
      React.createElement(FabricStockMobileCards, {
        rolls: [roll],
        warehouses: state.warehouses,
        motifMap,
        typeMap,
        spkMap,
        showFinancials: false,
        currentUser: gudang,
        canPrintQr: true,
        onPrintRoll: () => undefined,
      }),
    );
    expect(hiddenHtml).toContain('data-testid="fabric-roll-mobile-row"');
    expect(hiddenHtml).toContain(roll.qrCode);
    expect(hiddenHtml).toContain(motif.motifName);
    expect(hiddenHtml).toContain('Lokasi Saat Ini');
    expect(hiddenHtml).toContain('Cetak QR');
    expect(hiddenHtml).toContain('min-h-11');
    expect(hiddenHtml).not.toContain('Harga Beli / Yard');
    expect(hiddenHtml).not.toMatch(/karantina/i);

    const ownerHtml = renderToStaticMarkup(
      React.createElement(FabricStockMobileCards, {
        rolls: [roll],
        warehouses: state.warehouses,
        motifMap,
        typeMap,
        spkMap,
        showFinancials: true,
        currentUser: owner,
        canPrintQr: true,
        onPrintRoll: () => undefined,
      }),
    );
    expect(ownerHtml).toContain('Harga Beli / Yard');
  });

  it('5. enforces zero raw truncate, zero line-clamp-, zero text-[...px], zero Karantina copy, and <= 400 lines across owned files', async () => {
    for (const rel of OWNED_FILES) {
      const src = await readSrc(rel);
      const lineCount = src.split('\n').length;
      expect(lineCount, `${rel} exceeds 400 lines (${lineCount})`).toBeLessThanOrEqual(400);
      expect(src, `${rel} contains raw truncate`).not.toMatch(/\btruncate\b/);
      expect(src, `${rel} contains line-clamp-`).not.toMatch(/\bline-clamp-\d+\b/);
      expect(src, `${rel} contains raw px text size`).not.toMatch(/text-\[[^\]]*px\]/);
      expect(src, `${rel} contains raw slate utility`).not.toMatch(/(bg|border|text)-slate-/);
      expect(src, `${rel} contains any`).not.toMatch(/:\s*any\b|\bas\s+any\b/);
      const withoutInternalStatusKey = src.replace(/'karantina_retur'/g, "''");
      expect(withoutInternalStatusKey, `${rel} contains Karantina copy`).not.toMatch(/karantina/i);
    }
  });
});
