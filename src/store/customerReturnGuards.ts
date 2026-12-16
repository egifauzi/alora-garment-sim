import { resolveEntityWarehouseId } from '../data/seedWarehouses';
import type {
  ActionResult,
  CustomerReturn,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  GarmentGrade,
} from '../types';
import { allocateNextFgBatchQr, createUniqueEntityId } from '../utils/idGenerator';
import type { AloraDataset } from './storeTypes';

export function selectShippedUnitIdsForReturn(
  state: AloraDataset,
  cr: CustomerReturn,
): Set<string> {
  const preferredQrs = new Set(
    cr.outboundId
      ? (state.outboundLogs.find((o) => o.id === cr.outboundId)?.unitQrs ?? [])
      : [],
  );
  const shippedCandidates = state.fgUnits
    .filter((u) => u.batchId === cr.batchId && u.status === 'shipped')
    .sort(
      (a, b) =>
        (preferredQrs.has(b.unitQr) ? 1 : 0) - (preferredQrs.has(a.unitQr) ? 1 : 0),
    );
  return new Set(shippedCandidates.slice(0, cr.qtyPcs).map((u) => u.id));
}

export function resolveCustomerReturnRestockMutation(params: {
  state: AloraDataset;
  cr: CustomerReturn;
  finalGrade: GarmentGrade;
  now: string;
}): ActionResult<{ nextBatches: FinishedGoodsBatch[]; nextUnits: FinishedGoodsUnit[] }> {
  const { state, cr, finalGrade, now } = params;
  if (cr.originalGrade === 'B' && finalGrade === 'A') {
    return {
      ok: false,
      message: 'Retur stok Grade B tidak dapat dinaikkan kembali menjadi Grade A.',
    };
  }

  const sourceBatch = state.fgBatches.find((b) => b.id === cr.batchId);
  const returnWhId = resolveEntityWarehouseId(sourceBatch?.warehouseId, state.warehouses);
  const targetTrackingMode = sourceBatch?.trackingMode ?? 'batch';
  const defaultRack = finalGrade === 'A' ? 'BP-FG-A1' : 'BP-FG-GRADE-B';
  const targetRackLocation = sourceBatch?.rackLocation || defaultRack;

  let nextBatches = state.fgBatches;
  let nextUnits = state.fgUnits;

  if (cr.originalGrade === finalGrade && sourceBatch?.status !== 'in_transit_warehouse') {
    nextBatches = nextBatches.map((b) =>
      b.id === cr.batchId
        ? {
            ...b,
            inStockPcs: b.inStockPcs + cr.qtyPcs,
            shippedPcs: Math.max(0, b.shippedPcs - cr.qtyPcs),
            status: 'in_stock' as const,
            warehouseId: returnWhId,
          }
        : b,
    );
    if (sourceBatch?.trackingMode === 'per_pcs') {
      const restoreIds = selectShippedUnitIdsForReturn(state, cr);
      nextUnits = state.fgUnits.map((u) =>
        restoreIds.has(u.id) ? { ...u, status: 'in_stock' as const, shippedAt: undefined } : u,
      );
    }
    return { ok: true, message: 'OK', data: { nextBatches, nextUnits } };
  }

  const hasPendingUnits =
    sourceBatch?.trackingMode === 'per_pcs' &&
    state.fgUnits.some((u) => u.batchId === cr.batchId && u.status === 'pending_scan_in');

  nextBatches = nextBatches.map((b) => {
    if (b.id !== cr.batchId) return b;
    const nextShipped = Math.max(0, b.shippedPcs - cr.qtyPcs);
    if (b.status === 'in_transit_warehouse') {
      return { ...b, shippedPcs: nextShipped };
    }
    return {
      ...b,
      shippedPcs: nextShipped,
      status:
        b.inStockPcs === 0
          ? hasPendingUnits
            ? ('pending_scan_in' as const)
            : ('depleted' as const)
          : b.status,
    };
  });

  const existingTarget = nextBatches.find(
    (b) =>
      b.id !== cr.batchId &&
      b.spkMotifId === cr.spkMotifId &&
      b.grade === finalGrade &&
      b.status === 'in_stock' &&
      resolveEntityWarehouseId(b.warehouseId, state.warehouses) === returnWhId &&
      b.trackingMode === targetTrackingMode,
  );

  let targetBatchId: string;
  if (existingTarget) {
    targetBatchId = existingTarget.id;
    nextBatches = nextBatches.map((b) =>
      b.id === existingTarget.id
        ? {
            ...b,
            initialPcs: b.initialPcs + cr.qtyPcs,
            inStockPcs: b.inStockPcs + cr.qtyPcs,
            status: 'in_stock' as const,
            warehouseId: returnWhId,
          }
        : b,
    );
  } else {
    const { batchQr } = allocateNextFgBatchQr(nextBatches);
    targetBatchId = createUniqueEntityId('fgb-ret', new Set(nextBatches.map((b) => b.id)));
    nextBatches = [
      ...nextBatches,
      {
        id: targetBatchId,
        batchQr,
        spkId: cr.spkId,
        spkMotifId: cr.spkMotifId,
        grade: finalGrade,
        trackingMode: targetTrackingMode,
        sizeLabel: sourceBatch?.sizeLabel ?? 'MIX',
        rackLocation: targetRackLocation,
        warehouseId: returnWhId,
        initialPcs: cr.qtyPcs,
        inStockPcs: cr.qtyPcs,
        shippedPcs: 0,
        status: 'in_stock',
        createdAt: now,
        scannedInAt: now,
      },
    ];
  }

  if (sourceBatch?.trackingMode === 'per_pcs') {
    const movedIds = selectShippedUnitIdsForReturn(state, cr);
    nextUnits = state.fgUnits.map((u) =>
      movedIds.has(u.id)
        ? { ...u, batchId: targetBatchId, status: 'in_stock' as const, shippedAt: undefined }
        : u,
    );
  }

  return { ok: true, message: 'OK', data: { nextBatches, nextUnits } };
}
