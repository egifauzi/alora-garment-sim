import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AloraStoreLiveValue } from '../../store/useAloraStore';

let mockStore: AloraStoreLiveValue | null = null;
vi.mock('../../store/useAloraStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../store/useAloraStore')>();
  return {
    ...actual,
    useAloraStore: () => { if (!mockStore) throw new Error('mockStore unset'); return mockStore; },
    useOptionalAloraStore: () => mockStore,
  };
});

import { ConfirmDialog, ScannerModal } from '../../components/shared';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { DevDatasetResetDialog } from '../../features/auth/DevDatasetResetDialog';
import { GlobalQrQuickModal } from '../../features/auth/GlobalQrQuickModal';
import { LoginPage } from '../../features/auth/LoginPage';
import { PengaturanPage } from '../../features/auth/PengaturanPage';
import { FgStockScanInTab } from '../../features/gudang-jadi/FgStockScanInTab';
import { FabricReturTab } from '../../features/gudang-kain/FabricReturTab';
import { FabricScanInPanel } from '../../features/gudang-kain/FabricScanInPanel';
import { PayrollCommitConfirmModal, PayrollZeroRateLockDialog } from '../../features/payroll-borongan/PayrollZeroRateLockDialog';
import type { ZeroRatePayrollInspection } from '../../features/payroll-borongan/payrollPageHelpers';
import { SpkMotifDropButton } from '../../features/spk-koordinator/SpkMotifDropButton';
import { SpkMotifTargetRowControl } from '../../features/spk-koordinator/SpkMotifTargetRowControl';
import type { MotifMetrics } from '../../features/spk-koordinator/spkMetricsHelper';
import type { AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import type { CloudResetActionResult } from '../../services/demoLedgerTypes';
import type { AloraDataset } from '../../store/storeTypes';
import {
  DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID, type ActionResult, type FabricRoll,
  type FinishedGoodsBatch, type PayrollRangeSummary, type SpkMotifItem, type SuratJalanRetur,
  type UserProfile, type UserRole, type WarehouseTransferRecord,
} from '../../types';
import { getScanAudioDiagnostics } from '../../utils/scanAudio';
import {
  findButton, findNodes, fireChange, fireClick, fireSubmit, getTreeText,
  makeMemoryWindow, mountReactTree, setMockWindow, type RenderedNode,
} from './reactTestHost';

const el = React.createElement;
const noop = () => undefined;
const okRes = () => ({ ok: true as const, message: 'OK' });
const origDoc = (globalThis as { document?: unknown }).document;
const openDialogs = (r: RenderedNode) => findNodes(r, (n) => n.type === ConfirmDialog && n.props.open === true);
const byId = (r: RenderedNode, id: string) => findNodes(r, (n) => n.type === 'input' && n.props.id === id)[0];
const byTestId = (r: RenderedNode, id: string) => findNodes(r, (n) => n.type === 'button' && n.props['data-testid'] === id)[0];
const firstForm = (r: RenderedNode) => findNodes(r, (n) => n.type === 'form')[0];
const firstScanner = (r: RenderedNode) => findNodes(r, (n) => n.type === ScannerModal)[0];
const flush = async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); };

interface FakeEl {
  tagName: string; disabled: boolean; isConnected: boolean; tabIndex: number;
  hasAttribute: (n: string) => boolean; getAttribute: (n: string) => string | null;
  closest: () => null; contains: (t: unknown) => boolean; querySelectorAll: () => FakeEl[]; focus: () => void;
}

function makeGate(): { afterServerConfirm: AfterServerConfirmFn; confirm: () => void; reject: (m: string) => void } {
  const q: Array<{ c: () => void; r?: (m: string) => void }> = [];
  return { afterServerConfirm: (c, r) => { q.push({ c, r }); }, confirm: () => { q.pop()!.c(); }, reject: (m) => { q.pop()!.r?.(m); } };
}

function makeFakeEl(tagName: string, docState: { activeElement: unknown }, kids: FakeEl[] = []): FakeEl {
  const node: FakeEl = {
    tagName, disabled: false, isConnected: true, tabIndex: -1,
    hasAttribute: (n) => n === 'disabled' && node.disabled,
    getAttribute: (n) => (n === 'tabindex' ? String(node.tabIndex) : null),
    closest: () => null,
    contains: (t) => t === node || kids.some((c) => c === t || c.contains(t)),
    querySelectorAll: () => kids.filter((c) => c.isConnected && !c.disabled),
    focus: () => { docState.activeElement = node; },
  };
  return node;
}

function installDom() {
  const docState: { activeElement: unknown } = { activeElement: null };
  setMockWindow({ ...makeMemoryWindow({}), addEventListener: noop, removeEventListener: noop, getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      get activeElement() { return docState.activeElement; },
      documentElement: { dataset: {} as Record<string, string> },
      getElementById: () => ({ textContent: '', remove: noop }),
    },
  });
  return docState;
}

function makeStore(ds: AloraDataset, role: UserRole, overrides: Partial<AloraStoreLiveValue> = {}): AloraStoreLiveValue {
  const user: UserProfile = { ...ds.users.find((u) => u.role === role)!, extraCapabilities: [], assignedWarehouseIds: [DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID] };
  return {
    ...ds, currentUser: user, isCloudLedgerActive: true, isSupabaseAuthMode: false, authNotice: null,
    dismissAuthNotice: noop, navigateToTab: noop, updateCompanySettings: okRes, upsertWarehouseSite: okRes,
    updateUserRoleCapabilities: okRes, createUserAccount: okRes, updateUserIdentity: okRes, resetUserPin: okRes,
    createSuratJalanRetur: okRes, updateSuratJalanReturStatus: okRes, receiveWarehouseTransfer: okRes,
    scanInFgBatchOrUnits: okRes, loginWithCredentials: okRes, loginWithSupabaseCredentials: async () => okRes(),
    ...overrides,
  } as unknown as AloraStoreLiveValue;
}

afterEach(() => {
  mockStore = null;
  setMockWindow(undefined);
  Object.defineProperty(globalThis, 'document', { configurable: true, value: origDoc });
  vi.restoreAllMocks();
});

describe('R30 — A-16 Slow-Latency Dialog Latching & A-50 UI/Scan/Ref Guards', () => {
  it('1. SpkMotifTargetRowControl keeps SpkMotifDropButton mounted on optimistic droppedAt, latches details, keeps reason & error', () => {
    const seed = createInitialAloraState();
    const spk = { ...seed.spks[0], id: 'spk-drop', status: 'cutting' as const };
    const [m1, m2] = [seed.fabricMotifs[0], seed.fabricMotifs[1] ?? seed.fabricMotifs[0]];
    const sm1: SpkMotifItem = { ...seed.spkMotifs[0], id: 'sm-drop-1', spkId: spk.id, motifId: m1.id, targetRolls: 2, sizeCutBreakdown: { S: 0, M: 0, L: 0, XL: 0, ALL: 0 }, totalCutPcs: 0, droppedAt: undefined };
    const sm2: SpkMotifItem = { ...sm1, id: 'sm-drop-2', motifId: m2.id, targetRolls: 1 };
    const roll: FabricRoll = { ...seed.fabricRolls[0], id: 'r-drop-1', motifId: m1.id, spkId: spk.id, status: 'karantina_retur', yardInitial: 100, yardUsedInSpk: 0, yardReturned: 100, everIssuedSpkIds: [spk.id] };
    const baseDs: AloraDataset = { ...seed, spks: [spk], spkMotifs: [sm1, sm2], fabricRolls: [roll], sewingAssignments: [], buttoningAssignments: [], qcInspections: [], qcInProcessLogs: [], steamEntries: [], fgBatches: [], outboundLogs: [], customerReturns: [], pieceRateLedger: [], remnantPermakTxs: [] };
    const toM = (sm: SpkMotifItem, motifCode = 'MTF-A', motifLabel = 'Floral Navy') => ({ spkMotif: sm, motifCode, motifLabel, targetRolls: sm.targetRolls }) as unknown as MotifMetrics;
    const gate = makeGate();
    let [curDs, curMotif] = [baseDs, toM(sm1)];
    const view = () => el(SpkMotifTargetRowControl, {
      spkId: spk.id, motif: curMotif, lock: { canEditTarget: true, canRemove: false, currentlyIssuedRolls: 0, minTargetRolls: 1, lockReason: 'Retur' },
      canRemoveAction: false, onRequestRemove: noop, guardDataset: curDs, afterServerConfirm: gate.afterServerConfirm,
      onDropReturnedSpkMotif: () => {
        const dropped: SpkMotifItem = { ...sm1, droppedAt: '2026-12-19T06:00:00+07:00' };
        curDs = { ...baseDs, spkMotifs: [dropped, sm2] };
        curMotif = toM(dropped, 'CHG', 'Changed Label');
        return { ok: true, message: 'Dibatalkan', data: dropped };
      },
    });
    const tree = mountReactTree(view());
    fireClick(findButton(tree.root, 'Batalkan Motif (Retur Penuh)'));
    fireChange(findNodes(tree.root, (n) => n.type === 'input' && n.props.name === 'dropMotifReason_sm-drop-1')[0], 'Cacat semua');
    fireClick(findButton(openDialogs(tree.root)[0], 'Batalkan Motif'));
    tree.rerender(view());

    expect(findNodes(tree.root, (n) => n.type === 'button' && getTreeText(n).includes('Retur Penuh'))).toHaveLength(0);
    expect(openDialogs(tree.root)[0].props.isSubmitting).toBe(true);
    expect(getTreeText(openDialogs(tree.root)[0])).toContain('MTF-A — Floral Navy');
    expect(getTreeText(openDialogs(tree.root)[0])).not.toContain('Changed Label');
    gate.reject('VERSION_CONFLICT');
    tree.rerender(view());
    expect(openDialogs(tree.root)[0].props.errorMessage).toBe('VERSION_CONFLICT');
    expect(findNodes(tree.root, (n) => n.type === 'input' && n.props.name === 'dropMotifReason_sm-drop-1')[0].props.value).toBe('Cacat semua');
    fireClick(findButton(openDialogs(tree.root)[0], 'Batalkan Motif')); gate.confirm(); tree.rerender(view());
    expect(openDialogs(tree.root)).toHaveLength(0);
    expect(getTreeText(findNodes(tree.root, (n) => n.type === SpkMotifDropButton)[0])).toBe('');
    expect(getTreeText(tree.root)).toContain('Dibatalkan (Retur Penuh)');
    tree.unmount();
  });

  it('2. FabricReturTab latches create-SJ snapshot, guards ship/settleTarget on busy/error, keeps canSettle admin_finance only', () => {
    installDom();
    const seed = createInitialAloraState();
    const r1: FabricRoll = { ...seed.fabricRolls[0], id: 'rk-1', qrCode: 'ALR-R-K1', supplierName: 'PT Sinar', status: 'karantina_retur', yardInitial: 50, yardReturned: 25, sjReturId: undefined };
    const r2: FabricRoll = { ...r1, id: 'rk-2', qrCode: 'ALR-R-K2', yardInitial: 60, yardReturned: 35 };
    const sjShip: SuratJalanRetur = { id: 'sj-ship', sjNumber: 'SJR-001', supplierName: 'PT Sinar', status: 'karantina_retur', settlementType: 'pending', settlementAmountRp: 0, rollIds: ['rk-9'], createdAt: '2026-12-18T10:00:00+07:00' };
    const sjSettle: SuratJalanRetur = { ...sjShip, id: 'sj-settle', sjNumber: 'SJR-002', status: 'dikirim_ke_supplier' };
    const ds: AloraDataset = { ...seed, fabricRolls: [r1, r2], suratJalanReturs: [sjShip, sjSettle] };
    const gate = makeGate();
    const clearSjs = (): ActionResult<undefined> => { mockStore = { ...mockStore!, suratJalanReturs: [] }; return okRes(); };
    mockStore = makeStore(ds, 'admin_gudang', {
      afterServerConfirm: gate.afterServerConfirm,
      createSuratJalanRetur: () => { mockStore = { ...mockStore!, fabricRolls: [r1, r2].map((r) => ({ ...r, sjReturId: 'sj-new' })) }; return { ok: true, message: 'SJ dibuat' }; },
      updateSuratJalanReturStatus: clearSjs,
    });
    const view = (canWrite: boolean) => el(FabricReturTab, { canWrite, onNotify: noop, initialSelectedRollIds: ['rk-1', 'rk-2'] });
    const tree = mountReactTree(view(true));
    fireClick(findButton(tree.root, 'Buat Surat Jalan Retur (2)'));
    fireClick(findButton(openDialogs(tree.root)[0], 'Buat & Cetak A4'));
    tree.rerender(view(true));
    const txt = getTreeText(openDialogs(tree.root)[0]);
    expect(txt).toContain('2 Roll');
    expect(txt).toContain('60 Yard');
    expect(txt).toContain('ALR-R-K1, ALR-R-K2');
    expect(txt).not.toContain('0 Roll');
    gate.confirm();
    tree.rerender(view(true));
    expect(openDialogs(tree.root)).toHaveLength(0);

    fireClick(findButton(tree.root, 'Selesai Dikirim'));
    fireClick(findButton(openDialogs(tree.root)[0], 'Tandai Selesai Dikirim'));
    tree.rerender(view(true));
    expect(openDialogs(tree.root)[0].props.isSubmitting).toBe(true);
    gate.reject('Konflik SJ');
    tree.rerender(view(true));
    expect(openDialogs(tree.root)[0].props.errorMessage).toBe('Konflik SJ');
    tree.unmount();

    mockStore = makeStore(ds, 'owner', { afterServerConfirm: gate.afterServerConfirm });
    const ownerTree = mountReactTree(view(false));
    expect(findNodes(ownerTree.root, (n) => n.type === 'button' && getTreeText(n).includes('Selesai Penyelesaian'))).toHaveLength(0);
    ownerTree.unmount();

    mockStore = makeStore(ds, 'admin_finance', { afterServerConfirm: gate.afterServerConfirm, updateSuratJalanReturStatus: clearSjs });
    const finTree = mountReactTree(view(false));
    fireClick(findButton(finTree.root, 'Selesai Penyelesaian'));
    fireClick(findButton(finTree.root, 'Lanjut Konfirmasi'));
    fireClick(findButton(openDialogs(finTree.root)[0], 'Selesai Penyelesaian'));
    finTree.rerender(view(false));
    expect(getTreeText(finTree.root)).toContain('SJR-002');
    gate.reject('Konflik Settle');
    finTree.rerender(view(false));
    expect(getTreeText(finTree.root)).toContain('Konflik Settle');
    finTree.unmount();
  });

  it('3. PayrollZeroRateLockDialog & PayrollCommitConfirmModal latch summary/inspection/workerCount while submitting', () => {
    const fin = createInitialAloraState().users.find((u) => u.role === 'admin_finance')!;
    const full: PayrollRangeSummary = { fromDate: '2026-12-01', toDate: '2026-12-15', tailors: [], buttoners: [], totalTailorRp: 350000, totalButtonRp: 100000, totalAdjustmentRp: 0, grandTotalRp: 450000, rowIds: ['p1', 'p2', 'p3'] };
    const empty: PayrollRangeSummary = { ...full, totalTailorRp: 0, totalButtonRp: 0, grandTotalRp: 0, rowIds: [] };
    const next: PayrollRangeSummary = { ...full, totalTailorRp: 600000, totalButtonRp: 0, grandTotalRp: 600000, rowIds: ['p4'] };
    const zeroInsp: ZeroRatePayrollInspection = { hasZeroRateRows: true, zeroRateRowCount: 1, affectedWorkers: [{ workerId: 'w1', workerCode: 'JHT-1', workerName: 'Asep', rowCount: 1 }], affectedModels: [{ modelId: 'm1', modelCode: 'MDL-1', modelName: 'Gamis', rowCount: 1 }] };
    const cleanInsp: ZeroRatePayrollInspection = { hasZeroRateRows: false, zeroRateRowCount: 0, affectedWorkers: [], affectedModels: [] };
    const base = { fromDate: '2026-12-01', toDate: '2026-12-15', runNotes: '', currentUser: fin, onFillArchiveNote: noop, onConfirm: noop, onCancel: noop };

    const norm = mountReactTree(el(PayrollCommitConfirmModal, { ...base, open: true, unpaidWorkerCount: 2, unpaidSummary: full, inspection: cleanInsp, isSubmitting: false }));
    norm.rerender(el(PayrollCommitConfirmModal, { ...base, open: true, unpaidWorkerCount: 0, unpaidSummary: empty, inspection: cleanInsp, isSubmitting: true }));
    expect(getTreeText(norm.root)).toContain('2 Pekerja (3 baris QC)');
    expect(getTreeText(norm.root)).toContain('450.000');
    expect(getTreeText(norm.root)).not.toContain('0 baris QC');
    norm.rerender(el(PayrollCommitConfirmModal, { ...base, open: false, unpaidWorkerCount: 0, unpaidSummary: empty, inspection: cleanInsp, isSubmitting: false }));
    norm.rerender(el(PayrollCommitConfirmModal, { ...base, open: true, unpaidWorkerCount: 1, unpaidSummary: next, inspection: cleanInsp, isSubmitting: false }));
    expect(getTreeText(norm.root)).toContain('600.000');
    norm.unmount();

    const zero = mountReactTree(el(PayrollZeroRateLockDialog, { ...base, open: true, unpaidSummary: full, inspection: zeroInsp, isSubmitting: false }));
    zero.rerender(el(PayrollZeroRateLockDialog, { ...base, open: true, unpaidSummary: empty, inspection: cleanInsp, isSubmitting: true }));
    expect(getTreeText(zero.root)).toContain('1 dari 3 baris QC');
    expect(getTreeText(zero.root)).toContain('450.000');
    zero.unmount();
  });

  it('4. PengaturanPage latches targetEnabled so optimistic toggle stays Sembunyikan Modul mid-save & on error', () => {
    installDom();
    const seed = createInitialAloraState();
    const gate = makeGate();
    mockStore = makeStore({ ...seed, companySettings: { ...seed.companySettings, enablePayrollModule: true } }, 'owner', {
      afterServerConfirm: gate.afterServerConfirm,
      updateCompanySettings: (patch) => { mockStore = { ...mockStore!, companySettings: { ...mockStore!.companySettings, ...patch } }; return okRes(); },
    });
    const tree = mountReactTree(el(PengaturanPage));
    fireClick(findButton(tree.root, 'Sakelar Modul Payroll Borongan'));
    fireClick(findButton(openDialogs(tree.root)[0], 'Sembunyikan Modul'));
    tree.rerender(el(PengaturanPage));
    expect(openDialogs(tree.root)[0].props.isSubmitting).toBe(true);
    expect(openDialogs(tree.root)[0].props.confirmLabel).toBe('Sembunyikan Modul');
    expect(getTreeText(openDialogs(tree.root)[0])).not.toContain('Aktifkan Modul');
    gate.reject('Gagal simpan');
    tree.rerender(el(PengaturanPage));
    expect(openDialogs(tree.root)[0].props.confirmLabel).toBe('Sembunyikan Modul');
    fireClick(findButton(openDialogs(tree.root)[0], 'Sembunyikan Modul'));
    gate.confirm();
    tree.rerender(el(PengaturanPage));
    expect(openDialogs(tree.root)).toHaveLength(0);
    tree.unmount();
  });

  it('5. GlobalQrQuickModal latches scannedResult during receive confirm and restores nested & trigger focus', () => {
    const docState = installDom();
    const triggerEl = makeFakeEl('BUTTON', docState);
    docState.activeElement = triggerEl;
    const seed = createRichDemoAloraState();
    const transfer: WarehouseTransferRecord = { id: 'tr-r30', sjNumber: 'SJT-R30-001', fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fabric_roll', mode: 'two_step', status: 'in_transit', items: [{ kind: 'fabric_roll', refId: seed.fabricRolls[0].id, code: seed.fabricRolls[0].qrCode, label: 'Roll', qty: 50, unit: 'Yd' }], createdBy: 'Admin', createdAt: '2026-12-18T10:00:00+07:00' };
    const gate = makeGate();
    mockStore = makeStore({ ...seed, companySettings: { ...seed.companySettings, enableMultiWarehouse: true }, warehouseTransfers: [transfer] }, 'admin_gudang', {
      afterServerConfirm: gate.afterServerConfirm,
      receiveWarehouseTransfer: () => { mockStore = { ...mockStore!, warehouseTransfers: [{ ...transfer, status: 'received', receivedAt: '2026-12-19T06:05:00+07:00' }] }; return { ok: true, message: 'Kiriman diterima' }; },
    });
    const view = (open: boolean) => el(GlobalQrQuickModal, { open, onClose: noop });
    const tree = mountReactTree(view(true));
    (firstScanner(tree.root).props.onCommitBatch as (c: string[]) => void)(['SJT-R30-001']);
    const [closeBtn, receiveBtn] = [makeFakeEl('BUTTON', docState), makeFakeEl('BUTTON', docState)];
    const container = makeFakeEl('DIV', docState, [closeBtn, receiveBtn]);
    (findNodes(tree.root, (n) => n.type === 'div' && n.props.tabIndex === -1)[0].props.ref as React.MutableRefObject<unknown>).current = container;
    const receiveNode = findButton(tree.root, 'Terima Kiriman (SJT-R30-001)');
    (receiveNode.props.ref as React.MutableRefObject<unknown>).current = receiveBtn;

    receiveBtn.focus();
    fireClick(receiveNode);
    docState.activeElement = makeFakeEl('BUTTON', docState);
    fireClick(findButton(openDialogs(tree.root)[0], 'Batal'));
    expect(docState.activeElement).toBe(receiveBtn);

    fireClick(findButton(tree.root, 'Terima Kiriman (SJT-R30-001)'));
    fireClick(findButton(openDialogs(tree.root)[0], 'Terima Kiriman'));
    tree.rerender(view(true));
    expect(getTreeText(tree.root)).toContain('Dalam Perjalanan');
    expect(getTreeText(tree.root)).not.toContain('Diterima');

    receiveBtn.isConnected = false;
    docState.activeElement = null;
    gate.confirm();
    tree.rerender(view(true));
    expect(getTreeText(tree.root)).toContain('Diterima');
    expect(docState.activeElement).toBe(closeBtn);
    tree.rerender(view(false));
    expect(docState.activeElement).toBe(triggerEl);
    tree.unmount();
  });

  it('6. FabricScanInPanel shows yardReturned for partial defective returns and yardInitial otherwise', () => {
    const seed = createInitialAloraState();
    const motifMap = new Map(seed.fabricMotifs.map((m) => [m.id, m]));
    const partial: FabricRoll = { ...seed.fabricRolls[0], id: 'r-p', yardInitial: 100, yardReturned: 35, status: 'menunggu_terima_retur' };
    const base = { canWrite: true, rackTarget: 'BP-RETUR', rackInputRef: { current: null }, pendingScanInRolls: [partial], returnDefectiveRolls: [partial], motifMap, onChangeRackTarget: noop, onOpenScanIn: noop };
    const defHtml = renderToStaticMarkup(el(FabricScanInPanel, { ...base, entryType: 'return_defective_gelar' }));
    expect(defHtml).toContain('35 Yd');
    expect(defHtml).not.toContain('100 Yd');
    expect(renderToStaticMarkup(el(FabricScanInPanel, { ...base, entryType: 'return_defective_gelar', returnDefectiveRolls: [{ ...partial, id: 'r-z', yardInitial: 80, yardReturned: 0 }] }))).toContain('80 Yd');
    expect(renderToStaticMarkup(el(FabricScanInPanel, { ...base, entryType: 'supplier_receipt' }))).toContain('100 Yd');
  });

  it('7. FgStockScanInTab defers batch-mode scan_in tone until onConfirmed and preserves A-37 header button', () => {
    installDom();
    const seed = createRichDemoAloraState();
    const batch: FinishedGoodsBatch = { ...seed.fgBatches[0], id: 'fg-b-r30', batchQr: 'ALR-FG-R30B', trackingMode: 'batch', status: 'pending_scan_in' };
    const perPcs: FinishedGoodsBatch = { ...batch, id: 'fg-u-r30', batchQr: 'ALR-FG-R30U', trackingMode: 'per_pcs' };
    const gate = makeGate();
    const view = () => el(FgStockScanInTab, { viewMode: 'scan_in', canWrite: true, onNotify: noop, onPrintBatch: noop, onPrintUnits: noop });
    const countScanIn = () => getScanAudioDiagnostics().countsByKind.scan_in;

    mockStore = makeStore({ ...seed, fgBatches: [batch] }, 'admin_gudang', { afterServerConfirm: gate.afterServerConfirm });
    const tree = mountReactTree(view());
    const headerBtn = byTestId(tree.root, 'fg-header-scan-in-btn');
    expect(getTreeText(headerBtn)).toContain('Scan QR Masuk Rak');
    fireClick(headerBtn);
    expect(firstScanner(tree.root).props.mode).toBe('single');
    expect(firstScanner(tree.root).props.deferSingleSuccessTone).toBe(true);
    const before = countScanIn();
    fireChange(findNodes(tree.root, (n) => n.type === 'input' && n.props['data-scan-input'] === 'true')[0], 'ALR-FG-R30B');
    fireSubmit(firstForm(tree.root));
    expect(countScanIn()).toBe(before);
    gate.reject('Gagal');
    expect(countScanIn()).toBe(before);
    (firstScanner(tree.root).props.onCommitBatch as (c: string[]) => void)(['ALR-FG-R30B']);
    gate.confirm();
    expect(countScanIn()).toBe(before + 1);
    tree.unmount();

    mockStore = makeStore({ ...seed, fgBatches: [perPcs], fgUnits: [{ ...seed.fgUnits[0], id: 'fgu-r30', batchId: perPcs.id, unitQr: 'ALR-FGU-R30', status: 'pending_scan_in' }] }, 'admin_gudang', { afterServerConfirm: gate.afterServerConfirm });
    const uTree = mountReactTree(view());
    fireClick(byTestId(uTree.root, 'fg-header-scan-in-btn'));
    expect(firstScanner(uTree.root).props.mode).toBe('staged_batch');
    expect(firstScanner(uTree.root).props.deferSingleSuccessTone).toBe(false);
    const beforeU = countScanIn();
    (firstScanner(uTree.root).props.onCommitBatch as (c: string[]) => void)(['ALR-FGU-R30']);
    gate.confirm();
    expect(countScanIn()).toBe(beforeU);
    uTree.unmount();
  });

  it('8. DevDatasetResetDialog & LoginPage enforce synchronous submittingRef double-submit guard and reset in finally', async () => {
    installDom();
    let rejectReset!: (err: Error) => void;
    const onCancel = vi.fn();
    const onCloudConfirm = vi.fn<() => Promise<CloudResetActionResult>>()
      .mockImplementationOnce(() => new Promise((_, rej) => { rejectReset = rej; }))
      .mockResolvedValueOnce({ ok: true, message: 'OK', version: 2, resetEpoch: 2, preset: 'ringkas' });
    const rTree = mountReactTree(el(DevDatasetResetDialog, { action: 'clear', isCloudLedgerActive: true, onLocalConfirm: noop, onCloudConfirm, onCancel, onSuccessClose: noop }));
    fireChange(byId(rTree.root, 'dev-demo-reset-key'), 'kunci-uji');
    const rForm = firstForm(rTree.root);
    fireSubmit(rForm);
    fireSubmit(rForm);
    expect(onCloudConfirm).toHaveBeenCalledTimes(1);
    fireClick(findButton(rTree.root, 'Batal'));
    expect(onCancel).not.toHaveBeenCalled();
    rejectReset(new Error('Timeout'));
    await flush();
    expect(getTreeText(rTree.root)).toContain('Timeout');
    fireSubmit(firstForm(rTree.root));
    expect(onCloudConfirm).toHaveBeenCalledTimes(2);
    rTree.unmount();

    let resolveLogin!: (res: ActionResult<UserProfile>) => void;
    const loginFn = vi.fn<() => Promise<ActionResult<UserProfile>>>()
      .mockImplementationOnce(() => new Promise((res) => { resolveLogin = res; }))
      .mockResolvedValueOnce({ ok: false, message: 'Ditolak' });
    mockStore = makeStore(createInitialAloraState(), 'owner', { isSupabaseAuthMode: true, loginWithSupabaseCredentials: loginFn });
    const lTree = mountReactTree(el(LoginPage, { quietBoot: false }));
    fireChange(byId(lTree.root, 'alora-login-email'), 'owner@aloragarment.id');
    fireChange(byId(lTree.root, 'alora-login-pin'), 'SandiUjiSupabase!1');
    const lForm = firstForm(lTree.root);
    fireSubmit(lForm);
    fireSubmit(lForm);
    expect(loginFn).toHaveBeenCalledTimes(1);
    resolveLogin({ ok: false, message: 'Ditolak' });
    await flush();
    expect(getTreeText(lTree.root)).toContain('Ditolak');
    fireSubmit(firstForm(lTree.root));
    expect(loginFn).toHaveBeenCalledTimes(2);
    lTree.unmount();
  });
});
