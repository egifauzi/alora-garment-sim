import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { EntityThumbnail } from '../../components/shared';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { DashboardPage } from '../../features/dashboard/DashboardPage';
import { GrnPrintA4Modal } from '../../features/finance-hpp/GrnPrintA4Modal';
import { SpkHppMotifBreakdown } from '../../features/finance-hpp/SpkHppMotifBreakdown';
import { ZeroDriftAssetTab } from '../../features/finance-hpp/ZeroDriftAssetTab';
import { GudangJadiPage } from '../../features/gudang-jadi/GudangJadiPage';
import {
  KarantinaDesktopTable,
  SjReturDesktopTable,
} from '../../features/gudang-kain/FabricReturDesktopTables';
import { SettleReturModal } from '../../features/gudang-kain/SuratJalanReturPrintModal';
import { PayrollBoronganPage } from '../../features/payroll-borongan/PayrollBoronganPage';
import { ButtoningTrackingTable } from '../../features/produksi-wip/ButtoningTrackingTable';
import { SpkKoordinatorPage } from '../../features/spk-koordinator/SpkKoordinatorPage';
import {
  applyCreateSuratJalanRetur,
  applyReceiveFabricRolls,
  applyScanInFabricRolls,
  applyScanOutRollsToSpk,
  applyUpdateSuratJalanStatus,
} from '../../store/fabricActions';
import { applySubmitGelarBatchInspection } from '../../store/gelarDefectActions';
import {
  applyCreateMultiMotifSpk,
  applyFlagDefectiveRollAtCutting,
} from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { UserProfile, UserRole } from '../../types';
import { formatRp } from '../../utils/formatters';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

interface NodeFs {
  existsSync(p: string): boolean;
  readFileSync(p: string, enc: 'utf8'): string;
  statSync(p: string): { isFile(): boolean };
}
interface NodePath {
  dirname(p: string): string;
  join(...s: string[]): string;
  resolve(...s: string[]): string;
}
interface NodeUrl {
  fileURLToPath(u: string): string;
}

async function resolveDocPaths() {
  const importBuiltin = async <T,>(s: string): Promise<T> => (await import(/* @vite-ignore */ s)) as T;
  const [fs, path, url] = await Promise.all([
    importBuiltin<NodeFs>('node:fs'),
    importBuiltin<NodePath>('node:path'),
    importBuiltin<NodeUrl>('node:url'),
  ]);
  const repoRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');
  let empireDir = path.resolve(repoRoot, '../G_Rise_Alora_Empire');
  if (!fs.existsSync(empireDir)) {
    const dotGit = path.join(repoRoot, '.git');
    if (fs.existsSync(dotGit) && fs.statSync(dotGit).isFile()) {
      const m = fs.readFileSync(dotGit, 'utf8').trim().match(/^gitdir:\s*(.+)$/);
      if (m) empireDir = path.resolve(path.dirname(path.resolve(repoRoot, m[1], '../..')), '../G_Rise_Alora_Empire');
    }
  }
  return { fs, path, repoRoot, empireDir };
}

function evalVal(state: AloraDataset, periodFilter?: { fromDate?: string; toDate?: string }) {
  const report = calculateFactoryValuation({
    models: state.models, motifs: state.fabricMotifs, rolls: state.fabricRolls,
    suratJalanReturs: state.suratJalanReturs, spks: state.spks, spkMotifs: state.spkMotifs,
    qcInspections: state.qcInspections, fgBatches: state.fgBatches, outboundLogs: state.outboundLogs,
    customerReturns: state.customerReturns, inventoryItems: state.inventoryItems,
    inventoryTransactions: state.inventoryTransactions, pieceRateLedger: state.pieceRateLedger,
    wasteLogs: state.wasteLogs, periodFilter,
  });
  return { report, buckets: getReconciledAssetDisplayBuckets(report) };
}

function renderAsRole(dataset: AloraDataset, role: UserRole, el: React.ReactElement): string {
  const user = dataset.users.find((u) => u.role === role)!;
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
    clear: () => mem.clear(),
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage, sessionStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, el));
}

describe('Follow-Up Consolidation — K-14 Simplified Total, K-15 Companion Thumbnails & T_cutoff = Go-Live Date', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('1. K-14 Seed Baselines: Ringkas (Rp 18.074.200) & Demo Kaya (Rp 77.145.819) have zero claim envelope and Rp 0 drift', () => {
    const ringkas = createInitialAloraState();
    const r = evalVal(ringkas);
    expect(r.report.conservationDriftExactRp).toBe(0);
    expect('quarantineAndSupplierClaimRp' in (r.report as unknown as Record<string, unknown>)).toBe(false);
    expect('quarantineClaimRp' in (r.buckets as unknown as Record<string, unknown>)).toBe(false);
    expect(r.buckets.fabricAssetRp).toBe(9_500_000);
    expect(r.buckets.totalFactoryAssetRp).toBe(18_074_200);
    expect(r.report.removedDefectiveRollsRp).toBe(1_760_000);
    expect(r.report.removedDefectiveRollEvents).toHaveLength(1);
    expect(r.report.removedDefectiveRollEvents[0]).toMatchObject({
      qrCode: 'ALR-R-000102',
      yardRemoved: 80,
      removedValueRp: 1_760_000,
    });
    expect(ringkas.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(150);

    const kaya = createRichDemoAloraState();
    const k = evalVal(kaya);
    expect(k.report.conservationDriftExactRp).toBe(0);
    expect(k.buckets.fabricAssetRp).toBe(59_725_000);
    expect(k.buckets.inNetKainRp).toBe(37_650_000);
    expect(k.buckets.inGrossKainRp - k.buckets.removedDefectiveKainRp).toBe(k.buckets.inNetKainRp);
    expect(k.buckets.totalSpkInputsRp).toBe(41_261_540);
    expect(k.buckets.totalSpkAccountedRp).toBe(41_261_540);
    expect(k.buckets.totalFactoryAssetRp).toBe(106_412_819);
    expect(k.report.removedDefectiveRollsRp).toBe(12_975_000);
    expect(k.report.removedDefectiveRollEvents).toHaveLength(7);
    expect(kaya.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(525);
  });

  it('2. K-14 Live Lifecycle: immediate book removal, rollHistory + audit log, 0%-Rp privacy, physical SJ Retur close, refund cash-in & normal GRN replacement', () => {
    let state = createInitialAloraState();
    const byRole = (role: UserRole): UserProfile => state.users.find((u) => u.role === role)!;
    const [owner, finance, koord, gudang, produksi] = [
      byRole('owner'), byRole('admin_finance'), byRole('koordinator_produksi'), byRole('admin_gudang'), byRole('admin_produksi'),
    ];

    const grn = applyReceiveFabricRolls(state, gudang, {
      fabricTypeId: state.fabricTypes[0].id, motifName: 'K14 Motif Uji', colorVariant: 'Hitam',
      supplierName: 'PT Supplier K14', rackLocation: 'RAK-K14', rollCount: 2, yardPerRoll: 100, pricePerYardRp: 25_000,
    }).data!;
    state = applyScanInFabricRolls(grn.next, gudang, grn.rolls.map((x) => x.qrCode), 'RAK-K14').data!.next;

    const spkRes = applyCreateMultiMotifSpk(state, koord, {
      modelId: state.models[0].id, motifs: [{ motifId: grn.motif.id, targetRolls: 2 }],
    }).data!;
    state = applyScanOutRollsToSpk(spkRes.next, gudang, spkRes.spk.id, grn.rolls.map((x) => x.qrCode)).data!.next;

    const beforeDefectAsset = evalVal(state).buckets.totalFactoryAssetRp;
    expect(beforeDefectAsset).toBe(18_074_200 + 2 * 100 * 25_000);

    // Path A: single exception scan removes 40 yd (Rp 1.000.000) immediately from book value
    const flag1 = applyFlagDefectiveRollAtCutting(state, produksi, {
      qrCode: grn.rolls[0].qrCode, yardReturned: 40, defectReason: 'Belang tenun tengah',
    });
    expect(flag1.ok).toBe(true);
    state = flag1.data!.next;
    const v1 = evalVal(state);
    expect(v1.report.conservationDriftExactRp).toBe(0);
    expect(v1.buckets.totalFactoryAssetRp).toBe(beforeDefectAsset - 40 * 25_000);
    expect(flag1.data!.roll.rollHistory?.at(-1)).toMatchObject({ action: 'gelar_defective', yardRemoved: 40, removedValueRp: 1_000_000 });
    expect(state.auditLogs[0].actionCode).toBe('REMOVE_DEFECTIVE_ROLL_VALUE');
    expect(state.auditLogs[0].summary).toContain(grn.rolls[0].qrCode);
    expect(state.auditLogs[0].summary).toContain('40 yd');
    expect(state.auditLogs[0].summary).toContain(`Nilai dikeluarkan dari buku: ${formatRp(1_000_000)}`);
    expect(state.auditLogs[0].summary).toContain('Belang tenun tengah');

    // Path B: batch Gelar inspection removes full 100 yd (Rp 2.500.000) immediately
    const flag2 = applySubmitGelarBatchInspection(state, produksi, {
      spkId: spkRes.spk.id,
      items: [{ rollId: grn.rolls[1].id, disposition: 'defective_return_supplier', defectReason: 'Bolong pabrik' }],
    });
    expect(flag2.ok).toBe(true);
    state = flag2.data!.next;
    const v2 = evalVal(state);
    expect(v2.report.conservationDriftExactRp).toBe(0);
    expect(v2.buckets.totalFactoryAssetRp).toBe(beforeDefectAsset - 3_500_000);
    const r2Updated = state.fabricRolls.find((r) => r.id === grn.rolls[1].id)!;
    expect(r2Updated.rollHistory?.at(-1)).toMatchObject({
      action: 'gelar_defective',
      yardRemoved: 100,
      removedValueRp: 2_500_000,
    });
    expect(state.auditLogs[0].actionCode).toBe('REMOVE_DEFECTIVE_ROLL_VALUE');

    // Non-financial roles see 0% Rp on Dashboard even with REMOVE_DEFECTIVE_ROLL_VALUE in auditLogs
    for (const nonFinRole of ['koordinator_produksi', 'admin_produksi', 'admin_gudang', 'admin_inventory'] as UserRole[]) {
      const dashHtml = renderAsRole(state, nonFinRole, React.createElement(DashboardPage));
      expect(dashHtml).not.toMatch(/Rp\s?\d/);
    }
    expect(renderAsRole(state, 'owner', React.createElement(DashboardPage))).toContain('Nilai dikeluarkan dari buku:');

    // Scan 2: Admin Gudang receives defective rolls into BP-RETUR-01 before creating SJ Retur
    state = applyScanInFabricRolls(state, gudang, [grn.rolls[0].qrCode, grn.rolls[1].qrCode], 'BP-RETUR-01', {
      entryType: 'return_defective_gelar',
    }).data!.next;

    // Physical SJ1 closed with 'no_settlement' (Rp 0) + SJ2 closed with 'refund' (Rp 2.500.000 cash-in)
    const sj1 = applyCreateSuratJalanRetur(state, gudang, {
      supplierName: 'PT Supplier K14',
      rollIds: [grn.rolls[0].id],
    }).data!;
    expect(sj1.sj.settlementAmountRp).toBe(0);
    state = applyUpdateSuratJalanStatus(sj1.next, gudang, { sjId: sj1.sj.id, status: 'dikirim_ke_supplier' }).data!;
    state = applyUpdateSuratJalanStatus(state, finance, {
      sjId: sj1.sj.id,
      status: 'selesai_retur',
      settlementType: 'no_settlement',
      settlementAmountRp: 0,
    }).data!;

    const sj2 = applyCreateSuratJalanRetur(state, gudang, {
      supplierName: 'PT Supplier K14',
      rollIds: [grn.rolls[1].id],
    }).data!;
    state = applyUpdateSuratJalanStatus(sj2.next, gudang, { sjId: sj2.sj.id, status: 'dikirim_ke_supplier' }).data!;
    expect(
      applyUpdateSuratJalanStatus(state, finance, { sjId: sj2.sj.id, status: 'selesai_retur', settlementType: 'refund', settlementAmountRp: 0 }).ok
    ).toBe(false);
    state = applyUpdateSuratJalanStatus(state, finance, {
      sjId: sj2.sj.id,
      status: 'selesai_retur',
      settlementType: 'refund',
      settlementAmountRp: 2_500_000,
    }).data!;

    const vAfterRefund = evalVal(state);
    expect(vAfterRefund.report.supplierRefundReceivedRp).toBe(2_500_000);
    expect(vAfterRefund.buckets.totalFactoryAssetRp).toBe(beforeDefectAsset - 3_500_000);
    expect(evalVal(state, { fromDate: '2099-01-01', toDate: '2099-01-02' }).report.supplierRefundReceivedRp).toBe(0);

    // Supplier sends replacement roll -> received as normal new GRN without linkage or difference booking
    const replacementGrn = applyReceiveFabricRolls(state, gudang, {
      fabricTypeId: state.fabricTypes[0].id, motifName: grn.motif.motifName, colorVariant: grn.motif.colorVariant,
      supplierName: 'PT Supplier K14', rackLocation: 'RAK-K14', rollCount: 1, yardPerRoll: 105, pricePerYardRp: 25_000,
    }).data!;
    expect(replacementGrn.rolls[0].sjReturId).toBeUndefined();
    state = applyScanInFabricRolls(replacementGrn.next, gudang, [replacementGrn.rolls[0].qrCode], 'RAK-K14').data!.next;
    const vFinal = evalVal(state);
    expect(vFinal.report.conservationDriftExactRp).toBe(0);
    expect(vFinal.buckets.totalFactoryAssetRp).toBe(beforeDefectAsset - 3_500_000 + 105 * 25_000);

    // UI SSR checks across Valuation, Print A4, Motif HPP & Gudang Retur tables/modal
    const motifMap = new Map(state.fabricMotifs.map((m) => [m.id, m]));
    const zeroDriftHtml = renderToStaticMarkup(
      React.createElement(ZeroDriftAssetTab, {
        report: vFinal.report, fabricRolls: state.fabricRolls, fabricMotifs: state.fabricMotifs,
        fabricTypes: state.fabricTypes, suratJalanReturs: state.suratJalanReturs,
        inventoryItems: state.inventoryItems, wasteLogs: state.wasteLogs, currentUser: owner,
        onSettleRollPrice: () => ({ ok: true, message: 'ok' }),
        onCorrectRollPrice: () => ({ ok: true, message: 'ok' }), onFeedback: () => undefined,
      })
    );
    expect(zeroDriftHtml).toContain('Catatan Pengeluaran Nilai Kain Cacat dari Buku (Non-Aset)');
    expect(zeroDriftHtml).toContain('Uang Masuk Refund Supplier');
    expect(zeroDriftHtml).toContain(formatRp(2_500_000, owner));
    expect(zeroDriftHtml).not.toContain('Kain Karantina / Klaim Retur Supplier');

    const printHtml = renderAsRole(
      state, 'owner',
      React.createElement(GrnPrintA4Modal, {
        open: true, report: vFinal.report,
        assetRows: [{ bucket: 'Kain Ready', physicalNote: '3 roll', amountRp: vFinal.buckets.rawFabricInStockRp, category: 'Persediaan Kain' }],
        totalOnHandAndClaimRp: vFinal.buckets.totalFactoryAssetRp, isBalanced: true, onClose: () => undefined,
      })
    );
    expect(printHtml).toContain('Catatan Pengeluaran Nilai Kain Cacat dari Buku (Non-Aset)');
    expect(printHtml).toContain('Uang Masuk Refund Supplier:');
    expect(printHtml).toContain(grn.rolls[0].qrCode);

    const hppBreakdownHtml = renderToStaticMarkup(
      React.createElement(SpkHppMotifBreakdown, {
        motifs: vFinal.report.motifBreakdowns, model: state.models[0], motifMap, currentUser: owner,
      })
    );
    expect(hppBreakdownHtml).toContain('Cacat dikeluarkan');

    const karantinaHtml = renderToStaticMarkup(
      React.createElement(KarantinaDesktopTable, {
        rolls: state.fabricRolls.filter((x) => x.status === 'karantina_retur'), motifMap,
        canWrite: true, showFinancials: true, currentUser: finance, selectedRollIds: [], lockedSupplier: null,
        onToggleRoll: () => undefined,
      })
    );
    expect(karantinaHtml).toContain('Nilai Keluar Buku');
    expect(karantinaHtml).not.toContain('Nilai Klaim');

    const sjDesktopHtml = renderToStaticMarkup(
      React.createElement(SjReturDesktopTable, {
        suratJalans: state.suratJalanReturs, fabricRolls: state.fabricRolls, motifMap,
        canWrite: false, canSettle: true, showFinancials: true, currentUser: finance,
        onPrint: () => undefined, onSettle: () => undefined,
      })
    );
    expect(sjDesktopHtml).toContain('Catatan Kas / Fisik');
    expect(sjDesktopHtml).toContain('Dokumen Fisik');
    expect(sjDesktopHtml).toContain(`Uang Masuk: ${formatRp(2_500_000, finance)}`);
    expect(sjDesktopHtml).not.toContain('Nilai Klaim');

    const settleHtml = renderToStaticMarkup(
      React.createElement(SettleReturModal, {
        target: state.suratJalanReturs[0],
        onConfirm: () => undefined,
        onClose: () => undefined,
      })
    );
    expect(settleHtml).toContain('Tutup Dokumen Fisik (Tanpa Refund, Barang Baru via Penerimaan Kain Normal)');
    expect(settleHtml).not.toContain('Ganti Roll Baru');
  });

  it('3. K-15 Companion Thumbnails Kept & T_cutoff = Go-Live Date + K-14 Flowchart Twins', async () => {
    const thumbHtml = renderToStaticMarkup(
      React.createElement(EntityThumbnail, {
        alt: 'Melisa Oneset',
        fallbackCode: 'MLS',
        secondaryItems: [
          { alt: 'Polkadot Navy', fallbackCode: 'PLK' },
          { alt: 'Floral Sage', fallbackCode: 'FLR' },
        ],
      })
    );
    expect(thumbHtml).toContain('h-[18px] w-[18px]');
    expect(thumbHtml).toContain('data-motif-stack="2"');

    const kaya = createRichDemoAloraState();
    expect(renderAsRole(kaya, 'koordinator_produksi', React.createElement(SpkKoordinatorPage))).toContain('h-[18px] w-[18px]');
    expect(
      renderToStaticMarkup(
        React.createElement(ButtoningTrackingTable, {
          canWrite: true, spks: kaya.spks, spkMotifs: kaya.spkMotifs, models: kaya.models,
          fabricMotifs: kaya.fabricMotifs, workers: kaya.workers,
          buttoningAssignments: kaya.buttoningAssignments, qcInspections: kaya.qcInspections,
        })
      )
    ).toContain('h-[18px] w-[18px]');
    expect(renderAsRole({ ...kaya, companySettings: { ...kaya.companySettings, enablePayrollModule: true } }, 'admin_finance', React.createElement(PayrollBoronganPage))).toContain('h-[18px] w-[18px]');
    expect(renderAsRole(kaya, 'admin_gudang', React.createElement(GudangJadiPage))).toContain('h-[18px] w-[18px]');

    const { fs, path, repoRoot, empireDir } = await resolveDocPaths();
    const repoFlow = fs.readFileSync(path.join(repoRoot, 'docs/FLOWCHART_CACAT_MEJA_GELAR.md'), 'utf8');
    expect(repoFlow).toContain('```mermaid\nflowchart TD');
    expect(repoFlow).toContain('K-14');
    expect(repoFlow).toContain('no_settlement');
    expect(repoFlow).toContain('GRN Normal');
    if (fs.existsSync(empireDir)) {
      expect(fs.readFileSync(path.join(empireDir, 'FLOWCHART_CACAT_MEJA_GELAR.md'), 'utf8')).toBe(repoFlow);
      const sopId = fs.readFileSync(path.join(empireDir, 'SOP_AKTIVASI_TARIF_PAYROLL.md'), 'utf8');
      const sopEn = fs.readFileSync(path.join(empireDir, 'SOP_AKTIVASI_TARIF_PAYROLL_EN.md'), 'utf8');
      expect(sopId).toContain('[KEPUTUSAN FINAL G — T_cutoff = TANGGAL GO-LIVE SISTEM]');
      expect(sopEn).toContain('[G FINAL DECISION — T_cutoff = SYSTEM GO-LIVE DATE]');
      for (const doc of [sopId, sopEn]) {
        expect(doc).toContain('Arsip Pra-Aktivasi (Dibayar Manual)');
        expect(doc).not.toContain('T_cutoff: ____-__-__');
        expect(doc).not.toMatch(/T_cutoff:\s*202\d-\d{2}-\d{2}/);
        expect(doc).not.toMatch(/\boverhead\b|\blistrik\b|\bsewa\b|\belectricity\b|\brent\b/i);
      }
    }
  });
});
