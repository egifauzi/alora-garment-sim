import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { FgCustomerReturnTab } from '../../features/gudang-jadi/FgCustomerReturnTab';
import { FgOutboundHistoryTable } from '../../features/gudang-jadi/FgOutboundHistoryTable';
import { FgStockScanInTab } from '../../features/gudang-jadi/FgStockScanInTab';
import {
  FG_UNIT_DRAWER_PAGE_STEP,
  FgUnitInspectorDrawer,
  filterFgDrawerUnits,
} from '../../features/gudang-jadi/FgUnitInspectorDrawer';
import { FabricReturTab } from '../../features/gudang-kain/FabricReturTab';
import { FabricScanInPanel } from '../../features/gudang-kain/FabricScanInPanel';
import { FabricScanSpkTab } from '../../features/gudang-kain/FabricScanSpkTab';
import { FabricStockTable } from '../../features/gudang-kain/FabricStockTable';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type {
  CustomerReturn,
  FabricRoll,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  OutboundLog,
  SuratJalanRetur,
  UserProfile,
} from '../../types';

function renderWithStoreUser(
  dataset: AloraDataset,
  user: UserProfile,
  element: React.ReactElement,
): string {
  const mem = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
  ]);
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

describe('Sepaket Wave 2 Slice 1 — Gudang Kain & Gudang Jadi (B1, B2, B3, A1, A3, A7)', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('1. FabricScanSpkTab renders 24x24 SPK model thumbnail on Pilih SPK Produksi and preserves A2 read-only gates', () => {
    const seed = createInitialAloraState();
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;

    const writeHtml = renderWithStoreUser(
      seed,
      gudang,
      React.createElement(FabricScanSpkTab, { canWrite: true, onNotify: () => undefined }),
    );
    expect(writeHtml).toContain('aria-label="Pilih SPK Produksi"');
    const spkComboMatch = writeHtml.match(/<button[^>]*aria-label="Pilih SPK Produksi"[^>]*>[\s\S]*?<\/button>/);
    expect(spkComboMatch).not.toBeNull();
    expect(spkComboMatch![0]).toMatch(/<img[^>]*width="24"[^>]*height="24"/);
    expect(writeHtml).toContain('Scan Masuk ke Rak');

    const readHtml = renderWithStoreUser(
      seed,
      koord,
      React.createElement(FabricScanSpkTab, { canWrite: false, onNotify: () => undefined }),
    );
    const readComboMatch = readHtml.match(/<button[^>]*aria-label="Pilih SPK Produksi"[^>]*>[\s\S]*?<\/button>/);
    expect(readComboMatch).not.toBeNull();
    expect(readComboMatch![0]).toMatch(/<img[^>]*width="24"[^>]*height="24"/);
    expect(readHtml).not.toContain('Scan Masuk ke Rak');
    expect(readHtml).not.toContain('Scan ke SPK');
  });

  it('2. FabricScanInPanel enforces max-h-64 md:max-h-80 mobile scroll cap, pinned search, and 25/+25 load-more', () => {
    const seed = createInitialAloraState();
    const motifMap = new Map(seed.fabricMotifs.map((m) => [m.id, m]));
    const baseRoll = seed.fabricRolls[0];
    const pendingRolls: FabricRoll[] = Array.from({ length: 32 }, (_, idx) => ({
      ...baseRoll,
      id: `roll-pend-${idx + 1}`,
      qrCode: `ALR-PEND-${String(idx + 1).padStart(3, '0')}`,
      rollNumber: idx + 1,
      status: 'pending_scan_in',
    }));

    const html = renderToStaticMarkup(
      React.createElement(FabricScanInPanel, {
        canWrite: false,
        rackTarget: 'RAK-A1',
        rackInputRef: { current: null },
        pendingScanInRolls: pendingRolls,
        motifMap,
        onChangeRackTarget: () => undefined,
        onOpenScanIn: () => undefined,
      }),
    );

    expect(html).toContain('type="search"');
    expect(html).toContain('max-h-64');
    expect(html).toContain('md:max-h-80');
    expect(html.match(/ALR-PEND-[0-9]{3}/g) ?? []).toHaveLength(25);
    expect(html).toContain('Menampilkan 25 dari 32 Roll');
    expect(html).toContain('Muat lebih banyak (+7)');
    expect(html.replace(/<input type="search"[^>]*>/g, '')).not.toContain('<input');
  });

  it('3. FabricStockTable pins search above max-h-[65vh] sticky-thead table, caps at 25/+25, and preserves A1 QR RBAC', () => {
    const seed = createInitialAloraState();
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const baseRoll = seed.fabricRolls[0];
    const manyRolls: FabricRoll[] = Array.from({ length: 34 }, (_, idx) => ({
      ...baseRoll,
      id: `roll-stk-${idx + 1}`,
      qrCode: `ALR-STK-${String(idx + 1).padStart(3, '0')}`,
      rollNumber: idx + 1,
      status: 'in_stock',
    }));
    const richState: AloraDataset = { ...seed, fabricRolls: manyRolls };

    const gudangHtml = renderWithStoreUser(
      richState,
      gudang,
      React.createElement(FabricStockTable, { onPrintRolls: () => undefined }),
    );
    expect(gudangHtml).toContain('type="search"');
    expect(gudangHtml).toContain('max-h-[65vh]');
    expect(gudangHtml).toContain('sticky top-0 z-10 bg-alora-navy');
    expect(gudangHtml).toContain('Menampilkan 25 dari 34 Roll');
    expect(gudangHtml).toContain('Muat lebih banyak (+9)');
    expect(gudangHtml).toContain('>Cetak QR</th>');

    const koordHtml = renderWithStoreUser(
      richState,
      koord,
      React.createElement(FabricStockTable, { onPrintRolls: () => undefined }),
    );
    expect(koordHtml).not.toContain('>Cetak QR</th>');
    expect(koordHtml).not.toContain('Cetak QR');
  });

  it('4. FabricReturTab adds independent pinned search + 25/+25 caps on Karantina & SJ Retur while preserving A3 & A7', () => {
    const seed = createInitialAloraState();
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const baseRoll = seed.fabricRolls[0];

    const karantinaRolls: FabricRoll[] = Array.from({ length: 30 }, (_, idx) => ({
      ...baseRoll,
      id: `roll-kar-${idx + 1}`,
      qrCode: `ALR-KAR-${String(idx + 1).padStart(3, '0')}`,
      rollNumber: idx + 1,
      status: 'karantina_retur',
      yardReturned: 10,
      sjReturId: undefined,
      defectReason: 'Belang tenun',
    }));
    const sjRoll: FabricRoll = {
      ...baseRoll,
      id: 'roll-sj-linked',
      qrCode: 'ALR-SJ-LINK',
      status: 'dikirim_ke_supplier',
      yardReturned: 15,
      sjReturId: 'sj-bulk-1',
    };
    const suratJalanReturs: SuratJalanRetur[] = Array.from({ length: 28 }, (_, idx) => ({
      id: `sj-bulk-${idx + 1}`,
      sjNumber: `SJ-RET-${String(idx + 1).padStart(3, '0')}`,
      supplierName: 'Supplier Kain Tasik',
      rollIds: ['roll-sj-linked'],
      status: 'dikirim_ke_supplier',
      settlementType: 'pending',
      settlementAmountRp: 450_000,
      shippedAt: '2026-12-05T10:00:00+07:00',
      shippedBy: 'Dedi Kurniawan',
      createdAt: '2026-12-05T09:00:00+07:00',
    }));

    const dataset: AloraDataset = {
      ...seed,
      fabricRolls: [...karantinaRolls, sjRoll],
      suratJalanReturs,
    };

    const finHtml = renderWithStoreUser(
      dataset,
      finance,
      React.createElement(FabricReturTab, { canWrite: false, onNotify: () => undefined }),
    );
    expect(finHtml.match(/type="search"/g) ?? []).toHaveLength(2);
    expect(finHtml).toContain('Menampilkan 25 dari 30 Roll');
    expect(finHtml).toContain('Menampilkan 25 dari 28 SJ');
    expect(finHtml).toContain('Selesai Penyelesaian');
    expect(finHtml).toContain('Cetak A4');

    const koordHtml = renderWithStoreUser(
      dataset,
      koord,
      React.createElement(FabricReturTab, { canWrite: false, onNotify: () => undefined }),
    );
    expect(koordHtml).not.toContain('Cetak A4');
    expect(koordHtml).not.toContain('>Aksi</th>');
  });

  it('5. FgUnitInspectorDrawer caps polybag units at 60/+60 inside max-h-[60vh] with search filter', () => {
    expect(FG_UNIT_DRAWER_PAGE_STEP).toBe(60);
    const seed = createInitialAloraState();
    const batch = seed.fgBatches.find((b) => b.trackingMode === 'per_pcs') ?? seed.fgBatches[0];
    const units: FinishedGoodsUnit[] = Array.from({ length: 85 }, (_, idx) => ({
      id: `fg-u-${idx + 1}`,
      batchId: batch.id,
      unitQr: `ALORA-FG-TEST-${String(idx + 1).padStart(3, '0')}`,
      sizeLabel: idx % 2 === 0 ? 'L' : 'XL',
      status: idx < 10 ? 'pending_scan_in' : 'in_stock',
    }));

    expect(filterFgDrawerUnits(units, 'ALORA-FG-TEST-085')).toHaveLength(1);
    expect(filterFgDrawerUnits(units, 'Menunggu Scan')).toHaveLength(10);

    const html = renderToStaticMarkup(
      React.createElement(FgUnitInspectorDrawer, {
        batch,
        units,
        modelName: 'Melisa Oneset',
        motifName: 'Polkadot Klasik',
        onClose: () => undefined,
      }),
    );

    expect(html).toContain('type="search"');
    expect(html).toContain('max-h-[60vh]');
    expect(html.match(/ALORA-FG-TEST-[0-9]{3}/g) ?? []).toHaveLength(60);
    expect(html).toContain('Menampilkan 60 dari 85 unit');
    expect(html).toContain('Muat lebih banyak (+25)');
  });

  it('6. FgStockScanInTab, FgOutboundHistoryTable, and FgCustomerReturnTab enforce pinned search + 25/+25 caps + sticky thead', () => {
    const seed = createInitialAloraState();
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const baseBatch = seed.fgBatches[0];

    const manyBatches: FinishedGoodsBatch[] = Array.from({ length: 30 }, (_, idx) => ({
      ...baseBatch,
      id: `fgb-bulk-${idx + 1}`,
      batchQr: `BATCH-FG-${String(idx + 1).padStart(3, '0')}`,
      status: 'in_stock',
      inStockPcs: 10,
    }));
    const manyOutbounds: OutboundLog[] = Array.from({ length: 29 }, (_, idx) => ({
      id: `out-bulk-${idx + 1}`,
      batchId: baseBatch.id,
      spkId: baseBatch.spkId,
      spkMotifId: baseBatch.spkMotifId,
      grade: 'A',
      qtyPcs: 2,
      unitQrs: [],
      destination: `Shopee Order #${idx + 1}`,
      cogsPerPcsRp: 85_000,
      totalCogsRp: 170_000,
      shippedAt: '2026-12-06T09:00:00+07:00',
    }));
    const manyReturns: CustomerReturn[] = Array.from({ length: 28 }, (_, idx) => ({
      id: `cr-bulk-${idx + 1}`,
      batchId: baseBatch.id,
      spkId: baseBatch.spkId,
      spkMotifId: baseBatch.spkMotifId,
      qtyPcs: 1,
      originalGrade: 'A',
      finalGrade: 'A',
      status: 'restocked',
      reason: `Tukar ukuran #${idx + 1}`,
      returnedAt: '2026-12-06T10:00:00+07:00',
    }));

    const dataset: AloraDataset = {
      ...seed,
      fgBatches: manyBatches,
      outboundLogs: manyOutbounds,
      customerReturns: manyReturns,
    };

    const stockHtml = renderWithStoreUser(
      dataset,
      koord,
      React.createElement(FgStockScanInTab, {
        viewMode: 'ready_stock',
        canWrite: false,
        canPrintQr: false,
        onNotify: () => undefined,
        onPrintBatch: () => undefined,
        onPrintUnits: () => undefined,
      }),
    );
    expect(stockHtml).toContain('type="search"');
    expect(stockHtml).toContain('max-h-[65vh]');
    expect(stockHtml).toContain('sticky top-0 z-10 bg-alora-navy');
    expect(stockHtml).toContain('Rincian Unit');
    expect(stockHtml).toContain('Menampilkan 25 dari 30 Batch');
    expect(stockHtml).toContain('Muat lebih banyak (+5)');

    const spkMap = new Map(seed.spks.map((s) => [s.id, s]));
    const spkMotifMap = new Map(seed.spkMotifs.map((sm) => [sm.id, sm]));
    const modelMap = new Map(seed.models.map((m) => [m.id, m]));
    const motifMap = new Map(seed.fabricMotifs.map((m) => [m.id, m]));
    const batchMap = new Map(manyBatches.map((b) => [b.id, b]));

    const outboundHtml = renderToStaticMarkup(
      React.createElement(FgOutboundHistoryTable, {
        outboundLogs: manyOutbounds,
        batchMap,
        spkMap,
        spkMotifMap,
        modelMap,
        motifMap,
      }),
    );
    expect(outboundHtml).toContain('type="search"');
    expect(outboundHtml).toContain('max-h-[65vh]');
    expect(outboundHtml).toContain('sticky top-0 z-10 bg-alora-navy');
    expect(outboundHtml).toContain('Menampilkan 25 dari 29 Kiriman');
    expect(outboundHtml).toContain('Muat lebih banyak (+4)');

    const returnHtml = renderWithStoreUser(
      dataset,
      seed.users.find((u) => u.role === 'admin_gudang')!,
      React.createElement(FgCustomerReturnTab, { canWrite: true, onNotify: () => undefined }),
    );
    expect(returnHtml).toContain('type="search"');
    expect(returnHtml).toContain('max-h-[65vh]');
    expect(returnHtml).toContain('sticky top-0 z-10 bg-alora-navy');
    expect(returnHtml).toContain('Menampilkan 25 dari 28 Retur');
    expect(returnHtml).toContain('Muat lebih banyak (+3)');
  });
});
