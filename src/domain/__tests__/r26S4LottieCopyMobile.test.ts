import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { AtelierMicroLottie, getAtelierMicroLottieJson } from '../../components/shared';
import { CloudLedgerAlertBannerView } from '../../components/shared/CloudLedgerAlertBanner';
import { auditGoLiveSecurityReadiness } from '../../config/runtimeMode';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP,
} from '../../data/seedIndex';
import { buildRoleWorkspaceHome } from '../roleWorkspaceBlueprint';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';
import { AksesorisPage } from '../../features/aksesoris/AksesorisPage';
import { InventoryTxFormFields } from '../../features/aksesoris/InventoryTxFormFields';
import { buildInventoryModalCopy } from '../../features/aksesoris/inventoryActionHelpers';
import { DevFloatingPanel } from '../../features/auth/DevFloatingPanel';
import { GoLiveSecurityGateCard } from '../../features/auth/GoLiveSecurityGateCard';
import { OwnerAccountManagerModal } from '../../features/auth/OwnerAccountManagerModal';
import { PengaturanPage } from '../../features/auth/PengaturanPage';
import { WarehouseMasterSettingsCard } from '../../features/auth/WarehouseMasterSettingsCard';
import { AuditActivityPanel } from '../../features/dashboard/AuditActivityPanel';
import { ProductionFlowInfographic } from '../../features/dashboard/ProductionFlowInfographic';
import { RoleWorkspaceHomeSection } from '../../features/dashboard/RoleWorkspaceHomeSection';
import { WarehouseInventoryDirectoryPanel } from '../../features/dashboard/WarehouseInventoryDirectoryPanel';
import { WarehouseSpkMonitorPanel } from '../../features/dashboard/WarehouseSpkMonitorPanel';
import { LaporanValuasiPage } from '../../features/finance-hpp/LaporanValuasiPage';
import { PendingAccessoryPricePanel } from '../../features/finance-hpp/PendingAccessoryPricePanel';
import { PendingRollPriceAndPrintPanel } from '../../features/finance-hpp/PendingRollPriceAndPrintPanel';
import { WarehouseAssetBreakdownCard } from '../../features/finance-hpp/WarehouseAssetBreakdownCard';
import { FgOutboundFormCard } from '../../features/gudang-jadi/FgOutboundFormCard';
import { GudangJadiPage } from '../../features/gudang-jadi/GudangJadiPage';
import { GudangKainPage } from '../../features/gudang-kain/GudangKainPage';
import { PayrollBoronganPage } from '../../features/payroll-borongan/PayrollBoronganPage';
import { ProduksiWipPage } from '../../features/produksi-wip/ProduksiWipPage';
import { SpkKoordinatorPage } from '../../features/spk-koordinator/SpkKoordinatorPage';
import { DEV_SESSION_KEY, PRESET_STORAGE_KEY, SESSION_USER_KEY, STORAGE_KEY } from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { buildValuationInput } from '../../store/valuationMemoCache';
import type { UserRole } from '../../types';
import { classifyCameraError } from '../../utils/cameraErrorHelper';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { makeMemoryWindow, setMockWindow } from './reactTestHost';

interface NodeDirEntry { name: string; isDirectory(): boolean; isFile(): boolean; }
interface NodeFs { readdirSync(d: string, o: { withFileTypes: true }): NodeDirEntry[]; readFileSync(p: string, e: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...s: string[]): string; resolve(...s: string[]): string; relative(a: string, b: string): string; }
interface NodeUrl { fileURLToPath(u: string): string; }
interface NodeCp { execSync(cmd: string, opts: { cwd: string; encoding: 'utf8' }): string; }

const origWindow = (globalThis as { window?: unknown }).window;
const importBuiltin = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

async function getNodePaths() {
  const [fs, path, url, cp] = await Promise.all([
    importBuiltin<NodeFs>('node:fs'), importBuiltin<NodePath>('node:path'),
    importBuiltin<NodeUrl>('node:url'), importBuiltin<NodeCp>('node:child_process'),
  ]);
  const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
  return { fs, path, cp, srcRoot, repoRoot: path.resolve(srcRoot, '..') };
}

function collectSrcFiles(fs: NodeFs, path: NodePath, dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '__tests__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectSrcFiles(fs, path, full));
    else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function renderWithStore(dataset: AloraDataset, role: UserRole, el: React.ReactElement, dev = false): string {
  const user = dataset.users.find((u) => u.role === role && u.isActive) ?? dataset.users[0];
  const init: Record<string, string> = {
    [STORAGE_KEY]: JSON.stringify(dataset),
    [SESSION_USER_KEY]: user.id,
    [PRESET_STORAGE_KEY]: 'ringkas',
  };
  if (dev) init[DEV_SESSION_KEY] = '1';
  setMockWindow(makeMemoryWindow(init));
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, {
    auditRpcTransport: null, demoLedgerTransport: null, devPanelEnabled: dev, children: el,
  }));
}

afterEach(() => { setMockWindow(origWindow); });

describe('S4 Acceptance & Regression Suite (F-20, F-21, F-22, E2, F-23, R2)', () => {
  it('1. F-20: AtelierMicroLottie permanent mount, isReady SVG cover, IO reveal, external trigger & Lottie geometry', async () => {
    const { fs, path, srcRoot } = await getNodePaths();
    const lottieSrc = fs.readFileSync(path.join(srcRoot, 'components/shared/AtelierMicroLottie.tsx'), 'utf8');
    expect(lottieSrc).not.toMatch(/key=\{[^}]*playNonce/);
    expect(lottieSrc).toContain('key={`${kind}-${tone}`}');
    expect(lottieSrc).toContain("triggerOn?: AtelierLottieTrigger");
    expect(lottieSrc).toContain("'external'");
    expect(lottieSrc).toContain('const showLottieLayer = isReady && showAnimated');
    expect(lottieSrc).toContain('IntersectionObserver');
    expect(lottieSrc).toContain('threshold: 0.25');
    expect(lottieSrc).toContain("showLottieLayer ? 'opacity-100' : 'opacity-0'");
    expect(lottieSrc).toContain('onPointerEnter={allowHover ? triggerOnce : undefined}');
    expect(lottieSrc).toContain('onClick={allowClick ? triggerOnce : undefined}');

    const lottieHtml = renderToStaticMarkup(React.createElement(AtelierMicroLottie, {
      kind: 'fabric_roll', triggerOn: 'external', triggerSeq: 0,
    }));
    expect(lottieHtml).toContain('data-atelier-lottie="fabric_roll"');

    const rollDoc = getAtelierMicroLottieJson('fabric_roll');
    const boltLayer = rollDoc.layers.find((l) => l.nm === 'FabricBolt') as {
      shapes: Array<{ nm: string; it: Array<{ ty: string; ks?: { k?: { c?: boolean; v?: number[][] } } }> }>;
    };
    const boltShapes = boltLayer.shapes.find((s) => s.nm === 'Bolt')!.it.filter((x) => x.ty === 'sh');
    expect(boltShapes[0].ks?.k?.c).toBe(false);
    expect(boltShapes[1].ks?.k?.c).toBe(false);
    expect(boltShapes.every((x) => (x.ks?.k?.v?.length ?? 0) === 2)).toBe(true);

    const hangerDoc = getAtelierMicroLottieJson('garment_hanger');
    const hangerLayer = hangerDoc.layers.find((l) => l.nm === 'AtelierHanger') as {
      ks: { a: { k: number[] }; p: { k: number[] } };
    };
    expect(hangerLayer.ks.a.k).toEqual([24, 11, 0]);
    expect(hangerLayer.ks.p.k).toEqual([24, 11, 0]);

    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const roleHome = buildRoleWorkspaceHome({
      viewer: owner, allowedTabs: getEffectiveAllowedTabs(owner, seed.companySettings.enablePayrollModule),
      enablePayrollModule: seed.companySettings.enablePayrollModule, fabricRolls: seed.fabricRolls,
      suratJalanReturs: seed.suratJalanReturs, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
      sewingAssignments: seed.sewingAssignments, qcInspections: seed.qcInspections, steamEntries: seed.steamEntries,
      fgBatches: seed.fgBatches, fgUnits: seed.fgUnits, customerReturns: seed.customerReturns,
      inventoryItems: seed.inventoryItems, minStockAlerts: [], pieceRateLedger: seed.pieceRateLedger,
      valuationReport: calculateFactoryValuation(buildValuationInput(seed)),
    });
    const heroHtml = renderToStaticMarkup(React.createElement(RoleWorkspaceHomeSection, {
      model: roleHome, viewerRole: 'owner', showHeroBanner: true, unitBalanced: true, onNavigateTab: () => undefined,
    }));
    expect(heroHtml).toContain('alora-glass-dark flex h-11 w-11');
    expect(heroHtml).not.toContain('alora-glass-dark hidden sm:flex');

    const roleHomeSrc = fs.readFileSync(path.join(srcRoot, 'features/dashboard/RoleWorkspaceHomeSection.tsx'), 'utf8');
    expect(roleHomeSrc).toContain('triggerOn="external"');
    expect(roleHomeSrc).toContain('triggerSeq={headerIconSeq}');
    const flowSrc = fs.readFileSync(path.join(srcRoot, 'features/dashboard/ProductionFlowInfographic.tsx'), 'utf8');
    expect(flowSrc).toContain('triggerOn="external"');
    const flowHtml = renderToStaticMarkup(React.createElement(ProductionFlowInfographic, {
      readyRollCount: 4, readyYards: 240, pendingScanRolls: 0, quarantineRollCount: 0,
      cutPcs: 100, activeSpkCount: 2, preQcPcs: 20, transitPcs: 10, fgTotalPcs: 70,
      fgGradeA: 65, fgGradeB: 5, shippedPcs: 0, allowedTabs: ['dashboard'],
      onNavigateTab: () => undefined,
    }));
    expect(flowHtml).toContain('alora-tactile-surface');
  });

  it('2. F-21: Tactile surface CSS, 8 module headers + R25 panels, odd-grid classes & CloudLedgerAlertBanner booting jump fix', async () => {
    const { fs, path, srcRoot } = await getNodePaths();
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');
    expect(css).toMatch(/@media \(hover: hover\)\s*\{\s*\.alora-tactile-card:hover/);
    expect(css).toContain('.alora-tactile-surface');
    expect(css).not.toContain('.alora-tactile-surface:active');
    expect(css).toContain('.alora-odd-last-full-lg');
    expect(css).toContain('.md\\:max-h-\\[65vh\\]');

    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;
    const report = calculateFactoryValuation(buildValuationInput(seed));

    for (const [role, el] of [
      ['admin_gudang', React.createElement(GudangKainPage)],
      ['admin_gudang', React.createElement(GudangJadiPage)],
      ['admin_inventory', React.createElement(AksesorisPage)],
      ['admin_produksi', React.createElement(ProduksiWipPage)],
      ['owner', React.createElement(PengaturanPage)],
      ['owner', React.createElement(LaporanValuasiPage)],
      ['koordinator_produksi', React.createElement(SpkKoordinatorPage)],
      ['admin_finance', React.createElement(PayrollBoronganPage)],
    ] as ReadonlyArray<[UserRole, React.ReactElement]>) {
      expect(renderWithStore(seed, role, el)).toContain('alora-tactile-surface');
    }

    const auditHtml = renderToStaticMarkup(React.createElement(AuditActivityPanel, { auditLogs: seed.auditLogs, showFinancials: true }));
    expect(auditHtml).toContain('alora-tactile-surface');
    expect(auditHtml).toContain('alora-odd-last-full-lg');

    const whMasterHtml = renderToStaticMarkup(React.createElement(WarehouseMasterSettingsCard, {
      warehouses: seed.warehouses, onUpsertWarehouse: () => ({ ok: true, message: 'ok' }), onFeedback: () => undefined,
    }));
    expect(whMasterHtml).toContain('alora-tactile-surface');
    expect(whMasterHtml).toContain('alora-odd-last-full-all');

    expect(renderToStaticMarkup(React.createElement(OwnerAccountManagerModal, {
      request: { mode: 'create' }, warehouses: seed.warehouses, onClose: () => undefined,
      onCreateUser: () => ({ ok: false, message: 'noop' }), onUpdateIdentity: () => ({ ok: false, message: 'noop' }),
      onResetPin: () => ({ ok: false, message: 'noop' }), onSuccess: () => undefined,
    }))).toContain('alora-odd-last-full-all');
    expect(renderWithStore(seed, 'owner', React.createElement(DevFloatingPanel, { defaultOpen: true }), true)).toContain('alora-odd-last-full-all');

    expect(renderToStaticMarkup(React.createElement(WarehouseSpkMonitorPanel, {
      rows: [], spkMotifs: seed.spkMotifs, fabricMotifs: seed.fabricMotifs, onNavigateTab: () => undefined,
    }))).toContain('alora-tactile-surface');
    expect(renderWithStore(seed, 'owner', React.createElement(WarehouseInventoryDirectoryPanel, {
      allowedTabs: ['dashboard'], onNavigateTab: () => undefined,
    }))).toContain('alora-tactile-surface');
    expect(renderToStaticMarkup(React.createElement(GoLiveSecurityGateCard, {
      users: seed.users, companySettings: seed.companySettings, isCloudLedgerActive: false,
      onUpdateCompanySettings: () => ({ ok: true, message: 'ok' }), onJumpToUsers: () => undefined, onFeedback: () => undefined,
    }))).toContain('alora-tactile-surface');
    expect(renderToStaticMarkup(React.createElement(PendingRollPriceAndPrintPanel, {
      report, assetRows: [], totalOnHandAndClaimRp: 0, isBalanced: true,
      fabricRolls: seed.fabricRolls, fabricMotifs: seed.fabricMotifs, currentUser: owner,
      printOpen: false, onClosePrint: () => undefined,
      onSettleRollPrice: () => ({ ok: true, message: 'ok' }), onCorrectRollPrice: () => ({ ok: true, message: 'ok' }),
      onFeedback: () => undefined,
    }))).toContain('alora-tactile-surface');
    expect(renderToStaticMarkup(React.createElement(PendingAccessoryPricePanel, {
      inventoryItems: seed.inventoryItems, currentUser: owner,
      onSetInventoryItemPrice: () => ({ ok: true, message: 'ok' }), onFeedback: () => undefined,
    }))).toContain('alora-tactile-surface');

    expect(renderToStaticMarkup(React.createElement(CloudLedgerAlertBannerView, {
      cloudStatus: 'booting', cloudNotice: null, currentUser: gudang, onReload: async () => true,
    }))).toBe('');
    expect(renderToStaticMarkup(React.createElement(CloudLedgerAlertBannerView, {
      cloudStatus: 'offline_error', cloudNotice: null, currentUser: gudang, onReload: async () => true,
    }))).toContain('cloud-ledger-offline-banner');
    const conflictGudang = renderToStaticMarkup(React.createElement(CloudLedgerAlertBannerView, {
      cloudStatus: 'conflict',
      cloudNotice: {
        kind: 'version_conflict', title: 'Konflik Versi', message: 'Data berubah',
        unsavedSummary: 'Terima kain Rp 1.500.000', updatedByName: 'Budi', remoteVersion: 5,
      },
      currentUser: gudang, onReload: async () => true,
    }));
    expect(conflictGudang).toContain('cloud-ledger-conflict-banner');
    expect(conflictGudang).toContain('[Nominal Disembunyikan]');
    expect(conflictGudang).not.toContain('Rp 1.500.000');
  });

  it('3. F-22 & E2: >=44px mobile tap targets, shrink-0 breakdown amounts & zero unprefixed max-h-[65vh] scroll traps', async () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const report = calculateFactoryValuation(buildValuationInput(seed));

    const outboundHtml = renderToStaticMarkup(React.createElement(FgOutboundFormCard, {
      readyBatches: seed.fgBatches, warehouses: seed.warehouses, selectedBatchId: seed.fgBatches[0].id,
      selectedBatch: seed.fgBatches[0], spkMap: new Map(seed.spks.map((s) => [s.id, s])),
      spkMotifMap: new Map(seed.spkMotifs.map((sm) => [sm.id, sm])), modelMap: new Map(seed.models.map((m) => [m.id, m])),
      motifMap: new Map(seed.fabricMotifs.map((f) => [f.id, f])), channel: 'Offline / Grosir', channelNote: 'Resi 123',
      batchQty: 1, inStockUnitsForSelected: [], onSelectBatch: () => undefined, onChangeChannel: () => undefined,
      onChangeChannelNote: () => undefined, onChangeBatchQty: () => undefined, onSubmitBatch: () => undefined,
      onOpenScanner: () => undefined, onFullRemainingClearance: () => undefined,
    }));
    expect(outboundHtml).toContain('min-h-11');
    expect(outboundHtml).not.toContain('min-h-8');

    const breakdownHtml = renderToStaticMarkup(React.createElement(WarehouseAssetBreakdownCard, { report, currentUser: owner, dataset: seed }));
    const ddTags = breakdownHtml.match(/<dd\b[^>]*>/g) ?? [];
    expect(ddTags.length).toBeGreaterThan(0);
    for (const dd of ddTags) expect(dd).toContain('shrink-0');

    const { fs, path, srcRoot } = await getNodePaths();
    for (const rel of [
      'features/auth/AppShell.tsx', 'features/dashboard/WarehouseInventoryDirectoryPanel.tsx',
      'components/warehouse/WarehouseTransferModal.tsx', 'features/gudang-kain/FabricStockTable.tsx',
      'components/warehouse/WarehouseSiteFilterBar.tsx',
    ]) {
      expect(fs.readFileSync(path.join(srcRoot, rel), 'utf8')).not.toContain('min-h-9');
    }
    for (const file of collectSrcFiles(fs, path, srcRoot)) {
      expect(fs.readFileSync(file, 'utf8')).not.toMatch(/(?<![:\w-])max-h-\[65vh\]\s+overflow-y-auto/);
    }
  });

  it('4. F-23 & R2 Preservation: anti-slop copy, zero slate-*, zero UI ->, R2 wholeSystemFlowData intact, zero drift & caps', async () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const auditCopy = auditGoLiveSecurityReadiness({
      users: seed.users, companySettings: seed.companySettings, buildDevFlag: true, isCloudLedgerActive: false,
    }).checklist.map((c) => `${c.label} ${c.detail}`).join(' ');
    expect(auditCopy).not.toContain('VITE_ENABLE_DEV_PANEL');
    expect(auditCopy).not.toContain('bypass login dev/9999');
    expect(auditCopy).not.toContain('lokal browser');

    const gateHtml = renderToStaticMarkup(React.createElement(GoLiveSecurityGateCard, {
      users: seed.users, companySettings: seed.companySettings, isCloudLedgerActive: false,
      onUpdateCompanySettings: () => ({ ok: true, message: 'ok' }), onJumpToUsers: () => undefined, onFeedback: () => undefined,
    }));
    expect(gateHtml).not.toContain('VITE_ENABLE_DEV_PANEL');
    expect(gateHtml).not.toContain('bypass login dev/9999');
    expect(gateHtml).not.toContain('SQL Cutover &amp; Vercel Env');

    const cam = classifyCameraError(new Error('no'), { hasMediaDevices: false });
    expect(`${cam.title} ${cam.message}`.toLowerCase()).not.toContain('browser');
    expect(`${cam.title} ${cam.message}`).not.toContain('API kamera');

    const txHtml = renderToStaticMarkup(React.createElement(InventoryTxFormFields, {
      txType: 'in', item: seed.inventoryItems[0], activeSpks: seed.spks, modelMap: new Map(seed.models.map((m) => [m.id, m])),
      qty: 10, onChangeQty: () => undefined, inUnitPriceInput: '500', onChangeInUnitPriceInput: () => undefined,
      allocationTarget: 'umum', onChangeAllocationTarget: () => undefined, spkId: '', onChangeSpkId: () => undefined,
      notes: '', onChangeNotes: () => undefined, opnameDelta: 0, showFinancials: true,
    }));
    expect(txHtml).not.toContain('Weighted Average');
    expect(txHtml).toContain('Harga Rata-Rata Berjalan');

    const modalCopy = buildInventoryModalCopy({
      modal: { kind: 'add_item' }, skuCode: 'SKU-1', itemName: 'Kancing', category: 'aksesoris', unit: 'pcs',
      minStock: 10, photoUrl: '', qty: 1, inUnitPriceInput: '0', notes: '', warehouseId: seed.warehouses[0].id,
      warehouses: seed.warehouses, currentUser: owner,
    });
    expect(JSON.stringify(modalCopy)).not.toContain('file kosong');

    const { fs, path, srcRoot } = await getNodePaths();
    for (const rel of [
      'features/finance-hpp/PendingRollPriceAndPrintPanel.tsx', 'features/finance-hpp/PendingAccessoryPricePanel.tsx',
      'features/finance-hpp/RollPriceCorrectionModal.tsx', 'features/aksesoris/InventorySetPriceFields.tsx',
      'features/aksesoris/inventoryActionHelpers.ts', 'features/aksesoris/AccessoryWarehouseTransferModal.tsx',
    ]) {
      expect(fs.readFileSync(path.join(srcRoot, rel), 'utf8')).not.toContain('Selisih Rp 0');
    }
    expect(fs.readFileSync(path.join(srcRoot, 'features/auth/AppShell.tsx'), 'utf8')).not.toContain('browser ini');
    // R27 intentionally replaced "Karantina" & developer jargon with plain factory copy + added 'kamus' tab in wholeSystemFlowData.ts.
    const flowDataSrc = fs.readFileSync(path.join(srcRoot, 'features/dashboard/wholeSystemFlowData.ts'), 'utf8');
    expect(flowDataSrc).toContain("'kamus'");
    expect(flowDataSrc).not.toMatch(/karantina/i);
    expect(flowDataSrc).not.toMatch(/extra_capabilities|titik_kancing|return_from_spk/);

    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    let fontMonoTsxLines = 0;
    const ma1Caps: Record<string, number> = {
      'features/gudang-kain/GudangKainPage.tsx': 320, 'features/aksesoris/AksesorisPage.tsx': 365,
      'features/gudang-jadi/GudangJadiPage.tsx': 370, 'features/produksi-wip/ProduksiWipPage.tsx': 385,
      'features/spk-koordinator/SpkKoordinatorPage.tsx': 360, 'features/finance-hpp/LaporanValuasiPage.tsx': 270,
      'features/auth/LoginPage.tsx': 360,
    };
    for (const file of collectSrcFiles(fs, path, srcRoot)) {
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split('\n');
      const rel = path.relative(srcRoot, file).replace(/\\/g, '/');
      expect(lines.length).toBeLessThanOrEqual(ma1Caps[rel] ?? 400);
      expect(content).not.toMatch(/(bg|border|text)-slate-/);
      expect(content).not.toMatch(/:\s*any\b|\bas\s+any\b/);
      if (file.endsWith('.tsx')) {
        expect(emojiRegex.test(content)).toBe(false);
        expect(content).not.toContain('-&gt;');
        const noComments = content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
        expect(noComments).not.toMatch(/['"`][^'"`]*->[^'"`]*['"`]|>\s*[^<\n]*->/);
        fontMonoTsxLines += lines.filter((l) => l.includes('font-mono')).length;
      }
    }
    expect(fontMonoTsxLines).toBeLessThanOrEqual(130);

    const rVal = calculateFactoryValuation(buildValuationInput(seed));
    expect(getReconciledAssetDisplayBuckets(rVal).totalFactoryAssetRp).toBe(18_074_200);
    expect(Math.abs(rVal.conservationDriftExactRp)).toBe(0);
    const kVal = calculateFactoryValuation(buildValuationInput(createRichDemoAloraState()));
    expect(getReconciledAssetDisplayBuckets(kVal).totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
    expect(Math.abs(kVal.conservationDriftExactRp)).toBe(0);
  });
});
