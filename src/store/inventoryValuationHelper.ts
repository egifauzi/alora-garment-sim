import type { ActionResult, InventoryItem, UserProfile } from '../types';
import { canViewFinancials, formatRp } from '../utils/formatters';
import { makeAuditLog } from './fabricActions';
import type { AloraDataset } from './storeTypes';

export function applySetInventoryItemPrice(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { itemId: string; unitPriceRp: number; reason?: string; applyToPendingOnly?: boolean },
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

  const prevPrice = existing.unitPriceRp;
  const nextPrice = Math.round(params.unitPriceRp);
  const now = new Date().toISOString();
  const updated: InventoryItem = { ...existing, unitPriceRp: nextPrice, updatedAt: now };
  const nextItems = state.inventoryItems.map((i) => (i.id === existing.id ? updated : i));

  // Always backfill pending Rp 0 transactions while preserving historical priced SPK costs (> 0).
  const nextTransactions = state.inventoryTransactions.map((tx) =>
    tx.itemId === existing.id && tx.unitPriceRp === 0 ? { ...tx, unitPriceRp: nextPrice } : tx,
  );

  const trimmedReason = params.reason?.trim() ?? '';
  const isAdjustment = prevPrice > 0;
  const log = makeAuditLog(
    actor,
    isAdjustment ? 'ADJUST_INVENTORY_ITEM_PRICE' : 'SET_INVENTORY_ITEM_PRICE',
    'inventory_items',
    updated.id,
    isAdjustment
      ? `Penyesuaian harga satuan ${updated.skuCode} (${updated.name}): ${formatRp(prevPrice)} -> ${formatRp(nextPrice)}/${updated.unit} (biaya SPK historis tetap terjaga)${trimmedReason ? ` — ${trimmedReason}` : ''}`
      : `Harga satuan ${updated.skuCode} (${updated.name}) ditetapkan ${formatRp(nextPrice)}/${updated.unit}${trimmedReason ? ` (${trimmedReason})` : ''}`,
  );

  return {
    ok: true,
    message: isAdjustment
      ? `Harga satuan ${updated.name} disesuaikan dari ${formatRp(prevPrice)} menjadi ${formatRp(nextPrice)}/${updated.unit}.`
      : `Harga satuan ${updated.name} berhasil ditetapkan ${formatRp(nextPrice)}/${updated.unit}.`,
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
