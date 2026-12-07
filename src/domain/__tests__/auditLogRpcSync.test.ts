import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuditSyncAlertBanner } from '../../components/shared/AuditSyncAlertBanner';
import { FeedbackBanner } from '../../components/shared/FeedbackBanner';
import { createInitialAloraState } from '../../data/seedIndex';
import { AuditActivityPanel } from '../../features/dashboard/AuditActivityPanel';
import {
  AUDIT_SYNC_QUEUE_STORAGE_KEY, createSupabaseAuditRpcTransport, loadAuditSyncQueue,
  persistAuditSyncQueue, syncAuditEntryViaRpc, toAuditRpcPayload,
  type AuditRpcPayload, type AuditRpcTransport, type AuditSyncQueueItem,
} from '../../services/auditLogSync';
import { isSupabaseConfigured, supabase } from '../../services/supabaseClient';
import { applyAddFabricType } from '../../store/fabricActions';
import { applyAddInventoryItem } from '../../store/inventoryActions';
import type { AloraDataset } from '../../store/storeTypes';
import {
  AloraStoreProvider, useAloraStore, useOptionalAloraStore, type AloraStoreLiveValue,
} from '../../store/useAloraStore';
import type { AuditLogEntry } from '../../types';

interface NodeDirEntry { name: string; isDirectory(): boolean; isFile(): boolean; }
interface NodeFsModule {
  readdirSync(dir: string, options: { withFileTypes: true }): NodeDirEntry[];
  readFileSync(filePath: string, encoding: 'utf8'): string;
}
interface NodePathModule {
  dirname(filePath: string): string;
  join(...segments: string[]): string;
  resolve(...segments: string[]): string;
}
interface NodeUrlModule { fileURLToPath(url: string): string; }

async function importNodeBuiltin<T>(specifier: string): Promise<T> {
  return (await import(/* @vite-ignore */ specifier)) as T;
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
    value: { localStorage: storage, sessionStorage: storage },
    configurable: true,
    writable: true,
  });
  return mem;
}

function makeSampleAudit(id = 'aud-test-01'): AuditLogEntry {
  return {
    id, actorName: 'Budi Santoso', actorRole: 'admin_gudang', actionCode: 'ADD_FABRIC_TYPE',
    entityType: 'fabric_types', entityId: 'ft-test-01',
    summary: 'Tambah jenis bahan RTWL (Rayon Twill)', createdAt: '2026-12-07T10:15:30+07:00',
  };
}

function renderInStore(
  dataset: AloraDataset, userId: string, transport: AuditRpcTransport | null,
  el: React.ReactElement, queue: AuditSyncQueueItem[] = []
): string {
  const entries: Array<[string, string]> = [
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', userId],
  ];
  if (queue.length > 0) entries.push([AUDIT_SYNC_QUEUE_STORAGE_KEY, JSON.stringify(queue)]);
  installFakeWindow(entries);
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, { auditRpcTransport: transport, children: el }));
}

describe('R1–R4: Audit Log SECURITY DEFINER RPC Sync, Error Surfacing & Verify SQL', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('R1 & R4: validates migration SQL, schema.sql Section 12, and read-only verify.sql contracts', async () => {
    const [fs, path, url] = await Promise.all([
      importNodeBuiltin<NodeFsModule>('node:fs'),
      importNodeBuiltin<NodePathModule>('node:path'),
      importNodeBuiltin<NodeUrlModule>('node:url'),
    ]);
    const repoRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');
    const migrationSql = fs.readFileSync(path.join(repoRoot, 'supabase/migrations/20261207_record_audit_log_rpc.sql'), 'utf8');
    const schemaSql = fs.readFileSync(path.join(repoRoot, 'supabase/schema.sql'), 'utf8');
    const verifySql = fs.readFileSync(path.join(repoRoot, 'supabase/verify.sql'), 'utf8');

    for (const sql of [migrationSql, schemaSql]) {
      for (const snippet of [
        'CREATE OR REPLACE FUNCTION public.record_audit_log(',
        'actor_name TEXT,', 'actor_role TEXT,', 'action_code TEXT,',
        'entity_type TEXT,', 'entity_id TEXT,', 'summary TEXT',
        'RETURNS UUID', 'SECURITY DEFINER', 'SET search_path = public, pg_temp',
        "USING ERRCODE = '22023'",
        'REVOKE ALL ON FUNCTION public.record_audit_log(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;',
        'GRANT EXECUTE ON FUNCTION public.record_audit_log(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;',
      ]) {
        expect(sql).toContain(snippet);
      }
      expect(sql).not.toMatch(/GRANT\s+(?:ALL|INSERT|SELECT|UPDATE|DELETE)\s+ON\s+(?:TABLE\s+)?public\./i);
      expect(sql).not.toMatch(/CREATE\s+POLICY\b[^;]*?\bTO\s+anon\b/i);
    }

    expect((schemaSql.match(/CREATE TABLE IF NOT EXISTS public\./g) ?? []).length).toBe(28);
    expect((schemaSql.match(/CREATE POLICY\s+\w+\s+ON\s+public\./g) ?? []).length).toBe(78);

    const verifySqlStripped = verifySql.replace(/--.*$/gm, '').replace(/'[^']*'/g, "''");
    expect(verifySqlStripped).not.toMatch(/\b(CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|TRUNCATE|GRANT|REVOKE)\b/i);
    expect(verifySqlStripped.match(/;/g) ?? []).toHaveLength(1);
    for (const key of [
      'public_tables_count', 'rls_enabled_tables', 'total_policies_count',
      'permissive_all_true_policies', 'key_columns_present', 'qc_in_process_logs_exists',
      'audit_logs_row_count', 'chk_fabric_rolls_status_9', 'chk_production_spk_status_7',
      'chk_grade_b_reason_4', 'chk_grade_b_reason_breakdown_jsonb_4',
      'chk_sj_retur_settlement_and_zero', 'rpc_record_audit_log_security',
    ]) {
      expect(verifySql).toContain(`'${key}'`);
    }
  });

  it('R2: guards test-mode Supabase client, enforces zero .from(audit_logs).insert in src/, and validates 6-field RPC transport', async () => {
    expect(isSupabaseConfigured).toBe(false);
    expect(supabase).toBeNull();
    expect(createSupabaseAuditRpcTransport(null)).toBeNull();

    const [fs, path, url] = await Promise.all([
      importNodeBuiltin<NodeFsModule>('node:fs'),
      importNodeBuiltin<NodePathModule>('node:path'),
      importNodeBuiltin<NodeUrlModule>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const hits: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === '__tests__') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
          if (/\.from\(\s*['"]audit_logs['"]\s*\)[\s\S]{0,80}\.insert\s*\(/.test(fs.readFileSync(full, 'utf8'))) {
            hits.push(full);
          }
        }
      }
    };
    walk(srcRoot);
    expect(hits).toEqual([]);

    const entry = makeSampleAudit();
    const payload = toAuditRpcPayload(entry);
    expect(Object.keys(payload).sort()).toEqual([
      'action_code', 'actor_name', 'actor_role', 'entity_id', 'entity_type', 'summary',
    ]);

    const receivedPayloads: AuditRpcPayload[] = [];
    const okRes = await syncAuditEntryViaRpc(async (p) => {
      receivedPayloads.push(p);
      return { data: '95a7c884-705f-4e2b-ad6a-40fe67fcf301', error: null };
    }, entry);
    expect(okRes).toEqual({ ok: true, remoteId: '95a7c884-705f-4e2b-ad6a-40fe67fcf301' });
    expect(receivedPayloads).toEqual([payload]);

    expect((await syncAuditEntryViaRpc(async () => ({ data: '   ', error: null }), entry)).ok).toBe(false);
    expect(
      await syncAuditEntryViaRpc(async () => ({ data: null, error: { message: 'permission denied', code: '42501' } }), entry)
    ).toEqual({ ok: false, errorMessage: 'permission denied', errorCode: '42501' });
  });

  it('R2: emits audit logs on addFabricType & addInventoryItem and dispatches exact 6-field RPC via provider commit', async () => {
    const seed = createInitialAloraState();
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;
    const invUser = seed.users.find((u) => u.role === 'admin_inventory')!;

    const legacyFt = applyAddFabricType(seed, 'LN99', 'Linen Uji', 'Deskripsi');
    expect([legacyFt.ok, legacyFt.data!.next.auditLogs.length]).toEqual([true, seed.auditLogs.length]);

    const legacyInv = applyAddInventoryItem(seed, {
      skuCode: 'ACC-LEG-99', name: 'Benang Legacy', category: 'aksesoris', unit: 'cones', minStock: 10, unitPriceRp: 12_000,
    });
    expect([legacyInv.ok, legacyInv.data!.next.auditLogs.length]).toEqual([true, seed.auditLogs.length]);

    const ftWithActor = applyAddFabricType(seed, 'CRK9', 'Crinkle Airflow', 'Bahan ringan', gudang);
    expect(ftWithActor.data!.next.auditLogs[0]).toMatchObject({
      actorName: gudang.fullName, actorRole: gudang.role, actionCode: 'ADD_FABRIC_TYPE',
      entityType: 'fabric_types', entityId: ftWithActor.data!.fabricType.id,
      summary: 'Tambah jenis bahan CRK9 (Crinkle Airflow)',
    });

    const invWithActor = applyAddInventoryItem(seed, {
      skuCode: 'ACC-ZIP-99', name: 'Resleting Jepang 50cm', category: 'aksesoris', unit: 'pcs', minStock: 50, unitPriceRp: 2_500,
    }, invUser);
    expect(invWithActor.data!.next.auditLogs[0]).toMatchObject({
      actorName: invUser.fullName, actorRole: invUser.role, actionCode: 'ADD_INVENTORY_ITEM',
      entityType: 'inventory_items', entityId: invWithActor.data!.item.id,
      summary: 'Tambah barang baru ACC-ZIP-99 — Resleting Jepang 50cm',
    });

    const capturedCalls: AuditRpcPayload[] = [];
    const spyTransport: AuditRpcTransport = async (p) => {
      capturedCalls.push(p);
      return { data: '11111111-2222-3333-4444-555555555555', error: null };
    };

    let gudangStore: AloraStoreLiveValue | null = null;
    renderInStore(seed, gudang.id, spyTransport, React.createElement(() => { gudangStore = useAloraStore(); return null; }));
    expect(gudangStore!.addFabricType('SILK8', 'Silk Satin').ok).toBe(true);

    let invStore: AloraStoreLiveValue | null = null;
    renderInStore(seed, invUser.id, spyTransport, React.createElement(() => { invStore = useAloraStore(); return null; }));
    expect(invStore!.addInventoryItem({
      skuCode: 'SP-JRM-09', name: 'Jarum Jahit DBx1', category: 'sparepart', unit: 'pak', minStock: 5, unitPriceRp: 18_000,
    }).ok).toBe(true);

    await Promise.resolve();
    expect(capturedCalls).toHaveLength(2);
    expect(capturedCalls[0]).toMatchObject({
      actor_name: gudang.fullName, actor_role: 'admin_gudang', action_code: 'ADD_FABRIC_TYPE',
      entity_type: 'fabric_types', summary: 'Tambah jenis bahan SILK8 (Silk Satin)',
    });
    expect(capturedCalls[1]).toMatchObject({
      actor_name: invUser.fullName, actor_role: 'admin_inventory', action_code: 'ADD_INVENTORY_ITEM',
      entity_type: 'inventory_items', summary: 'Tambah barang baru SP-JRM-09 — Jarum Jahit DBx1',
    });
  });

  it('R3: surfaces alert, suppresses green toast on failing/in-flight RPC, retries failed queue, and shows green toast on success', async () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const failedEntry = makeSampleAudit('aud-fail-1');
    const pendingEntry = makeSampleAudit('aud-pend-1');

    installFakeWindow([]);
    const failedQueue: AuditSyncQueueItem[] = [{
      entry: failedEntry, status: 'failed', errorMessage: 'RPC record_audit_log gagal: jaringan terputus',
      attempts: 1, updatedAt: '2026-12-07T10:16:00+07:00',
    }];
    persistAuditSyncQueue(failedQueue);
    expect(loadAuditSyncQueue()).toEqual(failedQueue);

    let retryCalls = 0;
    const retryTransport: AuditRpcTransport = async () => {
      retryCalls += 1;
      return { data: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', error: null };
    };

    let failedStoreRef: AloraStoreLiveValue | null = null;
    const FailedProbe: React.FC = () => {
      failedStoreRef = useAloraStore();
      return React.createElement(
        React.Fragment, null,
        React.createElement(AuditSyncAlertBanner),
        React.createElement(FeedbackBanner, { feedback: { ok: true, text: 'Jenis bahan berhasil ditambahkan.' }, onDismiss: vi.fn() }),
        React.createElement(FeedbackBanner, { feedback: { ok: false, text: 'Validasi lokal gagal.' }, onDismiss: vi.fn() }),
        React.createElement(AuditActivityPanel, {
          auditLogs: [failedEntry, pendingEntry, ...seed.auditLogs.slice(0, 1)],
          unsyncedStatusById: { [pendingEntry.id]: 'pending' },
        })
      );
    };

    const failedHtml = renderInStore(seed, owner.id, retryTransport, React.createElement(FailedProbe), failedQueue);
    for (const token of [
      'role="alert"', 'aria-live="assertive"', 'RPC record_audit_log gagal: jaringan terputus',
      'Coba Kirim Ulang', 'ADD_FABRIC_TYPE', 'Budi Santoso', 'Gagal Sinkron', 'Menunggu Sinkron', 'Validasi lokal gagal.',
    ]) {
      expect(failedHtml).toContain(token);
    }
    expect(failedHtml).not.toContain('Jenis bahan berhasil ditambahkan.');

    await failedStoreRef!.retryFailedAuditSync();
    expect(retryCalls).toBe(1);

    const pendingQueue: AuditSyncQueueItem[] = [{ entry: pendingEntry, status: 'pending', attempts: 1, updatedAt: '2026-12-07T10:16:00+07:00' }];
    const pendingHtml = renderInStore(
      seed, owner.id, retryTransport,
      React.createElement(FeedbackBanner, { feedback: { ok: true, text: 'Menunggu server' }, onDismiss: vi.fn() }),
      pendingQueue
    );
    expect(pendingHtml).toBe('');

    const okHtml = renderInStore(
      seed, owner.id, retryTransport,
      React.createElement(
        React.Fragment, null,
        React.createElement(AuditSyncAlertBanner),
        React.createElement(FeedbackBanner, { feedback: { ok: true, text: 'Jenis bahan berhasil ditambahkan.' }, onDismiss: vi.fn() })
      ),
      []
    );
    expect(okHtml).not.toContain('Sinkronisasi Audit ke Server Gagal');
    expect(okHtml).toContain('role="status"');
    expect(okHtml).toContain('Jenis bahan berhasil ditambahkan.');

    let outsideCtx: AloraStoreLiveValue | null | undefined;
    renderToStaticMarkup(React.createElement(() => { outsideCtx = useOptionalAloraStore(); return null; }));
    expect(outsideCtx).toBeNull();
  });

  it('RV-01, RV-02 & RV-03: redacts Rp in AuditSyncAlertBanner for 0%-Rp roles, resumes hydrated pending queue on mount, and retains failed entries from live actions', async () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const produksi = seed.users.find((u) => u.role === 'admin_produksi')!;
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;

    // RV-01: 0%-Rp role never sees Rp amounts in AuditSyncAlertBanner; Owner sees full summary
    const financialFailedQueue: AuditSyncQueueItem[] = [{
      entry: {
        ...makeSampleAudit('aud-fin-leak-1'), actionCode: 'REMOVE_DEFECTIVE_ROLL_VALUE',
        summary: 'Scan reject ALR-R-000102 (Harga Rp 28.500/yd) • Nilai dikeluarkan dari buku: Rp 2.280.000',
      },
      status: 'failed', errorMessage: 'Gagal sinkron entri senilai Rp 2.280.000',
      attempts: 1, updatedAt: '2026-12-07T10:20:00+07:00',
    }];
    const nopTransport: AuditRpcTransport = async () => ({ data: '11111111-1111-1111-1111-111111111111', error: null });
    const prodAlertHtml = renderInStore(seed, produksi.id, nopTransport, React.createElement(AuditSyncAlertBanner), financialFailedQueue);
    expect(prodAlertHtml).toContain('[Nominal Disembunyikan]');
    expect(prodAlertHtml).not.toContain('2.280.000');
    expect(prodAlertHtml).not.toContain('28.500');
    const ownerAlertHtml = renderInStore(seed, owner.id, nopTransport, React.createElement(AuditSyncAlertBanner), financialFailedQueue);
    expect(ownerAlertHtml).toContain('Rp 2.280.000');

    // RV-03: Drive an audited store action through a live failing AuditRpcTransport -> retained as 'failed'
    const failingTransport: AuditRpcTransport = async () => ({ data: null, error: { message: 'timeout jaringan RPC', code: '504' } });
    let liveFailStore: AloraStoreLiveValue | null = null;
    renderInStore(seed, gudang.id, failingTransport, React.createElement(() => { liveFailStore = useAloraStore(); return null; }), []);
    expect(liveFailStore!.addFabricType('FAIL9', 'Rayon Gagal Sinkron').ok).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const persistedAfterFail = loadAuditSyncQueue();
    expect(persistedAfterFail).toHaveLength(1);
    expect([persistedAfterFail[0].status, persistedAfterFail[0].errorMessage, persistedAfterFail[0].entry.actionCode]).toEqual([
      'failed', 'timeout jaringan RPC', 'ADD_FABRIC_TYPE',
    ]);

    // RV-02: Hydrated 'pending' entry left over from mid-flight reload resumes cleanly and clears deadlock
    const orphanedPending: AuditSyncQueueItem[] = [{
      entry: makeSampleAudit('aud-orphan-pend-1'), status: 'pending', attempts: 1, updatedAt: '2026-12-07T10:22:00+07:00',
    }];
    const resumedPayloads: AuditRpcPayload[] = [];
    const resumeOkTransport: AuditRpcTransport = async (p) => {
      resumedPayloads.push(p);
      return { data: '99999999-8888-7777-6666-555555555555', error: null };
    };
    let resumeStore: AloraStoreLiveValue | null = null;
    renderInStore(seed, owner.id, resumeOkTransport, React.createElement(() => { resumeStore = useAloraStore(); return null; }), orphanedPending);
    await resumeStore!.resumePendingAuditSync();
    expect(resumedPayloads).toHaveLength(1);
    expect(resumedPayloads[0].action_code).toBe('ADD_FABRIC_TYPE');
    expect(loadAuditSyncQueue()).toEqual([]);
  });
});
