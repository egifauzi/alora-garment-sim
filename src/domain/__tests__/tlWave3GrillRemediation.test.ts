import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FeedbackBanner } from '../../components/shared/FeedbackBanner';
import { createInitialAloraState } from '../../data/seedIndex';
import { allocateButtoningQcSlices } from '../buttoningFifoEngine';
import { buildPayrollRangeSummary } from '../payrollEngine';
import { ModelTariffEditorPanel } from '../../features/finance-hpp/ModelTariffEditorPanel';
import { FgUnitInspectorDrawer } from '../../features/gudang-jadi/FgUnitInspectorDrawer';
import { FabricGrnFieldsGrid } from '../../features/gudang-kain/FabricGrnFieldsGrid';
import { PayrollPrintModal } from '../../features/payroll-borongan/PayrollPrintModal';
import { PhysicalModelModal } from '../../features/spk-koordinator/PhysicalModelModal';
import { SpkMotifRowsEditor } from '../../features/spk-koordinator/SpkMotifRowsEditor';
import type { UpsertModelPayload } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { ButtoningAssignment, PieceRateLedgerRow, QcInspection } from '../../types';

interface NodeFs {
  readFileSync(filePath: string, encoding: 'utf8'): string;
}
interface NodePath {
  dirname(filePath: string): string;
  resolve(...segments: string[]): string;
}
interface NodeUrl {
  fileURLToPath(url: string): string;
}

async function importBuiltin<T>(specifier: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ specifier);
  return mod as T;
}

async function readRepoFile(relFromRepoRoot: string): Promise<string> {
  const [fs, path, url] = await Promise.all([
    importBuiltin<NodeFs>('node:fs'),
    importBuiltin<NodePath>('node:path'),
    importBuiltin<NodeUrl>('node:url'),
  ]);
  const here = path.dirname(url.fileURLToPath(import.meta.url));
  return fs.readFileSync(path.resolve(here, '..', '..', '..', relFromRepoRoot), 'utf8');
}

describe('Wave 3 Checkpoint 3 — Adversarial Grill & WCAG 2.2 AA Remediation (G-01..G-04, L-01..L-06)', () => {
  it('G-01: PayrollPrintModal includePaid preview prints unpaid Volume QC pcs/points and skips stale paid adjustments', () => {
    const seed = createInitialAloraState();
    const w1 = seed.workers[0];
    const w2 = seed.workers[1];
    const ledger: PieceRateLedgerRow[] = [
      {
        id: 'prl-paid-1', qcInspectionId: 'qc-1', spkId: 'spk-1', spkMotifId: 'sm-1', modelId: 'mdl-1',
        workerId: w1.id, roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 15, titikKancing: 0,
        unitRateRp: 6000, adjustmentRp: 2000, grossPayRp: 92000, status: 'paid', payrollRunId: 'run-1',
        earnedAt: '2026-12-01T10:00:00+07:00',
      },
      {
        id: 'prl-unpaid-1', qcInspectionId: 'qc-2', spkId: 'spk-1', spkMotifId: 'sm-1', modelId: 'mdl-1',
        workerId: w1.id, roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 10, titikKancing: 0,
        unitRateRp: 6000, adjustmentRp: 0, grossPayRp: 60000, status: 'unpaid',
        earnedAt: '2026-12-03T10:00:00+07:00',
      },
      {
        id: 'prl-paid-2', qcInspectionId: 'qc-3', spkId: 'spk-1', spkMotifId: 'sm-1', modelId: 'mdl-1',
        workerId: w2.id, roleCategory: 'sewing', gradeAttributed: 'A', qtyPcs: 20, titikKancing: 0,
        unitRateRp: 6000, adjustmentRp: 1000, grossPayRp: 121000, status: 'paid', payrollRunId: 'run-1',
        earnedAt: '2026-12-01T11:00:00+07:00',
      },
    ];
    const summary = buildPayrollRangeSummary({
      ledger, workers: seed.workers, fromDate: '2026-12-01', toDate: '2026-12-07', includePaid: true,
    });
    const html = renderToStaticMarkup(
      React.createElement(
        AloraStoreProvider,
        null,
        React.createElement(PayrollPrintModal, {
          open: true, mode: 'preview', documentCode: 'DRAFT', subtitle: 'Sub',
          summary, companySettings: seed.companySettings, models: seed.models, spks: seed.spks,
          users: seed.users, onClose: () => undefined,
        }),
      ),
    );
    const recapHtml = html.slice(0, html.indexOf('II. Slip Borongan'));
    expect(recapHtml).toContain('10 pcs');
    expect(recapHtml).not.toContain('25 pcs');
    expect(recapHtml).not.toContain('20 pcs');
    expect(html).not.toContain('Sub-Total Upah Dasar');
  });

  it('G-03: allocateButtoningQcSlices deducts prior QC via qcInspections when pieceRateLedger is empty & Payroll checks payrollRunId', async () => {
    const assignments: ButtoningAssignment[] = [
      { id: 'ba-1', spkId: 'spk-1', spkMotifId: 'sm-1', mode: 'combined', lubangWorkerId: 'w-b1', pasangWorkerId: 'w-b1', qtyPcs: 25, titikKancing: 5, createdAt: '2026-12-05T08:00:00+07:00' },
      { id: 'ba-2', spkId: 'spk-1', spkMotifId: 'sm-1', mode: 'combined', lubangWorkerId: 'w-b2', pasangWorkerId: 'w-b2', qtyPcs: 20, titikKancing: 5, createdAt: '2026-12-05T09:00:00+07:00' },
    ];
    const priorQc: QcInspection[] = [
      { id: 'qc-prior', spkId: 'spk-1', spkMotifId: 'sm-1', sewingAssignmentId: 'sa-1', passedGradeAPcs: 25, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, inspectedAt: '2026-12-05T10:00:00+07:00' },
    ];
    const slices = allocateButtoningQcSlices({
      buttoningAssignments: assignments,
      pieceRateLedger: [],
      qcInspections: priorQc,
      spkMotifId: 'sm-1',
      passedGradeAPcs: 10,
      gradeBTotalPcs: 0,
    });
    expect(slices).toHaveLength(1);
    expect(slices[0].assignment.id).toBe('ba-2');
    expect(slices[0].qtyPcs).toBe(10);

    const payrollPageSrc = await readRepoFile('src/features/payroll-borongan/PayrollBoronganPage.tsx');
    expect(payrollPageSrc).toContain('r.payrollRunId === run.id');
  });

  it('G-02, G-04, L-01: enforces ARIA tablist on SpkKoordinatorPage, button min=1 on PhysicalModelModal, and programmatic htmlFor/id + Trash2 aria-label', async () => {
    const seed = createInitialAloraState();
    const motif = seed.fabricMotifs[0];
    const rowsHtml = renderToStaticMarkup(
      React.createElement(SpkMotifRowsEditor, {
        activeMotifs: [motif],
        motifRows: [{ rowKey: 'r1', motifId: motif.id, targetRolls: 2 }],
        motifStockStats: new Map(),
        totalTargetRolls: 2,
        onAddRow: () => undefined,
        onChangeMotif: () => undefined,
        onChangeTargetRolls: () => undefined,
        onRemoveRow: () => undefined,
      }),
    );
    expect(rowsHtml).toContain(`aria-label="Hapus baris motif ${motif.motifCode}"`);

    const physHtml = renderToStaticMarkup(
      React.createElement(PhysicalModelModal, {
        open: true, canWrite: true, models: seed.models, initialEditModel: seed.models[0],
        onUpsertModel: () => ({ ok: true, message: 'OK', data: seed.models[0] }), onClose: () => undefined,
      }),
    );
    expect(physHtml).toContain('for="physical-model-category"');
    expect(physHtml).toContain('id="physical-model-category"');
    const physSrc = await readRepoFile('src/features/spk-koordinator/PhysicalModelModal.tsx');
    expect(physSrc).toContain("min={closureType === 'button' ? 1 : 0}");

    const draft: UpsertModelPayload = {
      modelCode: 'MDL-TST', modelName: 'Model Test', category: 'Gamis', closureType: 'button',
      titikKancing: 5, samplePhotoUrl: '', sewingRateRp: 5000, cmtRateRp: 7000,
      lubangRatePerTitikRp: 100, pasangRatePerTitikRp: 100, sellingPriceEstimateRp: 90000, effectiveFromDate: '',
    };
    const tariffHtml = renderToStaticMarkup(
      React.createElement(ModelTariffEditorPanel, {
        addingNew: true, draft, onChangeDraft: () => undefined, onSaveClick: () => undefined, onCancel: () => undefined,
      }),
    );
    expect(tariffHtml).toContain('for="alora-tariff-model-name"');
    expect(tariffHtml).toContain('for="alora-tariff-model-category"');

    const grnHtml = renderToStaticMarkup(
      React.createElement(FabricGrnFieldsGrid, {
        fabricTypes: seed.fabricTypes, fabricMotifs: seed.fabricMotifs, fabricRolls: seed.fabricRolls,
        fabricTypeId: seed.fabricTypes[0].id, onChangeFabricTypeId: () => undefined,
        onToggleNewType: () => undefined, onOpenManageTypes: () => undefined,
        motifName: 'Polkadot', onChangeMotifName: () => undefined, colorVariant: 'Navy', onChangeColorVariant: () => undefined,
        resolution: { mode: 'new_motif_code', motifCode: 'MTF-01', startRollNumber: 1, endRollNumber: 1, reason: 'Baru' },
        forceNewLot: false, onChangeForceNewLot: () => undefined, supplierName: '', onChangeSupplierName: () => undefined,
        rackLocation: 'RAK-A1', onChangeRackLocation: () => undefined, minStockYards: 50, onChangeMinStockYards: () => undefined,
        pendingFinance: false, onChangePendingFinance: () => undefined, pricePerYardRp: 25000, onChangePricePerYardRp: () => undefined,
        photoUrl: '', photoMeta: '', onPhotoUpload: () => undefined,
      }),
    );
    expect(grnHtml).toContain('for="grn-color-variant"');
    expect(grnHtml).toContain('for="grn-supplier-name"');
    expect(grnHtml).toContain('for="grn-rack-location"');

    const [spkPageSrc, subTabBarSrc, createSpkSrc, sewSrc, qcSrc, steamSrc] = await Promise.all([
      readRepoFile('src/features/spk-koordinator/SpkKoordinatorPage.tsx'),
      readRepoFile('src/components/shared/AloraSubTabBar.tsx'),
      readRepoFile('src/features/spk-koordinator/CreateSpkFormCard.tsx'),
      readRepoFile('src/features/produksi-wip/TabBagiGarapanKancing.tsx'),
      readRepoFile('src/features/produksi-wip/TabFinalQcSortir.tsx'),
      readRepoFile('src/features/produksi-wip/TabSteamSerahTerima.tsx'),
    ]);
    expect(spkPageSrc).toContain('<AloraSubTabBar');
    expect(subTabBarSrc).toContain('role="tablist"');
    expect(subTabBarSrc).toContain('role="tab"');
    expect(subTabBarSrc).toContain('aria-selected={active}');
    expect(createSpkSrc).toContain('htmlFor="spk-create-notes"');
    expect(sewSrc).toContain('htmlFor="sew-assign-size-notes"');
    expect(qcSrc).toContain('htmlFor="final-qc-notes"');
    expect(steamSrc).toContain('htmlFor="steam-rack-location"');
  });

  it('L-02, L-03, L-04, L-05, L-06: mobile dialog ARIA + Escape, Karantina overflow-clip, FeedbackBanner z-40, 8rem mobile scroll-margin, and tsbuildinfo watch ignore', async () => {
    const seed = createInitialAloraState();
    const drawerHtml = renderToStaticMarkup(
      React.createElement(FgUnitInspectorDrawer, {
        batch: seed.fgBatches[0], units: seed.fgUnits, onClose: () => undefined,
      }),
    );
    expect(drawerHtml).toContain('role="dialog"');
    expect(drawerHtml).toContain('aria-modal="true"');
    expect(drawerHtml).toContain('aria-label="Rincian Polybag Satuan"');

    const toastHtml = renderToStaticMarkup(
      React.createElement(FeedbackBanner, { feedback: { ok: true, text: 'Tersimpan' }, onDismiss: () => undefined }),
    );
    expect(toastHtml).toContain('z-40');
    expect(toastHtml).not.toContain('z-[80]');

    const [drawerSrc, returSrc, indexCss, viteCfg] = await Promise.all([
      readRepoFile('src/features/gudang-jadi/FgUnitInspectorDrawer.tsx'),
      readRepoFile('src/features/gudang-kain/FabricReturTab.tsx'),
      readRepoFile('src/index.css'),
      readRepoFile('vite.config.ts'),
    ]);
    expect(drawerSrc).toContain("e.key === 'Escape'");
    expect(returSrc).toContain('overflow-clip rounded-2xl');
    expect(indexCss).toContain('scroll-margin-top: 8rem;');
    expect(indexCss).toContain('scroll-margin-top: 6.75rem;');
    expect(viteCfg).toContain("'**/*.tsbuildinfo'");
  });
});
