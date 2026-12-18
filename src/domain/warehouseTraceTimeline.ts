import type { BadgeTone } from '../components/shared';
import type {
  CustomerReturn, FabricMotif, FabricRoll, FabricRollHistoryAction,
  FabricRollHistoryEntry, FinishedGoodsBatch, InventoryItem,
  InventoryTransaction, MasterModel, OutboundLog, ProductionSpk,
  SpkMotifItem, SuratJalanRetur, WarehouseTransferRecord,
} from '../types';
import { formatQty, formatRp } from '../utils/formatters';
import {
  formatRollNumberLabel, formatWibStamp, sanitizeTraceText,
  type TraceWarehouseScope,
} from './warehouseTraceLinks';
import type { TraceTarget, TraceTimelineEvent } from './warehouseTraceTypes';

export interface TraceTimelineContext {
  spkMap: ReadonlyMap<string, ProductionSpk>;
  modelMap: ReadonlyMap<string, MasterModel>;
  sjReturs: readonly SuratJalanRetur[];
  transfers: readonly WarehouseTransferRecord[];
  outboundLogs: readonly OutboundLog[];
  customerReturns: readonly CustomerReturn[];
  scope: TraceWarehouseScope;
  includeFinancials: boolean;
}

const MOTIF_TIMELINE_LIMIT = 25;

function makeEvent(params: {
  id: string;
  iso: string | undefined;
  title: string;
  detail?: string;
  actorName?: string;
  location?: string;
  tone: BadgeTone;
  isEstimatedFallback: boolean;
  target?: TraceTarget;
  removedValueLabel?: string;
}): TraceTimelineEvent | null {
  if (!params.iso || !params.iso.trim()) return null;
  const stamp = formatWibStamp(params.iso);
  if (stamp.atMs <= 0) return null;
  return {
    id: params.id,
    ...stamp,
    title: params.title,
    ...(params.detail ? { detail: params.detail } : {}),
    ...(params.actorName?.trim() ? { actorName: params.actorName.trim() } : {}),
    ...(params.location?.trim() ? { location: params.location.trim() } : {}),
    tone: params.tone,
    isEstimatedFallback: params.isEstimatedFallback,
    ...(params.target ? { target: params.target } : {}),
    ...(params.removedValueLabel ? { removedValueLabel: params.removedValueLabel } : {}),
  };
}

export function finalizeTimeline(
  rawEvents: ReadonlyArray<TraceTimelineEvent | null>,
  limit?: number,
): { events: TraceTimelineEvent[]; hasFallback: boolean } {
  const byId = new Map<string, TraceTimelineEvent>();
  for (const ev of rawEvents) if (ev && !byId.has(ev.id)) byId.set(ev.id, ev);
  const sorted = Array.from(byId.values()).sort((a, b) => b.atMs - a.atMs || b.id.localeCompare(a.id));
  const events = limit !== undefined ? sorted.slice(0, limit) : sorted;
  return { events, hasFallback: events.some((e) => e.isEstimatedFallback) };
}

function translateRollHistoryAction(
  entry: FabricRollHistoryEntry,
): { title: string; tone: BadgeTone } {
  const action: FabricRollHistoryAction = entry.action;
  const spkTag = entry.spkCode ? ` (${entry.spkCode})` : '';
  const targetTag = entry.targetSpkCode ? ` → ${entry.targetSpkCode}` : '';
  switch (action) {
    case 'grn': return { title: 'Diterima di gudang (Penerimaan GRN)', tone: 'info' };
    case 'scan_in_supplier': return { title: 'Scan masuk dari supplier', tone: 'success' };
    case 'scan_out_spk': return { title: `Dikeluarkan ke Meja Cutting${spkTag}`, tone: 'info' };
    case 'gelar_defective': return { title: `Ditandai retur cacat di meja gelar${spkTag}`, tone: 'danger' };
    case 'gelar_return_to_rack': return { title: `Dikembalikan ke rak gudang${spkTag}`, tone: 'warning' };
    case 'gelar_redirect_spk': return { title: `Dialihkan ke SPK lain${targetTag}`, tone: 'info' };
    case 'gelar_hold': return { title: `Ditahan di meja gelar${spkTag}`, tone: 'warning' };
    case 'scan_in_from_gelar': return { title: 'Scan masuk kembali dari produksi', tone: 'success' };
    case 'scan_in_retur_rack': return { title: 'Diterima di Rak Retur', tone: 'danger' };
    case 'transfer_out_warehouse': return { title: 'Dikirim transfer antar gudang', tone: 'warning' };
    case 'transfer_receive_warehouse': return { title: 'Diterima di gudang tujuan', tone: 'success' };
    case 'transfer_cancel_warehouse': return { title: 'Transfer antar gudang dibatalkan', tone: 'neutral' };
    default: return { title: 'Aktivitas roll kain', tone: 'neutral' };
  }
}

function appendTransferEvents(
  out: Array<TraceTimelineEvent | null>,
  assetKind: 'fabric_roll' | 'fg_batch',
  refId: string,
  ctx: TraceTimelineContext,
  prefix: string,
): void {
  if (!ctx.scope.showWh) return;
  for (const trf of ctx.transfers) {
    if (trf.assetKind !== assetKind || !ctx.scope.isTransferAllowed(trf)) continue;
    if (!trf.items.some((it) => it.refId === refId || it.childBatchId === refId)) continue;
    const from = ctx.scope.getWarehouseName(trf.fromWarehouseId);
    const to = ctx.scope.getWarehouseName(trf.toWarehouseId);
    out.push(makeEvent({
      id: `${prefix}-trf-out-${trf.id}`, iso: trf.createdAt, title: `Transfer keluar ${trf.sjNumber}`,
      detail: [`${from} → ${to}`, sanitizeTraceText(trf.notes, ctx.includeFinancials)].filter(Boolean).join(' • '),
      actorName: trf.createdBy, location: from, tone: 'warning', isEstimatedFallback: false,
    }));
    if (trf.receivedAt) out.push(makeEvent({
      id: `${prefix}-trf-in-${trf.id}`, iso: trf.receivedAt, title: `Transfer diterima ${trf.sjNumber}`,
      detail: `${from} → ${to}`, actorName: trf.receivedBy, location: to, tone: 'success', isEstimatedFallback: false,
    }));
    if (trf.cancelledAt) out.push(makeEvent({
      id: `${prefix}-trf-cancel-${trf.id}`, iso: trf.cancelledAt, title: `Transfer dibatalkan ${trf.sjNumber}`,
      detail: sanitizeTraceText(trf.cancelReason, ctx.includeFinancials),
      actorName: trf.cancelledBy, tone: 'neutral', isEstimatedFallback: false,
    }));
  }
}

export function buildRollTimeline(
  roll: FabricRoll,
  ctx: TraceTimelineContext,
): { events: TraceTimelineEvent[]; hasFallback: boolean } {
  const out: Array<TraceTimelineEvent | null> = [];
  const matchingSjs = ctx.sjReturs.filter(
    (sj) => sj.id === roll.sjReturId || sj.rollIds.includes(roll.id),
  );
  const primarySj = matchingSjs[0];
  const spk = roll.spkId ? ctx.spkMap.get(roll.spkId) : undefined;
  const history = roll.rollHistory ?? [];

  if (history.length > 0) {
    history.forEach((entry, idx) => {
      const { title, tone } = translateRollHistoryAction(entry);
      const reason = sanitizeTraceText(entry.reason, ctx.includeFinancials);
      const loc = sanitizeTraceText(entry.receivingLocation, ctx.includeFinancials);
      const parts: string[] = [];
      if (entry.yardRemoved && entry.yardRemoved > 0) {
        parts.push(`Retur ${formatQty(entry.yardRemoved, 'Yd')}`);
      }
      if (reason) parts.push(reason);
      const removedValueLabel =
        ctx.includeFinancials && entry.removedValueRp != null && entry.removedValueRp > 0
          ? formatRp(entry.removedValueRp)
          : undefined;
      out.push(makeEvent({
        id: `roll-hist-${roll.id}-${idx}-${entry.at}`,
        iso: entry.at, title,
        detail: parts.length > 0 ? parts.join(' • ') : undefined,
        actorName: entry.actorName, location: loc, tone,
        isEstimatedFallback: false, removedValueLabel,
      }));
    });
  } else {
    const supplier = roll.supplierName?.trim();
    out.push(makeEvent({
      id: `roll-recv-${roll.id}`, iso: roll.receivedAt,
      title: supplier ? `Diterima dari supplier ${supplier}` : 'Roll diterima di gudang',
      detail: `Panjang awal ${formatQty(roll.yardInitial, 'Yd')}`,
      location: sanitizeTraceText(roll.lastReceivingLocation, ctx.includeFinancials) ?? 'Area Terima',
      tone: 'info', isEstimatedFallback: true,
    }));
    out.push(makeEvent({
      id: `roll-scanin-${roll.id}`, iso: roll.scannedInAt,
      title: `Scan masuk ke rak ${sanitizeTraceText(roll.rackLocation, ctx.includeFinancials) ?? 'Gudang Kain'}`,
      location: sanitizeTraceText(roll.rackLocation, ctx.includeFinancials),
      tone: 'success', isEstimatedFallback: true,
    }));
    out.push(makeEvent({
      id: `roll-issued-${roll.id}`, iso: roll.issuedAt,
      title: spk ? `Dikeluarkan ke Meja Cutting / ${spk.spkCode}` : 'Dikeluarkan ke Meja Cutting',
      location: 'Di Meja Cutting', tone: 'info', isEstimatedFallback: true,
    }));
    out.push(makeEvent({
      id: `roll-retrecv-${roll.id}`, iso: roll.returReceivedAt,
      title: 'Diterima di Rak Retur',
      actorName: roll.returReceivedBy, location: 'Rak Retur',
      tone: 'danger', isEstimatedFallback: true,
    }));
    const defect = sanitizeTraceText(roll.defectReason, ctx.includeFinancials);
    const isAtReturRack = roll.status === 'karantina_retur' || roll.status === 'menunggu_terima_retur';
    out.push(makeEvent({
      id: `roll-returned-${roll.id}`, iso: roll.returnedAt,
      title: isAtReturRack
        ? 'Ditandai retur cacat kain'
        : primarySj
          ? `Dikirim kembali ke supplier / ${primarySj.sjNumber}`
          : 'Dikirim kembali ke supplier',
      detail: [
        roll.yardReturned > 0 ? `Retur ${formatQty(roll.yardReturned, 'Yd')}` : undefined,
        defect,
      ].filter(Boolean).join(' • ') || undefined,
      tone: 'danger', isEstimatedFallback: true,
    }));
    appendTransferEvents(out, 'fabric_roll', roll.id, ctx, `roll-${roll.id}`);
  }

  for (const sj of matchingSjs) {
    const note = sanitizeTraceText(sj.notes, ctx.includeFinancials);
    out.push(makeEvent({
      id: `roll-sj-ship-${roll.id}-${sj.id}`, iso: sj.shippedAt,
      title: `Dikirim ke supplier via ${sj.sjNumber}`,
      detail: note, actorName: sj.shippedBy, location: sj.supplierName,
      tone: 'warning', isEstimatedFallback: false,
    }));
    const settleDetail =
      ctx.includeFinancials && sj.settlementAmountRp > 0
        ? `Nilai penyelesaian ${formatRp(sj.settlementAmountRp)}`
        : undefined;
    out.push(makeEvent({
      id: `roll-sj-settle-${roll.id}-${sj.id}`, iso: sj.settledAt,
      title: `Selesai retur supplier (${sj.sjNumber})`,
      detail: settleDetail, actorName: sj.settledBy,
      tone: 'neutral', isEstimatedFallback: false,
    }));
  }

  return finalizeTimeline(out);
}

export function buildMotifTimeline(
  motif: FabricMotif,
  rolls: readonly FabricRoll[],
  ctx: TraceTimelineContext,
): { events: TraceTimelineEvent[]; hasFallback: boolean } {
  const out: Array<TraceTimelineEvent | null> = [
    makeEvent({
      id: `motif-created-${motif.id}`, iso: motif.createdAt,
      title: `Motif ${motif.motifCode} didaftarkan`,
      detail: motif.colorVariant, tone: 'neutral', isEstimatedFallback: false,
    }),
  ];
  for (const roll of rolls) {
    const rollEvents = buildRollTimeline(roll, ctx).events;
    const tag = `${roll.qrCode} (${formatRollNumberLabel(roll.rollNumber)})`;
    const target: TraceTarget = { kind: 'roll', id: roll.id };
    for (const ev of rollEvents.slice(0, 4)) {
      out.push({
        ...ev,
        id: `motif-${motif.id}-${ev.id}`,
        detail: [tag, ev.detail].filter(Boolean).join(' • '),
        target,
      });
    }
  }
  return finalizeTimeline(out, MOTIF_TIMELINE_LIMIT);
}

export function buildFgBatchTimeline(
  batch: FinishedGoodsBatch,
  ctx: TraceTimelineContext,
): { events: TraceTimelineEvent[]; hasFallback: boolean } {
  const out: Array<TraceTimelineEvent | null> = [
    makeEvent({
      id: `fg-created-${batch.id}`, iso: batch.createdAt,
      title: 'Batch QC / serah terima selesai',
      detail: `Total awal ${formatQty(batch.initialPcs, 'Pcs')}`,
      tone: 'info', isEstimatedFallback: false,
    }),
    makeEvent({
      id: `fg-scanin-${batch.id}`, iso: batch.scannedInAt,
      title: 'Scan masuk Gudang Jadi',
      location: sanitizeTraceText(batch.rackLocation, ctx.includeFinancials),
      tone: 'success', isEstimatedFallback: false,
    }),
  ];
  for (const log of ctx.outboundLogs) {
    if (log.batchId !== batch.id) continue;
    if (log.warehouseId && !ctx.scope.hasAnyAllowed([log.warehouseId])) continue;
    out.push(makeEvent({
      id: `fg-out-${log.id}`, iso: log.shippedAt,
      title: `Terkirim ke ${sanitizeTraceText(log.destination, ctx.includeFinancials) ?? 'Tujuan'}`,
      detail: formatQty(log.qtyPcs, 'Pcs'),
      tone: 'neutral', isEstimatedFallback: false,
    }));
  }
  for (const ret of ctx.customerReturns) {
    if (ret.batchId !== batch.id) continue;
    const reason = sanitizeTraceText(ret.reason, ctx.includeFinancials);
    out.push(makeEvent({
      id: `fg-ret-${ret.id}`, iso: ret.returnedAt,
      title: 'Retur pelanggan',
      detail: [formatQty(ret.qtyPcs, 'Pcs'), reason].filter(Boolean).join(' • '),
      tone: 'danger', isEstimatedFallback: false,
    }));
    if (ret.resolvedAt) {
      out.push(makeEvent({
        id: `fg-ret-done-${ret.id}`, iso: ret.resolvedAt,
        title: ret.finalGrade ? `Retur pelanggan masuk Grade ${ret.finalGrade}` : 'Retur pelanggan selesai dicek',
        detail: formatQty(ret.qtyPcs, 'Pcs'),
        tone: 'success', isEstimatedFallback: false,
      }));
    }
  }
  appendTransferEvents(out, 'fg_batch', batch.id, ctx, `fg-${batch.id}`);
  return finalizeTimeline(out);
}

export function buildAccessoryTimeline(
  inv: InventoryItem,
  txs: readonly InventoryTransaction[],
  ctx: TraceTimelineContext,
): { events: TraceTimelineEvent[]; hasFallback: boolean } {
  const out: Array<TraceTimelineEvent | null> = [];
  for (const tx of txs) {
    const spk = tx.spkId ? ctx.spkMap.get(tx.spkId) : undefined;
    const model = spk ? ctx.modelMap.get(spk.modelId) : undefined;
    let title = 'Mutasi stok';
    let tone: BadgeTone = 'neutral';
    if (tx.txType === 'in') { title = 'Stok masuk'; tone = 'success'; }
    else if (tx.txType === 'out') { title = spk ? `Keluar untuk ${spk.spkCode}` : 'Stok keluar (Umum)'; tone = 'info'; }
    else if (tx.txType === 'return_from_spk') { title = spk ? `Pengembalian dari ${spk.spkCode}` : 'Pengembalian dari SPK'; tone = 'warning'; }
    else if (tx.txType === 'opname') { title = 'Penyesuaian stok opname'; }
    else if (tx.txType === 'transfer') { title = 'Transfer antar gudang'; tone = 'warning'; }
    const parts = [formatQty(tx.qty, inv.unit)];
    if (model) parts.push(model.modelName);
    if (ctx.includeFinancials && tx.txType === 'in' && tx.unitPriceRp > 0) parts.push(`${formatRp(tx.unitPriceRp)}/${inv.unit}`);
    const note = sanitizeTraceText(tx.notes, ctx.includeFinancials);
    if (note) parts.push(note);
    out.push(makeEvent({
      id: `acc-tx-${tx.id}`, iso: tx.createdAt, title,
      detail: parts.join(' • '),
      tone, isEstimatedFallback: false,
      target: model ? { kind: 'model', id: model.id } : undefined,
    }));
  }
  if (out.filter(Boolean).length === 0) {
    out.push(makeEvent({
      id: `acc-upd-${inv.id}`, iso: inv.updatedAt,
      title: 'Stok tercatat / diperbarui',
      detail: formatQty(inv.currentStock, inv.unit),
      tone: 'neutral', isEstimatedFallback: true,
    }));
  }
  return finalizeTimeline(out);
}

export function buildModelTimeline(
  model: MasterModel,
  modelSpks: readonly ProductionSpk[],
  spkMotifs: readonly SpkMotifItem[],
  includeFinancials: boolean,
): { events: TraceTimelineEvent[]; hasFallback: boolean } {
  const out: Array<TraceTimelineEvent | null> = [
    makeEvent({
      id: `mdl-created-${model.id}`, iso: model.createdAt,
      title: `Model ${model.modelCode} dibuat`,
      detail: model.category, tone: 'neutral', isEstimatedFallback: false,
    }),
  ];
  for (const spk of modelSpks) {
    const note = sanitizeTraceText(spk.notes, includeFinancials);
    out.push(makeEvent({
      id: `mdl-spk-new-${spk.id}`, iso: spk.createdAt,
      title: `SPK ${spk.spkCode} dibuat`,
      detail: note, actorName: spk.createdBy, tone: 'info', isEstimatedFallback: false,
    }));
    const cutDoneDates = spkMotifs.filter((sm) => sm.spkId === spk.id && sm.cuttingCompletedAt).map((sm) => sm.cuttingCompletedAt!);
    if (cutDoneDates.length > 0) {
      const totalCut = spkMotifs.filter((sm) => sm.spkId === spk.id).reduce((sum, sm) => sum + sm.totalCutPcs, 0);
      out.push(makeEvent({
        id: `mdl-spk-cut-${spk.id}`, iso: [...cutDoneDates].sort().at(-1)!,
        title: `Cutting ${spk.spkCode} selesai`, detail: totalCut > 0 ? formatQty(totalCut, 'Pcs') : undefined,
        tone: 'info', isEstimatedFallback: false,
      }));
    }
    if (spk.completedAt) out.push(makeEvent({
      id: `mdl-spk-done-${spk.id}`, iso: spk.completedAt, title: `SPK ${spk.spkCode} selesai`,
      tone: 'success', isEstimatedFallback: false,
    }));
  }
  return finalizeTimeline(out);
}
