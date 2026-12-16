import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { SuratJalanTransferPrintModal } from '../../components/warehouse/SuratJalanTransferPrintModal';
import { createRichDemoAloraState as _rawRich } from '../../data/seedIndex';
const createRichDemoAloraState = () => { const s = _rawRich(); return { ...s, companySettings: { ...s.companySettings, enableMultiWarehouse: true } } as typeof s; };
import { computeAksesorisScopedMetrics } from '../../features/aksesoris/aksesorisWarehouseKpi';
import { resolveGlobalQrEntity } from '../../features/auth/globalQrLookupHelper';
import { computeGudangJadiScopedSummary } from '../../features/gudang-jadi/gudangJadiScopeHelpers';
import { computeGudangKainScopedStats } from '../../features/gudang-kain/gudangKainScopeHelpers';
import { assertZeroConservationDrift } from '../../services/demoLedgerSync';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import { applyCreateSuratJalanRetur, applyReceiveFabricRolls, applyScanInFabricRolls } from '../../store/fabricActions';
import { applyScanInFgBatchOrUnits } from '../../store/fgActions';
import { applyInventoryTransaction, computeMinStockAlerts } from '../../store/inventoryActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import { applyCreateMultiMotifSpk } from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { applyCreateUserAccount } from '../../store/userManagementActions';
import { getCachedFactoryValuation } from '../../store/valuationMemoCache';
import { applyCreateWarehouseTransfer, applyReceiveWarehouseTransfer } from '../../store/warehouseActions';
import {
  DEFAULT_WAREHOUSE_ID,
  SECONDARY_WAREHOUSE_ID,
  type UserProfile,
  type UserRole,
  type WarehouseTransferRecord,
} from '../../types';
import {
  A4_PORTRAIT_H,
  A4_PORTRAIT_W,
  buildA4DocumentPdf,
  buildA4PdfFileFromSpec,
  shareA4PdfWithGesture,
} from '../../utils/a4PdfDocumentBuilder';
import { buildWholeSystemFlowGuidePdfBytes } from '../../utils/flowGuidePdfBuilder';
import { A4_LANDSCAPE_H, A4_LANDSCAPE_W } from '../../utils/pdfVectorDocumentWriter';
import {
  canActorAccessWarehouse,
  filterWarehousesForActor,
  isWarehouseUnrestrictedActor,
  resolveActorAllowedWarehouseIds,
  validateActorWarehouseAccess,
} from '../warehouseAccessGuards';
import { computeWarehouseAssetBreakdown } from '../warehouseValuationSummary';

const origWindow = (globalThis as { window?: unknown }).window;
const origNavigator = globalThis.navigator;
const origDocument = (globalThis as { document?: unknown }).document;
const origUrl = globalThis.URL;

afterEach(() => {
  if (origWindow === undefined) delete (globalThis as { window?: unknown }).window;
  else Object.defineProperty(globalThis, 'window', { configurable: true, value: origWindow });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: origNavigator });
  if (origDocument === undefined) delete (globalThis as { document?: unknown }).document;
  else Object.defineProperty(globalThis, 'document', { configurable: true, value: origDocument });
  Object.defineProperty(globalThis, 'URL', { configurable: true, value: origUrl });
});

function makeUser(
  state: AloraDataset,
  role: UserRole,
  assignedWarehouseIds?: string[],
  defaultWarehouseId?: string,
  extraCapabilities?: UserRole[],
): UserProfile {
  const base = state.users.find((u) => u.role === role)!;
  return { ...base, assignedWarehouseIds, defaultWarehouseId, ...(extraCapabilities ? { extraCapabilities } : {}) };
}

function verifyPdfStructure(bytes: Uint8Array, expectedW: number, expectedH: number, minPages: number): string {
  const text = new TextDecoder('latin1').decode(bytes);
  expect(text.startsWith('%PDF-1.4\n')).toBe(true);
  expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  expect(text).toContain(`/MediaBox [0 0 ${Number(expectedW.toFixed(2))} ${Number(expectedH.toFixed(2))}]`);

  const countMatch = /\/Type \/Pages \/Kids \[[^\]]+\] \/Count (\d+)/.exec(text);
  expect(countMatch).not.toBeNull();
  const pageCount = Number(countMatch?.[1] ?? '0');
  expect(pageCount).toBeGreaterThanOrEqual(minPages);
  expect((text.match(/\/Type \/Page\b/g) ?? []).length).toBe(pageCount);

  const startXrefMatch = /startxref\n(\d+)\n%%EOF\s*$/.exec(text);
  expect(startXrefMatch).not.toBeNull();
  const xrefOffset = Number(startXrefMatch![1]);
  expect(text.slice(xrefOffset, xrefOffset + 4)).toBe('xref');

  const lines = text.slice(xrefOffset, startXrefMatch!.index).split('\n');
  const totalEntries = Number((/^0 (\d+)$/.exec(lines[1] ?? '') ?? [])[1] ?? '0');
  expect(totalEntries).toBeGreaterThan(4);
  for (let id = 1; id < totalEntries; id += 1) {
    const entry = lines[2 + id];
    expect(entry).toMatch(/^\d{10} 00000 n $/);
    const objOffset = Number(entry.slice(0, 10));
    expect(text.slice(objOffset, objOffset + `${id} 0 obj`.length)).toBe(`${id} 0 obj`);
  }
  return text;
}

describe('S2 Challenger Adversarial Probes (F-11..F-16)', () => {
  it('F-13 probe 1: extraCapabilities:["owner"] + assignedWarehouseIds stays unrestricted; ghost/deactivated fails closed', () => {
    const base = createRichDemoAloraState();
    const extraOwner = makeUser(base, 'admin_gudang', [SECONDARY_WAREHOUSE_ID], SECONDARY_WAREHOUSE_ID, ['owner']);
    expect(isWarehouseUnrestrictedActor(extraOwner)).toBe(true);
    expect(resolveActorAllowedWarehouseIds(extraOwner, base.warehouses)).toBeNull();
    expect(filterWarehousesForActor(extraOwner, base.warehouses).map((w) => w.id)).toEqual(
      base.warehouses.filter((w) => w.isActive).map((w) => w.id),
    );
    expect(canActorAccessWarehouse(extraOwner, DEFAULT_WAREHOUSE_ID, base.warehouses)).toBe(true);
    expect(applyReceiveFabricRolls(base, extraOwner, {
      fabricTypeId: base.fabricTypes[0].id, motifName: 'Probe Owner Cap', colorVariant: 'Navy',
      supplierName: 'Sup', rackLocation: 'A1', warehouseId: DEFAULT_WAREHOUSE_ID, rollCount: 1, yardPerRoll: 40, pricePerYardRp: 30000,
    }).ok).toBe(true);

    const ghostUser = makeUser(base, 'admin_gudang', ['wh-nonexistent'], 'wh-nonexistent');
    expect(resolveActorAllowedWarehouseIds(ghostUser, base.warehouses)).toEqual([]);
    expect(filterWarehousesForActor(ghostUser, base.warehouses)).toEqual([]);
    expect(canActorAccessWarehouse(ghostUser, DEFAULT_WAREHOUSE_ID, base.warehouses)).toBe(false);
    expect(canActorAccessWarehouse(ghostUser, SECONDARY_WAREHOUSE_ID, base.warehouses)).toBe(false);
    expect(canActorAccessWarehouse(ghostUser, undefined, base.warehouses)).toBe(false);
    expect(validateActorWarehouseAccess(ghostUser, DEFAULT_WAREHOUSE_ID, base.warehouses).ok).toBe(false);
    expect(canActorAccessWarehouse(makeUser(base, 'admin_gudang', [SECONDARY_WAREHOUSE_ID]), undefined, base.warehouses)).toBe(false);

    const deactivatedWarehouses = base.warehouses.map((w) => (w.id === SECONDARY_WAREHOUSE_ID ? { ...w, isActive: false } : w));
    const deactivatedWhUser = makeUser(base, 'admin_inventory', [SECONDARY_WAREHOUSE_ID], SECONDARY_WAREHOUSE_ID);
    expect(resolveActorAllowedWarehouseIds(deactivatedWhUser, deactivatedWarehouses)).toEqual([]);
    expect(filterWarehousesForActor(deactivatedWhUser, deactivatedWarehouses)).toEqual([]);
    expect(canActorAccessWarehouse(deactivatedWhUser, DEFAULT_WAREHOUSE_ID, deactivatedWarehouses)).toBe(false);
    expect(applyInventoryTransaction(
      { ...base, warehouses: deactivatedWarehouses },
      deactivatedWhUser,
      { itemId: base.inventoryItems[0].id, txType: 'in', qty: 1, warehouseId: DEFAULT_WAREHOUSE_ID },
    ).ok).toBe(false);
    expect(applyCreateMultiMotifSpk(
      base,
      makeUser(base, 'koordinator_produksi', ['wh-nonexistent']),
      { modelId: base.models[0].id, motifs: [{ motifId: base.fabricMotifs[0].id, targetRolls: 1 }] },
    ).ok).toBe(false);
  });

  it('F-13 probe 2: restricted Sambong user blocked from instant cross-WH transfer and wh-pusat floor mutations; clamp + clear works', () => {
    const base = createRichDemoAloraState();
    const state: AloraDataset = {
      ...base,
      warehouses: base.warehouses.map((w) => (w.id === SECONDARY_WAREHOUSE_ID ? { ...w, supportsProductionFloor: true } : w)),
    };
    const owner = makeUser(state, 'owner');
    const sambongGudang = makeUser(state, 'admin_gudang', [SECONDARY_WAREHOUSE_ID], SECONDARY_WAREHOUSE_ID);
    const sambongProduksi = makeUser(state, 'admin_produksi', [SECONDARY_WAREHOUSE_ID], SECONDARY_WAREHOUSE_ID);

    const grnSmb = applyReceiveFabricRolls(state, sambongGudang, {
      fabricTypeId: state.fabricTypes[0].id, motifName: 'Kain Sambong Probe', colorVariant: 'Hitam',
      supplierName: 'Sup SMB', rackLocation: 'SMB-1', warehouseId: SECONDARY_WAREHOUSE_ID, rollCount: 1, yardPerRoll: 50, pricePerYardRp: 31000,
    }).data!;
    const smbIn = applyScanInFabricRolls(grnSmb.next, sambongGudang, [grnSmb.rolls[0].qrCode], 'SMB-1', { warehouseId: SECONDARY_WAREHOUSE_ID }).data!.next;

    const instantCrossRes = applyCreateWarehouseTransfer(smbIn, sambongGudang, {
      fromWarehouseId: SECONDARY_WAREHOUSE_ID, toWarehouseId: DEFAULT_WAREHOUSE_ID,
      assetKind: 'fabric_roll', mode: 'instant', rollIds: [grnSmb.rolls[0].id],
    });
    expect(instantCrossRes.ok).toBe(false);
    expect(instantCrossRes.message).toMatch(/ditolak|dibatasi/i);

    const pendingRollPusat = state.fabricRolls.find((r) => r.status === 'pending_scan_in')!;
    const pendingBatchPusat = state.fgBatches.find((b) => b.status === 'pending_scan_in' && b.trackingMode === 'batch')!;
    const quarRollPusat = state.fabricRolls.find((r) => r.status === 'in_stock' && (r.warehouseId ?? DEFAULT_WAREHOUSE_ID) === DEFAULT_WAREHOUSE_ID)!;
    const quarState: AloraDataset = {
      ...state,
      fabricRolls: state.fabricRolls.map((r) => (r.id === quarRollPusat.id ? { ...r, status: 'karantina_retur', sjReturId: undefined } : r)),
    };
    const spkPusat = state.spks.find((s) => s.status !== 'completed' && s.status !== 'cancelled' && (s.warehouseId ?? DEFAULT_WAREHOUSE_ID) === DEFAULT_WAREHOUSE_ID)!;
    const saPusat = state.sewingAssignments.find((s) => s.spkId === spkPusat.id)!;
    const smPusat = state.spkMotifs.find((s) => s.spkId === spkPusat.id)!;

    expect(applyScanInFabricRolls(state, sambongGudang, [pendingRollPusat.qrCode], 'A1', { warehouseId: DEFAULT_WAREHOUSE_ID }).ok).toBe(false);
    expect(applyScanInFgBatchOrUnits(state, sambongGudang, { batchId: pendingBatchPusat.id, scannedQrs: [pendingBatchPusat.batchQr], warehouseId: DEFAULT_WAREHOUSE_ID }).ok).toBe(false);
    expect(applyCreateSuratJalanRetur(quarState, sambongGudang, { supplierName: quarRollPusat.supplierName, rollIds: [quarRollPusat.id] }).ok).toBe(false);
    expect(applyRecordQcInspection(state, sambongProduksi, {
      sewingAssignmentId: saPusat.id, passedGradeAPcs: 1, reworkSeamPcs: 0, reworkPanelPcs: 0,
      permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
    }).ok).toBe(false);
    expect(applyRecordSteamHandover(state, sambongProduksi, {
      spkMotifId: smPusat.id, steamedPcs: 1, trackingMode: 'batch', warehouseId: DEFAULT_WAREHOUSE_ID,
    }).ok).toBe(false);

    const created = applyCreateUserAccount(state, owner, {
      fullName: 'Operator Clamp', identifier: 'clampuser', role: 'admin_gudang', pinCode: '5678',
      assignedWarehouseIds: [SECONDARY_WAREHOUSE_ID], defaultWarehouseId: DEFAULT_WAREHOUSE_ID,
    });
    expect(created.ok).toBe(true);
    expect(created.data!.user.defaultWarehouseId).toBe(SECONDARY_WAREHOUSE_ID);

    const cleared = applyAdminAndPayrollHelpers(created.data!.next, owner, {
      kind: 'update_user', userId: created.data!.user.id, role: 'admin_gudang', extraCapabilities: [],
      isActive: true, assignedWarehouseIds: [], defaultWarehouseId: DEFAULT_WAREHOUSE_ID,
    });
    expect(cleared.ok).toBe(true);
    const restoredUser = cleared.data!.next.users.find((u) => u.id === created.data!.user.id)!;
    expect(isWarehouseUnrestrictedActor(restoredUser)).toBe(true);
    expect(canActorAccessWarehouse(restoredUser, DEFAULT_WAREHOUSE_ID, state.warehouses)).toBe(true);
    expect(applyScanInFabricRolls(cleared.data!.next, restoredUser, [pendingRollPusat.qrCode], 'A1', { warehouseId: DEFAULT_WAREHOUSE_ID }).ok).toBe(true);
  });

  it('F-16 probe: multi-page >60 rows + UTF-8 wrapping + landscape WholeSystemFlowModal PDF valid %PDF-1.4 xref/EOF & sync gesture', async () => {
    const longRows = Array.from({ length: 72 }, (_, idx) => [
      { text: String(idx + 1), align: 'right' as const },
      { text: `SJ-TRF-261216-${String(idx + 1).padStart(3, '0')}` },
      { text: `Katun Poplin — Café Édition • Motif #${idx + 1} → Cabang Sambong (${'Catatan panjang '.repeat(4)})` },
      { text: `${(idx + 1) * 2.5} yd`, align: 'right' as const },
    ]);
    const portraitBytes = buildA4DocumentPdf({
      companyName: 'Alora Garment Tasikmalaya', address: 'Jl. Bojong Parang No. 88 — Tasikmalaya', phone: '0265-771234',
      documentTitle: 'REKAP TRANSFER MULTI-HALAMAN', documentCode: 'SJ-TRF-261216-001',
      subtitle: 'Pengiriman Gudang Pusat -> Gudang Sambong • Status: Transit', printedAtLabel: '16/12/2026 15:30',
      signatures: [{ roleTitle: 'Pengirim' }, { roleTitle: 'Penerima' }],
      blocks: [
        { kind: 'paragraph', boxed: true, text: 'Catatan operasional: Seluruh gulungan kain — termasuk edisi spesial é/ü & simbol • → ← — diperiksa ketat sebelum muat.' },
        { kind: 'table', headers: ['No', 'Kode Dokumen', 'Keterangan & Catatan Panjang', 'Kuantitas'], rows: longRows, rightAlignCols: [0, 3] },
      ],
    });
    const portraitText = verifyPdfStructure(portraitBytes, A4_PORTRAIT_W, A4_PORTRAIT_H, 2);
    expect(portraitText).toContain('Halaman 1 /');
    expect(portraitText).toContain('Cafe Edition');

    verifyPdfStructure(buildWholeSystemFlowGuidePdfBytes(), A4_LANDSCAPE_W, A4_LANDSCAPE_H, 5);

    const file = buildA4PdfFileFromSpec({
      companyName: 'Alora Garment', documentTitle: 'Uji Gesture', printedAtLabel: '16/12/2026 15:30',
      blocks: [{ kind: 'paragraph', text: 'Uji sinkron' }],
    }, 'uji-gesture')!;

    let shareCalledSync = false;
    let resolveShare!: () => void;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        canShare: () => true,
        share: () => { shareCalledSync = true; return new Promise<void>((res) => { resolveShare = res; }); },
      },
    });
    const pendingShare = shareA4PdfWithGesture(file, 'Uji Sync');
    expect(shareCalledSync).toBe(true);
    resolveShare();
    expect(await pendingShare).toBe('shared');

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { canShare: () => true, share: async () => { throw new DOMException('User cancelled', 'AbortError'); } },
    });
    expect(await shareA4PdfWithGesture(file, 'Uji Abort')).toBe('cancelled');

    let clicked = false;
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { canShare: () => false, share: async () => undefined } });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { createElement: () => ({ href: '', download: '', rel: '', click: () => { clicked = true; }, remove: () => undefined }), body: { appendChild: () => undefined } },
    });
    Object.defineProperty(globalThis, 'URL', { configurable: true, value: { createObjectURL: () => 'blob:mock-a4', revokeObjectURL: () => undefined } });
    expect(await shareA4PdfWithGesture(file, 'Uji Fallback')).toBe('downloaded');
    expect(clicked).toBe(true);
  });

  it('F-14 & F-15 probe: SJ-TRF 17/19-char, whitespace/lowercase, in_transit per_pcs polybag, multi-WH scope totals + Rp 0 & 12 unitQrs', () => {
    const base = createRichDemoAloraState();
    const owner = makeUser(base, 'owner', undefined, undefined, ['admin_gudang', 'admin_inventory']);
    const trf17Code = 'SJ-TRF-261216-001';
    const trf19Code = 'SJ-TRF-261216-00001';

    const perPcsBatch = base.fgBatches.find((b) => b.trackingMode === 'per_pcs' && b.status === 'in_stock' && b.inStockPcs >= 2)!;
    const batchUnits = base.fgUnits.filter((u) => u.batchId === perPcsBatch.id && u.status === 'in_stock');
    const trfRes = applyCreateWarehouseTransfer(base, owner, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fg_batch',
      mode: 'two_step', fgBatchId: perPcsBatch.id, fgQtyPcs: 2, fgUnitQrs: [batchUnits[0].unitQr, batchUnits[1].unitQr],
    });
    expect(trfRes.ok).toBe(true);
    const transitState = trfRes.data!.next;

    const lookupState: AloraDataset = {
      ...transitState,
      warehouseTransfers: [
        { ...trfRes.data!.transfer, sjNumber: trf17Code },
        { ...trfRes.data!.transfer, id: 'wtrf-19char', sjNumber: trf19Code },
      ],
    };
    const queryQr = (rawCode: string) => resolveGlobalQrEntity({
      rawCode, currentUser: owner, warehouses: lookupState.warehouses, warehouseTransfers: lookupState.warehouseTransfers,
      fabricRolls: lookupState.fabricRolls, fabricMotifs: lookupState.fabricMotifs, fgBatches: lookupState.fgBatches,
      fgUnits: lookupState.fgUnits, spks: lookupState.spks, spkMotifs: lookupState.spkMotifs,
      models: lookupState.models, inventoryItems: lookupState.inventoryItems,
    });

    expect(queryQr(`  ${trf17Code.toLowerCase()}  `)?.code).toBe(trf17Code);
    expect(queryQr(trf17Code)?.statusLabel).toBe('Dalam Perjalanan');
    expect(queryQr(trf19Code)?.code).toBe(trf19Code);

    const transitUnitHit = queryQr(`  ${batchUnits[0].unitQr.toLowerCase()} `);
    expect(transitUnitHit?.statusLabel).toContain('Transit Antar Gudang');
    expect(transitUnitHit?.statusLabel).not.toContain('Siap Jual');
    expect(queryQr('TIDAK-ADA-999')).toBeNull();

    expect(applyReceiveWarehouseTransfer(transitState, owner, { transferId: trfRes.data!.transfer.id, scannedQr: 'WRONG-QR' }).ok).toBe(false);
    const recvFg = applyReceiveWarehouseTransfer(transitState, owner, {
      transferId: trfRes.data!.transfer.id,
      scannedQr: `  ${batchUnits[0].unitQr.toLowerCase()}  `,
    }).data!.next;
    const rollPusat = recvFg.fabricRolls.find((r) => r.status === 'in_stock' && (r.warehouseId ?? DEFAULT_WAREHOUSE_ID) === DEFAULT_WAREHOUSE_ID)!;
    const trfRoll = applyCreateWarehouseTransfer(recvFg, owner, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID,
      assetKind: 'fabric_roll', mode: 'instant', rollIds: [rollPusat.id],
    }).data!.next;
    const afterAllTrf = applyCreateWarehouseTransfer(trfRoll, owner, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID,
      assetKind: 'accessory', mode: 'two_step', inventoryItemId: trfRoll.inventoryItems[0].id, accessoryQty: 2.5,
    }).data!.next;

    expect(assertZeroConservationDrift(afterAllTrf).ok).toBe(true);
    const valReport = getCachedFactoryValuation(afterAllTrf);
    expect(computeWarehouseAssetBreakdown(afterAllTrf, valReport).reconciliationDriftRp).toBe(0);

    const fgSummary = (selectedWarehouseId: string) => computeGudangJadiScopedSummary({
      warehouses: afterAllTrf.warehouses, fgBatches: afterAllTrf.fgBatches, fgUnits: afterAllTrf.fgUnits,
      outboundLogs: afterAllTrf.outboundLogs, customerReturns: afterAllTrf.customerReturns, selectedWarehouseId, valuationReport: valReport,
    });
    expect(Math.abs(fgSummary(DEFAULT_WAREHOUSE_ID).scopedFgAssetRp + fgSummary(SECONDARY_WAREHOUSE_ID).scopedFgAssetRp - fgSummary('ALL').scopedFgAssetRp)).toBeLessThanOrEqual(2);

    const alerts = computeMinStockAlerts(afterAllTrf);
    const kainSummary = (selectedWarehouseId: string) => computeGudangKainScopedStats({
      warehouses: afterAllTrf.warehouses, fabricMotifs: afterAllTrf.fabricMotifs, fabricRolls: afterAllTrf.fabricRolls,
      spks: afterAllTrf.spks, spkMotifs: afterAllTrf.spkMotifs, minStockAlerts: alerts,
      selectedWarehouseId, valuationRawFabricRp: valReport.rawFabricInStockRp,
    });
    expect(kainSummary(DEFAULT_WAREHOUSE_ID).stats.scopedRawFabricRp + kainSummary(SECONDARY_WAREHOUSE_ID).stats.scopedRawFabricRp).toBe(kainSummary('ALL').stats.scopedRawFabricRp);

    const accSummary = (warehouseFilter: string) => computeAksesorisScopedMetrics({
      items: afterAllTrf.inventoryItems, transactions: afterAllTrf.inventoryTransactions,
      warehouses: afterAllTrf.warehouses, warehouseFilter, globalValuationRp: valReport.accessoriesInStockRp,
    });
    const inTransitAccRp = afterAllTrf.inventoryItems.reduce(
      (s, it) => s + Math.min(Math.max(0, it.currentStock), Math.max(0, it.inTransitQty ?? 0)) * it.unitPriceRp, 0,
    );
    expect(accSummary(DEFAULT_WAREHOUSE_ID).valuationRp + accSummary(SECONDARY_WAREHOUSE_ID).valuationRp + inTransitAccRp).toBeCloseTo(accSummary('ALL').valuationRp, 2);

    const twelveUnitQrs = Array.from({ length: 12 }, (_, i) => `ALR-FG-0001-U${String(i + 1).padStart(2, '0')}`);
    const sj12: WarehouseTransferRecord = {
      id: 'wtrf-12', sjNumber: trf19Code, fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID,
      assetKind: 'fg_batch', mode: 'two_step', status: 'in_transit',
      items: [{
        kind: 'fg_batch', refId: 'fgb-12', code: 'ALR-FG-0001', label: 'SPK-12 • Grade A',
        qty: 12, unit: 'pcs', targetRackLocation: 'SMB-FG-1', unitQrs: twelveUnitQrs,
      }],
      createdBy: owner.fullName, createdAt: new Date().toISOString(),
    };
    const printHtml = renderToStaticMarkup(
      React.createElement(
        AloraStoreProvider,
        null,
        React.createElement(SuratJalanTransferPrintModal, { transfer: sj12, warehouses: afterAllTrf.warehouses, onClose: () => undefined }),
      ),
    );
    expect(printHtml).toContain(trf19Code);
    for (const uqr of twelveUnitQrs) expect(printHtml).toContain(uqr);
  });
});
