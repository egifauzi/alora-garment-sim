import { describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { applyReceiveFabricRolls, applyScanInFabricRolls, applyScanOutRollsToSpk } from '../../store/fabricActions';
import { applySubmitGelarBatchInspection } from '../../store/gelarDefectActions';
import { applyInventoryTransaction, computeMinStockAlerts } from '../../store/inventoryActions';
import {
  applyCreateMultiMotifSpk,
  applyFlagDefectiveRollAtCutting,
  applySaveCuttingBreakdown,
} from '../../store/spkAndSewingActions';
import {
  applyAddMotifToSpk,
  applyCancelSpk,
  applyRemoveMotifFromSpk,
  applyResumePausedSpk,
  applyUpdateSpkMotifTargetRolls,
} from '../../store/spkMotifEditActions';
import type { AloraDataset } from '../../store/storeTypes';
import type { UserRole } from '../../types';
import {
  formatDateTimeSecondsWib,
  formatFabricRollStatus,
  formatSpkPausedDaysBadge,
  getEffectiveAllowedTabs,
} from '../../utils/formatters';
import { buildOperationalInsights } from '../operationalInsights';
import {
  evaluateSpkCancelEligibility,
  evaluateSpkMotifEditLock,
  hasMotifEverScannedOut,
} from '../spkMotifEditGuards';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

function assertZeroDrift(state: AloraDataset) {
  const rep = calculateFactoryValuation({
    models: state.models,
    motifs: state.fabricMotifs,
    rolls: state.fabricRolls,
    spks: state.spks,
    spkMotifs: state.spkMotifs,
    qcInspections: state.qcInspections,
    fgBatches: state.fgBatches,
    outboundLogs: state.outboundLogs,
    customerReturns: state.customerReturns,
    inventoryItems: state.inventoryItems,
    inventoryTransactions: state.inventoryTransactions,
    pieceRateLedger: state.pieceRateLedger,
    wasteLogs: state.wasteLogs,
  });
  expect(Math.abs(rep.conservationDriftExactRp)).toBeLessThan(1e-9);
  return rep;
}

describe('Stage 1 — Packages 1 & 2 Foundation (SPK Motif Locks, Cancel/Pause & Gelar 4 Dispositions)', () => {
  it('keeps Dataset Ringkas and Dataset Demo Kaya 100% untouched with Rp 0 conservation drift', () => {
    const ringkas = createInitialAloraState();
    const repRingkas = assertZeroDrift(ringkas);
    const dispRingkas = getReconciledAssetDisplayBuckets(repRingkas);
    const cutRingkasPcs = ringkas.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0);
    expect(Math.round(dispRingkas.totalFactoryAssetRp)).toBe(19_834_200);
    expect(cutRingkasPcs).toBe(150);

    const kaya = createRichDemoAloraState();
    const repKaya = assertZeroDrift(kaya);
    const dispKaya = getReconciledAssetDisplayBuckets(repKaya);
    const cutKayaPcs = kaya.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0);
    expect(Math.round(dispKaya.totalFactoryAssetRp)).toBe(85_920_819);
    expect(cutKayaPcs).toBe(445);
  });

  it('formats WIB seconds timestamps with colons, paused SPK badge, and new FabricRollStatus labels', () => {
    expect(formatDateTimeSecondsWib('2026-12-07T02:15:09.000Z')).toMatch(/^07 Des 2026, 09:15:09 WIB$/);
    expect(formatDateTimeSecondsWib(undefined)).toBe('-');
    expect(formatSpkPausedDaysBadge('2026-12-04T08:00:00+07:00', '2026-12-07T10:00:00+07:00')).toBe('Ditunda (3 hari)');
    expect(formatSpkPausedDaysBadge(undefined)).toBeNull();
    expect(formatFabricRollStatus('menunggu_kembali_rak')).toBe('Menunggu Diterima Kembali di Rak');
    expect(formatFabricRollStatus('ditahan_meja_gelar')).toBe('Ditahan di Ruang Produksi');
  });

  it('enforces Package 1 SPK motif add/edit/remove locks, target floor message, and cancel eligibility', () => {
    let state = createInitialAloraState();
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
    const invAdmin = state.users.find((u) => u.role === 'admin_inventory')!;

    const grn = applyReceiveFabricRolls(state, gudang, {
      fabricTypeId: state.fabricTypes[0].id, motifName: 'Salur Klasik', colorVariant: 'Biru Laut',
      supplierName: 'CV Priangan', rackLocation: 'RAK-P1', rollCount: 3, yardPerRoll: 100, pricePerYardRp: 24_000,
    }).data!;
    state = applyScanInFabricRolls(grn.next, gudang, grn.rolls.map((r) => r.qrCode), 'RAK-P1').data!.next;

    const spkRes = applyCreateMultiMotifSpk(state, koord, {
      modelId: 'mdl-lala', motifs: [{ motifId: grn.motif.id, targetRolls: 3 }],
    });
    state = spkRes.data!.next;
    const spkId = spkRes.data!.spk.id;
    const sm1 = state.spkMotifs.find((m) => m.spkId === spkId)!;

    expect(evaluateSpkMotifEditLock(state, spkId, sm1.id)).toMatchObject({
      canEditTarget: true, canRemove: false, lockReason: 'Motif terakhir SPK',
    });

    const addRes = applyAddMotifToSpk(state, koord, { spkId, motifId: 'mtf-polka-navy', targetRolls: 2 });
    expect(addRes.ok).toBe(true);
    state = addRes.data!.next;
    const sm2 = addRes.data!.spkMotif;
    expect(evaluateSpkMotifEditLock(state, spkId, sm2.id).canRemove).toBe(true);

    state = applyScanOutRollsToSpk(state, gudang, spkId, [grn.rolls[0].qrCode, grn.rolls[1].qrCode]).data!.next;
    expect(hasMotifEverScannedOut(state.fabricRolls, spkId, sm1.motifId)).toBe(true);
    expect(evaluateSpkMotifEditLock(state, spkId, sm1.id)).toMatchObject({
      canEditTarget: true, canRemove: false, currentlyIssuedRolls: 2, minTargetRolls: 2, lockReason: 'Sudah scan-out: 2 roll',
    });

    const badTarget = applyUpdateSpkMotifTargetRolls(state, koord, { spkId, spkMotifId: sm1.id, targetRolls: 1 });
    expect([badTarget.ok, badTarget.message]).toEqual([
      false,
      'Tidak bisa diturun di bawah 2 karena 2 roll sudah keluar dari gudang',
    ]);
    state = applyUpdateSpkMotifTargetRolls(state, koord, { spkId, spkMotifId: sm1.id, targetRolls: 2 }).data!.next;
    state = applyRemoveMotifFromSpk(state, koord, { spkId, spkMotifId: sm2.id }).data!;
    expect(evaluateSpkCancelEligibility(state, spkId).canCancel).toBe(false);

    const gelar = applySubmitGelarBatchInspection(state, produksi, {
      spkId,
      items: [
        { rollId: grn.rolls[0].id, disposition: 'defective_return_supplier', defectReason: 'Belang parah' },
        { rollId: grn.rolls[1].id, disposition: 'return_to_rack', returnReason: 'Tarik balik ke rak' },
      ],
    });
    expect(gelar.ok).toBe(true);
    state = gelar.data!.next;
    assertZeroDrift(state);
    expect(evaluateSpkCancelEligibility(state, spkId).canCancel).toBe(false);

    state = applyScanInFabricRolls(state, gudang, [grn.rolls[1].qrCode], 'RAK-P1', { entryType: 'return_from_gelar' }).data!.next;
    state = applyAddMotifToSpk(state, koord, { spkId, motifId: 'mtf-polka-navy', targetRolls: 1 }).data!.next;
    expect(evaluateSpkMotifEditLock(state, spkId, sm1.id)).toMatchObject({
      canRemove: false, lockReason: 'Sudah pernah scan-out dari gudang',
    });

    state = applyInventoryTransaction(state, invAdmin, {
      itemId: 'inv-hangtag-alora', txType: 'out', allocationTarget: 'spk', spkId, qty: 10,
    }).data!;
    expect(evaluateSpkCancelEligibility(state, spkId).canCancel).toBe(false);
    state = applyInventoryTransaction(state, invAdmin, {
      itemId: 'inv-hangtag-alora', txType: 'return_from_spk', spkId, qty: 10,
    }).data!;
    expect(evaluateSpkCancelEligibility(state, spkId).canCancel).toBe(true);

    const cancelRes = applyCancelSpk(state, koord, { spkId, cancelReason: 'Kain pengganti kosong dari pabrik' });
    expect(cancelRes.ok).toBe(true);
    state = cancelRes.data!.next;
    expect(state.spks.find((s) => s.id === spkId)?.status).toBe('cancelled');
    assertZeroDrift(state);
    expect(applyScanOutRollsToSpk(state, gudang, spkId, [grn.rolls[2].qrCode]).ok).toBe(false);
  });

  it('enforces Package 2 Gelar 4 dispositions, 2-stage return handshake, redirect guard, cut guard, pause/resume & 0 Rp drift', () => {
    let state = createInitialAloraState();
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;

    const grn = applyReceiveFabricRolls(state, gudang, {
      fabricTypeId: state.fabricTypes[0].id, motifName: 'Bunga Senja', colorVariant: 'Terracotta',
      supplierName: 'PT Sinar Kain', rackLocation: 'RAK-G2', rollCount: 5, yardPerRoll: 120, pricePerYardRp: 25_000,
    }).data!;
    state = applyScanInFabricRolls(grn.next, gudang, grn.rolls.map((r) => r.qrCode), 'RAK-G2').data!.next;

    const spkSrc = applyCreateMultiMotifSpk(state, koord, {
      modelId: 'mdl-melisa', motifs: [{ motifId: grn.motif.id, targetRolls: 4 }],
    }).data!;
    state = spkSrc.next;
    const spkTarget = applyCreateMultiMotifSpk(state, koord, {
      modelId: 'mdl-melisa', motifs: [{ motifId: grn.motif.id, targetRolls: 2 }],
    }).data!;
    state = spkTarget.next;

    state = applyScanOutRollsToSpk(state, gudang, spkSrc.spk.id, grn.rolls.slice(0, 4).map((r) => r.qrCode)).data!.next;
    const batchRes = applySubmitGelarBatchInspection(state, produksi, {
      spkId: spkSrc.spk.id,
      items: [
        { rollId: grn.rolls[0].id, disposition: 'defective_return_supplier', defectReason: 'Bolong tenun' },
        { rollId: grn.rolls[1].id, disposition: 'return_to_rack', returnReason: 'Kembali utuh' },
        { rollId: grn.rolls[2].id, disposition: 'redirect_to_spk', targetSpkId: spkTarget.spk.id, reason: 'Alih SPK urgent' },
        { rollId: grn.rolls[3].id, disposition: 'hold_on_floor', holdReason: 'Tunggu roll pengganti' },
      ],
    });
    expect([batchRes.ok, batchRes.data?.paused]).toEqual([true, true]);
    state = batchRes.data!.next;
    assertZeroDrift(state);
    expect(state.spks.find((s) => s.id === spkSrc.spk.id)?.status).toBe('ditunda_kain_cacat');

    const rolesToSeePaused: UserRole[] = ['koordinator_produksi', 'admin_gudang', 'admin_produksi', 'owner'];
    for (const role of rolesToSeePaused) {
      const viewer = state.users.find((u) => u.role === role)!;
      const cards = buildOperationalInsights({
        viewer, allowedTabs: getEffectiveAllowedTabs(viewer, true), fabricRolls: state.fabricRolls,
        spks: state.spks.filter((s) => s.id === spkSrc.spk.id), spkMotifs: state.spkMotifs, models: state.models,
        sewingAssignments: [], buttoningAssignments: [], qcInspections: [], steamEntries: [], fgBatches: [],
        minStockAlerts: computeMinStockAlerts(state), pieceRateLedger: [], enablePayrollModule: true,
      });
      expect(cards.some((c) => c.id === 'ins-spk-ditunda-cacat' && c.severity === 'warning')).toBe(true);
    }

    expect(applyScanInFabricRolls(state, gudang, [grn.rolls[2].qrCode], 'RAK-G2', { entryType: 'return_from_gelar' }).ok).toBe(false);
    const okScanIn = applyScanInFabricRolls(state, gudang, [grn.rolls[1].qrCode], 'RAK-G2', { entryType: 'return_from_gelar' });
    expect(okScanIn.ok).toBe(true);
    state = okScanIn.data!.next;
    expect(state.fabricRolls.find((r) => r.id === grn.rolls[1].id)).toMatchObject({
      status: 'in_stock', lastReceivingLocation: 'Ruang Produksi', previousSpkIdBeforeReturn: spkSrc.spk.id,
    });
    assertZeroDrift(state);

    state = applyScanOutRollsToSpk(state, gudang, spkSrc.spk.id, [grn.rolls[3].qrCode, grn.rolls[4].qrCode]).data!.next;
    expect(state.spks.find((s) => s.id === spkSrc.spk.id)?.status).toBe('cutting');
    assertZeroDrift(state);

    state = applyFlagDefectiveRollAtCutting(state, produksi, {
      qrCode: grn.rolls[2].qrCode, yardReturned: 120, defectReason: 'Luntur pinggir',
    }).data!.next;
    expect(state.spks.find((s) => s.id === spkTarget.spk.id)?.status).toBe('ditunda_kain_cacat');
    state = applyResumePausedSpk(state, koord, { spkId: spkTarget.spk.id }).data!.next;
    expect(state.spks.find((s) => s.id === spkTarget.spk.id)?.status).toBe('cutting');

    const smSrc = state.spkMotifs.find((m) => m.spkId === spkSrc.spk.id)!;
    state = applySaveCuttingBreakdown(state, produksi, {
      spkMotifId: smSrc.id, sizeCutBreakdown: { ALL: 40, S: 0, M: 0, L: 0, XL: 0 },
    }).data!;
    expect(applySubmitGelarBatchInspection(state, produksi, {
      spkId: spkSrc.spk.id, items: [{ rollId: grn.rolls[4].id, disposition: 'return_to_rack' }],
    }).ok).toBe(false);
    assertZeroDrift(state);
  });
});
