import { describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import type { AloraDataset } from '../../store/storeTypes';
import {
  DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID,
  type FabricRoll, type FinishedGoodsBatch, type InventoryItem,
  type InventoryTransaction, type SuratJalanRetur, type WarehouseTransferRecord,
} from '../../types';
import {
  resolveQrToTraceTarget,
  resolveWarehouseTraceDetail,
  type ResolveWarehouseTraceParams,
} from '../warehouseTraceResolver';

const NOW = '2026-12-18T10:00:00+07:00';

function toParams(
  state: AloraDataset,
  overrides?: Partial<ResolveWarehouseTraceParams>,
): ResolveWarehouseTraceParams {
  return {
    fabricTypes: state.fabricTypes,
    fabricMotifs: state.fabricMotifs,
    fabricRolls: state.fabricRolls,
    remnantPermakStocks: state.remnantPermakStocks,
    fgBatches: state.fgBatches,
    fgUnits: state.fgUnits,
    outboundLogs: state.outboundLogs,
    customerReturns: state.customerReturns,
    suratJalanReturs: state.suratJalanReturs,
    warehouseTransfers: state.warehouseTransfers,
    inventoryItems: state.inventoryItems,
    inventoryTransactions: state.inventoryTransactions,
    models: state.models,
    spks: state.spks,
    spkMotifs: state.spkMotifs,
    warehouses: state.warehouses,
    includeWarehouseMeta: false,
    includeFinancials: false,
    now: NOW,
    ...overrides,
  };
}

describe('R29.2 Part A — Read-Only Trace Inspector Resolver & WIB Timeline', () => {
  it('1. resolves all 5 entity kinds on Ringkas & Kaya with zero Karantina and newest-first WIB timelines', () => {
    for (const state of [createInitialAloraState(), createRichDemoAloraState()]) {
      const params = toParams(state);
      const targets = [
        { kind: 'motif' as const, id: state.fabricMotifs[0].id },
        { kind: 'roll' as const, id: state.fabricRolls[0].id },
        { kind: 'fg_batch' as const, id: state.fgBatches[0].id },
        { kind: 'aksesoris' as const, id: state.inventoryItems[0].id },
        { kind: 'model' as const, id: state.models[0].id },
      ];
      for (const target of targets) {
        const detail = resolveWarehouseTraceDetail(target, params);
        expect(detail, `${target.kind}:${target.id}`).not.toBeNull();
        expect(detail!.kind).toBe(target.kind);
        expect(detail!.warehouseSummary).toBeUndefined();
        for (let i = 1; i < detail!.timeline.length; i += 1) {
          expect(detail!.timeline[i - 1].atMs).toBeGreaterThanOrEqual(detail!.timeline[i].atMs);
        }
        for (const ev of detail!.timeline) {
          expect(ev.dateTimeWib).toContain('WIB');
          expect(`${ev.title} ${ev.detail ?? ''} ${ev.location ?? ''}`).not.toMatch(/karantina/i);
        }
        expect(`${detail!.statusLabel} ${detail!.subtitle}`).not.toMatch(/karantina/i);
      }
    }
    expect(resolveWarehouseTraceDetail({ kind: 'roll', id: 'missing' }, toParams(createInitialAloraState()))).toBeNull();
  });

  it('2. renders rollHistory translations AND timestamp fallback with SJ Retur & transfers + previousSpks', () => {
    const kaya = createRichDemoAloraState();
    const seedRoll = kaya.fabricRolls.find((r) => !(r.rollHistory?.length) && r.sjReturId && r.status === 'karantina_retur')!;
    const transfer: WarehouseTransferRecord = {
      id: 'trf-1', sjNumber: 'SJ-TRF-901',
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID,
      assetKind: 'fabric_roll', mode: 'two_step', status: 'received',
      items: [{ kind: 'fabric_roll', refId: seedRoll.id, code: seedRoll.qrCode, label: seedRoll.qrCode, qty: 100, unit: 'yd' }],
      createdBy: 'Admin Gudang', createdAt: '2026-12-01T08:00:00+07:00',
      receivedBy: 'Gudang Sambong', receivedAt: '2026-12-02T09:00:00+07:00',
    };
    const fallbackDetail = resolveWarehouseTraceDetail(
      { kind: 'roll', id: seedRoll.id },
      toParams(kaya, { warehouseTransfers: [transfer], includeWarehouseMeta: true }),
    );
    expect(fallbackDetail?.kind).toBe('roll');
    if (fallbackDetail?.kind === 'roll') {
      expect(fallbackDetail.timelineHasFallback).toBe(true);
      expect(fallbackDetail.timeline.some((e) => e.title.includes('Diterima dari supplier'))).toBe(true);
      expect(fallbackDetail.timeline.some((e) => e.title.includes('SJ-TRF-901'))).toBe(true);
      expect(fallbackDetail.sjReturNumber).toBeTruthy();
      expect(fallbackDetail.canPrintQr).toBe(true);
    }

    const [spk1, spk2] = kaya.spks;
    const histRoll: FabricRoll = {
      ...kaya.fabricRolls[0],
      id: 'r-hist-1', qrCode: 'ALR-R-HIST1', status: 'issued_to_cutting',
      spkId: spk2.id, previousSpkIdBeforeReturn: spk1.id, everIssuedSpkIds: [spk1.id, spk2.id],
      rollHistory: [
        { at: '2026-12-05T08:00:00+07:00', actorName: 'Budi', action: 'grn', receivingLocation: 'AREA-TERIMA' },
        { at: '2026-12-06T09:30:00+07:00', actorName: 'Siti', action: 'scan_out_spk', spkId: spk2.id, spkCode: spk2.spkCode },
        { at: '2026-12-07T11:15:00+07:00', actorName: 'Andi', action: 'gelar_defective', spkCode: spk2.spkCode, yardRemoved: 12, reason: 'Belang di karantina retur', removedValueRp: 1_250_000 },
      ],
    };
    const histDetail = resolveWarehouseTraceDetail(
      { kind: 'roll', id: 'r-hist-1' },
      toParams(kaya, { fabricRolls: [histRoll, ...kaya.fabricRolls] }),
    );
    expect(histDetail?.kind).toBe('roll');
    if (histDetail?.kind === 'roll') {
      expect(histDetail.timelineHasFallback).toBe(false);
      expect(histDetail.timeline.map((e) => e.title)).not.toContain('gelar_defective');
      expect(histDetail.timeline[0].title).toContain('retur cacat');
      expect(histDetail.timeline[0].detail).toContain('Rak Retur');
      expect(histDetail.timeline[0].detail).not.toMatch(/karantina/i);
      expect(histDetail.spk?.spkCode).toBe(spk2.spkCode);
      expect(histDetail.previousSpks.map((p) => p.spkId)).toEqual([spk1.id]);
    }
  });

  it('3. strictly strips all financial figures & Rp text when includeFinancials is false and exposes them when true', () => {
    const kaya = createRichDemoAloraState();
    const secretSj: SuratJalanRetur = {
      id: 'sj-sec', sjNumber: 'SJ-RET-SEC', supplierName: 'PT Rahasia',
      status: 'selesai_retur', settlementType: 'refund', settlementAmountRp: 1_250_000,
      rollIds: ['r-sec'], notes: 'Refund Rp 32.000 per yard',
      shippedAt: '2026-12-10T09:00:00+07:00', settledAt: '2026-12-12T10:00:00+07:00',
      createdAt: '2026-12-09T08:00:00+07:00',
    };
    const secretRoll: FabricRoll = {
      ...kaya.fabricRolls[0],
      id: 'r-sec', qrCode: 'ALR-R-SEC', sjReturId: 'sj-sec', status: 'selesai_retur',
      pricePerYardRp: 32_000, priceStatus: 'confirmed', priceCorrectionNote: 'Rp 32.000',
      defectReason: 'Noda oli Rp 32.000',
      rollHistory: [{
        at: '2026-12-08T10:00:00+07:00', actorName: 'QC', action: 'gelar_defective',
        reason: 'Cacat Rp 32.000', yardRemoved: 50, removedValueRp: 1_250_000,
      }],
    };
    const secretAcc: InventoryItem = {
      ...kaya.inventoryItems[0],
      id: 'acc-sec', skuCode: 'ACC-SEC', unitPriceRp: 15_000,
    };
    const secretTx: InventoryTransaction = {
      id: 'tx-sec', itemId: 'acc-sec', txType: 'in', allocationTarget: 'umum',
      qty: 10, unitPriceRp: 15_000, notes: 'Beli Rp 15.000/pcs', createdAt: '2026-12-10T08:00:00+07:00',
    };
    const baseOverrides: Partial<ResolveWarehouseTraceParams> = {
      fabricRolls: [secretRoll, ...kaya.fabricRolls],
      suratJalanReturs: [secretSj],
      inventoryItems: [secretAcc],
      inventoryTransactions: [secretTx],
    };

    const hiddenRoll = resolveWarehouseTraceDetail({ kind: 'roll', id: 'r-sec' }, toParams(kaya, baseOverrides))!;
    const hiddenAcc = resolveWarehouseTraceDetail({ kind: 'aksesoris', id: 'acc-sec' }, toParams(kaya, baseOverrides))!;
    const hiddenModel = resolveWarehouseTraceDetail({ kind: 'model', id: kaya.models[0].id }, toParams(kaya, baseOverrides))!;
    for (const detail of [hiddenRoll, hiddenAcc, hiddenModel]) {
      const json = JSON.stringify(detail);
      for (const forbidden of ['1250000', '1.250.000', '32000', '32.000', '15000', '15.000', 'pricePerYardRp', 'unitPriceRp', 'removedValueRp', 'settlementAmountRp', 'priceCorrectionNote', 'sewingRateRp', 'cmtRateRp', 'sellingPriceEstimateRp']) {
        expect(json).not.toContain(forbidden);
      }
      expect(json).not.toMatch(/\bRp\b|Rp[\s\u00a0.]?\d/);
    }

    const revealedRoll = resolveWarehouseTraceDetail({ kind: 'roll', id: 'r-sec' }, toParams(kaya, { ...baseOverrides, includeFinancials: true }))!;
    const revealedAcc = resolveWarehouseTraceDetail({ kind: 'aksesoris', id: 'acc-sec' }, toParams(kaya, { ...baseOverrides, includeFinancials: true }))!;
    expect(revealedRoll.kind === 'roll' && revealedRoll.pricePerYardRp).toBe(32_000);
    expect(revealedRoll.kind === 'roll' && revealedRoll.priceLabel).toMatch(/Rp/);
    expect(revealedRoll.timeline.some((e) => e.removedValueLabel?.includes('1.250.000'))).toBe(true);
    expect(revealedRoll.timeline.some((e) => e.detail?.includes('1.250.000'))).toBe(true);
    expect(revealedAcc.kind === 'aksesoris' && revealedAcc.unitPriceRp).toBe(15_000);
    expect(revealedAcc.kind === 'aksesoris' && revealedAcc.priceLabel).toMatch(/Rp/);
  });

  it('4. resolves FG per_pcs units, origin rolls, suppliers, SPK accessories, All Size, and Model/Motif drill-downs', () => {
    const kaya = createRichDemoAloraState();
    const perPcsBatch = kaya.fgBatches.find((b) => b.trackingMode === 'per_pcs')!;
    const unit = kaya.fgUnits.find((u) => u.batchId === perPcsBatch.id)!;
    const acc = kaya.inventoryItems[0];
    const spkTxs: InventoryTransaction[] = [
      { id: 't1', itemId: acc.id, txType: 'out', allocationTarget: 'spk', spkId: perPcsBatch.spkId, qty: 12, unitPriceRp: 9_000, createdAt: '2026-12-01T08:00:00+07:00' },
      { id: 't2', itemId: acc.id, txType: 'return_from_spk', allocationTarget: 'spk', spkId: perPcsBatch.spkId, qty: 2, unitPriceRp: 9_000, createdAt: '2026-12-02T08:00:00+07:00' },
    ];
    const fgDetail = resolveWarehouseTraceDetail(
      { kind: 'fg_batch', id: perPcsBatch.id, highlightUnitQr: unit.unitQr },
      toParams(kaya, { inventoryTransactions: spkTxs }),
    )!;
    expect(fgDetail.kind).toBe('fg_batch');
    if (fgDetail.kind === 'fg_batch') {
      expect(fgDetail.units.length).toBeGreaterThan(0);
      expect(fgDetail.units.filter((u) => u.isHighlighted).map((u) => u.unitQr)).toEqual([unit.unitQr]);
      expect(fgDetail.originRolls.length).toBeGreaterThan(0);
      expect(fgDetail.originRolls[0].isMatchingMotif).toBe(true);
      expect(fgDetail.suppliers.length).toBeGreaterThan(0);
      expect(fgDetail.spkAccessories).toEqual([expect.objectContaining({ itemId: acc.id, netQty: 10, target: { kind: 'aksesoris', id: acc.id } })]);
      expect(JSON.stringify(fgDetail)).not.toMatch(/\bRp\b/);
    }

    const allBatch = kaya.fgBatches.find((b) => b.sizeLabel === 'ALL')!;
    const allDetail = resolveWarehouseTraceDetail({ kind: 'fg_batch', id: allBatch.id }, toParams(kaya))!;
    expect(allDetail.kind === 'fg_batch' && allDetail.sizeLabel).toBe('All Size');
    expect(allDetail.subtitle).toContain('All Size');
    expect(allDetail.subtitle).not.toContain('Size ALL');

    const motifDetail = resolveWarehouseTraceDetail({ kind: 'motif', id: kaya.fabricMotifs[0].id }, toParams(kaya))!;
    expect(motifDetail.kind).toBe('motif');
    if (motifDetail.kind === 'motif') {
      const firstArchIdx = motifDetail.rolls.findIndex((r) => r.isArchived);
      if (firstArchIdx !== -1) {
        expect(motifDetail.rolls.slice(firstArchIdx).every((r) => r.isArchived)).toBe(true);
      }
      expect(motifDetail.rolls.every((r) => r.target.kind === 'roll')).toBe(true);
    }

    const modelDetail = resolveWarehouseTraceDetail({ kind: 'model', id: kaya.models[0].id }, toParams(kaya))!;
    expect(modelDetail.kind).toBe('model');
    if (modelDetail.kind === 'model') {
      expect(modelDetail.aging.agingHighlighted).toBe(false);
      expect(modelDetail.aging.agingTier).toBe('normal');
      expect(modelDetail.linkedMotifs.length).toBeGreaterThan(0);
      expect(modelDetail.linkedSpks.every((s) => s.status !== 'cancelled')).toBe(true);
    }
  });

  it('5. resolves QR targets (unit highlight, archived roll, depleted FG, unknown) and enforces allowedWarehouseIds', () => {
    const kaya = createRichDemoAloraState();
    const unit = kaya.fgUnits[0];
    const archivedRoll = kaya.fabricRolls.find((r) => r.status === 'consumed_in_spk')!;
    const depletedBatch: FinishedGoodsBatch = {
      ...kaya.fgBatches[0], id: 'fg-dep', batchQr: 'ALR-B-DEP99', status: 'depleted', inStockPcs: 0, shippedPcs: 20,
    };
    const smbRoll: FabricRoll = {
      ...kaya.fabricRolls[0], id: 'r-smb', qrCode: 'ALR-R-SMB99', status: 'in_stock', warehouseId: SECONDARY_WAREHOUSE_ID,
    };
    const params = toParams(kaya, {
      fabricRolls: [...kaya.fabricRolls, smbRoll],
      fgBatches: [...kaya.fgBatches, depletedBatch],
      includeWarehouseMeta: true,
      allowedWarehouseIds: [DEFAULT_WAREHOUSE_ID],
    });

    expect(resolveQrToTraceTarget(unit.unitQr, params)).toEqual({
      kind: 'fg_batch', id: unit.batchId, highlightUnitQr: unit.unitQr,
    });
    expect(resolveQrToTraceTarget(`roll-${archivedRoll.qrCode.toLowerCase()}`, params)).toEqual({
      kind: 'roll', id: archivedRoll.id,
    });
    expect(resolveQrToTraceTarget(depletedBatch.batchQr, params)).toEqual({
      kind: 'fg_batch', id: 'fg-dep',
    });
    expect(resolveQrToTraceTarget('ALR-R-UNKNOWN', params)).toBeNull();
    expect(resolveQrToTraceTarget(smbRoll.qrCode, params)).toBeNull();
    expect(resolveWarehouseTraceDetail({ kind: 'roll', id: 'r-smb' }, params)).toBeNull();

    // Motif drill-down excludes SMB roll for BP-only user
    const motifBp = resolveWarehouseTraceDetail({ kind: 'motif', id: smbRoll.motifId }, params)!;
    expect(motifBp.kind === 'motif' && motifBp.rolls.some((r) => r.rollId === 'r-smb')).toBe(false);

    // When SMB is allowed, SMB roll is visible
    const smbParams = { ...params, allowedWarehouseIds: [SECONDARY_WAREHOUSE_ID] };
    expect(resolveQrToTraceTarget(smbRoll.qrCode, smbParams)).toEqual({ kind: 'roll', id: 'r-smb' });
  });
});
