import {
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
  UserProfile,
  WarehouseSite,
  WarehouseTransferItem,
  WarehouseTransferRecord,
} from '../types';
import { normalizeQrPayload } from '../utils/formatters';
import { allocateNextFgBatchQr, createUniqueEntityId } from '../utils/idGenerator';
import type { AloraDataset, CreateWarehouseTransferPayload } from './storeTypes';
import type { TransferMutationDraft } from './warehouseTransferHelpers';

export function buildFgBatchTransferMutation(
  state: AloraDataset,
  params: CreateWarehouseTransferPayload,
  fromWh: WarehouseSite,
  toWh: WarehouseSite,
  transferId: string,
  now: string,
): ActionResult<TransferMutationDraft> {
  if (!params.fgBatchId) {
    return { ok: false, message: 'Pilih batch Barang Jadi yang akan ditransfer.' };
  }
  const batch = state.fgBatches.find((b) => b.id === params.fgBatchId);
  if (!batch) return { ok: false, message: 'Batch Barang Jadi tidak ditemukan.' };
  if (batch.status !== 'in_stock' || batch.inStockPcs <= 0) {
    return { ok: false, message: `Batch ${batch.batchQr} belum siap stok atau stoknya 0 Pcs.` };
  }
  if (resolveEntityWarehouseId(batch.warehouseId, state.warehouses) !== fromWh.id) {
    return { ok: false, message: `Batch ${batch.batchQr} tidak berada di gudang asal ${fromWh.name}.` };
  }

  const qty = params.fgQtyPcs ?? batch.inStockPcs;
  if (!Number.isInteger(qty) || qty <= 0 || qty > batch.inStockPcs) {
    return {
      ok: false,
      message: `Jumlah transfer batch harus bilangan bulat antara 1 s/d ${batch.inStockPcs} Pcs.`,
    };
  }

  let selectedUnitQrs: string[] = [];
  if (batch.trackingMode === 'per_pcs') {
    const inStockUnits = state.fgUnits.filter(
      (u) => u.batchId === batch.id && u.status === 'in_stock',
    );
    if (params.fgUnitQrs !== undefined) {
      const normalized = params.fgUnitQrs.map(normalizeQrPayload).filter(Boolean);
      const unique = Array.from(new Set(normalized));
      if (unique.length !== normalized.length) {
        return { ok: false, message: 'Terdeteksi QR polybag duplikat pada daftar transfer.' };
      }
      if (unique.length !== qty) {
        return {
          ok: false,
          message: `Mode Per-Pcs wajib memilih tepat ${qty} QR polybag (terpilih ${unique.length}).`,
        };
      }
      const inStockQrSet = new Set(inStockUnits.map((u) => u.unitQr));
      const invalidQr = unique.find((qr) => !inStockQrSet.has(qr));
      if (invalidQr) {
        return {
          ok: false,
          message: `QR polybag ${invalidQr} tidak tersedia di stok batch ${batch.batchQr}.`,
        };
      }
      selectedUnitQrs = unique;
    } else if (inStockUnits.length >= qty) {
      selectedUnitQrs = inStockUnits.slice(0, qty).map((u) => u.unitQr);
    }
  }

  const targetRack = params.targetRackLocation?.trim().toUpperCase() || undefined;
  const hasPendingUnits =
    batch.trackingMode === 'per_pcs' &&
    state.fgUnits.some((u) => u.batchId === batch.id && u.status === 'pending_scan_in');
  const shouldSplitChild = qty < batch.inStockPcs || hasPendingUnits;
  const spkCode = state.spks.find((s) => s.id === batch.spkId)?.spkCode ?? batch.spkId;

  if (!shouldSplitChild) {
    const nextBatches: FinishedGoodsBatch[] = state.fgBatches.map((b) => {
      if (b.id !== batch.id) return b;
      if (params.mode === 'instant') {
        const updated: FinishedGoodsBatch = {
          ...b,
          status: 'in_stock',
          warehouseId: toWh.id,
          rackLocation: targetRack || b.rackLocation,
        };
        delete updated.transitTargetWarehouseId;
        delete updated.transitTransferId;
        return updated;
      }
      return {
        ...b,
        status: 'in_transit_warehouse',
        warehouseId: fromWh.id,
        transitTargetWarehouseId: toWh.id,
        transitTransferId: transferId,
      };
    });
    const item: WarehouseTransferItem = {
      kind: 'fg_batch',
      refId: batch.id,
      code: batch.batchQr,
      label: `${spkCode} • Grade ${batch.grade} (${batch.sizeLabel})`,
      qty,
      unit: 'pcs',
      targetRackLocation: targetRack || batch.rackLocation,
      ...(selectedUnitQrs.length > 0 ? { unitQrs: selectedUnitQrs } : {}),
    };
    return { ok: true, message: 'OK', data: { items: [item], fgBatches: nextBatches } };
  }

  const { batchQr: childBatchQr } = allocateNextFgBatchQr(state.fgBatches);
  const childId = createUniqueEntityId('fgb-trf', new Set(state.fgBatches.map((b) => b.id)));
  const remainingInStock = batch.inStockPcs - qty;
  const childBatch: FinishedGoodsBatch = {
    id: childId,
    batchQr: childBatchQr,
    spkId: batch.spkId,
    spkMotifId: batch.spkMotifId,
    grade: batch.grade,
    trackingMode: batch.trackingMode,
    sizeLabel: batch.sizeLabel,
    rackLocation: params.mode === 'instant' ? (targetRack || batch.rackLocation) : batch.rackLocation,
    initialPcs: qty,
    inStockPcs: qty,
    shippedPcs: 0,
    status: params.mode === 'instant' ? 'in_stock' : 'in_transit_warehouse',
    warehouseId: params.mode === 'instant' ? toWh.id : fromWh.id,
    ...(params.mode === 'two_step'
      ? { transitTargetWarehouseId: toWh.id, transitTransferId: transferId }
      : {}),
    parentBatchId: batch.id,
    createdAt: now,
    scannedInAt: now,
  };

  const nextBatches: FinishedGoodsBatch[] = [
    ...state.fgBatches.map((b) =>
      b.id === batch.id
        ? {
            ...b,
            initialPcs: Math.max(b.shippedPcs + remainingInStock, b.initialPcs - qty),
            inStockPcs: remainingInStock,
            status:
              remainingInStock > 0
                ? ('in_stock' as const)
                : hasPendingUnits
                  ? ('pending_scan_in' as const)
                  : ('depleted' as const),
          }
        : b,
    ),
    childBatch,
  ];
  const qrSet = new Set(selectedUnitQrs);
  const nextUnits: FinishedGoodsUnit[] =
    batch.trackingMode === 'per_pcs' && qrSet.size > 0
      ? state.fgUnits.map((u) =>
          u.batchId === batch.id && qrSet.has(u.unitQr) ? { ...u, batchId: childId } : u,
        )
      : state.fgUnits;

  const item: WarehouseTransferItem = {
    kind: 'fg_batch',
    refId: childId,
    code: childBatchQr,
    label: `${spkCode} • Grade ${batch.grade} (${batch.sizeLabel}) [Pecah dari ${batch.batchQr}]`,
    qty,
    unit: 'pcs',
    targetRackLocation: targetRack || batch.rackLocation,
    ...(selectedUnitQrs.length > 0 ? { unitQrs: selectedUnitQrs } : {}),
    childBatchId: childId,
  };
  return {
    ok: true,
    message: 'OK',
    data: { items: [item], fgBatches: nextBatches, fgUnits: nextUnits },
  };
}

export function applyReceiveTransferAssetMutation(params: {
  state: AloraDataset;
  actor: UserProfile;
  transfer: WarehouseTransferRecord;
  targetRack: string | undefined;
  toWhName: string;
  now: string;
}): Pick<AloraDataset, 'fabricRolls' | 'fgBatches' | 'inventoryItems'> {
  const { state, actor, transfer, targetRack, toWhName, now } = params;
  const itemByRefId = new Map(transfer.items.map((it) => [it.refId, it]));

  if (transfer.assetKind === 'fabric_roll') {
    const fabricRolls: FabricRoll[] = state.fabricRolls.map((roll) => {
      const matched = roll.transitTransferId === transfer.id || itemByRefId.has(roll.id);
      if (!matched || roll.status !== 'in_transit_warehouse') return roll;
      const nextRack = targetRack || itemByRefId.get(roll.id)?.targetRackLocation || roll.rackLocation;
      const updated: FabricRoll = {
        ...roll,
        status: 'in_stock',
        warehouseId: transfer.toWarehouseId,
        rackLocation: nextRack,
        rollHistory: [
          ...(roll.rollHistory ?? []),
          {
            at: now,
            actorName: actor.fullName,
            action: 'transfer_receive_warehouse',
            receivingLocation: `${toWhName} (${nextRack})`,
            reason: transfer.notes,
          },
        ],
      };
      delete updated.transitTargetWarehouseId;
      delete updated.transitTransferId;
      return updated;
    });
    return { fabricRolls, fgBatches: state.fgBatches, inventoryItems: state.inventoryItems };
  }

  if (transfer.assetKind === 'fg_batch') {
    const fgBatches: FinishedGoodsBatch[] = state.fgBatches.map((batch) => {
      const matched = batch.transitTransferId === transfer.id || itemByRefId.has(batch.id);
      if (!matched || batch.status !== 'in_transit_warehouse') return batch;
      const nextRack = targetRack || itemByRefId.get(batch.id)?.targetRackLocation || batch.rackLocation;
      const updated: FinishedGoodsBatch = {
        ...batch,
        status: 'in_stock',
        warehouseId: transfer.toWarehouseId,
        rackLocation: nextRack,
      };
      delete updated.transitTargetWarehouseId;
      delete updated.transitTransferId;
      return updated;
    });
    return { fabricRolls: state.fabricRolls, fgBatches, inventoryItems: state.inventoryItems };
  }

  const defaultWhId = resolveDefaultWarehouseId(state.warehouses);
  const inventoryItems: InventoryItem[] = state.inventoryItems.map((item) => {
    const itemMeta = itemByRefId.get(item.id);
    if (!itemMeta) return item;
    const stockMap = normalizeInventoryStockByWarehouse(item, defaultWhId);
    const nextInTransit = Math.max(0, (item.inTransitQty ?? 0) - itemMeta.qty);
    return {
      ...item,
      stockByWarehouse: {
        ...stockMap,
        [transfer.toWarehouseId]: (stockMap[transfer.toWarehouseId] ?? 0) + itemMeta.qty,
      },
      inTransitQty: nextInTransit,
      updatedAt: now,
    };
  });
  return { fabricRolls: state.fabricRolls, fgBatches: state.fgBatches, inventoryItems };
}
