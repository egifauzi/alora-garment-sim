import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AloraSelect } from '../../components/shared/AloraSelect';
import {
  FeedbackBanner,
  resolveFeedbackAutoHideMs,
  scheduleFeedbackAutoDismiss,
} from '../../components/shared/FeedbackBanner';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { AppShell } from '../../features/auth/AppShell';
import { DevFloatingPanel } from '../../features/auth/DevFloatingPanel';
import { TopNavHeader } from '../../features/auth/TopNavHeader';
import { AuditActivityPanel } from '../../features/dashboard/AuditActivityPanel';
import { FabricScanInPanel } from '../../features/gudang-kain/FabricScanInPanel';
import { FabricSpkMotifList } from '../../features/gudang-kain/FabricSpkMotifList';
import { PayrollBoronganPage } from '../../features/payroll-borongan/PayrollBoronganPage';
import { PayrollPrintModal } from '../../features/payroll-borongan/PayrollPrintModal';
import { isTailorFaultGradeBRow } from '../../features/payroll-borongan/WorkerMobileLedgerCards';
import {
  DEFAULT_RETURN_TO_RACK_NOTE,
  GelarBatchRollCard,
  createGelarDraftEntry,
  validateGelarEntries,
} from '../../features/produksi-wip/GelarBatchRollCard';
import { ModelCatalogPanel } from '../../features/spk-koordinator/ModelCatalogPanel';
import { SpkMonitoringTable } from '../../features/spk-koordinator/SpkMonitoringTable';
import { SpkMotifTargetRowControl } from '../../features/spk-koordinator/SpkMotifTargetRowControl';
import { buildSpkMonitoringRows } from '../../features/spk-koordinator/spkMetricsHelper';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { UserRole } from '../../types';
import { formatRp, getEffectiveAllowedTabs } from '../../utils/formatters';
import { buildPayrollRangeSummary } from '../payrollEngine';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

function renderWithSession(
  dataset: AloraDataset,
  role: UserRole,
  devMode: boolean,
  preset: 'ringkas' | 'kaya',
  el: React.ReactElement
): string {
  const user = dataset.users.find((u) => u.role === role)!;
  const mem = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
    ['alora_garment_preset_v1', preset],
  ]);
  if (devMode) mem.set('alora_garment_dev_v1', '1');
  const fakeStorage = {
    get length() { return mem.size; },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => mem.clear(),
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage, sessionStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, el));
}

describe('Post-GELAR 11-Item QA Polish & Seed Highlight Follow-Up', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('Temuan 1: auto-dismisses BOTH ok:true (4500ms) and ok:false (5500ms) toasts via stable callback ref while keeping bottom-center z-40 classes', () => {
    vi.useFakeTimers();
    expect(resolveFeedbackAutoHideMs(true)).toBe(4500);
    expect(resolveFeedbackAutoHideMs(false)).toBe(5500);
    expect(resolveFeedbackAutoHideMs(false, 2200)).toBe(2200);

    let dismissedOk = 0;
    let currentOkCb = () => { dismissedOk += 1; };
    scheduleFeedbackAutoDismiss({
      feedback: { ok: true, text: 'Berhasil disimpan' },
      displayText: 'Berhasil disimpan',
      effectiveAutoHideMs: resolveFeedbackAutoHideMs(true),
      getOnDismiss: () => currentOkCb,
    });
    // Swap callback reference mid-flight (simulating inline parent re-render) without resetting timer
    let latestRefCalled = 0;
    currentOkCb = () => { latestRefCalled += 1; };
    vi.advanceTimersByTime(4499);
    expect(latestRefCalled).toBe(0);
    vi.advanceTimersByTime(1);
    expect([dismissedOk, latestRefCalled]).toEqual([0, 1]);

    let dismissedErr = 0;
    scheduleFeedbackAutoDismiss({
      feedback: { ok: false, text: 'Gagal validasi input' },
      displayText: 'Gagal validasi input',
      effectiveAutoHideMs: resolveFeedbackAutoHideMs(false),
      getOnDismiss: () => () => { dismissedErr += 1; },
    });
    vi.advanceTimersByTime(5499);
    expect(dismissedErr).toBe(0);
    vi.advanceTimersByTime(1);
    expect(dismissedErr).toBe(1);

    expect(
      scheduleFeedbackAutoDismiss({
        feedback: { ok: true, text: 'Permanen' },
        displayText: 'Permanen',
        effectiveAutoHideMs: 0,
        getOnDismiss: () => () => undefined,
      })
    ).toBeUndefined();

    const htmlErr = renderToStaticMarkup(
      React.createElement(FeedbackBanner, { feedback: { ok: false, text: 'Galat uji' }, onDismiss: () => undefined })
    );
    for (const cls of ['bottom-[4.25rem]', 'md:bottom-5', 'left-1/2', '-translate-x-1/2', 'z-40']) {
      expect(htmlErr).toContain(cls);
    }
    expect(htmlErr).not.toContain('top-4');
  });

  it('Temuan 2 & 3: wraps desktop TopNavHeader tabs cleanly (xl:flex chips) and renders full unclipped FabricScanInPanel radio labels', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const navHtml = renderToStaticMarkup(
      React.createElement(TopNavHeader, {
        currentUser: owner,
        companySettings: seed.companySettings,
        activeTab: 'dashboard',
        minStockAlerts: seed.inventoryItems.length > 0 ? [] : [],
        onSelectTab: () => undefined,
        onOpenQuickQr: () => undefined,
        onLogout: () => undefined,
      })
    );
    expect(navHtml).toContain('flex-nowrap items-center gap-1.5 overflow-x-auto');
    expect(navHtml).toContain('hidden shrink-0 items-center gap-1.5 xl:flex');
    expect(navHtml).not.toContain('hidden shrink-0 items-center gap-1.5 lg:flex');
    expect(navHtml).not.toContain('font-editorial');

    const motifMap = new Map(seed.fabricMotifs.map((m) => [m.id, m]));
    const scanInHtml = renderToStaticMarkup(
      React.createElement(FabricScanInPanel, {
        canWrite: true,
        rackTarget: 'RAK-A1',
        rackInputRef: { current: null },
        pendingScanInRolls: seed.fabricRolls.slice(0, 1),
        returnFromGelarRolls: seed.fabricRolls.slice(1, 2),
        entryType: 'return_from_gelar',
        motifMap,
        onChangeEntryType: () => undefined,
        onChangeReceivingLocation: () => undefined,
        onChangeRackTarget: () => undefined,
        onOpenScanIn: () => undefined,
      })
    );
    expect(scanInHtml).toContain('grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2');
    expect(scanInHtml).toContain('Pengembalian dari meja gelar (motif lain satu SPK cacat)');
    expect(scanInHtml).toContain('1 Roll menunggu kembali');
    const radioMatch = scanInHtml.match(/role="radiogroup"[\s\S]*?<\/div><div class="space-y-2\.5">/);
    expect(radioMatch?.[0] ?? '').not.toContain('truncate');
  });

  it('Temuan 4, 5 & 6: eliminates truncation on SPK motif/model labels, PayrollPrintModal slip rows, and AloraSelect option sublabels', () => {
    const kaya = createRichDemoAloraState();
    const longMotifName = 'Rayon Jacquard Floral Botanical Terracotta Ekstra Panjang';
    const longModelName = 'Gamis Safira Brokat Kancing Mutiara Eksklusif Panjang';
    const customKaya: AloraDataset = {
      ...kaya,
      models: kaya.models.map((m, i) => (i === 0 ? { ...m, modelName: longModelName } : m)),
      fabricMotifs: kaya.fabricMotifs.map((m, i) => (i === 0 ? { ...m, motifName: longMotifName } : m)),
    };

    const spkTableHtml = renderToStaticMarkup(
      React.createElement(SpkMonitoringTable, {
        spks: customKaya.spks.slice(0, 1),
        spkMotifs: customKaya.spkMotifs,
        models: customKaya.models,
        fabricMotifs: customKaya.fabricMotifs,
        fabricRolls: customKaya.fabricRolls,
        sewingAssignments: customKaya.sewingAssignments,
        buttoningAssignments: customKaya.buttoningAssignments,
        qcInspections: customKaya.qcInspections,
        steamEntries: customKaya.steamEntries,
        fgBatches: customKaya.fgBatches,
      })
    );
    expect(spkTableHtml).toContain(longMotifName);
    expect(spkTableHtml).toContain('break-words leading-snug font-medium text-[#14171A]');
    expect(spkTableHtml).toContain('min-w-0 break-words leading-snug font-semibold text-[#14171A]');

    const aggRows = buildSpkMonitoringRows({
      spks: customKaya.spks.slice(0, 1),
      spkMotifs: customKaya.spkMotifs,
      models: customKaya.models,
      fabricMotifs: customKaya.fabricMotifs,
      fabricRolls: customKaya.fabricRolls,
      sewingAssignments: customKaya.sewingAssignments,
      buttoningAssignments: customKaya.buttoningAssignments,
      qcInspections: customKaya.qcInspections,
      steamEntries: customKaya.steamEntries,
      fgBatches: customKaya.fgBatches,
    });
    const rowCtrlHtml = renderToStaticMarkup(
      React.createElement(SpkMotifTargetRowControl, {
        spkId: customKaya.spks[0].id,
        motif: aggRows[0].motifs[0],
        lock: { canEditTarget: true, canRemove: true, currentlyIssuedRolls: 0, minTargetRolls: 1 },
        canRemoveAction: true,
        onRequestRemove: () => undefined,
      })
    );
    expect(rowCtrlHtml).toContain('break-words leading-snug font-semibold text-[#14171A]');
    expect(rowCtrlHtml).not.toContain('truncate');

    const motifMap = new Map(customKaya.fabricMotifs.map((m) => [m.id, m]));
    const spkMotifListHtml = renderToStaticMarkup(
      React.createElement(FabricSpkMotifList, {
        selectedSpk: customKaya.spks[0],
        selectedModel: customKaya.models[0],
        selectedSpkMotifRows: customKaya.spkMotifs.filter((sm) => sm.spkId === customKaya.spks[0].id),
        fabricRolls: customKaya.fabricRolls,
        motifMap,
      })
    );
    expect(spkMotifListHtml).toContain(longModelName);
    expect(spkMotifListHtml).not.toContain('truncate');

    const catalogHtml = renderToStaticMarkup(
      React.createElement(ModelCatalogPanel, {
        canWrite: true,
        currentUser: customKaya.users.find((u) => u.role === 'koordinator_produksi')!,
        models: [customKaya.models[0]],
        onAddNew: () => undefined,
        onEditModel: () => undefined,
      })
    );
    expect(catalogHtml).toContain('break-words leading-snug text-xs font-semibold text-[#14171A]');

    const summary = buildPayrollRangeSummary({
      ledger: kaya.pieceRateLedger,
      workers: kaya.workers,
      fromDate: '2026-11-16',
      toDate: '2026-12-06',
      includePaid: true,
    });
    const printSlipHtml = renderWithSession(
      kaya,
      'admin_finance',
      false,
      'kaya',
      React.createElement(PayrollPrintModal, {
        open: true,
        mode: 'preview',
        documentCode: 'REKAP-SLIP',
        subtitle: 'Uji Slip Borongan',
        summary,
        companySettings: kaya.companySettings,
        spks: kaya.spks,
        models: kaya.models,
        currentUser: kaya.users.find((u) => u.role === 'admin_finance')!,
        users: kaya.users,
        onClose: () => undefined,
      })
    );
    expect(printSlipHtml).toContain('grid grid-cols-1 gap-3 md:grid-cols-2 print:grid-cols-2');
    expect(printSlipHtml).toContain('min-w-0 flex-1 break-words pr-1 leading-snug');
    expect(printSlipHtml).not.toContain('truncate pr-2');

    Object.defineProperty(globalThis, 'window', { value: undefined, configurable: true, writable: true });
    const selectHtml = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: 'opt-1',
        defaultOpen: true,
        onChange: () => undefined,
        options: [{ value: 'opt-1', label: 'Roll Utama', sublabel: 'Subjudul panjang informasi rak dan motif tanpa terpotong elipsis' }],
      })
    );
    expect(selectHtml).toContain('mt-0.5 whitespace-normal break-words text-xs font-normal leading-snug text-alora-muted');
  });

  it('Temuan 7, 8, 9 & 10: docks closed DEV bar in normal flow (no pb-24), removes pre-filled belang, and keeps Koordinator RBAC untouched', () => {
    const seed = createInitialAloraState();
    const closedDevHtml = renderWithSession(seed, 'owner', true, 'ringkas', React.createElement(DevFloatingPanel));
    expect(closedDevHtml).toContain('Mode Simulasi DEV • Aktif: Owner');
    expect(closedDevHtml).toContain('aria-label="Buka Panel Kendali DEV"');
    expect(closedDevHtml).toContain('mt-auto w-full border-t border-alora-border bg-alora-linen');
    expect(closedDevHtml).not.toContain('fixed bottom-3');

    const openDevHtml = renderWithSession(seed, 'owner', true, 'ringkas', React.createElement(DevFloatingPanel, { defaultOpen: true }));
    expect(openDevHtml).toContain('alora-scrim-frost');
    expect(openDevHtml).toContain('Panel Kendali DEV');
    expect(openDevHtml).toContain('Dataset Demo Kaya');

    const shellHtml = renderWithSession(seed, 'owner', true, 'ringkas', React.createElement(AppShell, null, React.createElement('div', null, 'Konten')));
    expect(shellHtml).toContain('pb-4 sm:pb-6');
    expect(shellHtml).not.toContain('pb-24');

    const roll = seed.fabricRolls[0];
    const defectDraft = createGelarDraftEntry(roll, 'defective_return_supplier');
    expect(defectDraft.reason).toBe('');
    expect(createGelarDraftEntry(roll, 'return_to_rack').reason).toBe(DEFAULT_RETURN_TO_RACK_NOTE);

    const rollMap = new Map([[roll.id, roll]]);
    expect(validateGelarEntries([defectDraft], rollMap, new Map())).toBe(
      `Pilih template atau isi catatan singkat cacat untuk roll ${roll.qrCode}.`
    );
    expect(validateGelarEntries([{ ...defectDraft, reason: 'warna pudar' }], rollMap, new Map())).toBeNull();

    const cardHtml = renderToStaticMarkup(
      React.createElement(GelarBatchRollCard, {
        roll,
        motif: seed.fabricMotifs[0],
        entry: defectDraft,
        redirectOptions: [],
        onChange: () => undefined,
        onRemove: () => undefined,
      })
    );
    expect(cardHtml).toContain('value=""');

    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    expect(formatRp(250_000, koord)).toBe('—');
    const redactedAuditHtml = renderToStaticMarkup(
      React.createElement(AuditActivityPanel, {
        showFinancials: false,
        auditLogs: [{
          id: 'aud-1', actorName: 'Dedi Kurniawan', actorRole: 'admin_gudang',
          actionCode: 'GRN_FABRIC_ROLLS', entityType: 'fabric_roll', entityId: 'r-1',
          summary: 'Terima roll kain: Rp 250.000', createdAt: '2026-12-07T09:00:00+07:00',
        }],
      })
    );
    expect(redactedAuditHtml).toContain('[Nominal Disembunyikan]');
    expect(redactedAuditHtml).not.toMatch(/Rp\s?\d/);
    expect(getEffectiveAllowedTabs(koord, true)).not.toContain('payroll_borongan');
    const koordPayrollHtml = renderWithSession(seed, 'koordinator_produksi', false, 'ringkas', React.createElement(PayrollBoronganPage));
    expect(koordPayrollHtml).toContain('Khusus Owner &amp; Admin Finance');
  });

  it('Temuan 11 & Baseline Invariance: seeds tailor-fault Grade B highlight on prl-k16 in Demo Kaya while preserving exact Ringkas & Kaya baselines', () => {
    const ringkas = createInitialAloraState();
    const repRingkas = calculateFactoryValuation({
      models: ringkas.models, motifs: ringkas.fabricMotifs, rolls: ringkas.fabricRolls,
      suratJalanReturs: ringkas.suratJalanReturs, spks: ringkas.spks, spkMotifs: ringkas.spkMotifs,
      qcInspections: ringkas.qcInspections, fgBatches: ringkas.fgBatches, outboundLogs: ringkas.outboundLogs,
      customerReturns: ringkas.customerReturns, inventoryItems: ringkas.inventoryItems,
      inventoryTransactions: ringkas.inventoryTransactions, pieceRateLedger: ringkas.pieceRateLedger,
      wasteLogs: ringkas.wasteLogs,
    });
    expect(getReconciledAssetDisplayBuckets(repRingkas).totalFactoryAssetRp).toBe(18_074_200);
    expect(ringkas.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(150);
    expect(repRingkas.conservationDriftExactRp).toBe(0);

    const kaya = createRichDemoAloraState();
    const qcK05 = kaya.qcInspections.find((q) => q.id === 'qc-k05')!;
    const prlK16 = kaya.pieceRateLedger.find((r) => r.id === 'prl-k16')!;
    expect(qcK05.gradeBReason).toBe('kesalahan_penjahit');
    expect(qcK05.gradeBReasonNote).toBe('Kelim bawah miring perlu penyesuaian upah');
    expect(prlK16.gradeBReason).toBe('kesalahan_penjahit');
    expect(prlK16.needsTailorFaultAdjustment).toBe(true);
    expect(isTailorFaultGradeBRow(prlK16)).toBe(true);

    const repKaya = calculateFactoryValuation({
      models: kaya.models, motifs: kaya.fabricMotifs, rolls: kaya.fabricRolls,
      suratJalanReturs: kaya.suratJalanReturs, spks: kaya.spks, spkMotifs: kaya.spkMotifs,
      qcInspections: kaya.qcInspections, fgBatches: kaya.fgBatches, outboundLogs: kaya.outboundLogs,
      customerReturns: kaya.customerReturns, inventoryItems: kaya.inventoryItems,
      inventoryTransactions: kaya.inventoryTransactions, pieceRateLedger: kaya.pieceRateLedger,
      wasteLogs: kaya.wasteLogs,
    });
    expect(getReconciledAssetDisplayBuckets(repKaya).totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
    expect(kaya.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(RICH_DEMO_TOTAL_CUT_PCS);
    expect(repKaya.conservationDriftExactRp).toBe(0);

    const kayaPayroll = { ...kaya, companySettings: { ...kaya.companySettings, enablePayrollModule: true } };
    const payrollHtml = renderWithSession(kayaPayroll, 'admin_finance', false, 'kaya', React.createElement(PayrollBoronganPage));
    expect(payrollHtml).toContain('Perlu penyesuaian — kesalahan penjahit');
    expect(payrollHtml).toContain('Kelim bawah miring perlu penyesuaian upah');
  });
});
