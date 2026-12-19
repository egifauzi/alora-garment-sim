import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auditGoLiveSecurityReadiness } from '../../config/runtimeMode';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { DevFloatingPanel } from '../../features/auth/DevFloatingPanel';
import { DevFlowGuideSection } from '../../features/auth/DevFlowGuideSection';
import { DevShowcaseModulesSection } from '../../features/auth/DevShowcaseModulesSection';
import { GoLiveSecurityGateCard } from '../../features/auth/GoLiveSecurityGateCard';
import { LoginPage } from '../../features/auth/LoginPage';
import { OwnerAccountManagerModal } from '../../features/auth/OwnerAccountManagerModal';
import { PengaturanPage } from '../../features/auth/PengaturanPage';
import { TopNavHeader } from '../../features/auth/TopNavHeader';
import { UserRoleAccessTable } from '../../features/auth/UserRoleAccessTable';
import { AuditActivityPanel } from '../../features/dashboard/AuditActivityPanel';
import { CodeGlossarySection } from '../../features/dashboard/CodeGlossarySection';
import { CODE_GLOSSARY } from '../../features/dashboard/codeGlossaryData';
import { ProductionFlowInfographic } from '../../features/dashboard/ProductionFlowInfographic';
import { TraceInspectorDrawer } from '../../features/dashboard/TraceInspectorDrawer';
import { WarehouseDirectoryFilterPanel } from '../../features/dashboard/WarehouseDirectoryFilterPanel';
import { WarehouseDirectoryViews } from '../../features/dashboard/WarehouseDirectoryViews';
import { WarehouseInventoryDirectoryPanel } from '../../features/dashboard/WarehouseInventoryDirectoryPanel';
import { WholeSystemFlowModal } from '../../features/dashboard/WholeSystemFlowModal';
import { WholeSystemFlowSvgView } from '../../features/dashboard/WholeSystemFlowSvgView';
import { WholeSystemUseCaseSvgView } from '../../features/dashboard/WholeSystemUseCaseSvgView';
import { resolveFlowGuideDataset } from '../../features/dashboard/wholeSystemFlowFilter';
import { DEV_SESSION_KEY, SESSION_USER_KEY, STORAGE_KEY } from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { DEFAULT_WAREHOUSE_ID, type AuditLogEntry, type FabricMotif, type FabricRoll, type InventoryItem, type UserRole } from '../../types';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { buildOperationalInsights } from '../operationalInsights';
import { collectDirectoryFilterOptions, DEFAULT_DIRECTORY_FILTER_STATE, DEFAULT_SUPPLIER_PLACEHOLDER } from '../warehouseDirectoryEngine';
import { resolveAccessoryTrace } from '../warehouseTraceEntityResolvers';
import { buildTraceWarehouseScope } from '../warehouseTraceLinks';
import { resolveWarehouseTraceDetail, type ResolveWarehouseTraceParams } from '../warehouseTraceResolver';
import type { TraceTimelineContext } from '../warehouseTraceTimeline';
import { findNodes, makeMemoryWindow, mountReactTree, setMockWindow } from './reactTestHost';

import appShellSrc from '../../features/auth/AppShell.tsx?raw';
import userRoleTableSrc from '../../features/auth/UserRoleAccessTable.tsx?raw';
import dirViewsSrc from '../../features/dashboard/WarehouseDirectoryViews.tsx?raw';
import traceEntitySrc from '../warehouseTraceEntityResolvers.ts?raw';
import traceResolverSrc from '../warehouseTraceResolver.ts?raw';

const origWindow = (globalThis as { window?: unknown }).window;
const noop = () => undefined;
const okRes = () => ({ ok: true as const, message: 'ok' });
const NOW = '2026-12-19T10:00:00+07:00';
const el = React.createElement;
const textOf = (html: string): string =>
  html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"');

function setupWin(entries: Record<string, string>): void {
  setMockWindow({ ...makeMemoryWindow(entries), scrollTo: noop, addEventListener: noop, removeEventListener: noop });
}

function renderWithRole(dataset: AloraDataset, role: UserRole, node: React.ReactElement, devSession = false): string {
  const user = dataset.users.find((u) => u.role === role && u.isActive)!;
  setupWin({ [STORAGE_KEY]: JSON.stringify(dataset), [SESSION_USER_KEY]: user.id, ...(devSession ? { [DEV_SESSION_KEY]: '1' } : {}) });
  return renderToStaticMarkup(el(AloraStoreProvider, { auditRpcTransport: null, demoLedgerTransport: null, children: node }));
}

afterEach(() => {
  setMockWindow(origWindow);
  vi.restoreAllMocks();
});

describe('R32 — Plain Factory Copy, TopNav xl Fit, A-48/49/52, R29 Age Dup & Mobile Bars', () => {
  it('A-34: hides raw SQL/cutover/Supabase Auth/RPC anonim/RBAC outside DEV and uses plain Indonesian copy', () => {
    const seed = createInitialAloraState();
    const locked = { ...seed.companySettings, goLiveLockdown: true };
    const hardenedUsers = seed.users.map((u, i) => ({ ...u, pinCode: `83${i}71` }));
    for (const supabaseAuthEnabled of [false, true]) {
      const report = auditGoLiveSecurityReadiness({
        users: hardenedUsers, companySettings: locked, buildDevFlag: false,
        isCloudLedgerActive: supabaseAuthEnabled, supabaseAuthEnabled,
      });
      const txt = report.checklist.map((c) => `${c.label} ${c.detail}`).join(' ');
      expect(txt).toContain('Aktivasi Login Akun Server');
      expect(txt).not.toMatch(/RPC anonim|cutover|Supabase Auth|plaintext|\bledger\b|\bruntime\b|\bRBAC\b|double-entry/i);
      expect(txt).toContain(
        supabaseAuthEnabled
          ? 'Autentikasi kata sandi server & verifikasi peran aktif.'
          : 'Masih memakai login PIN sementara; siapkan akun login server saat mulai dipakai penuh.',
      );
    }

    const settingsNonDev = textOf(renderWithRole(seed, 'owner', el(PengaturanPage), false));
    for (const bad of [
      'RPC anonim', 'cutover', 'Cutover', 'Supabase Auth', 'public.profiles',
      'require_authenticated_rpc', 'VITE_ENABLE_SUPABASE_AUTH=true', 'set_go_live_security_mode', 'RBAC', 'double-entry',
    ]) {
      expect(settingsNonDev, `non-DEV PengaturanPage leaked ${bad}`).not.toContain(bad);
    }

    const gateBase = {
      users: seed.users, companySettings: seed.companySettings, isCloudLedgerActive: true, supabaseAuthEnabled: true,
      defaultSqlGuideOpen: true, onUpdateCompanySettings: okRes, onJumpToUsers: noop, onFeedback: noop,
    };
    const gateOff = textOf(renderToStaticMarkup(el(GoLiveSecurityGateCard, { ...gateBase, isDevSession: false })));
    expect(gateOff).not.toMatch(/set_go_live_security_mode|require_authenticated_rpc|VITE_ENABLE_SUPABASE_AUTH|RPC anonim|public\.profiles|Supabase Auth|cutover/i);
    expect(gateOff).toContain('tim teknis');

    const gateOn = textOf(renderToStaticMarkup(el(GoLiveSecurityGateCard, { ...gateBase, isDevSession: true })));
    expect(gateOn).toContain('Salin Perintah SQL Tahap 1');
    expect(gateOn).toContain('Salin Perintah SQL Tahap 2');

    const settingsDev = textOf(renderWithRole(seed, 'owner', el(PengaturanPage), true));
    expect(settingsDev).toContain('Langkah Penguncian Database');

    const jargonRe = /Use Case|K-14 Zero-Leak|Zero-Leak|toggle Payroll|double-entry|\bRBAC\b|Non-User/i;
    for (const enablePayrollModule of [false, true]) {
      const blob = JSON.stringify(resolveFlowGuideDataset({ enablePayrollModule, enableMultiWarehouse: false }));
      expect(blob).not.toMatch(jargonRe);
      if (enablePayrollModule) expect(blob).toContain('sakelar Gaji Borongan');
      const state: AloraDataset = { ...seed, companySettings: { ...seed.companySettings, enablePayrollModule } };
      const modalText = textOf(renderWithRole(state, 'owner', el(WholeSystemFlowModal, { open: true, onClose: noop }), false));
      const flowSvgText = textOf(renderToStaticMarkup(el(WholeSystemFlowSvgView, { guideFlags: { enablePayrollModule } })));
      const ucSvgText = textOf(renderToStaticMarkup(el(WholeSystemUseCaseSvgView, { guideFlags: { enablePayrollModule } })));
      expect(`${modalText} ${flowSvgText} ${ucSvgText}`).not.toMatch(jargonRe);
      expect(modalText).toContain('Peta Peran & Tugas');
      expect(modalText).toContain('6 Peran Login & 4 Mitra Tanpa Akun Login');
      expect(ucSvgText).toContain('4 MITRA FISIK (TANPA AKUN)');
    }
  });

  it('A-41: tightens TopNavHeader xl spacing for 7 Owner tabs while preserving locked slider and 2xl classes', () => {
    const seed = createRichDemoAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const html = renderToStaticMarkup(el(TopNavHeader, {
      currentUser: owner, companySettings: { ...seed.companySettings, enablePayrollModule: false },
      activeTab: 'dashboard', minStockAlerts: [], onSelectTab: noop, onOpenQuickQr: noop, onLogout: noop,
    }));
    expect(html).toContain('flex-nowrap items-center gap-1.5 overflow-x-auto');
    expect(html).toContain('xl:gap-1 2xl:gap-1.5');
    expect(html).toContain('xl:px-2 2xl:gap-1.5 2xl:px-3.5');
    expect(html).toContain('hidden shrink-0 items-center gap-1.5 xl:flex');
    expect(html).toContain('Laporan &amp; HPP');
  });

  it('A-48 & A-49: cleans DEV copy, (Server), DEV footer, Payroll card, OwnerAccountModal Gudang, Audit logs & operationalInsights', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;

    const devGuideHtml = renderWithRole(seed, 'owner', el(DevFlowGuideSection, { onOpenFlowGuide: noop }), true);
    expect(devGuideHtml).not.toMatch(/Sementara di Panel DEV|Use Case/);

    const devModLocal = renderWithRole(seed, 'owner', el(DevShowcaseModulesSection), true);
    expect(devModLocal).toContain('Sakelar Modul Showcase');
    expect(devModLocal).not.toContain('(Server)');

    const closedDevHtml = renderWithRole(seed, 'owner', el(DevFloatingPanel, { onOpenGuide: noop }), true);
    expect(closedDevHtml).toContain('DEV • Owner');
    expect(closedDevHtml).toContain('Mode Simulasi DEV • Aktif: Owner');
    expect(closedDevHtml).toContain('<span class="block sm:hidden">');
    expect(closedDevHtml).toContain('<span class="hidden sm:block">');
    expect(closedDevHtml).not.toMatch(/alora-marquee-host[^"]*(?:^| )hidden(?: |")/);

    const settingsNonDevOff = renderWithRole(seed, 'owner', el(PengaturanPage), false);
    expect(settingsNonDevOff).not.toContain('Sakelar Modul Payroll Borongan');
    const settingsDevOff = renderWithRole(seed, 'owner', el(PengaturanPage), true);
    expect(settingsDevOff).toContain('Sakelar Modul Payroll Borongan');
    expect(settingsDevOff).toContain('Hanya tampil di sesi DEV');

    const staff = { ...seed.users[1]!, defaultWarehouseId: DEFAULT_WAREHOUSE_ID };
    const modalBase = {
      request: { mode: 'edit_identity' as const, user: staff },
      onClose: noop, onCreateUser: () => ({ ok: true as const, message: 'ok', data: staff }),
      onUpdateIdentity: () => ({ ok: true as const, message: 'ok', data: staff }), onResetPin: okRes, onSuccess: noop,
    };
    const modalOff = renderToStaticMarkup(el(OwnerAccountManagerModal, { ...modalBase, warehouses: [], showMultiWarehouse: false }));
    expect(modalOff).not.toContain('Gudang:');
    expect(modalOff).not.toContain(DEFAULT_WAREHOUSE_ID);

    const modalOn = renderToStaticMarkup(el(OwnerAccountManagerModal, { ...modalBase, warehouses: seed.warehouses, showMultiWarehouse: true }));
    expect(modalOn).toContain('Gudang:');
    expect(modalOn).toContain('Bojong Parang');

    const mkLog = (id: string, summary: string): AuditLogEntry => ({
      id, actorName: 'Owner', actorRole: 'owner', actionCode: 'UPDATE_COMPANY_SETTINGS',
      entityType: 'company_settings', entityId: 'cs', summary, createdAt: NOW,
    });
    const auditLogs = [
      mkLog('a-wh', 'Nonaktifkan Modul Multi-Gudang (Alora Garment)'),
      mkLog('a-pay', 'Aktifkan Modul Payroll Borongan (Alora Garment)'),
      mkLog('a-gb', 'Perbarui aturan penyesuaian Grade B (20%)'),
      mkLog('a-prof', 'Perbarui pengaturan perusahaan (Alora Garment)'),
    ];
    const auditOff = renderWithRole(seed, 'owner', el(AuditActivityPanel, { auditLogs, showFinancials: true }), false);
    expect(auditOff).not.toMatch(/Multi-Gudang|Payroll Borongan|penyesuaian Grade B/);
    expect(auditOff).toContain('Perbarui pengaturan perusahaan');

    const bothOn: AloraDataset = { ...seed, companySettings: { ...seed.companySettings, enableMultiWarehouse: true, enablePayrollModule: true } };
    const auditOn = renderWithRole(bothOn, 'owner', el(AuditActivityPanel, { auditLogs, showFinancials: true }), false);
    expect(auditOn).toContain('Multi-Gudang');
    expect(auditOn).toContain('Payroll Borongan');

    const baseIns = {
      viewer: owner, allowedTabs: getEffectiveAllowedTabs(owner, true), fabricRolls: [], spks: [], spkMotifs: [],
      models: [{ ...seed.models[0]!, isActive: true, sewingRateRp: 0 }], workers: seed.workers,
      sewingAssignments: [], buttoningAssignments: [], qcInspections: [], steamEntries: [],
      fgBatches: [], minStockAlerts: [], pieceRateLedger: [],
    };
    const insOff = buildOperationalInsights({ ...baseIns, enablePayrollModule: false }).find((c) => c.id === 'ins-tarif-kosong')!;
    expect(insOff.detail).toContain('agar perhitungan HPP akurat.');
    expect(insOff.detail).not.toContain('upah borongan');
    const insOn = buildOperationalInsights({ ...baseIns, enablePayrollModule: true }).find((c) => c.id === 'ins-tarif-kosong')!;
    expect(insOn.detail).toContain('agar perhitungan HPP dan upah borongan akurat.');
  });

  it('A-52: lists ALR-U in codeGlossaryData and arms LoginPage quietBoot on VoiceOver-style focus after splash', () => {
    const alrU = CODE_GLOSSARY.find((e) => e.code === 'ALR-U');
    expect(alrU?.group).toBe('qr');
    expect(alrU?.meaning).toMatch(/Polybag|1 potong baju/i);
    expect(renderToStaticMarkup(el(CodeGlossarySection))).toContain('ALR-U');

    const seed = createInitialAloraState();
    setupWin({ [STORAGE_KEY]: JSON.stringify(seed) });
    const splashTree = mountReactTree(el(AloraStoreProvider, {
      auditRpcTransport: null, demoLedgerTransport: null, children: el(LoginPage, { quietBoot: true, splashActive: true }),
    }));
    const splashEmail = findNodes(splashTree.root, (n) => n.type === 'input' && n.props.id === 'alora-login-email')[0]!;
    const blur = vi.fn();
    act(() => { (splashEmail.props.onFocus as (e: unknown) => void)({ currentTarget: { blur }, relatedTarget: {} }); });
    expect(blur).toHaveBeenCalledTimes(1);
    splashTree.unmount();

    const idleTree = mountReactTree(el(AloraStoreProvider, {
      auditRpcTransport: null, demoLedgerTransport: null, children: el(LoginPage, { quietBoot: true, splashActive: false }),
    }));
    const emailBefore = findNodes(idleTree.root, (n) => n.type === 'input' && n.props.id === 'alora-login-email')[0]!;
    expect(emailBefore.props.readOnly).toBe(true);
    expect(emailBefore.props.autoComplete).toBe('off');
    act(() => {
      (emailBefore.props.onFocus as (e: unknown) => void)({
        currentTarget: { blur: noop, matches: () => false }, relatedTarget: { tagName: 'BODY' },
      });
    });
    const emailAfter = findNodes(idleTree.root, (n) => n.type === 'input' && n.props.id === 'alora-login-email')[0]!;
    expect(emailAfter.props.readOnly).toBeUndefined();
    expect(emailAfter.props.autoComplete).toBe('username');
    idleTree.unmount();
  });

  it('R29 & R31: removes duplicate motif age range in TraceInspectorDrawer and populates resolveAccessoryTrace supplier directly', () => {
    const seed = createInitialAloraState();
    const motif: FabricMotif = { ...seed.fabricMotifs[0]!, id: 'm-age-dup', motifName: 'Polka Age Test' };
    const baseRoll = seed.fabricRolls[0]!;
    const rolls: FabricRoll[] = [
      { ...baseRoll, id: 'ra-12', qrCode: 'ALR-R-A12', motifId: motif.id, status: 'in_stock', receivedAt: '2026-12-07T08:00:00+07:00', scannedInAt: '2026-12-07T08:00:00+07:00' },
      { ...baseRoll, id: 'ra-13', qrCode: 'ALR-R-A13', motifId: motif.id, status: 'in_stock', receivedAt: '2026-12-06T08:00:00+07:00', scannedInAt: '2026-12-06T08:00:00+07:00' },
    ];
    const withSup: InventoryItem = { ...seed.inventoryItems[0]!, id: 'acc-sup', supplierName: '  CV Benang Nusantara  ' };
    const noSup: InventoryItem = { ...seed.inventoryItems[0]!, id: 'acc-no', supplierName: '   ' };
    const params: ResolveWarehouseTraceParams = {
      fabricTypes: seed.fabricTypes, fabricMotifs: [motif], fabricRolls: rolls,
      remnantPermakStocks: [], fgBatches: [], inventoryItems: [withSup, noSup],
      models: seed.models, spks: [], spkMotifs: [], warehouses: seed.warehouses,
      includeFinancials: false, now: NOW,
    };
    const detail = resolveWarehouseTraceDetail({ kind: 'motif', id: motif.id }, params)!;
    const html = renderToStaticMarkup(el(TraceInspectorDrawer, {
      detail, allowedTabs: ['gudang_kain'], canPrintLabels: false,
      onDrill: noop, onClose: noop, onNavigateTab: noop, onPrintQr: noop,
    }));
    expect(html).toContain('Umur: 12–13 hari');
    expect(html.match(/12–13 hari/g)).toHaveLength(1);

    const tlCtx: TraceTimelineContext = {
      spkMap: new Map(), modelMap: new Map(), sjReturs: [], transfers: [],
      outboundLogs: [], customerReturns: [], scope: buildTraceWarehouseScope(params), includeFinancials: false,
    };
    expect(resolveAccessoryTrace('acc-sup', params, tlCtx, NOW)?.supplierSummary).toBe('CV Benang Nusantara');
    expect(resolveAccessoryTrace('acc-no', params, tlCtx, NOW)?.supplierSummary).toBe(DEFAULT_SUPPLIER_PLACEHOLDER);

    const runtimeBarrelRe = /^\s*import\s+(?!type\b)[^;\n]+from\s+['"]\.\.\/components\/shared['"]/gm;
    expect(traceEntitySrc).not.toMatch(runtimeBarrelRe);
    expect(traceResolverSrc).not.toMatch(runtimeBarrelRe);
  });

  it('Mobile sweep: adds alora-odd-last-full on UserRoleAccessTable & WarehouseDirectoryViews and upgrades button/pill bars', () => {
    expect(userRoleTableSrc).toMatch(/alora-odd-last-full[^"]*md:grid-cols-2[^"]*lg:hidden/);
    expect(dirViewsSrc).toMatch(/alora-odd-last-full[^"]*md:grid-cols-2[^"]*lg:hidden/);
    expect(appShellSrc).toContain('alora-odd-last-full grid w-full shrink-0 grid-cols-2');

    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const tableHtml = renderToStaticMarkup(el(UserRoleAccessTable, {
      users: seed.users, warehouses: seed.warehouses, currentUser: owner, companySettings: seed.companySettings,
      onUpdateUser: okRes, onCreateUser: () => ({ ok: true, message: 'ok', data: owner }),
      onUpdateIdentity: () => ({ ok: true, message: 'ok', data: owner }), onResetPin: okRes, onFeedback: noop,
    }));
    expect(tableHtml).toContain('alora-odd-last-full');
    expect(tableHtml).not.toMatch(/lintas gudang/i);

    const viewsHtml = renderToStaticMarkup(el(WarehouseDirectoryViews, {
      items: [], viewStyle: 'list', allowedTabs: [], onNavigateTab: noop, onPreviewItem: noop,
    }));
    expect(viewsHtml).toContain('Tidak ada item persediaan');

    const filterHtml = renderToStaticMarkup(el(WarehouseDirectoryFilterPanel, {
      open: true, category: 'all', filter: DEFAULT_DIRECTORY_FILTER_STATE,
      options: collectDirectoryFilterOptions([], { multiWh: false, warehouseId: 'all', category: 'all' }),
      activeCount: 0, resultCount: 0, onChange: noop, onReset: noop, onClose: noop,
    }));
    expect(filterHtml).toContain('role="group" aria-label="Status stok" class="alora-odd-last-full grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap"');

    const multiWhState: AloraDataset = { ...seed, companySettings: { ...seed.companySettings, enableMultiWarehouse: true } };
    const dirPanelHtml = renderWithRole(multiWhState, 'owner', el(WarehouseInventoryDirectoryPanel, {
      allowedTabs: getEffectiveAllowedTabs(owner, false), onNavigateTab: noop,
    }));
    expect(dirPanelHtml).toContain('role="group" aria-label="Filter lokasi gudang" class="flex flex-nowrap items-center gap-1.5"');

    const infoHtml = renderToStaticMarkup(el(ProductionFlowInfographic, {
      readyRollCount: 1, readyYards: 50, pendingScanRolls: 0, quarantineRollCount: 0,
      cutPcs: 10, activeSpkCount: 1, preQcPcs: 0, transitPcs: 0, fgTotalPcs: 10,
      fgGradeA: 10, fgGradeB: 0, shippedPcs: 0, allowedTabs: ['dashboard'],
      criticalStockCount: 2, onCriticalStockJump: noop, onOpenFlowGuide: noop, onNavigateTab: noop,
    }));
    expect(infoHtml).toContain('alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex');
  });
});
