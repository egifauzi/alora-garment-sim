import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { computeAloraPopoverRect } from '../../components/shared/aloraSelectHelpers';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...s: string[]): string; resolve(...s: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(s: string): Promise<T> => (await import(/* @vite-ignore */ s)) as T;

describe('Batch 4 — Server Confirmation, ConfirmDialog Enter/Focus Lock, Modal A11y & Mobile Touch', () => {
  it('1. removes global Enter->onConfirm hijack from ConfirmDialog and renders isSubmitting & errorMessage safely', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const confirmSrc = fs.readFileSync(path.join(srcRoot, 'components/shared/ConfirmDialog.tsx'), 'utf8');

    expect(confirmSrc).not.toContain("e.key === 'Enter'");
    expect(confirmSrc).toContain('useModalDialogA11y');
    expect(confirmSrc).toContain('max-h-[90dvh]');
    expect(confirmSrc).toContain('Menyimpan...');

    const busyHtml = renderToStaticMarkup(
      React.createElement(ConfirmDialog, {
        open: true,
        title: 'Uji Simpan Server',
        description: 'Menunggu konfirmasi server.',
        variant: 'danger',
        isSubmitting: true,
        errorMessage: 'Koneksi terputus saat menyimpan.',
        onConfirm: () => undefined,
        onCancel: () => undefined,
      }),
    );
    expect(busyHtml).toContain('Menyimpan...');
    expect(busyHtml).toContain('disabled=""');
    expect(busyHtml).toContain('role="alert"');
    expect(busyHtml).toContain('Koneksi terputus saat menyimpan.');
    expect(busyHtml).not.toContain('(Enter)');
  });

  it('2. wires useConfirmedMutation across all previously unguarded Group A/B/C feature modules', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const guardedFeatureFiles = [
      'features/auth/PengaturanPage.tsx',
      'features/auth/UserRoleAccessTable.tsx',
      'features/aksesoris/InventoryActionModal.tsx',
      'features/finance-hpp/ModelTariffAndSpkHppTab.tsx',
      'features/finance-hpp/PendingRollPriceAndPrintPanel.tsx',
      'features/finance-hpp/PendingAccessoryPricePanel.tsx',
      'features/finance-hpp/RollPriceCorrectionModal.tsx',
      'features/payroll-borongan/PayrollBoronganPage.tsx',
      'features/payroll-borongan/PayrollGradeBAndRejectBanner.tsx',
      'features/payroll-borongan/PayrollHistoryAndWorkerForm.tsx',
      'features/payroll-borongan/PayrollWorkerTables.tsx',
      'features/gudang-kain/FabricGrnPanel.tsx',
      'features/gudang-kain/FabricReturTab.tsx',
      'features/gudang-kain/FabricScanSpkTab.tsx',
      'features/gudang-kain/ManageFabricTypesModal.tsx',
      'features/gudang-jadi/FgStockScanInTab.tsx',
      'features/gudang-jadi/FgOutboundTab.tsx',
      'features/gudang-jadi/FgCustomerReturnTab.tsx',
      'features/spk-koordinator/CreateSpkFormCard.tsx',
      'features/spk-koordinator/SpkMotifEditControls.tsx',
      'features/spk-koordinator/SpkMotifTargetRowControl.tsx',
      'features/spk-koordinator/SpkPausedBanner.tsx',
      'features/produksi-wip/CuttingMatrixCard.tsx',
      'features/produksi-wip/CuttingRejectModal.tsx',
      'features/produksi-wip/GelarBatchScanModal.tsx',
      'features/produksi-wip/TabBagiGarapanKancing.tsx',
      'features/produksi-wip/ButtoningProcessPanel.tsx',
      'features/produksi-wip/CustomerReturnQcCard.tsx',
      'features/produksi-wip/MasterPekerjaModal.tsx',
      'features/produksi-wip/OperGarapanModal.tsx',
      'features/produksi-wip/PermakStockCard.tsx',
      'features/produksi-wip/QcInProcessFormModal.tsx',
      'features/produksi-wip/TabFinalQcSortir.tsx',
      'features/produksi-wip/TabSteamSerahTerima.tsx',
      'features/produksi-wip/WasteMajunCard.tsx',
      'features/produksi-wip/WasteSellModal.tsx',
    ];
    for (const rel of guardedFeatureFiles) {
      const src = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      expect(src, `${rel} must use useConfirmedMutation`).toContain('useConfirmedMutation');
    }
  });

  it('3. wires useModalDialogA11y across all custom modals & dialogs and fixes landscape dvh scroll', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const modalFiles = [
      'components/shared/ConfirmDialog.tsx',
      'components/shared/ScannerModal.tsx',
      'components/shared/ThermalLabelModal.tsx',
      'components/shared/PrintA4Modal.tsx',
      'components/shared/SwatchPreviewModal.tsx',
      'features/auth/GlobalQrQuickModal.tsx',
      'features/auth/OwnerAccountManagerModal.tsx',
      'features/auth/DevDatasetResetDialog.tsx',
      'features/auth/DevFloatingPanel.tsx',
      'features/aksesoris/InventoryActionModal.tsx',
      'features/finance-hpp/RollPriceCorrectionModal.tsx',
      'features/payroll-borongan/PayrollZeroRateLockDialog.tsx',
      'features/gudang-kain/ManageFabricTypesModal.tsx',
      'features/gudang-kain/OverTargetScanOutModal.tsx',
      'features/gudang-kain/SuratJalanReturPrintModal.tsx',
      'features/gudang-jadi/FgUnitInspectorDrawer.tsx',
      'features/spk-koordinator/PhysicalModelModal.tsx',
      'features/produksi-wip/CuttingRejectModal.tsx',
      'features/produksi-wip/GelarBatchScanModal.tsx',
      'features/produksi-wip/MasterPekerjaModal.tsx',
      'features/produksi-wip/OperGarapanModal.tsx',
      'features/produksi-wip/PermakStockCard.tsx',
      'features/produksi-wip/QcInProcessFormModal.tsx',
      'features/produksi-wip/WasteSellModal.tsx',
    ];
    for (const rel of modalFiles) {
      const src = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      expect(src, `${rel} must wire useModalDialogA11y`).toContain('useModalDialogA11y');
    }
    const overTargetSrc = fs.readFileSync(path.join(srcRoot, 'features/gudang-kain/OverTargetScanOutModal.tsx'), 'utf8');
    expect(overTargetSrc).toContain('max-h-[90dvh]');
    expect(overTargetSrc).toContain('overflow-y-auto');
  });

  it('4. fixes MobilePullToRefresh touchcancel/multi-touch/>=768px, AloraSelect landscape floor & >=40px landscape nav', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const ptrSrc = fs.readFileSync(path.join(srcRoot, 'components/shared/MobilePullToRefresh.tsx'), 'utf8');
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');

    expect(ptrSrc).toContain('handleTouchCancel');
    expect(ptrSrc).toContain("window.addEventListener('touchcancel', handleTouchCancel");
    expect(ptrSrc).toContain('768');
    expect(css).not.toContain('min-height: 2.375rem');

    // Short landscape viewport (375px height): AloraSelect popover maxHeight must never overflow viewport
    const origWindow = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, 'window', {
      value: { innerWidth: 812, innerHeight: 375 },
      configurable: true,
      writable: true,
    });
    try {
      const fakeEl = {
        getBoundingClientRect: () => ({ top: 170, bottom: 214, left: 20, right: 320, width: 300, height: 44 }),
      } as unknown as HTMLElement;
      const pos = computeAloraPopoverRect(fakeEl, false, true);
      expect(pos.maxHeight).toBeLessThanOrEqual(160);
      expect(pos.maxHeight).toBeGreaterThanOrEqual(96);
    } finally {
      Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true });
    }
  });

  it('5. preserves exact Ringkas & Kaya Selisih Rp 0 conservation baselines', () => {
    for (const [state, expectedRp, expectedCut] of [
      [createInitialAloraState(), 18_074_200, 150],
      [createRichDemoAloraState(), RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS],
    ] as const) {
      const report = calculateFactoryValuation({
        models: state.models, motifs: state.fabricMotifs, rolls: state.fabricRolls,
        suratJalanReturs: state.suratJalanReturs, spks: state.spks, spkMotifs: state.spkMotifs,
        qcInspections: state.qcInspections, fgBatches: state.fgBatches, outboundLogs: state.outboundLogs,
        customerReturns: state.customerReturns, inventoryItems: state.inventoryItems,
        inventoryTransactions: state.inventoryTransactions, pieceRateLedger: state.pieceRateLedger,
        wasteLogs: state.wasteLogs,
      });
      const buckets = getReconciledAssetDisplayBuckets(report);
      expect(buckets.totalFactoryAssetRp).toBe(expectedRp);
      expect(report.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(expectedCut);
      expect(Math.abs(report.conservationDriftExactRp)).toBe(0);
    }
  });
});
