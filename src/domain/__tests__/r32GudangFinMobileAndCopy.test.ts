import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { calculateFactoryValuation } from '../valuationEngine';
import { AddInventoryItemFields } from '../../features/aksesoris/AddInventoryItemFields';
import { InventoryActionModal, type InventoryModalMode } from '../../features/aksesoris/InventoryActionModal';
import { InventorySetPriceFields } from '../../features/aksesoris/InventorySetPriceFields';
import { buildInventoryModalCopy } from '../../features/aksesoris/inventoryActionHelpers';
import { PendingAccessoryPricePanel } from '../../features/finance-hpp/PendingAccessoryPricePanel';
import { PendingRollPriceAndPrintPanel } from '../../features/finance-hpp/PendingRollPriceAndPrintPanel';
import { RollPriceCorrectionModal } from '../../features/finance-hpp/RollPriceCorrectionModal';
import { WarehouseAssetBreakdownCard } from '../../features/finance-hpp/WarehouseAssetBreakdownCard';
import { FabricGrnPanel } from '../../features/gudang-kain/FabricGrnPanel';
import { KarantinaDesktopTable } from '../../features/gudang-kain/FabricReturDesktopTables';
import { KarantinaMobileList } from '../../features/gudang-kain/FabricReturMobileCards';
import { FabricReturTab } from '../../features/gudang-kain/FabricReturTab';
import { GudangKainPage } from '../../features/gudang-kain/GudangKainPage';
import { normalizeReturSupplierKey } from '../../features/gudang-kain/fabricUiHelpers';
import { SESSION_USER_KEY, STORAGE_KEY } from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { buildValuationInput } from '../../store/valuationMemoCache';
import { DEFAULT_WAREHOUSE_ID, type FabricRoll, type InventoryItem, type SuratJalanRetur } from '../../types';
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

interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; resolve(...parts: string[]): string; join(...parts: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }
const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

const originalWindow = (globalThis as { window?: unknown }).window;
const noop = () => undefined;

afterEach(() => { setMockWindow(originalWindow); });

function renderWithStore(dataset: AloraDataset, userId: string, child: React.ReactElement): string {
  setMockWindow({
    ...makeMemoryWindow({ [STORAGE_KEY]: JSON.stringify(dataset), [SESSION_USER_KEY]: userId }),
    addEventListener: noop,
    removeEventListener: noop,
  });
  return renderToStaticMarkup(
    React.createElement(AloraStoreProvider, { auditRpcTransport: null, demoLedgerTransport: null, children: child }),
  );
}

function mountWithStore(dataset: AloraDataset, userId: string, child: React.ReactElement) {
  setMockWindow({
    ...makeMemoryWindow({ [STORAGE_KEY]: JSON.stringify(dataset), [SESSION_USER_KEY]: userId }),
    addEventListener: noop,
    removeEventListener: noop,
    requestAnimationFrame: (cb: FrameRequestCallback) => { cb(0); return 1; },
    cancelAnimationFrame: noop,
  });
  return mountReactTree(
    React.createElement(AloraStoreProvider, { auditRpcTransport: null, demoLedgerTransport: null, children: child }),
  );
}

function inputById(root: RenderedNode, id: string): RenderedNode {
  const hit = findNodes(root, (n) => n.type === 'input' && n.props.id === id)[0];
  if (!hit) throw new Error(`Input not found: #${id}`);
  return hit;
}

function makeReturRoll(template: FabricRoll, id: string, qrCode: string, supplierName: string): FabricRoll {
  return {
    ...template,
    id,
    qrCode,
    supplierName,
    warehouseId: DEFAULT_WAREHOUSE_ID,
    status: 'karantina_retur',
    rackLocation: 'BP-RETUR-A1',
    yardReturned: 15,
    yardUsedInSpk: 5,
    defectReason: 'Cacat cetak',
    returnedAt: '2026-12-19T08:00:00+07:00',
  };
}

describe('R32 — Gudang, Aksesoris, Finance & Payroll mobile layout, A-40/44/49/52, R30/R31 polish', () => {
  it('A-40: applies alora-odd-last-full to all 14 md:grid-cols-2 mobile card grid files (and ZeroDriftAssetTab)', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const targets: ReadonlyArray<[string, number]> = [
      ['features/aksesoris/InventoryMobileCards.tsx', 2],
      ['features/finance-hpp/BestSellerRankingCard.tsx', 1],
      ['features/finance-hpp/DefectiveRollRemovalCard.tsx', 1],
      ['features/finance-hpp/ModelTariffListView.tsx', 1],
      ['features/finance-hpp/PeriodAnalyticsTab.tsx', 1],
      ['features/finance-hpp/SpkHppMotifBreakdown.tsx', 1],
      ['features/finance-hpp/WarehouseAssetBreakdownCard.tsx', 1],
      ['features/gudang-jadi/FgBatchMobileCards.tsx', 1],
      ['features/gudang-jadi/FgCustomerReturnTab.tsx', 1],
      ['features/gudang-jadi/FgOutboundHistoryTable.tsx', 1],
      ['features/gudang-kain/FabricReturMobileCards.tsx', 2],
      ['features/gudang-kain/FabricStockMobileCards.tsx', 1],
      ['features/payroll-borongan/PayrollHistoryAndWorkerForm.tsx', 1],
      ['features/payroll-borongan/WorkerMobileLedgerCards.tsx', 1],
    ];
    for (const [rel, expectedCount] of targets) {
      const src = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      const mdGridLines = src.split('\n').filter((l) => l.includes('md:grid-cols-2'));
      expect(mdGridLines.length, `${rel} md:grid-cols-2 count`).toBe(expectedCount);
      for (const line of mdGridLines) {
        expect(line, `${rel} missing alora-odd-last-full`).toContain('alora-odd-last-full');
      }
    }
    const zeroDriftSrc = fs.readFileSync(path.join(srcRoot, 'features/finance-hpp/ZeroDriftAssetTab.tsx'), 'utf8');
    expect(zeroDriftSrc).toContain('alora-odd-last-full grid grid-cols-1 gap-2.5 sm:grid-cols-2');

    // Mobile paired-button / preset pill sweep checks
    expect(fs.readFileSync(path.join(srcRoot, 'features/aksesoris/AddInventoryItemFields.tsx'), 'utf8'))
      .toContain('<HorizontalScrollSlider');
    expect(fs.readFileSync(path.join(srcRoot, 'features/payroll-borongan/WorkerMobileLedgerCards.tsx'), 'utf8'))
      .toContain('alora-odd-last-full grid w-full grid-cols-2 gap-1.5');
    expect(fs.readFileSync(path.join(srcRoot, 'features/payroll-borongan/PayrollBoronganPage.tsx'), 'utf8'))
      .toContain('grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto');
    expect(fs.readFileSync(path.join(srcRoot, 'features/gudang-kain/ManageFabricTypesModal.tsx'), 'utf8'))
      .toContain('grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto');
    expect(fs.readFileSync(path.join(srcRoot, 'features/aksesoris/AksesorisPage.tsx'), 'utf8'))
      .not.toMatch(/alora-odd-last-full[^\n]*sm:grid-cols-3/);
  });

  it('R30 note 1: FabricReturTab normalizes supplierName (case + whitespace) and preserves admin_finance-only canSettle', () => {
    expect(normalizeReturSupplierKey('  PT  Tekstil   Bandung ')).toBe('pt tekstil bandung');

    const base = createInitialAloraState();
    const gudang = base.users.find((u) => u.role === 'admin_gudang')!;
    const owner = base.users.find((u) => u.role === 'owner')!;
    const finance = base.users.find((u) => u.role === 'admin_finance')!;
    const r1 = makeReturRoll(base.fabricRolls[0], 'rk-r32-1', 'ALR-R-3201', 'PT Tekstil Bandung');
    const r2 = makeReturRoll(base.fabricRolls[0], 'rk-r32-2', 'ALR-R-3202', ' pt  tekstil   bandung ');
    const r3 = makeReturRoll(base.fabricRolls[0], 'rk-r32-3', 'ALR-R-3203', 'CV Kain Nusantara');
    const motifMap = new Map(base.fabricMotifs.map((m) => [m.id, m]));

    // Direct desktop & mobile render checks
    for (const view of [
      React.createElement(KarantinaDesktopTable, {
        rolls: [r1, r2, r3], motifMap, canWrite: true, showFinancials: false,
        currentUser: gudang, selectedRollIds: [r1.id], lockedSupplier: r1.supplierName, onToggleRoll: noop,
      }),
      React.createElement(KarantinaMobileList, {
        rolls: [r1, r2, r3], motifMap, canWrite: true, showFinancials: false,
        currentUser: gudang, selectedRollIds: [r1.id], lockedSupplier: r1.supplierName, onToggleRoll: noop,
      }),
    ]) {
      const tree = mountReactTree(view);
      const boxes = findNodes(tree.root, (n) => n.type === 'input' && n.props.type === 'checkbox');
      expect(boxes).toHaveLength(3);
      expect(boxes[0].props.checked).toBe(true);
      expect(boxes[1].props.disabled).toBe(false);
      expect(boxes[2].props.disabled).toBe(true);
      tree.unmount();
    }

    // Mounted FabricReturTab allows selecting case/space variant without error and rejects distinct supplier
    const sjShipped: SuratJalanRetur = {
      id: 'sj-r32-1', sjNumber: 'SJR-3201', supplierName: 'PT Tekstil Bandung',
      rollIds: [r1.id], status: 'dikirim_ke_supplier', settlementType: 'pending', settlementAmountRp: 0,
      createdAt: '2026-12-19T08:30:00+07:00',
      shippedAt: '2026-12-19T08:40:00+07:00', shippedBy: gudang.fullName,
    };
    const ds: AloraDataset = { ...base, fabricRolls: [r1, r2, r3], suratJalanReturs: [sjShipped] };
    const onNotify = vi.fn();
    const tab = mountWithStore(ds, gudang.id, React.createElement(FabricReturTab, { canWrite: true, onNotify }));
    const chk = (id: string) => inputById(tab.root, `retur-desktop-chk-${id}`);
    (chk(r1.id).props.onChange as () => void)();
    tab.flush();
    expect(chk(r2.id).props.disabled).toBe(false);
    expect(chk(r3.id).props.disabled).toBe(true);
    (chk(r2.id).props.onChange as () => void)();
    tab.flush();
    expect(chk(r2.id).props.checked).toBe(true);
    expect(onNotify).not.toHaveBeenCalled();
    tab.unmount();
    const rBlank = makeReturRoll(base.fabricRolls[0], 'rk-r32-b', 'ALR-R-3204', '');
    const onBlankNotify = vi.fn();
    const blankTab = mountWithStore({ ...ds, fabricRolls: [rBlank, r3] }, gudang.id, React.createElement(FabricReturTab, { canWrite: true, onNotify: onBlankNotify }));
    (inputById(blankTab.root, `retur-desktop-chk-${rBlank.id}`).props.onChange as () => void)(); blankTab.flush();
    (inputById(blankTab.root, `retur-desktop-chk-${r3.id}`).props.onChange as () => void)(); blankTab.flush();
    expect(onBlankNotify).toHaveBeenCalledTimes(1); blankTab.unmount();

    // canSettle remains strictly admin_finance only (not owner)
    const ownerTree = mountWithStore(ds, owner.id, React.createElement(FabricReturTab, { canWrite: false, onNotify: noop }));
    const finTree = mountWithStore(ds, finance.id, React.createElement(FabricReturTab, { canWrite: false, onNotify: noop }));
    expect(findNodes(ownerTree.root, (n) => n.type === 'button' && getTreeText(n).includes('Selesai Penyelesaian'))).toHaveLength(0);
    expect(findNodes(finTree.root, (n) => n.type === 'button' && getTreeText(n).includes('Selesai Penyelesaian')).length).toBeGreaterThan(0);
    ownerTree.unmount();
    finTree.unmount();
  });

  it('A-49: gates "lintas gudang" behind multi-warehouse toggle across all 6 finance/aksesoris files', () => {
    const base = createInitialAloraState();
    const finance = base.users.find((u) => u.role === 'admin_finance')!;
    const pricedItem: InventoryItem = { ...base.inventoryItems[0], id: 'inv-r32-p', unitPriceRp: 1500 };
    const dsOff: AloraDataset = {
      ...base,
      companySettings: { ...base.companySettings, enableMultiWarehouse: false },
      inventoryItems: [pricedItem],
    };
    const dsOn: AloraDataset = {
      ...dsOff,
      companySettings: { ...base.companySettings, enableMultiWarehouse: true },
    };
    const report = calculateFactoryValuation(buildValuationInput(dsOff));
    const motif = base.fabricMotifs[0];
    const corrTarget = {
      label: `${motif.motifCode} — ${motif.motifName}`, supplierName: 'CV Sinar', arrivalDateLabel: '19 Des 2026',
      rollIds: [base.fabricRolls[0].id], currentPriceRp: 20_000,
    };

    const offRollPanel = renderWithStore(dsOff, finance.id, React.createElement(PendingRollPriceAndPrintPanel, {
      report, assetRows: [], totalOnHandAndClaimRp: 0, isBalanced: true,
      fabricRolls: dsOff.fabricRolls, fabricMotifs: dsOff.fabricMotifs, currentUser: finance,
      printOpen: false, onClosePrint: noop,
      onSettleRollPrice: () => ({ ok: true, message: 'ok' }),
      onCorrectRollPrice: () => ({ ok: true, message: 'ok' }),
      onFeedback: noop,
    }));
    const onRollPanel = renderWithStore(dsOn, finance.id, React.createElement(PendingRollPriceAndPrintPanel, {
      report, assetRows: [], totalOnHandAndClaimRp: 0, isBalanced: true,
      fabricRolls: dsOn.fabricRolls, fabricMotifs: dsOn.fabricMotifs, currentUser: finance,
      printOpen: false, onClosePrint: noop,
      onSettleRollPrice: () => ({ ok: true, message: 'ok' }),
      onCorrectRollPrice: () => ({ ok: true, message: 'ok' }),
      onFeedback: noop,
    }));
    expect(offRollPanel.toLowerCase()).not.toContain('lintas gudang');
    expect(onRollPanel.toLowerCase()).toContain('lintas gudang');

    // WarehouseAssetBreakdownCard direct dataset prop with multi-warehouse OFF vs ON
    const offBreakdown = renderToStaticMarkup(
      React.createElement(WarehouseAssetBreakdownCard, { report, currentUser: finance, dataset: dsOff }),
    );
    const onBreakdown = renderToStaticMarkup(
      React.createElement(WarehouseAssetBreakdownCard, { report, currentUser: finance, dataset: dsOn }),
    );
    expect(offBreakdown.toLowerCase()).not.toContain('lintas gudang');
    expect(onBreakdown.toLowerCase()).toContain('lintas gudang');

    // RollPriceCorrectionModal & InventorySetPriceFields
    const offCorr = renderWithStore(dsOff, finance.id, React.createElement(RollPriceCorrectionModal, {
      target: corrTarget, currentUser: finance,
      onCorrect: () => ({ ok: true, message: 'ok' }), onFeedback: noop, onClose: noop,
    }));
    const onCorr = renderWithStore(dsOn, finance.id, React.createElement(RollPriceCorrectionModal, {
      target: corrTarget, currentUser: finance,
      onCorrect: () => ({ ok: true, message: 'ok' }), onFeedback: noop, onClose: noop,
    }));
    expect(offCorr.toLowerCase()).not.toContain('lintas gudang');
    expect(onCorr.toLowerCase()).toContain('lintas gudang');

    const offSetPrice = renderToStaticMarkup(React.createElement(InventorySetPriceFields, {
      item: pricedItem, currentUser: finance, showWarehouse: false,
      unitPriceInput: '2000', onChangeUnitPriceInput: noop, reason: '', onChangeReason: noop,
    }));
    const onSetPrice = renderToStaticMarkup(React.createElement(InventorySetPriceFields, {
      item: pricedItem, currentUser: finance, showWarehouse: true,
      unitPriceInput: '2000', onChangeUnitPriceInput: noop, reason: '', onChangeReason: noop,
    }));
    expect(offSetPrice.toLowerCase()).not.toContain('lintas gudang');
    expect(onSetPrice.toLowerCase()).toContain('lintas gudang');

    // buildInventoryModalCopy set_price adjustment
    const copyBase = {
      modal: { kind: 'set_price' as const, item: pricedItem }, skuCode: pricedItem.skuCode,
      itemName: pricedItem.name, category: pricedItem.category, unit: pricedItem.unit,
      minStock: pricedItem.minStock, photoUrl: '', inUnitPriceInput: '2000', qty: 1,
      warehouseId: DEFAULT_WAREHOUSE_ID, notes: '', warehouses: dsOff.warehouses, currentUser: finance,
    };
    expect(buildInventoryModalCopy({ ...copyBase, showWarehouse: false }).confirmDescription.toLowerCase())
      .not.toContain('lintas gudang');
    expect(buildInventoryModalCopy({ ...copyBase, showWarehouse: true }).confirmDescription.toLowerCase())
      .toContain('lintas gudang');

    // PendingAccessoryPricePanel default reason callback when multi-warehouse is OFF vs ON
    for (const [ds, shouldContain] of [[dsOff, false], [dsOn, true]] as const) {
      const captured: Array<{ reason?: string }> = [];
      const tree = mountWithStore(ds, finance.id, React.createElement(PendingAccessoryPricePanel, {
        inventoryItems: [pricedItem], currentUser: finance,
        onSetInventoryItemPrice: (p) => { captured.push(p); return { ok: true, message: 'ok', data: pricedItem }; },
        onFeedback: noop,
      }));
      const toggleBtn = findNodes(tree.root, (n) => n.type === 'button' && getTreeText(n).includes('Penyesuaian Harga Satuan Aksesoris'))[0];
      expect(Boolean(toggleBtn)).toBe(true);
      fireClick(toggleBtn);
      fireChange(inputById(tree.root, 'alora-acc-price-upd-0'), '2500');
      const saveBtn = findNodes(tree.root, (n) => n.type === 'button' && getTreeText(n).trim() === 'Sesuaikan Harga')[0];
      fireClick(saveBtn);
      const confirmBtn = findNodes(tree.root, (n) => n.type === 'button' && getTreeText(n).trim().startsWith('Terapkan Penyesuaian'))[0];
      fireClick(confirmBtn);
      expect(captured).toHaveLength(1);
      expect((captured[0].reason ?? '').toLowerCase().includes('lintas gudang')).toBe(shouldContain);
      tree.unmount();
    }
  });

  it('A-52 & A-44: GudangKainPage shows "Total Valuasi Kain" and FabricGrnPanel unifies QR button labels', () => {
    const base = createInitialAloraState();
    const owner = base.users.find((u) => u.role === 'owner')!;
    const gudang = base.users.find((u) => u.role === 'admin_gudang')!;
    const ownerHtml = renderWithStore(base, owner.id, React.createElement(GudangKainPage));
    expect(ownerHtml).toContain('Total Valuasi Kain');
    expect(ownerHtml).not.toContain('Valuasi Kain di Rak');

    const grnHtml = renderWithStore(base, gudang.id, React.createElement(FabricGrnPanel, {
      onNotify: noop, onPrintRolls: noop,
    }));
    expect(grnHtml).not.toContain('Cetak Ulang Label');
    const grnTree = mountWithStore(base, gudang.id, React.createElement(FabricGrnPanel, {
      onNotify: noop, onPrintRolls: noop,
    }));
    const openBtn = findNodes(grnTree.root, (n) => n.type === 'button' && getTreeText(n).includes('Input Kain Masuk'))[0];
    if (openBtn) fireClick(openBtn);
    const grnText = getTreeText(grnTree.root);
    expect(grnText).toContain('Simpan Kain Masuk & Cetak QR');
    expect(grnText).not.toContain('Cetak Label QR');
    grnTree.unmount();
  });

  it('R31 notes 1 & 5: InventoryActionModal uses non-scrolling header and buildInventoryModalCopy builds single Supplier row', () => {
    const base = createInitialAloraState();
    const inv = base.users.find((u) => u.role === 'admin_inventory')!;
    const existingWithSup: InventoryItem = { ...base.inventoryItems[0], supplierName: 'Toko Lama' };
    const common = {
      skuCode: 'ACC-32', itemName: 'Kancing Test', category: 'aksesoris' as const, unit: 'pcs',
      minStock: 10, photoUrl: '', inUnitPriceInput: '', qty: 1,
      warehouseId: DEFAULT_WAREHOUSE_ID, notes: '', warehouses: base.warehouses, currentUser: inv,
    };

    expect(buildInventoryModalCopy({ ...common, modal: { kind: 'add_item' }, supplierName: '  Toko Baru  ' }).confirmDetails)
      .toContainEqual({ label: 'Supplier', value: 'Toko Baru' });
    expect(buildInventoryModalCopy({ ...common, modal: { kind: 'add_item' }, supplierName: '   ' }).confirmDetails
      .filter((d) => d.label === 'Supplier')).toHaveLength(0);
    expect(buildInventoryModalCopy({ ...common, modal: { kind: 'edit_item', item: existingWithSup }, supplierName: '' }).confirmDetails)
      .toContainEqual({ label: 'Supplier', value: 'Belum tercatat' });
    expect(buildInventoryModalCopy({ ...common, modal: { kind: 'edit_item', item: existingWithSup } }).confirmDetails)
      .toContainEqual({ label: 'Supplier', value: 'Toko Lama' });

    const mountModal = (modal: InventoryModalMode) =>
      mountWithStore(base, inv.id, React.createElement(InventoryActionModal, { modal, onNotify: noop, onClose: noop }));
    const tree = mountModal({ kind: 'add_item' });
    const dialog = findNodes(tree.root, (n) => n.props.role === 'dialog')[0];
    const dialogCls = String(dialog.props.className ?? '');
    expect(dialogCls).toContain('flex-col');
    expect(dialogCls).toContain('max-h-[90dvh]');
    expect(dialogCls).toContain('overflow-hidden');
    const titleNode = findNodes(tree.root, (n) => n.props.id === 'inv-modal-title')[0];
    const header = findNodes(dialog, (n) => n.type === 'div' && n.children.includes(titleNode))[0];
    expect(String(header.props.className ?? '')).toContain('shrink-0');
    const form = findNodes(dialog, (n) => n.type === 'form')[0];
    const formCls = String(form.props.className ?? '');
    expect(formCls).toContain('min-h-0');
    expect(formCls).toContain('flex-1');
    expect(formCls).toContain('overflow-y-auto');

    // Submit with supplier -> ConfirmDialog has exactly ONE Supplier row
    fireChange(inputById(tree.root, 'inv-sku-code'), 'ACC-R32-ONCE');
    fireChange(inputById(tree.root, 'inv-item-name'), 'Resleting R32');
    fireChange(inputById(tree.root, 'inv-supplier-name'), 'Toko Tunggal Jaya');
    fireSubmit(findNodes(tree.root, (n) => n.type === 'form')[0]);
    const fullText = getTreeText(tree.root);
    expect(fullText.match(/Toko Tunggal Jaya/g)?.length ?? 0).toBe(1);
    const supplierLabels = findNodes(tree.root, (n) => n.type === 'dt' && getTreeText(n).trim() === 'Supplier');
    expect(supplierLabels).toHaveLength(1);
    tree.unmount();

    // AddInventoryItemFields preset chips use scrollable track (no wrap)
    const fieldsHtml = renderToStaticMarkup(React.createElement(AddInventoryItemFields, {
      skuCode: '', onChangeSkuCode: noop, itemName: '', onChangeItemName: noop,
      category: 'aksesoris', onChangeCategory: noop, unit: 'pcs', onChangeUnit: noop,
      minStock: 10, onChangeMinStock: noop, unitPriceRp: 0, onChangeUnitPriceRp: noop,
      photoUrl: '', onChangePhotoUrl: noop,
      storageQuota: { usedBytes: 0, quotaBytes: 5_000_000, usagePercent: 0, level: 'safe' },
      storageQuotaExceeded: false,
    }));
    expect(fieldsHtml).toContain('aria-label="Pilihan cepat komponen pabrik"');
    expect(fieldsHtml).toContain('overflow-x-auto');
  });
});
