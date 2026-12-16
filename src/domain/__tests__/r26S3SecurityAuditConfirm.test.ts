import type { SupabaseClient } from '@supabase/supabase-js';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import s3SqlSrc from '../../../supabase/migrations/20261216180000_s3_safe_go_live_auth_cutover.sql?raw';
import schemaSqlSrc from '../../../supabase/schema.sql?raw';
import { AuditSyncAlertBanner } from '../../components/shared/AuditSyncAlertBanner';
import {
  IS_SUPABASE_AUTH_ENABLED, WEAK_DEMO_PINS, auditGoLiveSecurityReadiness,
  parseSupabaseAuthEnabledFlag, resolveEffectiveSupabaseAuthEnabled,
} from '../../config/runtimeMode';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS } from '../../data/seedIndex';
import { getReconciledAssetDisplayBuckets } from '../valuationEngine';
import { GoLiveSecurityGateCard } from '../../features/auth/GoLiveSecurityGateCard';
import { LoginPage } from '../../features/auth/LoginPage';
import { AuditActivityPanel } from '../../features/dashboard/AuditActivityPanel';
import { SpkPipelineAndAuditPanel } from '../../features/dashboard/SpkPipelineAndAuditPanel';
import {
  AUDIT_SYNC_QUEUE_STORAGE_KEY, isStrictlyFinancialAuditEntry,
  redactFinancialAuditSummary, type AuditSyncQueueItem,
} from '../../services/auditLogSync';
import { assertZeroConservationDrift } from '../../services/demoLedgerSync';
import {
  hydrateSupabaseAuthSession, signInWithSupabasePassword,
  signOutSupabaseSession, stripPlaintextPinsForAuthCutover,
} from '../../services/supabaseAuthBridge';
import {
  DEV_SESSION_EVICTED_MESSAGE, getCloudLoginBlockReason,
  matchHybridUserLogin, resolveActiveSessionGuard,
} from '../../store/authSessionHelpers';
import { SESSION_USER_KEY, STORAGE_KEY } from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider, useAloraStore } from '../../store/useAloraStore';
import { applyCreateUserAccount, applyResetUserPin } from '../../store/userManagementActions';
import { getCachedFactoryValuation } from '../../store/valuationMemoCache';
import type { AuditLogEntry, UserProfile, UserRole } from '../../types';
import {
  findNodes, fireChange, fireSubmit, getTreeText, makeMemoryWindow, mountReactTree, setMockWindow,
} from './reactTestHost';

interface NodeDirEntry { name: string; isDirectory(): boolean; isFile(): boolean; }
interface NodeFs { readdirSync(d: string, o: { withFileTypes: true }): NodeDirEntry[]; readFileSync(p: string, e: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...s: string[]): string; relative(a: string, b: string): string; resolve(...s: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importBuiltin = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;
const origWindow = (globalThis as { window?: unknown }).window;
const unescapeHtml = (html: string): string => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
const flushAsync = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
};

function makeMockSupabaseClient(opts: {
  signInResult?: { user: { id: string; email: string } | null; error: { message: string } | null };
  sessionUser?: { id: string; email: string } | null;
  profileData?: Record<string, unknown> | null;
}) {
  const signInWithPassword = vi.fn(async () => ({
    data: { user: opts.signInResult?.user ?? null, session: null },
    error: opts.signInResult?.error ?? null,
  }));
  const signOut = vi.fn(async () => ({ error: null }));
  const getSession = vi.fn(async () => ({
    data: { session: opts.sessionUser ? { user: opts.sessionUser } : null },
    error: null,
  }));
  const rpc = vi.fn(async (fn: string) =>
    fn === 'get_authenticated_profile' ? { data: opts.profileData ?? null, error: null } : { data: null, error: null },
  );
  return {
    client: { auth: { signInWithPassword, signOut, getSession }, rpc } as unknown as SupabaseClient,
    spies: { signInWithPassword, signOut, getSession, rpc },
  };
}

function makeAuditEntry(id: string, actionCode: string, summary: string, actorRole: UserRole = 'admin_finance'): AuditLogEntry {
  return {
    id, actorName: 'Budi Finance', actorRole, actionCode,
    entityType: 'ledger', entityId: `ent-${id}`, summary, createdAt: '2026-12-16T10:00:00+07:00',
  };
}

function collectFiles(fs: NodeFs, path: NodePath, dir: string, skipTests: boolean): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipTests && entry.name === '__tests__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(fs, path, full, skipTests));
    else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name) && (!skipTests || !/\.test\.(ts|tsx)$/.test(entry.name))) out.push(full);
  }
  return out;
}

const LoginOrSessionProbe: React.FC = () => {
  const { currentUser } = useAloraStore();
  return currentUser
    ? React.createElement('div', { 'data-testid': 'authed-user' }, `${currentUser.fullName}:${currentUser.role}`)
    : React.createElement(LoginPage, { quietBoot: false });
};

afterEach(() => { setMockWindow(origWindow); });

describe('S3 Security, Audit Privacy & Cutover Acceptance Suite (F-17 & F-18)', () => {
  it('F-17 S3a: disarms bricking SQL trap, enforces expanded WEAK_DEMO_PINS, evicts isDevSession, and hardens SQL', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;

    const cardDefaultHtml = unescapeHtml(renderToStaticMarkup(React.createElement(GoLiveSecurityGateCard, {
      users: seed.users, companySettings: seed.companySettings, isCloudLedgerActive: false,
      onUpdateCompanySettings: () => ({ ok: true, message: 'ok' }), onJumpToUsers: () => undefined, onFeedback: () => undefined,
    })));
    expect(cardDefaultHtml).not.toContain('set_go_live_security_mode(TRUE, TRUE');
    expect(cardDefaultHtml).not.toContain('Salin Perintah SQL Tahap 2');
    expect(cardDefaultHtml).toContain("SELECT alora_demo.set_go_live_security_mode(TRUE, FALSE, 'Owner Demo Lock');");
    expect(cardDefaultHtml).toContain('Salin Perintah SQL Tahap 1');
    expect(cardDefaultHtml).toContain('require_authenticated_rpc = TRUE');
    expect(cardDefaultHtml).toContain('VITE_ENABLE_SUPABASE_AUTH=true');

    const cardAuthHtml = unescapeHtml(renderToStaticMarkup(React.createElement(GoLiveSecurityGateCard, {
      users: seed.users, companySettings: seed.companySettings, isCloudLedgerActive: true, supabaseAuthEnabled: true,
      onUpdateCompanySettings: () => ({ ok: true, message: 'ok' }), onJumpToUsers: () => undefined, onFeedback: () => undefined,
    })));
    expect(cardAuthHtml).toContain("SELECT alora_demo.set_go_live_security_mode(TRUE, TRUE, 'Owner Cutover');");
    expect(cardAuthHtml).toContain('Salin Perintah SQL Tahap 2');

    const expectedWeak = ['0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '1234', '4321'];
    for (const pin of expectedWeak) expect(WEAK_DEMO_PINS.has(pin)).toBe(true);

    const lockedState: AloraDataset = { ...seed, companySettings: { ...seed.companySettings, goLiveLockdown: true } };
    for (const weakPin of expectedWeak) {
      expect(applyCreateUserAccount(lockedState, owner, {
        fullName: 'Staf Uji', identifier: 'stafuji', role: 'admin_gudang', pinCode: weakPin,
      }).ok).toBe(false);
      expect(applyResetUserPin(lockedState, owner, { userId: gudang.id, newPinCode: weakPin }).ok).toBe(false);
    }
    expect(applyCreateUserAccount(lockedState, owner, {
      fullName: 'Staf Kuat', identifier: 'stafkuat', role: 'admin_gudang', pinCode: '5829',
    }).ok).toBe(true);
    expect(applyResetUserPin(lockedState, owner, { userId: gudang.id, newPinCode: '7391' }).ok).toBe(true);

    expect(resolveActiveSessionGuard({
      currentUserId: owner.id, users: seed.users, isCloudLedgerActive: false, cloudStatus: 'local',
      isDevSession: true, effectiveDevToolsEnabled: false,
    })).toEqual({ activeUser: null, shouldEvictSession: true, logoutNotice: DEV_SESSION_EVICTED_MESSAGE });

    expect(resolveActiveSessionGuard({
      currentUserId: owner.id, users: seed.users, isCloudLedgerActive: true, cloudStatus: 'synced',
      isDevSession: true, effectiveDevToolsEnabled: true, isSupabaseAuthEnabled: true,
    })).toEqual({ activeUser: null, shouldEvictSession: true, logoutNotice: DEV_SESSION_EVICTED_MESSAGE });

    const uuidMatch = resolveActiveSessionGuard({
      currentUserId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', users: seed.users, isCloudLedgerActive: true, cloudStatus: 'synced',
      isDevSession: false, effectiveDevToolsEnabled: false, isSupabaseAuthEnabled: true, authenticatedAuthEmail: owner.email,
      authoritativeUser: { ...owner, id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', role: 'owner', extraCapabilities: ['admin_finance'] },
    });
    expect(uuidMatch.shouldEvictSession).toBe(false);
    expect(uuidMatch.activeUser?.extraCapabilities).toEqual(['admin_finance']);

    expect(schemaSqlSrc).toContain('default_warehouse_id TEXT');
    expect(schemaSqlSrc).toContain('assigned_warehouse_ids TEXT[]');
    expect(schemaSqlSrc).toMatch(/CREATE OR REPLACE FUNCTION public\.current_user_role\(\)[\s\S]*?SET search_path = public, pg_temp/);
    expect(schemaSqlSrc).toMatch(/CREATE OR REPLACE FUNCTION public\.has_capability\(target_role TEXT\)[\s\S]*?SET search_path = public, pg_temp/);
    expect(s3SqlSrc).toContain('CUTOVER_BLOCKED_NO_AUTH_OWNER');
    expect(s3SqlSrc).toContain('public.get_authenticated_profile()');
    expect(s3SqlSrc).toContain('REVOKE ALL ON FUNCTION public.get_authenticated_profile() FROM PUBLIC, anon');
    expect(s3SqlSrc).toContain('GRANT EXECUTE ON FUNCTION public.get_authenticated_profile() TO authenticated');
    expect(s3SqlSrc).toContain('alora_demo.set_demo_reset_lock');
    expect(s3SqlSrc).toContain('alora_demo.scrub_dataset_pins');
    expect(s3SqlSrc).toContain('v_actor_role := v_profile_role');
  });

  it('F-17 S3b: keeps demo PIN & dev/9999 active when flag is false, and exercises mocked SupabaseClient auth & LoginPage cutover', async () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    expect(parseSupabaseAuthEnabledFlag(undefined)).toBe(false);
    expect(parseSupabaseAuthEnabledFlag(null)).toBe(false);
    expect(parseSupabaseAuthEnabledFlag('false')).toBe(false);
    expect(parseSupabaseAuthEnabledFlag('true')).toBe(true);
    expect(IS_SUPABASE_AUTH_ENABLED).toBe(false);
    expect(resolveEffectiveSupabaseAuthEnabled(true, false)).toBe(false);
    expect(resolveEffectiveSupabaseAuthEnabled(true, true)).toBe(true);

    expect(matchHybridUserLogin(seed.users, 'salas', '1111').kind).toBe('user');
    expect(matchHybridUserLogin(seed.users, 'dev', '9999', { devPanelEnabled: true }).kind).toBe('dev');
    expect(matchHybridUserLogin(seed.users, 'dev', '9999', { devPanelEnabled: true, supabaseAuthEnabled: true }).kind).toBe('error');

    const scrubbed = stripPlaintextPinsForAuthCutover(seed.users);
    expect(scrubbed.every((u) => u.pinCode === '')).toBe(true);
    expect(seed.users.some((u) => u.pinCode !== '')).toBe(true);

    const authAudit = auditGoLiveSecurityReadiness({
      users: scrubbed, companySettings: { ...seed.companySettings, goLiveLockdown: true },
      buildDevFlag: false, isCloudLedgerActive: true, supabaseAuthEnabled: true,
    });
    expect(authAudit.weakPinUsers).toEqual([]);
    expect(authAudit.readyForGoLive).toBe(true);
    expect(authAudit.checklist.find((c) => c.id === 'supabase_auth_cutover')?.passed).toBe(true);
    expect(getCloudLoginBlockReason({
      isCloudLedgerActive: true, cloudStatus: 'offline_error', cloudVersion: 0,
      isSupabaseAuthEnabled: true, hasAuthenticatedSupabaseSession: false, cloudAuthError: true,
    })).toBeNull();

    const authUuid = '11111111-2222-3333-4444-555555555555';
    const goodMock = makeMockSupabaseClient({
      signInResult: { user: { id: authUuid, email: owner.email }, error: null },
      sessionUser: { id: authUuid, email: owner.email },
      profileData: {
        id: authUuid, email: owner.email, username: 'salas', fullName: owner.fullName,
        role: 'owner', extraCapabilities: ['admin_finance'], assignedWarehouseIds: [], isActive: true,
      },
    });
    const signInRes = await signInWithSupabasePassword(goodMock.client, scrubbed, 'salas', 'Rahasia123');
    expect(signInRes.ok).toBe(true);
    expect(signInRes.data?.user.role).toBe('owner');
    expect(signInRes.data?.user.extraCapabilities).toEqual(['admin_finance']);
    expect(goodMock.spies.signInWithPassword).toHaveBeenCalledWith({ email: 'salas@internal.aloragarment.id', password: 'Rahasia123' });

    const badProfileMock = makeMockSupabaseClient({
      signInResult: { user: { id: authUuid, email: owner.email }, error: null },
      sessionUser: { id: authUuid, email: owner.email },
      profileData: null,
    });
    expect((await signInWithSupabasePassword(badProfileMock.client, scrubbed, owner.email, 'Rahasia123')).ok).toBe(false);
    expect(badProfileMock.spies.signOut).toHaveBeenCalledTimes(1);

    expect((await hydrateSupabaseAuthSession(goodMock.client, scrubbed)).authenticated).toBe(true);
    const hydBad = await hydrateSupabaseAuthSession(badProfileMock.client, scrubbed);
    expect(hydBad.authenticated).toBe(false);
    expect(hydBad.notice).toContain('profil server');
    await signOutSupabaseSession(goodMock.client);
    expect(goodMock.spies.signOut).toHaveBeenCalledTimes(1);

    setMockWindow(makeMemoryWindow({ [STORAGE_KEY]: JSON.stringify(seed) }));
    const failMock = makeMockSupabaseClient({ signInResult: { user: null, error: { message: 'Invalid login credentials' } }, sessionUser: null });
    const cutoverFailTree = mountReactTree(React.createElement(AloraStoreProvider, {
      auditRpcTransport: null, demoLedgerTransport: null, devPanelEnabled: true,
      supabaseAuthEnabled: true, supabaseAuthClient: failMock.client,
      children: React.createElement(LoginOrSessionProbe),
    }));
    await flushAsync();
    expect(findNodes(cutoverFailTree.root, (n) => n.type === 'form')[0].props['data-auth-mode']).toBe('supabase');
    expect(getTreeText(cutoverFailTree.root)).toContain('Kata Sandi');
    expect(getTreeText(cutoverFailTree.root)).not.toContain('PIN / Kata Sandi');
    fireChange(findNodes(cutoverFailTree.root, (n) => n.type === 'input' && n.props.id === 'alora-login-email')[0], 'salas');
    fireChange(findNodes(cutoverFailTree.root, (n) => n.type === 'input' && n.props.id === 'alora-login-pin')[0], 'SalahBanget');
    fireSubmit(findNodes(cutoverFailTree.root, (n) => n.type === 'form')[0]);
    await flushAsync();
    expect(failMock.spies.signInWithPassword).toHaveBeenCalledTimes(1);
    expect(getTreeText(cutoverFailTree.root)).toContain('Username/email atau kata sandi salah');
    cutoverFailTree.unmount();

    const externalAuthUuid = '99999999-8888-7777-6666-555555555555';
    const okLoginMock = makeMockSupabaseClient({
      signInResult: { user: { id: externalAuthUuid, email: 'baru@aloragarment.id' }, error: null }, sessionUser: null,
      profileData: { id: externalAuthUuid, email: 'baru@aloragarment.id', username: 'baru', fullName: 'Staf Auth Baru', role: 'admin_finance', extraCapabilities: [], assignedWarehouseIds: [], isActive: true },
    });
    const cutoverOkTree = mountReactTree(React.createElement(AloraStoreProvider, {
      auditRpcTransport: null, demoLedgerTransport: null, devPanelEnabled: false,
      supabaseAuthEnabled: true, supabaseAuthClient: okLoginMock.client,
      children: React.createElement(LoginOrSessionProbe),
    }));
    await flushAsync();
    fireChange(findNodes(cutoverOkTree.root, (n) => n.type === 'input' && n.props.id === 'alora-login-email')[0], 'baru@aloragarment.id');
    fireChange(findNodes(cutoverOkTree.root, (n) => n.type === 'input' && n.props.id === 'alora-login-pin')[0], 'Rahasia123');
    fireSubmit(findNodes(cutoverOkTree.root, (n) => n.type === 'form')[0]);
    await flushAsync();
    expect(getTreeText(cutoverOkTree.root)).toContain('Staf Auth Baru:admin_finance');
    cutoverOkTree.unmount();

    setMockWindow(makeMemoryWindow({ [STORAGE_KEY]: JSON.stringify(seed) }));
    const demoTree = mountReactTree(React.createElement(AloraStoreProvider, {
      auditRpcTransport: null, demoLedgerTransport: null, devPanelEnabled: true, supabaseAuthEnabled: false,
      children: React.createElement(LoginOrSessionProbe),
    }));
    expect(findNodes(demoTree.root, (n) => n.type === 'form')[0].props['data-auth-mode']).toBe('demo');
    expect(getTreeText(demoTree.root)).toContain('PIN / Kata Sandi');
    fireChange(findNodes(demoTree.root, (n) => n.type === 'input' && n.props.id === 'alora-login-email')[0], 'salas');
    fireChange(findNodes(demoTree.root, (n) => n.type === 'input' && n.props.id === 'alora-login-pin')[0], '1111');
    fireSubmit(findNodes(demoTree.root, (n) => n.type === 'form')[0]);
    expect(getTreeText(demoTree.root)).toContain(`${owner.fullName}:owner`);
    demoTree.unmount();
  });

  it('F-18 6-Role Privacy Sweep: redacts new R25 actions, reason suffixes, banner errors/counts & defaults showFinancials=false', () => {
    const rich = createRichDemoAloraState();
    expect(isStrictlyFinancialAuditEntry({ actionCode: 'ADJUST_INVENTORY_ITEM_PRICE', summary: 'x' })).toBe(true);
    expect(isStrictlyFinancialAuditEntry({ actionCode: 'CORRECT_ROLL_PRICE', summary: 'x' })).toBe(true);
    expect(isStrictlyFinancialAuditEntry({ actionCode: 'SETTLE_ROLL_PRICE', summary: 'Harga faktur Rp 35.000/yd' })).toBe(true);

    const redactedNote = redactFinancialAuditSummary(
      'Koreksi harga kain Rp 45.000/yd (+12%) — alasan diskon supplier khusus | Alasan: nota revisi Rp 50.000',
      false,
    );
    expect(redactedNote).not.toContain('45.000');
    expect(redactedNote).not.toContain('50.000');
    expect(redactedNote).not.toContain('12%');
    expect(redactedNote).not.toContain('diskon supplier');
    expect(redactedNote).toContain('[Nominal Disembunyikan]');
    expect(redactedNote).toContain('[Keterangan Finansial Disembunyikan]');

    const finOnlyQueue: AuditSyncQueueItem[] = [
      { entry: makeAuditEntry('f1', 'COMMIT_PAYROLL', 'Commit payroll Rp 4.500.000 — periode Desember'), status: 'failed', errorMessage: 'Gagal simpan payroll Rp 4.500.000', attempts: 1, updatedAt: '2026-12-16T10:00:00+07:00' },
      { entry: makeAuditEntry('f2', 'SETTLE_ROLL_PRICE', 'Pelunasan roll Rp 42.000/yd — nota supplier'), status: 'failed', errorMessage: 'Error faktur Rp 42.000', attempts: 1, updatedAt: '2026-12-16T10:00:00+07:00' },
    ];
    const renderBanner = (user: UserProfile, queue: AuditSyncQueueItem[]): string => {
      setMockWindow(makeMemoryWindow({ [STORAGE_KEY]: JSON.stringify(rich), [SESSION_USER_KEY]: user.id, [AUDIT_SYNC_QUEUE_STORAGE_KEY]: JSON.stringify(queue) }));
      return renderToStaticMarkup(React.createElement(AloraStoreProvider, {
        auditRpcTransport: async () => ({ data: 'remote-ok', error: null }), demoLedgerTransport: null, children: React.createElement(AuditSyncAlertBanner),
      }));
    };

    const nonFinanceRoles: UserRole[] = ['koordinator_produksi', 'admin_gudang', 'admin_produksi', 'admin_inventory'];
    for (const role of nonFinanceRoles) expect(renderBanner(rich.users.find((u) => u.role === role)!, finOnlyQueue)).toBe('');

    const mixedQueue: AuditSyncQueueItem[] = [
      ...finOnlyQueue,
      ...Array.from({ length: 7 }, (_, i) => ({
        entry: makeAuditEntry(`op-${i}`, 'SCAN_OUT_ROLL', `Scan out roll #${i + 1} (biaya Rp 99.000)`, 'admin_gudang'),
        status: 'failed' as const, errorMessage: `RPC gagal saat scan roll #${i + 1} (Rp 99.000)`, attempts: 1, updatedAt: '2026-12-16T10:01:00+07:00',
      })),
    ];
    for (const role of nonFinanceRoles) {
      const html = renderBanner(rich.users.find((u) => u.role === role)!, mixedQueue);
      expect(html).toContain('RPC gagal saat scan roll #1');
      expect(html).not.toContain('4.500.000');
      expect(html).not.toContain('42.000');
      expect(html).not.toContain('99.000');
      expect(html).toContain('+1 catatan audit lainnya');
      expect(html).not.toContain('+3 catatan audit lainnya');
    }
    for (const role of ['owner', 'admin_finance'] as const) {
      const html = renderBanner(rich.users.find((u) => u.role === role)!, mixedQueue);
      expect(html).toContain('4.500.000');
      expect(html).toContain('+3 catatan audit lainnya');
    }

    const auditLogs: AuditLogEntry[] = [
      makeAuditEntry('a1', 'ADJUST_INVENTORY_ITEM_PRICE', 'Penyesuaian harga kancing Rp 12.500 — koreksi supplier'),
      makeAuditEntry('a2', 'CORRECT_ROLL_PRICE', 'Koreksi harga roll Rp 52.000/yd — salah input'),
      makeAuditEntry('a3', 'SETTLE_ROLL_PRICE', 'Pelunasan harga roll Rp 38.000/yd — faktur lunas'),
      makeAuditEntry('a4', 'GRN_FABRIC_ROLLS', 'Terima 2 roll kain Rp 38.000/yd di BP-A1', 'admin_gudang'),
    ];
    const defaultAuditHtml = renderToStaticMarkup(React.createElement(AuditActivityPanel, { auditLogs }));
    expect(defaultAuditHtml).not.toContain('Penyesuaian harga kancing');
    expect(defaultAuditHtml).not.toContain('Koreksi harga roll');
    expect(defaultAuditHtml).not.toContain('Pelunasan harga roll');
    expect(defaultAuditHtml).not.toContain('38.000');
    expect(defaultAuditHtml).toContain('[Nominal Disembunyikan]');

    const defaultPipelineHtml = renderToStaticMarkup(React.createElement(SpkPipelineAndAuditPanel, {
      spks: rich.spks, spkMotifs: rich.spkMotifs, models: rich.models, fabricMotifs: rich.fabricMotifs,
      fabricRolls: rich.fabricRolls, sewingAssignments: rich.sewingAssignments,
      buttoningAssignments: rich.buttoningAssignments, qcInspections: rich.qcInspections,
      fgBatches: rich.fgBatches, outboundLogs: rich.outboundLogs, auditLogs,
    }));
    expect(defaultPipelineHtml).not.toContain('Penyesuaian harga kancing');
    expect(defaultPipelineHtml).not.toContain('38.000');
  });

  it('Global Guardrails: Ringkas/Kaya Rp 0 conservation, <= 400 lines, FONT_MONO_TSX <= 130, 0 emojis, 0 any', async () => {
    for (const [dataset, expectedRp, expectedPcs] of [
      [createInitialAloraState(), 18_074_200, 150],
      [createRichDemoAloraState(), RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS],
    ] as const) {
      expect(assertZeroConservationDrift(dataset).ok).toBe(true);
      const report = getCachedFactoryValuation(dataset);
      expect(report.conservationDriftExactRp).toBe(0);
      expect(getReconciledAssetDisplayBuckets(report).totalFactoryAssetRp).toBe(expectedRp);
      expect(dataset.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(expectedPcs);
    }

    const [fs, path, url] = await Promise.all([
      importBuiltin<NodeFs>('node:fs'), importBuiltin<NodePath>('node:path'), importBuiltin<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    let totalMono = 0;
    const lineViolations: string[] = [];
    const emojiViolations: string[] = [];
    const anyViolations: string[] = [];
    for (const file of collectFiles(fs, path, srcRoot, false)) {
      const rel = path.relative(srcRoot, file).replace(/\\/g, '/');
      const lines = fs.readFileSync(file, 'utf8').split('\n').length;
      if (lines > 400) lineViolations.push(`${rel}:${lines}`);
    }
    for (const file of collectFiles(fs, path, srcRoot, true)) {
      const rel = path.relative(srcRoot, file).replace(/\\/g, '/');
      const content = fs.readFileSync(file, 'utf8');
      totalMono += (content.match(/\bfont-mono\b/g) ?? []).length;
      if (file.endsWith('.tsx') && /\p{Extended_Pictographic}/u.test(content)) emojiViolations.push(rel);
      if (/:\s*any\b|\bas\s+any\b|<any>/.test(content)) anyViolations.push(rel);
    }
    expect(lineViolations).toEqual([]);
    expect(totalMono).toBeLessThanOrEqual(130);
    expect(emojiViolations).toEqual([]);
    expect(anyViolations).toEqual([]);
  });
});
