import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { AksesorisPage } from '../../features/aksesoris/AksesorisPage';
import { InventoryMasterTableCard } from '../../features/aksesoris/InventoryMasterTableCard';
import { InventoryTxFormFields } from '../../features/aksesoris/InventoryTxFormFields';
import { InventoryTxLogTable } from '../../features/aksesoris/InventoryTxLogTable';
import { ModelTariffAndSpkHppTab } from '../../features/finance-hpp/ModelTariffAndSpkHppTab';
import { PendingRollPriceAndPrintPanel } from '../../features/finance-hpp/PendingRollPriceAndPrintPanel';
import { SpkHppAccordion } from '../../features/finance-hpp/SpkHppAccordion';
import { PayrollRunsHistoryTable } from '../../features/payroll-borongan/PayrollHistoryAndWorkerForm';
import {
  PayrollWorkerTables,
  reducePayrollListPageState,
} from '../../features/payroll-borongan/PayrollWorkerTables';
import { CreateSpkFormCard } from '../../features/spk-koordinator/CreateSpkFormCard';
import { ModelCatalogPanel } from '../../features/spk-koordinator/ModelCatalogPanel';
import { SpkMonitoringTable } from '../../features/spk-koordinator/SpkMonitoringTable';
import { SpkMotifRowsEditor } from '../../features/spk-koordinator/SpkMotifRowsEditor';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type {
  FabricRoll,
  InventoryItem,
  InventoryTransaction,
  MasterModel,
  PayrollRun,
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
  WorkerPayrollSummary,
} from '../../types';
import { calculateFactoryValuation } from '../valuationEngine';

const STORAGE_KEY = 'alora_garment_sim_v1';
const SESSION_STORAGE_KEY = 'alora_garment_user_v1';

function renderWithStoreUser(
  dataset: AloraDataset,
  user: UserProfile,
  element: React.ReactElement,
): string {
  const mem = new Map<string, string>([
    [STORAGE_KEY, JSON.stringify(dataset)],
    [SESSION_STORAGE_KEY, user.id],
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

function extractComboboxTriggerMarkup(html: string, marker: string): string {
  const idx = html.indexOf(marker);
  if (idx < 0) return '';
  const start = html.lastIndexOf('<button', idx);
  const end = html.indexOf('</button>', idx);
  return start >= 0 && end >= 0 ? html.slice(start, end + '</button>'.length) : '';
}

describe('Sepaket Wave 2 Slice — Admin/Owner Guards, Aksesoris, SPK, Finance & Payroll', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('1. A5 + A9: enforces owner-only guards & audit logs on settings and update_user while keeping PT-2 branches untouched', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;
    const produksi = seed.users.find((u) => u.role === 'admin_produksi')!;
    const inventory = seed.users.find((u) => u.role === 'admin_inventory')!;
    const expectedMsg = 'Pengaturan perusahaan dan wewenang pengguna hanya diizinkan untuk Owner.';

    for (const nonOwner of [null, finance, koord, gudang, produksi, inventory]) {
      const settingsBlocked = applyAdminAndPayrollHelpers(seed, nonOwner, {
        kind: 'settings', patch: { companyName: 'Tidak Sah' },
      });
      expect(settingsBlocked.ok).toBe(false);
      expect(settingsBlocked.message).toBe(expectedMsg);

      const userBlocked = applyAdminAndPayrollHelpers(seed, nonOwner, {
        kind: 'update_user', userId: gudang.id, role: 'admin_gudang', extraCapabilities: ['admin_inventory'], isActive: true,
      });
      expect(userBlocked.ok).toBe(false);
      expect(userBlocked.message).toBe(expectedMsg);
    }

    const settingsOk = applyAdminAndPayrollHelpers(seed, owner, {
      kind: 'settings', patch: { address: 'Kota Tasikmalaya, Jawa Barat' },
    });
    expect(settingsOk.ok).toBe(true);
    expect(settingsOk.data?.next.companySettings.address).toBe('Kota Tasikmalaya, Jawa Barat');
    expect(settingsOk.data?.next.auditLogs[0]?.actionCode).toBe('UPDATE_COMPANY_SETTINGS');
    expect(settingsOk.data?.next.auditLogs[0]?.actorName).toBe(owner.fullName);

    const updateUserOk = applyAdminAndPayrollHelpers(seed, owner, {
      kind: 'update_user', userId: gudang.id, role: 'admin_gudang', extraCapabilities: ['admin_inventory'], isActive: true,
    });
    expect(updateUserOk.ok).toBe(true);
    expect(updateUserOk.data?.next.users.find((u) => u.id === gudang.id)?.extraCapabilities).toEqual(['admin_inventory']);
    expect(updateUserOk.data?.next.auditLogs[0]?.actionCode).toBe('UPDATE_USER_ACCESS');
    expect(updateUserOk.data?.next.auditLogs[0]?.actorName).toBe(owner.fullName);

    const settleConfirmedBlocked = applyAdminAndPayrollHelpers(seed, finance, {
      kind: 'settle_roll_price', rollIds: ['roll-005'], pricePerYardRp: 24_500,
    });
    expect(settleConfirmedBlocked.ok).toBe(false);

    const pendingSeed = {
      ...seed,
      fabricRolls: seed.fabricRolls.map((r) =>
        r.id === 'roll-005' ? { ...r, priceStatus: 'pending_finance' as const, pricePerYardRp: 0 } : r
      ),
    };
    const settleOk = applyAdminAndPayrollHelpers(pendingSeed, finance, {
      kind: 'settle_roll_price', rollIds: ['roll-005'], pricePerYardRp: 24_500,
    });
    expect(settleOk.ok).toBe(true);

    const correctOk = applyAdminAndPayrollHelpers(seed, finance, {
      kind: 'correct_roll_price', rollIds: ['roll-005'], newPricePerYardRp: 24_500, reason: 'Koreksi faktur',
    });
    expect(correctOk.ok).toBe(true);
  });

  it('2. B1 Thumbnails: renders 24x24 selected thumbnails across AksesorisPage, InventoryTxFormFields, CreateSpkFormCard & SpkMotifRowsEditor', () => {
    const seed = createInitialAloraState();
    const inventory = seed.users.find((u) => u.role === 'admin_inventory')!;
    const modelMap = new Map(seed.models.map((m) => [m.id, m]));

    const aksesorisMutasiHtml = renderWithStoreUser(
      seed, inventory, React.createElement(AksesorisPage, { initialSubTab: 'mutasi' }),
    );
    const quickTrigger = extractComboboxTriggerMarkup(aksesorisMutasiHtml, 'id="aksesoris-quick-item"');
    expect(quickTrigger).toMatch(/<img\b[^>]*width="24"[^>]*height="24"/);

    const txFieldsHtml = renderToStaticMarkup(
      React.createElement(InventoryTxFormFields, {
        txType: 'out', item: seed.inventoryItems[0], activeSpks: seed.spks, modelMap, qty: 5,
        onChangeQty: () => undefined, inUnitPriceInput: '', onChangeInUnitPriceInput: () => undefined,
        allocationTarget: 'spk', onChangeAllocationTarget: () => undefined, spkId: seed.spks[0].id,
        onChangeSpkId: () => undefined, notes: '', onChangeNotes: () => undefined, opnameDelta: 0,
      }),
    );
    expect(extractComboboxTriggerMarkup(txFieldsHtml, 'aria-label="Pilih Seri SPK Produksi"')).toMatch(
      /<img\b[^>]*width="24"[^>]*height="24"/,
    );

    const noPhotoModelMap = new Map(seed.models.map((m) => [m.id, { ...m, samplePhotoUrl: '' }]));
    const txFallbackHtml = renderToStaticMarkup(
      React.createElement(InventoryTxFormFields, {
        txType: 'return_from_spk', item: seed.inventoryItems[0], activeSpks: seed.spks, modelMap: noPhotoModelMap, qty: 2,
        onChangeQty: () => undefined, inUnitPriceInput: '', onChangeInUnitPriceInput: () => undefined,
        allocationTarget: 'spk', onChangeAllocationTarget: () => undefined, spkId: seed.spks[0].id,
        onChangeSpkId: () => undefined, notes: '', onChangeNotes: () => undefined, opnameDelta: 0,
      }),
    );
    expect(extractComboboxTriggerMarkup(txFallbackHtml, 'aria-label="Pilih Seri SPK Produksi"')).toContain('data-swatch-fallback="true"');

    const createSpkHtml = renderToStaticMarkup(
      React.createElement(CreateSpkFormCard, {
        canWrite: true, models: seed.models, fabricTypes: seed.fabricTypes,
        fabricMotifs: seed.fabricMotifs, fabricRolls: seed.fabricRolls,
        onOpenNewModelModal: () => undefined, onCreateSpk: () => ({ ok: false, message: 'noop' }), onFeedback: () => undefined,
      }),
    );
    expect(extractComboboxTriggerMarkup(createSpkHtml, 'aria-label="Model Pakaian"')).toMatch(
      /<img\b[^>]*width="24"[^>]*height="24"/,
    );

    const motifRowsHtml = renderToStaticMarkup(
      React.createElement(SpkMotifRowsEditor, {
        activeMotifs: seed.fabricMotifs,
        motifRows: [{ rowKey: 'r-1', motifId: seed.fabricMotifs[0].id, targetRolls: 1 }],
        motifStockStats: new Map(), totalTargetRolls: 1,
        onAddRow: () => undefined, onChangeMotif: () => undefined,
        onChangeTargetRolls: () => undefined, onRemoveRow: () => undefined,
      }),
    );
    expect(extractComboboxTriggerMarkup(motifRowsHtml, 'aria-label="Motif Kain"')).toMatch(
      /<img\b[^>]*width="24"[^>]*height="24"/,
    );
    expect(motifRowsHtml).not.toContain('type="search"');
    expect(motifRowsHtml).not.toContain('Muat lebih banyak');
  });

  it('3. B2 + B3 (SPK & Aksesoris): pins search outside max-h-[65vh], sticky thead, and 25/+25 load-more across all 4 surfaces', () => {
    const seed = createInitialAloraState();
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const inventory = seed.users.find((u) => u.role === 'admin_inventory')!;

    const manySpks: ProductionSpk[] = Array.from({ length: 28 }, (_, idx) => ({
      ...seed.spks[0], id: `spk-bulk-${idx + 1}`, spkCode: `SPK-BLK-${String(idx + 1).padStart(3, '0')}`,
    }));
    const manySpkMotifs: SpkMotifItem[] = manySpks.map((s, idx) => ({
      ...seed.spkMotifs[0], id: `spkm-bulk-${idx + 1}`, spkId: s.id,
    }));

    const spkHtml = renderToStaticMarkup(
      React.createElement(SpkMonitoringTable, {
        spks: manySpks, spkMotifs: manySpkMotifs, models: seed.models, fabricMotifs: seed.fabricMotifs,
        fabricRolls: seed.fabricRolls, sewingAssignments: [], buttoningAssignments: [],
        qcInspections: [], steamEntries: [], fgBatches: [],
      }),
    );
    expect(spkHtml.indexOf('type="search"')).toBeGreaterThan(-1);
    expect(spkHtml.indexOf('type="search"')).toBeLessThan(spkHtml.indexOf('max-h-[65vh]'));
    expect(spkHtml).toContain('Menampilkan 25 dari 28 SPK');
    expect(spkHtml).toContain('Muat lebih banyak (+3)');

    const spkFilteredHtml = renderToStaticMarkup(
      React.createElement(SpkMonitoringTable, {
        spks: manySpks, spkMotifs: manySpkMotifs, models: seed.models, fabricMotifs: seed.fabricMotifs,
        fabricRolls: seed.fabricRolls, sewingAssignments: [], buttoningAssignments: [],
        qcInspections: [], steamEntries: [], fgBatches: [], initialSearch: 'SPK-BLK-028',
      }),
    );
    expect(spkFilteredHtml).toContain('SPK-BLK-028');
    expect(spkFilteredHtml).not.toContain('SPK-BLK-001');

    const manyModels: MasterModel[] = Array.from({ length: 29 }, (_, idx) => ({
      ...seed.models[0], id: `mdl-bulk-${idx + 1}`, modelCode: `MDL-B${String(idx + 1).padStart(2, '0')}`, modelName: `Model Koleksi ${idx + 1}`,
    }));
    const catalogHtml = renderToStaticMarkup(
      React.createElement(ModelCatalogPanel, {
        canWrite: true, currentUser: koord, models: manyModels, onAddNew: () => undefined, onEditModel: () => undefined,
      }),
    );
    expect(catalogHtml.indexOf('type="search"')).toBeLessThan(catalogHtml.indexOf('max-h-[65vh]'));
    expect(catalogHtml).toContain('sticky top-0 z-10 bg-alora-navy');
    expect(catalogHtml).toContain('Menampilkan 25 dari 29 model');
    expect(catalogHtml).not.toContain('Rp');

    const manyItems: InventoryItem[] = Array.from({ length: 30 }, (_, idx) => ({
      ...seed.inventoryItems[0], id: `inv-bulk-${idx + 1}`, skuCode: `ACC-BLK-${String(idx + 1).padStart(3, '0')}`, name: `Kancing Uji ${idx + 1}`,
    }));
    const invMasterHtml = renderToStaticMarkup(
      React.createElement(InventoryMasterTableCard, {
        items: manyItems, search: '', onChangeSearch: () => undefined, catFilter: 'ALL',
        onChangeCatFilter: () => undefined, criticalOnly: false, onChangeCriticalOnly: () => undefined,
        criticalCount: 0, canWrite: true, showFinancials: false, currentUser: inventory,
        opnameFocus: true, onOpenModal: () => undefined,
      }),
    );
    expect(invMasterHtml).toContain('Cari benang, kancing, label');
    expect(invMasterHtml.indexOf('type="search"')).toBeLessThan(invMasterHtml.indexOf('max-h-[65vh]'));
    expect(invMasterHtml).toContain('sticky top-0 z-10 bg-alora-navy');
    expect(invMasterHtml).toContain('Hitung Opname');
    expect(invMasterHtml).toContain('Menampilkan 25 dari 30 barang');

    const manyTxs: InventoryTransaction[] = Array.from({ length: 27 }, (_, idx) => ({
      ...seed.inventoryTransactions[0], id: `tx-bulk-${idx + 1}`, notes: `Catatan mutasi #${idx + 1}`,
    }));
    const txHtml = renderWithStoreUser(
      { ...seed, inventoryTransactions: manyTxs }, inventory,
      React.createElement(InventoryTxLogTable, { onlyOpname: false }),
    );
    expect(txHtml.indexOf('type="search"')).toBeLessThan(txHtml.indexOf('max-h-[65vh]'));
    expect(txHtml).toContain('sticky top-0 z-10 bg-alora-navy');
    expect(txHtml).toContain('Menampilkan 25 dari 27 catatan');
  });

  it('4. B2 + B3 (Finance & Payroll): pins search outside max-h-[65vh], sticky thead, and 25/+25 load-more + query reset across all 5 surfaces', () => {
    const seed = createInitialAloraState();
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const report = calculateFactoryValuation({
      models: seed.models, motifs: seed.fabricMotifs, rolls: seed.fabricRolls,
      spks: seed.spks, spkMotifs: seed.spkMotifs, qcInspections: seed.qcInspections,
      fgBatches: seed.fgBatches, outboundLogs: seed.outboundLogs, customerReturns: seed.customerReturns,
      inventoryItems: seed.inventoryItems, inventoryTransactions: seed.inventoryTransactions,
      pieceRateLedger: seed.pieceRateLedger, wasteLogs: seed.wasteLogs,
    });

    const manyModels: MasterModel[] = Array.from({ length: 27 }, (_, idx) => ({
      ...seed.models[0], id: `mdl-fin-${idx + 1}`, modelCode: `MDL-F${String(idx + 1).padStart(2, '0')}`, modelName: `Model Tarif ${idx + 1}`,
    }));
    const manySpks: ProductionSpk[] = Array.from({ length: 26 }, (_, idx) => ({
      ...seed.spks[0], id: `spk-fin-${idx + 1}`, spkCode: `SPK-FIN-${String(idx + 1).padStart(3, '0')}`,
    }));
    const tariffTabHtml = renderToStaticMarkup(
      React.createElement(ModelTariffAndSpkHppTab, {
        models: manyModels, fabricMotifs: seed.fabricMotifs, spks: manySpks, report, currentUser: finance,
        onUpsertModel: () => ({ ok: false, message: 'noop' }), onFeedback: () => undefined,
      }),
    );
    expect(tariffTabHtml).toContain('sticky top-0 z-10 bg-alora-navy');
    expect(tariffTabHtml).toContain('Menampilkan 25 dari 27 model');
    expect(tariffTabHtml).toContain('Menampilkan 25 dari 26 SPK');

    const spkAccFilteredHtml = renderToStaticMarkup(
      React.createElement(SpkHppAccordion, {
        models: seed.models, fabricMotifs: seed.fabricMotifs, spks: manySpks, report,
        currentUser: finance, initialSearch: 'SPK-FIN-026',
      }),
    );
    expect(spkAccFilteredHtml).toContain('SPK-FIN-026');
    expect(spkAccFilteredHtml).not.toContain('SPK-FIN-001');

    const pendingRolls: FabricRoll[] = Array.from({ length: 27 }, (_, idx) => ({
      ...seed.fabricRolls[0], id: `roll-pfin-${idx + 1}`, qrCode: `ALR-PFIN-${String(idx + 1).padStart(3, '0')}`,
      supplierName: `Supplier Pending ${idx + 1}`, priceStatus: 'pending_finance',
    }));
    const confirmedRolls: FabricRoll[] = Array.from({ length: 28 }, (_, idx) => ({
      ...seed.fabricRolls[0], id: `roll-cfin-${idx + 1}`, qrCode: `ALR-CFIN-${String(idx + 1).padStart(3, '0')}`,
      supplierName: `Supplier Konfirmasi ${idx + 1}`, priceStatus: 'confirmed', pricePerYardRp: 22_000,
    }));
    const pendingPanelHtml = renderToStaticMarkup(
      React.createElement(PendingRollPriceAndPrintPanel, {
        report, assetRows: [], totalOnHandAndClaimRp: 0, isBalanced: true,
        fabricRolls: [...pendingRolls, ...confirmedRolls], fabricMotifs: seed.fabricMotifs,
        currentUser: finance, printOpen: false, onClosePrint: () => undefined,
        onSettleRollPrice: () => ({ ok: false, message: 'noop' }),
        onCorrectRollPrice: () => ({ ok: false, message: 'noop' }), onFeedback: () => undefined,
      }),
    );
    expect(pendingPanelHtml.match(/type="search"/g) ?? []).toHaveLength(2);
    expect(pendingPanelHtml).toContain('Menampilkan 25 dari 27 kiriman');
    expect(pendingPanelHtml).toContain('Menampilkan 25 dari 28 lot');

    const manyTailors: WorkerPayrollSummary[] = Array.from({ length: 28 }, (_, idx) => ({
      workerId: `wrk-t-${idx + 1}`, workerCode: `JHT-${String(idx + 1).padStart(3, '0')}`,
      workerName: `Penjahit ${idx + 1}`, workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok A',
      rows: [seed.pieceRateLedger[0]], totalPcs: 20, totalPoints: 0, basePayRp: 130_000, adjustmentRp: 0, netPayRp: 130_000,
    }));
    const payrollWorkersHtml = renderToStaticMarkup(
      React.createElement(PayrollWorkerTables, {
        tailors: manyTailors, buttoners: [], spks: seed.spks, spkMotifs: seed.spkMotifs,
        models: seed.models, fabricMotifs: seed.fabricMotifs, currentUser: finance,
        onAdjustRow: () => ({ ok: false, message: 'noop' }), onFeedback: () => undefined,
      }),
    );
    expect(payrollWorkersHtml.indexOf('type="search"')).toBeLessThan(payrollWorkersHtml.indexOf('max-h-[65vh]'));
    expect(payrollWorkersHtml).toContain('sticky top-0 z-10 bg-alora-navy');
    expect(payrollWorkersHtml).toContain('Menampilkan 25 dari 28 pekerja');

    const s1 = reducePayrollListPageState({ query: '', limit: 25 }, { type: 'load_more' });
    expect(s1.limit).toBe(50);
    expect(reducePayrollListPageState(s1, { type: 'query', query: 'JHT-028' })).toEqual({ query: 'JHT-028', limit: 25 });

    const manyRuns: PayrollRun[] = Array.from({ length: 26 }, (_, idx) => ({
      id: `run-${idx + 1}`, runCode: `PAY-202612-${String(idx + 1).padStart(2, '0')}`,
      startDate: '2026-12-01', endDate: '2026-12-06', totalTailorRp: 200_000, totalButtonRp: 50_000,
      totalAdjustmentRp: 0, grandTotalRp: 250_000, ledgerRowIds: ['prl-01'],
      notes: `Periode #${idx + 1}`, paidAt: '2026-12-06T15:00:00+07:00', paidBy: finance.fullName,
    }));
    const runsHtml = renderToStaticMarkup(
      React.createElement(PayrollRunsHistoryTable, {
        payrollRuns: manyRuns, currentUser: finance, onPrintRun: () => undefined,
      }),
    );
    expect(runsHtml.indexOf('type="search"')).toBeLessThan(runsHtml.indexOf('max-h-[65vh]'));
    expect(runsHtml).toContain('sticky top-0 z-10 bg-alora-navy');
    expect(runsHtml).toContain('Menampilkan 25 dari 26 dokumen');
  });
});
