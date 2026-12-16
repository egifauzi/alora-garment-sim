import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { detectIosStandaloneWebApp } from '../../components/shared/AloraPrintPortal';
import { PrintA4Modal } from '../../components/shared/PrintA4Modal';
import { createInitialAloraState as _rawInit, createRichDemoAloraState as _rawRich, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
const createInitialAloraState = () => { const s = _rawInit(); return { ...s, companySettings: { ...s.companySettings, enableMultiWarehouse: true } } as typeof s; }; const createRichDemoAloraState = () => { const s = _rawRich(); return { ...s, companySettings: { ...s.companySettings, enableMultiWarehouse: true } } as typeof s; };
import { UserWarehouseAccessFields } from '../../features/auth/UserWarehouseAccessFields';
import { WarehouseInventoryDirectoryPanel } from '../../features/dashboard/WarehouseInventoryDirectoryPanel';
import { WholeSystemFlowModal } from '../../features/dashboard/WholeSystemFlowModal';
import { assertZeroConservationDrift } from '../../services/demoLedgerSync';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import {
  applyCreateSuratJalanRetur,
  applyReceiveFabricRolls,
  applyScanInFabricRolls,
  applyScanOutRollsToSpk,
} from '../../store/fabricActions';
import {
  applyLogCustomerReturn,
  applyRecordFgOutbound,
  applyScanInFgBatchOrUnits,
} from '../../store/fgActions';
import {
  applyFlagDefectiveRollWithPause,
  applySubmitGelarBatchInspection,
} from '../../store/gelarDefectActions';
import { applyInventoryTransaction } from '../../store/inventoryActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import { applyCreateMultiMotifSpk } from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { applyCreateUserAccount } from '../../store/userManagementActions';
import { getCachedFactoryValuation } from '../../store/valuationMemoCache';
import {
  applyCancelWarehouseTransfer,
  applyCreateWarehouseTransfer,
  applyReceiveWarehouseTransfer,
} from '../../store/warehouseActions';
import { DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID, type UserProfile, type UserRole } from '../../types';
import {
  A4_PORTRAIT_H,
  A4_PORTRAIT_W,
  buildA4DocumentPdf,
  buildA4PdfFileFromSpec,
  extractA4PdfSpecFromContainer,
  shareA4PdfWithGesture,
} from '../../utils/a4PdfDocumentBuilder';
import { getReconciledAssetDisplayBuckets } from '../valuationEngine';
import {
  filterWarehousesForActor,
  reconcileAssignedAndDefaultWarehouse,
  resolveActorScopedDefaultWarehouseId,
} from '../warehouseAccessGuards';

interface NodeDirEntry { name: string; isDirectory(): boolean; isFile(): boolean; }
interface NodeFs { readdirSync(d: string, o: { withFileTypes: true }): NodeDirEntry[]; readFileSync(p: string, e: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...s: string[]): string; relative(a: string, b: string): string; resolve(...s: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importBuiltin = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;
const origWindow = (globalThis as { window?: unknown }).window;
const origNavigator = globalThis.navigator;
const noop = () => undefined;

function setBrowserEnv(winValue: unknown, navValue: unknown): void {
  if (winValue === undefined) delete (globalThis as { window?: unknown }).window;
  else Object.defineProperty(globalThis, 'window', { configurable: true, value: winValue });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: navValue });
}

function renderWithStoreUser(dataset: AloraDataset, user: UserProfile, el: React.ReactElement): string {
  const mem = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
  ]);
  const storage = {
    get length() { return mem.size; },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => { mem.clear(); },
  };
  setBrowserEnv({ localStorage: storage, sessionStorage: storage, matchMedia: () => ({ matches: false }) }, origNavigator);
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, el));
}

function makeScopedUser(
  state: AloraDataset,
  role: UserRole,
  assignedWarehouseIds?: string[],
  defaultWarehouseId?: string,
  extraCapabilities?: UserRole[],
): UserProfile {
  const base = state.users.find((u) => u.role === role)!;
  return { ...base, assignedWarehouseIds, defaultWarehouseId, ...(extraCapabilities ? { extraCapabilities } : {}) };
}

function collectFiles(fs: NodeFs, path: NodePath, dir: string, skipTests: boolean): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipTests && entry.name === '__tests__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(fs, path, full, skipTests));
    else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name) && (!skipTests || !/\.test\.(ts|tsx)$/.test(entry.name))) out.push(full);
  }
  return out;
}

afterEach(() => { setBrowserEnv(origWindow, origNavigator); });

describe('S2 Acceptance & Regression Part 1 — Multi-WH Access Guards (F-13), iOS A4 PDF Share (F-16) & Conservation', () => {
  it('F-13.1: enforces assignedWarehouseIds across all 16 store mutations, auto-defaults SPK WH, and keeps Owner/unset unrestricted', () => {
    const baseRich = createRichDemoAloraState();
    const rich: AloraDataset = {
      ...baseRich,
      warehouses: baseRich.warehouses.map((w) => (w.id === SECONDARY_WAREHOUSE_ID ? { ...w, supportsProductionFloor: true } : w)),
    };
    const sambongOnly = (role: UserRole): UserProfile => makeScopedUser(rich, role, [SECONDARY_WAREHOUSE_ID], SECONDARY_WAREHOUSE_ID);
    const ownerFloorScoped = makeScopedUser(rich, 'owner', [SECONDARY_WAREHOUSE_ID], SECONDARY_WAREHOUSE_ID, ['admin_gudang', 'admin_inventory']);
    const emptyArrGudang = makeScopedUser(rich, 'admin_gudang', []);
    const undefGudang = makeScopedUser(rich, 'admin_gudang', undefined);

    const spkPusat = rich.spks.find((s) => s.status !== 'completed' && s.status !== 'cancelled' && (s.warehouseId ?? DEFAULT_WAREHOUSE_ID) === DEFAULT_WAREHOUSE_ID)!;
    const smPusat = rich.spkMotifs.find((m) =>
      m.spkId === spkPusat.id && rich.fabricRolls.some((r) => r.status === 'in_stock' && (r.warehouseId ?? DEFAULT_WAREHOUSE_ID) === DEFAULT_WAREHOUSE_ID && r.motifId === m.motifId),
    ) ?? rich.spkMotifs.find((m) => m.spkId === spkPusat.id)!;
    const rollPusat = rich.fabricRolls.find((r) => r.status === 'in_stock' && (r.warehouseId ?? DEFAULT_WAREHOUSE_ID) === DEFAULT_WAREHOUSE_ID && r.motifId === smPusat.motifId)!;
    const rollPendingPusat = rich.fabricRolls.find((r) => r.status === 'pending_scan_in')!;
    const saPusat = rich.sewingAssignments.find((s) => s.spkId === spkPusat.id)!;
    const batchPusat = rich.fgBatches.find((b) => b.status === 'in_stock' && (b.warehouseId ?? DEFAULT_WAREHOUSE_ID) === DEFAULT_WAREHOUSE_ID)!;
    const pendingBatchPusat = rich.fgBatches.find((b) => b.status === 'pending_scan_in' && b.trackingMode === 'batch')!;
    const invItem = rich.inventoryItems[0];

    const issuedOut = applyScanOutRollsToSpk(rich, ownerFloorScoped, spkPusat.id, [rollPusat.qrCode], { allowOverTarget: true, overTargetReason: 'Uji' });
    expect(issuedOut.ok).toBe(true);
    const issuedState = issuedOut.data!.next;

    const quarantState: AloraDataset = {
      ...rich,
      fabricRolls: rich.fabricRolls.map((r) => (r.id === rollPusat.id ? { ...r, status: 'karantina_retur', sjReturId: undefined } : r)),
    };
    const shippedBatchState: AloraDataset = {
      ...rich,
      fgBatches: rich.fgBatches.map((b) => (b.id === batchPusat.id ? { ...b, shippedPcs: Math.max(b.shippedPcs, 2) } : b)),
    };
    const invSeedState = applyInventoryTransaction(rich, ownerFloorScoped, {
      itemId: invItem.id, txType: 'in', qty: 2, warehouseId: SECONDARY_WAREHOUSE_ID,
    }).data!;
    const trfToPusat = applyCreateWarehouseTransfer(invSeedState, ownerFloorScoped, {
      fromWarehouseId: SECONDARY_WAREHOUSE_ID, toWarehouseId: DEFAULT_WAREHOUSE_ID, assetKind: 'accessory',
      mode: 'two_step', inventoryItemId: invItem.id, accessoryQty: 1,
    }).data!.transfer;
    const trfFromPusat = applyCreateWarehouseTransfer(rich, ownerFloorScoped, {
      fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fabric_roll',
      mode: 'two_step', rollIds: [rollPusat.id],
    }).data!.transfer;
    const stateWithBothTrf: AloraDataset = { ...invSeedState, warehouseTransfers: [trfToPusat, trfFromPusat, ...rich.warehouseTransfers] };

    const rejections = [
      applyReceiveFabricRolls(rich, sambongOnly('admin_gudang'), {
        fabricTypeId: rich.fabricTypes[0].id, motifName: 'Blokir', colorVariant: 'Biru',
        supplierName: 'Sup', rackLocation: 'A1', warehouseId: DEFAULT_WAREHOUSE_ID, rollCount: 1, yardPerRoll: 50, pricePerYardRp: 30000,
      }),
      applyScanOutRollsToSpk(rich, sambongOnly('admin_gudang'), spkPusat.id, [rollPusat.qrCode], { allowOverTarget: true, overTargetReason: 'Uji' }),
      applyScanInFabricRolls(rich, sambongOnly('admin_gudang'), [rollPendingPusat.qrCode], 'A1', { warehouseId: DEFAULT_WAREHOUSE_ID }),
      applyCreateSuratJalanRetur(quarantState, sambongOnly('admin_gudang'), { supplierName: rollPusat.supplierName, rollIds: [rollPusat.id] }),
      applyFlagDefectiveRollWithPause(issuedState, sambongOnly('admin_produksi'), { qrCode: rollPusat.qrCode, yardReturned: 5, defectReason: 'Cacat' }),
      applySubmitGelarBatchInspection(issuedState, sambongOnly('admin_produksi'), {
        spkId: spkPusat.id, items: [{ rollId: rollPusat.id, disposition: 'defective_return_supplier', yardReturned: 5 }],
      }),
      applyRecordQcInspection(rich, sambongOnly('admin_produksi'), {
        sewingAssignmentId: saPusat.id, passedGradeAPcs: 1, reworkSeamPcs: 0, reworkPanelPcs: 0,
        permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0,
      }),
      applyRecordSteamHandover(rich, sambongOnly('admin_produksi'), { spkMotifId: smPusat.id, steamedPcs: 1, trackingMode: 'batch', warehouseId: DEFAULT_WAREHOUSE_ID }),
      applyScanInFgBatchOrUnits(rich, sambongOnly('admin_gudang'), { batchId: pendingBatchPusat.id, scannedQrs: [pendingBatchPusat.batchQr], warehouseId: DEFAULT_WAREHOUSE_ID }),
      applyRecordFgOutbound(rich, sambongOnly('admin_gudang'), { batchId: batchPusat.id, qtyPcs: 1, destination: 'Shopee' }),
      applyLogCustomerReturn(shippedBatchState, sambongOnly('admin_gudang'), { batchId: batchPusat.id, qtyPcs: 1, reason: 'Retur' }),
      applyInventoryTransaction(rich, sambongOnly('admin_inventory'), { itemId: invItem.id, txType: 'in', qty: 2, warehouseId: DEFAULT_WAREHOUSE_ID }),
      applyCreateWarehouseTransfer(rich, sambongOnly('admin_gudang'), {
        fromWarehouseId: DEFAULT_WAREHOUSE_ID, toWarehouseId: SECONDARY_WAREHOUSE_ID, assetKind: 'fabric_roll', mode: 'two_step', rollIds: [rollPusat.id],
      }),
      applyReceiveWarehouseTransfer(stateWithBothTrf, sambongOnly('admin_inventory'), { transferId: trfToPusat.id, scannedQr: trfToPusat.sjNumber }),
      applyCancelWarehouseTransfer(stateWithBothTrf, sambongOnly('admin_gudang'), { transferId: trfFromPusat.id, reason: 'Batal' }),
      applyCreateMultiMotifSpk(rich, sambongOnly('koordinator_produksi'), {
        modelId: rich.models[0].id, warehouseId: DEFAULT_WAREHOUSE_ID, motifs: [{ motifId: smPusat.motifId, targetRolls: 1 }],
      }),
    ];
    expect(rejections).toHaveLength(16);
    for (const res of rejections) {
      expect(res.ok).toBe(false);
      expect(res.message).toMatch(/ditolak|dibatasi/i);
    }

    const grnSambong = applyReceiveFabricRolls(rich, sambongOnly('admin_gudang'), {
      fabricTypeId: rich.fabricTypes[0].id, motifName: 'S2 Sambong', colorVariant: 'Navy',
      supplierName: 'Sup S2', rackLocation: 'SMB-1', warehouseId: SECONDARY_WAREHOUSE_ID, rollCount: 1, yardPerRoll: 40, pricePerYardRp: 32000,
    });
    expect(grnSambong.ok).toBe(true);
    const sambongRoll = grnSambong.data!.rolls[0];
    const scanInSambong = applyScanInFabricRolls(grnSambong.data!.next, sambongOnly('admin_gudang'), [sambongRoll.qrCode], 'SMB-1', { warehouseId: SECONDARY_WAREHOUSE_ID });
    expect(scanInSambong.ok).toBe(true);

    const autoSpk = applyCreateMultiMotifSpk(scanInSambong.data!.next, sambongOnly('koordinator_produksi'), {
      modelId: rich.models[0].id, motifs: [{ motifId: grnSambong.data!.motif.id, targetRolls: 1 }],
    });
    expect(autoSpk.ok).toBe(true);
    expect(autoSpk.data!.spk.warehouseId).toBe(SECONDARY_WAREHOUSE_ID);
    expect(applyScanOutRollsToSpk(autoSpk.data!.next, sambongOnly('admin_gudang'), autoSpk.data!.spk.id, [sambongRoll.qrCode]).ok).toBe(true);

    const invSambong = applyInventoryTransaction(autoSpk.data!.next, sambongOnly('admin_inventory'), {
      itemId: invItem.id, txType: 'in', qty: 3, warehouseId: SECONDARY_WAREHOUSE_ID,
    });
    expect(invSambong.ok).toBe(true);
    expect(applyCreateWarehouseTransfer(invSambong.data!, sambongOnly('admin_inventory'), {
      fromWarehouseId: SECONDARY_WAREHOUSE_ID, toWarehouseId: DEFAULT_WAREHOUSE_ID, assetKind: 'accessory',
      mode: 'two_step', inventoryItemId: invItem.id, accessoryQty: 1,
    }).ok).toBe(true);

    expect(applyReceiveFabricRolls(rich, ownerFloorScoped, {
      fabricTypeId: rich.fabricTypes[0].id, motifName: 'Owner Free', colorVariant: 'Gold',
      supplierName: 'Sup', rackLocation: 'A1', warehouseId: DEFAULT_WAREHOUSE_ID, rollCount: 1, yardPerRoll: 50, pricePerYardRp: 30000,
    }).ok).toBe(true);
    expect(applyScanOutRollsToSpk(rich, emptyArrGudang, spkPusat.id, [rollPusat.qrCode], { allowOverTarget: true, overTargetReason: 'Uji' }).ok).toBe(true);
    expect(applyScanOutRollsToSpk(rich, undefGudang, spkPusat.id, [rollPusat.qrCode], { allowOverTarget: true, overTargetReason: 'Uji' }).ok).toBe(true);
  });

  it('F-13.2: keeps defaultWarehouseId inside assignedWarehouseIds on create/update user & scopes UI helpers', () => {
    const state = createInitialAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const created = applyCreateUserAccount(state, owner, {
      fullName: 'Staf Sambong', identifier: 'stafsambong', role: 'admin_gudang',
      pinCode: '1234', assignedWarehouseIds: [SECONDARY_WAREHOUSE_ID], defaultWarehouseId: DEFAULT_WAREHOUSE_ID,
    });
    expect(created.ok).toBe(true);
    expect(created.data!.user.assignedWarehouseIds).toEqual([SECONDARY_WAREHOUSE_ID]);
    expect(created.data!.user.defaultWarehouseId).toBe(SECONDARY_WAREHOUSE_ID);

    const updated = applyAdminAndPayrollHelpers(created.data!.next, owner, {
      kind: 'update_user', userId: created.data!.user.id, role: 'admin_gudang', extraCapabilities: [],
      isActive: true, assignedWarehouseIds: [DEFAULT_WAREHOUSE_ID], defaultWarehouseId: SECONDARY_WAREHOUSE_ID,
    });
    expect(updated.ok).toBe(true);
    const updatedUser = updated.data!.next.users.find((u) => u.id === created.data!.user.id)!;
    expect(updatedUser.assignedWarehouseIds).toEqual([DEFAULT_WAREHOUSE_ID]);
    expect(updatedUser.defaultWarehouseId).toBe(DEFAULT_WAREHOUSE_ID);

    expect(reconcileAssignedAndDefaultWarehouse({
      role: 'admin_gudang', assignedWarehouseIds: [], defaultWarehouseId: SECONDARY_WAREHOUSE_ID, warehouses: state.warehouses,
    })).toEqual({ assignedWarehouseIds: [], defaultWarehouseId: SECONDARY_WAREHOUSE_ID });

    const scopedUser = created.data!.user;
    expect(filterWarehousesForActor(scopedUser, state.warehouses).map((w) => w.id)).toEqual([SECONDARY_WAREHOUSE_ID]);
    expect(resolveActorScopedDefaultWarehouseId(scopedUser, state.warehouses, { allowAllWhenUnset: true })).toBe(SECONDARY_WAREHOUSE_ID);
    expect(resolveActorScopedDefaultWarehouseId(owner, state.warehouses, { allowAllWhenUnset: true })).toBe('ALL');

    const fieldsOwnerHtml = renderToStaticMarkup(React.createElement(UserWarehouseAccessFields, {
      idPrefix: 'u-own', role: 'owner', warehouses: state.warehouses, assignedWarehouseIds: [SECONDARY_WAREHOUSE_ID], onChange: noop,
    }));
    expect(fieldsOwnerHtml).toContain('Owner selalu memiliki akses penuh ke seluruh gudang');

    const dirState: AloraDataset = {
      ...state,
      users: state.users.map((u) => (u.role === 'admin_gudang' ? { ...u, assignedWarehouseIds: [SECONDARY_WAREHOUSE_ID], defaultWarehouseId: SECONDARY_WAREHOUSE_ID } : u)),
    };
    const scopedGudang = dirState.users.find((u) => u.role === 'admin_gudang')!;
    const dirHtml = renderWithStoreUser(dirState, scopedGudang, React.createElement(WarehouseInventoryDirectoryPanel, { allowedTabs: ['dashboard'], onNavigateTab: noop }));
    expect(dirHtml).not.toContain('Semua Gudang');
    expect(dirHtml).toContain('Sambong');
    expect(dirHtml).toContain('directory-wh-wh-sambong');
  });

  it('F-16: PrintA4Modal uses 2-button desktop footer, swaps to Bagikan untuk Cetak on iOS standalone, and builds valid multi-page %PDF-1.4', async () => {
    const envs: ReadonlyArray<{ win: unknown; nav: unknown }> = [
      { win: undefined, nav: origNavigator },
      { win: { matchMedia: () => ({ matches: false }) }, nav: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) Safari/605.1.15' } },
      { win: { matchMedia: () => ({ matches: false }) }, nav: { standalone: false, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1' } },
      { win: { matchMedia: () => ({ matches: false }) }, nav: { userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130.0.0.0 Mobile Safari/537.36' } },
    ];
    for (const env of envs) {
      setBrowserEnv(env.win, env.nav);
      expect(detectIosStandaloneWebApp()).toBe(false);
      const html = renderToStaticMarkup(React.createElement(AloraStoreProvider, null, React.createElement(PrintA4Modal, {
        open: true, documentTitle: 'Uji Desktop', onClose: noop, children: React.createElement('div', null, 'Konten'),
      })));
      expect(html).toContain('Cetak Dokumen A4');
      expect(html).toContain('Tutup');
      expect(html).not.toMatch(/Bagikan|PDF /);
    }

    setBrowserEnv({ matchMedia: () => ({ matches: true }) }, { standalone: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)' });
    expect(detectIosStandaloneWebApp()).toBe(true);
    const iosHtml = renderToStaticMarkup(React.createElement(AloraStoreProvider, null, React.createElement(PrintA4Modal, {
      open: true, documentTitle: 'Uji iOS Standalone', onClose: noop, children: React.createElement('div', null, 'Konten'),
    })));
    expect(iosHtml).toContain('Bagikan untuk Cetak');
    expect(iosHtml).toContain('Tutup');
    expect(iosHtml).not.toMatch(/Cetak Dokumen A4|Buka di Safari/);

    const flowHtml = renderToStaticMarkup(React.createElement(AloraStoreProvider, null, React.createElement(WholeSystemFlowModal, { open: true, onClose: noop })));
    expect(flowHtml).toContain('Cetak Diagram A4');

    const rows = Array.from({ length: 65 }, (_, i) => [
      { text: String(i + 1), align: 'right' as const },
      { text: `ALR-R-${String(i + 1).padStart(6, '0')}` },
      { text: `Motif Panjang Uji ${i + 1} Navy Katun` },
      { text: '50 Yd', align: 'right' as const },
    ]);
    const pdfBytes = buildA4DocumentPdf({
      companyName: 'Alora Garment', address: 'Tasikmalaya', phone: '0265-000',
      documentTitle: 'SURAT JALAN UJI', documentCode: 'SJ-TRF-261216-001', printedAtLabel: '16/12/2026 15:00',
      signatures: [{ roleTitle: 'Pengirim' }, { roleTitle: 'Penerima' }],
      blocks: [
        { kind: 'keyValueGrid', leftLines: ['Asal: Bojong Parang'], rightLines: ['Tujuan: Sambong'] },
        { kind: 'table', headers: ['No', 'QR', 'Deskripsi', 'Qty'], rows, rightAlignCols: [0, 3] },
      ],
    });
    const pdfText = new TextDecoder('latin1').decode(pdfBytes);
    expect(pdfText.startsWith('%PDF-1.4\n')).toBe(true);
    expect(pdfText).toContain(`/MediaBox [0 0 ${A4_PORTRAIT_W.toFixed(2)} ${A4_PORTRAIT_H.toFixed(2)}]`);
    expect(pdfText).toContain('Halaman 2 /');
    expect(pdfText).toContain('%%EOF');

    const spec = extractA4PdfSpecFromContainer(null, { companyName: 'Alora Garment', documentTitle: 'Fallback Kosong', printedAtLabel: '16/12/2026 15:00' });
    const file = buildA4PdfFileFromSpec(spec, 'uji-a4');
    expect(file?.name).toBe('uji-a4.pdf');
    setBrowserEnv(origWindow, { canShare: () => true, share: async () => undefined });
    expect(await shareA4PdfWithGesture(file!, 'Uji')).toBe('shared');
    setBrowserEnv(origWindow, { canShare: () => true, share: async () => { throw new DOMException('Cancel', 'AbortError'); } });
    expect(await shareA4PdfWithGesture(file!, 'Uji')).toBe('cancelled');
    setBrowserEnv(origWindow, {});
    expect(await shareA4PdfWithGesture(() => null, 'Uji')).toBe('error');
  });

  it('Global Guardrails: preserves Rp 0 conservation drift, <= 400L modularity, font-mono <= 130, 0 emojis in .tsx & 0 any', async () => {
    for (const [dataset, expectedRp, expectedPcs] of [
      [createInitialAloraState(), 18_074_200, 150],
      [createRichDemoAloraState(), RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS],
    ] as const) {
      expect(assertZeroConservationDrift(dataset).ok).toBe(true);
      const report = getCachedFactoryValuation(dataset);
      expect(report.conservationDriftExactRp).toBe(0);
      expect(getReconciledAssetDisplayBuckets(report).totalFactoryAssetRp).toBe(expectedRp);
      expect(dataset.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(expectedPcs);
    }

    const [fs, path, url] = await Promise.all([
      importBuiltin<NodeFs>('node:fs'), importBuiltin<NodePath>('node:path'), importBuiltin<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    let totalMono = 0;
    const emojiViolations: string[] = [];
    const anyViolations: string[] = [];
    const lineViolations: string[] = [];

    for (const file of collectFiles(fs, path, srcRoot, false)) {
      const rel = path.relative(srcRoot, file).replace(/\\/g, '/');
      const lines = fs.readFileSync(file, 'utf8').split('\n').length;
      if (lines > 400) lineViolations.push(`${rel}:${lines}`);
    }
    for (const file of collectFiles(fs, path, srcRoot, true)) {
      const rel = path.relative(srcRoot, file).replace(/\\/g, '/');
      const content = fs.readFileSync(file, 'utf8');
      totalMono += (content.match(/\bfont-mono\b/g) ?? []).length;
      if (file.endsWith('.tsx') && /\p{Extended_Pictographic}/u.test(content)) emojiViolations.push(rel);
      if (/:\s*any\b|\bas\s+any\b|<any>/.test(content)) anyViolations.push(rel);
    }
    expect(lineViolations).toEqual([]);
    expect(totalMono).toBeLessThanOrEqual(130);
    expect(emojiViolations).toEqual([]);
    expect(anyViolations).toEqual([]);
  });
});
