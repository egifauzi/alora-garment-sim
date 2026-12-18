import { cleanDecimalQty, resolveDefaultWarehouseId } from '../data/seedWarehouses';
import {
  getSpkAccessoryReturnAllowance,
  isSpkEligibleForAccessoryMutation,
} from '../domain/inventoryReturnAllowance';
import {
  resolveActorScopedDefaultWarehouseId,
  validateActorWarehouseAccess,
} from '../domain/warehouseAccessGuards';
import type {
  ActionResult,
  InventoryAllocationTarget,
  InventoryCategory,
  InventoryItem,
  InventoryTransaction,
  InventoryTxType,
  UserProfile,
} from '../types';
import { canViewFinancials, formatRp, hasRoleCapability } from '../utils/formatters';
import { createUniqueEntityId } from '../utils/idGenerator';
import { makeAuditLog } from './fabricActions';
import { applySetInventoryItemPrice } from './inventoryValuationHelper';
import {
  computeMinStockAlerts,
  computeMovingWeightedAvgPriceRp,
  resolveInventoryWarehouseMutation,
} from './inventoryWarehouseHelper';
import type { AloraDataset } from './storeTypes';

export { applySetInventoryItemPrice, computeMinStockAlerts };

export function applyAddInventoryItem(
  state: AloraDataset,
  params: {
    skuCode: string;
    name: string;
    category: InventoryCategory;
    unit: string;
    minStock: number;
    unitPriceRp?: number;
    photoUrl?: string;
    supplierName?: string;
  },
  actor?: UserProfile | null,
): ActionResult<{ next: AloraDataset; item: InventoryItem }> {
  if (actor !== undefined && (!actor || !hasRoleCapability(actor, 'admin_inventory'))) {
    return { ok: false, message: 'Penambahan barang hanya diizinkan untuk Admin Inventory.' };
  }
  const normalizedSku = params.skuCode.trim().toUpperCase();
  const trimmedName = params.name.trim();
  if (!normalizedSku && !trimmedName) {
    return { ok: false, message: 'Kode barang dan nama barang wajib diisi.' };
  }
  if (!normalizedSku) return { ok: false, message: 'Kode barang wajib diisi.' };
  if (!trimmedName) return { ok: false, message: 'Nama barang wajib diisi.' };

  const duplicate = state.inventoryItems.find(
    (i) => i.skuCode.trim().toUpperCase() === normalizedSku,
  );
  if (duplicate) {
    return { ok: false, message: `Kode SKU ${normalizedSku} sudah digunakan oleh ${duplicate.name}.` };
  }

  const cleanedPhoto = params.photoUrl?.trim();
  const cleanedSupplier = params.supplierName?.trim() || undefined;
  const canSetPrice = actor === undefined ? true : canViewFinancials(actor);
  const resolvedUnitPriceRp =
    canSetPrice && params.unitPriceRp !== undefined && Number.isFinite(params.unitPriceRp)
      ? Math.max(0, params.unitPriceRp)
      : 0;
  const defaultWhId = resolveDefaultWarehouseId(state.warehouses);
  const item: InventoryItem = {
    id: createUniqueEntityId('inv', new Set(state.inventoryItems.map((i) => i.id))),
    skuCode: normalizedSku,
    name: trimmedName,
    category: params.category,
    unit: params.unit.trim() || 'pcs',
    currentStock: 0,
    minStock: Math.max(0, params.minStock),
    unitPriceRp: resolvedUnitPriceRp,
    stockByWarehouse: { [defaultWhId]: 0 },
    inTransitQty: 0,
    ...(cleanedPhoto ? { photoUrl: cleanedPhoto } : {}),
    ...(cleanedSupplier ? { supplierName: cleanedSupplier } : {}),
    updatedAt: new Date().toISOString(),
  };
  const nextAuditLogs = actor
    ? [
        makeAuditLog(
          actor,
          'ADD_INVENTORY_ITEM',
          'inventory_items',
          item.id,
          `Tambah barang baru ${item.skuCode} — ${item.name}`,
        ),
        ...state.auditLogs,
      ]
    : state.auditLogs;

  return {
    ok: true,
    message: `Item ${item.name} berhasil ditambahkan.`,
    data: {
      item,
      next: {
        ...state,
        inventoryItems: [...state.inventoryItems, item],
        auditLogs: nextAuditLogs,
      },
    },
  };
}

export function applyEditInventoryItem(
  state: AloraDataset,
  actor: UserProfile | null,
  params: {
    itemId: string;
    skuCode: string;
    name: string;
    category: InventoryCategory;
    unit: string;
    minStock: number;
    unitPriceRp?: number;
    photoUrl?: string | null;
    supplierName?: string;
  },
): ActionResult<{ next: AloraDataset; item: InventoryItem }> {
  if (!actor || !hasRoleCapability(actor, 'admin_inventory')) {
    return { ok: false, message: 'Perubahan master barang hanya diizinkan untuk Admin Inventory.' };
  }
  const existing = state.inventoryItems.find((i) => i.id === params.itemId);
  if (!existing) return { ok: false, message: 'Item inventory tidak ditemukan.' };

  const normalizedSku = params.skuCode.trim().toUpperCase();
  const trimmedName = params.name.trim();
  if (!normalizedSku && !trimmedName) {
    return { ok: false, message: 'Kode barang dan nama barang wajib diisi.' };
  }
  if (!normalizedSku) return { ok: false, message: 'Kode barang wajib diisi.' };
  if (!trimmedName) return { ok: false, message: 'Nama barang wajib diisi.' };

  const duplicate = state.inventoryItems.find(
    (i) => i.id !== existing.id && i.skuCode.trim().toUpperCase() === normalizedSku,
  );
  if (duplicate) {
    return { ok: false, message: `Kode SKU ${normalizedSku} sudah digunakan oleh ${duplicate.name}.` };
  }

  const resolvedPhoto =
    params.photoUrl === undefined
      ? existing.photoUrl
      : params.photoUrl === null || params.photoUrl.trim() === ''
        ? undefined
        : params.photoUrl.trim();
  const resolvedSupplier =
    params.supplierName === undefined
      ? existing.supplierName
      : params.supplierName.trim() || undefined;
  const canEditPrice = canViewFinancials(actor);
  if (
    canEditPrice &&
    existing.unitPriceRp > 0 &&
    params.unitPriceRp !== undefined &&
    (!Number.isFinite(params.unitPriceRp) || params.unitPriceRp <= 0)
  ) {
    return {
      ok: false,
      message: 'Harga satuan barang yang sudah bernilai tidak boleh diubah menjadi Rp 0.',
    };
  }
  const resolvedUnitPriceRp =
    canEditPrice && params.unitPriceRp !== undefined && Number.isFinite(params.unitPriceRp)
      ? Math.max(0, params.unitPriceRp)
      : existing.unitPriceRp;

  const updated: InventoryItem = {
    ...existing,
    skuCode: normalizedSku,
    name: trimmedName,
    category: params.category,
    unit: params.unit.trim() || existing.unit,
    minStock: Math.max(0, params.minStock),
    unitPriceRp: resolvedUnitPriceRp,
    ...(resolvedPhoto ? { photoUrl: resolvedPhoto } : { photoUrl: undefined }),
    ...(resolvedSupplier ? { supplierName: resolvedSupplier } : { supplierName: undefined }),
    updatedAt: new Date().toISOString(),
  };
  if (!resolvedPhoto) delete updated.photoUrl;
  if (!resolvedSupplier) delete updated.supplierName;

  const nextItems = state.inventoryItems.map((i) => (i.id === existing.id ? updated : i));
  const editLog = makeAuditLog(
    actor,
    'EDIT_INVENTORY_ITEM',
    'inventory_items',
    updated.id,
    `Perbarui master ${updated.skuCode} — ${updated.name}`,
  );
  const priceChanged =
    canEditPrice && resolvedUnitPriceRp > 0 && resolvedUnitPriceRp !== existing.unitPriceRp;
  const priceLog = priceChanged
    ? makeAuditLog(
        actor,
        'ADJUST_INVENTORY_ITEM_PRICE',
        'inventory_items',
        updated.id,
        `Penyesuaian harga satuan ${updated.skuCode} (${updated.name}): ${formatRp(existing.unitPriceRp)} -> ${formatRp(resolvedUnitPriceRp)}/${updated.unit}`,
      )
    : null;
  const nextAuditLogs = priceLog ? [priceLog, editLog, ...state.auditLogs] : [editLog, ...state.auditLogs];

  return {
    ok: true,
    message: `Master barang ${updated.name} berhasil diperbarui.`,
    data: {
      item: updated,
      next: { ...state, inventoryItems: nextItems, auditLogs: nextAuditLogs },
    },
  };
}

export function applyInventoryTransaction(
  state: AloraDataset,
  actor: UserProfile | null,
  params: {
    itemId: string;
    txType: InventoryTxType;
    allocationTarget?: InventoryAllocationTarget;
    spkId?: string;
    qty: number;
    unitPriceRp?: number;
    warehouseId?: string;
    notes?: string;
  },
): ActionResult<AloraDataset> {
  if (!actor || !hasRoleCapability(actor, 'admin_inventory')) {
    return { ok: false, message: 'Mutasi dan stock opname hanya diizinkan untuk Admin Inventory.' };
  }
  if (params.txType === 'transfer') {
    return {
      ok: false,
      message: 'Gunakan fitur Transfer Antar Gudang untuk memindahkan stok aksesoris antar lokasi.',
    };
  }
  const item = state.inventoryItems.find((i) => i.id === params.itemId);
  if (!item) return { ok: false, message: 'Item inventory tidak ditemukan.' };
  const cleanQty = cleanDecimalQty(params.qty);
  if (params.txType !== 'opname' && (!Number.isFinite(params.qty) || cleanQty <= 0)) {
    return { ok: false, message: 'Jumlah transaksi harus > 0.' };
  }
  if (params.txType === 'opname' && (!Number.isFinite(params.qty) || params.qty < 0 || cleanQty < 0)) {
    return { ok: false, message: 'Stok fisik hasil opname tidak boleh negatif.' };
  }

  const target: InventoryAllocationTarget =
    params.txType === 'return_from_spk'
      ? 'spk'
      : params.allocationTarget ?? (params.spkId ? 'spk' : 'umum');

  let returnUnitPrice: number | undefined;
  if (target === 'spk') {
    if (!params.spkId) return { ok: false, message: 'Alokasi ke SPK wajib memilih nomor SPK.' };
    const targetSpk = state.spks.find((s) => s.id === params.spkId);
    if (!targetSpk) return { ok: false, message: 'Data SPK tujuan tidak ditemukan.' };
    const targetSpkCode = targetSpk.spkCode;
    if (params.txType === 'out' && !isSpkEligibleForAccessoryMutation(targetSpk)) {
      return {
        ok: false,
        message: `Pengeluaran barang tidak diizinkan karena ${targetSpkCode} sudah selesai atau dibatalkan.`,
      };
    }
    if (params.txType === 'return_from_spk') {
      if (!isSpkEligibleForAccessoryMutation(targetSpk)) {
        return {
          ok: false,
          message: `Pengembalian barang tidak diizinkan karena ${targetSpkCode} sudah selesai atau dibatalkan.`,
        };
      }
      const allowance = getSpkAccessoryReturnAllowance(state.inventoryTransactions, targetSpk.id, item.id);
      if (allowance.netIssuedQty <= 0) {
        return {
          ok: false,
          message: `Barang ${item.name} belum memiliki pemakaian aktif pada ${targetSpk.spkCode}.`,
        };
      }
      const reqQty = cleanQty;
      if (reqQty > allowance.netIssuedQty + 1e-9) {
        return {
          ok: false,
          message: `Jumlah retur melebihi sisa pemakaian pada ${targetSpk.spkCode} (maksimal ${allowance.netIssuedQty} ${item.unit}).`,
        };
      }
      returnUnitPrice =
        Math.abs(reqQty - allowance.netIssuedQty) <= 1e-9
          ? allowance.netIssuedCostRp / reqQty
          : allowance.returnUnitCostRp;
    }
  }

  const whRes = resolveInventoryWarehouseMutation({
    item,
    warehouses: state.warehouses,
    txType: params.txType,
    qty: cleanQty,
    requestedWarehouseId: params.warehouseId,
    actorDefaultWarehouseId: resolveActorScopedDefaultWarehouseId(actor, state.warehouses, {
      assetKind: 'accessory',
    }),
  });
  if (!whRes.ok || !whRes.data) return { ok: false, message: whRes.message };
  const whAccess = validateActorWarehouseAccess(
    actor,
    whRes.data.targetWarehouseId,
    state.warehouses,
    'Mutasi stok aksesoris',
  );
  if (!whAccess.ok) return { ok: false, message: whAccess.message };

  const { newStock, txQty, targetWarehouseId, stockByWarehouse, inTransitQty } = whRes.data;
  const now = new Date().toISOString();
  const canSetPrice = canViewFinancials(actor);
  const incomingPrice =
    canSetPrice &&
    params.txType === 'in' &&
    params.unitPriceRp !== undefined &&
    Number.isFinite(params.unitPriceRp) &&
    params.unitPriceRp > 0
      ? params.unitPriceRp
      : undefined;
  const txUnitPrice =
    params.txType === 'return_from_spk' && returnUnitPrice !== undefined
      ? returnUnitPrice
      : incomingPrice ?? item.unitPriceRp;
  const nextItemPrice =
    params.txType === 'in'
      ? computeMovingWeightedAvgPriceRp(item, txQty, incomingPrice)
      : params.txType === 'return_from_spk' && returnUnitPrice !== undefined
        ? computeMovingWeightedAvgPriceRp(item, txQty, returnUnitPrice, {
            allowZeroIncomingPrice: true,
          })
        : item.unitPriceRp;

  const tx: InventoryTransaction = {
    id: createUniqueEntityId('itx', new Set(state.inventoryTransactions.map((t) => t.id))),
    itemId: item.id,
    txType: params.txType,
    allocationTarget: target,
    spkId: target === 'spk' ? params.spkId : undefined,
    qty: txQty,
    unitPriceRp: txUnitPrice,
    warehouseId: targetWarehouseId,
    notes: params.notes,
    createdAt: now,
  };

  const nextItems = state.inventoryItems.map((i) =>
    i.id === item.id
      ? {
          ...i,
          currentStock: newStock,
          unitPriceRp: nextItemPrice,
          stockByWarehouse,
          inTransitQty,
          updatedAt: now,
        }
      : i,
  );
  const log = makeAuditLog(
    actor,
    `INV_${params.txType.toUpperCase()}`,
    'inventory_items',
    item.id,
    `${params.txType.toUpperCase()} ${item.name}: stok akhir ${newStock} ${item.unit}`,
  );

  return {
    ok: true,
    message: `Transaksi ${item.name} berhasil disimpan.`,
    data: {
      ...state,
      inventoryItems: nextItems,
      inventoryTransactions: [tx, ...state.inventoryTransactions],
      auditLogs: [log, ...state.auditLogs],
    },
  };
}
