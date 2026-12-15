import type { SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBlankAloraState, createInitialAloraState, createRichDemoAloraState } from '../data/seedIndex';
import { SEED_USERS } from '../data/seedMasterAndFabric';
import { calculateFactoryValuation } from '../domain/valuationEngine';
import { INACTIVE_SESSION_LOGOUT_MESSAGE } from '../store/authSessionHelpers';
import { hydrateAloraDatasetObject, PRESET_STORAGE_KEY, STORAGE_KEY } from '../store/storeHydration';
import type { AloraDataset, SimulationPreset } from '../store/storeTypes';
import type { UserRole } from '../types';
import type {
  CloudLedgerActor, CloudLedgerNotice, CloudMutationOutcome, CloudResetActionResult, DemoLedgerMeta,
  DemoLedgerPresetTarget, DemoLedgerResetResult, DemoLedgerSaveResult, DemoLedgerSessionOptions,
  DemoLedgerSessionState, DemoLedgerSnapshot, DemoLedgerSyncController, DemoLedgerTransport,
  UseDemoLedgerSyncOptions,
} from './demoLedgerTypes';
import { supabase } from './supabaseClient';

export type { DemoLedgerSessionOptions, UseDemoLedgerSyncOptions };

const VALID_ROLES: ReadonlySet<string> = new Set<UserRole>([
  'owner', 'admin_finance', 'koordinator_produksi', 'admin_gudang', 'admin_produksi', 'admin_inventory',
]);
const normPreset = (v: unknown): SimulationPreset => (v === 'ringkas' || v === 'kaya' ? v : null);
const normRole = (v: unknown): UserRole => (typeof v === 'string' && VALID_ROLES.has(v) ? (v as UserRole) : 'owner');
const asRec = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' ? (v as Record<string, unknown>) : null);
const str = (v: unknown, fb = ''): string => (typeof v === 'string' ? v : fb);
const optStr = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

function parseMeta(raw: unknown): DemoLedgerMeta {
  const r = asRec(raw);
  if (!r || r.initialized !== true) return { initialized: false };
  return {
    initialized: true, preset: normPreset(r.preset), version: Number(r.version) || 1,
    resetEpoch: Number(r.resetEpoch) || 1, updatedByName: str(r.updatedByName, 'System Seed'),
    updatedByRole: normRole(r.updatedByRole), lastActionLabel: str(r.lastActionLabel, 'INIT'),
    updatedAt: str(r.updatedAt, new Date().toISOString()),
  };
}

function parseSnapshot(raw: unknown): DemoLedgerSnapshot {
  const meta = parseMeta(raw);
  return meta.initialized ? { ...meta, dataset: hydrateAloraDatasetObject(asRec(raw)?.dataset) } : { initialized: false };
}

function parseSaveResult(raw: unknown): DemoLedgerSaveResult {
  const r = asRec(raw);
  if (r?.ok === true && r.code === 'SAVED') {
    return { ok: true, code: 'SAVED', version: Number(r.version) || 1, resetEpoch: Number(r.resetEpoch) || 1, preset: normPreset(r.preset), updatedAt: str(r.updatedAt, new Date().toISOString()) };
  }
  const c = r?.code;
  const code = c === 'VERSION_CONFLICT' || c === 'RESET_EPOCH_CHANGED' || c === 'UNINITIALIZED' ? c : 'NETWORK_ERROR';
  return {
    ok: false, code, currentVersion: r?.currentVersion !== undefined ? Number(r.currentVersion) : undefined,
    currentResetEpoch: r?.currentResetEpoch !== undefined ? Number(r.currentResetEpoch) : undefined,
    currentPreset: r && 'currentPreset' in r ? normPreset(r.currentPreset) : undefined,
    updatedByName: optStr(r?.updatedByName), lastActionLabel: optStr(r?.lastActionLabel),
    updatedAt: optStr(r?.updatedAt), errorMessage: optStr(r?.errorMessage),
  };
}

function parseResetResult(raw: unknown): DemoLedgerResetResult {
  const r = asRec(raw);
  if (r?.ok === true && r.code === 'RESET_OK') {
    return { ok: true, code: 'RESET_OK', version: Number(r.version) || 1, resetEpoch: Number(r.resetEpoch) || 1, preset: normPreset(r.preset), updatedAt: str(r.updatedAt, new Date().toISOString()) };
  }
  return { ok: false, code: r?.code === 'INVALID_RESET_KEY' ? 'INVALID_RESET_KEY' : 'NETWORK_ERROR', errorMessage: optStr(r?.errorMessage) };
}

export function createSupabaseDemoLedgerTransport(client: SupabaseClient | null = supabase): DemoLedgerTransport | null {
  if (!client) return null;
  const runRpc = async (fn: string, args?: Record<string, unknown>, fb = 'Koneksi ke server data pabrik terputus.') => {
    const { data, error } = args ? await client.rpc(fn, args) : await client.rpc(fn);
    if (error) throw new Error(error.message || fb);
    return data as unknown;
  };
  return {
    getLedger: async () => parseSnapshot(await runRpc('get_demo_shared_ledger', undefined, 'Gagal memuat data bersama dari server pabrik.')),
    getMeta: async () => parseMeta(await runRpc('get_demo_shared_ledger_meta', undefined, 'Gagal memeriksa versi data di server pabrik.')),
    initIfEmpty: async (dataset, preset) =>
      parseSnapshot(await runRpc('init_demo_shared_ledger_if_empty', { p_dataset: dataset, p_preset: preset }, 'Gagal menyiapkan data awal di server pabrik.')),
    saveLedger: async (p) => {
      try {
        return parseSaveResult(await runRpc('save_demo_shared_ledger', {
          p_expected_version: p.expectedVersion, p_expected_reset_epoch: p.expectedResetEpoch,
          p_dataset: p.dataset, p_actor_name: p.actorName, p_actor_role: p.actorRole, p_action_label: p.actionLabel,
        }));
      } catch (err) {
        return { ok: false, code: 'NETWORK_ERROR', errorMessage: err instanceof Error ? err.message : 'Koneksi ke server data pabrik terputus.' };
      }
    },
    resetLedger: async (p) => {
      try {
        return parseResetResult(await runRpc('reset_demo_shared_ledger', {
          p_reset_key: p.resetKey, p_preset: p.preset, p_dataset: p.dataset, p_actor_name: p.actorName,
        }));
      } catch (err) {
        return { ok: false, code: 'NETWORK_ERROR', errorMessage: err instanceof Error ? err.message : 'Koneksi ke server data pabrik terputus.' };
      }
    },
  };
}

export function assertZeroConservationDrift(dataset: AloraDataset): { ok: true } | { ok: false; driftRp: number } {
  const report = calculateFactoryValuation({
    models: dataset.models, motifs: dataset.fabricMotifs, rolls: dataset.fabricRolls,
    suratJalanReturs: dataset.suratJalanReturs, spks: dataset.spks, spkMotifs: dataset.spkMotifs,
    qcInspections: dataset.qcInspections, fgBatches: dataset.fgBatches, outboundLogs: dataset.outboundLogs,
    customerReturns: dataset.customerReturns, inventoryItems: dataset.inventoryItems,
    inventoryTransactions: dataset.inventoryTransactions, pieceRateLedger: dataset.pieceRateLedger, wasteLogs: dataset.wasteLogs,
  });
  return Number.isFinite(report.conservationDriftExactRp) && Math.abs(report.conservationDriftExactRp) <= 0.01
    ? { ok: true } : { ok: false, driftRp: report.conservationDriftExactRp };
}

export function hasActiveFormEditInMain(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement;
  if (!active || !['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return false;
  return Boolean(document.getElementById('alora-main-content')?.contains(active));
}

function clearLocalShadowLedger(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try { window.localStorage.removeItem(STORAGE_KEY); window.localStorage.removeItem(PRESET_STORAGE_KEY); } catch { /* ignore */ }
}
const OFFLINE_BLOCK_NOTICE: CloudLedgerNotice = {
  kind: 'offline_refused', title: 'Koneksi Internet Terputus, Penyimpanan Ditolak',
  message: 'Perubahan tidak dapat disimpan saat offline. Aplikasi menolak penyimpanan lokal agar data di server pabrik tetap konsisten.',
};

export function createDemoLedgerSession(options: DemoLedgerSessionOptions) {
  let confirmedDataset = options.initialDataset;
  let state: DemoLedgerSessionState = {
    cloudStatus: 'booting', cloudVersion: 0, cloudResetEpoch: 0,
    cloudUpdatedByName: null, cloudUpdatedAt: null, cloudNotice: null,
  };
  let polling = false;
  let disposed = false;

  const setState = (patch: Partial<DemoLedgerSessionState>) => {
    state = { ...state, ...patch };
    if (!disposed) options.onStateChange(state);
  };

  const isCurrentActorDeactivatedIn = (nextDataset: AloraDataset): boolean => {
    const uid = options.getCurrentUserId?.();
    if (!uid) return false;
    return !nextDataset.users.some((u) => u.id === uid && u.isActive);
  };

  const applyConfirmedSnapshot = (
    snap: Extract<DemoLedgerSnapshot, { initialized: true }>,
    clean: AloraDataset,
    forceBumpEpoch: boolean
  ) => {
    const bumpEpoch = forceBumpEpoch || snap.resetEpoch !== state.cloudResetEpoch;
    confirmedDataset = clean;
    setState({
      cloudStatus: 'synced', cloudVersion: snap.version, cloudResetEpoch: snap.resetEpoch,
      cloudUpdatedByName: snap.updatedByName, cloudUpdatedAt: snap.updatedAt, cloudNotice: null,
    });
    options.onApplyRemoteSnapshot({ dataset: clean, preset: snap.preset, bumpEpoch });
  };

  const hydrateFromServer = async (isBoot: boolean): Promise<boolean> => {
    if (isBoot) { disposed = false; clearLocalShadowLedger(); }
    try {
      let snap = await options.transport.getLedger();
      if (!snap.initialized) snap = await options.transport.initIfEmpty(createInitialAloraState(), 'ringkas');
      if (!snap.initialized) throw new Error('Buku besar bersama gagal diinisialisasi.');
      if (disposed) return false;
      applyConfirmedSnapshot(snap, hydrateAloraDatasetObject(snap.dataset), true);
      return true;
    } catch (err) {
      if (disposed) return false;
      const detail = err instanceof Error && err.message.trim() ? ` (${err.message.trim()})` : '';
      setState({
        cloudStatus: 'offline_error',
        cloudNotice: {
          kind: isBoot ? 'boot_offline' : 'offline_refused',
          title: isBoot ? 'Gagal Terhubung ke Server Data Pabrik' : 'Gagal Memuat Ulang dari Server Data Pabrik',
          message: `Koneksi ke server data pabrik terputus${detail}. Penyimpanan dinonaktifkan agar tidak terbentuk salinan lokal terpisah. Periksa internet lalu muat ulang.`,
        },
      });
      return false;
    }
  };

  const getSyncSaveBlockReason = (): string | null => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setState({ cloudNotice: OFFLINE_BLOCK_NOTICE });
      return 'Koneksi internet terputus. Perubahan tidak disimpan ke server maupun lokal; sambungkan internet lalu coba lagi.';
    }
    if (state.cloudStatus === 'booting') return 'Sedang memuat data bersama dari server pabrik. Tunggu sebentar lalu coba lagi.';
    if (state.cloudStatus === 'saving') return 'Penyimpanan sebelumnya sedang dikirim ke server data pabrik. Tunggu sebentar lalu coba lagi.';
    if (state.cloudStatus === 'conflict') return 'Ada pembaruan data baru dari pengguna lain di server. Muat ulang data terbaru terlebih dahulu.';
    if (state.cloudStatus === 'offline_error') return 'Koneksi ke server data pabrik bermasalah. Muat ulang data terbaru dari server terlebih dahulu.';
    return null;
  };

  const commitMutation = async (
    nextDataset: AloraDataset, actor: CloudLedgerActor, actionLabel: string,
    unsavedSummary: string, onConfirmedAudit?: () => void
  ): Promise<CloudMutationOutcome> => {
    if (!assertZeroConservationDrift(nextDataset).ok) {
      const msg = 'Perubahan dibatalkan otomatis karena melanggar konsistensi neraca (selisih bukan Rp 0).';
      options.onApplyDatasetOnly(confirmedDataset);
      setState({
        cloudNotice: {
          kind: 'conservation_refused', title: 'Penyimpanan Ditolak: Ketidakseimbangan Neraca',
          message: msg, unsavedSummary,
        },
      });
      return { confirmed: false, code: 'CONSERVATION_DRIFT', message: msg };
    }
    options.onApplyDatasetOnly(nextDataset);
    setState({ cloudStatus: 'saving', cloudNotice: null });
    let res: DemoLedgerSaveResult;
    try {
      res = await options.transport.saveLedger({
        expectedVersion: state.cloudVersion, expectedResetEpoch: state.cloudResetEpoch,
        dataset: nextDataset, actorName: actor.name, actorRole: actor.role, actionLabel,
      });
    } catch (err) {
      res = { ok: false, code: 'NETWORK_ERROR', errorMessage: err instanceof Error ? err.message : undefined };
    }
    if (disposed) return { confirmed: false, code: 'DISPOSED', message: 'Sesi sinkronisasi telah ditutup.' };
    if (res.ok && res.code === 'SAVED') {
      confirmedDataset = nextDataset;
      setState({ cloudStatus: 'synced', cloudVersion: res.version, cloudResetEpoch: res.resetEpoch, cloudUpdatedByName: actor.name, cloudUpdatedAt: res.updatedAt, cloudNotice: null });
      onConfirmedAudit?.();
      return { confirmed: true, version: res.version };
    }
    options.onApplyDatasetOnly(confirmedDataset);
    if (!res.ok && (res.code === 'VERSION_CONFLICT' || res.code === 'RESET_EPOCH_CHANGED')) {
      if (options.getCurrentUserId?.()) {
        try {
          const snap = await options.transport.getLedger();
          if (disposed) return { confirmed: false, code: 'DISPOSED', message: 'Sesi sinkronisasi telah ditutup.' };
          if (snap.initialized) {
            const clean = hydrateAloraDatasetObject(snap.dataset);
            if (isCurrentActorDeactivatedIn(clean)) {
              applyConfirmedSnapshot(snap, clean, false);
              return { confirmed: false, code: res.code, message: INACTIVE_SESSION_LOGOUT_MESSAGE };
            }
          }
        } catch { /* Fall through to standard conflict banner */ }
      }
      const isReset = res.code === 'RESET_EPOCH_CHANGED';
      const msg = isReset
        ? 'Dataset bersama di server baru saja direset pengelola demo. Muat ulang data terbaru terlebih dahulu; catatan ketikan terakhir Anda ditampilkan di bawah.'
        : 'Pengguna lain baru saja menyimpan perubahan lebih dahulu di server. Muat ulang data terbaru lalu ulangi input Anda agar tidak saling menimpa.';
      setState({
        cloudStatus: 'conflict',
        cloudNotice: {
          kind: isReset ? 'reset_epoch_changed' : 'version_conflict',
          title: isReset ? 'Dataset Demo Baru Saja Direset Pengelola' : 'Data Terbaru Tersedia dari Pengguna Lain',
          message: msg,
          unsavedSummary, updatedByName: res.updatedByName, lastActionLabel: res.lastActionLabel,
          remoteVersion: res.currentVersion, remoteResetEpoch: res.currentResetEpoch, remotePreset: res.currentPreset, updatedAt: res.updatedAt,
        },
      });
      return { confirmed: false, code: res.code, message: msg };
    }
    const errMsg = 'Koneksi ke server data pabrik terputus saat menyimpan. Perubahan dikembalikan dan tidak disimpan secara lokal agar data bersama tetap konsisten.';
    setState({
      cloudStatus: 'offline_error',
      cloudNotice: {
        kind: 'offline_refused', title: 'Gagal Menyimpan ke Server Data Pabrik',
        message: errMsg, unsavedSummary,
      },
    });
    return { confirmed: false, code: res.ok ? 'NETWORK_ERROR' : res.code, message: errMsg };
  };

  const requestReset = async (targetPreset: DemoLedgerPresetTarget, resetKey: string, actorName: string): Promise<CloudResetActionResult> => {
    const nextDataset = targetPreset === 'ringkas' ? createInitialAloraState()
      : targetPreset === 'kaya' ? createRichDemoAloraState()
      : createBlankAloraState(confirmedDataset.companySettings, SEED_USERS);
    if (!assertZeroConservationDrift(nextDataset).ok) {
      return { ok: false, code: 'CONSERVATION_DRIFT', message: 'Dataset tujuan gagal verifikasi neraca Rp 0. Reset dibatalkan.' };
    }
    let res: DemoLedgerResetResult;
    try { res = await options.transport.resetLedger({ resetKey, preset: targetPreset, dataset: nextDataset, actorName }); }
    catch { res = { ok: false, code: 'NETWORK_ERROR' }; }
    if (!res.ok) {
      return res.code === 'INVALID_RESET_KEY'
        ? { ok: false, code: 'INVALID_RESET_KEY', message: 'Kunci reset ditolak oleh server data pabrik. Pastikan Kunci Reset Pengelola Demo benar; data tidak diubah.' }
        : { ok: false, code: 'NETWORK_ERROR', message: 'Koneksi ke server data pabrik terputus. Reset dibatalkan agar data tetap konsisten.' };
    }
    const nextPreset: SimulationPreset = targetPreset === 'kosong' ? null : targetPreset;
    confirmedDataset = nextDataset;
    setState({ cloudStatus: 'synced', cloudVersion: res.version, cloudResetEpoch: res.resetEpoch, cloudUpdatedByName: actorName, cloudUpdatedAt: res.updatedAt, cloudNotice: null });
    options.onApplyRemoteSnapshot({ dataset: nextDataset, preset: nextPreset, bumpEpoch: true, clearAuditQueue: true });
    const label = targetPreset === 'kosong' ? 'Kosong (Mulai dari 0)' : targetPreset === 'kaya' ? 'Dataset Demo Kaya' : 'Dataset Ringkas (Baseline)';
    return { ok: true, message: `Buku besar bersama berhasil direset ke ${label}.`, version: res.version, resetEpoch: res.resetEpoch, preset: nextPreset };
  };

  const checkRemoteMeta = async (): Promise<void> => {
    if (disposed || polling || state.cloudStatus !== 'synced') return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    polling = true;
    try {
      const meta = await options.transport.getMeta();
      if (disposed || state.cloudStatus !== 'synced' || !meta.initialized) return;
      if (meta.version === state.cloudVersion && meta.resetEpoch === state.cloudResetEpoch) return;
      if (hasActiveFormEditInMain()) {
        if (options.getCurrentUserId?.()) {
          try {
            const snap = await options.transport.getLedger();
            if (disposed || state.cloudStatus !== 'synced') return;
            if (snap.initialized) {
              const clean = hydrateAloraDatasetObject(snap.dataset);
              if (isCurrentActorDeactivatedIn(clean)) {
                applyConfirmedSnapshot(snap, clean, false);
                return;
              }
            }
          } catch { /* Fall through to remote_update_while_editing notice */ }
        }
        setState({
          cloudNotice: {
            kind: 'remote_update_while_editing', title: 'Pembaruan Baru Tersedia di Server',
            message: 'Pengguna lain baru saja memperbarui data di server. Ketikan formulir Anda tidak disentuh. Simpan atau salin catatan Anda lalu muat ulang.',
            updatedByName: meta.updatedByName, lastActionLabel: meta.lastActionLabel,
            remoteVersion: meta.version, remoteResetEpoch: meta.resetEpoch, remotePreset: meta.preset, updatedAt: meta.updatedAt,
          },
        });
        return;
      }
      const snap = await options.transport.getLedger();
      if (disposed || state.cloudStatus !== 'synced' || !snap.initialized) return;
      applyConfirmedSnapshot(snap, hydrateAloraDatasetObject(snap.dataset), false);
    } catch { /* Passive poll errors do not disrupt active viewing */ } finally { polling = false; }
  };

  return {
    getState: () => state, getConfirmedDataset: () => confirmedDataset,
    boot: () => hydrateFromServer(true), reload: () => hydrateFromServer(false),
    getSyncSaveBlockReason, commitMutation, requestReset, checkRemoteMeta,
    dismissNotice: () => setState({ cloudNotice: null }), dispose: () => { disposed = true; },
  };
}

export function useDemoLedgerSyncController(options: UseDemoLedgerSyncOptions): DemoLedgerSyncController {
  const defaultTransport = useMemo(() => createSupabaseDemoLedgerTransport(supabase), []);
  const activeTransport = options.customTransport !== undefined ? options.customTransport : defaultTransport;
  const isCloudLedgerActive = activeTransport !== null;
  const [state, setState] = useState<DemoLedgerSessionState>(() => ({
    cloudStatus: isCloudLedgerActive ? 'booting' : 'local',
    cloudVersion: 0, cloudResetEpoch: 0, cloudUpdatedByName: null, cloudUpdatedAt: null, cloudNotice: null,
  }));
  const applySnapRef = useRef(options.onApplyRemoteSnapshot);
  applySnapRef.current = options.onApplyRemoteSnapshot;
  const applyDatasetRef = useRef(options.onApplyDatasetOnly);
  applyDatasetRef.current = options.onApplyDatasetOnly;
  const getCurrentUserIdRef = useRef(options.getCurrentUserId);
  getCurrentUserIdRef.current = options.getCurrentUserId;
  const initialRef = useRef(options.initialDataset);
  const session = useMemo(() => (activeTransport ? createDemoLedgerSession({
    transport: activeTransport, initialDataset: initialRef.current, onStateChange: setState,
    getCurrentUserId: () => getCurrentUserIdRef.current?.() ?? null,
    onApplyRemoteSnapshot: (p) => applySnapRef.current(p), onApplyDatasetOnly: (d) => applyDatasetRef.current(d),
  }) : null), [activeTransport]);

  useEffect(() => {
    if (!session) return;
    void session.boot();
    const onFocus = () => void session.checkRemoteMeta();
    const hasWin = typeof window !== 'undefined';
    const timer = hasWin && typeof window.setInterval === 'function' ? window.setInterval(onFocus, options.pollIntervalMs ?? 5000) : null;
    if (hasWin && typeof window.addEventListener === 'function') window.addEventListener('focus', onFocus);
    return () => {
      session.dispose();
      if (timer !== null && hasWin && typeof window.clearInterval === 'function') window.clearInterval(timer);
      if (hasWin && typeof window.removeEventListener === 'function') window.removeEventListener('focus', onFocus);
    };
  }, [session, options.pollIntervalMs]);

  const getSyncSaveBlockReason = useCallback(() => (session ? session.getSyncSaveBlockReason() : null), [session]);
  const commitCloudMutation = useCallback(
    (next: AloraDataset, actor: CloudLedgerActor, actionLabel: string, unsavedSummary: string, onConfirmedAudit?: () => void): Promise<CloudMutationOutcome> =>
      session ? session.commitMutation(next, actor, actionLabel, unsavedSummary, onConfirmedAudit) : Promise.resolve({ confirmed: true, version: 0 }), [session]);
  const reloadCloudLedger = useCallback(() => (session ? session.reload() : Promise.resolve(false)), [session]);
  const requestCloudDatasetReset = useCallback(
    (targetPreset: DemoLedgerPresetTarget, resetKey: string, actorName: string): Promise<CloudResetActionResult> =>
      session ? session.requestReset(targetPreset, resetKey, actorName)
        : Promise.resolve({ ok: false, code: 'NETWORK_ERROR', message: 'Sinkronisasi server data pabrik tidak aktif.' }), [session]);
  const dismissCloudNotice = useCallback(() => session?.dismissNotice(), [session]);

  return { isCloudLedgerActive, ...state, getSyncSaveBlockReason, commitCloudMutation, reloadCloudLedger, requestCloudDatasetReset, dismissCloudNotice };
}
