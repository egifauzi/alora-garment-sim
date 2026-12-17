import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { InventoryTxFormFields } from '../../features/aksesoris/InventoryTxFormFields';
import { FabricScanInPanel } from '../../features/gudang-kain/FabricScanInPanel';
import { FabricScanSpkTab } from '../../features/gudang-kain/FabricScanSpkTab';
import { FabricStockTable } from '../../features/gudang-kain/FabricStockTable';
import {
  buildScanInSelectableItems,
  buildScanOutSelectableItems,
  validateFabricScanOutRoll,
} from '../../features/gudang-kain/fabricUiHelpers';
import { DEFAULT_RETURN_TO_RACK_NOTE, GelarBatchRollCard } from '../../features/produksi-wip/GelarBatchRollCard';
import { GelarBatchScanModal } from '../../features/produksi-wip/GelarBatchScanModal';
import { TabMejaGelarCutting } from '../../features/produksi-wip/TabMejaGelarCutting';
import { applyReceiveFabricRolls, applyScanInFabricRolls, applyScanOutRollsToSpk } from '../../store/fabricActions';
import { applySubmitGelarBatchInspection } from '../../store/gelarDefectActions';
import { applyCreateMultiMotifSpk, applySaveCuttingBreakdown } from '../../store/spkAndSewingActions';
import { applyCancelSpk, applyResumePausedSpk } from '../../store/spkMotifEditActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { ActionResult, FabricRoll, UserProfile, WasteLog } from '../../types';
import { formatSpkPausedDaysBadge } from '../../utils/formatters';
import { calculateFactoryValuation } from '../valuationEngine';

function assertZeroDrift(s: AloraDataset) {
  const rep = calculateFactoryValuation({
    models: s.models, motifs: s.fabricMotifs, rolls: s.fabricRolls, spks: s.spks, spkMotifs: s.spkMotifs,
    qcInspections: s.qcInspections, fgBatches: s.fgBatches, outboundLogs: s.outboundLogs,
    customerReturns: s.customerReturns, inventoryItems: s.inventoryItems,
    inventoryTransactions: s.inventoryTransactions, pieceRateLedger: s.pieceRateLedger, wasteLogs: s.wasteLogs,
  });
  expect(Math.abs(rep.conservationDriftExactRp)).toBeLessThan(1e-9);
  return rep;
}

function renderWithStore(state: AloraDataset, user: UserProfile, node: React.ReactElement): string {
  const store = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(state)],
    ['alora_garment_user_v1', user.id],
  ]);
  const fakeStorage = {
    get length() { return store.size; },
    key: (idx: number) => Array.from(store.keys())[idx] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(),
  };
  Object.defineProperty(globalThis, 'window', { value: { localStorage: fakeStorage }, configurable: true, writable: true });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, node));
}

function setupMultiRollScenario() {
  let state = createInitialAloraState();
  const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
  const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
  const produksi = state.users.find((u) => u.role === 'admin_produksi')!;

  const grn = applyReceiveFabricRolls(state, gudang, {
    fabricTypeId: state.fabricTypes[0].id, motifName: 'Sutra Emboss', colorVariant: 'Emerald',
    supplierName: 'CV Jaya Sandang', rackLocation: 'RAK-E1', rollCount: 6, yardPerRoll: 100, pricePerYardRp: 28_000,
  }).data!;
  state = applyScanInFabricRolls(grn.next, gudang, grn.rolls.map((r) => r.qrCode), 'RAK-E1', {
    entryType: 'supplier_receipt', receivingLocation: 'Gudang Kain',
  }).data!.next;

  const spk1 = applyCreateMultiMotifSpk(state, koord, { modelId: 'mdl-lala', motifs: [{ motifId: grn.motif.id, targetRolls: 4 }] }).data!;
  state = spk1.next;
  const spk2 = applyCreateMultiMotifSpk(state, koord, { modelId: 'mdl-melisa', motifs: [{ motifId: grn.motif.id, targetRolls: 2 }] }).data!;
  state = spk2.next;
  state = applyScanOutRollsToSpk(state, gudang, spk1.spk.id, grn.rolls.slice(0, 4).map((r) => r.qrCode)).data!.next;
  assertZeroDrift(state);
  return { state, koord, gudang, produksi, motif: grn.motif, rolls: grn.rolls, spk1: spk1.spk, spk2: spk2.spk };
}

describe('Package 2 — Two-Stage Gelar Defect Scan, 3 Dispositions, Stage 2 Return & Zero-Leak', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('(4) executes Stage 1 defect + return_to_rack -> Stage 2 Ruang Produksi scan-in with Rp 0 drift', () => {
    let { state, gudang, produksi, rolls, spk1 } = setupMultiRollScenario();

    const batch = applySubmitGelarBatchInspection(state, produksi, {
      spkId: spk1.id,
      items: [
        { rollId: rolls[0].id, disposition: 'defective_return_supplier', defectReason: 'warna pudar', yardReturned: 100 },
        { rollId: rolls[1].id, disposition: 'return_to_rack', returnReason: DEFAULT_RETURN_TO_RACK_NOTE },
      ],
    });
    expect([batch.ok, batch.data?.paused]).toEqual([true, true]);
    state = batch.data!.next;
    assertZeroDrift(state);

    const pausedSpk = state.spks.find((s) => s.id === spk1.id)!;
    expect(pausedSpk.status).toBe('ditunda_kain_cacat');
    expect(pausedSpk.pauseReason).toContain('warna pudar');
    expect(state.fabricRolls.find((r) => r.id === rolls[0].id)).toMatchObject({
      status: 'menunggu_terima_retur', rackLocation: 'RUANG-PRODUKSI', yardReturned: 100, yardUsedInSpk: 0,
    });
    expect(state.fabricRolls.find((r) => r.id === rolls[1].id)).toMatchObject({
      status: 'menunggu_kembali_rak', previousSpkIdBeforeReturn: spk1.id, returnToRackReason: DEFAULT_RETURN_TO_RACK_NOTE,
    });

    // Scan 2: defective roll into BP-RETUR-01 (stock rack rejected)
    expect(
      applyScanInFabricRolls(state, gudang, [rolls[0].qrCode], 'RAK-E2', { entryType: 'return_defective_gelar' }).ok
    ).toBe(false);
    const returIn = applyScanInFabricRolls(state, gudang, [rolls[0].qrCode], 'BP-RETUR-01', {
      entryType: 'return_defective_gelar',
    });
    expect(returIn.ok).toBe(true);
    state = returIn.data!.next;
    assertZeroDrift(state);
    expect(state.fabricRolls.find((r) => r.id === rolls[0].id)).toMatchObject({
      status: 'karantina_retur', rackLocation: 'BP-RETUR-01',
    });

    const stage2 = applyScanInFabricRolls(state, gudang, [rolls[1].qrCode], 'RAK-E2', {
      entryType: 'return_from_gelar', receivingLocation: 'Ruang Produksi',
    });
    expect(stage2.ok).toBe(true);
    state = stage2.data!.next;
    assertZeroDrift(state);

    const returnedRoll = state.fabricRolls.find((r) => r.id === rolls[1].id)!;
    expect(returnedRoll).toMatchObject({ status: 'in_stock', rackLocation: 'RAK-E2', lastReceivingLocation: 'Ruang Produksi' });
    expect(returnedRoll.rollHistory?.some((h) => h.action === 'scan_in_from_gelar' && h.receivingLocation === 'Ruang Produksi')).toBe(true);
  });

  it('(5) enforces 2 dispositions (Q1=A rejects redirect & hold), over-target guard, floor pickup by another SPK & Rp 0 drift', () => {
    let { state, gudang, produksi, rolls, spk1, spk2 } = setupMultiRollScenario();

    // Q1=A rejects redirect_to_spk and hold_on_floor
    expect(
      applySubmitGelarBatchInspection(state, produksi, {
        spkId: spk1.id,
        items: [{ rollId: rolls[2].id, disposition: 'redirect_to_spk', targetSpkId: spk2.id, reason: 'Prioritas kirim' }],
      }).ok
    ).toBe(false);
    expect(
      applySubmitGelarBatchInspection(state, produksi, {
        spkId: spk1.id,
        items: [{ rollId: rolls[3].id, disposition: 'hold_on_floor', holdReason: 'Tunggu pengganti' }],
      }).ok
    ).toBe(false);

    const batch = applySubmitGelarBatchInspection(state, produksi, {
      spkId: spk1.id,
      items: [
        { rollId: rolls[0].id, disposition: 'defective_return_supplier', defectReason: 'bolong' },
        { rollId: rolls[1].id, disposition: 'return_to_rack', returnReason: DEFAULT_RETURN_TO_RACK_NOTE },
      ],
    });
    expect(batch.ok).toBe(true);
    state = batch.data!.next;
    assertZeroDrift(state);

    // Defective roll awaiting pickup cannot be accepted as return_from_gelar in Stage 2
    expect(
      applyScanInFabricRolls(state, gudang, [rolls[0].qrCode], 'RAK-E1', {
        entryType: 'return_from_gelar', receivingLocation: 'Ruang Produksi',
      }).ok
    ).toBe(false);

    // Floor roll pickup (menunggu_kembali_rak) directly into SPK2
    const motifMap = new Map(state.fabricMotifs.map((m) => [m.id, m]));
    const selectableOut = buildScanOutSelectableItems(state.fabricRolls, new Set([rolls[1].motifId]), motifMap);
    expect(selectableOut.some((it) => it.qrCode === rolls[1].qrCode && it.subtitle?.includes('Di Ruang Produksi — Siap Scan Ulang'))).toBe(true);

    // Scanning rolls[4] + rolls[1] meets spk2 target=2, then rolls[5] triggers over-target guard unless confirmed with reason
    state = applyScanOutRollsToSpk(state, gudang, spk2.id, [rolls[4].qrCode, rolls[1].qrCode]).data!.next;
    assertZeroDrift(state);
    expect(applyScanOutRollsToSpk(state, gudang, spk2.id, [rolls[5].qrCode]).ok).toBe(false);
    const overConfirmed = applyScanOutRollsToSpk(state, gudang, spk2.id, [rolls[5].qrCode], {
      allowOverTarget: true, overTargetReason: 'Tambahan cadangan motif',
    });
    expect(overConfirmed.ok).toBe(true);
    state = overConfirmed.data!.next;
    assertZeroDrift(state);
    expect(state.fabricRolls.find((r) => r.id === rolls[1].id)?.spkId).toBe(spk2.id);
  });

  it('(12) handles multiple defects, repeat defect on replacement, auto/manual resume, Ditunda (N hari) & partial-cut guard', () => {
    let { state, koord, gudang, produksi, rolls, spk1 } = setupMultiRollScenario();

    // Multiple defective rolls in one batch
    state = applySubmitGelarBatchInspection(state, produksi, {
      spkId: spk1.id,
      items: [
        { rollId: rolls[0].id, disposition: 'defective_return_supplier', defectReason: 'belang' },
        { rollId: rolls[1].id, disposition: 'defective_return_supplier', defectReason: 'sobek pabrik' },
      ],
    }).data!.next;
    assertZeroDrift(state);
    expect(state.spks.find((s) => s.id === spk1.id)?.status).toBe('ditunda_kain_cacat');
    expect(formatSpkPausedDaysBadge('2026-12-03T08:00:00+07:00', '2026-12-07T09:00:00+07:00')).toBe('Ditunda (4 hari)');

    // Auto-resume when replacement roll[4] is scanned out to paused SPK
    state = applyScanOutRollsToSpk(state, gudang, spk1.id, [rolls[4].qrCode]).data!.next;
    assertZeroDrift(state);
    expect(state.spks.find((s) => s.id === spk1.id)?.status).toBe('cutting');
    expect(state.spks.find((s) => s.id === spk1.id)?.pausedAt).toBeUndefined();

    // Repeat defect on replacement roll[4] pauses SPK again
    state = applySubmitGelarBatchInspection(state, produksi, {
      spkId: spk1.id,
      items: [{ rollId: rolls[4].id, disposition: 'defective_return_supplier', defectReason: 'noda oli' }],
    }).data!.next;
    assertZeroDrift(state);
    expect(state.spks.find((s) => s.id === spk1.id)?.status).toBe('ditunda_kain_cacat');

    // Manual resume by Koordinator Produksi
    state = applyResumePausedSpk(state, koord, { spkId: spk1.id, note: 'Lanjut pakai 2 roll sisa' }).data!.next;
    expect(state.spks.find((s) => s.id === spk1.id)?.status).toBe('cutting');

    // Partial-cut guard: after cutting is saved, consumed rolls cannot return to rack
    const sm1 = state.spkMotifs.find((m) => m.spkId === spk1.id)!;
    state = applySaveCuttingBreakdown(state, produksi, {
      spkMotifId: sm1.id, sizeCutBreakdown: { ALL: 35, S: 0, M: 0, L: 0, XL: 0 },
    }).data!;
    assertZeroDrift(state);
    const blockedPartialCut = applySubmitGelarBatchInspection(state, produksi, {
      spkId: spk1.id, items: [{ rollId: rolls[2].id, disposition: 'return_to_rack' }],
    });
    expect(blockedPartialCut.ok).toBe(false);
    expect(blockedPartialCut.message).toContain('sudah dipotong');
    assertZeroDrift(state);
  });

  it('renders Stage 1 modal wording, Stage 2 Ruang Produksi panel, stock history & cancelled SPK filters', () => {
    let { state, koord, gudang, produksi, rolls, spk1, spk2 } = setupMultiRollScenario();
    state = applyCancelSpk(state, koord, { spkId: spk2.id, cancelReason: 'Batal uji' }).data!.next;
    state = applySubmitGelarBatchInspection(state, produksi, {
      spkId: spk1.id,
      items: [
        { rollId: rolls[0].id, disposition: 'defective_return_supplier', defectReason: 'belang' },
        { rollId: rolls[1].id, disposition: 'return_to_rack', returnReason: DEFAULT_RETURN_TO_RACK_NOTE },
      ],
    }).data!.next;

    const pausedSpk1 = state.spks.find((s) => s.id === spk1.id)!;
    const noopOk = (): ActionResult => ({ ok: true, message: 'ok' });

    const cuttingHtml = renderToStaticMarkup(
      React.createElement(TabMejaGelarCutting, {
        canWrite: true, currentUser: produksi,
        spks: [pausedSpk1, state.spks.find((s) => s.id === spk2.id)!],
        spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs,
        fabricRolls: state.fabricRolls, remnantPermakStocks: state.remnantPermakStocks, wasteLogs: state.wasteLogs,
        onFlagDefectiveRoll: (): ActionResult<FabricRoll> => ({ ok: true, message: 'ok' }),
        onSubmitGelarBatchInspection: () => ({ ok: true, message: 'ok', data: { processedCount: 0, paused: false } }),
        onSaveCuttingBreakdown: noopOk, onLogPermakManual: noopOk,
        onLogWasteMajun: (): ActionResult<WasteLog> => ({ ok: true, message: 'ok' }),
        onMarkWasteSold: noopOk, onFeedback: () => undefined,
      })
    );
    expect(cuttingHtml).toContain('Catat Kain Cacat / Kembalikan Roll');
    expect(cuttingHtml).not.toContain('Scan Hasil Gelar (2 Tahap)');
    expect(cuttingHtml).not.toContain('Scan Kain Reject / Cacat');
    expect(cuttingHtml).toContain('Ditunda (Kain Cacat)');
    expect(cuttingHtml).toContain('Ditunda (0 hari)');
    expect(cuttingHtml).toContain('Menunggu Diterima Kembali di Rak');
    expect(cuttingHtml).not.toContain(spk2.spkCode);

    const modalHtml = renderToStaticMarkup(
      React.createElement(GelarBatchScanModal, {
        open: true, canWrite: true, activeSpk: pausedSpk1, spks: state.spks, spkMotifs: state.spkMotifs,
        models: state.models, fabricMotifs: state.fabricMotifs, fabricRolls: state.fabricRolls,
        onSubmitGelarBatchInspection: () => ({ ok: true, message: 'ok', data: { processedCount: 0, paused: false } }),
        onFeedback: () => undefined, onClose: () => undefined,
      })
    );
    expect(modalHtml).not.toContain('>Bagus<');

    const cardHtml = renderToStaticMarkup(
      React.createElement(GelarBatchRollCard, {
        roll: state.fabricRolls.find((r) => r.id === rolls[2].id)!,
        motif: state.fabricMotifs.find((m) => m.id === rolls[2].motifId),
        entry: { rollId: rolls[2].id, disposition: 'defective_return_supplier', reason: 'warna pudar', yardReturned: 100, targetSpkId: '', allowOverTarget: false },
        redirectOptions: [{ value: '', label: '-- Pilih SPK Tujuan --' }],
        onChange: () => undefined, onRemove: () => undefined,
      })
    );
    expect(cardHtml).toContain('Cacat — Retur ke Supplier');
    expect(cardHtml).toContain('Bagus — Kembalikan ke Rak Gudang');
    expect(cardHtml).not.toContain('Alihkan ke SPK Lain');
    expect(cardHtml).not.toContain('Tahan Sementara di Ruang Produksi');
    expect(cardHtml).toContain('warna pudar');
    expect(cardHtml).toContain('noda oli');

    const motifMap = new Map(state.fabricMotifs.map((m) => [m.id, m]));
    const spkMap = new Map(state.spks.map((s) => [s.id, s]));
    const returnRolls = state.fabricRolls.filter((r) => r.status === 'menunggu_kembali_rak');
    const scanInReturnHtml = renderToStaticMarkup(
      React.createElement(FabricScanInPanel, {
        canWrite: true, rackTarget: 'RAK-E1', rackInputRef: { current: null },
        pendingScanInRolls: [], returnFromGelarRolls: returnRolls, entryType: 'return_from_gelar',
        receivingLocation: 'Ruang Produksi', motifMap, spkMap,
        onChangeEntryType: () => undefined, onChangeReceivingLocation: () => undefined,
        onChangeRackTarget: () => undefined, onOpenScanIn: () => undefined,
      })
    );
    expect(scanInReturnHtml).toContain('Terima Kain Baru dari Supplier');
    expect(scanInReturnHtml).toContain('Terima Roll Bagus dari Meja Gelar');
    expect(scanInReturnHtml).toContain('Terima Roll Cacat dari Meja Gelar (Retur)');
    expect(scanInReturnHtml).toContain('id="fabric-scan-in-receiving-loc"');
    expect(scanInReturnHtml).toContain('Ruang Produksi');
    expect(scanInReturnHtml).toContain(DEFAULT_RETURN_TO_RACK_NOTE);

    const rollByQr = new Map(state.fabricRolls.map((r) => [r.qrCode, r]));
    expect(
      validateFabricScanOutRoll({
        qrCode: rolls[1].qrCode, selectedSpk: pausedSpk1, allowedSpkMotifIds: new Set([rolls[1].motifId]),
        rollByQr, motifMap, spks: state.spks, suratJalanReturs: state.suratJalanReturs,
      }).valid
    ).toBe(true);
    expect(buildScanInSelectableItems(returnRolls, motifMap, spkMap, 'return_from_gelar')[0]?.subtitle).toContain(spk1.spkCode);

    const scanTabHtml = renderWithStore(state, gudang, React.createElement(FabricScanSpkTab, { canWrite: true, onNotify: () => undefined }));
    expect(scanTabHtml).toContain('Terima Roll Bagus dari Meja Gelar');
    state = applyScanInFabricRolls(state, gudang, [rolls[1].qrCode], 'RAK-E1', {
      entryType: 'return_from_gelar', receivingLocation: 'Ruang Produksi',
    }).data!.next;
    const stockHtml = renderWithStore(state, gudang, React.createElement(FabricStockTable, { onPrintRolls: () => undefined }));
    expect(stockHtml).toContain('Terima: Ruang Produksi');
    expect(stockHtml).toContain('Riwayat:');

    const invHtml = renderToStaticMarkup(
      React.createElement(InventoryTxFormFields, {
        txType: 'out', item: state.inventoryItems[0], activeSpks: state.spks,
        modelMap: new Map(state.models.map((m) => [m.id, m])), spkMotifs: state.spkMotifs, fabricMotifs: state.fabricMotifs,
        qty: 5, onChangeQty: () => undefined, inUnitPriceInput: '', onChangeInUnitPriceInput: () => undefined,
        allocationTarget: 'spk', onChangeAllocationTarget: () => undefined, spkId: '', onChangeSpkId: () => undefined,
        notes: '', onChangeNotes: () => undefined, opnameDelta: 0,
      })
    );
    expect(invHtml).not.toContain(spk2.spkCode);
  });
});
