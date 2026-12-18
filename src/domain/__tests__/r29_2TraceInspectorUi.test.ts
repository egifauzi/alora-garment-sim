import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { TraceInspectorDrawer } from '../../features/dashboard/TraceInspectorDrawer';
import { WarehouseInventoryDirectoryPanel } from '../../features/dashboard/WarehouseInventoryDirectoryPanel';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { FabricRoll, InventoryTransaction, NavTabId, UserRole } from '../../types';
import { canViewFinancials, getEffectiveAllowedTabs, hasRoleCapability } from '../../utils/formatters';
import {
  resolveWarehouseTraceDetail,
  type ResolveWarehouseTraceParams,
  type TraceTarget,
  type WarehouseTraceDetail,
} from '../warehouseTraceResolver';
import { findNodes, fireClick, mountReactTree } from './reactTestHost';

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
const NOW = '2026-12-18T10:00:00+07:00';
const textOf = (html: string): string => html.replace(/<[^>]*>/g, ' ');

function paramsFor(state: AloraDataset, role: UserRole, overrides?: Partial<ResolveWarehouseTraceParams>) {
  const user = state.users.find((u) => u.role === role)!;
  const params: ResolveWarehouseTraceParams = {
    fabricTypes: state.fabricTypes, fabricMotifs: state.fabricMotifs, fabricRolls: state.fabricRolls,
    remnantPermakStocks: state.remnantPermakStocks, fgBatches: state.fgBatches, fgUnits: state.fgUnits,
    outboundLogs: state.outboundLogs, customerReturns: state.customerReturns,
    suratJalanReturs: state.suratJalanReturs, warehouseTransfers: state.warehouseTransfers,
    inventoryItems: state.inventoryItems, inventoryTransactions: state.inventoryTransactions,
    models: state.models, spks: state.spks, spkMotifs: state.spkMotifs, warehouses: state.warehouses,
    includeFinancials: canViewFinancials(user), now: NOW, ...overrides,
  };
  return { user, params };
}

function drawerFor(
  state: AloraDataset,
  role: UserRole,
  target: TraceTarget,
  options?: { overrides?: Partial<ResolveWarehouseTraceParams>; withBack?: boolean; allowedTabs?: readonly NavTabId[] },
): { html: string; detail: WarehouseTraceDetail; allowedTabs: readonly NavTabId[] } {
  const { user, params } = paramsFor(state, role, options?.overrides);
  const detail = resolveWarehouseTraceDetail(target, params)!;
  const allowedTabs = options?.allowedTabs ?? getEffectiveAllowedTabs(user, false);
  const html = renderToStaticMarkup(
    React.createElement(TraceInspectorDrawer, {
      detail, allowedTabs, backLabel: options?.withBack ? 'Motif Induk' : undefined,
      canPrintLabels: hasRoleCapability(user, 'owner') || hasRoleCapability(user, 'admin_gudang'),
      onDrill: noop, onBack: options?.withBack ? noop : undefined, onClose: noop, onNavigateTab: noop, onPrintQr: noop,
    }),
  );
  return { html, detail, allowedTabs };
}

describe('R29.2 Trace Inspector Drawer UI', () => {
  it('1. renders all 5 entity kinds with hero, locations, drill-down sections and WIB timeline', () => {
    for (const state of [createInitialAloraState(), createRichDemoAloraState()]) {
      const perPcs = state.fgBatches.find((b) => b.trackingMode === 'per_pcs');
      const acc = state.inventoryItems[0]!;
      const spkTx: InventoryTransaction[] = perPcs ? [{
        id: 'tx-ui-1', itemId: acc.id, txType: 'out', allocationTarget: 'spk', spkId: perPcs.spkId, qty: 6, unitPriceRp: 0, createdAt: '2026-12-01T08:00:00+07:00',
      }] : [];
      const kinds: TraceTarget[] = [
        { kind: 'motif', id: state.fabricMotifs[0]!.id },
        { kind: 'roll', id: state.fabricRolls[0]!.id },
        { kind: 'fg_batch', id: state.fgBatches[0]!.id },
        { kind: 'aksesoris', id: acc.id },
        { kind: 'model', id: state.models[0]!.id },
      ];
      for (const target of kinds) {
        const { html, detail } = drawerFor(state, 'owner', target, { overrides: { inventoryTransactions: [...state.inventoryTransactions, ...spkTx] } });
        expect(html).toContain('role="dialog"');
        expect(html).toContain('aria-modal="true"');
        expect(html).toContain(`data-trace-kind="${target.kind}"`);
        expect(html).toContain('data-testid="trace-hero"');
        expect(html).toContain('data-testid="trace-locations"');
        expect(html).toContain('Riwayat Pergerakan (WIB)');
        expect(html).toContain('alora-modal-sticky-footer');
        expect(html).toContain('alora-scrim-frost');
        expect(html).toContain(detail.name.replace(/&/g, '&amp;'));
        expect(html).not.toMatch(/karantina/i);
      }
    }
    const kaya = createRichDemoAloraState();
    const motif = drawerFor(kaya, 'owner', { kind: 'motif', id: kaya.fabricMotifs[0]!.id });
    expect(motif.html).toContain('data-testid="trace-motif-rolls"');
    expect(motif.html).toContain('Siap di Rak');
    const fallbackRoll = kaya.fabricRolls.find((r) => !(r.rollHistory?.length))!;
    const roll = drawerFor(kaya, 'owner', { kind: 'roll', id: fallbackRoll.id });
    expect(roll.html).toContain('Rincian Yard');
    expect(roll.html).toContain('data-testid="trace-timeline-fallback-note"');
    const aks = drawerFor(kaya, 'owner', { kind: 'aksesoris', id: kaya.inventoryItems[0]!.id });
    expect(aks.html).toContain('Belum tercatat');
    const model = drawerFor(kaya, 'owner', { kind: 'model', id: kaya.models[0]!.id });
    expect(model.html).toContain('Ringkasan Model');
  });

  it('2. FG per_pcs batch shows ALR-U units with highlight, origin rolls, SPK accessories and size label', () => {
    const kaya = createRichDemoAloraState();
    const batch = kaya.fgBatches.find((b) => b.trackingMode === 'per_pcs')!;
    const unit = kaya.fgUnits.find((u) => u.batchId === batch.id)!;
    const acc = kaya.inventoryItems[0]!;
    const tx: InventoryTransaction = {
      id: 'tx-ui-2', itemId: acc.id, txType: 'out', allocationTarget: 'spk', spkId: batch.spkId, qty: 12, unitPriceRp: 0, createdAt: '2026-12-01T08:00:00+07:00',
    };
    const { html, detail } = drawerFor(
      kaya, 'admin_gudang', { kind: 'fg_batch', id: batch.id, highlightUnitQr: unit.unitQr },
      { overrides: { inventoryTransactions: [tx] } },
    );
    expect(html).toContain('data-testid="trace-fg-units"');
    expect(html).toContain('data-testid="trace-fg-unit-highlighted"');
    expect(html).toContain(unit.unitQr);
    expect(html).toContain(`aria-label="Cetak QR unit ${unit.unitQr}"`);
    expect(html).toContain('data-testid="trace-origin-rolls"');
    expect(html).toContain('data-testid="trace-spk-accessories"');
    if (detail.kind === 'fg_batch') expect(html).toContain(detail.sizeLabel);
    const produksi = drawerFor(kaya, 'admin_produksi', { kind: 'fg_batch', id: batch.id, highlightUnitQr: unit.unitQr });
    expect(produksi.html).not.toContain('Cetak QR unit');
  });

  it('3. shows Kembali only when the drill stack is deeper than one', () => {
    const kaya = createRichDemoAloraState();
    const target: TraceTarget = { kind: 'roll', id: kaya.fabricRolls[0]!.id };
    const root = drawerFor(kaya, 'owner', target);
    const nested = drawerFor(kaya, 'owner', target, { withBack: true });
    expect(root.html).not.toContain('data-testid="trace-back"');
    expect(nested.html).toContain('data-testid="trace-back"');
    expect(nested.html).toContain('Kembali');
    expect(nested.html).toContain('Motif Induk');
  });

  it('4. strict RBAC: floor roles never see Rp, print gate is owner/admin_gudang, origin jump follows allowedTabs', () => {
    const kaya = createRichDemoAloraState();
    const base = kaya.fabricRolls[0]!;
    const secret: FabricRoll = {
      ...base, id: 'r-ui-sec', qrCode: 'ALR-R-UISEC', status: 'in_stock', pricePerYardRp: 32_000, priceStatus: 'confirmed',
      priceCorrectionNote: 'Rp 32.000', rollHistory: [{
        at: '2026-12-08T10:00:00+07:00', actorName: 'QC', action: 'gelar_defective',
        reason: 'Cacat kain', yardRemoved: 50, removedValueRp: 1_250_000,
      }],
    };
    const overrides = { fabricRolls: [secret, ...kaya.fabricRolls] };
    const target: TraceTarget = { kind: 'roll', id: 'r-ui-sec' };

    const gudang = drawerFor(kaya, 'admin_gudang', target, { overrides });
    expect(textOf(gudang.html)).not.toMatch(/\bRp\b/);
    expect(gudang.html).not.toContain('1.250.000');
    expect(gudang.html).not.toContain('32.000');
    expect(gudang.html).toContain('data-testid="trace-print-qr"');
    expect(gudang.html).toContain('Cetak QR');

    const produksi = drawerFor(kaya, 'admin_produksi', target, { overrides });
    expect(textOf(produksi.html)).not.toMatch(/\bRp\b/);
    expect(produksi.html).not.toContain('data-testid="trace-print-qr"');

    const owner = drawerFor(kaya, 'owner', target, { overrides });
    expect(owner.html).toContain('data-testid="trace-price"');
    expect(textOf(owner.html)).toMatch(/Rp/);
    expect(owner.html).toContain('data-testid="trace-print-qr"');

    for (const result of [gudang, produksi, owner]) {
      const shows = result.html.includes('data-testid="trace-open-origin"');
      expect(shows).toBe(result.allowedTabs.includes(result.detail.targetTab));
      if (shows) expect(result.html).toContain(result.detail.actionLabel);
    }
    const noTabs = drawerFor(kaya, 'owner', target, { overrides, allowedTabs: [] });
    expect(noTabs.html).not.toContain('data-testid="trace-open-origin"');
    const modelOwner = drawerFor(kaya, 'owner', { kind: 'model', id: kaya.models[0]!.id });
    expect(modelOwner.html).not.toContain('data-testid="trace-print-qr"');
  });

  it('5. drill rows and photo zoom are interactive', () => {
    const kaya = createRichDemoAloraState();
    const { params } = paramsFor(kaya, 'owner');
    const detail = resolveWarehouseTraceDetail({ kind: 'motif', id: kaya.fabricMotifs[0]!.id }, params)!;
    const onDrill = vi.fn();
    const tree = mountReactTree(
      React.createElement(TraceInspectorDrawer, {
        detail, allowedTabs: ['gudang_kain'], canPrintLabels: true, onDrill, onClose: noop, onNavigateTab: noop, onPrintQr: noop,
      }),
    );
    const rollBtn = findNodes(tree.root, (n) => n.type === 'button' && String(n.props['aria-label'] ?? '').startsWith('Buka rincian'))[0];
    expect(rollBtn).toBeDefined();
    fireClick(rollBtn!);
    expect(onDrill).toHaveBeenCalledWith(expect.objectContaining({ kind: 'roll' }));
    tree.unmount();
  });

  it('6. directory panel keeps the drawer closed until an item or QR opens it', () => {
    const kaya = createRichDemoAloraState();
    const user = kaya.users.find((u) => u.role === 'admin_gudang')!;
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
        })),
      );
      expect(html).not.toContain('data-testid="trace-inspector-drawer"');
      expect(html).toContain('Pratinjau');
    } finally {
      Object.defineProperty(globalThis, 'window', { value: original, configurable: true, writable: true });
    }
  });

  it('7. source contracts: file caps, zero truncate / px text / Karantina, single reduced-motion block', async () => {
    const files = [
      'features/dashboard/TraceInspectorDrawer.tsx', 'features/dashboard/TraceInspectorHero.tsx',
      'features/dashboard/TraceInspectorParts.tsx', 'features/dashboard/TraceInspectorFabricSections.tsx',
      'features/dashboard/TraceInspectorGoodsSections.tsx', 'features/dashboard/TraceInspectorTimeline.tsx',
      'features/dashboard/traceThermalHelpers.ts', 'features/dashboard/useDirectoryTraceInspector.ts',
      'features/dashboard/WarehouseInventoryDirectoryPanel.tsx',
    ];
    for (const rel of files) {
      const src = await readSrc(rel);
      expect(src.split('\n').length, rel).toBeLessThanOrEqual(400);
      expect(src, rel).not.toMatch(/\btruncate\b|line-clamp|textOverflow/);
      expect(src, rel).not.toMatch(/text-\[\d+px\]/);
      expect(src, rel).not.toMatch(/karantina/i);
      expect(src, rel).not.toMatch(/\bslate-\d/);
    }
    const css = await readSrc('index.css');
    expect(css).toContain('.alora-drawer-slide-right');
    expect(css).toContain('.alora-drawer-sheet-up');
    expect(css.match(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/g)).toHaveLength(1);
    const drawer = await readSrc('features/dashboard/TraceInspectorDrawer.tsx');
    expect(drawer).toContain('alora-modal-sticky-footer');
    expect(drawer).toContain('alora-scrim-frost');
  });
});
