import type { BadgeTone } from '../components/shared';
import {
  getWarehouseNameById,
  resolveEntityWarehouseId,
  SEED_WAREHOUSES,
} from '../data/seedWarehouses';
import type {
  ClosureType, FabricMotif, FabricRoll, FgBatchStatus, FgUnitStatus,
  FinishedGoodsBatch, InventoryItem, InventoryTransaction, MasterModel,
  ProductionSpk, RollPriceStatus, SpkStatus, WarehouseSite, WarehouseTransferRecord,
} from '../types';
import {
  formatDateTimePartsWib, formatDateWib, formatFabricRollStatus, formatQty,
} from '../utils/formatters';
import { resolveActualFabricRollLocation } from './actualLocationResolver';
import { getFabricAgingMeta } from './fabricAgingHelper';
import {
  parseTimestampMs, resolveRollPriceMeta,
} from './warehouseDirectoryHelpers';
import {
  ACCESSORY_CATEGORY_LABELS, DEFAULT_SUPPLIER_PLACEHOLDER, DIRECTORY_STATUS_LABELS,
} from './warehouseDirectoryTypes';
import type {
  ResolveWarehouseTraceParams, TraceMotifRollItem, TraceOriginRollItem,
  TraceSpkAccessoryItem, TraceSpkLinkItem,
} from './warehouseTraceTypes';

const RP_AMOUNT_RE =
  /(?:Rp\.?\s*[\d.,]+(?:\s*(?:rb|ribu|jt|juta|\/[a-zA-Z]+))?|\bRp\b\.?)/gi;
const FREE_TEXT_PRICE_RE =
  /\bharga\s+(?:beli|jual|satuan|per\s*\w+)?\s*[\d.,]+(?:\s*(?:rb|ribu|jt|juta))?(?:\s*\/\s*[a-z]+)?/gi;

export function sanitizeTraceText(
  raw: string | undefined,
  includeFinancials: boolean,
): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  const safeTerm = trimmed
    .replace(/\bkarantina[\s_-]*retur\b/gi, 'Rak Retur')
    .replace(/\bkarantina[\s_-]*reject\b/gi, 'Area Reject')
    .replace(/\bkarantina\b/gi, 'Rak Retur');
  if (includeFinancials) return safeTerm;
  const stripped = safeTerm
    .replace(RP_AMOUNT_RE, '')
    .replace(FREE_TEXT_PRICE_RE, 'harga [disembunyikan]')
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/^[-–—•,;:\s]+|[-–—•,;:\s]+$/g, '')
    .trim();
  return stripped || undefined;
}

export function formatWibStamp(iso: string | undefined): {
  at: string;
  atMs: number;
  dateWib: string;
  timeWib: string;
  dateTimeWib: string;
} {
  if (!iso || !iso.trim()) {
    return { at: '', atMs: 0, dateWib: '-', timeWib: '—', dateTimeWib: '-' };
  }
  const parts = formatDateTimePartsWib(iso);
  const dateTimeWib =
    parts.time !== '—' ? `${parts.date}, ${parts.time}` : `${parts.date} (WIB)`;
  return {
    at: iso,
    atMs: parseTimestampMs(iso),
    dateWib: parts.date,
    timeWib: parts.time,
    dateTimeWib,
  };
}

export function stripTraceQrPrefix(norm: string): string {
  if (norm.startsWith('ROLL')) return norm.slice(4).replace(/^-+/, '');
  if (norm.startsWith('FG')) return norm.slice(2).replace(/^-+/, '');
  return norm;
}

export function formatRollNumberLabel(rollNumber: number): string {
  return `R${String(rollNumber).padStart(2, '0')}`;
}

export function isRollArchived(roll: Pick<FabricRoll, 'status'>): boolean {
  return roll.status === 'consumed_in_spk' || roll.status === 'selesai_retur';
}

export function formatTraceRollStatus(roll: Pick<FabricRoll, 'status'>): string {
  if (roll.status === 'consumed_in_spk') return DIRECTORY_STATUS_LABELS.consumedSpk;
  if (roll.status === 'selesai_retur') return DIRECTORY_STATUS_LABELS.settledRetur;
  if (roll.status === 'pending_scan_in') return DIRECTORY_STATUS_LABELS.pendingScanIn;
  return formatFabricRollStatus(roll.status);
}

export function getRollStatusTone(roll: Pick<FabricRoll, 'status'>): BadgeTone {
  switch (roll.status) {
    case 'in_stock': return 'success';
    case 'issued_to_cutting': return 'info';
    case 'consumed_in_spk':
    case 'selesai_retur': return 'neutral';
    case 'karantina_retur':
    case 'menunggu_terima_retur': return 'danger';
    case 'pending_scan_in':
    case 'menunggu_kembali_rak':
    case 'ditahan_meja_gelar':
    case 'dikirim_ke_supplier':
    case 'in_transit_warehouse': return 'warning';
  }
}

export function getFgStatusTone(status: FgBatchStatus, isArchived: boolean, isPendingOnly: boolean): BadgeTone {
  if (isArchived) return 'neutral';
  if (isPendingOnly || status === 'pending_scan_in' || status === 'in_transit_warehouse') return 'warning';
  return 'success';
}

export function getFgUnitStatusMeta(status: FgUnitStatus): { label: string; tone: BadgeTone } {
  switch (status) {
    case 'pending_scan_in': return { label: DIRECTORY_STATUS_LABELS.pendingScanIn, tone: 'warning' };
    case 'in_stock': return { label: 'Siap Jual', tone: 'success' };
    case 'shipped': return { label: DIRECTORY_STATUS_LABELS.shipped, tone: 'neutral' };
    case 'return_pending_qc': return { label: 'Retur Menunggu QC', tone: 'danger' };
  }
}

const SPK_STATUS_META: Record<SpkStatus, { label: string; tone: BadgeTone }> = {
  planned: { label: 'Rencana', tone: 'neutral' },
  cutting: { label: 'Proses Cutting', tone: 'info' },
  ditunda_kain_cacat: { label: 'Ditunda (Kain Cacat)', tone: 'danger' },
  in_progress: { label: 'Berjalan', tone: 'navy' },
  partial_warehouse: { label: 'Sebagian Gudang', tone: 'warning' },
  completed: { label: 'Selesai', tone: 'success' },
  cancelled: { label: 'Batal', tone: 'danger' },
};

export function getSpkStatusMeta(status: SpkStatus): { label: string; tone: BadgeTone } {
  return SPK_STATUS_META[status];
}

export function formatRollPriceStatusLabel(status: RollPriceStatus): string {
  return status === 'pending_finance' ? 'Menunggu Harga Finance' : 'Harga Dikonfirmasi';
}

export function formatClosureSummary(closureType: ClosureType, titikKancing: number): string {
  if (closureType === 'button') return titikKancing > 0 ? `Kancing (${titikKancing} titik)` : 'Kancing';
  if (closureType === 'zipper') return 'Resleting';
  return 'Tanpa kancing / resleting';
}

export function getStockStatusTone(
  stockStatus: 'aman' | 'minimum' | 'habis',
): BadgeTone {
  if (stockStatus === 'habis') return 'danger';
  if (stockStatus === 'minimum') return 'warning';
  return 'success';
}

export interface TraceWarehouseScope {
  pool: readonly WarehouseSite[];
  showWh: boolean;
  allowedSet: ReadonlySet<string> | null;
  fallbackWarehouseIds?: readonly string[];
  hasAnyAllowed: (warehouseIds: readonly string[]) => boolean;
  isRollAllowed: (roll: FabricRoll) => boolean;
  isBatchAllowed: (batch: FinishedGoodsBatch) => boolean;
  isTransferAllowed: (trf: WarehouseTransferRecord) => boolean;
  isInvTxAllowed: (tx: InventoryTransaction) => boolean;
  getWarehouseName: (id: string | undefined) => string;
}

export function buildTraceWarehouseScope(
  params: Pick<ResolveWarehouseTraceParams, 'warehouses' | 'includeWarehouseMeta' | 'allowedWarehouseIds'>,
): TraceWarehouseScope {
  const showWh = Boolean(params.includeWarehouseMeta);
  const pool = params.warehouses && params.warehouses.length > 0 ? params.warehouses : SEED_WAREHOUSES;
  const allowedSet = showWh && params.allowedWarehouseIds != null
    ? new Set(params.allowedWarehouseIds)
    : null;
  const fallbackWarehouseIds = !showWh
    ? undefined
    : allowedSet !== null
      ? Array.from(allowedSet)
      : pool.filter((w) => w.isActive).map((w) => w.id);
  const hasAnyAllowed = (ids: readonly string[]) =>
    !allowedSet || ids.some((id) => allowedSet.has(resolveEntityWarehouseId(id, pool)));
  const isRollAllowed = (roll: FabricRoll) => {
    if (!allowedSet) return true;
    const ids = [roll.warehouseId ?? ''];
    if (roll.status === 'in_transit_warehouse' && roll.transitTargetWarehouseId) {
      ids.push(roll.transitTargetWarehouseId);
    }
    return hasAnyAllowed(ids);
  };
  const isBatchAllowed = (batch: FinishedGoodsBatch) => {
    if (!allowedSet) return true;
    const ids = [batch.warehouseId ?? ''];
    if (batch.status === 'in_transit_warehouse' && batch.transitTargetWarehouseId) {
      ids.push(batch.transitTargetWarehouseId);
    }
    return hasAnyAllowed(ids);
  };
  const isTransferAllowed = (trf: WarehouseTransferRecord) =>
    !allowedSet || hasAnyAllowed([trf.fromWarehouseId, trf.toWarehouseId]);
  const isInvTxAllowed = (tx: InventoryTransaction) => {
    if (!allowedSet) return true;
    if (!tx.warehouseId && !tx.toWarehouseId) return true;
    const ids = [tx.warehouseId, tx.toWarehouseId].filter((v): v is string => Boolean(v));
    return hasAnyAllowed(ids);
  };
  const getWarehouseName = (id: string | undefined) =>
    getWarehouseNameById(resolveEntityWarehouseId(id, pool), pool);

  return {
    pool, showWh, allowedSet, fallbackWarehouseIds, hasAnyAllowed,
    isRollAllowed, isBatchAllowed, isTransferAllowed, isInvTxAllowed, getWarehouseName,
  };
}

export function buildSpkLinkItem(
  spk: ProductionSpk,
  model: MasterModel | undefined,
  extra?: Partial<Pick<TraceSpkLinkItem, 'targetRolls' | 'cutPcs' | 'netQtyLabel'>>,
): TraceSpkLinkItem {
  const meta = getSpkStatusMeta(spk.status);
  return {
    spkId: spk.id,
    spkCode: spk.spkCode,
    status: spk.status,
    statusLabel: meta.label,
    statusTone: meta.tone,
    ...(model
      ? { modelId: model.id, modelName: model.modelName, modelTarget: { kind: 'model' as const, id: model.id } }
      : {}),
    createdAtWib: formatDateWib(spk.createdAt),
    ...extra,
  };
}

export function buildMotifRollItems(
  rolls: readonly FabricRoll[],
  now: Date | string,
  includeFinancials: boolean,
): TraceMotifRollItem[] {
  return [...rolls]
    .sort((a, b) => Number(isRollArchived(a)) - Number(isRollArchived(b)) || a.rollNumber - b.rollNumber)
    .map((roll) => {
      const archived = isRollArchived(roll);
      const loc = resolveActualFabricRollLocation(roll);
      const age = getFabricAgingMeta(roll, now);
      const yards =
        (roll.status === 'menunggu_terima_retur' || roll.status === 'karantina_retur' ||
          roll.status === 'dikirim_ke_supplier' || roll.status === 'selesai_retur') &&
        roll.yardReturned > 0
          ? roll.yardReturned
          : roll.yardInitial;
      const priceMeta = includeFinancials ? resolveRollPriceMeta(roll) : null;
      return {
        rollId: roll.id,
        target: { kind: 'roll', id: roll.id },
        qrCode: roll.qrCode,
        rollNumberLabel: formatRollNumberLabel(roll.rollNumber),
        statusLabel: formatTraceRollStatus(roll),
        statusTone: getRollStatusTone(roll),
        locationLabel: loc.historyLabel ? `${loc.currentLocation} (${loc.historyLabel})` : loc.currentLocation,
        yardLabel: formatQty(yards, 'Yd'),
        ageLabel: archived ? undefined : age.badgeLabel,
        supplierName: roll.supplierName?.trim() || DEFAULT_SUPPLIER_PLACEHOLDER,
        isArchived: archived,
        ...(priceMeta ? { priceLabel: priceMeta.priceLabel } : {}),
      };
    });
}

export function buildOriginRollItems(
  spkRolls: readonly FabricRoll[],
  matchingMotifId: string | undefined,
  motifMap: ReadonlyMap<string, FabricMotif>,
): TraceOriginRollItem[] {
  return [...spkRolls]
    .sort((a, b) => {
      const aMatch = matchingMotifId && a.motifId === matchingMotifId ? 0 : 1;
      const bMatch = matchingMotifId && b.motifId === matchingMotifId ? 0 : 1;
      return aMatch - bMatch || a.rollNumber - b.rollNumber;
    })
    .map((roll) => ({
      rollId: roll.id,
      target: { kind: 'roll', id: roll.id },
      qrCode: roll.qrCode,
      rollNumberLabel: formatRollNumberLabel(roll.rollNumber),
      motifName: motifMap.get(roll.motifId)?.motifName ?? roll.motifId,
      supplierName: roll.supplierName?.trim() || DEFAULT_SUPPLIER_PLACEHOLDER,
      statusLabel: formatTraceRollStatus(roll),
      statusTone: getRollStatusTone(roll),
      yardLabel: formatQty(roll.yardUsedInSpk > 0 ? roll.yardUsedInSpk : roll.yardInitial, 'Yd'),
      isMatchingMotif: Boolean(matchingMotifId && roll.motifId === matchingMotifId),
      isArchived: isRollArchived(roll),
    }));
}

export function buildSpkAccessoryItems(
  spkId: string,
  txs: readonly InventoryTransaction[],
  invMap: ReadonlyMap<string, InventoryItem>,
): TraceSpkAccessoryItem[] {
  const netByItem = new Map<string, number>();
  for (const tx of txs) {
    if (tx.spkId !== spkId) continue;
    if (tx.txType === 'out') netByItem.set(tx.itemId, (netByItem.get(tx.itemId) ?? 0) + tx.qty);
    else if (tx.txType === 'return_from_spk') {
      netByItem.set(tx.itemId, (netByItem.get(tx.itemId) ?? 0) - tx.qty);
    }
  }
  const result: TraceSpkAccessoryItem[] = [];
  for (const [itemId, netQty] of netByItem.entries()) {
    if (netQty <= 0) continue;
    const inv = invMap.get(itemId);
    const unit = inv?.unit ?? 'pcs';
    result.push({
      itemId,
      target: { kind: 'aksesoris', id: itemId },
      skuCode: inv?.skuCode ?? itemId,
      name: inv?.name ?? itemId,
      categoryLabel: inv ? ACCESSORY_CATEGORY_LABELS[inv.category] : 'Aksesoris',
      netQty,
      unit,
      qtyLabel: formatQty(netQty, unit),
    });
  }
  return result.sort((a, b) => a.name.localeCompare(b.name, 'id'));
}
