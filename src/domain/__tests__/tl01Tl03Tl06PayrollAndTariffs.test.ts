import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { ModelTariffEditorPanel } from '../../features/finance-hpp/ModelTariffEditorPanel';
import { PayrollBoronganPage } from '../../features/payroll-borongan/PayrollBoronganPage';
import { PayrollPrintModal } from '../../features/payroll-borongan/PayrollPrintModal';
import { PayrollZeroRateLockDialog } from '../../features/payroll-borongan/PayrollZeroRateLockDialog';
import {
  inspectZeroRatePayrollRows,
  syncPayrollDateRangeOnLedgerChange,
} from '../../features/payroll-borongan/payrollPageHelpers';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import { canActorManagePayroll } from '../../store/adminAndPayrollHelpers';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { PieceRateLedgerRow, UserProfile } from '../../types';
import { formatRp } from '../../utils/formatters';
import {
  buildPayrollRangeSummary,
  computeEffectiveRowAdjustmentRp,
  recalculateUnpaidLedgerForModel,
  resolveWorkerEffectiveAdjustmentRp,
} from '../payrollEngine';
import { calculateFactoryValuation } from '../valuationEngine';

interface NodeFs {
  existsSync(filePath: string): boolean;
  readFileSync(filePath: string, encoding: 'utf8'): string;
  statSync(filePath: string): { isFile(): boolean };
}
interface NodePath {
  dirname(filePath: string): string;
  join(...segments: string[]): string;
  resolve(...segments: string[]): string;
}
interface NodeUrl {
  fileURLToPath(url: string): string;
}

async function importBuiltin<T>(specifier: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ specifier);
  return mod as T;
}

async function resolvePaths() {
  const [fs, path, url] = await Promise.all([
    importBuiltin<NodeFs>('node:fs'),
    importBuiltin<NodePath>('node:path'),
    importBuiltin<NodeUrl>('node:url'),
  ]);
  const here = path.dirname(url.fileURLToPath(import.meta.url));
  const srcRoot = path.resolve(here, '../..');
  const repoRoot = path.resolve(srcRoot, '..');
  let empireDir = path.resolve(repoRoot, '../G_Rise_Alora_Empire');
  if (!fs.existsSync(empireDir)) {
    const dotGit = path.join(repoRoot, '.git');
    if (fs.existsSync(dotGit) && fs.statSync(dotGit).isFile()) {
      const m = fs.readFileSync(dotGit, 'utf8').trim().match(/^gitdir:\s*(.+)$/);
      if (m) {
        const mainRepoRoot = path.dirname(path.resolve(repoRoot, m[1], '../..'));
        empireDir = path.resolve(mainRepoRoot, '../G_Rise_Alora_Empire');
      }
    }
  }
  return { fs, path, srcRoot, repoRoot, empireDir };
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

describe('TL-01, TL-03.2, TL-03.3, TL-04 & TL-06 — Payroll SOP, Cut-Off Guards, Button Floor & Slip Polish', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('1. TL-01: provides Indonesian & English Payroll Activation SOP twins with T_cutoff = Go-Live Date and zero overhead discussion', async () => {
    const { fs, path, empireDir } = await resolvePaths();
    const idPath = path.join(empireDir, 'SOP_AKTIVASI_TARIF_PAYROLL.md');
    const enPath = path.join(empireDir, 'SOP_AKTIVASI_TARIF_PAYROLL_EN.md');
    expect(fs.existsSync(idPath)).toBe(true);
    expect(fs.existsSync(enPath)).toBe(true);

    const idDoc = fs.readFileSync(idPath, 'utf8');
    const enDoc = fs.readFileSync(enPath, 'utf8');
    expect(idDoc).toContain('[KEPUTUSAN FINAL G — T_cutoff = TANGGAL GO-LIVE SISTEM]');
    expect(enDoc).toContain('[G FINAL DECISION — T_cutoff = SYSTEM GO-LIVE DATE]');
    expect(enDoc).toContain('[KEPUTUSAN FINAL G — T_cutoff = TANGGAL GO-LIVE SISTEM]');

    for (const doc of [idDoc, enDoc]) {
      expect(doc).not.toContain('T_cutoff: ____-__-__');
      expect(doc).not.toMatch(/T_cutoff:\s*202\d-\d{2}-\d{2}/);
      for (const kw of ['Arsip Pra-Aktivasi (Dibayar Manual)', 'effectiveFromDate', 'Pak Salas', '20%', '10%', 'Reject (Tanggung Jawab Penjahit)']) {
        expect(doc).toContain(kw);
      }
      expect(doc).toMatch(/Cacat Jahit/);
      expect(doc).not.toMatch(/\boverhead\b|\blistrik\b|\bsewa\b|\belectricity\b|\brent\b/i);
    }
  });

  it('2. TL-03.3: skips recalculateUnpaidLedgerForModel on koordinator_produksi physical edits and protects effectiveFromDate + manual overrides', () => {
    const seedBase = createInitialAloraState();
    const seed = { ...seedBase, companySettings: { ...seedBase.companySettings, enablePayrollModule: true } };
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const melisa = seed.models.find((m) => m.closureType === 'button')!;
    const tailor = seed.workers.find((w) => w.workerType === 'penjahit_internal')!;
    const baseRow = seed.pieceRateLedger[0];

    const customLedger: PieceRateLedgerRow[] = [
      { ...baseRow, id: 'r-paid', modelId: melisa.id, workerId: tailor.id, roleCategory: 'sewing', qtyPcs: 10, titikKancing: 5, unitRateRp: melisa.sewingRateRp, adjustmentRp: 0, grossPayRp: 10 * melisa.sewingRateRp, status: 'paid', earnedAt: '2026-12-01T09:00:00+07:00' },
      { ...baseRow, id: 'r-before-cutoff', modelId: melisa.id, workerId: tailor.id, roleCategory: 'sewing', qtyPcs: 10, titikKancing: 5, unitRateRp: melisa.sewingRateRp, adjustmentRp: 0, grossPayRp: 10 * melisa.sewingRateRp, status: 'unpaid', earnedAt: '2026-12-07T16:30:00.000Z' },
      { ...baseRow, id: 'r-manual-flag', modelId: melisa.id, workerId: tailor.id, roleCategory: 'sewing', qtyPcs: 10, titikKancing: 5, unitRateRp: melisa.sewingRateRp, adjustmentRp: 0, grossPayRp: 10 * melisa.sewingRateRp, status: 'unpaid', earnedAt: '2026-12-07T18:00:00.000Z' },
      { ...baseRow, id: 'r-legacy-manual', modelId: melisa.id, workerId: tailor.id, roleCategory: 'sewing', qtyPcs: 10, titikKancing: 5, unitRateRp: 7_900, adjustmentRp: 0, grossPayRp: 79_000, status: 'unpaid', earnedAt: '2026-12-08T11:00:00+07:00' },
      { ...baseRow, id: 'r-eligible', modelId: melisa.id, workerId: tailor.id, roleCategory: 'sewing', qtyPcs: 10, titikKancing: 5, unitRateRp: melisa.sewingRateRp, adjustmentRp: 0, grossPayRp: 10 * melisa.sewingRateRp, status: 'unpaid', earnedAt: '2026-12-08T12:00:00+07:00' },
    ];
    let state: AloraDataset = { ...seed, pieceRateLedger: customLedger };

    const koordRes = applyAdminAndPayrollHelpers(state, koord, {
      kind: 'upsert_model',
      payload: {
        id: melisa.id, modelCode: melisa.modelCode, modelName: 'Melisa Revisi Kerah', category: melisa.category,
        closureType: 'button', titikKancing: 6, sewingRateRp: 0, cmtRateRp: 0, lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0, sellingPriceEstimateRp: 0,
      },
    });
    expect(koordRes.ok).toBe(true);
    expect(koordRes.data!.next.pieceRateLedger).toBe(state.pieceRateLedger);
    expect(koordRes.data!.next.pieceRateLedger.find((r) => r.id === 'r-legacy-manual')?.unitRateRp).toBe(7_900);
    state = koordRes.data!.next;

    const adj1 = applyAdminAndPayrollHelpers(state, finance, { kind: 'adjust_ledger', rowId: 'r-manual-flag', unitRateRp: 7_400, adjustmentRp: 0 });
    expect(adj1.ok).toBe(true);
    expect(adj1.data!.next.pieceRateLedger.find((r) => r.id === 'r-manual-flag')?.isManualRateOverride).toBe(true);

    const adj2 = applyAdminAndPayrollHelpers(adj1.data!.next, finance, { kind: 'adjust_ledger', rowId: 'r-manual-flag', unitRateRp: 7_400, adjustmentRp: 2_000, adjustmentNote: 'Bonus jahit' });
    expect(adj2.ok).toBe(true);
    expect(adj2.data!.next.pieceRateLedger.find((r) => r.id === 'r-manual-flag')?.isManualRateOverride).toBe(true);
    state = adj2.data!.next;

    const finUpsert = applyAdminAndPayrollHelpers(state, finance, {
      kind: 'upsert_model',
      payload: {
        id: melisa.id, modelCode: melisa.modelCode, modelName: 'Melisa Revisi Kerah', category: melisa.category,
        closureType: 'button', titikKancing: 6, sewingRateRp: 8_500, cmtRateRp: melisa.cmtRateRp,
        lubangRatePerTitikRp: melisa.lubangRatePerTitikRp, pasangRatePerTitikRp: melisa.pasangRatePerTitikRp,
        sellingPriceEstimateRp: melisa.sellingPriceEstimateRp, effectiveFromDate: '2026-12-08',
      },
    });
    expect(finUpsert.ok).toBe(true);
    const updatedRows = new Map(finUpsert.data!.next.pieceRateLedger.map((r) => [r.id, r]));
    expect(updatedRows.get('r-paid')?.unitRateRp).toBe(melisa.sewingRateRp);
    expect(updatedRows.get('r-before-cutoff')?.unitRateRp).toBe(melisa.sewingRateRp);
    expect(updatedRows.get('r-manual-flag')?.unitRateRp).toBe(7_400);
    expect(updatedRows.get('r-legacy-manual')?.unitRateRp).toBe(7_900);
    expect(updatedRows.get('r-eligible')?.unitRateRp).toBe(8_500);
    expect(updatedRows.get('r-eligible')?.grossPayRp).toBe(85_000);

    const editorHtml = renderToStaticMarkup(
      React.createElement(ModelTariffEditorPanel, {
        addingNew: false,
        draft: {
          id: melisa.id, modelCode: melisa.modelCode, modelName: melisa.modelName, category: melisa.category,
          closureType: 'button', titikKancing: 5, sewingRateRp: 8_500, cmtRateRp: 8_000,
          lubangRatePerTitikRp: 60, pasangRatePerTitikRp: 60, sellingPriceEstimateRp: 95_000, effectiveFromDate: '2026-12-08',
        },
        onChangeDraft: () => undefined, onSaveClick: () => undefined, onCancel: () => undefined,
      })
    );
    expect(editorHtml).toContain('Berlaku Mulai Tanggal (Opsional — Cut-Off Upah)');
    expect(editorHtml).toContain('Kosongkan untuk memperbarui semua baris belum dibayar');
    expect(editorHtml).toContain('type="date"');
  });

  it('3. TL-04: enforces titikKancing >= 1 floor on all button models in store and Finance Tariff Editor', () => {
    const seedBase = createInitialAloraState();
    const seed = { ...seedBase, companySettings: { ...seedBase.companySettings, enablePayrollModule: true } };
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;

    for (const actor of [finance, koord]) {
      for (const badPoints of [0, -1, 0.4, Number.NaN]) {
        const res = applyAdminAndPayrollHelpers(seed, actor, {
          kind: 'upsert_model',
          payload: {
            modelCode: 'MDL-BTN-BAD', modelName: 'Model Kancing Nol', category: 'Tunik',
            closureType: 'button', titikKancing: badPoints, sewingRateRp: 6_500, cmtRateRp: 8_000,
            lubangRatePerTitikRp: 60, pasangRatePerTitikRp: 60, sellingPriceEstimateRp: 95_000,
          },
        });
        expect(res.ok).toBe(false);
        expect(res.message).toBe('Model berkancing wajib memiliki minimal 1 titik kancing.');
      }
    }

    const zipperZero = applyAdminAndPayrollHelpers(seed, finance, {
      kind: 'upsert_model',
      payload: {
        modelCode: 'MDL-ZIP-OK', modelName: 'Gamis Resleting', category: 'Gamis',
        closureType: 'zipper', titikKancing: 0, sewingRateRp: 7_000, cmtRateRp: 8_500,
        lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0, sellingPriceEstimateRp: 105_000,
      },
    });
    expect(zipperZero.ok).toBe(true);
    expect(zipperZero.data!.model?.titikKancing).toBe(0);

    const btnEditorHtml = renderToStaticMarkup(
      React.createElement(ModelTariffEditorPanel, {
        addingNew: true,
        draft: {
          modelCode: 'MDL-BTN-1', modelName: 'Tunik Kancing', category: 'Tunik', closureType: 'button', titikKancing: 0,
          sewingRateRp: 6_500, cmtRateRp: 8_000, lubangRatePerTitikRp: 60, pasangRatePerTitikRp: 60, sellingPriceEstimateRp: 95_000,
        },
        onChangeDraft: () => undefined, onSaveClick: () => undefined, onCancel: () => undefined,
      })
    );
    expect(btnEditorHtml).toContain('aria-label="Titik Kancing per Baju"');
    expect(btnEditorHtml).toContain('value="1"');
  });

  it('4. TL-03.2 & TL-01: detects unitRateRp === 0 rows with explicit lock warning dialog while keeping pre-activation archive confirmable', () => {
    const seedBase = createInitialAloraState();
    const seed = { ...seedBase, companySettings: { ...seedBase.companySettings, enablePayrollModule: true } };
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const melisa = seed.models[0];
    const zeroRow: PieceRateLedgerRow = {
      ...seed.pieceRateLedger[0], id: 'prl-zero-trial', modelId: melisa.id,
      unitRateRp: 0, adjustmentRp: 0, grossPayRp: 0, status: 'unpaid', earnedAt: '2026-12-02T10:00:00+07:00',
    };
    const trialState: AloraDataset = { ...seed, pieceRateLedger: [zeroRow] };
    const unpaidSummary = buildPayrollRangeSummary({
      ledger: trialState.pieceRateLedger, workers: trialState.workers, fromDate: '2026-12-01', toDate: '2026-12-05',
    });

    const inspection = inspectZeroRatePayrollRows(unpaidSummary, trialState.models);
    expect(inspection.hasZeroRateRows).toBe(true);
    expect(inspection.zeroRateRowCount).toBe(1);
    expect(inspection.affectedModels[0]?.modelCode).toBe(melisa.modelCode);
    expect(inspection.affectedWorkers).toHaveLength(1);

    const renderWarn = (initialAcknowledged: boolean) =>
      renderToStaticMarkup(
        React.createElement(PayrollZeroRateLockDialog, {
          open: true, fromDate: '2026-12-01', toDate: '2026-12-05', unpaidSummary, inspection,
          runNotes: 'Arsip Pra-Aktivasi (Dibayar Manual)', currentUser: finance, initialAcknowledged,
          onFillArchiveNote: () => undefined, onConfirm: () => undefined, onCancel: () => undefined,
        })
      );
    const unackedHtml = renderWarn(false);
    expect(unackedHtml).toContain('Peringatan: Ada Catatan Upah Bertarif Rp 0!');
    expect(unackedHtml).toContain(melisa.modelCode);
    expect(unackedHtml).toContain('Arsip Pra-Aktivasi (Dibayar Manual)');
    expect(unackedHtml).toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*?Tetap Kunci Lunas/);
    expect(renderWarn(true)).not.toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*?Tetap Kunci Lunas/);

    const archiveCommit = applyAdminAndPayrollHelpers(trialState, finance, {
      kind: 'commit_payroll', fromDate: '2026-12-01', toDate: '2026-12-05', notes: 'Arsip Pra-Aktivasi (Dibayar Manual)',
    });
    expect(archiveCommit.ok).toBe(true);
    const afterRealTariff = recalculateUnpaidLedgerForModel({
      ledger: archiveCommit.data!.next.pieceRateLedger, model: { ...melisa, sewingRateRp: 9_000 }, workers: trialState.workers,
    });
    expect(afterRealTariff[0].status).toBe('paid');
    expect(afterRealTariff[0].grossPayRp).toBe(0);

    const val = calculateFactoryValuation({
      models: trialState.models, motifs: trialState.fabricMotifs, rolls: trialState.fabricRolls,
      spks: trialState.spks, spkMotifs: trialState.spkMotifs, qcInspections: trialState.qcInspections,
      fgBatches: trialState.fgBatches, outboundLogs: trialState.outboundLogs, customerReturns: trialState.customerReturns,
      inventoryItems: trialState.inventoryItems, inventoryTransactions: trialState.inventoryTransactions,
      pieceRateLedger: afterRealTariff, wasteLogs: trialState.wasteLogs,
    });
    expect(Math.abs(val.conservationDriftExactRp)).toBe(0);
  });

  it('5. TL-06.3: preserves 7 Hari preset across ledger/payrollRun updates and enforces canActorManagePayroll consistently', () => {
    expect(syncPayrollDateRangeOnLedgerChange({
      pieceRateLedgerCount: 15, dateRangeCustomized: true, currentFromDate: '2026-12-01', currentToDate: '2026-12-07',
      initialDates: { from: '2026-11-18', to: '2026-12-07' },
    })).toEqual({ fromDate: '2026-12-01', toDate: '2026-12-07', resetCustomized: false });

    expect(syncPayrollDateRangeOnLedgerChange({
      pieceRateLedgerCount: 5, dateRangeCustomized: false, currentFromDate: '2026-12-05', currentToDate: '2026-12-06',
      initialDates: { from: '2026-12-02', to: '2026-12-07' },
    })).toEqual({ fromDate: '2026-12-02', toDate: '2026-12-07', resetCustomized: false });

    expect(syncPayrollDateRangeOnLedgerChange({
      pieceRateLedgerCount: 0, dateRangeCustomized: true, currentFromDate: '2026-12-01', currentToDate: '2026-12-07',
      initialDates: { from: '2026-12-07', to: '2026-12-07' },
    })).toEqual({ fromDate: '2026-12-07', toDate: '2026-12-07', resetCustomized: true });

    const seedBase = createInitialAloraState();
    const seed = { ...seedBase, companySettings: { ...seedBase.companySettings, enablePayrollModule: true } };
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const delegatedKoord: UserProfile = { ...koord, extraCapabilities: ['admin_finance'], isActive: true };
    expect(canActorManagePayroll(delegatedKoord)).toBe(true);
    const delegatedHtml = renderWithStoreUser(
      { ...seed, users: seed.users.map((u) => (u.id === koord.id ? delegatedKoord : u)) },
      delegatedKoord,
      React.createElement(PayrollBoronganPage)
    );
    expect(delegatedHtml).toContain('Rekap Upah Penjahit, CMT &amp; Operator Kancing');
    expect(delegatedHtml).not.toContain('Khusus Owner &amp; Admin Finance');

    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const inactiveFinance: UserProfile = { ...finance, isActive: false };
    expect(canActorManagePayroll(inactiveFinance)).toBe(false);
    const blockedHtml = renderWithStoreUser(
      { ...seed, users: seed.users.map((u) => (u.id === finance.id ? inactiveFinance : u)) },
      inactiveFinance,
      React.createElement(PayrollBoronganPage)
    );
    expect(blockedHtml).toContain('Khusus Owner &amp; Admin Finance');
  });

  it('6. TL-06.1 & TL-06.2: prints adjustmentRp + clamped deduction reconciliation, separates paid preview rows, and eliminates hardcoded signatories', async () => {
    const { fs, path, srcRoot } = await resolvePaths();
    const printModalSrc = fs.readFileSync(path.join(srcRoot, 'features/payroll-borongan/PayrollPrintModal.tsx'), 'utf8');
    expect(printModalSrc).not.toContain('Pak Amin');
    expect(printModalSrc).not.toContain('Pak Salas');

    const seedBase = createInitialAloraState();
    const seed = { ...seedBase, companySettings: { ...seedBase.companySettings, enablePayrollModule: true } };
    const [wBonus, wClamped] = [seed.workers[0], seed.workers[1]];
    const base = seed.pieceRateLedger[0];
    const mixedLedger: PieceRateLedgerRow[] = [
      { ...base, id: 'p-bonus', workerId: wBonus.id, roleCategory: 'sewing', qtyPcs: 10, titikKancing: 0, unitRateRp: 6_000, adjustmentRp: 5_000, adjustmentNote: 'Bonus jahit rapi', grossPayRp: 65_000, status: 'unpaid', earnedAt: '2026-12-05T10:00:00+07:00' },
      { ...base, id: 'p-clamp', workerId: wClamped.id, roleCategory: 'sewing', qtyPcs: 10, titikKancing: 0, unitRateRp: 6_000, adjustmentRp: -80_000, adjustmentNote: 'Potongan kasbon', grossPayRp: 0, status: 'unpaid', earnedAt: '2026-12-05T11:00:00+07:00' },
      { ...base, id: 'p-paid-old', workerId: wBonus.id, roleCategory: 'sewing', qtyPcs: 15, titikKancing: 0, unitRateRp: 6_000, adjustmentRp: 0, grossPayRp: 90_000, status: 'paid', earnedAt: '2026-12-02T10:00:00+07:00' },
    ];
    expect(computeEffectiveRowAdjustmentRp(mixedLedger[1])).toBe(-60_000);

    const previewSummary = buildPayrollRangeSummary({
      ledger: mixedLedger, workers: seed.workers, fromDate: '2026-12-01', toDate: '2026-12-07', includePaid: true,
    });
    const clampedWorker = previewSummary.tailors.find((t) => t.workerId === wClamped.id)!;
    expect(clampedWorker.basePayRp + resolveWorkerEffectiveAdjustmentRp(clampedWorker)).toBe(clampedWorker.netPayRp);

    const customFinance: UserProfile = { ...seed.users.find((u) => u.role === 'admin_finance')!, fullName: 'Bu Sari Finance' };
    const customKoord: UserProfile = { ...seed.users.find((u) => u.role === 'koordinator_produksi')!, fullName: 'Kang Dadan' };
    const customOwner: UserProfile = { ...seed.users.find((u) => u.role === 'owner')!, fullName: 'Bapak Hendarto' };

    const previewHtml = renderWithStoreUser(
      seed, customFinance,
      React.createElement(PayrollPrintModal, {
        open: true, mode: 'preview', documentCode: 'REKAP-20261207', subtitle: 'Pratinjau Termasuk Lunas',
        summary: previewSummary, companySettings: seed.companySettings, spks: seed.spks, models: seed.models,
        currentUser: customFinance, users: [customFinance, customKoord, customOwner], onClose: () => undefined,
      })
    );
    expect(previewHtml).toContain('+ Koreksi: Bonus jahit rapi');
    expect(previewHtml).toContain('- Potongan: Potongan kasbon');
    expect(previewHtml).toContain('Sudah Lunas');
    expect(previewHtml).toContain('Total Tagihan Baru Periode Ini (Belum Lunas)');
    expect(previewHtml).toContain(formatRp(65_000));
    expect(previewHtml).toContain('Arsip Baris Sudah Lunas di Rentang Ini (Tidak Ditagihkan Ulang)');
    expect(previewHtml).toContain(formatRp(90_000));
    expect(previewHtml).toContain('Bu Sari Finance');
    expect(previewHtml).toContain('Kang Dadan');
    expect(previewHtml).toContain('Bapak Hendarto');
    expect(previewHtml).not.toContain('Pak Amin');
    expect(previewHtml).not.toContain('Pak Salas');

    const historicalHtml = renderWithStoreUser(
      seed, customFinance,
      React.createElement(PayrollPrintModal, {
        open: true, mode: 'historical_run', documentCode: 'PAY-20261207-001', subtitle: 'Status: LUNAS',
        summary: previewSummary, companySettings: seed.companySettings, spks: seed.spks, models: seed.models,
        currentUser: null, users: [], onClose: () => undefined,
      })
    );
    expect(historicalHtml).toContain('GRAND TOTAL PEMBAYARAN BORONGAN PERIODE INI');
    expect(historicalHtml).toContain(formatRp(155_000));
    expect(historicalHtml).not.toContain('Total Tagihan Baru Periode Ini (Belum Lunas)');
    expect(historicalHtml).toContain('( ................................. )');
  });
});
