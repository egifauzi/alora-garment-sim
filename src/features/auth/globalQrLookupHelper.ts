import type { BadgeTone } from '../../components/shared';
import { getInventoryCategoryIconUri } from '../../components/shared';
import {
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
  resolveEntityWarehouseId,
  SEED_WAREHOUSES,
} from '../../data/seedWarehouses';
import { canActorAccessWarehouse } from '../../domain/warehouseAccessGuards';
import type {
  FabricMotif, FabricRoll, FabricRollStatus, FgBatchStatus, FgUnitStatus,
  FinishedGoodsBatch, FinishedGoodsUnit, InventoryCategory, InventoryItem,
  MasterModel, NavIntent, NavTabId, ProductionSpk, SpkMotifItem, SpkStatus,
  UserProfile, WarehouseSite, WarehouseTransferAssetKind, WarehouseTransferRecord,
  WarehouseTransferStatus,
} from '../../types';
import { formatDateWib, formatQty, hasRoleCapability, normalizeQrPayload } from '../../utils/formatters';

export interface TransferReceiveActionMeta {
  transferId: string;
  sjNumber: string;
  fromLabel: string;
  toLabel: string;
  assetKind: WarehouseTransferAssetKind;
  itemSummary: string;
  canReceive: boolean;
}

export interface ResolvedQrEntity {
  code: string;
  kindLabel: string;
  title: string;
  subtitle: string;
  statusLabel: string;
  statusTone: BadgeTone;
  warehouseLabel?: string;
  thumbnailSrc?: string;
  thumbnailFallbackSrc?: string;
  thumbnailSecondarySrc?: string;
  thumbnailSecondaryAlt?: string;
  thumbnailFallbackCode?: string;
  recommendedTabs: Array<{ tab: NavTabId; label: string; intent?: NavIntent }>;
  transferReceiveAction?: TransferReceiveActionMeta;
}

const ROLL_STATUS_ID: Record<FabricRollStatus, string> = {
  pending_scan_in: 'Menunggu Scan-In',
  in_stock: 'Tersedia di Rak',
  issued_to_cutting: 'Di Meja Cutting',
  consumed_in_spk: 'Selesai Cutting',
  menunggu_kembali_rak: 'Menunggu Diterima Kembali di Rak',
  ditahan_meja_gelar: 'Ditahan di Ruang Produksi',
  menunggu_terima_retur: 'Menunggu Dijemput (Retur)',
  karantina_retur: 'Rak Retur',
  dikirim_ke_supplier: 'Dikirim ke Supplier',
  selesai_retur: 'Selesai Retur',
  in_transit_warehouse: 'Transit Antar Gudang',
};

const FG_STATUS_ID: Record<FgBatchStatus | FgUnitStatus, string> = {
  pending_scan_in: 'Menunggu Scan-In',
  in_stock: 'Siap Jual',
  depleted: 'Habis Terkirim',
  shipped: 'Terkirim',
  return_pending_qc: 'Retur Menunggu QC',
  in_transit_warehouse: 'Transit Antar Gudang',
};

const SPK_STATUS_ID: Record<SpkStatus, string> = {
  planned: 'Rencana',
  cutting: 'Proses Cutting',
  ditunda_kain_cacat: 'Ditunda (Kain Cacat)',
  in_progress: 'Berjalan',
  partial_warehouse: 'Sebagian Gudang',
  completed: 'Selesai',
  cancelled: 'Batal',
};

const TRANSFER_STATUS_META: Record<WarehouseTransferStatus, { label: string; tone: BadgeTone }> = {
  in_transit: { label: 'Dalam Perjalanan', tone: 'warning' },
  received: { label: 'Diterima', tone: 'success' },
  cancelled: { label: 'Dibatalkan', tone: 'danger' },
};

const TRANSFER_KIND_LABEL: Record<WarehouseTransferAssetKind, string> = {
  fabric_roll: 'Transfer Roll Kain',
  fg_batch: 'Transfer Barang Jadi',
  accessory: 'Transfer Aksesoris',
};

const INV_CATEGORY_ID: Record<InventoryCategory, string> = {
  aksesoris: 'Aksesoris',
  sparepart: 'Sparepart',
  kemasan: 'Kemasan',
};

const TRANSFER_NAV_META: Record<WarehouseTransferAssetKind, { tab: NavTabId; label: string }> = {
  fabric_roll: { tab: 'gudang_kain', label: 'Buka Gudang Kain' },
  fg_batch: { tab: 'gudang_jadi', label: 'Buka Gudang Jadi' },
  accessory: { tab: 'aksesoris_sparepart', label: 'Buka Aksesoris' },
};

function stripQrPrefix(norm: string): string {
  if (norm.startsWith('ROLL')) return norm.slice(4).replace(/^-+/, '');
  if (norm.startsWith('FG')) return norm.slice(2).replace(/^-+/, '');
  return norm;
}

export function formatWarehouseCodeName(
  warehouseId: string | undefined,
  warehouses: readonly WarehouseSite[],
): string {
  const pool = warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const resolvedId = resolveEntityWarehouseId(warehouseId, pool);
  const site = pool.find((w) => w.id === resolvedId);
  return site ? `${site.name} (${site.code})` : resolvedId;
}

export interface GlobalQrLookupParams {
  rawCode: string;
  currentUser: UserProfile | null;
  warehouses: readonly WarehouseSite[];
  warehouseTransfers: readonly WarehouseTransferRecord[];
  fabricRolls: readonly FabricRoll[];
  fabricMotifs: readonly FabricMotif[];
  fgBatches: readonly FinishedGoodsBatch[];
  fgUnits: readonly FinishedGoodsUnit[];
  spks: readonly ProductionSpk[];
  spkMotifs: readonly SpkMotifItem[];
  models: readonly MasterModel[];
  inventoryItems: readonly InventoryItem[];
  includeWarehouseMeta?: boolean;
}

export function resolveGlobalQrEntity(
  params: GlobalQrLookupParams,
): ResolvedQrEntity | null {
  const clean = normalizeQrPayload(params.rawCode);
  if (!clean) return null;
  const stripped = stripQrPrefix(clean);
  const showWh = params.includeWarehouseMeta !== false;
  const pool = params.warehouses.length > 0 ? params.warehouses : SEED_WAREHOUSES;

  const matchedTransfer = showWh
    ? params.warehouseTransfers.find((t) => normalizeQrPayload(t.sjNumber) === clean)
    : undefined;
  if (matchedTransfer) {
    const fromLabel = formatWarehouseCodeName(matchedTransfer.fromWarehouseId, pool);
    const toLabel = formatWarehouseCodeName(matchedTransfer.toWarehouseId, pool);
    const st = TRANSFER_STATUS_META[matchedTransfer.status];
    const firstItem = matchedTransfer.items[0];
    const itemSummary =
      matchedTransfer.items.length === 1 && firstItem
        ? `${firstItem.code} (${formatQty(firstItem.qty, firstItem.unit)})`
        : `${matchedTransfer.items.length} item${firstItem ? ` • ${firstItem.code}` : ''}`;
    const navTarget = TRANSFER_NAV_META[matchedTransfer.assetKind];
    const hasRole =
      matchedTransfer.assetKind === 'accessory'
        ? hasRoleCapability(params.currentUser, 'admin_inventory')
        : hasRoleCapability(params.currentUser, 'admin_gudang');
    const canReceive =
      matchedTransfer.status === 'in_transit' &&
      hasRole &&
      canActorAccessWarehouse(params.currentUser, matchedTransfer.toWarehouseId, pool);
    const timeParts = [
      `Dibuat ${formatDateWib(matchedTransfer.createdAt, true)}`,
      matchedTransfer.receivedAt ? `Diterima ${formatDateWib(matchedTransfer.receivedAt, true)}` : null,
      matchedTransfer.cancelledAt ? `Dibatalkan ${formatDateWib(matchedTransfer.cancelledAt, true)}` : null,
    ].filter(Boolean);

    return {
      code: matchedTransfer.sjNumber,
      kindLabel: TRANSFER_KIND_LABEL[matchedTransfer.assetKind],
      title: `${fromLabel} → ${toLabel}`,
      subtitle: `${itemSummary} • ${timeParts.join(' • ')}`,
      statusLabel: st.label,
      statusTone: st.tone,
      warehouseLabel: `${fromLabel} → ${toLabel}`,
      thumbnailFallbackCode: 'TRF',
      recommendedTabs: [navTarget],
      transferReceiveAction: {
        transferId: matchedTransfer.id, sjNumber: matchedTransfer.sjNumber,
        fromLabel, toLabel, assetKind: matchedTransfer.assetKind, itemSummary, canReceive,
      },
    };
  }

  const matchedRoll = params.fabricRolls.find(
    (r) =>
      normalizeQrPayload(r.qrCode) === clean ||
      normalizeQrPayload(r.qrCode) === stripped,
  );
  if (matchedRoll) {
    const motif = params.fabricMotifs.find((m) => m.id === matchedRoll.motifId);
    const spk = matchedRoll.spkId
      ? params.spks.find((s) => s.id === matchedRoll.spkId)
      : undefined;
    const originSpk =
      !spk && matchedRoll.previousSpkIdBeforeReturn
        ? params.spks.find((s) => s.id === matchedRoll.previousSpkIdBeforeReturn)
        : undefined;
    const whLabel = formatWarehouseCodeName(matchedRoll.warehouseId, pool);
    const transitWhLabel =
      matchedRoll.status === 'in_transit_warehouse' &&
      matchedRoll.transitTargetWarehouseId
        ? `${whLabel} → ${formatWarehouseCodeName(matchedRoll.transitTargetWarehouseId, pool)}`
        : whLabel;
    const fabricIntent: NavIntent =
      matchedRoll.status === 'menunggu_terima_retur' ||
      matchedRoll.status === 'karantina_retur' ||
      matchedRoll.status === 'dikirim_ke_supplier' ||
      matchedRoll.status === 'selesai_retur'
        ? { subTab: 'retur_supplier' }
        : matchedRoll.status === 'pending_scan_in' ||
            matchedRoll.status === 'menunggu_kembali_rak'
          ? { subTab: 'scan_spk' }
          : { subTab: 'stok_masuk' };
    return {
      code: matchedRoll.qrCode,
      kindLabel: 'Roll Kain Mentah',
      title: motif
        ? `${motif.motifCode} — ${motif.motifName} (${motif.colorVariant})`
        : matchedRoll.qrCode,
      subtitle: `Roll #${matchedRoll.rollNumber} • ${formatQty(matchedRoll.yardInitial, 'yd')} • Rak ${matchedRoll.rackLocation}${showWh ? ` • ${transitWhLabel}` : ''}${
        spk ? ` • ${spk.spkCode}` : originSpk ? ` • Asal ${originSpk.spkCode}` : ''
      }${matchedRoll.lastReceivingLocation ? ` • Terima ${matchedRoll.lastReceivingLocation}` : ''}${
        matchedRoll.returnToRackReason ? ` • ${matchedRoll.returnToRackReason}` : ''
      }`,
      statusLabel: ROLL_STATUS_ID[matchedRoll.status],
      statusTone:
        matchedRoll.status === 'in_transit_warehouse'
          ? 'warning'
          : matchedRoll.status === 'in_stock'
            ? 'success'
            : 'navy',
      warehouseLabel: showWh ? transitWhLabel : undefined,
      thumbnailSrc: motif?.photoUrl,
      thumbnailFallbackCode: motif?.motifCode ?? matchedRoll.qrCode,
      recommendedTabs: [
        { tab: 'gudang_kain', label: 'Buka Gudang Kain', intent: fabricIntent },
        { tab: 'produksi_cutting_jahit', label: 'Buka Produksi & QC' },
      ],
    };
  }

  const matchedBatch = params.fgBatches.find(
    (b) =>
      normalizeQrPayload(b.batchQr) === clean ||
      normalizeQrPayload(b.batchQr) === stripped,
  );
  const matchedUnit = !matchedBatch
    ? params.fgUnits.find(
        (u) =>
          normalizeQrPayload(u.unitQr) === clean ||
          normalizeQrPayload(u.unitQr) === stripped,
      )
    : undefined;
  const parentBatch = matchedUnit
    ? params.fgBatches.find((b) => b.id === matchedUnit.batchId)
    : matchedBatch;

  if (parentBatch) {
    const spk = params.spks.find((s) => s.id === parentBatch.spkId);
    const model = spk ? params.models.find((m) => m.id === spk.modelId) : undefined;
    const spkMotif = params.spkMotifs.find((sm) => sm.id === parentBatch.spkMotifId);
    const motif = spkMotif
      ? params.fabricMotifs.find((m) => m.id === spkMotif.motifId)
      : undefined;
    const effectiveFgStatus: FgBatchStatus | FgUnitStatus =
      parentBatch.status === 'in_transit_warehouse'
        ? 'in_transit_warehouse'
        : matchedUnit
          ? matchedUnit.status
          : parentBatch.status;
    const whLabel = formatWarehouseCodeName(parentBatch.warehouseId, pool);
    const targetWhLabel = parentBatch.transitTargetWarehouseId
      ? formatWarehouseCodeName(parentBatch.transitTargetWarehouseId, pool)
      : undefined;
    const transitLabel =
      parentBatch.status === 'in_transit_warehouse' && targetWhLabel
        ? `${whLabel} → ${targetWhLabel}`
        : whLabel;
    const fgIntent: NavIntent =
      effectiveFgStatus === 'pending_scan_in'
        ? { subTab: 'scan_masuk_uap' }
        : effectiveFgStatus === 'return_pending_qc'
          ? { subTab: 'retur_pelanggan' }
          : { subTab: 'stok_ready' };
    const prodIntent: NavIntent | undefined =
      effectiveFgStatus === 'return_pending_qc' ? { subTab: 'final_qc' } : undefined;
    const statusLabel =
      effectiveFgStatus === 'in_transit_warehouse' && targetWhLabel
        ? `Transit Antar Gudang → ${targetWhLabel}`
        : FG_STATUS_ID[effectiveFgStatus];

    return {
      code: matchedUnit ? matchedUnit.unitQr : parentBatch.batchQr,
      kindLabel: matchedUnit ? 'Unit Barang Jadi (Polybag)' : 'Batch Barang Jadi',
      title: `${model?.modelName ?? 'Barang Jadi'} — Grade ${parentBatch.grade}`,
      subtitle: `${spk?.spkCode ?? '-'} • Ukuran ${matchedUnit ? matchedUnit.sizeLabel : parentBatch.sizeLabel} • Rak ${parentBatch.rackLocation}${showWh ? ` • ${transitLabel}` : ''} • Stok ${parentBatch.inStockPcs} pcs`,
      statusLabel,
      statusTone:
        effectiveFgStatus === 'in_transit_warehouse'
          ? 'warning'
          : effectiveFgStatus === 'in_stock'
            ? 'success'
            : 'navy',
      warehouseLabel: showWh ? transitLabel : undefined,
      thumbnailSrc: model?.samplePhotoUrl,
      thumbnailSecondarySrc: motif?.photoUrl,
      thumbnailSecondaryAlt: motif?.motifName,
      thumbnailFallbackCode: model?.modelCode ?? parentBatch.batchQr,
      recommendedTabs: [
        { tab: 'gudang_jadi', label: 'Buka Gudang Jadi', intent: fgIntent },
        { tab: 'produksi_cutting_jahit', label: 'Buka Produksi & QC', intent: prodIntent },
      ],
    };
  }

  const matchedSpk = params.spks.find((s) => normalizeQrPayload(s.spkCode) === clean);
  if (matchedSpk) {
    const model = params.models.find((m) => m.id === matchedSpk.modelId);
    const motifCount = params.spkMotifs.filter((sm) => sm.spkId === matchedSpk.id).length;
    const whLabel = formatWarehouseCodeName(matchedSpk.warehouseId, pool);
    return {
      code: matchedSpk.spkCode,
      kindLabel: 'SPK Produksi',
      title: model ? `${model.modelCode} — ${model.modelName}` : matchedSpk.spkCode,
      subtitle: showWh ? `${motifCount} Motif • Lokasi ${whLabel}` : `${motifCount} Motif`,
      statusLabel: SPK_STATUS_ID[matchedSpk.status],
      statusTone: matchedSpk.status === 'completed' ? 'success' : 'navy',
      warehouseLabel: showWh ? whLabel : undefined,
      thumbnailSrc: model?.samplePhotoUrl,
      thumbnailFallbackCode: model?.modelCode ?? matchedSpk.spkCode,
      recommendedTabs: [
        { tab: 'perencanaan_spk', label: 'Buka Perencanaan SPK', intent: { spkId: matchedSpk.id } },
        { tab: 'produksi_cutting_jahit', label: 'Buka Produksi & QC', intent: { spkId: matchedSpk.id } },
      ],
    };
  }

  const matchedInv = params.inventoryItems.find(
    (item) => normalizeQrPayload(item.skuCode) === clean,
  );
  if (matchedInv) {
    const defaultWhId = resolveDefaultWarehouseId(pool);
    const stockMap = normalizeInventoryStockByWarehouse(matchedInv, defaultWhId);
    const branchNotes = Object.entries(stockMap)
      .filter(([, qty]) => qty > 0)
      .map(([whId, qty]) => {
        const site = pool.find((w) => w.id === whId);
        return `${site?.code ?? whId}: ${formatQty(qty, matchedInv.unit)}`;
      });
    return {
      code: matchedInv.skuCode,
      kindLabel: 'Aksesoris & Sparepart',
      title: matchedInv.name,
      subtitle: `Stok tersedia: ${formatQty(matchedInv.currentStock, matchedInv.unit)}${
        showWh && branchNotes.length > 0 ? ` (${branchNotes.join(' | ')})` : ''
      }`,
      statusLabel: INV_CATEGORY_ID[matchedInv.category],
      statusTone: 'navy',
      warehouseLabel: showWh && branchNotes.length > 0 ? branchNotes.join(' • ') : undefined,
      thumbnailSrc: matchedInv.photoUrl,
      thumbnailFallbackSrc: getInventoryCategoryIconUri(matchedInv.category),
      thumbnailFallbackCode: matchedInv.skuCode,
      recommendedTabs: [
        { tab: 'aksesoris_sparepart', label: 'Buka Aksesoris', intent: { subTab: 'daftar_barang' } },
      ],
    };
  }

  return null;
}
