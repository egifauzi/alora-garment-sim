import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { OwnerAccountManagerModal } from '../../features/auth/OwnerAccountManagerModal';
import { PengaturanPage } from '../../features/auth/PengaturanPage';
import { DashboardPage } from '../../features/dashboard/DashboardPage';
import { SpkPipelineAndAuditPanel } from '../../features/dashboard/SpkPipelineAndAuditPanel';
import { LaporanValuasiPage } from '../../features/finance-hpp/LaporanValuasiPage';
import { ModelTariffAndSpkHppTab } from '../../features/finance-hpp/ModelTariffAndSpkHppTab';
import { ModelTariffEditorPanel } from '../../features/finance-hpp/ModelTariffEditorPanel';
import { PeriodAnalyticsTab } from '../../features/finance-hpp/PeriodAnalyticsTab';
import { RollPriceCorrectionModal } from '../../features/finance-hpp/RollPriceCorrectionModal';
import { SpkHppAccordion } from '../../features/finance-hpp/SpkHppAccordion';
import { PayrollBoronganPage } from '../../features/payroll-borongan/PayrollBoronganPage';
import { QuickAddWorkerForm } from '../../features/payroll-borongan/PayrollHistoryAndWorkerForm';
import { PayrollWorkerDesktopTable } from '../../features/payroll-borongan/PayrollWorkerDesktopTable';
import { PayrollZeroRateLockDialog } from '../../features/payroll-borongan/PayrollZeroRateLockDialog';
import { WorkerMobileLedgerCards } from '../../features/payroll-borongan/WorkerMobileLedgerCards';
import { inspectZeroRatePayrollRows } from '../../features/payroll-borongan/payrollPageHelpers';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { PieceRateLedgerRow, UserProfile } from '../../types';
import { buildPayrollRangeSummary } from '../payrollEngine';
import { calculateFactoryValuation } from '../valuationEngine';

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
  relative(from: string, to: string): string;
  resolve(...segments: string[]): string;
}
interface NodeUrl {
  fileURLToPath(url: string): string;
}

async function importBuiltin<T>(spec: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ spec);
  return mod as T;
}

async function resolveProjectPaths() {
  const [fs, path, url] = await Promise.all([
    importBuiltin<NodeFs>('node:fs'),
    importBuiltin<NodePath>('node:path'),
    importBuiltin<NodeUrl>('node:url'),
  ]);
  const here = path.dirname(url.fileURLToPath(import.meta.url));
  const srcRoot = path.resolve(here, '../..');
  return { fs, path, srcRoot };
}

function collectTsFiles(fs: NodeFs, path: NodePath, dir: string, skipTests: boolean): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipTests && entry.name === '__tests__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTsFiles(fs, path, full, skipTests));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      if (skipTests && /\.test\.(ts|tsx)$/.test(entry.name)) continue;
      out.push(full);
    }
  }
  return out;
}

function renderWithStoreUser(dataset: AloraDataset, user: UserProfile, el: React.ReactElement): string {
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
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, el));
}

describe('Wave 2 Pattern Sweep — dashboard, finance-hpp, payroll-borongan & auth', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('1. DEFECT-C6a: renders multi-motif swatch stacks and fallbackSrc on mobile & desktop Dashboard SPK pipeline', () => {
    const seed = { ...createInitialAloraState(), companySettings: { ...createInitialAloraState().companySettings, enablePayrollModule: true } };
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const modelsWithoutSample = seed.models.map((m, idx) => (idx === 0 ? { ...m, samplePhotoUrl: '' } : m));

    const html = renderToStaticMarkup(
      React.createElement(SpkPipelineAndAuditPanel, {
        spks: seed.spks,
        spkMotifs: seed.spkMotifs,
        models: modelsWithoutSample,
        fabricMotifs: seed.fabricMotifs,
        fabricRolls: seed.fabricRolls,
        sewingAssignments: seed.sewingAssignments,
        buttoningAssignments: seed.buttoningAssignments,
        qcInspections: seed.qcInspections,
        fgBatches: seed.fgBatches,
        outboundLogs: seed.outboundLogs,
        auditLogs: seed.auditLogs,
      }),
    );

    const desktopSplit = html.indexOf('hidden bg-alora-stone/85 p-4 lg:block');
    const mobileHtml = html.slice(0, desktopSplit);
    const desktopHtml = html.slice(desktopSplit);
    const firstMotifPhoto = seed.fabricMotifs.find((fm) => fm.id === seed.spkMotifs[0].motifId)!.photoUrl;

    expect(mobileHtml).toContain('data-motif-stack="2"');
    expect(desktopHtml).toContain('data-motif-stack="2"');
    expect(mobileHtml).toContain(firstMotifPhoto);
    expect(desktopHtml).toContain(firstMotifPhoto);

    const dashHtml = renderWithStoreUser(seed, owner, React.createElement(DashboardPage));
    expect(dashHtml).toContain('data-motif-stack="2"');
  });

  it('2. S14, S16 & DEFECT-C3: wires Konfirmasi Harga Nota jump + subtab reveal in LaporanValuasiPage and RollPriceCorrectionModal thumbnail', async () => {
    const seed = { ...createInitialAloraState(), companySettings: { ...createInitialAloraState().companySettings, enablePayrollModule: true } };
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const withPending: AloraDataset = {
      ...seed,
      fabricRolls: seed.fabricRolls.map((r, i) =>
        i < 2 ? { ...r, priceStatus: 'pending_finance', pricePerYardRp: 0 } : r,
      ),
    };

    const pageHtml = renderWithStoreUser(withPending, finance, React.createElement(LaporanValuasiPage));
    expect(pageHtml).toContain('Konfirmasi Harga Nota (2)');
    expect(pageHtml).toContain('id="alora-first-pending-roll-price-input"');

    const cleanHtml = renderWithStoreUser(
      { ...seed, fabricRolls: seed.fabricRolls.map((r) => ({ ...r, priceStatus: 'confirmed', pricePerYardRp: 24_000 })) },
      finance,
      React.createElement(LaporanValuasiPage),
    );
    expect(cleanHtml).not.toContain('Konfirmasi Harga Nota (');

    const m0 = seed.fabricMotifs[0];
    const modalHtml = renderToStaticMarkup(
      React.createElement(RollPriceCorrectionModal, {
        target: {
          label: `${m0.motifCode} — ${m0.motifName}`,
          supplierName: 'CV Sinar Tekstil',
          arrivalDateLabel: '05 Des 2026',
          rollIds: ['r-1'],
          currentPriceRp: 23_500,
          photoUrl: m0.photoUrl,
          motifCode: m0.motifCode,
        },
        currentUser: finance,
        onCorrect: () => ({ ok: true, message: 'ok' }),
        onFeedback: () => undefined,
        onClose: () => undefined,
      }),
    );
    expect(modalHtml).toContain(m0.photoUrl);

    const { fs, path, srcRoot } = await resolveProjectPaths();
    const lapSrc = fs.readFileSync(path.join(srcRoot, 'features/finance-hpp/LaporanValuasiPage.tsx'), 'utf8');
    const pendSrc = fs.readFileSync(path.join(srcRoot, 'features/finance-hpp/PendingRollPriceAndPrintPanel.tsx'), 'utf8');
    expect(lapSrc).toContain('useFormRevealAndFocus');
    expect(pendSrc).toContain('useFormRevealAndFocus');
    expect(pendSrc).toContain('photoUrl: grp.motif?.photoUrl');
    expect(pendSrc).toContain('motifCode: grp.motifCode');
  });

  it('3. S15, DEFECT-C7, DEFECT-C6b & DEFECT-C2: persistent Tambah/Tutup Model toggle, editor thumbnail, collapsed SPK HPP stack & PeriodAnalytics thumbnails', async () => {
    const seed = { ...createInitialAloraState(), companySettings: { ...createInitialAloraState().companySettings, enablePayrollModule: true } };
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const report = calculateFactoryValuation({
      models: seed.models, motifs: seed.fabricMotifs, rolls: seed.fabricRolls,
      spks: seed.spks, spkMotifs: seed.spkMotifs, qcInspections: seed.qcInspections,
      fgBatches: seed.fgBatches, outboundLogs: seed.outboundLogs, customerReturns: seed.customerReturns,
      inventoryItems: seed.inventoryItems, inventoryTransactions: seed.inventoryTransactions,
      pieceRateLedger: seed.pieceRateLedger, wasteLogs: seed.wasteLogs,
    });

    const closedTariffHtml = renderToStaticMarkup(
      React.createElement(ModelTariffAndSpkHppTab, {
        models: seed.models, fabricMotifs: seed.fabricMotifs, spks: seed.spks, report,
        currentUser: finance, onUpsertModel: () => ({ ok: false, message: 'noop' }), onFeedback: () => undefined,
      }),
    );
    expect(closedTariffHtml).toContain('Tambah Model');
    expect(closedTariffHtml).toContain('aria-expanded="false"');
    expect(closedTariffHtml).toContain('aria-controls="alora-model-tariff-editor"');

    const m0 = seed.models[0];
    const editPanelHtml = renderToStaticMarkup(
      React.createElement(ModelTariffEditorPanel, {
        addingNew: false,
        draft: {
          id: m0.id, modelCode: m0.modelCode, modelName: m0.modelName, category: m0.category,
          samplePhotoUrl: m0.samplePhotoUrl, closureType: m0.closureType, titikKancing: 5,
          sewingRateRp: m0.sewingRateRp, cmtRateRp: m0.cmtRateRp,
          lubangRatePerTitikRp: m0.lubangRatePerTitikRp, pasangRatePerTitikRp: m0.pasangRatePerTitikRp,
          sellingPriceEstimateRp: m0.sellingPriceEstimateRp,
        },
        onChangeDraft: () => undefined, onSaveClick: () => undefined, onCancel: () => undefined,
      }),
    );
    expect(editPanelHtml).toContain(m0.samplePhotoUrl);
    expect(editPanelHtml).toContain(`Ubah Tarif: ${m0.modelName}`);
    expect((editPanelHtml.match(/Batal/g) ?? []).length).toBeGreaterThanOrEqual(2);

    const reversedSpks = [...seed.spks].reverse();
    const modelsBlankFirst = seed.models.map((m) => (m.id === reversedSpks[1].modelId ? { ...m, samplePhotoUrl: '' } : m));
    const hppHtml = renderToStaticMarkup(
      React.createElement(SpkHppAccordion, {
        models: modelsBlankFirst, fabricMotifs: seed.fabricMotifs, spks: reversedSpks,
        report, currentUser: finance,
      }),
    );
    const collapsedSecondSpkHtml = hppHtml.slice(hppHtml.indexOf(`data-spk-card="${reversedSpks[1].spkCode}"`));
    expect(collapsedSecondSpkHtml).toContain('aria-expanded="false"');
    expect(collapsedSecondSpkHtml).toContain('data-motif-stack="2"');

    const analyticsHtml = renderToStaticMarkup(
      React.createElement(PeriodAnalyticsTab, {
        outboundLogs: seed.outboundLogs, spks: seed.spks, spkMotifs: seed.spkMotifs,
        models: seed.models, fabricMotifs: seed.fabricMotifs, currentUser: finance,
        getValuationByPeriod: () => report,
      }),
    );
    const chartSection = analyticsHtml.slice(
      analyticsHtml.indexOf('Volume Pengiriman per Model'),
      analyticsHtml.indexOf('Rincian Kanal Pengiriman Pesanan'),
    );
    expect(chartSection).toContain(seed.models[0].samplePhotoUrl);
    expect((chartSection.match(/role="listitem"/g) ?? []).length).toBe(seed.models.length);

    const { fs, path, srcRoot } = await resolveProjectPaths();
    const tariffTabSrc = fs.readFileSync(path.join(srcRoot, 'features/finance-hpp/ModelTariffAndSpkHppTab.tsx'), 'utf8');
    expect(tariffTabSrc).toContain('Tutup Form Model');
    expect(tariffTabSrc).toContain('id="alora-model-tariff-editor"');
    expect(tariffTabSrc).toContain('useFormRevealAndFocus');
  });

  it('4. S17, DEFECT-C1 & DEFECT-C8: Payroll QuickAddWorkerForm DOM order, ledger row thumbnails + inline focus, and ZeroRateLockDialog model chips', async () => {
    const seed = { ...createInitialAloraState(), companySettings: { ...createInitialAloraState().companySettings, enablePayrollModule: true } };
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;

    const payrollClosedHtml = renderWithStoreUser(seed, finance, React.createElement(PayrollBoronganPage));
    expect(payrollClosedHtml).toContain('Pekerja Baru');
    expect(payrollClosedHtml).not.toContain('+ Pekerja Baru');
    expect(payrollClosedHtml).toContain('aria-expanded="false"');
    expect(payrollClosedHtml).toContain('aria-controls="alora-quick-add-worker"');

    const quickFormHtml = renderToStaticMarkup(
      React.createElement(QuickAddWorkerForm, {
        workers: seed.workers,
        onUpsertWorker: () => ({ ok: false, message: 'noop' }),
        onCancel: () => undefined,
        onDone: () => undefined,
      }),
    );
    expect(quickFormHtml).toContain('id="alora-quick-add-worker"');
    expect(quickFormHtml).toContain('Tambah Pekerja Borongan Baru');
    expect(quickFormHtml).toContain('Batal');

    const spkMap = new Map(seed.spks.map((s) => [s.id, s]));
    const spkMotifMap = new Map(seed.spkMotifs.map((sm) => [sm.id, sm]));
    const modelMap = new Map(seed.models.map((m) => [m.id, m]));
    const motifMap = new Map(seed.fabricMotifs.map((fm) => [fm.id, fm]));
    const sampleRow = seed.pieceRateLedger[0];
    const rowModel = modelMap.get(sampleRow.modelId)!;
    const rowMotif = motifMap.get(spkMotifMap.get(sampleRow.spkMotifId)!.motifId)!;

    const desktopLedgerHtml = renderToStaticMarkup(
      React.createElement(PayrollWorkerDesktopTable, {
        rows: [sampleRow], isButtonSection: false,
        draft: { rowId: sampleRow.id, unitRateRp: '6500', adjustmentRp: '0', adjustmentNote: '' },
        spkMap, spkMotifMap, modelMap, motifMap, currentUser: finance,
        onBeginEdit: () => undefined, onChangeDraft: () => undefined, onSaveEdit: () => undefined,
      }),
    );
    expect(desktopLedgerHtml).toContain(rowModel.samplePhotoUrl);
    expect(desktopLedgerHtml).toContain(rowMotif.photoUrl);
    expect(desktopLedgerHtml).toContain(`id="payroll-desktop-rate-${sampleRow.id}"`);

    const mobileLedgerHtml = renderToStaticMarkup(
      React.createElement(WorkerMobileLedgerCards, {
        rows: [sampleRow], isButtonSection: false,
        draft: { rowId: sampleRow.id, unitRateRp: '6500', adjustmentRp: '0', adjustmentNote: '' },
        spkMap, spkMotifMap, modelMap, motifMap, currentUser: finance,
        onBeginEdit: () => undefined, onChangeDraft: () => undefined, onSaveEdit: () => undefined,
      }),
    );
    expect(mobileLedgerHtml).toContain(rowModel.samplePhotoUrl);
    expect(mobileLedgerHtml).toContain(rowMotif.photoUrl);
    expect(mobileLedgerHtml).toContain(`id="payroll-mobile-rate-${sampleRow.id}"`);

    const zeroRow: PieceRateLedgerRow = {
      ...sampleRow, id: 'prl-zero-c8', unitRateRp: 0, grossPayRp: 0, status: 'unpaid',
    };
    const unpaidSummary = buildPayrollRangeSummary({
      ledger: [zeroRow], workers: seed.workers, fromDate: '2026-11-01', toDate: '2026-12-31',
    });
    const inspection = inspectZeroRatePayrollRows(unpaidSummary, seed.models);
    expect(inspection.affectedModels[0]?.samplePhotoUrl).toBe(rowModel.samplePhotoUrl);

    const zeroModalHtml = renderToStaticMarkup(
      React.createElement(PayrollZeroRateLockDialog, {
        open: true, fromDate: '2026-12-01', toDate: '2026-12-07', unpaidSummary, inspection,
        runNotes: '', currentUser: finance, onFillArchiveNote: () => undefined,
        onConfirm: () => undefined, onCancel: () => undefined,
      }),
    );
    expect(zeroModalHtml).toContain(rowModel.samplePhotoUrl);

    const { fs, path, srcRoot } = await resolveProjectPaths();
    const payrollPageSrc = fs.readFileSync(path.join(srcRoot, 'features/payroll-borongan/PayrollBoronganPage.tsx'), 'utf8');
    expect(payrollPageSrc).toContain('Tutup Form Pekerja');
    expect(payrollPageSrc).toContain('useFormRevealAndFocus');
    expect(payrollPageSrc.indexOf('<QuickAddWorkerForm')).toBeLessThan(
      payrollPageSrc.indexOf('Catatan pembayaran borongan'),
    );
  });

  it('5. S18 & Guardrails: PengaturanPage Ke Manajemen Akun Staf jump, OwnerAccountManagerModal focus, <= 400L & font-mono <= 130', async () => {
    const seed = { ...createInitialAloraState(), companySettings: { ...createInitialAloraState().companySettings, enablePayrollModule: true } };
    const owner = seed.users.find((u) => u.role === 'owner')!;

    const settingsHtml = renderWithStoreUser(seed, owner, React.createElement(PengaturanPage));
    expect(settingsHtml).toContain('Ke Manajemen Akun Staf');
    expect(settingsHtml).toContain('id="alora-user-accounts"');

    const createAcctHtml = renderToStaticMarkup(
      React.createElement(OwnerAccountManagerModal, {
        request: { mode: 'create' },
        onClose: () => undefined,
        onCreateUser: () => ({ ok: true, message: 'ok' }),
        onUpdateIdentity: () => ({ ok: true, message: 'ok' }),
        onResetPin: () => ({ ok: true, message: 'ok' }),
        onSuccess: () => undefined,
      }),
    );
    expect(createAcctHtml).toMatch(/<input[^>]*id="owner-acct-name"[^>]*autofocus=""/);

    const resetPinHtml = renderToStaticMarkup(
      React.createElement(OwnerAccountManagerModal, {
        request: { mode: 'reset_pin', user: owner },
        onClose: () => undefined,
        onCreateUser: () => ({ ok: true, message: 'ok' }),
        onUpdateIdentity: () => ({ ok: true, message: 'ok' }),
        onResetPin: () => ({ ok: true, message: 'ok' }),
        onSuccess: () => undefined,
      }),
    );
    expect(resetPinHtml).toMatch(/<input[^>]*id="owner-acct-pin"[^>]*autofocus=""/);

    const { fs, path, srcRoot } = await resolveProjectPaths();
    for (const dir of ['dashboard', 'finance-hpp', 'payroll-borongan', 'auth']) {
      for (const file of collectTsFiles(fs, path, path.join(srcRoot, 'features', dir), false)) {
        const src = fs.readFileSync(file, 'utf8');
        const lines = src.split('\n').length;
        const rel = path.relative(srcRoot, file);
        expect(lines, `${rel} exceeded 400 lines (${lines})`).toBeLessThanOrEqual(400);
        expect(src, `${rel} must not invert DOM/visual order with order-first`).not.toContain('order-first');
      }
    }

    let totalMono = 0;
    for (const file of collectTsFiles(fs, path, srcRoot, true)) {
      totalMono += (fs.readFileSync(file, 'utf8').match(/\bfont-mono\b/g) ?? []).length;
    }
    expect(totalMono).toBeLessThanOrEqual(130);
  });
});
