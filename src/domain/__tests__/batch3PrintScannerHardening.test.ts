import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AloraPrintBrandLockup } from '../../components/brand/AloraPrintBrandLockup';
import { detectIosStandaloneWebApp, PrintA4Modal, ThermalLabelModal } from '../../components/shared';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { GrnPrintA4Modal } from '../../features/finance-hpp/GrnPrintA4Modal';
import { buildBatchThermalLabel, buildUnitThermalLabel } from '../../features/gudang-jadi/fgUiHelpers';
import { SuratJalanReturPrintModal } from '../../features/gudang-kain/SuratJalanReturPrintModal';
import { buildThermalLabelsForBatch } from '../../features/produksi-wip/SteamBatchHistoryCard';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { toWibDateKey } from '../../utils/formatters';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...s: string[]): string; resolve(...s: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(s: string): Promise<T> => (await import(/* @vite-ignore */ s)) as T;

describe('Batch 3 — Synchronous Print Portal, Dynamic Thermal Brand, Grade B No-Steam & Scanner/Audio Locks', () => {
  it('1. removes react-to-print from both print modals and uses synchronous #alora-print-portal with single @media print', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const thermalSrc = fs.readFileSync(path.join(srcRoot, 'components/shared/ThermalLabelModal.tsx'), 'utf8');
    const a4Src = fs.readFileSync(path.join(srcRoot, 'components/shared/PrintA4Modal.tsx'), 'utf8');
    const portalSrc = fs.readFileSync(path.join(srcRoot, 'components/shared/AloraPrintPortal.tsx'), 'utf8');
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');

    expect(thermalSrc).not.toContain('react-to-print');
    expect(a4Src).not.toContain('react-to-print');
    expect(thermalSrc).toContain('AloraPrintPortal');
    expect(thermalSrc).toContain('triggerSynchronousPrint');
    expect(a4Src).toContain('AloraPrintPortal');
    expect(a4Src).toContain('triggerSynchronousPrint');
    expect(portalSrc).toContain('window.print()');
    expect(portalSrc).toContain('alora-print-portal');
    expect(css.match(/@media\s+print\s*\{/g) ?? []).toHaveLength(1);
    expect(css).toContain('html[data-alora-print-portal="active"] body > *:not(#alora-print-portal)');
    expect(css).toContain('#alora-print-portal thead');
    expect(css).toContain('break-inside: avoid');
    expect(detectIosStandaloneWebApp()).toBe(false);
  });

  it('2. renders dynamic companyName on thermal stickers with truncation protection and safe standalone fallback', () => {
    const customHtml = renderToStaticMarkup(
      React.createElement(ThermalLabelModal, {
        open: true,
        companyName: 'CV Konveksi Nusantara Prima Tasikmalaya',
        items: [{ qrCode: 'ALR-R-000101', title: 'Polkadot Navy', subtitle: '80 Yd • RAK-A1', metaRight: '80 YD' }],
        onClose: () => undefined,
      }),
    );
    expect(customHtml).toContain('CV Konveksi Nusantara Prima Tasikmalaya');
    expect(customHtml).not.toContain('ALORA GARMENT');
    expect(customHtml).toContain('shrink-0');

    const lockupHtml = renderToStaticMarkup(
      React.createElement(AloraPrintBrandLockup, { variant: 'thermal', companyName: 'CV Test Panjang' }),
    );
    expect(lockupHtml).toContain('min-w-0 flex-1');
    expect(lockupHtml).toContain('break-words');
    expect(lockupHtml).not.toContain('truncate');
  });

  it('3. keeps clean GRADE A / GRADE B metadata and renders clean Cetak Label without steam or PDF/share clutter', () => {
    const state = createRichDemoAloraState();
    const gradeA = state.fgBatches.find((b) => b.grade === 'A')!;
    const gradeB = state.fgBatches.find((b) => b.grade === 'B')!;
    const spkA = state.spks.find((s) => s.id === gradeA.spkId);
    const spkB = state.spks.find((s) => s.id === gradeB.spkId);

    const lblA = buildBatchThermalLabel(gradeA, spkA, state.models.find((m) => m.id === spkA?.modelId));
    const lblB = buildBatchThermalLabel(gradeB, spkB, state.models.find((m) => m.id === spkB?.modelId));
    expect(lblA.metaRight).toBe('GRADE A');
    expect(lblA.isFinishedGoods).toBe(true);
    expect(lblA.thermalHandling).toBe('steam_cooldown');
    expect(lblB.metaRight).toBe('GRADE B');
    expect(lblB.isFinishedGoods).toBe(false);
    expect(lblB.thermalHandling).toBe('grade_b_direct');

    const steamA = buildThermalLabelsForBatch({
      batch: gradeA, units: [], spks: state.spks, spkMotifs: state.spkMotifs,
      models: state.models, fabricMotifs: state.fabricMotifs,
    });
    expect(steamA[0].metaRight).toBe('GRADE A');

    const steamB = buildThermalLabelsForBatch({
      batch: gradeB, units: [], spks: state.spks, spkMotifs: state.spkMotifs,
      models: state.models, fabricMotifs: state.fabricMotifs,
    });
    expect(steamB[0].thermalHandling).toBe('grade_b_direct');
    expect(steamB[0].metaRight).toBe('GRADE B');

    const modalGradeBHtml = renderToStaticMarkup(
      React.createElement(ThermalLabelModal, { open: true, items: [lblB], onClose: () => undefined }),
    );
    const modalGradeAHtml = renderToStaticMarkup(
      React.createElement(ThermalLabelModal, { open: true, items: [lblA], onClose: () => undefined }),
    );

    expect(modalGradeBHtml).toContain('GRADE B');
    expect(modalGradeAHtml).toContain('GRADE A');

    for (const html of [modalGradeBHtml, modalGradeAHtml]) {
      expect(html).toContain('Cetak Label');
      expect(html).toContain('Tutup');
      expect(html).not.toContain('TANPA UAP');
      expect(html).not.toContain('Grade B tanpa uap');
      expect(html).not.toContain('TEMPEL SETELAH UAP DINGIN');
      expect(html).not.toContain('TEMPEL PASCA UAP DINGIN');
      expect(html).not.toContain('PDF 50');
      expect(html).not.toContain('Bagikan');
      expect(html).not.toContain('Salin Tautan');
    }

    const perPcsBatch = state.fgBatches.find((b) => b.trackingMode === 'per_pcs' && b.grade === 'A');
    const unitA = perPcsBatch ? state.fgUnits.find((u) => u.batchId === perPcsBatch.id) : undefined;
    if (perPcsBatch && unitA) {
      const unitLbl = buildUnitThermalLabel(unitA, perPcsBatch);
      expect(unitLbl.thermalHandling).toBe('steam_cooldown');
    }
  });

  it('4. stamps Valuation A4 with WIB date & dynamic signatures and SJ Retur with dynamic company roleTitle', () => {
    const state = createInitialAloraState();
    const customState = {
      ...state,
      companySettings: { ...state.companySettings, companyName: 'CV Atelier Baru' },
      users: state.users.map((u) => (u.role === 'owner' ? { ...u, fullName: 'H. Ahmad Pemilik' } : u)),
    };
    const mem = new Map<string, string>([['alora_garment_sim_v1', JSON.stringify(customState)]]);
    const fakeStorage = {
      get length() { return mem.size; },
      key: (i: number) => Array.from(mem.keys())[i] ?? null,
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => { mem.set(k, v); },
      removeItem: (k: string) => { mem.delete(k); },
      clear: () => { mem.clear(); },
    };
    const origWindow = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, 'window', { value: { localStorage: fakeStorage }, configurable: true, writable: true });
    try {
      const report = calculateFactoryValuation({
        models: customState.models, motifs: customState.fabricMotifs, rolls: customState.fabricRolls,
        spks: customState.spks, spkMotifs: customState.spkMotifs, qcInspections: customState.qcInspections,
        fgBatches: customState.fgBatches, outboundLogs: customState.outboundLogs, customerReturns: customState.customerReturns,
        inventoryItems: customState.inventoryItems, inventoryTransactions: customState.inventoryTransactions,
        pieceRateLedger: customState.pieceRateLedger, wasteLogs: customState.wasteLogs,
      });
      const expectedWibCode = `VAL-${toWibDateKey(new Date().toISOString()).replace(/-/g, '')}`;
      const valHtml = renderToStaticMarkup(
        React.createElement(
          AloraStoreProvider,
          null,
          React.createElement(GrnPrintA4Modal, {
            open: true, report, assetRows: [], totalOnHandAndClaimRp: 0, isBalanced: true, onClose: () => undefined,
          }),
        ),
      );
      expect(valHtml).toContain(expectedWibCode);
      expect(valHtml).toContain('H. Ahmad Pemilik');
      expect(valHtml).not.toContain('Pak Salas');

      const sj = customState.suratJalanReturs[0] ?? {
        id: 'sj-b3', sjNumber: 'SJR-B3-01', supplierName: 'PT Kain', rollIds: [customState.fabricRolls[0].id],
        status: 'karantina_retur' as const, settlementType: 'pending' as const, settlementAmountRp: 0,
        createdAt: '2026-12-16T01:00:00+07:00', notes: 'Uji',
      };
      const sjHtml = renderToStaticMarkup(
        React.createElement(
          AloraStoreProvider,
          null,
          React.createElement(SuratJalanReturPrintModal, {
            sj, rolls: [customState.fabricRolls[0]],
            motifMap: new Map(customState.fabricMotifs.map((m) => [m.id, m])), onClose: () => undefined,
          }),
        ),
      );
      expect(sjHtml).toContain('Admin Gudang CV Atelier Baru');
      expect(sjHtml).not.toContain('Admin Gudang Alora');

      const a4Html = renderToStaticMarkup(
        React.createElement(
          AloraStoreProvider,
          null,
          React.createElement(PrintA4Modal, {
            open: true, documentTitle: 'Dokumen Uji', onClose: () => undefined,
            children: React.createElement('div', null, 'Isi'),
          }),
        ),
      );
      expect(a4Html).toContain('CV Atelier Baru');
    } finally {
      Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true });
    }
  });

  it('5. verifies HID freshness guard, ScannerModal submit lock, audio recovery & untouched Ringkas/Kaya Rp 0 baselines', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const hidSrc = fs.readFileSync(path.join(srcRoot, 'hooks/useHidScanner.ts'), 'utf8');
    const scannerSrc = fs.readFileSync(path.join(srcRoot, 'components/shared/ScannerModal.tsx'), 'utf8');
    const quickSrc = fs.readFileSync(path.join(srcRoot, 'features/auth/GlobalQrQuickModal.tsx'), 'utf8');
    const rejectSrc = fs.readFileSync(path.join(srcRoot, 'features/produksi-wip/CuttingRejectModal.tsx'), 'utf8');
    const audioSrc = fs.readFileSync(path.join(srcRoot, 'utils/scanAudio.ts'), 'utf8');

    expect(hidSrc).toContain('maxInterKeyMs * 2.5');
    expect(scannerSrc).toContain('isSubmitting?: boolean');
    expect(scannerSrc).toContain('Menyimpan...');
    expect(quickSrc).toContain('h-11 w-11');
    expect(quickSrc).toContain("e.key === 'Escape'");
    expect(rejectSrc).toContain('normalizeQrPayload(r.qrCode) === code');
    expect(audioSrc).toContain('onstatechange');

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
