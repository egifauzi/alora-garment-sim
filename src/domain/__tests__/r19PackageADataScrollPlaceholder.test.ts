import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { AloraSelect, MarqueeTextInput, NumericInput } from '../../components/shared';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP,
} from '../../data/seedIndex';
import { FabricMotifSummaryGrid } from '../../features/gudang-kain/FabricMotifSummaryGrid';
import { FabricStockDesktopTable } from '../../features/gudang-kain/FabricStockDesktopTable';
import { FabricStockMobileCards } from '../../features/gudang-kain/FabricStockMobileCards';
import { FgBatchMobileCards } from '../../features/gudang-jadi/FgBatchMobileCards';
import { FgCustomerReturnTab } from '../../features/gudang-jadi/FgCustomerReturnTab';
import { FgOutboundHistoryTable } from '../../features/gudang-jadi/FgOutboundHistoryTable';
import { FgStockDesktopTable } from '../../features/gudang-jadi/FgStockDesktopTable';
import { FgStockScanInTab } from '../../features/gudang-jadi/FgStockScanInTab';
import { SteamBatchHistoryCard } from '../../features/produksi-wip/SteamBatchHistoryCard';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { FabricRollStatus, UserRole } from '../../types';
import {
  resolveActualFabricRollLocation,
  resolveActualFgBatchLocation,
} from '../actualLocationResolver';
import {
  calculateFactoryValuation,
  getReconciledAssetDisplayBuckets,
} from '../valuationEngine';
import {
  buildWarehouseDirectoryItems,
  filterWarehouseDirectoryItems,
} from '../warehouseDirectoryEngine';

interface NodeDirent { name: string; isDirectory(): boolean; }
interface NodeFs {
  readFileSync(p: string, enc: 'utf8'): string;
  readdirSync(p: string, opts: { withFileTypes: true }): NodeDirent[];
}
interface NodePath { dirname(p: string): string; resolve(...parts: string[]): string; join(...parts: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

async function getNodeTools() {
  const [fs, path, url] = await Promise.all([
    importNode<NodeFs>('node:fs'), importNode<NodePath>('node:path'), importNode<NodeUrl>('node:url'),
  ]);
  const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
  return { fs, path, srcRoot };
}

function collectTsxFiles(fs: NodeFs, path: NodePath, dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__') out.push(...collectTsxFiles(fs, path, full));
    } else if (entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

const originalWindow = globalThis.window;
afterEach(() => {
  if (originalWindow === undefined) delete (globalThis as { window?: unknown }).window;
  else globalThis.window = originalWindow;
});

function renderAsRole(dataset: AloraDataset, preset: 'ringkas' | 'kaya', role: UserRole, node: React.ReactElement): string {
  const user = dataset.users.find((u) => u.role === role);
  if (!user) throw new Error(`Missing seed user for ${role}`);
  const store = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
    ['alora_garment_dataset_preset_v1', preset],
  ]);
  const fakeStorage = {
    get length() { return store.size; },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, node));
}

function calcVal(s: AloraDataset) {
  return calculateFactoryValuation({
    models: s.models, motifs: s.fabricMotifs, rolls: s.fabricRolls,
    suratJalanReturs: s.suratJalanReturs, spks: s.spks, spkMotifs: s.spkMotifs,
    qcInspections: s.qcInspections, fgBatches: s.fgBatches, outboundLogs: s.outboundLogs,
    customerReturns: s.customerReturns, inventoryItems: s.inventoryItems,
    inventoryTransactions: s.inventoryTransactions, pieceRateLedger: s.pieceRateLedger,
    wasteLogs: s.wasteLogs,
  });
}

describe('R19 Package A — Data Sync (#22), Actual Location Truth (#26), Scroll Comfort (#23), Global Placeholders (#25)', () => {
  it('#22 MAYOR: Kartu Motif rack health, yards, Aman/Stok Menipis, and QR count remain truthful under Di Meja Cutting & non-rack filters', () => {
    const kaya = createRichDemoAloraState();
    const targetMotif = kaya.fabricMotifs[0];
    const base = kaya.fabricRolls[0];
    const customRolls = [
      ...kaya.fabricRolls.filter((r) => r.motifId !== targetMotif.id),
      { ...base, id: 'r-rack-1', qrCode: 'ALR-R-900001', motifId: targetMotif.id, status: 'in_stock' as const, rackLocation: 'RAK-A1', yardInitial: targetMotif.minStockYards + 120 },
      { ...base, id: 'r-rack-2', qrCode: 'ALR-R-900002', motifId: targetMotif.id, status: 'in_stock' as const, rackLocation: 'RAK-A2', yardInitial: 100 },
      { ...base, id: 'r-cut-1', qrCode: 'ALR-R-900003', motifId: targetMotif.id, status: 'issued_to_cutting' as const, rackLocation: 'RAK-A1', yardInitial: 95 },
      { ...base, id: 'r-cut-2', qrCode: 'ALR-R-900004', motifId: targetMotif.id, status: 'issued_to_cutting' as const, rackLocation: 'RAK-A2', yardInitial: 90 },
    ];

    const nonRackFilters: FabricRollStatus[] = ['issued_to_cutting', 'karantina_retur', 'consumed_in_spk'];
    for (const activeFilter of nonRackFilters) {
      const filtered = activeFilter === 'issued_to_cutting'
        ? customRolls.filter((r) => r.motifId === targetMotif.id && r.status === 'issued_to_cutting')
        : [];
      const html = renderToStaticMarkup(
        React.createElement(FabricMotifSummaryGrid, {
          fabricMotifs: [targetMotif], fabricRolls: customRolls, filteredRolls: filtered,
          activeStatusFilter: activeFilter, hasActiveSearch: false, motifFilter: 'ALL',
          canPrintQr: true, onToggleMotifFilter: () => undefined, onPrintRolls: () => undefined,
        }),
      );
      expect(html).toContain('Aman');
      expect(html).not.toContain('Stok Menipis');
      expect(html).not.toContain('0 Roll • 0 Yd');
      expect(html).toContain('2 Roll •');
      expect(html).toContain('Cetak QR (2)');
      expect(html).toContain('RAK-A1, RAK-A2');
      expect(html).toContain('data-testid="motif-filter-context"');
      if (activeFilter === 'issued_to_cutting') {
        expect(html).toContain('Saringan: 2 Roll Di Meja Cutting');
      }
    }
  });

  it('#26: Actual location resolver & Dashboard directory reflect real floor/quarantine/steam positions with 0% Rp and Rp 0 drift', () => {
    expect(resolveActualFabricRollLocation({ status: 'in_stock', rackLocation: 'RAK-A1' }))
      .toEqual({ currentLocation: 'RAK-A1', historyLabel: undefined, isAtWarehouseRack: true });
    expect(resolveActualFabricRollLocation({ status: 'issued_to_cutting', rackLocation: 'RAK-C2' }))
      .toEqual({ currentLocation: 'Di Meja Cutting', historyLabel: 'Asal RAK-C2', isAtWarehouseRack: false });
    expect(resolveActualFabricRollLocation({ status: 'pending_scan_in', rackLocation: 'AREA-TERIMA' }))
      .toEqual({ currentLocation: 'AREA-TERIMA', historyLabel: undefined, isAtWarehouseRack: false });
    expect(resolveActualFabricRollLocation({ status: 'menunggu_terima_retur', rackLocation: 'RUANG-PRODUKSI' }))
      .toEqual({ currentLocation: 'Ruang Produksi (Menunggu Dijemput)', historyLabel: undefined, isAtWarehouseRack: false });
    expect(resolveActualFabricRollLocation({ status: 'karantina_retur', rackLocation: 'BP-RETUR-01' }))
      .toEqual({ currentLocation: 'Rak Retur (BP-RETUR-01)', historyLabel: undefined, isAtWarehouseRack: false });
    expect(resolveActualFabricRollLocation({ status: 'karantina_retur', rackLocation: 'RAK-B1' }))
      .toEqual({ currentLocation: 'Rak Retur Supplier', historyLabel: 'Asal RAK-B1', isAtWarehouseRack: false });
    expect(resolveActualFabricRollLocation({ status: 'dikirim_ke_supplier', rackLocation: 'KARANTINA-RETUR' }))
      .toEqual({ currentLocation: 'Dikirim ke Supplier', historyLabel: undefined, isAtWarehouseRack: false });
    expect(resolveActualFgBatchLocation({ status: 'pending_scan_in', rackLocation: 'FG-GRADE-B' }))
      .toEqual({ currentLocation: 'Transit QC', historyLabel: 'Tujuan FG-GRADE-B', isAtWarehouseRack: false });
    expect(resolveActualFgBatchLocation({ status: 'in_stock', rackLocation: 'FG-A1' }))
      .toEqual({ currentLocation: 'FG-A1', historyLabel: undefined, isAtWarehouseRack: true });
    expect(resolveActualFgBatchLocation({ status: 'in_stock', rackLocation: 'FG-C1' }, 12))
      .toEqual({ currentLocation: 'FG-C1', historyLabel: '12 Pcs di Transit QC', isAtWarehouseRack: false });

    const kaya = createRichDemoAloraState();
    const cuttingRoll = kaya.fabricRolls.find((r) => r.status === 'issued_to_cutting')!;
    const motifMap = new Map(kaya.fabricMotifs.map((m) => [m.id, m]));
    const typeMap = new Map(kaya.fabricTypes.map((t) => [t.id, t]));
    const spkMap = new Map(kaya.spks.map((s) => [s.id, s]));
    const spkMotifMap = new Map(kaya.spkMotifs.map((sm) => [sm.id, sm]));
    const modelMap = new Map(kaya.models.map((m) => [m.id, m]));

    const fabricDesktopHtml = renderToStaticMarkup(
      React.createElement(FabricStockDesktopTable, {
        rolls: [cuttingRoll], motifMap, typeMap, spkMap, showFinancials: false,
        currentUser: null, canPrintQr: true, onPrintRoll: () => undefined,
      }),
    );
    const fabricMobileHtml = renderToStaticMarkup(
      React.createElement(FabricStockMobileCards, {
        rolls: [cuttingRoll], motifMap, typeMap, spkMap, showFinancials: false,
        currentUser: null, canPrintQr: true, onPrintRoll: () => undefined,
      }),
    );
    expect(fabricDesktopHtml).toContain('Di Meja Cutting');
    expect(fabricDesktopHtml).toContain(`Asal ${cuttingRoll.rackLocation}`);
    expect(fabricMobileHtml).toContain('Lokasi Saat Ini');
    expect(fabricMobileHtml).toContain('Di Meja Cutting');
    expect(fabricMobileHtml).toContain(`Asal ${cuttingRoll.rackLocation}`);

    const pendingBatch = kaya.fgBatches.find((b) => b.status === 'pending_scan_in')!;
    const fgDesktopHtml = renderToStaticMarkup(
      React.createElement(FgStockDesktopTable, {
        viewMode: 'scan_in', batches: [pendingBatch], fgUnits: kaya.fgUnits,
        pendingUnitCountByBatch: new Map(), spkMap, spkMotifMap, modelMap, motifMap,
        canWrite: true, canPrintQr: true, onPrintBatch: () => undefined,
        onPrintUnits: () => undefined, onToggleInspect: () => undefined, onOpenScanIn: () => undefined,
      }),
    );
    const fgMobileHtml = renderToStaticMarkup(
      React.createElement(FgBatchMobileCards, {
        batches: [pendingBatch], fgUnits: kaya.fgUnits, spkMap, spkMotifMap, modelMap, motifMap,
        canWrite: true, canPrintQr: true, onPrintBatch: () => undefined,
        onPrintUnits: () => undefined, onToggleInspect: () => undefined, onOpenScanIn: () => undefined,
      }),
    );
    const steamHtml = renderToStaticMarkup(
      React.createElement(SteamBatchHistoryCard, {
        canPrintQr: true, spks: kaya.spks, spkMotifs: kaya.spkMotifs, models: kaya.models,
        fabricMotifs: kaya.fabricMotifs, fgBatches: [pendingBatch], fgUnits: kaya.fgUnits,
        onPrintLabels: () => undefined,
      }),
    );
    expect(fgDesktopHtml).toContain('Transit QC');
    expect(fgDesktopHtml).toContain(`Tujuan ${pendingBatch.rackLocation}`);
    expect(fgMobileHtml).toContain('Transit QC');
    expect(steamHtml).toContain('Transit QC');

    const dirItems = buildWarehouseDirectoryItems({
      fabricTypes: kaya.fabricTypes, fabricMotifs: kaya.fabricMotifs, fabricRolls: kaya.fabricRolls,
      remnantPermakStocks: kaya.remnantPermakStocks, fgBatches: kaya.fgBatches,
      inventoryItems: kaya.inventoryItems, models: kaya.models, spks: kaya.spks, spkMotifs: kaya.spkMotifs,
    });
    const matchedByCuttingQr = filterWarehouseDirectoryItems(dirItems, {
      category: 'all', stockStatus: 'all', query: cuttingRoll.qrCode,
    });
    expect(matchedByCuttingQr.map((i) => i.category).sort()).toEqual(['kain', 'roll_kain']);
    expect(matchedByCuttingQr.every((i) => i.rackSummary.includes('Di Meja Cutting'))).toBe(true);
    expect(dirItems.find((i) => i.code === pendingBatch.batchQr)?.rackSummary).toContain('Transit QC');
    expect(dirItems.some((i) => i.qtyLabel.includes('Rp') || i.subtitle.includes('Rp'))).toBe(false);

    const ringkas = createInitialAloraState();
    const rVal = calcVal(ringkas);
    const kVal = calcVal(kaya);
    expect(getReconciledAssetDisplayBuckets(rVal).totalFactoryAssetRp).toBe(18_074_200);
    expect(Math.abs(rVal.conservationDriftExactRp)).toBe(0);
    expect(getReconciledAssetDisplayBuckets(kVal).totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
    expect(Math.abs(kVal.conservationDriftExactRp)).toBe(0);
  });

  it('#23: All 3 Gudang Jadi tables unify to lg:overflow-y-auto lg:overflow-x-auto and CSS releases mobile traps while chaining desktop scroll', async () => {
    const kaya = createRichDemoAloraState();
    const scanInHtml = renderAsRole(
      kaya, 'kaya', 'admin_gudang',
      React.createElement(FgStockScanInTab, {
        viewMode: 'ready_stock', canWrite: true, onPrintBatch: () => undefined,
        onPrintUnits: () => undefined, onNotify: () => undefined,
      }),
    );
    const outboundHtml = renderToStaticMarkup(
      React.createElement(FgOutboundHistoryTable, {
        outboundLogs: kaya.outboundLogs,
        batchMap: new Map(kaya.fgBatches.map((b) => [b.id, b])),
        spkMap: new Map(kaya.spks.map((s) => [s.id, s])),
        spkMotifMap: new Map(kaya.spkMotifs.map((sm) => [sm.id, sm])),
        modelMap: new Map(kaya.models.map((m) => [m.id, m])),
        motifMap: new Map(kaya.fabricMotifs.map((m) => [m.id, m])),
      }),
    );
    const returnHtml = renderAsRole(
      kaya, 'kaya', 'admin_gudang',
      React.createElement(FgCustomerReturnTab, { canWrite: true, onNotify: () => undefined }),
    );
    for (const html of [scanInHtml, outboundHtml, returnHtml]) {
      expect(html).toContain('lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto');
      expect(html).not.toContain('max-h-[65vh] overflow-auto');
    }

    const { fs, path, srcRoot } = await getNodeTools();
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');
    expect(css).toContain(':not(.alora-modal-enter *, .alora-select-popover *, [role="dialog"] *)');
    expect(css).toContain('.max-h-56');
    expect(css).toContain('.max-h-36');
    expect(css).toContain('overscroll-behavior-y: auto');
    expect(css).toContain('overscroll-behavior: contain');
  });

  it('#25: Marquee font scale matches 16px mobile / 12-14px desktop, NumericInput & AloraSelect are covered, and zero long raw <input> remains uncovered', async () => {
    const { fs, path, srcRoot } = await getNodeTools();
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');
    expect(css).toContain('.alora-marquee-measure');
    expect(css).toContain('font-size: 16px !important');

    const numHtml = renderToStaticMarkup(
      React.createElement(NumericInput, {
        value: null, allowEmpty: true, onChange: () => undefined, placeholder: 'Masukkan harga baru per yard',
      }),
    );
    expect(numHtml).toContain('data-marquee-active=');
    expect(numHtml).toContain('alora-marquee-measure');

    const selHtml = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: '', onChange: () => undefined, placeholder: 'Pilih opsi panjang untuk pengujian...',
        options: [{ value: '', label: 'Pilih opsi panjang untuk pengujian...' }],
      }),
    );
    expect(selHtml).toContain('title="Pilih opsi panjang untuk pengujian..."');

    const txtHtml = renderToStaticMarkup(
      React.createElement(MarqueeTextInput, {
        value: '', onChange: () => undefined, placeholder: 'Contoh: Revisi seri model / pembatalan PO...',
      }),
    );
    expect(txtHtml).toContain('alora-marquee-measure');

    const allowedRawInputFiles = new Set([
      'OverflowMarqueePlaceholder.tsx', 'ListSearchBar.tsx', 'AloraSelect.tsx',
      'NumericInput.tsx', 'MotifCombobox.tsx', 'FgUnitInspectorDrawer.tsx', 'LoginPage.tsx',
    ]);
    const uncoveredLongInputs: string[] = [];
    for (const file of collectTsxFiles(fs, path, srcRoot)) {
      const base = file.split('/').pop() ?? '';
      if (allowedRawInputFiles.has(base)) continue;
      const content = fs.readFileSync(file, 'utf8');
      const rawInputs = content.match(/<input\b[\s\S]*?\/>/g) ?? [];
      for (const tag of rawInputs) {
        const phMatch = tag.match(/placeholder="([^"]+)"/);
        if (phMatch && phMatch[1].length >= 17) uncoveredLongInputs.push(`${base}: "${phMatch[1]}"`);
      }
      expect(content).not.toMatch(/<textarea\b[^>]*alora-marquee/);
    }
    expect(uncoveredLongInputs).toEqual([]);
  });
});
