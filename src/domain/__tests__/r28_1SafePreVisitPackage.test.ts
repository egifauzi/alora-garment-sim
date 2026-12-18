import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppErrorBoundary } from '../../components/shared/AppErrorBoundary';
import { MetricCard } from '../../components/shared/MetricCard';
import { commitNumericDraft, sanitizeNumericDraft } from '../../components/shared/numericInputLogic';
import {
  createInitialAloraState,
  createRichDemoAloraState,
  RICH_DEMO_TOTAL_ASSET_RP,
} from '../../data/seedIndex';
import { CodeGlossarySection } from '../../features/dashboard/CodeGlossarySection';
import { WarehouseInventoryDirectoryPanel } from '../../features/dashboard/WarehouseInventoryDirectoryPanel';
import { WholeSystemFlowModal } from '../../features/dashboard/WholeSystemFlowModal';
import { WholeSystemUseCaseSvgView } from '../../features/dashboard/WholeSystemUseCaseSvgView';
import { computeWarehouseDirectoryCounts } from '../../features/dashboard/warehouseDirectoryCounts';
import { resolveFlowGuideDataset } from '../../features/dashboard/wholeSystemFlowFilter';
import { FgStockScanInTab } from '../../features/gudang-jadi/FgStockScanInTab';
import { FabricGrnRollEditor } from '../../features/gudang-kain/FabricGrnRollEditor';
import { FabricScanSpkTab } from '../../features/gudang-kain/FabricScanSpkTab';
import { CuttingSpkRollsCard } from '../../features/produksi-wip/CuttingSpkRollsCard';
import { OperGarapanModal } from '../../features/produksi-wip/OperGarapanModal';
import { QcInProcessFormModal } from '../../features/produksi-wip/QcInProcessFormModal';
import { QcSizeMatrixSection } from '../../features/produksi-wip/QcSizeMatrixSection';
import { SewingSizeBreakdownInput } from '../../features/produksi-wip/SewingSizeBreakdownInput';
import { WasteMajunCard } from '../../features/produksi-wip/WasteMajunCard';
import { WasteSellModal } from '../../features/produksi-wip/WasteSellModal';
import { ModelCatalogPanel } from '../../features/spk-koordinator/ModelCatalogPanel';
import { applyResumePausedSpk } from '../../store/spkMotifEditActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { UserRole } from '../../types';
import {
  CHUNK_RELOAD_COOLDOWN_MS,
  isChunkLoadError,
  tryOneShotChunkReload,
} from '../../utils/chunkPreloadRecovery';
import { buildWholeSystemFlowGuidePdfBytes } from '../../utils/flowGuidePdfBuilder';
import { canViewWasteMajunNominal, formatRp, getEffectiveAllowedTabs } from '../../utils/formatters';
import { createEmptyQcSizeMatrix } from '../qcSizeAndReworkEngine';
import { hasUsableRollForSpk } from '../spkStatusDerivation';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';
import { buildWarehouseDirectoryItems } from '../warehouseDirectoryEngine';

const ALL_ROLES: readonly UserRole[] = [
  'owner',
  'admin_finance',
  'koordinator_produksi',
  'admin_gudang',
  'admin_produksi',
  'admin_inventory',
];

const noop = () => undefined;

function renderAsRole(
  dataset: AloraDataset,
  preset: 'ringkas' | 'kaya',
  role: UserRole,
  element: React.ReactElement,
): string {
  const user = dataset.users.find((u) => u.role === role)!;
  const store = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
    ['alora_garment_preset_v1', preset],
  ]);
  const fakeStorage = {
    get length() { return store.size; },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(),
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, element));
}

describe('R28.1 Safe Pre-Visit Package (12 approved items + baseline lock)', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    vi.restoreAllMocks();
  });

  it('A-03: renders defective roll menunggu_terima_retur as danger badge with defectReason, never Kain Oke', () => {
    const kaya = createRichDemoAloraState();
    const r35 = kaya.fabricRolls.find((r) => r.id === 'r-k35')!;
    expect(r35.status).toBe('menunggu_terima_retur');
    const html = renderToStaticMarkup(
      React.createElement(CuttingSpkRollsCard, {
        canWrite: true,
        spkId: r35.spkId,
        spkRolls: [r35],
        fabricMotifs: kaya.fabricMotifs,
        onSelectRejectRoll: noop,
      }),
    );
    expect(html).toContain('Menunggu Dijemput (Retur)');
    expect(html).toContain(r35.defectReason ?? '');
    expect(html).not.toContain('Kain Oke');
    expect(html).not.toContain('Karantina');
  });

  it('A-04 & A-05: Scan Keluar CTA is full-width nowrap and MetricCard keeps Rp figures single-line', () => {
    const kaya = createRichDemoAloraState();
    const scanHtml = renderAsRole(
      kaya,
      'kaya',
      'admin_gudang',
      React.createElement(FabricScanSpkTab, { canWrite: true, onNotify: noop }),
    );
    expect(scanHtml).toContain('w-full items-center justify-center gap-2 whitespace-nowrap');

    const kpiHtml = renderToStaticMarkup(
      React.createElement(MetricCard, { label: 'Total Aset', value: 'Rp 104.020.519' }),
    );
    expect(kpiHtml).toContain('whitespace-nowrap');
    expect(kpiHtml).not.toContain('break-words');
  });

  it('A-06: directory status counts always satisfy aman + minimum === semua across all 6 roles, categories & warehouses', () => {
    const kaya = createRichDemoAloraState();
    const items = buildWarehouseDirectoryItems({
      fabricTypes: kaya.fabricTypes, fabricMotifs: kaya.fabricMotifs, fabricRolls: kaya.fabricRolls,
      remnantPermakStocks: kaya.remnantPermakStocks, fgBatches: kaya.fgBatches, fgUnits: kaya.fgUnits,
      inventoryItems: kaya.inventoryItems, models: kaya.models, spks: kaya.spks, spkMotifs: kaya.spkMotifs,
      warehouses: kaya.warehouses,
    });
    for (const category of ['all', 'kain', 'barang_jadi', 'aksesoris', 'model'] as const) {
      for (const whId of ['all', ...kaya.warehouses.map((w) => w.id)]) {
        const summary = computeWarehouseDirectoryCounts(items, { multiWh: true, warehouseId: whId, category });
        const allTab = summary.statusTabs.find((s) => s.id === 'all')!.count;
        const safeTab = summary.statusTabs.find((s) => s.id === 'aman')!.count;
        const lowTab = summary.statusTabs.find((s) => s.id === 'minimum')!.count;
        expect(safeTab + lowTab).toBe(allTab);
      }
    }
    const activePrimary = items.filter((i) => i.isPrimaryEntity && !i.isArchivedDepleted);
    const expectedLow = activePrimary.filter((i) => i.isLowStock).length;
    const expectedSafe = activePrimary.length - expectedLow;
    for (const role of ALL_ROLES) {
      const user = kaya.users.find((u) => u.role === role)!;
      const html = renderAsRole(
        kaya,
        'kaya',
        role,
        React.createElement(WarehouseInventoryDirectoryPanel, {
          allowedTabs: getEffectiveAllowedTabs(user, false),
          scopedLowStockIds: new Set<string>(),
          onNavigateTab: noop,
        }),
      );
      expect(html).toContain(`Stok Menipis (${expectedLow})`);
      expect(html).toContain(`data-testid="directory-cat-all" class="alora-subtab-badge shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[0.6875rem] font-bold tabular-nums sm:px-2 bg-alora-navy text-white">${activePrimary.length}</span>`);
      expect(expectedSafe + expectedLow).toBe(activePrimary.length);
    }
  });

  it('A-07: guide, glossary, use case & PDF obey switches and use BP-* rack codes', () => {
    const offDataset: AloraDataset = {
      ...createInitialAloraState(),
      companySettings: { ...createInitialAloraState().companySettings, enableMultiWarehouse: false, enablePayrollModule: false },
    };
    const glossaryOff = renderAsRole(offDataset, 'ringkas', 'owner', React.createElement(CodeGlossarySection));
    expect(glossaryOff).not.toContain('SMB');
    expect(glossaryOff).not.toContain('Sambong');
    expect(glossaryOff).not.toContain('SJ-TRF');
    expect(glossaryOff).toContain('BP-FG-A1');

    const onDataset: AloraDataset = {
      ...offDataset,
      companySettings: { ...offDataset.companySettings, enableMultiWarehouse: true, enablePayrollModule: true },
    };
    const glossaryOn = renderAsRole(onDataset, 'ringkas', 'owner', React.createElement(CodeGlossarySection));
    expect(glossaryOn).toContain('SMB');
    expect(glossaryOn).toContain('SJ-TRF');

    const guideOff = resolveFlowGuideDataset({ enablePayrollModule: false, enableMultiWarehouse: false });
    const serializedOff = JSON.stringify(guideOff);
    expect(serializedOff).not.toMatch(/payroll/i);
    expect(serializedOff).not.toContain('RAK-B2');
    expect(serializedOff).toContain('BP-B2');
    expect(serializedOff).toContain('BP-FG-A1 & BP-FG-GRADE-B');

    const modalOff = renderAsRole(offDataset, 'ringkas', 'owner', React.createElement(WholeSystemFlowModal, { open: true, onClose: noop }));
    expect(modalOff).not.toMatch(/payroll/i);
    const ucOff = renderToStaticMarkup(React.createElement(WholeSystemUseCaseSvgView, { guideFlags: { enablePayrollModule: false } }));
    expect(ucOff).not.toMatch(/payroll/i);

    const pdfOff = new TextDecoder('latin1').decode(buildWholeSystemFlowGuidePdfBytes({ enablePayrollModule: false, enableMultiWarehouse: false }));
    expect(pdfOff).toContain('/Count 5');
    expect(pdfOff).not.toMatch(/payroll/i);
    expect(pdfOff).not.toContain('RAK-B2');
    expect(pdfOff).not.toContain('extra_capabilities');
  });

  it('A-11: resuming SPK-2612-010 with 0 usable rolls stays planned, never cutting', () => {
    const kaya = createRichDemoAloraState();
    const koord = kaya.users.find((u) => u.role === 'koordinator_produksi')!;
    const spk10 = kaya.spks.find((s) => s.spkCode === 'SPK-2612-010')!;
    expect(hasUsableRollForSpk(spk10.id, kaya.fabricRolls)).toBe(false);
    const res = applyResumePausedSpk(kaya, koord, { spkId: spk10.id });
    expect(res.ok).toBe(true);
    expect(res.data!.spk.status).toBe('planned');
  });

  it('A-12: Oper & Sampling QC modals expose sticky footers and Sisa label is not truncated', () => {
    const kaya = createRichDemoAloraState();
    const sa = kaya.sewingAssignments[0];
    const operHtml = renderToStaticMarkup(
      React.createElement(OperGarapanModal, {
        sourceAssignment: sa, workers: kaya.workers, spks: kaya.spks, spkMotifs: kaya.spkMotifs,
        fabricMotifs: kaya.fabricMotifs, sewingAssignments: kaya.sewingAssignments,
        qcInspections: kaya.qcInspections,
        onTransferSewing: () => ({ ok: true, message: 'ok' }), onFeedback: noop, onClose: noop,
      }),
    );
    expect(operHtml).toContain('alora-modal-sticky-footer');
    expect(operHtml).toContain('max-w-lg');

    const qcipHtml = renderToStaticMarkup(
      React.createElement(QcInProcessFormModal, {
        open: true, initialAssignment: sa, spks: kaya.spks, spkMotifs: kaya.spkMotifs,
        models: kaya.models, fabricMotifs: kaya.fabricMotifs, workers: kaya.workers,
        sewingAssignments: kaya.sewingAssignments,
        onRecordQcInProcessLog: () => ({ ok: false, message: 'noop' }), onFeedback: noop, onClose: noop,
      }),
    );
    expect(qcipHtml).toContain('alora-modal-sticky-footer');

    const sizeHtml = renderToStaticMarkup(
      React.createElement(SewingSizeBreakdownInput, {
        idPrefix: 'test-sz', label: 'Jumlah', sizes: ['S', 'M'],
        capsBySize: { S: 10, M: 12 }, totalCap: 22, value: {}, onChange: noop,
      }),
    );
    expect(sizeHtml).toContain('Sisa 10 Pcs');
    expect(sizeHtml).toContain('whitespace-nowrap');
    expect(sizeHtml).not.toContain('truncate text-xs');
  });

  it('A-15: AppErrorBoundary logs errors, triggers onReset, and chunk reload respects cooldown', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(noop);
    const onReset = vi.fn();
    const boundary = new AppErrorBoundary({ scope: 'module', onReset, children: null });
    boundary.setState = vi.fn();
    const boom = new Error('Runtime test boom');
    boundary.componentDidCatch(boom, { componentStack: '\n at Broken' });
    expect(errSpy).toHaveBeenCalled();
    (boundary as unknown as { handleReset: () => void }).handleReset();
    expect(onReset).toHaveBeenCalledTimes(1);

    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /assets/x.js'))).toBe(true);
    expect(isChunkLoadError(new Error('Normal error'))).toBe(false);

    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    let t = 1_000_000;
    const reload = vi.fn();
    expect(tryOneShotChunkReload('test', boom, { now: () => t, reload, storage })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    t += 5_000;
    expect(tryOneShotChunkReload('test', boom, { now: () => t, reload, storage })).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    t += CHUNK_RELOAD_COOLDOWN_MS;
    expect(tryOneShotChunkReload('test', boom, { now: () => t, reload, storage })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('A-35, A-37, A-38: removes (pantauan Owner), makes FG Scan QR clickable, preserves 0/-10 yard without clamping', () => {
    const kaya = createRichDemoAloraState();
    const owner = kaya.users.find((u) => u.role === 'owner')!;
    const catalogHtml = renderToStaticMarkup(
      React.createElement(ModelCatalogPanel, {
        models: kaya.models, canWrite: false, currentUser: owner,
        onAddNew: noop, onEditModel: noop,
      }),
    );
    expect(catalogHtml).not.toContain('pantauan Owner');
    expect(catalogHtml).toContain('whitespace-nowrap');

    const fgHtml = renderAsRole(
      kaya,
      'kaya',
      'admin_gudang',
      React.createElement(FgStockScanInTab, {
        viewMode: 'scan_in', canWrite: true, onNotify: noop, onPrintBatch: noop, onPrintUnits: noop,
      }),
    );
    expect(fgHtml).toContain('data-testid="fg-header-scan-in-btn"');

    const zeroDraft = commitNumericDraft(sanitizeNumericDraft('0', { allowDecimal: true, allowNegative: true }).draft, { allowDecimal: true, allowNegative: true, allowEmpty: true });
    const negDraft = commitNumericDraft(sanitizeNumericDraft('-10', { allowDecimal: true, allowNegative: true }).draft, { allowDecimal: true, allowNegative: true, allowEmpty: true });
    expect(zeroDraft.value).toBe(0);
    expect(negDraft.value).toBe(-10);

    const grnHtml = renderToStaticMarkup(
      React.createElement(FabricGrnRollEditor, {
        resolution: { hasActiveMatch: false, startRollNumber: 1, matchedMotif: null, isRepeatOrder: false, message: '' } as never,
        rollYards: [0, -10],
        totalYards: 0,
        onChangeRollYards: noop as never,
      }),
    );
    expect(grnHtml).toContain('Yard wajib lebih dari 0.');
  });

  it('Extra #1 & #2 & Baseline Lock: masks Waste/Majun Rp for Admin Produksi, clarifies QC shared quota, keeps exact baselines', () => {
    const kaya = createRichDemoAloraState();
    const ringkas = createInitialAloraState();
    const prod = kaya.users.find((u) => u.role === 'admin_produksi')!;
    const owner = kaya.users.find((u) => u.role === 'owner')!;
    expect(canViewWasteMajunNominal(prod)).toBe(false);

    const prodWaste = renderToStaticMarkup(
      React.createElement(WasteMajunCard, {
        canWrite: true, currentUser: prod, spks: kaya.spks, wasteLogs: kaya.wasteLogs,
        onLogWasteMajun: () => ({ ok: true, message: '' }),
        onMarkWasteSold: () => ({ ok: true, message: '' }),
        onFeedback: noop,
      }),
    );
    expect(prodWaste).not.toMatch(/Rp\s|112\.500|70\.000|Nilai Jual/);

    const ownerWaste = renderToStaticMarkup(
      React.createElement(WasteMajunCard, {
        canWrite: false, currentUser: owner, spks: kaya.spks, wasteLogs: kaya.wasteLogs,
        onLogWasteMajun: () => ({ ok: true, message: '' }),
        onMarkWasteSold: () => ({ ok: true, message: '' }),
        onFeedback: noop,
      }),
    );
    expect(ownerWaste).toContain(formatRp(112_500));
    expect(ownerWaste).toContain(formatRp(70_000));

    const sellModalHtml = renderToStaticMarkup(
      React.createElement(WasteSellModal, {
        sellingWaste: kaya.wasteLogs.find((w) => w.status === 'stored') ?? null,
        onClose: noop,
        onMarkWasteSold: () => ({ ok: true, message: '' }),
        onFeedback: noop,
      }),
    );
    expect(sellModalHtml).not.toContain('(Rp)');

    const qcSharedHtml = renderToStaticMarkup(
      React.createElement(QcSizeMatrixSection, {
        canWrite: true, activeSizes: ['S', 'M', 'L', 'XL'], matrix: createEmptyQcSizeMatrix(),
        uninspectedCap: 3, fillableGradeA: 3, totalGradeA: 0, totalGradeB: 0, totalRework: 0, totalReject: 0,
        permakMetersUsed: 0, permakBalanceMeters: 0, fgTrackingMode: 'batch',
        fgRackLocation: 'BP-FG-A1', gradeBRackLocation: 'BP-FG-GRADE-B',
        onChangeCell: noop, onFastFillGradeA: noop, onFillSizeGradeA: noop,
        onChangePermakMetersUsed: noop, onChangeFgTrackingMode: noop,
        onChangeFgRackLocation: noop, onChangeGradeBRackLocation: noop,
      }),
    );
    expect(qcSharedHtml).toContain('Kuota Grade A bersama:');
    for (const sz of ['S', 'M', 'L', 'XL']) {
      expect(qcSharedHtml).toContain(`+ Isi ${sz} (maks 3 kuota bersama)`);
    }

    const rVal = calculateFactoryValuation({ ...ringkas, motifs: ringkas.fabricMotifs, rolls: ringkas.fabricRolls });
    const kVal = calculateFactoryValuation({ ...kaya, motifs: kaya.fabricMotifs, rolls: kaya.fabricRolls });
    expect(getReconciledAssetDisplayBuckets(rVal).totalFactoryAssetRp).toBe(18_074_200);
    expect(Math.abs(rVal.conservationDriftExactRp)).toBe(0);
    expect(RICH_DEMO_TOTAL_ASSET_RP).toBe(104_020_519);
    expect(getReconciledAssetDisplayBuckets(kVal).totalFactoryAssetRp).toBe(104_020_519);
    expect(Math.abs(kVal.conservationDriftExactRp)).toBe(0);
  });
});
