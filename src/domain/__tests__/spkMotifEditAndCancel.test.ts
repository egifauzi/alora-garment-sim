import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { calculateFactoryValuation } from '../valuationEngine';
import { evaluateSpkCancelEligibility, evaluateSpkMotifEditLock } from '../spkMotifEditGuards';
import {
  applyAddMotifToSpk,
  applyCancelSpk,
  applyRemoveMotifFromSpk,
  applyResumePausedSpk,
  applyUpdateSpkMotifTargetRolls,
} from '../../store/spkMotifEditActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { CreateSpkFormCard } from '../../features/spk-koordinator/CreateSpkFormCard';
import { PhysicalModelModal } from '../../features/spk-koordinator/PhysicalModelModal';
import { SpkKoordinatorPage } from '../../features/spk-koordinator/SpkKoordinatorPage';
import {
  SpkMotifEditControls,
  validateSpkMotifTargetInput,
} from '../../features/spk-koordinator/SpkMotifEditControls';
import { SpkMonitoringTable } from '../../features/spk-koordinator/SpkMonitoringTable';
import { buildSpkMonitoringRows } from '../../features/spk-koordinator/spkMetricsHelper';
import {
  clearSpkCreateDraft,
  readSpkCreateDraft,
  resolveInitialSpkCreateState,
  writeSpkCreateDraft,
} from '../../features/spk-koordinator/spkDraftCache';
import { formatSpkPausedDaysBadge } from '../../utils/formatters';
import type { ActionResult, ProductionSpk, SpkMotifItem, UserProfile } from '../../types';

function renderWithStore(dataset: AloraDataset, user: UserProfile, el: React.ReactElement): string {
  const mem = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
  ]);
  const storage = {
    get length() { return mem.size; },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => { mem.clear(); },
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: storage, sessionStorage: storage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, el));
}

function makeFreshPlannedSpk(base: AloraDataset) {
  const now = '2026-12-06T08:00:00+07:00';
  const spk: ProductionSpk = {
    id: 'spk-edit-test',
    spkCode: 'SPK-2612-901',
    modelId: base.models[0].id,
    titikKancing: 5,
    status: 'planned',
    createdBy: 'Koordinator Produksi',
    createdAt: now,
    updatedAt: now,
  };
  const m1: SpkMotifItem = {
    id: 'spkm-edit-1',
    spkId: spk.id,
    motifId: base.fabricMotifs[0].id,
    targetRolls: 3,
    sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 },
    totalCutPcs: 0,
  };
  const m2: SpkMotifItem = {
    id: 'spkm-edit-2',
    spkId: spk.id,
    motifId: base.fabricMotifs[1].id,
    targetRolls: 2,
    sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 },
    totalCutPcs: 0,
  };
  return {
    dataset: { ...base, spks: [spk, ...base.spks], spkMotifs: [m1, m2, ...base.spkMotifs] },
    spk,
    m1,
    m2,
  };
}

const toValInput = (ds: AloraDataset) => ({
  models: ds.models, motifs: ds.fabricMotifs, rolls: ds.fabricRolls, spks: ds.spks,
  spkMotifs: ds.spkMotifs, qcInspections: ds.qcInspections, fgBatches: ds.fgBatches,
  outboundLogs: ds.outboundLogs, customerReturns: ds.customerReturns,
  inventoryItems: ds.inventoryItems, inventoryTransactions: ds.inventoryTransactions,
  pieceRateLedger: ds.pieceRateLedger, wasteLogs: ds.wasteLogs,
});

afterEach(() => {
  clearSpkCreateDraft();
});

describe('Package 1 + 2.5/2.6 + 4.2/4.3/4.5 — SPK Post-Issue Edit, Cancel, Paused Resume, Draft & UX', () => {
  it('(1) adds motif to active SPK, updates target up/down, enforces exact floor wording & renders thumbnail picker', () => {
    const rich = createRichDemoAloraState();
    const koord = rich.users.find((u) => u.role === 'koordinator_produksi')!;
    const owner = rich.users.find((u) => u.role === 'owner')!;
    const { dataset, spk, m1 } = makeFreshPlannedSpk(rich);
    const thirdMotif = rich.fabricMotifs[2];

    expect(applyAddMotifToSpk(dataset, owner, { spkId: spk.id, motifId: thirdMotif.id, targetRolls: 2 }).ok).toBe(false);

    const added = applyAddMotifToSpk(dataset, koord, { spkId: spk.id, motifId: thirdMotif.id, targetRolls: 2 });
    expect(added.ok).toBe(true);
    const afterAdd = added.data!.next;
    expect(afterAdd.spkMotifs.filter((m) => m.spkId === spk.id)).toHaveLength(3);
    expect(afterAdd.auditLogs[0].actionCode).toBe('ADD_SPK_MOTIF');
    expect(applyAddMotifToSpk(afterAdd, koord, { spkId: spk.id, motifId: thirdMotif.id, targetRolls: 1 }).ok).toBe(false);

    // Attach 2 active issued rolls for m1 deterministically
    const templateRoll = afterAdd.fabricRolls[0];
    const withIssued: AloraDataset = {
      ...afterAdd,
      fabricRolls: [
        { ...templateRoll, id: 'roll-iss-1', qrCode: 'ALR-ISS-001', motifId: m1.motifId, spkId: spk.id, status: 'issued_to_cutting' },
        { ...templateRoll, id: 'roll-iss-2', qrCode: 'ALR-ISS-002', motifId: m1.motifId, spkId: spk.id, status: 'issued_to_cutting' },
        ...afterAdd.fabricRolls,
      ],
    };

    const inc = applyUpdateSpkMotifTargetRolls(withIssued, koord, { spkId: spk.id, spkMotifId: m1.id, targetRolls: 5 });
    expect(inc.ok).toBe(true);
    expect(inc.data!.spkMotif.targetRolls).toBe(5);

    const decOk = applyUpdateSpkMotifTargetRolls(inc.data!.next, koord, { spkId: spk.id, spkMotifId: m1.id, targetRolls: 2 });
    expect(decOk.ok).toBe(true);

    const exactFloorMsg = 'Tidak bisa diturun di bawah 2 karena 2 roll sudah keluar dari gudang';
    expect(validateSpkMotifTargetInput(1, 2)).toBe(exactFloorMsg);
    const decBlocked = applyUpdateSpkMotifTargetRolls(decOk.data!.next, koord, { spkId: spk.id, spkMotifId: m1.id, targetRolls: 1 });
    expect(decBlocked.ok).toBe(false);
    expect(decBlocked.message).toBe(exactFloorMsg);

    const row = buildSpkMonitoringRows(dataset).find((r) => r.spk.id === spk.id)!;
    const addFormHtml = renderToStaticMarkup(
      React.createElement(SpkMotifEditControls, {
        spk: row.spk, motifs: row.motifs, fabricMotifs: dataset.fabricMotifs,
        guardDataset: dataset, canWriteSpk: true, initialAddFormOpen: true,
        onAddMotifToSpk: () => ({ ok: false, message: 'noop' }),
      })
    );
    expect(addFormHtml).toContain('aria-label="Pilih Motif Tambahan"');
    expect(addFormHtml).toContain('<img');
    expect(addFormHtml).toContain(`${thirdMotif.motifCode} — ${thirdMotif.motifName}`);
  });

  it('(2) enforces all 5 motif removal lock reasons and renders lock badges + last-motif helper note', () => {
    const base = createRichDemoAloraState();
    const koord = base.users.find((u) => u.role === 'koordinator_produksi')!;
    const { dataset, spk, m1, m2 } = makeFreshPlannedSpk(base);

    expect(evaluateSpkMotifEditLock(dataset, spk.id, m2.id).canRemove).toBe(true);
    const removed = applyRemoveMotifFromSpk(dataset, koord, { spkId: spk.id, spkMotifId: m2.id });
    expect(removed.ok).toBe(true);
    const oneMotifDataset = removed.data!;

    expect(evaluateSpkMotifEditLock(oneMotifDataset, spk.id, m1.id).lockReason).toBe('Motif terakhir SPK');

    const rollM1 = dataset.fabricRolls.find((r) => r.motifId === m1.motifId)!;
    const dsIssued: AloraDataset = {
      ...dataset,
      fabricRolls: dataset.fabricRolls.map((r) =>
        r.id === rollM1.id ? { ...r, spkId: spk.id, status: 'issued_to_cutting' } : r
      ),
    };
    expect(evaluateSpkMotifEditLock(dsIssued, spk.id, m1.id).lockReason).toBe('Sudah scan-out: 1 roll');

    const dsEverIssued: AloraDataset = {
      ...dataset,
      fabricRolls: dataset.fabricRolls.map((r) =>
        r.id === rollM1.id ? { ...r, spkId: undefined, status: 'in_stock', everIssuedSpkIds: [spk.id] } : r
      ),
    };
    expect(evaluateSpkMotifEditLock(dsEverIssued, spk.id, m1.id).lockReason).toBe('Sudah pernah scan-out dari gudang');

    const dsCut: AloraDataset = {
      ...dataset,
      spkMotifs: dataset.spkMotifs.map((m) =>
        m.id === m1.id ? { ...m, totalCutPcs: 12, sizeCutBreakdown: { ALL: 0, S: 0, M: 12, L: 0, XL: 0 } } : m
      ),
    };
    expect(evaluateSpkMotifEditLock(dsCut, spk.id, m1.id).lockReason).toBe('Sudah tercatat potong: 12 pcs');

    const dsDownstream: AloraDataset = {
      ...dataset,
      sewingAssignments: [
        {
          id: 'sa-lock-1', spkId: spk.id, spkMotifId: m1.id, workerId: dataset.workers[0].id,
          assignedPcs: 5, returnedUnsewnPcs: 0, assignedAt: '2026-12-06T09:00:00+07:00',
        },
        ...dataset.sewingAssignments,
      ],
    };
    expect(evaluateSpkMotifEditLock(dsDownstream, spk.id, m1.id).lockReason).toBe('Sudah ada aktivitas lanjutan');

    const rowOne = buildSpkMonitoringRows(oneMotifDataset).find((r) => r.spk.id === spk.id)!;
    const htmlOne = renderToStaticMarkup(
      React.createElement(SpkMotifEditControls, {
        spk: rowOne.spk, motifs: rowOne.motifs, fabricMotifs: oneMotifDataset.fabricMotifs,
        guardDataset: oneMotifDataset, canWriteSpk: true,
        onRemoveMotifFromSpk: (): ActionResult => ({ ok: true, message: 'OK' }),
        onCancelSpk: () => ({ ok: false, message: 'noop' }),
      })
    );
    expect(htmlOne).toContain('Motif terakhir SPK');
    expect(htmlOne).toContain('Jika motif terakhir dihapus, SPK menjadi kosong — gunakan tombol Batalkan SPK.');
    expect(htmlOne).toContain('Batalkan SPK');
  });

  it('(3) cancels eligible SPK with required reason, preserves zero-drift valuation & blocks cancel when held/acc remain', () => {
    const base = createInitialAloraState();
    const koord = base.users.find((u) => u.role === 'koordinator_produksi')!;
    const { dataset, spk, m1 } = makeFreshPlannedSpk(base);

    expect(evaluateSpkCancelEligibility(dataset, spk.id).canCancel).toBe(true);
    expect(applyCancelSpk(dataset, koord, { spkId: spk.id, cancelReason: '   ' }).ok).toBe(false);

    const valBefore = calculateFactoryValuation(toValInput(dataset));
    const cancelled = applyCancelSpk(dataset, koord, { spkId: spk.id, cancelReason: 'PO dibatalkan klien' });
    expect(cancelled.ok).toBe(true);
    expect(cancelled.data!.spk.status).toBe('cancelled');
    expect(cancelled.data!.spk.cancelReason).toBe('PO dibatalkan klien');
    expect(cancelled.data!.next.auditLogs[0].actionCode).toBe('CANCEL_SPK');
    const valAfter = calculateFactoryValuation(toValInput(cancelled.data!.next));
    expect(valAfter.conservationDriftExactRp).toBe(0);
    expect(valAfter.totalSpkAccountedExactRp).toBe(valBefore.totalSpkAccountedExactRp);

    const rollM1 = dataset.fabricRolls.find((r) => r.motifId === m1.motifId)!;
    const heldDs: AloraDataset = {
      ...dataset,
      fabricRolls: dataset.fabricRolls.map((r) =>
        r.id === rollM1.id ? { ...r, spkId: spk.id, status: 'ditahan_meja_gelar' } : r
      ),
    };
    expect(evaluateSpkCancelEligibility(heldDs, spk.id).canCancel).toBe(false);

    const accDs: AloraDataset = {
      ...dataset,
      inventoryTransactions: [
        {
          id: 'inv-spk-out-1', itemId: dataset.inventoryItems[0].id, txType: 'out',
          allocationTarget: 'spk', spkId: spk.id, qty: 10, unitPriceRp: 1000, createdAt: '2026-12-06T09:00:00+07:00',
        },
        ...dataset.inventoryTransactions,
      ],
    };
    expect(evaluateSpkCancelEligibility(accDs, spk.id).canCancel).toBe(false);
  });

  it('(4) renders Paused SPK badge/days/reason on mobile & desktop, counts in SPK Aktif KPI & resumes paused SPK', () => {
    const base = createInitialAloraState();
    const koord = base.users.find((u) => u.role === 'koordinator_produksi')!;
    const { dataset, spk } = makeFreshPlannedSpk(base);
    const pausedAt = new Date(Date.now() - 3 * 86_400_000).toISOString();
    expect(formatSpkPausedDaysBadge(pausedAt)).toBe('Ditunda (3 hari)');

    const pausedSpk: ProductionSpk = {
      ...spk, status: 'ditunda_kain_cacat', pausedAt, pauseReason: 'Semua roll cacat luntur di Meja Gelar',
    };
    const pausedDs: AloraDataset = {
      ...dataset, spks: dataset.spks.map((s) => (s.id === spk.id ? pausedSpk : s)),
    };

    const tableHtml = renderToStaticMarkup(
      React.createElement(SpkMonitoringTable, {
        spks: pausedDs.spks, spkMotifs: pausedDs.spkMotifs, models: pausedDs.models,
        fabricMotifs: pausedDs.fabricMotifs, fabricRolls: pausedDs.fabricRolls,
        sewingAssignments: pausedDs.sewingAssignments, buttoningAssignments: pausedDs.buttoningAssignments,
        qcInspections: pausedDs.qcInspections, steamEntries: pausedDs.steamEntries,
        fgBatches: pausedDs.fgBatches, canWriteSpk: true,
        onResumePausedSpk: () => ({ ok: true, message: 'OK', data: spk }),
      })
    );
    expect(tableHtml).toContain('Ditunda (Kain Cacat)');
    expect(tableHtml).toContain('Ditunda (3 hari)');
    expect(tableHtml).toContain('Semua roll cacat luntur di Meja Gelar');
    expect(tableHtml).toContain('Lanjutkan SPK');

    const resumed = applyResumePausedSpk(pausedDs, koord, { spkId: spk.id });
    expect(resumed.ok).toBe(true);
    expect(resumed.data!.spk.status).toBe('planned');
    expect(resumed.data!.spk.pausedAt).toBeUndefined();

    const expectedActive = pausedDs.spks.filter((s) =>
      ['planned', 'cutting', 'ditunda_kain_cacat', 'in_progress', 'partial_warehouse'].includes(s.status)
    ).length;
    const pageHtml = renderWithStore(pausedDs, koord, React.createElement(SpkKoordinatorPage));
    expect(pageHtml).toContain(`>${expectedActive}<`);
  });

  it('(10) preserves Create SPK draft across tab unmount/remount for same datasetEpoch and clears on epoch change', () => {
    const rich = createRichDemoAloraState();
    const m2 = rich.models[1];
    writeSpkCreateDraft({
      datasetEpoch: 0, modelId: m2.id, titikKancing: 7, notes: 'Draft PO Prioritas Lebaran',
      motifRows: [
        { rowKey: 'r-1', motifId: rich.fabricMotifs[0].id, targetRolls: 4 },
        { rowKey: 'r-2', motifId: rich.fabricMotifs[1].id, targetRolls: 3 },
      ],
    });
    expect(readSpkCreateDraft(0)?.notes).toBe('Draft PO Prioritas Lebaran');
    expect(readSpkCreateDraft(1)).toBeNull();

    const hydratedHtml = renderToStaticMarkup(
      React.createElement(CreateSpkFormCard, {
        canWrite: true, models: rich.models, fabricTypes: rich.fabricTypes,
        fabricMotifs: rich.fabricMotifs, fabricRolls: rich.fabricRolls, datasetEpoch: 0,
        onOpenNewModelModal: () => undefined, onCreateSpk: () => ({ ok: false, message: 'noop' }),
        onFeedback: () => undefined,
      })
    );
    expect(hydratedHtml).toContain('Draft PO Prioritas Lebaran');
    expect(hydratedHtml).toContain('Terbitkan SPK (7 Roll)');
    expect(hydratedHtml).toContain('Reset Isian');

    const freshAfterReset = resolveInitialSpkCreateState(1, rich.models, rich.fabricMotifs);
    expect(freshAfterReset.notes).toBe('');
    expect(freshAfterReset.modelId).toBe(rich.models[0].id);
  });

  it('(12) renders exactly ONE close control on buat_spk and sets autoComplete="off" on model & SPK text inputs', () => {
    const rich = createRichDemoAloraState();
    const koord = rich.users.find((u) => u.role === 'koordinator_produksi')!;

    const buatHtml = renderWithStore(
      rich, koord, React.createElement(SpkKoordinatorPage, { initialSubTab: 'buat_spk' })
    );
    expect(buatHtml.match(/Tutup Form SPK/g) ?? []).toHaveLength(1);
    expect(buatHtml).not.toContain('>Tutup Form</button>');
    expect(buatHtml).toContain('id="spk-create-notes"');
    expect(buatHtml).toContain('autoComplete="off"');

    const modalHtml = renderToStaticMarkup(
      React.createElement(PhysicalModelModal, {
        open: true, canWrite: true, models: rich.models, initialEditModel: null,
        onUpsertModel: () => ({ ok: false, message: 'noop' }), onClose: () => undefined,
      })
    );
    expect(modalHtml).toContain('<form autoComplete="off"');
    expect(modalHtml).toContain('id="modelCode" type="text" autoComplete="off"');
    expect(modalHtml).toContain('id="physical-model-category" type="text" autoComplete="off"');
    expect(modalHtml).toContain('id="modelName" type="text" autoComplete="off"');
  });
});
