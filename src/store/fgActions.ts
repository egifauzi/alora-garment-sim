import { resolveEntityWarehouseId } from '../data/seedWarehouses';
import { validateFgOutbound } from '../domain/quotaGuards';
import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import type {
  ActionResult,
  CustomerReturn,
  GarmentGrade,
  OutboundLog,
  UserProfile,
} from '../types';
import { hasRoleCapability, normalizeQrPayload } from '../utils/formatters';
import { allocateNextFgBatchQr, createUniqueEntityId } from '../utils/idGenerator';
import { makeAuditLog } from './fabricActions';
import type { AloraDataset } from './storeTypes';

export function applyScanInFgBatchOrUnits(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { batchId: string; scannedQrs: string[]; rackLocation?: string; warehouseId?: string }
): ActionResult<{ next: AloraDataset; count: number }> {
  if (!actor || !hasRoleCapability(actor, 'admin_gudang')) {
    return { ok: false, message: 'Scan masuk Gudang Jadi hanya diizinkan untuk Admin Gudang.' };
  }
  const batch = state.fgBatches.find((b) => b.id === params.batchId);
  if (!batch) return { ok: false, message: 'Batch barang jadi tidak ditemukan.' };
  const normalized = Array.from(new Set(params.scannedQrs.map(normalizeQrPayload).filter(Boolean)));
  const now = new Date().toISOString();

  if (batch.trackingMode === 'batch') {
    if (batch.status !== 'pending_scan_in') {
      return { ok: false, message: 'Batch ini sudah pernah di-Scan-In.' };
    }
    if (normalized.length > 0 && !normalized.includes(batch.batchQr)) {
      return { ok: false, message: `QR tidak cocok dengan kode Master Batch (${batch.batchQr}).` };
    }
    const resolvedWhId = resolveEntityWarehouseId(
      params.warehouseId ?? batch.warehouseId ?? actor.defaultWarehouseId,
      state.warehouses,
    );
    const nextBatches = state.fgBatches.map((b) =>
      b.id === batch.id
        ? { ...b, status: 'in_stock' as const, inStockPcs: b.initialPcs, rackLocation: params.rackLocation?.trim() || b.rackLocation, warehouseId: resolvedWhId, scannedInAt: now }
        : b
    );
    const log = makeAuditLog(actor, 'SCAN_IN_FG_BATCH', 'finished_goods_batches', batch.id, `Scan-In Batch ${batch.batchQr}`);
    return {
      ok: true,
      message: `Batch ${batch.batchQr} (${batch.initialPcs} Pcs) berhasil Scan-In.`,
      data: {
        count: batch.initialPcs,
        next: syncSpkStatuses(
          { ...state, fgBatches: nextBatches, auditLogs: [log, ...state.auditLogs] },
          now
        ),
      },
    };
  }

  if (normalized.length === 0) return { ok: false, message: 'Scan minimal 1 QR polybag unit.' };
  const qrSet = new Set(normalized);
  const targetUnits = state.fgUnits.filter((u) => u.batchId === batch.id && qrSet.has(u.unitQr));
  if (targetUnits.length !== normalized.length) {
    return { ok: false, message: 'Sebagian QR polybag tidak milik batch ini.' };
  }
  if (targetUnits.some((u) => u.status !== 'pending_scan_in')) {
    return { ok: false, message: 'Terdeteksi QR polybag yang sudah pernah Scan-In.' };
  }

  const nextUnits = state.fgUnits.map((u) =>
    u.batchId === batch.id && qrSet.has(u.unitQr) ? { ...u, status: 'in_stock' as const, scannedInAt: now } : u
  );
  const inStockCount = nextUnits.filter((u) => u.batchId === batch.id && u.status === 'in_stock').length;
  const resolvedWhId = resolveEntityWarehouseId(
    params.warehouseId ?? batch.warehouseId ?? actor.defaultWarehouseId,
    state.warehouses,
  );
  const nextBatches = state.fgBatches.map((b) =>
    b.id === batch.id
      ? { ...b, status: 'in_stock' as const, inStockPcs: inStockCount, rackLocation: params.rackLocation?.trim() || b.rackLocation, warehouseId: resolvedWhId, scannedInAt: b.scannedInAt ?? now }
      : b
  );
  const log = makeAuditLog(actor, 'SCAN_IN_FG_UNITS', 'finished_goods_batches', batch.id, `Scan-In ${normalized.length} polybag pada ${batch.batchQr}`);
  return {
    ok: true,
    message: `${normalized.length} polybag berhasil Scan-In ke Gudang Jadi.`,
    data: {
      count: normalized.length,
      next: syncSpkStatuses(
        { ...state, fgBatches: nextBatches, fgUnits: nextUnits, auditLogs: [log, ...state.auditLogs] },
        now
      ),
    },
  };
}

export function applyRecordFgOutbound(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { batchId: string; qtyPcs: number; destination: string; scannedUnitQrs?: string[] }
): ActionResult<{ next: AloraDataset; outbound: OutboundLog }> {
  if (!actor || !hasRoleCapability(actor, 'admin_gudang')) {
    return { ok: false, message: 'Pencatatan pengiriman barang jadi hanya diizinkan untuk Admin Gudang.' };
  }
  const batch = state.fgBatches.find((b) => b.id === params.batchId);
  if (!batch) return { ok: false, message: 'Batch barang jadi tidak ditemukan.' };
  if (!params.destination.trim()) return { ok: false, message: 'Tujuan pengiriman wajib diisi.' };

  const check = validateFgOutbound({ batch, allUnits: state.fgUnits, qtyPcs: params.qtyPcs, scannedUnitQrs: params.scannedUnitQrs });
  if (!check.ok) return { ok: false, message: check.message };

  const now = new Date().toISOString();
  const normalizedQrs = check.data?.normalizedQrs ?? [];
  const qrSet = new Set(normalizedQrs);

  const nextUnits =
    batch.trackingMode === 'per_pcs'
      ? state.fgUnits.map((u) => (u.batchId === batch.id && qrSet.has(u.unitQr) ? { ...u, status: 'shipped' as const, shippedAt: now } : u))
      : state.fgUnits;

  const newInStock = batch.inStockPcs - params.qtyPcs;
  const hasPendingUnits =
    batch.trackingMode === 'per_pcs' &&
    nextUnits.some((u) => u.batchId === batch.id && u.status === 'pending_scan_in');
  const nextBatches = state.fgBatches.map((b) =>
    b.id === batch.id
      ? {
          ...b,
          inStockPcs: newInStock,
          shippedPcs: b.shippedPcs + params.qtyPcs,
          status:
            newInStock > 0
              ? ('in_stock' as const)
              : hasPendingUnits
                ? ('pending_scan_in' as const)
                : ('depleted' as const),
        }
      : b
  );

  const outbound: OutboundLog = {
    id: createUniqueEntityId('out', new Set(state.outboundLogs.map((o) => o.id))),
    batchId: batch.id,
    spkId: batch.spkId,
    spkMotifId: batch.spkMotifId,
    grade: batch.grade,
    qtyPcs: params.qtyPcs,
    destination: params.destination.trim(),
    unitQrs: normalizedQrs,
    warehouseId: resolveEntityWarehouseId(batch.warehouseId, state.warehouses),
    shippedAt: now,
  };
  const log = makeAuditLog(actor, 'OUTBOUND_FG', 'outbound_logs', outbound.id, `Kirim ${params.qtyPcs} Pcs ke ${outbound.destination}`);
  return {
    ok: true,
    message: `${params.qtyPcs} Pcs berhasil dikeluarkan ke ${outbound.destination}.`,
    data: {
      outbound,
      next: syncSpkStatuses(
        {
          ...state,
          fgBatches: nextBatches,
          fgUnits: nextUnits,
          outboundLogs: [outbound, ...state.outboundLogs],
          auditLogs: [log, ...state.auditLogs],
        },
        now
      ),
    },
  };
}

function selectShippedUnitIdsForReturn(
  state: AloraDataset,
  cr: CustomerReturn
): Set<string> {
  const preferredQrs = new Set(
    cr.outboundId
      ? (state.outboundLogs.find((o) => o.id === cr.outboundId)?.unitQrs ?? [])
      : []
  );
  const shippedCandidates = state.fgUnits
    .filter((u) => u.batchId === cr.batchId && u.status === 'shipped')
    .sort((a, b) => (preferredQrs.has(b.unitQr) ? 1 : 0) - (preferredQrs.has(a.unitQr) ? 1 : 0));
  return new Set(shippedCandidates.slice(0, cr.qtyPcs).map((u) => u.id));
}

export function applyLogCustomerReturn(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { batchId: string; outboundId?: string; qtyPcs: number; reason: string }
): ActionResult<{ next: AloraDataset; customerReturn: CustomerReturn }> {
  if (!actor || !hasRoleCapability(actor, 'admin_gudang')) {
    return { ok: false, message: 'Pencatatan retur pelanggan hanya diizinkan untuk Admin Gudang.' };
  }
  const batch = state.fgBatches.find((b) => b.id === params.batchId);
  if (!batch) return { ok: false, message: 'Batch barang jadi tidak ditemukan.' };
  if (!Number.isInteger(params.qtyPcs) || params.qtyPcs <= 0) {
    return { ok: false, message: 'Jumlah retur customer harus minimal 1 Pcs.' };
  }

  const pendingForBatch = state.customerReturns
    .filter((r) => r.batchId === batch.id && r.status === 'pending_qc')
    .reduce((s, r) => s + r.qtyPcs, 0);
  const maxBatchReturnable = Math.max(0, batch.shippedPcs - pendingForBatch);

  const cleanOutboundId = params.outboundId?.trim() || undefined;
  let maxAllowed = maxBatchReturnable;
  if (cleanOutboundId) {
    const outbound = state.outboundLogs.find(
      (o) => o.id === cleanOutboundId && o.batchId === batch.id
    );
    if (!outbound) {
      return { ok: false, message: 'Data pengiriman outbound tidak ditemukan untuk batch ini.' };
    }
    const alreadyReturnedForOutbound = state.customerReturns
      .filter((r) => r.outboundId === outbound.id)
      .reduce((s, r) => s + r.qtyPcs, 0);
    const maxOutboundReturnable = Math.max(0, outbound.qtyPcs - alreadyReturnedForOutbound);
    maxAllowed = Math.min(maxBatchReturnable, maxOutboundReturnable);
  }

  if (params.qtyPcs > maxAllowed) {
    return {
      ok: false,
      message:
        maxAllowed <= 0
          ? 'Seluruh kuantitas terkirim sudah tercatat dalam retur.'
          : `Jumlah retur customer harus 1 s/d ${maxAllowed} Pcs.`,
    };
  }
  const cr: CustomerReturn = {
    id: createUniqueEntityId('cret', new Set(state.customerReturns.map((r) => r.id))),
    outboundId: cleanOutboundId,
    batchId: batch.id,
    spkId: batch.spkId,
    spkMotifId: batch.spkMotifId,
    originalGrade: batch.grade,
    qtyPcs: params.qtyPcs,
    status: 'pending_qc',
    reason: params.reason.trim() || 'Retur COD / penukaran',
    returnedAt: new Date().toISOString(),
  };
  const log = makeAuditLog(actor, 'CUSTOMER_RETURN', 'customer_returns', cr.id, `Retur customer ${params.qtyPcs} Pcs (${batch.batchQr})`);
  return {
    ok: true,
    message: 'Retur pembeli dicatat ke antrean pemeriksaan QC.',
    data: { customerReturn: cr, next: { ...state, customerReturns: [cr, ...state.customerReturns], auditLogs: [log, ...state.auditLogs] } },
  };
}

export function applyResolveCustomerReturnQc(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { returnId: string; finalGrade: GarmentGrade }
): ActionResult<AloraDataset> {
  if (!actor || !hasRoleCapability(actor, 'admin_produksi')) {
    return { ok: false, message: 'Penyelesaian QC retur pelanggan hanya diizinkan untuk Admin Produksi.' };
  }
  const cr = state.customerReturns.find((r) => r.id === params.returnId);
  if (!cr || cr.status !== 'pending_qc') {
    return { ok: false, message: 'Data retur belum selesai QC tidak ditemukan.' };
  }
  const now = new Date().toISOString();
  const sourceBatch = state.fgBatches.find((b) => b.id === cr.batchId);
  let nextBatches = state.fgBatches;
  let nextUnits = state.fgUnits;

  if (cr.originalGrade === params.finalGrade) {
    nextBatches = nextBatches.map((b) =>
      b.id === cr.batchId
        ? { ...b, inStockPcs: b.inStockPcs + cr.qtyPcs, shippedPcs: Math.max(0, b.shippedPcs - cr.qtyPcs), status: 'in_stock' as const }
        : b
    );
    if (sourceBatch?.trackingMode === 'per_pcs') {
      const restoreIds = selectShippedUnitIdsForReturn(state, cr);
      nextUnits = state.fgUnits.map((u) =>
        restoreIds.has(u.id) ? { ...u, status: 'in_stock' as const, shippedAt: undefined } : u
      );
    }
  } else {
    const hasPendingUnits =
      sourceBatch?.trackingMode === 'per_pcs' &&
      state.fgUnits.some((u) => u.batchId === cr.batchId && u.status === 'pending_scan_in');
    nextBatches = nextBatches.map((b) =>
      b.id === cr.batchId
        ? {
            ...b,
            shippedPcs: Math.max(0, b.shippedPcs - cr.qtyPcs),
            status:
              b.inStockPcs === 0
                ? hasPendingUnits
                  ? ('pending_scan_in' as const)
                  : ('depleted' as const)
                : b.status,
          }
        : b
    );
    const existingB = nextBatches.find(
      (b) => b.spkMotifId === cr.spkMotifId && b.grade === params.finalGrade && b.status === 'in_stock'
    );
    let targetBatchId: string;
    if (existingB) {
      targetBatchId = existingB.id;
      nextBatches = nextBatches.map((b) =>
        b.id === existingB.id
          ? { ...b, initialPcs: b.initialPcs + cr.qtyPcs, inStockPcs: b.inStockPcs + cr.qtyPcs, status: 'in_stock' as const }
          : b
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
          grade: params.finalGrade,
          trackingMode: 'batch',
          sizeLabel: 'MIX',
          rackLocation: 'FG-GRADE-B',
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
          : u
      );
    }
  }

  const nextReturns = state.customerReturns.map((r) =>
    r.id === cr.id ? { ...r, status: 'restocked' as const, finalGrade: params.finalGrade, resolvedAt: now } : r
  );
  const log = makeAuditLog(actor, 'RESOLVE_RETURN_QC', 'customer_returns', cr.id, `Selesai QC retur ${cr.qtyPcs} Pcs -> Grade ${params.finalGrade}`);
  return {
    ok: true,
    message: `Retur ${cr.qtyPcs} Pcs masuk kembali ke stok Gudang Jadi Grade ${params.finalGrade}.`,
    data: syncSpkStatuses(
      {
        ...state,
        fgBatches: nextBatches,
        fgUnits: nextUnits,
        customerReturns: nextReturns,
        auditLogs: [log, ...state.auditLogs],
      },
      now
    ),
  };
}
