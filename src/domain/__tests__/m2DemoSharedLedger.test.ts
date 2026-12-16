import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { CloudLedgerAlertBannerView } from '../../components/shared/CloudLedgerAlertBanner';
import { parseDevPanelEnabledFlag } from '../../config/runtimeMode';
import { createBlankAloraState, createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { SEED_USERS } from '../../data/seedMasterAndFabric';
import { AppShell } from '../../features/auth/AppShell';
import { DevDatasetResetDialog } from '../../features/auth/DevDatasetResetDialog';
import { DevFloatingPanel } from '../../features/auth/DevFloatingPanel';
import {
  assertZeroConservationDrift, createDemoLedgerSession, createSupabaseDemoLedgerTransport,
} from '../../services/demoLedgerSync';
import type {
  CloudResetActionResult, DemoLedgerPresetTarget, DemoLedgerSessionState, DemoLedgerTransport,
} from '../../services/demoLedgerTypes';
import { matchHybridUserLogin } from '../../store/authSessionHelpers';
import { bindStoreActions } from '../../store/bindStoreActions';
import { wrapActionsWithCloudGuard } from '../../store/guardCloudStoreActions';
import {
  DEV_SESSION_KEY, loadPersistedDevSession, PRESET_STORAGE_KEY, SESSION_USER_KEY, STORAGE_KEY,
} from '../../store/storeHydration';
import type { AloraDataset, SimulationPreset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { UserRole } from '../../types';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

interface NodeFsModule { readFileSync(filePath: string, encoding: 'utf8'): string; }
interface NodePathModule { dirname(p: string): string; join(...parts: string[]): string; resolve(...parts: string[]): string; }
interface NodeUrlModule { fileURLToPath(u: string): string; }
const importNodeBuiltin = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

function evaluateTotals(dataset: AloraDataset) {
  const report = calculateFactoryValuation({
    models: dataset.models, motifs: dataset.fabricMotifs, rolls: dataset.fabricRolls,
    suratJalanReturs: dataset.suratJalanReturs, spks: dataset.spks, spkMotifs: dataset.spkMotifs,
    qcInspections: dataset.qcInspections, fgBatches: dataset.fgBatches, outboundLogs: dataset.outboundLogs,
    customerReturns: dataset.customerReturns, inventoryItems: dataset.inventoryItems,
    inventoryTransactions: dataset.inventoryTransactions, pieceRateLedger: dataset.pieceRateLedger,
    wasteLogs: dataset.wasteLogs,
  });
  return {
    report,
    totalAssetRp: getReconciledAssetDisplayBuckets(report).totalFactoryAssetRp,
    totalPcs: report.motifBreakdowns.reduce((sum, mb) => sum + mb.cutPcs, 0),
  };
}

function installFakeWindow(initialEntries: Array<[string, string]>): Map<string, string> {
  const mem = new Map<string, string>(initialEntries);
  const storage = {
    get length() { return mem.size; },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => mem.clear(),
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: storage, sessionStorage: storage, scrollTo: () => undefined },
    configurable: true, writable: true,
  });
  return mem;
}

function createInMemoryDemoLedgerServer(validResetKey = 'ALORA-DEMO-KEY-2026') {
  let row: {
    dataset: AloraDataset; preset: SimulationPreset; version: number; resetEpoch: number;
    updatedByName: string; updatedByRole: UserRole; lastActionLabel: string; updatedAt: string;
  } | null = null;
  let failSaveNetwork = false;
  let failResetNetwork = false;
  let saveCalls = 0;

  const transport: DemoLedgerTransport = {
    async getLedger() {
      return row ? { initialized: true, ...row, dataset: structuredClone(row.dataset) } : { initialized: false };
    },
    async getMeta() {
      return row
        ? {
            initialized: true, preset: row.preset, version: row.version, resetEpoch: row.resetEpoch,
            updatedByName: row.updatedByName, updatedByRole: row.updatedByRole,
            lastActionLabel: row.lastActionLabel, updatedAt: row.updatedAt,
          }
        : { initialized: false };
    },
    async initIfEmpty(dataset, preset) {
      if (!row) {
        row = {
          dataset: structuredClone(dataset), preset: preset === 'kosong' ? null : preset,
          version: 1, resetEpoch: 1, updatedByName: 'System Seed', updatedByRole: 'owner',
          lastActionLabel: `INIT_${preset.toUpperCase()}`, updatedAt: '2026-12-09T02:00:00Z',
        };
      }
      return { initialized: true, ...row, dataset: structuredClone(row.dataset) };
    },
    async saveLedger(params) {
      saveCalls += 1;
      if (failSaveNetwork) return { ok: false, code: 'NETWORK_ERROR', errorMessage: 'Simulated network drop' };
      if (!row) return { ok: false, code: 'UNINITIALIZED' };
      if (row.resetEpoch !== params.expectedResetEpoch || row.version !== params.expectedVersion) {
        return {
          ok: false, code: row.resetEpoch !== params.expectedResetEpoch ? 'RESET_EPOCH_CHANGED' : 'VERSION_CONFLICT',
          currentVersion: row.version, currentResetEpoch: row.resetEpoch, currentPreset: row.preset,
          updatedByName: row.updatedByName, lastActionLabel: row.lastActionLabel, updatedAt: row.updatedAt,
        };
      }
      row = {
        ...row, dataset: structuredClone(params.dataset), version: row.version + 1,
        updatedByName: params.actorName, updatedByRole: params.actorRole,
        lastActionLabel: params.actionLabel, updatedAt: '2026-12-09T02:05:00Z',
      };
      return { ok: true, code: 'SAVED', version: row.version, resetEpoch: row.resetEpoch, preset: row.preset, updatedAt: row.updatedAt };
    },
    async resetLedger(params) {
      if (failResetNetwork) return { ok: false, code: 'NETWORK_ERROR', errorMessage: 'Simulated reset drop' };
      if (params.resetKey !== validResetKey) return { ok: false, code: 'INVALID_RESET_KEY' };
      row = {
        dataset: structuredClone(params.dataset), preset: params.preset === 'kosong' ? null : params.preset,
        version: (row?.version ?? 0) + 1, resetEpoch: (row?.resetEpoch ?? 0) + 1,
        updatedByName: params.actorName, updatedByRole: 'owner',
        lastActionLabel: `RESET_${params.preset.toUpperCase()}`, updatedAt: '2026-12-09T02:10:00Z',
      };
      return { ok: true, code: 'RESET_OK', version: row.version, resetEpoch: row.resetEpoch, preset: row.preset, updatedAt: row.updatedAt };
    },
  };

  return {
    transport, getSaveCalls: () => saveCalls,
    setFailSaveNetwork: (v: boolean) => { failSaveNetwork = v; },
    setFailResetNetwork: (v: boolean) => { failResetNetwork = v; },
  };
}

describe('M2 Cara 3 Phase 1 — Shared Supabase Demo Ledger, Reset Guard, Conflict & Go-Live DEV Gate', () => {
  const originalWindow = globalThis.window;
  const originalNavigator = globalThis.navigator;
  const originalDocument = globalThis.document;

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'navigator', { value: originalNavigator, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'document', { value: originalDocument, configurable: true, writable: true });
  });

  it('1. Go-Live DEV Panel Gate: parseDevPanelEnabledFlag, dev/9999 rejection, hidden DEV panel & live footer', () => {
    expect([parseDevPanelEnabledFlag(undefined), parseDevPanelEnabledFlag('true'), parseDevPanelEnabledFlag('1'), parseDevPanelEnabledFlag('')])
      .toEqual([true, true, true, true]);
    expect([parseDevPanelEnabledFlag(false), parseDevPanelEnabledFlag('false'), parseDevPanelEnabledFlag('FALSE'), parseDevPanelEnabledFlag('0'), parseDevPanelEnabledFlag(' 0 ')])
      .toEqual([false, false, false, false, false]);

    const seed = createInitialAloraState();
    expect(matchHybridUserLogin(seed.users, 'dev', '9999', { devPanelEnabled: true }).kind).toBe('dev');
    expect(matchHybridUserLogin(seed.users, 'dev', '9999', { devPanelEnabled: false }).kind).toBe('error');
    expect(matchHybridUserLogin(seed.users, 'dev@aloragarment.id', '9999', { devPanelEnabled: false }).kind).toBe('error');

    const owner = seed.users.find((u) => u.role === 'owner')!;
    expect(matchHybridUserLogin(seed.users, owner.email, owner.pinCode ?? '', { devPanelEnabled: false }).kind).toBe('user');

    installFakeWindow([[DEV_SESSION_KEY, '1'], [SESSION_USER_KEY, owner.id]]);
    expect([loadPersistedDevSession(true), loadPersistedDevSession(false)]).toEqual([true, false]);

    const server = createInMemoryDemoLedgerServer();
    const hiddenDevHtml = renderToStaticMarkup(
      React.createElement(AloraStoreProvider, {
        devPanelEnabled: false, demoLedgerTransport: server.transport,
        children: React.createElement(DevFloatingPanel, { defaultOpen: true }),
      })
    );
    expect(hiddenDevHtml).toBe('');

    const shellHtml = renderToStaticMarkup(
      React.createElement(AloraStoreProvider, {
        devPanelEnabled: false, demoLedgerTransport: server.transport,
        children: React.createElement(AppShell, null, React.createElement('div', null, 'Konten')),
      })
    );
    expect(shellHtml).toContain('data-testid="cloud-ledger-live-footer"');
    expect(shellHtml).toContain('Data Server Tersambung');
    expect(shellHtml).not.toContain('Panel Kendali DEV');
  });

  it('2. Zero-Drift Invariant & Ringkas / Kaya / Kosong Round-Trip + Post-Kosong Entry, Reload & Wipe', async () => {
    const ringkas = createInitialAloraState();
    const kaya = createRichDemoAloraState();
    const kosong = createBlankAloraState(ringkas.companySettings, SEED_USERS);

    expect([assertZeroConservationDrift(ringkas).ok, assertZeroConservationDrift(kaya).ok, assertZeroConservationDrift(kosong).ok])
      .toEqual([true, true, true]);
    expect([evaluateTotals(ringkas).totalAssetRp, evaluateTotals(ringkas).totalPcs, evaluateTotals(ringkas).report.conservationDriftExactRp])
      .toEqual([18_074_200, 150, 0]);
    expect([evaluateTotals(kaya).totalAssetRp, evaluateTotals(kaya).totalPcs, evaluateTotals(kaya).report.conservationDriftExactRp])
      .toEqual([RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS, 0]);
    expect([evaluateTotals(kosong).totalAssetRp, evaluateTotals(kosong).totalPcs, evaluateTotals(kosong).report.conservationDriftExactRp])
      .toEqual([0, 0, 0]);

    const corrupted = createInitialAloraState();
    const spkRoll = corrupted.fabricRolls.find((r) => Boolean(r.spkId))!;
    spkRoll.pricePerYardRp = Number.NaN;
    expect(assertZeroConservationDrift(corrupted).ok).toBe(false);

    const mem = installFakeWindow([[STORAGE_KEY, '{"stale":true}'], [PRESET_STORAGE_KEY, 'kaya']]);
    const server = createInMemoryDemoLedgerServer('KUNCI-DEMO-123');
    let currentDataset = ringkas;
    let currentPreset: SimulationPreset = 'ringkas';
    let epochBumps = 0;

    const session = createDemoLedgerSession({
      transport: server.transport, initialDataset: currentDataset,
      onStateChange: () => undefined,
      onApplyRemoteSnapshot: ({ dataset, preset, bumpEpoch }) => {
        currentDataset = dataset; currentPreset = preset; if (bumpEpoch) epochBumps += 1;
      },
      onApplyDatasetOnly: (d) => { currentDataset = d; },
    });

    expect(await session.boot()).toBe(true);
    expect([mem.has(STORAGE_KEY), mem.has(PRESET_STORAGE_KEY)]).toEqual([false, false]);
    expect([session.getState().cloudStatus, session.getState().cloudVersion, evaluateTotals(currentDataset).totalAssetRp])
      .toEqual(['synced', 1, 18_074_200]);

    const wrongKeyRes = await session.requestReset('kaya', 'SALAH-KEY', 'Owner');
    expect(wrongKeyRes.ok).toBe(false);
    if (!wrongKeyRes.ok) expect(wrongKeyRes.code).toBe('INVALID_RESET_KEY');
    expect([session.getState().cloudVersion, currentPreset]).toEqual([1, 'ringkas']);

    server.setFailResetNetwork(true);
    const netErrReset = await session.requestReset('kaya', 'KUNCI-DEMO-123', 'Owner');
    expect(netErrReset.ok).toBe(false);
    if (!netErrReset.ok) expect(netErrReset.code).toBe('NETWORK_ERROR');
    server.setFailResetNetwork(false);

    expect((await session.requestReset('kaya', 'KUNCI-DEMO-123', 'Owner')).ok).toBe(true);
    expect([currentPreset, evaluateTotals(currentDataset).totalAssetRp]).toEqual(['kaya', RICH_DEMO_TOTAL_ASSET_RP]);

    expect((await session.requestReset('kosong', 'KUNCI-DEMO-123', 'Owner')).ok).toBe(true);
    expect([currentPreset, currentDataset.users.length, evaluateTotals(currentDataset).totalAssetRp])
      .toEqual([null, SEED_USERS.length, 0]);

    const gudangUser = currentDataset.users.find((u) => u.role === 'admin_gudang')!;
    let nextFromAction = currentDataset;
    const actions = wrapActionsWithCloudGuard(
      bindStoreActions(currentDataset, gudangUser, (next) => { nextFromAction = next; }),
      session.getSyncSaveBlockReason
    );
    expect(actions.addFabricType('SUT', 'Sutra Atelier', 'Bahan uji pasca kosong').ok).toBe(true);
    await session.commitMutation(nextFromAction, { name: gudangUser.fullName, role: gudangUser.role }, 'ADD_FABRIC_TYPE', 'Tambah jenis bahan SUT');
    expect([session.getState().cloudStatus, currentDataset.fabricTypes.some((f) => f.code === 'SUT')]).toEqual(['synced', true]);

    let reloadedDataset = createInitialAloraState();
    const session2 = createDemoLedgerSession({
      transport: server.transport, initialDataset: reloadedDataset, onStateChange: () => undefined,
      onApplyRemoteSnapshot: ({ dataset }) => { reloadedDataset = dataset; },
      onApplyDatasetOnly: (d) => { reloadedDataset = d; },
    });
    expect(await session2.boot()).toBe(true);
    expect([reloadedDataset.fabricTypes.some((f) => f.code === 'SUT'), assertZeroConservationDrift(reloadedDataset).ok])
      .toEqual([true, true]);

    expect((await session.requestReset('ringkas', 'KUNCI-DEMO-123', 'Owner')).ok).toBe(true);
    expect([currentDataset.fabricTypes.some((f) => f.code === 'SUT'), evaluateTotals(currentDataset).totalAssetRp])
      .toEqual([false, 18_074_200]);
    expect(epochBumps).toBeGreaterThanOrEqual(4);
  });

  it('3. Offline Save Refusal (Sync Guard + Mid-Flight Rollback) & VERSION_CONFLICT / RESET_EPOCH_CHANGED + 0% Rp Redaction', async () => {
    const mem = installFakeWindow([]);
    const server = createInMemoryDemoLedgerServer('KEY-999');
    let ds = createInitialAloraState();
    let st: DemoLedgerSessionState = {
      cloudStatus: 'booting', cloudVersion: 0, cloudResetEpoch: 0,
      cloudUpdatedByName: null, cloudUpdatedAt: null, cloudNotice: null,
    };
    const session = createDemoLedgerSession({
      transport: server.transport, initialDataset: ds,
      onStateChange: (next) => { st = next; },
      onApplyRemoteSnapshot: ({ dataset }) => { ds = dataset; },
      onApplyDatasetOnly: (d) => { ds = d; },
    });
    await session.boot();

    const gudangUser = ds.users.find((u) => u.role === 'admin_gudang')!;
    const ownerUser = ds.users.find((u) => u.role === 'owner')!;
    const callsBeforeOffline = server.getSaveCalls();

    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
    const guardedOffline = wrapActionsWithCloudGuard(
      bindStoreActions(ds, gudangUser, () => undefined),
      session.getSyncSaveBlockReason
    );
    expect(guardedOffline.addFabricType('OFF', 'Offline Test').ok).toBe(false);
    expect([st.cloudNotice?.kind, server.getSaveCalls(), mem.has(STORAGE_KEY)])
      .toEqual(['offline_refused', callsBeforeOffline, false]);
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });

    let pendingNext = ds;
    expect(bindStoreActions(ds, gudangUser, (n) => { pendingNext = n; }).addFabricType('NET', 'Midflight Drop').ok).toBe(true);
    server.setFailSaveNetwork(true);
    await session.commitMutation(pendingNext, { name: gudangUser.fullName, role: gudangUser.role }, 'ADD_FABRIC_TYPE', 'Tambah bahan NET senilai Rp 2.450.000');
    expect([st.cloudStatus, st.cloudNotice?.kind, ds.fabricTypes.some((f) => f.code === 'NET'), mem.has(STORAGE_KEY)])
      .toEqual(['offline_error', 'offline_refused', false, false]);
    server.setFailSaveNetwork(false);
    await session.reload();
    expect(st.cloudStatus).toBe('synced');

    await server.transport.saveLedger({
      expectedVersion: st.cloudVersion, expectedResetEpoch: st.cloudResetEpoch,
      dataset: ds, actorName: 'Siti Finance', actorRole: 'admin_finance', actionLabel: 'SETTLE_ROLL',
    });
    await session.commitMutation(pendingNext, { name: gudangUser.fullName, role: gudangUser.role }, 'ADD_FABRIC_TYPE', 'Penerimaan kain Rp 2.450.000');
    expect([st.cloudStatus, st.cloudNotice?.kind, st.cloudNotice?.updatedByName, ds.fabricTypes.some((f) => f.code === 'NET')])
      .toEqual(['conflict', 'version_conflict', 'Siti Finance', false]);

    const gudangBanner = renderToStaticMarkup(
      React.createElement(CloudLedgerAlertBannerView, {
        cloudStatus: st.cloudStatus, cloudNotice: st.cloudNotice, currentUser: gudangUser, onReload: async () => true,
      })
    );
    expect(gudangBanner).toContain('Catatan Ketikan Terakhir Anda');
    expect(gudangBanner).toContain('[Nominal Disembunyikan]');
    expect(gudangBanner).not.toContain('Rp 2.450.000');
    expect(gudangBanner).toContain('Salin Catatan');
    expect(gudangBanner).toContain('Muat Ulang Data Terbaru');

    const ownerBanner = renderToStaticMarkup(
      React.createElement(CloudLedgerAlertBannerView, {
        cloudStatus: st.cloudStatus, cloudNotice: st.cloudNotice, currentUser: ownerUser, onReload: async () => true,
      })
    );
    expect(ownerBanner).toContain('Rp 2.450.000');

    await session.reload();
    await server.transport.resetLedger({ resetKey: 'KEY-999', preset: 'ringkas', dataset: createInitialAloraState(), actorName: 'Owner' });
    await session.commitMutation(pendingNext, { name: gudangUser.fullName, role: gudangUser.role }, 'ADD_FABRIC_TYPE', 'Uji reset epoch');
    expect([st.cloudStatus, st.cloudNotice?.kind]).toEqual(['conflict', 'reset_epoch_changed']);
  });

  it('4. Cloud DEV Panel, Reset Dialog Form Accessibility & Zero font-mono / text-[px] / font-extrabold Guardrails', async () => {
    expect(createSupabaseDemoLedgerTransport(null)).toBeNull();
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    installFakeWindow([[SESSION_USER_KEY, owner.id], [DEV_SESSION_KEY, '1']]);
    const server = createInMemoryDemoLedgerServer();
    const closedDev = renderToStaticMarkup(React.createElement(AloraStoreProvider, {
      demoLedgerTransport: server.transport, children: React.createElement(DevFloatingPanel, { defaultOpen: false }),
    }));
    expect(closedDev).toContain('data-cloud-ledger-live="true"');
    expect(closedDev).toContain('Supabase Demo Live (v');
    expect(closedDev).toContain('Dataset: Sedang (Ringkas)');
    const openDev = renderToStaticMarkup(React.createElement(AloraStoreProvider, {
      demoLedgerTransport: server.transport, children: React.createElement(DevFloatingPanel, { defaultOpen: true }),
    }));
    expect(openDev).toContain('Buku Besar Bersama Supabase');
    expect(openDev).toContain('Muat Ulang Server');
    expect(openDev).toContain('Sedang');
    expect(openDev).toContain('Besar');
    expect(openDev).toContain('Kosong');
    const mockCloudConfirm = async (_p: DemoLedgerPresetTarget, _k: string): Promise<CloudResetActionResult> => ({
      ok: false, code: 'INVALID_RESET_KEY', message: 'Salah',
    });
    const dialogHtml = renderToStaticMarkup(React.createElement(DevDatasetResetDialog, {
      action: 'seed_kaya', isCloudLedgerActive: true, onLocalConfirm: () => undefined,
      onCloudConfirm: mockCloudConfirm, onCancel: () => undefined, onSuccessClose: () => undefined,
    }));
    expect(dialogHtml).toContain('for="dev-demo-reset-key"');
    expect(dialogHtml).toContain('id="dev-demo-reset-key"');
    expect(dialogHtml).toContain('name="demoResetKey"');
    expect(dialogHtml).toContain('type="password"');
    expect(dialogHtml).toContain('autoComplete="off"');
    expect(dialogHtml).toContain('Kunci Reset Pengelola Demo');
    const [fs, path, url] = await Promise.all([
      importNodeBuiltin<NodeFsModule>('node:fs'),
      importNodeBuiltin<NodePathModule>('node:path'),
      importNodeBuiltin<NodeUrlModule>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    for (const rel of [
      'components/shared/CloudLedgerAlertBanner.tsx', 'features/auth/DevDatasetResetDialog.tsx',
      'features/auth/DevFloatingPanel.tsx', 'features/auth/AppShell.tsx', 'App.tsx',
    ]) {
      const src = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      expect(src, `${rel} must not add font-mono`).not.toMatch(/\bfont-mono\b/);
      expect(src, `${rel} must not use text-[...px]`).not.toMatch(/text-\[[^\]]*px\]/);
      expect(src, `${rel} must not use font-extrabold`).not.toMatch(/\bfont-extrabold\b/);
    }
  });
});
