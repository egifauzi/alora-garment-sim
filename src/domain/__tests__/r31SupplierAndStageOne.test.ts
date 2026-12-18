import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { AddInventoryItemFields } from '../../features/aksesoris/AddInventoryItemFields';
import { InventoryActionModal, type InventoryModalMode } from '../../features/aksesoris/InventoryActionModal';
import { DashboardPage } from '../../features/dashboard/DashboardPage';
import { ProductionFlowInfographic } from '../../features/dashboard/ProductionFlowInfographic';
import { TraceInspectorDrawer } from '../../features/dashboard/TraceInspectorDrawer';
import { assertZeroConservationDrift } from '../../services/demoLedgerSync';
import { bindStoreActions } from '../../store/bindStoreActions';
import { applyAddInventoryItem, applyEditInventoryItem } from '../../store/inventoryActions';
import { SESSION_USER_KEY, STORAGE_KEY } from '../../store/storeHydration';
import type { AloraDataset, AloraStoreContextValue } from '../../store/storeTypes';
import { AloraStoreProvider, useAloraStore } from '../../store/useAloraStore';
import {
  DEFAULT_WAREHOUSE_ID,
  SECONDARY_WAREHOUSE_ID,
  type FabricRoll,
  type InventoryItem,
} from '../../types';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { isRollAwaitingReturPickup, isRollAwaitingSjRetur } from '../spkRollAndQuarantineMetrics';
import {
  buildWarehouseDirectoryItems,
  collectDirectoryFilterOptions,
  DEFAULT_SUPPLIER_PLACEHOLDER,
  filterWarehouseDirectoryItems,
  sortWarehouseDirectoryItems,
} from '../warehouseDirectoryEngine';
import { resolveWarehouseTraceDetail, type ResolveWarehouseTraceParams } from '../warehouseTraceResolver';
import {
  findNodes,
  fireChange,
  fireClick,
  fireSubmit,
  getTreeText,
  makeMemoryWindow,
  mountReactTree,
  setMockWindow,
  type RenderedNode,
} from './reactTestHost';

const originalWindow = (globalThis as { window?: unknown }).window;
const noop = () => undefined;
const NOW = '2026-12-19T09:00:00+07:00';

afterEach(() => { setMockWindow(originalWindow); });

function mountWithStore(dataset: AloraDataset, userId: string, children: React.ReactElement) {
  setMockWindow({
    ...makeMemoryWindow({ [STORAGE_KEY]: JSON.stringify(dataset), [SESSION_USER_KEY]: userId }),
    addEventListener: noop,
    removeEventListener: noop,
  });
  return mountReactTree(
    React.createElement(AloraStoreProvider, { auditRpcTransport: null, demoLedgerTransport: null, children }),
  );
}

function inputById(root: RenderedNode, id: string): RenderedNode {
  const hit = findNodes(root, (n) => n.type === 'input' && n.props.id === id)[0];
  if (!hit) throw new Error(`Input not found: #${id}`);
  return hit;
}

function confirmButton(root: RenderedNode): RenderedNode {
  const hit = findNodes(root, (n) => n.type === 'button' && getTreeText(n).trim().startsWith('Konfirmasi'))[0];
  if (!hit) throw new Error('ConfirmDialog Konfirmasi button not found');
  return hit;
}

function toTraceParams(
  state: AloraDataset,
  overrides?: Partial<ResolveWarehouseTraceParams>,
): ResolveWarehouseTraceParams {
  return {
    fabricTypes: state.fabricTypes, fabricMotifs: state.fabricMotifs, fabricRolls: state.fabricRolls,
    remnantPermakStocks: state.remnantPermakStocks, fgBatches: state.fgBatches, fgUnits: state.fgUnits,
    outboundLogs: state.outboundLogs, customerReturns: state.customerReturns,
    suratJalanReturs: state.suratJalanReturs, warehouseTransfers: state.warehouseTransfers,
    inventoryItems: state.inventoryItems, inventoryTransactions: state.inventoryTransactions,
    models: state.models, spks: state.spks, spkMotifs: state.spkMotifs, warehouses: state.warehouses,
    includeFinancials: true, now: NOW, ...overrides,
  };
}

describe('R31 — R29.4 optional accessory supplier & A-32 Stage 01 pickup-return count', () => {
  it('R29.4 store: saves, trims, preserves when undefined, and clears optional supplierName on add/edit', () => {
    const base = createInitialAloraState();
    const inv = base.users.find((u) => u.role === 'admin_inventory')!;

    const withSup = applyAddInventoryItem(base, {
      skuCode: 'acc-sup-01', name: 'Benang Obras Putih', category: 'aksesoris',
      unit: 'cones', minStock: 20, supplierName: '  Toko Benang Jaya  ',
    }, inv);
    expect(withSup.ok).toBe(true);
    expect(withSup.data!.item.supplierName).toBe('Toko Benang Jaya');

    const blankSup = applyAddInventoryItem(withSup.data!.next, {
      skuCode: 'ACC-SUP-02', name: 'Jarum Pentul', category: 'aksesoris',
      unit: 'kotak', minStock: 5, supplierName: '   ',
    }, inv);
    expect(blankSup.ok).toBe(true);
    expect(blankSup.data!.item.supplierName).toBeUndefined();
    expect('supplierName' in blankSup.data!.item).toBe(false);

    const omittedSup = applyAddInventoryItem(blankSup.data!.next, {
      skuCode: 'ACC-SUP-03', name: 'Polybag Polos', category: 'kemasan', unit: 'pcs', minStock: 100,
    }, inv);
    expect(omittedSup.ok).toBe(true);
    expect('supplierName' in omittedSup.data!.item).toBe(false);

    const target = withSup.data!.item;
    const editedKeep = applyEditInventoryItem(omittedSup.data!.next, inv, {
      itemId: target.id, skuCode: target.skuCode, name: 'Benang Obras Putih Premium',
      category: 'aksesoris', unit: 'cones', minStock: 25,
    });
    expect(editedKeep.ok).toBe(true);
    expect(editedKeep.data!.item.supplierName).toBe('Toko Benang Jaya');

    const editedUpdate = applyEditInventoryItem(editedKeep.data!.next, inv, {
      itemId: target.id, skuCode: target.skuCode, name: editedKeep.data!.item.name,
      category: 'aksesoris', unit: 'cones', minStock: 25, supplierName: '  CV Mitra Aksesori  ',
    });
    expect(editedUpdate.ok).toBe(true);
    expect(editedUpdate.data!.item.supplierName).toBe('CV Mitra Aksesori');

    const editedClear = applyEditInventoryItem(editedUpdate.data!.next, inv, {
      itemId: target.id, skuCode: target.skuCode, name: editedUpdate.data!.item.name,
      category: 'aksesoris', unit: 'cones', minStock: 25, supplierName: '',
    });
    expect(editedClear.ok).toBe(true);
    expect(editedClear.data!.item.supplierName).toBeUndefined();
    expect('supplierName' in editedClear.data!.item).toBe(false);

    // bindStoreActions forwards supplierName and keeps Rp 0 conservation drift
    let committed: AloraDataset = base;
    const boundAdd = bindStoreActions(base, inv, (next) => { committed = next; }).addInventoryItem({
      skuCode: 'ACC-SUP-04', name: 'Kancing Kayu', category: 'aksesoris',
      unit: 'pcs', minStock: 50, supplierName: 'UD Kancing Tasik',
    });
    expect(boundAdd.ok).toBe(true);
    expect(boundAdd.data!.supplierName).toBe('UD Kancing Tasik');
    const boundEdit = bindStoreActions(committed, inv, (next) => { committed = next; }).editInventoryItem({
      itemId: boundAdd.data!.id, skuCode: 'ACC-SUP-04', name: 'Kancing Kayu',
      category: 'aksesoris', unit: 'pcs', minStock: 50, supplierName: '   ',
    });
    expect(boundEdit.ok).toBe(true);
    expect(boundEdit.data!.supplierName).toBeUndefined();
    expect(assertZeroConservationDrift(committed).ok).toBe(true);
  });

  it('R29.4 UI: InventoryActionModal adds, edits, and clears optional supplierName while preserving decimal minStock', () => {
    const base = createInitialAloraState();
    const inv = base.users.find((u) => u.role === 'admin_inventory')!;

    // AddInventoryItemFields remains compatible when supplier props are omitted
    const bareHtml = renderToStaticMarkup(
      React.createElement(AddInventoryItemFields, {
        skuCode: 'ACC-X', onChangeSkuCode: noop, itemName: 'Item X', onChangeItemName: noop,
        category: 'aksesoris', onChangeCategory: noop, unit: 'pcs', onChangeUnit: noop,
        minStock: 10, onChangeMinStock: noop, unitPriceRp: 0, onChangeUnitPriceRp: noop,
        photoUrl: '', onChangePhotoUrl: noop,
        storageQuota: { usedBytes: 0, quotaBytes: 5_000_000, usagePercent: 0, level: 'safe' },
        storageQuotaExceeded: false,
      }),
    );
    expect(bareHtml).toContain('Nama Supplier (Opsional)');
    expect(bareHtml).toContain('id="inv-supplier-name"');
    expect(bareHtml).toContain('cth: Toko Benang Jaya');
    expect(bareHtml).not.toMatch(/karantina/i);

    let captured: AloraStoreContextValue | null = null;
    const Spy: React.FC = () => { captured = useAloraStore(); return null; };
    const mountModal = (dataset: AloraDataset, modal: InventoryModalMode) =>
      mountWithStore(dataset, inv.id, React.createElement(
        React.Fragment, null, React.createElement(Spy),
        React.createElement(InventoryActionModal, { modal, onNotify: noop, onClose: noop }),
      ));

    // Add with supplier (trimmed)
    const addTree = mountModal(base, { kind: 'add_item' });
    expect(inputById(addTree.root, 'inv-min-stock').props.inputMode).toBe('decimal');
    fireChange(inputById(addTree.root, 'inv-sku-code'), 'ACC-MODAL-1');
    fireChange(inputById(addTree.root, 'inv-item-name'), 'Benang Sutra Emas');
    fireChange(inputById(addTree.root, 'inv-supplier-name'), '  Toko Benang Jaya  ');
    fireSubmit(findNodes(addTree.root, (n) => n.type === 'form')[0]);
    expect(getTreeText(addTree.root)).toContain('Toko Benang Jaya');
    fireClick(confirmButton(addTree.root));
    const created = captured!.inventoryItems.find((i) => i.skuCode === 'ACC-MODAL-1')!;
    expect(created.supplierName).toBe('Toko Benang Jaya');
    addTree.unmount();

    // Add without supplier omits extra Supplier row and leaves supplierName undefined
    const addEmptyTree = mountModal(base, { kind: 'add_item' });
    fireChange(inputById(addEmptyTree.root, 'inv-sku-code'), 'ACC-MODAL-2');
    fireChange(inputById(addEmptyTree.root, 'inv-item-name'), 'Jarum Tangan');
    fireSubmit(findNodes(addEmptyTree.root, (n) => n.type === 'form')[0]);
    expect(getTreeText(addEmptyTree.root)).not.toContain(DEFAULT_SUPPLIER_PLACEHOLDER);
    fireClick(confirmButton(addEmptyTree.root));
    const createdEmpty = captured!.inventoryItems.find((i) => i.skuCode === 'ACC-MODAL-2')!;
    expect('supplierName' in createdEmpty).toBe(false);
    addEmptyTree.unmount();

    // Edit initializes from item.supplierName and clears when emptied
    const editState: AloraDataset = { ...base, inventoryItems: [created, ...base.inventoryItems] };
    const editTree = mountModal(editState, { kind: 'edit_item', item: created });
    const editSupInput = inputById(editTree.root, 'inv-supplier-name');
    expect(editSupInput.props.value).toBe('Toko Benang Jaya');
    fireChange(editSupInput, '');
    fireSubmit(findNodes(editTree.root, (n) => n.type === 'form')[0]);
    expect(getTreeText(editTree.root)).toContain(DEFAULT_SUPPLIER_PLACEHOLDER);
    fireClick(confirmButton(editTree.root));
    const cleared = captured!.inventoryItems.find((i) => i.id === created.id)!;
    expect(cleared.supplierName).toBeUndefined();
    expect('supplierName' in cleared).toBe(false);
    editTree.unmount();
  });

  it('R29.4 directory & trace: exposes real supplierSummary, supports filter/search/sort, and updates Trace Inspector', () => {
    const base = createInitialAloraState();
    const withSup: InventoryItem = {
      ...base.inventoryItems[0],
      id: 'inv-r31-sup', skuCode: 'ACC-R31-SUP', name: 'Resleting Emas 50cm',
      supplierName: '  Toko Benang Jaya  ', currentStock: 120,
      stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 120 },
    };
    const withoutSup: InventoryItem = {
      ...base.inventoryItems[0],
      id: 'inv-r31-nosup', skuCode: 'ACC-R31-NO', name: 'Karet Pinggang Polos',
      currentStock: 80, stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 80 },
    };
    delete withoutSup.supplierName;
    const state: AloraDataset = { ...base, inventoryItems: [withSup, withoutSup] };

    const dirItems = buildWarehouseDirectoryItems({
      fabricTypes: state.fabricTypes, fabricMotifs: state.fabricMotifs, fabricRolls: state.fabricRolls,
      remnantPermakStocks: state.remnantPermakStocks, fgBatches: state.fgBatches,
      inventoryItems: state.inventoryItems, inventoryTransactions: state.inventoryTransactions,
      models: state.models, spks: state.spks, spkMotifs: state.spkMotifs, now: NOW,
    });
    const dirWith = dirItems.find((i) => i.entityId === withSup.id)!;
    const dirWithout = dirItems.find((i) => i.entityId === withoutSup.id)!;

    expect(dirWith).toMatchObject({
      supplierName: 'Toko Benang Jaya', suppliers: ['Toko Benang Jaya'], supplierSummary: 'Toko Benang Jaya',
    });
    expect(dirWith.previewFacts).toContainEqual({ label: 'Supplier', value: 'Toko Benang Jaya' });
    expect(dirWithout).toMatchObject({ suppliers: [], supplierSummary: DEFAULT_SUPPLIER_PLACEHOLDER });
    expect(dirWithout.supplierName).toBeUndefined();

    expect(filterWarehouseDirectoryItems(dirItems, {
      category: 'all', stockStatus: 'all', query: '', supplier: 'Toko Benang Jaya',
    }).map((i) => i.entityId)).toEqual([withSup.id]);

    expect(filterWarehouseDirectoryItems(dirItems, {
      category: 'aksesoris', stockStatus: 'all', query: 'benang jaya',
    }).map((i) => i.entityId)).toEqual([withSup.id]);

    const opts = collectDirectoryFilterOptions(dirItems, { multiWh: false, warehouseId: 'all', category: 'aksesoris' });
    expect(opts.suppliers).toEqual([
      { value: 'Toko Benang Jaya', label: 'Toko Benang Jaya', count: 1 },
      { value: DEFAULT_SUPPLIER_PLACEHOLDER, label: DEFAULT_SUPPLIER_PLACEHOLDER, count: 1 },
    ]);
    expect(sortWarehouseDirectoryItems([dirWithout, dirWith], 'supplier_asc').map((i) => i.entityId))
      .toEqual([withSup.id, withoutSup.id]);

    // Trace Inspector resolver + drawer UI + warehouse scope guard
    const traceWith = resolveWarehouseTraceDetail({ kind: 'aksesoris', id: withSup.id }, toTraceParams(state))!;
    const traceWithout = resolveWarehouseTraceDetail({ kind: 'aksesoris', id: withoutSup.id }, toTraceParams(state))!;
    expect(traceWith.kind === 'aksesoris' && traceWith.supplierSummary).toBe('Toko Benang Jaya');
    expect(traceWithout.kind === 'aksesoris' && traceWithout.supplierSummary).toBe(DEFAULT_SUPPLIER_PLACEHOLDER);

    const owner = state.users.find((u) => u.role === 'owner')!;
    const drawerHtml = renderToStaticMarkup(React.createElement(TraceInspectorDrawer, {
      detail: traceWith, allowedTabs: getEffectiveAllowedTabs(owner, false), canPrintLabels: true,
      onDrill: noop, onClose: noop, onNavigateTab: noop, onPrintQr: noop,
    }));
    expect(drawerHtml).toContain('Toko Benang Jaya');
    expect(drawerHtml).not.toMatch(/karantina/i);
    expect(resolveWarehouseTraceDetail(
      { kind: 'aksesoris', id: withSup.id },
      toTraceParams(state, { includeWarehouseMeta: true, allowedWarehouseIds: [SECONDARY_WAREHOUSE_ID] }),
    )).toBeNull();
  });

  it('A-32: shows menunggu_terima_retur count separately in Stage 01 without altering isRollAwaitingSjRetur', () => {
    const base = createInitialAloraState();
    const template = base.fabricRolls[0];
    const pickup1: FabricRoll = { ...template, id: 'r-p1', qrCode: 'ALR-R-P1', status: 'menunggu_terima_retur' };
    const pickup2: FabricRoll = { ...template, id: 'r-p2', qrCode: 'ALR-R-P2', status: 'menunggu_terima_retur' };
    const rackNoSj: FabricRoll = { ...template, id: 'r-k1', qrCode: 'ALR-R-K1', status: 'karantina_retur', sjReturId: undefined };
    const rackWithSj: FabricRoll = { ...template, id: 'r-k2', qrCode: 'ALR-R-K2', status: 'karantina_retur', sjReturId: 'sj-1' };

    expect(isRollAwaitingReturPickup(pickup1)).toBe(true);
    expect(isRollAwaitingReturPickup(rackNoSj)).toBe(false);
    expect(isRollAwaitingSjRetur(pickup1)).toBe(false);
    expect(isRollAwaitingSjRetur(rackNoSj)).toBe(true);
    expect(isRollAwaitingSjRetur(rackWithSj)).toBe(false);

    const baseProps = {
      readyRollCount: 4, readyYards: 240, pendingScanRolls: 0, quarantineRollCount: 3,
      cutPcs: 100, activeSpkCount: 2, preQcPcs: 20, transitPcs: 10, fgTotalPcs: 70,
      fgGradeA: 65, fgGradeB: 5, shippedPcs: 0, onNavigateTab: noop,
    };
    const withPickup = renderToStaticMarkup(
      React.createElement(ProductionFlowInfographic, { ...baseProps, allowedTabs: ['dashboard'], pickupReturRollCount: 2 }),
    );
    expect(withPickup).toContain('3 retur • 2 tunggu jemput retur');
    expect(withPickup).not.toMatch(/karantina/i);

    const onlyPickup = renderToStaticMarkup(React.createElement(ProductionFlowInfographic, {
      ...baseProps, allowedTabs: ['dashboard'], quarantineRollCount: 0, pickupReturRollCount: 1,
    }));
    expect(onlyPickup).toContain('240 yd siap • 1 tunggu jemput retur');

    for (const extra of [{}, { pickupReturRollCount: 0 }]) {
      const noPickup = renderToStaticMarkup(
        React.createElement(ProductionFlowInfographic, { ...baseProps, allowedTabs: ['dashboard'], ...extra }),
      );
      expect(noPickup).toContain('3 retur');
      expect(noPickup).not.toContain('jemput retur');
    }

    // DashboardPage integration: separates pickupReturRollCount from quarantineRollCount
    const owner = base.users.find((u) => u.role === 'owner')!;
    const cleaned = base.fabricRolls.filter(
      (r) => r.status !== 'menunggu_terima_retur' && r.status !== 'karantina_retur',
    );
    const renderDash = (fabricRolls: FabricRoll[]) => {
      setMockWindow(makeMemoryWindow({
        [STORAGE_KEY]: JSON.stringify({ ...base, fabricRolls }),
        [SESSION_USER_KEY]: owner.id,
      }));
      return renderToStaticMarkup(React.createElement(AloraStoreProvider, {
        auditRpcTransport: null, demoLedgerTransport: null, children: React.createElement(DashboardPage),
      }));
    };
    const htmlBoth = renderDash([...cleaned, pickup1, pickup2, rackNoSj, rackWithSj]);
    expect(htmlBoth).toContain('1 retur • 2 tunggu jemput retur');
    expect(htmlBoth).not.toMatch(/karantina/i);

    const htmlNoPickup = renderDash([...cleaned, rackNoSj]);
    expect(htmlNoPickup).toContain('1 retur');
    expect(htmlNoPickup).not.toContain('jemput retur');

    expect(assertZeroConservationDrift(createInitialAloraState()).ok).toBe(true);
    expect(assertZeroConservationDrift(createRichDemoAloraState()).ok).toBe(true);
  });
});
