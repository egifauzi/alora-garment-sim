import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import goLiveSqlSrc from '../../../supabase/migrations/20261216113000_go_live_security_gate.sql?raw';
import {
  AtelierMicroLottie,
  ATELIER_LOTTIE_SETTLED_FRAME,
  getAtelierMicroLottieJson,
} from '../../components/shared';
import {
  auditGoLiveSecurityReadiness,
  resolveEffectiveDevToolsEnabled,
} from '../../config/runtimeMode';
import { createInitialAloraState as _rawInit, createRichDemoAloraState as _rawRich, RICH_DEMO_TOTAL_ASSET_RP,
} from '../../data/seedIndex';
const createInitialAloraState = () => { const s = _rawInit(); return { ...s, companySettings: { ...s.companySettings, enableMultiWarehouse: true } } as typeof s; }; const createRichDemoAloraState = () => { const s = _rawRich(); return { ...s, companySettings: { ...s.companySettings, enableMultiWarehouse: true } } as typeof s; };
import { filterNonDuplicateDashboardInsights } from '../dashboardInsightFilter';
import { buildOperationalInsights } from '../operationalInsights';
import { buildRoleWorkspaceHome } from '../roleWorkspaceBlueprint';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';
import {
  buildWarehouseDirectoryItems,
  filterWarehouseDirectoryItems,
} from '../warehouseDirectoryEngine';
import { AksesorisPage } from '../../features/aksesoris/AksesorisPage';
import { DevFloatingPanel } from '../../features/auth/DevFloatingPanel';
import { PengaturanPage } from '../../features/auth/PengaturanPage';
import { AuditActivityPanel } from '../../features/dashboard/AuditActivityPanel';
import { DashboardPage } from '../../features/dashboard/DashboardPage';
import { ProductionFlowInfographic } from '../../features/dashboard/ProductionFlowInfographic';
import { WholeSystemFlowModal } from '../../features/dashboard/WholeSystemFlowModal';
import { LaporanValuasiPage } from '../../features/finance-hpp/LaporanValuasiPage';
import { GudangJadiPage } from '../../features/gudang-jadi/GudangJadiPage';
import { GudangKainPage } from '../../features/gudang-kain/GudangKainPage';
import { ProduksiWipPage } from '../../features/produksi-wip/ProduksiWipPage';
import { matchHybridUserLogin } from '../../store/authSessionHelpers';
import {
  DEV_SESSION_KEY,
  PRESET_STORAGE_KEY,
  SESSION_USER_KEY,
  STORAGE_KEY,
} from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { buildValuationInput } from '../../store/valuationMemoCache';
import {
  applyCreateWarehouseTransfer,
  applyReceiveWarehouseTransfer,
  applyUpsertWarehouseSite,
} from '../../store/warehouseActions';
import {
  DEFAULT_WAREHOUSE_ID,
  SECONDARY_WAREHOUSE_ID,
  type AuditLogEntry,
  type UserRole,
} from '../../types';
import {
  buildWholeSystemFlowGuidePdfBytes,
  FLOW_GUIDE_PDF_FILENAME,
} from '../../utils/flowGuidePdfBuilder';
import { getEffectiveAllowedTabs } from '../../utils/formatters';

function renderWithStore(
  dataset: AloraDataset,
  role: UserRole,
  element: React.ReactElement,
  opts?: { devSession?: boolean; devPanelEnabled?: boolean },
): string {
  const user = dataset.users.find((u) => u.role === role && u.isActive) ?? dataset.users[0];
  const mem = new Map<string, string>();
  mem.set(STORAGE_KEY, JSON.stringify(dataset));
  mem.set(SESSION_USER_KEY, user.id);
  mem.set(PRESET_STORAGE_KEY, 'ringkas');
  if (opts?.devSession) mem.set(DEV_SESSION_KEY, '1');

  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => { mem.set(k, v); },
      removeItem: (k: string) => { mem.delete(k); },
      clear: () => { mem.clear(); },
      get length() { return mem.size; },
      key: (i: number) => Array.from(mem.keys())[i] ?? null,
    },
    matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
  };

  try {
    return renderToStaticMarkup(
      React.createElement(AloraStoreProvider, {
        auditRpcTransport: null,
        demoLedgerTransport: null,
        devPanelEnabled: opts?.devPanelEnabled ?? true,
        children: element,
      }),
    );
  } finally {
    if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = prevWindow;
  }
}

describe('R25 End-to-End — Bloat B1-B8, Go-Live Gate, Multi-Warehouse UI, Price Adjustment & Micro-Lottie', () => {
  it('1. Dashboard Bloat B1-B8: removes duplicate B6 strip, folds Stok Kritis jump into B5, condenses B4 & B8, and filters B7 by dynamic warehouse', () => {
    const ringkas = createInitialAloraState();
    const ownerHtml = renderWithStore(ringkas, 'owner', React.createElement(DashboardPage));

    // B6 duplicate MetricCard strip is gone, while B5 carries Stok Kritis quick-jump
    expect(ownerHtml).not.toContain('Roll Kain Ready');
    expect(ownerHtml).not.toContain('Pcs WIP Lantai');
    expect(ownerHtml).not.toContain('Ready Gudang Jadi');
    expect(ownerHtml).toContain('production-flow-critical-stock-btn');
    expect(ownerHtml).toContain('directory-wh-all');
    expect(ownerHtml).toContain('Bojong Parang');
    expect(ownerHtml).toContain('Sambong');

    // B4 filter drops passive healthy card & routine B2 duplicates while keeping critical anomalies
    const owner = ringkas.users.find((u) => u.role === 'owner')!;
    const allowedTabs = getEffectiveAllowedTabs(owner, ringkas.companySettings.enablePayrollModule);
    const roleHome = buildRoleWorkspaceHome({
      viewer: owner, allowedTabs, enablePayrollModule: ringkas.companySettings.enablePayrollModule,
      fabricRolls: ringkas.fabricRolls, suratJalanReturs: ringkas.suratJalanReturs,
      spks: ringkas.spks, spkMotifs: ringkas.spkMotifs, models: ringkas.models,
      sewingAssignments: ringkas.sewingAssignments, buttoningAssignments: ringkas.buttoningAssignments,
      qcInspections: ringkas.qcInspections, steamEntries: ringkas.steamEntries,
      fgBatches: ringkas.fgBatches, fgUnits: ringkas.fgUnits, customerReturns: ringkas.customerReturns,
      inventoryItems: ringkas.inventoryItems, minStockAlerts: [],
      pieceRateLedger: ringkas.pieceRateLedger,
      valuationReport: calculateFactoryValuation(buildValuationInput(ringkas)),
    });
    const rawInsights = buildOperationalInsights({
      viewer: owner, allowedTabs, fabricRolls: ringkas.fabricRolls, spks: ringkas.spks,
      spkMotifs: ringkas.spkMotifs, models: ringkas.models, workers: ringkas.workers,
      sewingAssignments: ringkas.sewingAssignments, buttoningAssignments: ringkas.buttoningAssignments,
      qcInspections: ringkas.qcInspections, steamEntries: ringkas.steamEntries,
      fgBatches: ringkas.fgBatches, fgUnits: ringkas.fgUnits, minStockAlerts: [],
      pieceRateLedger: ringkas.pieceRateLedger, enablePayrollModule: true,
    });
    const filteredInsights = filterNonDuplicateDashboardInsights(rawInsights, roleHome);
    expect(filteredInsights.every((c) => c.severity !== 'healthy')).toBe(true);

    // B8 AuditActivityPanel defaults to compact 5 rows with expand toggle when > 5 entries
    const eightLogs: AuditLogEntry[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `log-r25-${idx + 1}`,
      actorName: 'Pak Salas',
      actorRole: 'owner',
      actionCode: 'TEST_EVENT',
      entityType: 'system',
      entityId: `ent-${idx + 1}`,
      summary: `Catatan operasional ke-${idx + 1}`,
      createdAt: `2026-12-16T0${idx + 1}:00:00+07:00`,
    }));
    const auditHtml = renderToStaticMarkup(
      React.createElement(AuditActivityPanel, { auditLogs: eightLogs, showFinancials: true }),
    );
    expect(auditHtml).toContain('Catatan operasional ke-5');
    expect(auditHtml).not.toContain('Catatan operasional ke-6');
    expect(auditHtml).toContain('audit-toggle-expand');
    expect(auditHtml).toContain('Lihat Semua');

    // B7 warehouse directory filters strictly by selected warehouse
    const dirItems = buildWarehouseDirectoryItems({
      fabricTypes: ringkas.fabricTypes, fabricMotifs: ringkas.fabricMotifs,
      fabricRolls: ringkas.fabricRolls, remnantPermakStocks: ringkas.remnantPermakStocks,
      fgBatches: ringkas.fgBatches, fgUnits: ringkas.fgUnits, inventoryItems: ringkas.inventoryItems,
      models: ringkas.models, spks: ringkas.spks, spkMotifs: ringkas.spkMotifs,
      warehouses: ringkas.warehouses,
    });
    const bpItems = filterWarehouseDirectoryItems(dirItems, {
      category: 'kain', stockStatus: 'all', query: '', warehouseId: DEFAULT_WAREHOUSE_ID,
    });
    const smbItems = filterWarehouseDirectoryItems(dirItems, {
      category: 'kain', stockStatus: 'all', query: '', warehouseId: SECONDARY_WAREHOUSE_ID,
    });
    expect(bpItems.length).toBeGreaterThan(0);
    expect(smbItems.filter((i) => i.sortQty > 0).length).toBe(0);
    expect(smbItems.every((i) => i.stockStatus === 'habis')).toBe(true);
  });

  it('2. Go-Live Security Gate: locks DEV panel & backdoor when active, renders Owner readiness panel, and hardens SQL RPCs', () => {
    const seed = createInitialAloraState();
    expect(resolveEffectiveDevToolsEnabled(true, false)).toBe(true);
    expect(resolveEffectiveDevToolsEnabled(true, true)).toBe(false);

    const lockedState: AloraDataset = {
      ...seed,
      companySettings: {
        ...seed.companySettings,
        goLiveLockdown: true,
        goLiveActivatedAt: '2026-12-16T11:30:00+07:00',
      },
    };
    const devHtmlLocked = renderWithStore(
      lockedState,
      'owner',
      React.createElement(DevFloatingPanel, { defaultOpen: true }),
      { devSession: true, devPanelEnabled: true },
    );
    expect(devHtmlLocked).toBe('');

    const devBackdoorBlocked = matchHybridUserLogin(seed.users, 'dev', '9999', {
      devPanelEnabled: resolveEffectiveDevToolsEnabled(true, true),
    });
    expect(devBackdoorBlocked.kind).toBe('error');

    const audit = auditGoLiveSecurityReadiness({
      users: seed.users,
      companySettings: seed.companySettings,
      buildDevFlag: true,
      isCloudLedgerActive: false,
    });
    expect(audit.weakPinUsers.length).toBeGreaterThan(0);
    expect(audit.readyForGoLive).toBe(false);

    const pengaturanHtml = renderWithStore(seed, 'owner', React.createElement(PengaturanPage));
    expect(pengaturanHtml).toContain('Master Lokasi Gudang');
    expect(pengaturanHtml).toContain('Bojong Parang');
    expect(pengaturanHtml).toContain('Sambong');
    expect(pengaturanHtml).toContain('Gerbang Keamanan Go-Live');
    expect(pengaturanHtml).toContain('PIN Bawaan');

    expect(goLiveSqlSrc).toContain('alora_demo.security_gate');
    expect(goLiveSqlSrc).toContain('GO_LIVE_LOCKED');
    expect(goLiveSqlSrc).toContain('GO_LIVE_AUTH_REQUIRED');
    expect(goLiveSqlSrc).toContain('set_go_live_security_mode');
  });

  it('3. Multi-Warehouse UI & Price Adjustment across Kain, Gudang Jadi, Aksesoris, Produksi & Laporan Valuasi (Selisih Rp 0)', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;

    // Dynamically add 3rd warehouse without hardcoding
    const addedWh = applyUpsertWarehouseSite(seed, owner, {
      code: 'WH-CBR',
      name: 'Cibeureum',
      address: 'Cibeureum, Tasikmalaya',
      isActive: true,
      supportsRawFabric: true,
      supportsFinishedGoods: true,
      supportsAccessories: true,
      supportsProductionFloor: false,
    });
    expect(addedWh.ok).toBe(true);
    let state = addedWh.data!.next;

    // 2-step transfer of a fabric roll Bojong Parang -> Cibeureum -> Receive -> Selisih Rp 0 at every step
    const readyRoll = state.fabricRolls.find((r) => r.status === 'in_stock')!;
    const trfRes = applyCreateWarehouseTransfer(state, gudang, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID,
      toWarehouseId: addedWh.data!.site.id,
      assetKind: 'fabric_roll',
      mode: 'two_step',
      rollIds: [readyRoll.id],
      targetRackLocation: 'RAK-CBR-01',
    });
    expect(trfRes.ok).toBe(true);
    state = trfRes.data!.next;
    expect(calculateFactoryValuation(buildValuationInput(state)).conservationDriftExactRp).toBe(0);

    const kainTransitHtml = renderWithStore(state, 'admin_gudang', React.createElement(GudangKainPage));
    expect(kainTransitHtml).toContain('Cibeureum');
    expect(kainTransitHtml).toContain('Transfer Antar Gudang');
    expect(kainTransitHtml).toContain('Kiriman Antar Gudang Dalam Perjalanan');
    expect(kainTransitHtml).toContain('data-atelier-lottie="fabric_roll"');

    const recvRes = applyReceiveWarehouseTransfer(state, gudang, { transferId: trfRes.data!.transfer.id });
    expect(recvRes.ok).toBe(true);
    state = recvRes.data!.next;
    expect(calculateFactoryValuation(buildValuationInput(state)).conservationDriftExactRp).toBe(0);

    const fgHtml = renderWithStore(state, 'admin_gudang', React.createElement(GudangJadiPage));
    expect(fgHtml).toContain('Bojong Parang');
    expect(fgHtml).toContain('Cibeureum');
    expect(fgHtml).toContain('Transfer Antar Gudang');
    expect(fgHtml).toContain('data-atelier-lottie="garment_hanger"');

    const accHtml = renderWithStore(state, 'admin_inventory', React.createElement(AksesorisPage));
    expect(accHtml).toContain('Bojong Parang');
    expect(accHtml).toContain('Cibeureum');
    expect(accHtml).toContain('Transfer Antar Gudang');
    expect(accHtml).toContain('data-atelier-lottie="warehouse_transfer"');

    const prodHtml = renderWithStore(state, 'admin_produksi', React.createElement(ProduksiWipPage));
    expect(prodHtml).toContain('data-atelier-lottie="tailor_needle"');

    const finHtml = renderWithStore(state, 'admin_finance', React.createElement(LaporanValuasiPage));
    expect(finHtml).toContain('Sebaran Aset');
    expect(finHtml).toContain('Bojong Parang');
    expect(finHtml).toContain('Cibeureum');
    expect(finHtml).toContain('Penyesuaian Harga Satuan Aksesoris');
  });

  it('4. Micro-Lottie data validity, CSS single media-block guard & exact canonical baselines', async () => {
    for (const kind of ['tailor_needle', 'fabric_roll', 'garment_hanger', 'warehouse_transfer'] as const) {
      const json = getAtelierMicroLottieJson(kind);
      expect(json.w).toBe(48);
      expect(json.h).toBe(48);
      expect(json.op).toBeGreaterThanOrEqual(ATELIER_LOTTIE_SETTLED_FRAME);
      expect(Array.isArray(json.layers) && json.layers.length).toBeGreaterThan(0);
      const html = renderToStaticMarkup(React.createElement(AtelierMicroLottie, { kind }));
      expect(html).toContain(`data-atelier-lottie="${kind}"`);
    }

    const importNode = async <T,>(m: string): Promise<T> => (await import(/* @vite-ignore */ m)) as T;
    const [fsMod, pathMod, urlMod] = await Promise.all([
      importNode<{ readFileSync: (p: string, enc: 'utf8') => string }>('node:fs'),
      importNode<{ resolve: (...p: string[]) => string; dirname: (p: string) => string }>('node:path'),
      importNode<{ fileURLToPath: (u: string) => string }>('node:url'),
    ]);
    const indexCssSrc = fsMod.readFileSync(
      pathMod.resolve(pathMod.dirname(urlMod.fileURLToPath(import.meta.url)), '../../index.css'),
      'utf8',
    );
    expect((indexCssSrc.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)/g) ?? []).length).toBe(1);
    expect((indexCssSrc.match(/@media\s+print\s*\{/g) ?? []).length).toBe(1);

    const ringkas = createInitialAloraState();
    const rRep = calculateFactoryValuation(buildValuationInput(ringkas));
    expect(getReconciledAssetDisplayBuckets(rRep).totalFactoryAssetRp).toBe(18_074_200);
    expect(rRep.conservationDriftExactRp).toBe(0);

    const kaya = createRichDemoAloraState();
    const kRep = calculateFactoryValuation(buildValuationInput(kaya));
    expect(getReconciledAssetDisplayBuckets(kRep).totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
    expect(kRep.conservationDriftExactRp).toBe(0);
  });

  it('5. R25.1: relocates Panduan Alur from Dashboard to DevFloatingPanel only and builds valid 5-page vector A4 PDF', () => {
    const seed = createInitialAloraState();
    const ownerDashHtml = renderWithStore(seed, 'owner', React.createElement(DashboardPage));
    expect(ownerDashHtml).not.toContain('Panduan Alur Lengkap');

    // Re-attaching on Dashboard/infographic later requires only the optional onOpenFlowGuide prop
    const baseInfographicProps = {
      readyRollCount: 4, readyYards: 240, pendingScanRolls: 0, quarantineRollCount: 0,
      cutPcs: 100, activeSpkCount: 2, preQcPcs: 20, transitPcs: 10, fgTotalPcs: 70,
      fgGradeA: 65, fgGradeB: 5, shippedPcs: 0, allowedTabs: ['dashboard'] as const,
      onNavigateTab: () => undefined,
    };
    const withoutGuideHtml = renderToStaticMarkup(
      React.createElement(ProductionFlowInfographic, { ...baseInfographicProps, allowedTabs: ['dashboard'] }),
    );
    expect(withoutGuideHtml).not.toContain('Panduan Alur Lengkap');
    const withGuideHtml = renderToStaticMarkup(
      React.createElement(ProductionFlowInfographic, {
        ...baseInfographicProps, allowedTabs: ['dashboard'], onOpenFlowGuide: () => undefined,
      }),
    );
    expect(withGuideHtml).toContain('Panduan Alur Lengkap');

    const devOpenHtml = renderWithStore(
      seed,
      'owner',
      React.createElement(DevFloatingPanel, { defaultOpen: true }),
      { devSession: true, devPanelEnabled: true },
    );
    expect(devOpenHtml).toContain('dev-open-flow-guide-btn');
    expect(devOpenHtml).toContain('dev-download-flow-pdf-btn');
    expect(devOpenHtml).toContain('Panduan Alur &amp; Dokumen Sistem');

    const modalHtml = renderToStaticMarkup(
      React.createElement(WholeSystemFlowModal, { open: true, onClose: () => undefined }),
    );
    expect(modalHtml).toContain('flow-guide-download-pdf-btn');
    expect(modalHtml).toContain('Unduh Dokumen PDF');

    expect(FLOW_GUIDE_PDF_FILENAME).toBe('Panduan_Alur_Sistem_Alora_Garment.pdf');
    const pdfBytes = buildWholeSystemFlowGuidePdfBytes();
    expect(pdfBytes.byteLength).toBeGreaterThan(8000);
    const pdfText = new TextDecoder('latin1').decode(pdfBytes);
    expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfText.endsWith('%%EOF')).toBe(true);
    expect(pdfText).toContain('/Count 5');
    expect(pdfText).toContain('/MediaBox [0 0 841.89 595.28]');
    expect(pdfText).toContain('ALORA GARMENT');
    expect(pdfText).toContain('Diagram Alur');
    expect(pdfText).toContain('Diagram Use Case');
    expect(pdfText).toContain('Selisih Rp 0');
  });
});
