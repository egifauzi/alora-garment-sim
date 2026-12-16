import {
  cleanDecimalQty,
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
  resolveEntityWarehouseId,
} from '../data/seedWarehouses';
import type {
  ActionResult,
  FabricRoll,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  InventoryItem,
  InventoryTransaction,
  UserProfile,
  WarehouseSite,
  WarehouseTransferItem,
  WarehouseTransferRecord,
} from '../types';
import { toWibDateKey } from '../utils/formatters';
import { allocateNextSequentialCode, createUniqueEntityId } from '../utils/idGenerator';
import type { AloraDataset, CreateWarehouseTransferPayload } from './storeTypes';

const ACTIVE_ROLL_HOLD_STATUSES: ReadonlySet<FabricRoll['status']> = new Set([
  'in_stock',
  'pending_scan_in',
  'menunggu_kembali_rak',
  'ditahan_meja_gelar',
  'in_transit_warehouse',
]);

export interface TransferMutationDraft {
  items: WarehouseTransferItem[];
  fabricRolls?: FabricRoll[];
  fgBatches?: FinishedGoodsBatch[];
  fgUnits?: FinishedGoodsUnit[];
  inventoryItems?: InventoryItem[];
  inventoryTransactions?: InventoryTransaction[];
}

export function countWarehouseActiveAssets(
  state: AloraDataset,
  warehouseId: string,
): { rolls: number; fgBatches: number; accessorySkus: number; inTransitTransfers: number } {
  const defaultWhId = resolveDefaultWarehouseId(state.warehouses);
  const rolls = state.fabricRolls.filter(
    (r) =>
      ACTIVE_ROLL_HOLD_STATUSES.has(r.status) &&
      (resolveEntityWarehouseId(r.warehouseId, state.warehouses) === warehouseId ||
        r.transitTargetWarehouseId === warehouseId),
  ).length;
  const fgBatches = state.fgBatches.filter(
    (b) =>
      (b.status === 'pending_scan_in' ||
        ((b.status === 'in_stock' || b.status === 'in_transit_warehouse') && b.inStockPcs > 0)) &&
      (resolveEntityWarehouseId(b.warehouseId, state.warehouses) === warehouseId ||
        b.transitTargetWarehouseId === warehouseId),
  ).length;
  const accessorySkus = state.inventoryItems.filter(
    (item) => (normalizeInventoryStockByWarehouse(item, defaultWhId)[warehouseId] ?? 0) > 0,
  ).length;
  const inTransitTransfers = state.warehouseTransfers.filter(
    (t) =>
      t.status === 'in_transit' &&
      (t.fromWarehouseId === warehouseId || t.toWarehouseId === warehouseId),
  ).length;
  return { rolls, fgBatches, accessorySkus, inTransitTransfers };
}

export const MULTI_WAREHOUSE_DISABLED_MESSAGE =
  'Fitur Multi-Gudang & Transfer Antar Gudang sedang dinonaktifkan.';

export function validateDisableMultiWarehouse(state: AloraDataset): ActionResult {
  const defaultWhId = resolveDefaultWarehouseId(state.warehouses);
  const inTransit = state.warehouseTransfers.filter((t) => t.status === 'in_transit').length;
  const rolls = state.fabricRolls.filter(
    (r) =>
      r.status === 'in_transit_warehouse' ||
      (resolveEntityWarehouseId(r.warehouseId, state.warehouses) !== defaultWhId &&
        r.status !== 'consumed_in_spk' &&
        r.status !== 'selesai_retur'),
  ).length;
  const fgBatches = state.fgBatches.filter(
    (b) =>
      b.status === 'in_transit_warehouse' ||
      (resolveEntityWarehouseId(b.warehouseId, state.warehouses) !== defaultWhId &&
        (b.inStockPcs > 0 || b.status === 'pending_scan_in')),
  ).length;
  const accessorySkus = state.inventoryItems.filter(
    (item) =>
      (item.inTransitQty ?? 0) > 0 ||
      Object.entries(normalizeInventoryStockByWarehouse(item, defaultWhId)).some(
        ([whId, qty]) => whId !== defaultWhId && qty > 0,
      ),
  ).length;
  const activeSpks = state.spks.filter(
    (s) =>
      resolveEntityWarehouseId(s.warehouseId, state.warehouses) !== defaultWhId &&
      s.status !== 'completed' &&
      s.status !== 'cancelled',
  ).length;
  if (inTransit + rolls + fgBatches + accessorySkus + activeSpks === 0) {
    return { ok: true, message: 'OK' };
  }
  const parts: string[] = [];
  if (inTransit > 0) parts.push(`${inTransit} transfer dalam perjalanan`);
  if (rolls > 0) parts.push(`${rolls} roll kain`);
  if (fgBatches > 0) parts.push(`${fgBatches} batch barang jadi`);
  if (accessorySkus > 0) parts.push(`${accessorySkus} SKU aksesoris`);
  if (activeSpks > 0) parts.push(`${activeSpks} SPK aktif`);
  return {
    ok: false,
    message: `Mode Multi-Gudang tidak dapat dinonaktifkan karena masih ada ${parts.join(', ')} di gudang cabang atau dalam perjalanan. Pindahkan atau selesaikan ke gudang utama terlebih dahulu.`,
  };
}

export function generateTransferSjNumber(
  existingTransfers: readonly WarehouseTransferRecord[],
  nowIso: string,
): string {
  const dateCompact = toWibDateKey(nowIso).replace(/-/g, '').slice(2);
  const prefix = `SJ-TRF-${dateCompact}-`;
  const todayCount = existingTransfers.filter((t) =>
    t.sjNumber.toUpperCase().startsWith(prefix),
  ).length;
  return allocateNextSequentialCode(
    existingTransfers.map((t) => t.sjNumber),
    (seq) => `${prefix}${String(seq).padStart(3, '0')}`,
    todayCount + 1,
  ).code;
}

export function buildFabricRollTransferMutation(
  state: AloraDataset,
  actor: UserProfile,
  params: CreateWarehouseTransferPayload,
  fromWh: WarehouseSite,
  toWh: WarehouseSite,
  transferId: string,
  now: string,
): ActionResult<TransferMutationDraft> {
  const rollIds = Array.from(new Set((params.rollIds ?? []).filter(Boolean)));
  if (rollIds.length === 0) {
    return { ok: false, message: 'Pilih minimal 1 roll kain yang akan ditransfer.' };
  }
  const rollIdSet = new Set(rollIds);
  const selectedRolls = state.fabricRolls.filter((r) => rollIdSet.has(r.id));
  if (selectedRolls.length !== rollIds.length) {
    return { ok: false, message: 'Sebagian roll kain yang dipilih tidak ditemukan.' };
  }
  for (const roll of selectedRolls) {
    if (roll.status !== 'in_stock') {
      return {
        ok: false,
        message: `Roll ${roll.qrCode} tidak berstatus tersedia di rak sehingga tidak dapat ditransfer.`,
      };
    }
    if (resolveEntityWarehouseId(roll.warehouseId, state.warehouses) !== fromWh.id) {
      return { ok: false, message: `Roll ${roll.qrCode} tidak berada di gudang asal ${fromWh.name}.` };
    }
  }

  const targetRack = params.targetRackLocation?.trim().toUpperCase() || undefined;
  const notes = params.notes?.trim() || undefined;
  const motifMap = new Map(state.fabricMotifs.map((m) => [m.id, m]));
  const items: WarehouseTransferItem[] = selectedRolls.map((roll) => ({
    kind: 'fabric_roll',
    refId: roll.id,
    code: roll.qrCode,
    label: `${motifMap.get(roll.motifId)?.motifName ?? roll.motifId} • Roll #${roll.rollNumber}`,
    qty: roll.yardInitial,
    unit: 'yard',
    targetRackLocation: targetRack || roll.rackLocation,
  }));

  const nextRolls: FabricRoll[] = state.fabricRolls.map((roll) => {
    if (!rollIdSet.has(roll.id)) return roll;
    const nextRack = targetRack || roll.rackLocation;
    const outEntry = {
      at: now,
      actorName: actor.fullName,
      action: 'transfer_out_warehouse' as const,
      receivingLocation: `${fromWh.name} -> ${toWh.name}`,
      reason: notes,
    };
    if (params.mode === 'instant') {
      const updated: FabricRoll = {
        ...roll,
        warehouseId: toWh.id,
        rackLocation: nextRack,
        rollHistory: [
          ...(roll.rollHistory ?? []),
          outEntry,
          {
            at: now,
            actorName: actor.fullName,
            action: 'transfer_receive_warehouse',
            receivingLocation: `${toWh.name} (${nextRack})`,
            reason: notes,
          },
        ],
      };
      delete updated.transitTargetWarehouseId;
      delete updated.transitTransferId;
      return updated;
    }
    return {
      ...roll,
      status: 'in_transit_warehouse',
      warehouseId: fromWh.id,
      transitTargetWarehouseId: toWh.id,
      transitTransferId: transferId,
      rollHistory: [...(roll.rollHistory ?? []), outEntry],
    };
  });

  return { ok: true, message: 'OK', data: { items, fabricRolls: nextRolls } };
}

export function buildAccessoryTransferMutation(
  state: AloraDataset,
  params: CreateWarehouseTransferPayload,
  fromWh: WarehouseSite,
  toWh: WarehouseSite,
  transferId: string,
  sjNumber: string,
  now: string,
): ActionResult<TransferMutationDraft> {
  if (!params.inventoryItemId) {
    return { ok: false, message: 'Pilih item aksesoris/sparepart yang akan ditransfer.' };
  }
  const item = state.inventoryItems.find((i) => i.id === params.inventoryItemId);
  if (!item) return { ok: false, message: 'Item inventory tidak ditemukan.' };
  const rawQty = params.accessoryQty ?? 0;
  const qty = cleanDecimalQty(rawQty);
  if (!Number.isFinite(rawQty) || qty <= 0) {
    return { ok: false, message: 'Jumlah transfer aksesoris harus lebih dari 0.' };
  }

  const defaultWhId = resolveDefaultWarehouseId(state.warehouses);
  const stockMap = normalizeInventoryStockByWarehouse(item, defaultWhId);
  const availableAtFrom = cleanDecimalQty(stockMap[fromWh.id] ?? 0);
  if (qty > availableAtFrom + 1e-9) {
    return {
      ok: false,
      message: `Stok ${item.name} di ${fromWh.name} tidak mencukupi (tersedia ${availableAtFrom} ${item.unit}).`,
    };
  }

  const nextStockMap: Record<string, number> = { ...stockMap };
  const remainingFrom = cleanDecimalQty(Math.max(0, availableAtFrom - qty));
  if (remainingFrom > 0) nextStockMap[fromWh.id] = remainingFrom;
  else delete nextStockMap[fromWh.id];

  let nextInTransit = cleanDecimalQty(Math.max(0, item.inTransitQty ?? 0));
  if (params.mode === 'instant') {
    nextStockMap[toWh.id] = cleanDecimalQty((nextStockMap[toWh.id] ?? 0) + qty);
  } else {
    nextInTransit = cleanDecimalQty(nextInTransit + qty);
  }

  const nextItems: InventoryItem[] = state.inventoryItems.map((i) =>
    i.id === item.id
      ? { ...i, stockByWarehouse: nextStockMap, inTransitQty: nextInTransit, updatedAt: now }
      : i,
  );
  const tx: InventoryTransaction = {
    id: createUniqueEntityId('itx', new Set(state.inventoryTransactions.map((t) => t.id))),
    itemId: item.id,
    txType: 'transfer',
    allocationTarget: 'umum',
    qty,
    unitPriceRp: item.unitPriceRp,
    warehouseId: fromWh.id,
    toWarehouseId: toWh.id,
    transferId,
    notes: params.notes?.trim() || `Transfer ${fromWh.name} -> ${toWh.name} (${sjNumber})`,
    createdAt: now,
  };
  return {
    ok: true,
    message: 'OK',
    data: {
      items: [{ kind: 'accessory', refId: item.id, code: item.skuCode, label: item.name, qty, unit: item.unit }],
      inventoryItems: nextItems,
      inventoryTransactions: [tx, ...state.inventoryTransactions],
    },
  };
}

export function applyCancelRollTransferMutation(params: {
  state: AloraDataset;
  actor: UserProfile;
  transfer: WarehouseTransferRecord;
  fromWhName: string;
  cancelReason: string | undefined;
  now: string;
}): ActionResult<Pick<AloraDataset, 'fabricRolls'>> {
  const { state, actor, transfer, fromWhName, cancelReason, now } = params;
  const itemByRefId = new Map(transfer.items.map((it) => [it.refId, it]));
  for (const item of transfer.items) {
    const roll = state.fabricRolls.find((r) => r.id === item.refId);
    if (!roll || roll.status !== 'in_transit_warehouse') {
      return {
        ok: false,
        message: `Roll kain ${item.code} tidak lagi berstatus transit antar gudang.`,
      };
    }
    if (roll.transitTransferId && roll.transitTransferId !== transfer.id) {
      return {
        ok: false,
        message: `Roll kain ${item.code} terikat pada dokumen transfer lain.`,
      };
    }
  }
  const fabricRolls: FabricRoll[] = state.fabricRolls.map((roll) => {
    const matched = roll.transitTransferId === transfer.id || itemByRefId.has(roll.id);
    if (!matched || roll.status !== 'in_transit_warehouse') return roll;
    const updated: FabricRoll = {
      ...roll,
      status: 'in_stock',
      warehouseId: transfer.fromWarehouseId,
      rollHistory: [
        ...(roll.rollHistory ?? []),
        {
          at: now,
          actorName: actor.fullName,
          action: 'transfer_cancel_warehouse',
          receivingLocation: `${fromWhName} (${roll.rackLocation})`,
          reason: cancelReason,
        },
      ],
    };
    delete updated.transitTargetWarehouseId;
    delete updated.transitTransferId;
    return updated;
  });
  return { ok: true, message: 'OK', data: { fabricRolls } };
}

export function applyCancelAccessoryTransferMutation(params: {
  state: AloraDataset;
  transfer: WarehouseTransferRecord;
  now: string;
}): ActionResult<Pick<AloraDataset, 'inventoryItems'>> {
  const { state, transfer, now } = params;
  const itemByRefId = new Map(transfer.items.map((it) => [it.refId, it]));
  for (const itemMeta of transfer.items) {
    const item = state.inventoryItems.find((i) => i.id === itemMeta.refId);
    if (!item) {
      return { ok: false, message: `Item aksesoris ${itemMeta.code} tidak ditemukan.` };
    }
    const currentTransit = cleanDecimalQty(item.inTransitQty ?? 0);
    if (currentTransit + 1e-9 < itemMeta.qty) {
      return {
        ok: false,
        message: `Stok transit ${item.name} (${currentTransit}) tidak mencukupi untuk pembatalan (${itemMeta.qty}).`,
      };
    }
  }
  const defaultWhId = resolveDefaultWarehouseId(state.warehouses);
  const inventoryItems: InventoryItem[] = state.inventoryItems.map((item) => {
    const itemMeta = itemByRefId.get(item.id);
    if (!itemMeta) return item;
    const stockMap = normalizeInventoryStockByWarehouse(item, defaultWhId);
    const nextInTransit = cleanDecimalQty(Math.max(0, (item.inTransitQty ?? 0) - itemMeta.qty));
    const nextAtFrom = cleanDecimalQty((stockMap[transfer.fromWarehouseId] ?? 0) + itemMeta.qty);
    return {
      ...item,
      stockByWarehouse: {
        ...stockMap,
        [transfer.fromWarehouseId]: nextAtFrom,
      },
      inTransitQty: nextInTransit,
      updatedAt: now,
    };
  });
  return { ok: true, message: 'OK', data: { inventoryItems } };
}
