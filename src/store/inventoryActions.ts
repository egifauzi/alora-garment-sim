import {
  getSpkAccessoryReturnAllowance,
  isSpkEligibleForAccessoryMutation,
} from '../domain/inventoryReturnAllowance';
import type {
  ActionResult, InventoryAllocationTarget, InventoryCategory, InventoryItem,
  InventoryTransaction, InventoryTxType, MinStockAlert, UserProfile,
} from '../types';
import { canViewFinancials, formatRp, hasRoleCapability } from '../utils/formatters';
import { createUniqueEntityId } from '../utils/idGenerator';
import { makeAuditLog } from './fabricActions';
import type { AloraDataset } from './storeTypes';

export function computeMinStockAlerts(state: AloraDataset): MinStockAlert[] {
  const alerts: MinStockAlert[] = [];

  for (const motif of state.fabricMotifs) {
    if (!motif.isActive) continue;
    const stockYards = state.fabricRolls
      .filter((r) => r.motifId === motif.id && (r.status === 'in_stock' || r.status === 'pending_scan_in'))
      .reduce((s, r) => s + r.yardInitial, 0);

    if (stockYards < motif.minStockYards) {
      alerts.push({
        id: `alt-kain-${motif.id}`,
        source: 'kain',
        code: motif.motifCode,
        name: `${motif.motifName} (${motif.colorVariant})`,
        currentQty: stockYards,
        minQty: motif.minStockYards,
        unit: 'yard',
        deficitQty: motif.minStockYards - stockYards,
        ...(motif.photoUrl ? { photoUrl: motif.photoUrl } : {}),
      });
    }
  }

  for (const item of state.inventoryItems) {
    if (item.currentStock <= item.minStock) {
      alerts.push({
        id: `alt-inv-${item.id}`,
        source: item.category,
        code: item.skuCode,
        name: item.name,
        currentQty: item.currentStock,
        minQty: item.minStock,
        unit: item.unit,
        deficitQty: Math.max(0, item.minStock - item.currentStock),
        ...(item.photoUrl ? { photoUrl: item.photoUrl } : {}),
      });
    }
  }

  return alerts.sort((a, b) => b.deficitQty - a.deficitQty);
}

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
  },
  actor?: UserProfile | null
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
    (i) => i.skuCode.trim().toUpperCase() === normalizedSku
  );
  if (duplicate) {
    return { ok: false, message: `Kode SKU ${normalizedSku} sudah digunakan oleh ${duplicate.name}.` };
  }

  const cleanedPhoto = params.photoUrl?.trim();
  const canSetPrice = actor === undefined ? true : canViewFinancials(actor);
  const resolvedUnitPriceRp =
    canSetPrice && params.unitPriceRp !== undefined && Number.isFinite(params.unitPriceRp)
      ? Math.max(0, params.unitPriceRp)
      : 0;
  const item: InventoryItem = {
    id: createUniqueEntityId('inv', new Set(state.inventoryItems.map((i) => i.id))),
    skuCode: normalizedSku,
    name: trimmedName,
    category: params.category,
    unit: params.unit.trim() || 'pcs',
    currentStock: 0,
    minStock: Math.max(0, params.minStock),
    unitPriceRp: resolvedUnitPriceRp,
    ...(cleanedPhoto ? { photoUrl: cleanedPhoto } : {}),
    updatedAt: new Date().toISOString(),
  };
  const nextAuditLogs = actor
    ? [
        makeAuditLog(
          actor,
          'ADD_INVENTORY_ITEM',
          'inventory_items',
          item.id,
          `Tambah barang baru ${item.skuCode} — ${item.name}`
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
  }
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
    (i) => i.id !== existing.id && i.skuCode.trim().toUpperCase() === normalizedSku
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
  const canEditPrice = canViewFinancials(actor);
  const resolvedUnitPriceRp =
    canEditPrice && params.unitPriceRp !== undefined && Number.isFinite(params.unitPriceRp)
      ? Math.max(0, params.unitPriceRp)
      : existing.unitPriceRp;

  const updated: InventoryItem = {
    id: existing.id,
    skuCode: normalizedSku,
    name: trimmedName,
    category: params.category,
    unit: params.unit.trim() || existing.unit,
    currentStock: existing.currentStock,
    minStock: Math.max(0, params.minStock),
    unitPriceRp: resolvedUnitPriceRp,
    ...(resolvedPhoto ? { photoUrl: resolvedPhoto } : {}),
    updatedAt: new Date().toISOString(),
  };

  const nextItems = state.inventoryItems.map((i) => (i.id === existing.id ? updated : i));
  const log = makeAuditLog(
    actor,
    'EDIT_INVENTORY_ITEM',
    'inventory_items',
    updated.id,
    `Perbarui master ${updated.skuCode} — ${updated.name}`
  );

  return {
    ok: true,
    message: `Master barang ${updated.name} berhasil diperbarui.`,
    data: {
      item: updated,
      next: { ...state, inventoryItems: nextItems, auditLogs: [log, ...state.auditLogs] },
    },
  };
}

export function applySetInventoryItemPrice(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { itemId: string; unitPriceRp: number; reason?: string }
): ActionResult<{ next: AloraDataset; item: InventoryItem }> {
  if (!actor || !canViewFinancials(actor)) {
    return {
      ok: false,
      message: 'Penetapan harga satuan aksesoris hanya diizinkan untuk Owner atau Admin Finance.',
    };
  }
  const existing = state.inventoryItems.find((i) => i.id === params.itemId);
  if (!existing) return { ok: false, message: 'Item inventory tidak ditemukan.' };
  if (!Number.isFinite(params.unitPriceRp) || Math.round(params.unitPriceRp) <= 0) {
    return { ok: false, message: 'Harga satuan barang harus lebih dari Rp 0.' };
  }

  const nextPrice = Math.round(params.unitPriceRp);
  const now = new Date().toISOString();
  const updated: InventoryItem = { ...existing, unitPriceRp: nextPrice, updatedAt: now };
  const nextItems = state.inventoryItems.map((i) => (i.id === existing.id ? updated : i));
  const nextTransactions = state.inventoryTransactions.map((tx) =>
    tx.itemId === existing.id && tx.unitPriceRp === 0 ? { ...tx, unitPriceRp: nextPrice } : tx
  );
  const trimmedReason = params.reason?.trim() ?? '';
  const log = makeAuditLog(
    actor,
    'SET_INVENTORY_ITEM_PRICE',
    'inventory_items',
    updated.id,
    `Harga satuan ${updated.skuCode} (${updated.name}) ditetapkan ${formatRp(nextPrice)}/${updated.unit}${trimmedReason ? ` (${trimmedReason})` : ''}`
  );

  return {
    ok: true,
    message: `Harga satuan ${updated.name} berhasil ditetapkan ${formatRp(nextPrice)}/${updated.unit}.`,
    data: {
      item: updated,
      next: {
        ...state,
        inventoryItems: nextItems,
        inventoryTransactions: nextTransactions,
        auditLogs: [log, ...state.auditLogs],
      },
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
    notes?: string;
  }
): ActionResult<AloraDataset> {
  if (!actor || !hasRoleCapability(actor, 'admin_inventory')) {
    return { ok: false, message: 'Mutasi dan stock opname hanya diizinkan untuk Admin Inventory.' };
  }
  const item = state.inventoryItems.find((i) => i.id === params.itemId);
  if (!item) return { ok: false, message: 'Item inventory tidak ditemukan.' };
  if (params.txType !== 'opname' && (!Number.isFinite(params.qty) || params.qty <= 0)) {
    return { ok: false, message: 'Jumlah transaksi harus > 0.' };
  }
  if (params.txType === 'opname' && (!Number.isFinite(params.qty) || params.qty < 0)) {
    return { ok: false, message: 'Stok fisik hasil opname tidak boleh negatif.' };
  }
  if (params.txType === 'out' && params.qty > item.currentStock) {
    return {
      ok: false,
      message: `Stok ${item.name} tidak mencukupi (tersedia ${item.currentStock} ${item.unit}).`,
    };
  }
  const target: InventoryAllocationTarget =
    params.txType === 'return_from_spk'
      ? 'spk'
      : params.allocationTarget ?? (params.spkId ? 'spk' : 'umum');

  let returnUnitPrice: number | undefined;
  if (target === 'spk') {
    if (!params.spkId) {
      return { ok: false, message: 'Alokasi ke SPK wajib memilih nomor SPK.' };
    }
    const targetSpk = state.spks.find((s) => s.id === params.spkId);
    if (!targetSpk) {
      return { ok: false, message: 'Data SPK tujuan tidak ditemukan.' };
    }
    const targetSpkCode = targetSpk.spkCode;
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
      if (params.qty > allowance.netIssuedQty) {
        return {
          ok: false,
          message: `Jumlah retur melebihi sisa pemakaian pada ${targetSpk.spkCode} (maksimal ${allowance.netIssuedQty} ${item.unit}).`,
        };
      }
      returnUnitPrice =
        params.qty === allowance.netIssuedQty
          ? allowance.netIssuedCostRp / params.qty
          : allowance.returnUnitCostRp;
    }
  }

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
  const unitPrice =
    params.txType === 'return_from_spk' && returnUnitPrice !== undefined
      ? returnUnitPrice
      : incomingPrice ?? item.unitPriceRp;

  let newStock = item.currentStock;
  if (params.txType === 'in' || params.txType === 'return_from_spk') {
    newStock = item.currentStock + params.qty;
  } else if (params.txType === 'out') {
    newStock = item.currentStock - params.qty;
  } else if (params.txType === 'opname') {
    newStock = params.qty;
  }

  const tx: InventoryTransaction = {
    id: createUniqueEntityId('itx', new Set(state.inventoryTransactions.map((t) => t.id))),
    itemId: item.id,
    txType: params.txType,
    allocationTarget: target,
    spkId: target === 'spk' ? params.spkId : undefined,
    qty: params.txType === 'opname' ? params.qty - item.currentStock : params.qty,
    unitPriceRp: unitPrice,
    notes: params.notes,
    createdAt: now,
  };

  const nextItems = state.inventoryItems.map((i) =>
    i.id === item.id
      ? { ...i, currentStock: newStock, unitPriceRp: incomingPrice ?? i.unitPriceRp, updatedAt: now }
      : i
  );
  const log = makeAuditLog(
    actor,
    `INV_${params.txType.toUpperCase()}`,
    'inventory_items',
    item.id,
    `${params.txType.toUpperCase()} ${item.name}: stok akhir ${newStock} ${item.unit}`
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
