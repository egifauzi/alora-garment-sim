import { getWarehouseNameById } from '../data/seedWarehouses';
import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import { validateTransferActorScope } from '../domain/warehouseAccessGuards';
import { isMultiWarehouseEnabled, type ActionResult, type UserProfile, type WarehouseSite, type WarehouseTransferAssetKind, type WarehouseTransferRecord } from '../types';
import { hasRoleCapability, normalizeQrPayload } from '../utils/formatters';
import { createUniqueEntityId } from '../utils/idGenerator';
import { makeAuditLog } from './fabricActions';
import { stampLegacyWarehouseAssignments } from './storeHydration';
import type { AloraDataset, CancelWarehouseTransferPayload, CreateWarehouseTransferPayload, ReceiveWarehouseTransferPayload, UpsertWarehouseSitePayload } from './storeTypes';
import {
  applyCancelFgTransferMutation,
  applyReceiveTransferAssetMutation,
  buildFgBatchTransferMutation,
} from './warehouseFgTransferHelper';
import {
  applyCancelAccessoryTransferMutation,
  applyCancelRollTransferMutation,
  buildAccessoryTransferMutation,
  buildFabricRollTransferMutation,
  countWarehouseActiveAssets,
  generateTransferSjNumber,
  MULTI_WAREHOUSE_DISABLED_MESSAGE,
} from './warehouseTransferHelpers';

function hasTransferRoleForKind(
  actor: UserProfile | null,
  assetKind: WarehouseTransferAssetKind,
): boolean {
  if (!actor) return false;
  return assetKind === 'accessory'
    ? hasRoleCapability(actor, 'admin_inventory')
    : hasRoleCapability(actor, 'admin_gudang');
}

function siteSupportsKind(site: WarehouseSite, assetKind: WarehouseTransferAssetKind): boolean {
  if (assetKind === 'fabric_roll') return site.supportsRawFabric;
  if (assetKind === 'fg_batch') return site.supportsFinishedGoods;
  return site.supportsAccessories;
}

export function applyUpsertWarehouseSite(
  state: AloraDataset,
  actor: UserProfile | null,
  params: UpsertWarehouseSitePayload,
): ActionResult<{ next: AloraDataset; site: WarehouseSite }> {
  if (!isMultiWarehouseEnabled(state.companySettings)) return { ok: false, message: MULTI_WAREHOUSE_DISABLED_MESSAGE };
  if (!actor || !hasRoleCapability(actor, 'owner')) {
    return { ok: false, message: 'Pengelolaan lokasi gudang hanya diizinkan untuk Owner.' };
  }

  const cleanCode = params.code.trim().toUpperCase();
  const cleanName = params.name.trim();
  const cleanAddress = params.address.trim();
  if (!cleanCode) return { ok: false, message: 'Kode lokasi gudang wajib diisi.' };
  if (!cleanName) return { ok: false, message: 'Nama lokasi gudang wajib diisi.' };

  const existing = params.id ? state.warehouses.find((w) => w.id === params.id) : undefined;
  if (params.id && !existing) return { ok: false, message: 'Lokasi gudang tidak ditemukan.' };

  const codeDup = state.warehouses.find(
    (w) => w.id !== existing?.id && w.code.trim().toUpperCase() === cleanCode,
  );
  if (codeDup) {
    return { ok: false, message: `Kode gudang ${cleanCode} sudah digunakan oleh ${codeDup.name}.` };
  }
  const nameDup = state.warehouses.find(
    (w) => w.id !== existing?.id && w.name.trim().toLowerCase() === cleanName.toLowerCase(),
  );
  if (nameDup) {
    return { ok: false, message: `Nama gudang ${cleanName} sudah terdaftar (${nameDup.code}).` };
  }

  const nextIsActive = params.isActive ?? existing?.isActive ?? true;
  const nextIsDefault = params.isDefault ?? existing?.isDefault ?? false;

  if ((existing?.isDefault || nextIsDefault) && !nextIsActive) {
    return {
      ok: false,
      message:
        'Gudang utama (default) tidak dapat dinonaktifkan. Tetapkan gudang lain sebagai utama terlebih dahulu.',
    };
  }
  if (existing?.isDefault && params.isDefault === false) {
    return {
      ok: false,
      message:
        'Harus selalu ada satu gudang utama (default). Pilih gudang lain sebagai utama untuk memindahkan status default.',
    };
  }

  if (existing && existing.isActive && !nextIsActive) {
    const held = countWarehouseActiveAssets(state, existing.id);
    if (held.rolls + held.fgBatches + held.accessorySkus + held.inTransitTransfers > 0) {
      const reasons: string[] = [];
      if (held.rolls > 0) reasons.push(`${held.rolls} roll kain`);
      if (held.fgBatches > 0) reasons.push(`${held.fgBatches} batch barang jadi`);
      if (held.accessorySkus > 0) reasons.push(`${held.accessorySkus} SKU aksesoris`);
      if (held.inTransitTransfers > 0) reasons.push(`${held.inTransitTransfers} transfer dalam perjalanan`);
      return {
        ok: false,
        message: `Gudang ${existing.name} tidak dapat dinonaktifkan karena masih menyimpan ${reasons.join(', ')}. Transfer stok terlebih dahulu.`,
      };
    }
  }

  const now = new Date().toISOString();
  const site: WarehouseSite = {
    id: existing?.id ?? createUniqueEntityId('wh', new Set(state.warehouses.map((w) => w.id))),
    code: cleanCode,
    name: cleanName,
    address: cleanAddress || 'Tasikmalaya, Jawa Barat',
    isDefault: nextIsDefault,
    isActive: nextIsActive,
    supportsRawFabric: params.supportsRawFabric ?? existing?.supportsRawFabric ?? true,
    supportsFinishedGoods: params.supportsFinishedGoods ?? existing?.supportsFinishedGoods ?? true,
    supportsAccessories: params.supportsAccessories ?? existing?.supportsAccessories ?? true,
    supportsProductionFloor: params.supportsProductionFloor ?? existing?.supportsProductionFloor ?? false,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  const stampedState =
    site.isDefault && !existing?.isDefault ? stampLegacyWarehouseAssignments(state) : state;
  const baseList = existing
    ? stampedState.warehouses.map((w) => (w.id === site.id ? site : w))
    : [...stampedState.warehouses, site];
  const nextWarehouses = site.isDefault
    ? baseList.map((w) => ({ ...w, isDefault: w.id === site.id }))
    : baseList;

  const log = makeAuditLog(
    actor,
    existing ? 'UPDATE_WAREHOUSE_SITE' : 'ADD_WAREHOUSE_SITE',
    'warehouse_sites',
    site.id,
    `${existing ? 'Perbarui' : 'Tambah'} lokasi gudang ${site.code} — ${site.name}${site.isDefault ? ' (Gudang Utama)' : ''}${!site.isActive ? ' [Nonaktif]' : ''}`,
  );
  return {
    ok: true,
    message: `Lokasi gudang ${site.name} (${site.code}) berhasil disimpan.`,
    data: {
      site,
      next: { ...stampedState, warehouses: nextWarehouses, auditLogs: [log, ...stampedState.auditLogs] },
    },
  };
}

export function applyCreateWarehouseTransfer(
  state: AloraDataset,
  actor: UserProfile | null,
  params: CreateWarehouseTransferPayload,
): ActionResult<{ next: AloraDataset; transfer: WarehouseTransferRecord }> {
  if (!isMultiWarehouseEnabled(state.companySettings)) return { ok: false, message: MULTI_WAREHOUSE_DISABLED_MESSAGE };
  if (!hasTransferRoleForKind(actor, params.assetKind)) {
    return {
      ok: false,
      message:
        params.assetKind === 'accessory'
          ? 'Transfer aksesoris & sparepart antar gudang hanya diizinkan untuk Admin Inventory.'
          : 'Transfer kain & barang jadi antar gudang hanya diizinkan untuk Admin Gudang.',
    };
  }
  const fromWh = state.warehouses.find((w) => w.id === params.fromWarehouseId);
  const toWh = state.warehouses.find((w) => w.id === params.toWarehouseId);
  if (!fromWh || !toWh) {
    return { ok: false, message: 'Gudang asal atau gudang tujuan tidak ditemukan.' };
  }
  if (!fromWh.isActive || !toWh.isActive) {
    return { ok: false, message: 'Gudang asal dan gudang tujuan harus berstatus aktif.' };
  }
  if (fromWh.id === toWh.id) {
    return { ok: false, message: 'Gudang asal dan gudang tujuan tidak boleh sama.' };
  }
  if (!siteSupportsKind(toWh, params.assetKind)) {
    return { ok: false, message: `Gudang tujuan ${toWh.name} tidak mendukung penyimpanan jenis aset ini.` };
  }
  const scopeCheck = validateTransferActorScope(actor, fromWh.id, toWh.id, 'create', state.warehouses, params.mode);
  if (!scopeCheck.ok) return { ok: false, message: scopeCheck.message };

  const now = new Date().toISOString();
  const transferId = createUniqueEntityId(
    'wtrf',
    new Set(state.warehouseTransfers.map((t) => t.id)),
  );
  const sjNumber = generateTransferSjNumber(state.warehouseTransfers, now);

  const draftRes =
    params.assetKind === 'fabric_roll'
      ? buildFabricRollTransferMutation(state, actor!, params, fromWh, toWh, transferId, now)
      : params.assetKind === 'fg_batch'
        ? buildFgBatchTransferMutation(state, params, fromWh, toWh, transferId, now)
        : buildAccessoryTransferMutation(state, params, fromWh, toWh, transferId, sjNumber, now);
  if (!draftRes.ok || !draftRes.data) return { ok: false, message: draftRes.message };

  const draft = draftRes.data;
  const transfer: WarehouseTransferRecord = {
    id: transferId,
    sjNumber,
    fromWarehouseId: fromWh.id,
    toWarehouseId: toWh.id,
    assetKind: params.assetKind,
    mode: params.mode,
    status: params.mode === 'instant' ? 'received' : 'in_transit',
    items: draft.items,
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    createdBy: actor!.fullName,
    createdAt: now,
    ...(params.mode === 'instant' ? { receivedBy: actor!.fullName, receivedAt: now } : {}),
  };

  const log = makeAuditLog(
    actor,
    params.mode === 'instant' ? 'WAREHOUSE_TRANSFER_INSTANT' : 'WAREHOUSE_TRANSFER_OUT',
    'warehouse_transfers',
    transfer.id,
    `${sjNumber}: Transfer ${draft.items.length} item (${params.assetKind}) dari ${fromWh.name} ke ${toWh.name} [${params.mode === 'instant' ? 'Langsung Diterima' : 'Dalam Perjalanan'}]`,
  );

  let nextState: AloraDataset = {
    ...state,
    ...(draft.fabricRolls ? { fabricRolls: draft.fabricRolls } : {}),
    ...(draft.fgBatches ? { fgBatches: draft.fgBatches } : {}),
    ...(draft.fgUnits ? { fgUnits: draft.fgUnits } : {}),
    ...(draft.inventoryItems ? { inventoryItems: draft.inventoryItems } : {}),
    ...(draft.inventoryTransactions ? { inventoryTransactions: draft.inventoryTransactions } : {}),
    warehouseTransfers: [transfer, ...state.warehouseTransfers],
    auditLogs: [log, ...state.auditLogs],
  };
  if (params.assetKind === 'fg_batch') nextState = syncSpkStatuses(nextState, now);

  return {
    ok: true,
    message:
      params.mode === 'instant'
        ? `${sjNumber} berhasil dipindahkan langsung dari ${fromWh.name} ke ${toWh.name}.`
        : `${sjNumber} diterbitkan. Stok sedang dalam perjalanan dari ${fromWh.name} ke ${toWh.name}.`,
    data: { transfer, next: nextState },
  };
}

export function applyReceiveWarehouseTransfer(
  state: AloraDataset,
  actor: UserProfile | null,
  params: ReceiveWarehouseTransferPayload,
): ActionResult<{ next: AloraDataset; transfer: WarehouseTransferRecord }> {
  if (!isMultiWarehouseEnabled(state.companySettings)) return { ok: false, message: MULTI_WAREHOUSE_DISABLED_MESSAGE };
  const transfer = state.warehouseTransfers.find((t) => t.id === params.transferId);
  if (!transfer) return { ok: false, message: 'Dokumen transfer antar gudang tidak ditemukan.' };
  if (transfer.status !== 'in_transit') {
    return {
      ok: false,
      message: `${transfer.sjNumber} sudah berstatus "${transfer.status}" dan tidak dapat diterima ulang.`,
    };
  }
  if (!hasTransferRoleForKind(actor, transfer.assetKind)) {
    return {
      ok: false,
      message:
        transfer.assetKind === 'accessory'
          ? 'Penerimaan transfer aksesoris hanya diizinkan untuk Admin Inventory.'
          : 'Penerimaan transfer kain/barang jadi hanya diizinkan untuk Admin Gudang.',
    };
  }
  const scopeCheck = validateTransferActorScope(actor, transfer.fromWarehouseId, transfer.toWarehouseId, 'receive', state.warehouses);
  if (!scopeCheck.ok) return { ok: false, message: scopeCheck.message };

  const rawScan = params.scannedQr?.trim();
  if (rawScan) {
    const upperScan = rawScan.toUpperCase();
    const normScan = normalizeQrPayload(rawScan);
    const matchesSj =
      upperScan === transfer.sjNumber.toUpperCase() ||
      normScan === normalizeQrPayload(transfer.sjNumber);
    const matchesItem = transfer.items.some(
      (it) =>
        upperScan === it.code.toUpperCase() ||
        normScan === normalizeQrPayload(it.code) ||
        Boolean(it.unitQrs?.some((uqr) => normScan === normalizeQrPayload(uqr))),
    );
    if (!matchesSj && !matchesItem) {
      return {
        ok: false,
        message: `QR "${rawScan}" tidak cocok dengan ${transfer.sjNumber} maupun daftar item transfer.`,
      };
    }
  }

  const now = new Date().toISOString();
  const targetRack = params.targetRackLocation?.trim().toUpperCase() || undefined;
  const toWhName = getWarehouseNameById(transfer.toWarehouseId, state.warehouses);
  const assetsRes = applyReceiveTransferAssetMutation({
    state, actor: actor!, transfer, targetRack, toWhName, now,
  });
  if (!assetsRes.ok || !assetsRes.data) {
    return { ok: false, message: assetsRes.message };
  }
  const assets = assetsRes.data;

  const receivedTransfer: WarehouseTransferRecord = {
    ...transfer,
    status: 'received',
    receivedBy: actor!.fullName,
    receivedAt: now,
  };
  const nextTransfers = state.warehouseTransfers.map((t) =>
    t.id === transfer.id ? receivedTransfer : t,
  );
  const log = makeAuditLog(
    actor,
    'WAREHOUSE_TRANSFER_RECEIVE',
    'warehouse_transfers',
    transfer.id,
    `Terima ${transfer.sjNumber} di ${toWhName}${targetRack ? ` (Rak ${targetRack})` : ''}`,
  );

  let nextState: AloraDataset = {
    ...state,
    ...assets,
    warehouseTransfers: nextTransfers,
    auditLogs: [log, ...state.auditLogs],
  };
  if (transfer.assetKind === 'fg_batch') nextState = syncSpkStatuses(nextState, now);

  return {
    ok: true,
    message: `${transfer.sjNumber} berhasil diterima di gudang ${toWhName}.`,
    data: { transfer: receivedTransfer, next: nextState },
  };
}

export function applyCancelWarehouseTransfer(
  state: AloraDataset,
  actor: UserProfile | null,
  params: CancelWarehouseTransferPayload,
): ActionResult<{ next: AloraDataset; transfer: WarehouseTransferRecord }> {
  if (!isMultiWarehouseEnabled(state.companySettings)) return { ok: false, message: MULTI_WAREHOUSE_DISABLED_MESSAGE };
  const transfer = state.warehouseTransfers.find((t) => t.id === params.transferId);
  if (!transfer) return { ok: false, message: 'Dokumen transfer antar gudang tidak ditemukan.' };
  if (!hasTransferRoleForKind(actor, transfer.assetKind)) {
    return {
      ok: false,
      message:
        transfer.assetKind === 'accessory'
          ? 'Pembatalan transfer aksesoris hanya diizinkan untuk Admin Inventory.'
          : 'Pembatalan transfer kain/barang jadi hanya diizinkan untuk Admin Gudang.',
    };
  }
  if (transfer.status !== 'in_transit') {
    return { ok: false, message: `${transfer.sjNumber} berstatus "${transfer.status}" sehingga tidak dapat dibatalkan.` };
  }
  const scopeCheck = validateTransferActorScope(actor, transfer.fromWarehouseId, transfer.toWarehouseId, 'cancel', state.warehouses);
  if (!scopeCheck.ok) return { ok: false, message: scopeCheck.message };
  const now = new Date().toISOString();
  const cancelReason = params.reason?.trim() || undefined;
  const fromWhName = getWarehouseNameById(transfer.fromWarehouseId, state.warehouses);
  const assetRes: ActionResult<Partial<Pick<AloraDataset, 'fabricRolls' | 'fgBatches' | 'fgUnits' | 'inventoryItems'>>> =
    transfer.assetKind === 'fabric_roll'
      ? applyCancelRollTransferMutation({ state, actor: actor!, transfer, fromWhName, cancelReason, now })
      : transfer.assetKind === 'fg_batch'
        ? applyCancelFgTransferMutation({ state, transfer })
        : applyCancelAccessoryTransferMutation({ state, transfer, now });
  if (!assetRes.ok || !assetRes.data) return { ok: false, message: assetRes.message };
  const cancelledTransfer: WarehouseTransferRecord = {
    ...transfer, status: 'cancelled', cancelledBy: actor!.fullName, cancelledAt: now,
    ...(cancelReason ? { cancelReason } : {}),
  };
  const nextTransfers = state.warehouseTransfers.map((t) => (t.id === transfer.id ? cancelledTransfer : t));
  const log = makeAuditLog(
    actor,
    'WAREHOUSE_TRANSFER_CANCEL',
    'warehouse_transfers',
    transfer.id,
    `Batal ${transfer.sjNumber} (kembali ke ${fromWhName})${cancelReason ? ` — ${cancelReason}` : ''}`,
  );
  let nextState: AloraDataset = {
    ...state,
    ...assetRes.data,
    warehouseTransfers: nextTransfers,
    auditLogs: [log, ...state.auditLogs],
  };
  if (transfer.assetKind === 'fg_batch') nextState = syncSpkStatuses(nextState, now);
  return {
    ok: true,
    message: `${transfer.sjNumber} berhasil dibatalkan; stok dikembalikan ke ${fromWhName}.`,
    data: { transfer: cancelledTransfer, next: nextState },
  };
}
