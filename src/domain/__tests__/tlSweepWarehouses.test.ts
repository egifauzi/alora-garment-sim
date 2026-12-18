import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { AksesorisPage } from '../../features/aksesoris/AksesorisPage';
import { InventoryActionModal } from '../../features/aksesoris/InventoryActionModal';
import { FgCustomerReturnFormCard } from '../../features/gudang-jadi/FgCustomerReturnFormCard';
import { FgOutboundFormCard } from '../../features/gudang-jadi/FgOutboundFormCard';
import { FgOutboundTab } from '../../features/gudang-jadi/FgOutboundTab';
import { FgOutboundUnitPicker } from '../../features/gudang-jadi/FgOutboundUnitPicker';
import { FgStockScanInTab } from '../../features/gudang-jadi/FgStockScanInTab';
import { FgUnitInspectorDrawer } from '../../features/gudang-jadi/FgUnitInspectorDrawer';
import { FabricGrnFieldsGrid } from '../../features/gudang-kain/FabricGrnFieldsGrid';
import { FabricGrnPanel } from '../../features/gudang-kain/FabricGrnPanel';
import { FabricReturTab } from '../../features/gudang-kain/FabricReturTab';
import { FabricScanSpkTab } from '../../features/gudang-kain/FabricScanSpkTab';
import { FabricStockTable } from '../../features/gudang-kain/FabricStockTable';
import { GudangKainPage } from '../../features/gudang-kain/GudangKainPage';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type {
  FabricRoll,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  OutboundLog,
  UserProfile,
} from '../../types';

interface NodeDirEntry {
  name: string;
  isDirectory(): boolean;
  isFile(): boolean;
}
interface NodeFs {
  readdirSync(dir: string, options: { withFileTypes: true }): NodeDirEntry[];
  readFileSync(filePath: string, encoding: 'utf8'): string;
}
interface NodePath {
  dirname(filePath: string): string;
  join(...segments: string[]): string;
  resolve(...segments: string[]): string;
}
interface NodeUrl {
  fileURLToPath(url: string): string;
}

async function importBuiltin<T>(spec: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ spec);
  return mod as T;
}

function renderWithStoreUser(
  dataset: AloraDataset,
  user: UserProfile,
  element: React.ReactElement,
  quotaFillBytes = 0,
): string {
  const mem = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
  ]);
  if (quotaFillBytes > 0) mem.set('alora_quota_fill', 'x'.repeat(quotaFillBytes));
  const fakeStorage = {
    get length() { return mem.size; },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => { mem.clear(); },
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage, sessionStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, element));
}

function extractTriggerById(html: string, id: string): string {
  const match = html.match(new RegExp(`<button[^>]*id="${id}"[^>]*>[\\s\\S]*?<\\/button>`));
  return match ? match[0] : '';
}

describe('Wave 2 — Family A/B/C Pattern Sweep in Warehouses (gudang-kain, gudang-jadi, aksesoris)', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('1. S08 + S09 + ENH-B5 (gudang-kain): wires disclosure ARIA, #alora-fabric-stock-table, Ke Scan Keluar SPK jump, and motif fallback on SPK options', () => {
    const seed = createInitialAloraState();
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;

    const pageHtml = renderWithStoreUser(seed, gudang, React.createElement(GudangKainPage));
    expect(pageHtml).toContain('Ke Panel Scan Roll');
    expect(pageHtml).toContain('Ke Scan Keluar SPK');
    expect(pageHtml).toContain('id="alora-fabric-stock-table"');
    expect(pageHtml).toContain('data-testid="fabric-open-motif-directory"');

    const grnHtml = renderWithStoreUser(
      seed,
      gudang,
      React.createElement(FabricGrnPanel, { onNotify: () => undefined, onPrintRolls: () => undefined }),
    );
    expect(grnHtml).toContain('aria-expanded="true"');
    expect(grnHtml).toContain('aria-controls="alora-fabric-grn-form-panel"');
    expect(grnHtml).toContain('id="alora-fabric-grn-form-panel"');

    const baseGrnProps = {
      fabricTypes: seed.fabricTypes,
      fabricMotifs: seed.fabricMotifs,
      fabricRolls: seed.fabricRolls,
      fabricTypeId: seed.fabricTypes[0].id,
      onChangeFabricTypeId: () => undefined,
      newTypeFormId: 'alora-new-fabric-type-form',
      onToggleNewType: () => undefined,
      onOpenManageTypes: () => undefined,
      motifName: '',
      onChangeMotifName: () => undefined,
      colorVariant: '',
      onChangeColorVariant: () => undefined,
      resolution: {
        mode: 'new_motif_code' as const,
        motifCode: 'MTF-NEW-001',
        startRollNumber: 1,
        endRollNumber: 1,
        hasActiveMatch: false,
        reason: 'Motif baru',
      },
      forceNewLot: false,
      onChangeForceNewLot: () => undefined,
      supplierName: '',
      onChangeSupplierName: () => undefined,
      rackLocation: 'AREA-TERIMA',
      onChangeRackLocation: () => undefined,
      minStockYards: 120,
      onChangeMinStockYards: () => undefined,
      pendingFinance: true,
      onChangePendingFinance: () => undefined,
      pricePerYardRp: 0,
      onChangePricePerYardRp: () => undefined,
      photoUrl: '',
      photoMeta: '',
      onPhotoUpload: () => undefined,
    };

    const closedHtml = renderToStaticMarkup(React.createElement(FabricGrnFieldsGrid, { ...baseGrnProps, showNewType: false }));
    expect(closedHtml).toContain('+ Jenis Bahan Baru');
    expect(closedHtml).toContain('aria-expanded="false"');

    const openHtml = renderToStaticMarkup(React.createElement(FabricGrnFieldsGrid, { ...baseGrnProps, showNewType: true }));
    expect(openHtml).toContain('Tutup Jenis Bahan');
    expect(openHtml).toContain('aria-expanded="true"');
    expect(openHtml).toContain('aria-controls="alora-new-fabric-type-form"');

    const activeSpk = seed.spks.find((s) => s.status !== 'completed' && s.status !== 'cancelled')!;
    const spkSm = seed.spkMotifs.find((sm) => sm.spkId === activeSpk.id)!;
    const motifPhoto = seed.fabricMotifs.find((m) => m.id === spkSm.motifId)!.photoUrl;
    const noModelPhotoDataset: AloraDataset = {
      ...seed,
      models: seed.models.map((m) => (m.id === activeSpk.modelId ? { ...m, samplePhotoUrl: '' } : m)),
    };
    const scanSpkHtml = renderWithStoreUser(
      noModelPhotoDataset,
      gudang,
      React.createElement(FabricScanSpkTab, { canWrite: true, onNotify: () => undefined }),
    );
    expect(scanSpkHtml).toContain('Ke Scan Keluar SPK');
    const spkTrigger = extractTriggerById(scanSpkHtml, 'alora-scan-out-spk');
    expect(spkTrigger).toContain('width="24"');
    expect(spkTrigger).toContain(motifPhoto);
  });

  it('2. S10 (gudang-kain): renders mobile sticky selection bar in KarantinaMobileList when canWrite && selectedRolls > 0', () => {
    const seed = createInitialAloraState();
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const baseRoll = seed.fabricRolls[0];
    const karRolls: FabricRoll[] = [
      { ...baseRoll, id: 'r-kar-1', qrCode: 'ALR-KAR-001', status: 'karantina_retur', yardReturned: 12, sjReturId: undefined },
      { ...baseRoll, id: 'r-kar-2', qrCode: 'ALR-KAR-002', status: 'karantina_retur', yardReturned: 15, sjReturId: undefined },
    ];
    const dataset: AloraDataset = { ...seed, fabricRolls: karRolls };

    const selectedHtml = renderWithStoreUser(
      dataset,
      gudang,
      React.createElement(FabricReturTab, { canWrite: true, onNotify: () => undefined, initialSelectedRollIds: ['r-kar-1', 'r-kar-2'] }),
    );
    expect(selectedHtml).toContain('sticky bottom-2 z-10');
    expect(selectedHtml).toContain('2 Roll dipilih');
    expect(selectedHtml).toContain('Buat SJ Retur');

    const emptySelHtml = renderWithStoreUser(dataset, gudang, React.createElement(FabricReturTab, { canWrite: true, onNotify: () => undefined }));
    expect(emptySelHtml).not.toContain('Roll dipilih');

    const readOnlyHtml = renderWithStoreUser(
      dataset,
      koord,
      React.createElement(FabricReturTab, { canWrite: false, onNotify: () => undefined, initialSelectedRollIds: ['r-kar-1'] }),
    );
    expect(readOnlyHtml).not.toContain('Roll dipilih');
  });

  it('3. DEFECT-B2, DEFECT-B3, DEFECT-B4 fallbacks, & DEFECT-C5 (gudang-jadi): renders thumbnails across polybag drawer, unit picker, and customer return outbound select', () => {
    const seed = createInitialAloraState();
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;
    const model = seed.models[0];
    const motif = seed.fabricMotifs[0];
    const spk = seed.spks[0];
    const sm = seed.spkMotifs.find((x) => x.spkId === spk.id) ?? seed.spkMotifs[0];

    const perPcsBatch: FinishedGoodsBatch = {
      id: 'fgb-pcs-1', batchQr: 'ALORA-FGB-PCS1', spkId: spk.id, spkMotifId: sm.id,
      grade: 'A', trackingMode: 'per_pcs', sizeLabel: 'MIX',
      initialPcs: 2, inStockPcs: 2, shippedPcs: 2, status: 'in_stock', rackLocation: 'FG-A1',
      createdAt: '2026-12-06T08:00:00+07:00',
    };
    const units: FinishedGoodsUnit[] = [
      { id: 'u-1', batchId: perPcsBatch.id, unitQr: 'ALORA-FGU-001', sizeLabel: 'M', status: 'in_stock' },
      { id: 'u-2', batchId: perPcsBatch.id, unitQr: 'ALORA-FGU-002', sizeLabel: 'L', status: 'in_stock' },
    ];

    const drawerHtml = renderToStaticMarkup(
      React.createElement(FgUnitInspectorDrawer, {
        batch: perPcsBatch, units, modelPhotoUrl: model.samplePhotoUrl, modelName: model.modelName,
        modelCode: model.modelCode, motifPhotoUrl: '', motifName: motif.motifName, onClose: () => undefined,
      }),
    );
    expect(drawerHtml.match(/class="[^"]*h-7 w-7[^"]*"/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(drawerHtml).toContain(model.samplePhotoUrl);

    const pickerHtml = renderToStaticMarkup(
      React.createElement(FgOutboundUnitPicker, {
        batchId: perPcsBatch.id, units, thumbnailSrc: motif.photoUrl,
        thumbnailAlt: motif.motifName, thumbnailColorHint: motif.colorVariant, thumbnailInitials: model.modelCode,
      }),
    );
    expect(pickerHtml.match(/<img[^>]*width="24"[^>]*height="24"/g) ?? []).toHaveLength(2);

    const spkMap = new Map([[spk.id, spk]]);
    const spkMotifMap = new Map([[sm.id, sm]]);
    const modelMap = new Map([[model.id, model]]);
    const emptyMotifMap = new Map([[motif.id, { ...motif, photoUrl: '' }]]);

    const outboundCardHtml = renderToStaticMarkup(
      React.createElement(FgOutboundFormCard, {
        readyBatches: [perPcsBatch], selectedBatchId: perPcsBatch.id, selectedBatch: perPcsBatch,
        selectedModel: model, selectedMotif: { ...motif, photoUrl: '' }, spkMap, spkMotifMap, modelMap, motifMap: emptyMotifMap,
        channel: 'Shopee Official', channelNote: '', batchQty: 1, inStockUnitsForSelected: units,
        onSelectBatch: () => undefined, onChangeChannel: () => undefined, onChangeChannelNote: () => undefined,
        onChangeBatchQty: () => undefined, onSubmitBatch: () => undefined, onOpenScanner: () => undefined,
        onFullRemainingClearance: () => undefined,
      }),
    );
    expect(outboundCardHtml.match(/<img[^>]*width="24"[^>]*height="24"/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(outboundCardHtml).toContain(model.samplePhotoUrl);

    const outboundLog: OutboundLog = {
      id: 'out-ref-1', batchId: perPcsBatch.id, spkId: spk.id, spkMotifId: sm.id, grade: 'A', qtyPcs: 2,
      unitQrs: ['ALORA-FGU-001', 'ALORA-FGU-002'], destination: 'Shopee Mall #901',
      shippedAt: '2026-12-06T10:00:00+07:00',
    };
    const baseReturnProps = {
      shippedBatches: [perPcsBatch], selectedBatchId: perPcsBatch.id, selectedBatch: perPcsBatch,
      matchingOutbounds: [outboundLog], qtyPcs: 1, reason: 'Tukar ukuran',
      spkMap, spkMotifMap, modelMap, motifMap: emptyMotifMap,
      onSelectBatch: () => undefined, onSelectOutbound: () => undefined,
      onChangeQtyPcs: () => undefined, onChangeReason: () => undefined, onSubmit: () => undefined,
    };

    const returnSentinelHtml = renderToStaticMarkup(
      React.createElement(FgCustomerReturnFormCard, { ...baseReturnProps, selectedOutboundId: '' }),
    );
    expect(returnSentinelHtml).toContain('-- Tanpa Referensi Spesifik --');
    const sentinelRefBtn = extractTriggerById(returnSentinelHtml, 'fg-return-outbound');
    expect(sentinelRefBtn).not.toContain('<img');
    expect(sentinelRefBtn).not.toContain('data-swatch-fallback="true"');

    const returnSelectedHtml = renderToStaticMarkup(
      React.createElement(FgCustomerReturnFormCard, { ...baseReturnProps, selectedOutboundId: outboundLog.id }),
    );
    const selectedRefBtn = extractTriggerById(returnSelectedHtml, 'fg-return-outbound');
    expect(selectedRefBtn).toContain('<img');
    expect(selectedRefBtn).toContain(model.samplePhotoUrl);

    const fallbackDataset: AloraDataset = {
      ...seed,
      fabricMotifs: seed.fabricMotifs.map((m) => ({ ...m, photoUrl: '' })),
      fgBatches: [{ ...perPcsBatch, status: 'in_stock' }],
      fgUnits: [{ ...units[0], status: 'pending_scan_in' }, units[1]],
    };
    const fgScanHtml = renderWithStoreUser(
      fallbackDataset,
      gudang,
      React.createElement(FgStockScanInTab, {
        viewMode: 'scan_in', canWrite: true, autoOpenScanInSeq: 1,
        onNotify: () => undefined, onPrintBatch: () => undefined, onPrintUnits: () => undefined,
      }),
    );
    const fgOutHtml = renderWithStoreUser(
      fallbackDataset, gudang, React.createElement(FgOutboundTab, { canWrite: true, onNotify: () => undefined }),
    );
    expect(fgScanHtml).toContain('Prosedur Scan Masuk Barang Jadi');
    expect(fgOutHtml).toContain(model.samplePhotoUrl);
  });

  it('4. S13 + ENH-B5 (aksesoris): places StorageQuotaStatusBar below workspace unless >= 80% or exceeded, and falls back SPK photo in InventoryActionModal', () => {
    const seed = createInitialAloraState();
    const invUser = seed.users.find((u) => u.role === 'admin_inventory')!;

    const safeHtml = renderWithStoreUser(seed, invUser, React.createElement(AksesorisPage, { initialSubTab: 'mutasi' }));
    const mutasiIdx = safeHtml.indexOf('Catat Mutasi Masuk, Keluar Produksi, atau Retur SPK');
    const quotaIdxSafe = safeHtml.indexOf('Indikator Penyimpanan Lokal');
    expect(mutasiIdx).toBeGreaterThan(0);
    expect(quotaIdxSafe).toBeGreaterThan(mutasiIdx);

    const highQuotaHtml = renderWithStoreUser(
      seed, invUser, React.createElement(AksesorisPage, { initialSubTab: 'mutasi' }), Math.ceil(5 * 1024 * 1024 * 0.84),
    );
    expect(highQuotaHtml.indexOf('Indikator Penyimpanan Lokal')).toBeLessThan(
      highQuotaHtml.indexOf('Catat Mutasi Masuk, Keluar Produksi, atau Retur SPK'),
    );

    const activeSpk = seed.spks.find((s) => s.status !== 'cancelled')!;
    const spkSm = seed.spkMotifs.find((sm) => sm.spkId === activeSpk.id)!;
    const motifPhoto = seed.fabricMotifs.find((m) => m.id === spkSm.motifId)!.photoUrl;
    const noModelPhotoDataset: AloraDataset = {
      ...seed,
      models: seed.models.map((m) => (m.id === activeSpk.modelId ? { ...m, samplePhotoUrl: '' } : m)),
    };
    const modalHtml = renderWithStoreUser(
      noModelPhotoDataset,
      invUser,
      React.createElement(InventoryActionModal, {
        modal: { kind: 'tx', txType: 'out', item: seed.inventoryItems[0] },
        onNotify: () => undefined,
        onClose: () => undefined,
      }),
    );
    expect(modalHtml).toContain('Pilih Seri SPK Produksi');
    expect(modalHtml).toContain(motifPhoto);
  });

  it('5. enforces <= 400 lines per file, zero order-first, and useFormRevealAndFocus wiring across warehouse modules', async () => {
    const [fs, path, url] = await Promise.all([
      importBuiltin<NodeFs>('node:fs'),
      importBuiltin<NodePath>('node:path'),
      importBuiltin<NodeUrl>('node:url'),
    ]);
    const thisFile = url.fileURLToPath(import.meta.url);
    const here = path.dirname(thisFile);
    const srcRoot = path.resolve(here, '../..');

    const thisContent = fs.readFileSync(thisFile, 'utf8');
    expect(thisContent.split('\n').length - (thisContent.endsWith('\n') ? 1 : 0)).toBeLessThanOrEqual(400);

    for (const relDir of ['features/gudang-kain', 'features/gudang-jadi', 'features/aksesoris']) {
      const dir = path.join(srcRoot, relDir);
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile() || !/\.(ts|tsx)$/.test(entry.name)) continue;
        const content = fs.readFileSync(path.join(dir, entry.name), 'utf8');
        const lines = content.split('\n').length - (content.endsWith('\n') ? 1 : 0);
        expect(lines, `${entry.name} exceeded 400 lines (${lines})`).toBeLessThanOrEqual(400);
        expect(content).not.toContain('order-first');
      }
    }

    for (const hookFile of [
      'features/gudang-kain/GudangKainPage.tsx',
      'features/gudang-kain/FabricGrnPanel.tsx',
      'features/gudang-kain/FabricStockTable.tsx',
      'features/gudang-kain/FabricScanSpkTab.tsx',
      'features/gudang-jadi/GudangJadiPage.tsx',
      'features/gudang-jadi/FgStockScanInTab.tsx',
      'features/gudang-jadi/FgUnitInspectorDrawer.tsx',
      'features/aksesoris/AksesorisPage.tsx',
    ]) {
      expect(fs.readFileSync(path.join(srcRoot, hookFile), 'utf8')).toContain('useFormRevealAndFocus');
    }
    expect(fs.readFileSync(path.join(srcRoot, 'features/gudang-kain/FabricStockTable.tsx'), 'utf8')).toContain('focusFirstField: false');
    expect(FabricStockTable).toBeDefined();
  });
});
