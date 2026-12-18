import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { sanitizeNumericDraft } from '../../components/shared/numericInputLogic';
import { createInitialAloraState } from '../../data/seedIndex';
import { cleanDecimalQty } from '../../data/seedWarehouses';
import { AccessoryWarehouseTransferModal } from '../../features/aksesoris/AccessoryWarehouseTransferModal';
import { AddInventoryItemFields } from '../../features/aksesoris/AddInventoryItemFields';
import { InventoryActionModal } from '../../features/aksesoris/InventoryActionModal';
import { InventoryTxFormFields } from '../../features/aksesoris/InventoryTxFormFields';
import { redactFinancialAuditSummary } from '../../services/auditLogSync';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import { makeAuditLog } from '../../store/fabricActions';
import { applyCreateSuratJalanReturAction, applyUpdateSuratJalanStatusAction } from '../../store/fabricReturActions';
import { applyFlagDefectiveRollWithPause, applySubmitGelarBatchInspection } from '../../store/gelarDefectActions';
import { applyInventoryTransaction } from '../../store/inventoryActions';
import { applyCreateUserAccount } from '../../store/userManagementActions';
import { SESSION_USER_KEY, STORAGE_KEY } from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { buildValuationInput } from '../../store/valuationMemoCache';
import { DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID, type FabricRoll, type InventoryItem } from '../../types';
import { calculateFactoryValuation } from '../valuationEngine';
import { findNodes, fireChange, getTreeText, makeMemoryWindow, mountReactTree, setMockWindow } from './reactTestHost';

const originalWindow = (globalThis as { window?: unknown }).window;
const noop = () => undefined;

afterEach(() => {
  setMockWindow(originalWindow);
});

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

describe('R30 — Data accuracy, decimal hygiene, privacy and store guards', () => {
  it('A-47: strips trailing 1-2 digit Indonesian decimal cents on Rupiah paste without breaking group separators or negatives', () => {
    const cases: Array<[string, Parameters<typeof sanitizeNumericDraft>[1], string, number | null]> = [
      ['Rp 10.000,00', { formatThousands: true }, '10.000', 10000],
      ['10.000,50', { formatThousands: true }, '10.000', 10000],
      ['10.000,5', { formatThousands: true }, '10.000', 10000],
      ['10000,00', { formatThousands: true }, '10.000', 10000],
      ['Rp 1.250.000,00', { formatThousands: true }, '1.250.000', 1250000],
      ['Rp. 10.000,00 ', { formatThousands: true }, '10.000', 10000],
      ['-Rp 10.000,00', { formatThousands: true, allowNegative: true }, '-10.000', -10000],
      ['Rp -10.000,00', { formatThousands: true, allowNegative: true }, '-10.000', -10000],
      ['10,000', { formatThousands: true }, '10.000', 10000],
      ['1,250,000', { formatThousands: true }, '1.250.000', 1250000],
      ['10.000', { formatThousands: true }, '10.000', 10000],
      [',50', { formatThousands: true }, '', null],
      ['12,5', { allowDecimal: false }, '125', 125],
    ];
    for (const [raw, opts, draft, parsed] of cases) {
      expect(sanitizeNumericDraft(raw, opts)).toEqual({ draft, parsed });
    }
  });

  it('A-23: rejects inventory out to completed or cancelled SPKs while allowing active SPK and umum', () => {
    const base = createInitialAloraState();
    const inv = base.users.find((u) => u.role === 'admin_inventory')!;
    const item = base.inventoryItems.find((i) => i.currentStock >= 10)!;
    const activeSpk = base.spks.find((s) => s.status !== 'completed' && s.status !== 'cancelled')!;
    const completedState: AloraDataset = {
      ...base,
      spks: base.spks.map((s) => (s.id === activeSpk.id ? { ...s, status: 'completed' as const } : s)),
    };
    const cancelledState: AloraDataset = {
      ...base,
      spks: base.spks.map((s) => (s.id === activeSpk.id ? { ...s, status: 'cancelled' as const } : s)),
    };

    const completedRes = applyInventoryTransaction(completedState, inv, {
      itemId: item.id, txType: 'out', allocationTarget: 'spk', spkId: activeSpk.id, qty: 1,
    });
    expect(completedRes.ok).toBe(false);
    expect(completedRes.message).toMatch(/selesai atau dibatalkan/i);

    const cancelledRes = applyInventoryTransaction(cancelledState, inv, {
      itemId: item.id, txType: 'out', allocationTarget: 'spk', spkId: activeSpk.id, qty: 1,
    });
    expect(cancelledRes.ok).toBe(false);
    expect(cancelledRes.message).toMatch(/selesai atau dibatalkan/i);

    expect(applyInventoryTransaction(base, inv, {
      itemId: item.id, txType: 'out', allocationTarget: 'spk', spkId: activeSpk.id, qty: 1,
    }).ok).toBe(true);
    expect(applyInventoryTransaction(base, inv, {
      itemId: item.id, txType: 'out', allocationTarget: 'umum', qty: 1,
    }).ok).toBe(true);
  });

  it('A-46 (store): rejects sub-precision quantities that round to 0 under cleanDecimalQty and stores cleaned decimal qty', () => {
    const base = createInitialAloraState();
    const inv = base.users.find((u) => u.role === 'admin_inventory')!;
    const item = base.inventoryItems.find((i) => i.currentStock >= 10)!;
    const activeSpk = base.spks.find((s) => s.status !== 'completed' && s.status !== 'cancelled')!;

    expect([cleanDecimalQty(4e-7), cleanDecimalQty(1e-10), cleanDecimalQty(0.001)]).toEqual([0, 0, 0.001]);

    for (const tiny of [4e-7, 1e-10, 0, -0.01]) {
      expect(applyInventoryTransaction(base, inv, { itemId: item.id, txType: 'in', qty: tiny }).ok).toBe(false);
      expect(applyInventoryTransaction(base, inv, { itemId: item.id, txType: 'out', qty: tiny }).ok).toBe(false);
      expect(applyInventoryTransaction(base, inv, {
        itemId: item.id, txType: 'return_from_spk', spkId: activeSpk.id, qty: tiny,
      }).ok).toBe(false);
    }

    expect(applyInventoryTransaction(base, inv, { itemId: item.id, txType: 'opname', qty: -1e-10 }).ok).toBe(false);
    expect(applyInventoryTransaction(base, inv, { itemId: item.id, txType: 'opname', qty: 0 }).ok).toBe(true);

    const floatIn = applyInventoryTransaction(base, inv, { itemId: item.id, txType: 'in', qty: 0.1 + 0.2 });
    expect(floatIn.ok).toBe(true);
    expect(floatIn.data!.inventoryTransactions[0].qty).toBe(0.3);
  });

  it('A-46 (UI): cleans opnameDelta (0.3 - 0.1 -> 0.2) and displays 0,5 in InventoryTxFormFields without clamping to 1', () => {
    const base = createInitialAloraState();
    const inv = base.users.find((u) => u.role === 'admin_inventory')!;
    const decItem: InventoryItem = {
      ...base.inventoryItems[0],
      id: 'inv-r30-dec', skuCode: 'ACC-R30-DEC', unit: 'kg', currentStock: 0.1,
      stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 0.1 }, unitPriceRp: 10000,
    };
    const state: AloraDataset = { ...base, inventoryItems: [decItem, ...base.inventoryItems] };

    const tree = mountWithStore(
      state,
      inv.id,
      React.createElement(InventoryActionModal, {
        modal: { kind: 'tx', txType: 'opname', item: decItem },
        defaultWarehouseId: DEFAULT_WAREHOUSE_ID, onNotify: noop, onClose: noop,
      }),
    );
    const qtyInput = findNodes(tree.root, (n) => n.type === 'input' && n.props.id === 'inv-tx-qty')[0];
    fireChange(qtyInput, '0.3');
    const modalText = getTreeText(tree.root);
    expect(modalText).toContain('+0.2 kg');
    expect(modalText).not.toContain('0.19999999999999998');
    tree.unmount();

    const modelMap = new Map(base.models.map((m) => [m.id, m]));
    const renderFields = (qty: number) => renderToStaticMarkup(
      React.createElement(InventoryTxFormFields, {
        txType: 'in', item: decItem, activeSpks: base.spks, modelMap, qty,
        onChangeQty: noop, inUnitPriceInput: '15000', onChangeInUnitPriceInput: noop,
        allocationTarget: 'umum', onChangeAllocationTarget: noop, spkId: '', onChangeSpkId: noop,
        notes: '', onChangeNotes: noop, opnameDelta: 0, showFinancials: true,
      }),
    );
    expect(renderFields(0.5)).toContain('(0,5 kg)');
    expect(renderFields(0.5)).not.toContain('(1 kg)');
    expect(renderFields(0)).toContain('(1 kg)');
  });

  it('A-46 (gelarDefectActions): cleans yardUsedInSpk float drift in single and batch flows while preserving Rp 0 drift', () => {
    const base = createInitialAloraState();
    const produksi = base.users.find((u) => u.role === 'admin_produksi')!;
    const activeSpk = base.spks.find((s) => s.status !== 'completed' && s.status !== 'cancelled')!;
    const templateRoll = base.fabricRolls[0];
    const rollSingle: FabricRoll = {
      ...templateRoll, id: 'roll-r30-single', qrCode: 'ALR-R-R30001', spkId: activeSpk.id,
      status: 'issued_to_cutting', yardInitial: 50.3, yardUsedInSpk: 50.3, yardReturned: 0, pricePerYardRp: 30000,
    };
    const rollBatch: FabricRoll = {
      ...templateRoll, id: 'roll-r30-batch', qrCode: 'ALR-R-R30002', spkId: activeSpk.id,
      status: 'issued_to_cutting', yardInitial: 0.3, yardUsedInSpk: 0.3, yardReturned: 0, pricePerYardRp: 30000,
    };
    const state: AloraDataset = { ...base, fabricRolls: [...base.fabricRolls, rollSingle, rollBatch] };

    const singleRes = applyFlagDefectiveRollWithPause(state, produksi, {
      qrCode: rollSingle.qrCode, yardReturned: 10.1, defectReason: 'Cacat belang',
    });
    expect(singleRes.ok).toBe(true);
    expect(singleRes.data!.roll.yardUsedInSpk).toBe(40.2);
    expect(singleRes.data!.roll.rollHistory?.at(-1)?.removedValueRp).toBe(Math.round(10.1 * 30000));
    expect(calculateFactoryValuation(buildValuationInput(singleRes.data!.next)).conservationDriftExactRp).toBe(0);

    const batchRes = applySubmitGelarBatchInspection(singleRes.data!.next, produksi, {
      spkId: activeSpk.id,
      items: [{ rollId: rollBatch.id, disposition: 'defective_return_supplier', yardReturned: 0.1, defectReason: 'Bolong tepi' }],
    });
    expect(batchRes.ok).toBe(true);
    const updatedBatchRoll = batchRes.data!.next.fabricRolls.find((r) => r.id === rollBatch.id)!;
    expect(updatedBatchRoll.yardUsedInSpk).toBe(0.2);
    expect(updatedBatchRoll.rollHistory?.at(-1)?.removedValueRp).toBe(Math.round(0.1 * 30000));
    expect(calculateFactoryValuation(buildValuationInput(batchRes.data!.next)).conservationDriftExactRp).toBe(0);
  });

  it('A-26: enables decimal entry on AccessoryWarehouseTransferModal qty and AddInventoryItemFields minStock', () => {
    const base = createInitialAloraState();
    const inv = base.users.find((u) => u.role === 'admin_inventory')!;
    const fracItem: InventoryItem = {
      ...base.inventoryItems[0], id: 'inv-r30-trf', unit: 'liter', currentStock: 0.5,
      stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 0.5, [SECONDARY_WAREHOUSE_ID]: 0 },
    };
    const emptyItem: InventoryItem = {
      ...fracItem, id: 'inv-r30-empty', currentStock: 0,
      stockByWarehouse: { [DEFAULT_WAREHOUSE_ID]: 0, [SECONDARY_WAREHOUSE_ID]: 0 },
    };
    const state: AloraDataset = { ...base, inventoryItems: [fracItem, emptyItem] };

    const treeFrac = mountWithStore(
      state,
      inv.id,
      React.createElement(AccessoryWarehouseTransferModal, {
        open: true, initialItemId: fracItem.id, initialFromWarehouseId: DEFAULT_WAREHOUSE_ID,
        onNotify: noop, onClose: noop,
      }),
    );
    const trfInput = findNodes(treeFrac.root, (n) => n.type === 'input' && n.props.id === 'acc-trf-qty')[0];
    expect([trfInput.props.inputMode, trfInput.props['aria-valuemin'], trfInput.props['aria-valuemax']]).toEqual(['decimal', 0.01, 0.5]);
    fireChange(trfInput, '0.259');
    expect(findNodes(treeFrac.root, (n) => n.type === 'input' && n.props.id === 'acc-trf-qty')[0].props.value).toBe('0.25');
    treeFrac.unmount();

    const treeEmpty = mountWithStore(
      state,
      inv.id,
      React.createElement(AccessoryWarehouseTransferModal, {
        open: true, initialItemId: emptyItem.id, initialFromWarehouseId: DEFAULT_WAREHOUSE_ID,
        onNotify: noop, onClose: noop,
      }),
    );
    expect(findNodes(treeEmpty.root, (n) => n.type === 'input' && n.props.id === 'acc-trf-qty')[0].props['aria-valuemax']).toBe(0.01);
    treeEmpty.unmount();

    const addHtml = renderToStaticMarkup(
      React.createElement(AddInventoryItemFields, {
        skuCode: 'SPR-OLI-1', onChangeSkuCode: noop, itemName: 'Oli Mesin', onChangeItemName: noop,
        category: 'sparepart', onChangeCategory: noop, unit: 'liter', onChangeUnit: noop,
        minStock: 1.5, onChangeMinStock: noop, unitPriceRp: 0, onChangeUnitPriceRp: noop,
        photoUrl: '', onChangePhotoUrl: noop,
        storageQuota: { usedBytes: 0, quotaBytes: 5_000_000, usagePercent: 0, level: 'safe' },
        storageQuotaExceeded: false,
      }),
    );
    expect(addHtml).toContain('id="inv-min-stock"');
    expect(addHtml).toContain('inputMode="decimal"');
    expect(addHtml).toContain('aria-valuemin="0"');
    expect(addHtml).toContain('value="1.5"');
  });

  it('A-21: redacts lowercase rp, Rp., double-space Rp  , and IDR variants without leaking digits', () => {
    const samples = [
      'Biaya rp 150.000 tercatat',
      'Biaya Rp  150.000 tercatat',
      'Biaya IDR 150.000 tercatat',
      'Biaya idr 150.000 tercatat',
      'Biaya Rp. 150.000 tercatat',
      'Harga Rp. 150.000/yd tercatat',
      'Potongan -IDR 150.000 tercatat',
      'Bonus +rp  150.000 tercatat',
    ];
    for (const sample of samples) {
      const redacted = redactFinancialAuditSummary(sample, false);
      expect(redacted).toContain('[Nominal Disembunyikan]');
      expect(redacted).not.toMatch(/150|000|\brp\b|\bidr\b/i);
      expect(redactFinancialAuditSummary(sample, true)).toBe(sample);
    }
  });

  it('A-52: strips owner from extraCapabilities in update_user and applyCreateUserAccount while keeping non-owner caps', () => {
    const base = createInitialAloraState();
    const owner = base.users.find((u) => u.role === 'owner')!;
    const gudang = base.users.find((u) => u.role === 'admin_gudang')!;

    const res = applyAdminAndPayrollHelpers(base, owner, {
      kind: 'update_user', userId: gudang.id, role: 'admin_gudang',
      extraCapabilities: ['owner', 'admin_inventory', 'admin_gudang', 'owner'], isActive: true,
    });
    expect(res.ok).toBe(true);
    expect(res.data!.next.users.find((u) => u.id === gudang.id)!.extraCapabilities).toEqual(['admin_inventory']);

    const created = applyCreateUserAccount(base, owner, {
      fullName: 'Staf Uji R30', identifier: 'staf-uji-r30', role: 'admin_gudang',
      extraCapabilities: ['owner', 'admin_inventory', 'admin_gudang', 'owner'],
      pinCode: 'uji-akses-r30',
    });
    expect(created.ok).toBe(true);
    expect(created.data!.user.extraCapabilities).toEqual(['admin_inventory']);
    expect(created.data!.next.users.find((u) => u.id === created.data!.user.id)!.extraCapabilities).toEqual(['admin_inventory']);
  });

  it('A-50: matches SJ Retur suppliers case-insensitively and keeps Stage 2 selesai_retur locked strictly to admin_finance', () => {
    const base = createInitialAloraState();
    const owner = base.users.find((u) => u.role === 'owner')!;
    const finance = base.users.find((u) => u.role === 'admin_finance')!;
    const gudang = base.users.find((u) => u.role === 'admin_gudang')!;
    const templateRoll = base.fabricRolls[0];
    const mkReturRoll = (id: string, qrCode: string, supplierName: string): FabricRoll => ({
      ...templateRoll, id, qrCode, status: 'karantina_retur', sjReturId: undefined, supplierName,
    });
    const roll1 = mkReturRoll('roll-r30-sup1', 'ALR-R-R30101', 'PT Tekstil Bandung Jaya');
    const roll2 = mkReturRoll('roll-r30-sup2', 'ALR-R-R30102', 'pt tekstil  bandung jaya ');
    const rollOther = mkReturRoll('roll-r30-sup3', 'ALR-R-R30103', 'CV Kain Nusantara');
    const state: AloraDataset = { ...base, fabricRolls: [...base.fabricRolls, roll1, roll2, rollOther] };

    expect(applyCreateSuratJalanReturAction(state, gudang, {
      supplierName: 'PT Tekstil Bandung Jaya', rollIds: [roll1.id, rollOther.id],
    }, makeAuditLog).ok).toBe(false);
    expect(applyCreateSuratJalanReturAction(state, gudang, {
      supplierName: 'CV Kain Nusantara', rollIds: [roll1.id],
    }, makeAuditLog).ok).toBe(false);

    const created = applyCreateSuratJalanReturAction(state, gudang, {
      supplierName: 'PT TEKSTIL  BANDUNG JAYA', rollIds: [roll1.id, roll2.id],
    }, makeAuditLog);
    expect(created.ok).toBe(true);
    expect(created.data!.sj.supplierName).toBe('PT Tekstil Bandung Jaya');

    const shipped = applyUpdateSuratJalanStatusAction(created.data!.next, gudang, {
      sjId: created.data!.sj.id, status: 'dikirim_ke_supplier',
    }, makeAuditLog);
    expect(shipped.ok).toBe(true);

    const ownerSettle = applyUpdateSuratJalanStatusAction(shipped.data!, owner, {
      sjId: created.data!.sj.id, status: 'selesai_retur', settlementType: 'no_settlement',
    }, makeAuditLog);
    expect(ownerSettle.ok).toBe(false);
    expect(ownerSettle.message).toContain('Admin Finance');

    const financeSettle = applyUpdateSuratJalanStatusAction(shipped.data!, finance, {
      sjId: created.data!.sj.id, status: 'selesai_retur', settlementType: 'no_settlement',
    }, makeAuditLog);
    expect(financeSettle.ok).toBe(true);
    expect(financeSettle.data!.suratJalanReturs.find((s) => s.id === created.data!.sj.id)?.status).toBe('selesai_retur');
  });
});
