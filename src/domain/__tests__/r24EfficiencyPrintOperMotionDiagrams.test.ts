import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { detectIosStandaloneWebApp } from '../../components/shared/AloraPrintPortal';
import { PrintA4Modal } from '../../components/shared/PrintA4Modal';
import { ThermalLabelModal, type ThermalLabelPreset } from '../../components/shared/ThermalLabelModal';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { WholeSystemFlowModal } from '../../features/dashboard/WholeSystemFlowModal';
import { WholeSystemUseCaseSvgView } from '../../features/dashboard/WholeSystemUseCaseSvgView';
import { FgOutboundFormCard } from '../../features/gudang-jadi/FgOutboundFormCard';
import { QcInProcessFormModal } from '../../features/produksi-wip/QcInProcessFormModal';
import { QcQueueSidebar } from '../../features/produksi-wip/QcQueueSidebar';
import { SewingAssignmentsCard } from '../../features/produksi-wip/SewingAssignmentsCard';
import { TabBagiGarapanKancing } from '../../features/produksi-wip/TabBagiGarapanKancing';
import { TabFinalQcSortir } from '../../features/produksi-wip/TabFinalQcSortir';
import { TabSteamSerahTerima } from '../../features/produksi-wip/TabSteamSerahTerima';
import { applyTransferSewingWork } from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { getCachedFactoryValuation } from '../../store/valuationMemoCache';
import type { AuditLogEntry, QcInProcessLog } from '../../types';
import { buildMonochromeRasterPdf, mmToPt } from '../../utils/pdfBinaryWriter';
import { THERMAL_PDF_SPECS } from '../../utils/thermalPdfShare';
import { getRemainingSewingQuota, getUninspectedAssignmentPcs } from '../quotaGuards';
import { getReconciledAssetDisplayBuckets } from '../valuationEngine';

interface NodeDirent { name: string; isDirectory(): boolean; }
interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; readdirSync(p: string, opts: { withFileTypes: true }): NodeDirent[]; }
interface NodePath { dirname(p: string): string; resolve(...parts: string[]): string; join(...parts: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;
async function getNodeTools() {
  const [fs, path, url] = await Promise.all([
    importNode<NodeFs>('node:fs'), importNode<NodePath>('node:path'), importNode<NodeUrl>('node:url'),
  ]);
  const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
  return { fs, path, srcRoot, readSrc: (rel: string): string => fs.readFileSync(path.join(srcRoot, rel), 'utf8') };
}

const origWindow = (globalThis as { window?: unknown }).window;
const origNavigator = globalThis.navigator;
const noop = () => undefined;
const okRes = () => ({ ok: true as const, message: 'OK' });
const prodBase = (d: AloraDataset) => ({
  spks: d.spks, spkMotifs: d.spkMotifs, models: d.models, fabricMotifs: d.fabricMotifs, workers: d.workers,
});

function setBrowserEnv(winValue: unknown, navValue: unknown): void {
  if (winValue === undefined) delete (globalThis as { window?: unknown }).window;
  else Object.defineProperty(globalThis, 'window', { configurable: true, value: winValue });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: navValue });
}

function extractThermalFooter(html: string): string {
  const idx = html.lastIndexOf('border-t border-alora-border bg-alora-linen');
  expect(idx).toBeGreaterThan(-1);
  return html.slice(idx);
}

afterEach(() => { setBrowserEnv(origWindow, origNavigator); });

describe('R24 Regression Suite: Print PDF/iOS, Oper & QC Preventive, Efficiency, Cache, Motion & Vector SVG Diagrams', () => {
  describe('K1. Adaptive iOS Standalone Thermal PDF Share + A4 Safari Guide', () => {
    it('builds valid %PDF-1.4 bytes with exact physical /MediaBox for all 4 thermal sizes (50x30, 40x30, 60x40, 100x50)', () => {
      const presets: readonly ThermalLabelPreset[] = ['50x30', '40x30', '60x40', '100x50'];
      const decoder = new TextDecoder('latin1');
      for (const preset of presets) {
        const spec = THERMAL_PDF_SPECS[preset];
        const rows = new Uint8Array(Math.ceil(spec.widthPx / 8) * spec.heightPx);
        const bytes = buildMonochromeRasterPdf([{
          widthPx: spec.widthPx, heightPx: spec.heightPx, widthMm: spec.widthMm, heightMm: spec.heightMm, bitPackedRows: rows,
        }]);
        const text = decoder.decode(bytes);
        expect(text.startsWith('%PDF-1.4\n')).toBe(true);
        expect(text).toContain(`/MediaBox [0 0 ${mmToPt(spec.widthMm).toFixed(2)} ${mmToPt(spec.heightMm).toFixed(2)}]`);
        expect(text).toContain(`/Width ${spec.widthPx} /Height ${spec.heightPx}`);
        expect(text).toContain('/ColorSpace /DeviceGray /BitsPerComponent 1');
        expect(text).toContain('%%EOF');
      }
    });

    it('renders 2-button ThermalLabelModal footer on SSR/Safari/Desktop/Android, swaps only primary on iOS standalone, and shows Safari guide on PrintA4Modal', () => {
      const sampleItems = [{
        qrCode: 'ALR-B-00210', title: 'Safira Gamis', subtitle: 'SPK-2612-001 • 4 Pcs (M)', metaRight: 'GRADE A', isFinishedGoods: true,
      }];
      const nonStandaloneEnvs: ReadonlyArray<{ win: unknown; nav: unknown }> = [
        { win: undefined, nav: origNavigator },
        { win: { matchMedia: () => ({ matches: false }) }, nav: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) Safari/605.1.15' } },
        { win: { matchMedia: () => ({ matches: false }) }, nav: { standalone: false, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1' } },
        { win: { matchMedia: () => ({ matches: false }) }, nav: { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0.0.0 Mobile Safari/537.36' } },
      ];
      for (const env of nonStandaloneEnvs) {
        setBrowserEnv(env.win, env.nav);
        expect(detectIosStandaloneWebApp()).toBe(false);
        const html = renderToStaticMarkup(React.createElement(ThermalLabelModal, { open: true, items: sampleItems, onClose: noop }));
        const footer = extractThermalFooter(html);
        expect(footer.match(/<button\b/g) ?? []).toHaveLength(2);
        expect(footer).toContain('Tutup');
        expect(footer).toContain('Cetak Label');
        expect(html).not.toMatch(/Bagikan|TANPA UAP|TEMPEL SETELAH UAP DINGIN/);
      }

      setBrowserEnv({ matchMedia: () => ({ matches: true }) }, { standalone: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)' });
      expect(detectIosStandaloneWebApp()).toBe(true);

      const iosThermalHtml = renderToStaticMarkup(React.createElement(ThermalLabelModal, { open: true, items: sampleItems, onClose: noop }));
      const iosFooter = extractThermalFooter(iosThermalHtml);
      expect(iosFooter.match(/<button\b/g) ?? []).toHaveLength(2);
      expect(iosFooter).toContain('Tutup');
      expect(iosFooter).toContain('Bagikan untuk Cetak');
      expect(iosThermalHtml).not.toMatch(/Cetak Label|TANPA UAP|TEMPEL SETELAH UAP DINGIN/);

      const iosA4Html = renderToStaticMarkup(
        React.createElement(AloraStoreProvider, null, React.createElement(PrintA4Modal, {
          open: true, documentTitle: 'Surat Jalan Uji R24', onClose: noop, children: React.createElement('p', null, 'Isi A4'),
        })),
      );
      const iosA4Footer = extractThermalFooter(iosA4Html);
      expect(iosA4Footer.match(/<button\b/g) ?? []).toHaveLength(2);
      expect(iosA4Footer).toContain('Tutup');
      expect(iosA4Footer).toContain('Bagikan untuk Cetak');
      expect(iosA4Html).not.toMatch(/Cetak Dokumen A4|Buka di Safari|PDF /);
    });
  });

  describe('K2. Oper Conservation, 3 Screenshot Fixes & Preventive 1-Tap QC In-Process', () => {
    it('preserves cutting quota, Oper Keluar / Hasil Oper lineage, and Rp 0 drift on applyTransferSewingWork', () => {
      const initial = createInitialAloraState();
      const produksi = initial.users.find((u) => u.role === 'admin_produksi')!;
      const sourceBefore = initial.sewingAssignments.find((s) => s.id === 'sew-002')!;
      const motif = initial.spkMotifs.find((m) => m.id === sourceBefore.spkMotifId)!;
      const quotaBefore = getRemainingSewingQuota(motif, initial.sewingAssignments);
      const netBefore = initial.sewingAssignments.filter((s) => s.spkMotifId === motif.id).reduce((s, a) => s + (a.assignedPcs - a.returnedUnsewnPcs), 0);

      const res = applyTransferSewingWork(initial, produksi, {
        sourceAssignmentId: sourceBefore.id, targetWorkerId: 'wrk-asep', transferPcs: 10, transferSizeBreakdown: { M: 10 }, notes: 'Oper uji R24',
      });
      expect(res.ok).toBe(true);
      const next = res.data!;
      const sourceAfter = next.sewingAssignments.find((s) => s.id === sourceBefore.id)!;
      const child = next.sewingAssignments.find((s) => s.transferredFromId === sourceBefore.id)!;
      expect(sourceAfter.returnedUnsewnPcs).toBe(sourceBefore.returnedUnsewnPcs + 10);
      expect(sourceAfter.assignedPcs - sourceAfter.returnedUnsewnPcs).toBe(25);
      expect(child).toMatchObject({ workerId: 'wrk-asep', assignedPcs: 10, returnedUnsewnPcs: 0, transferredFromId: sourceBefore.id });
      expect(getRemainingSewingQuota(motif, next.sewingAssignments)).toBe(quotaBefore);
      expect(next.sewingAssignments.filter((s) => s.spkMotifId === motif.id).reduce((s, a) => s + (a.assignedPcs - a.returnedUnsewnPcs), 0)).toBe(netBefore);

      const report = getCachedFactoryValuation(next);
      expect(report.conservationDriftExactRp).toBe(0);
      expect(getReconciledAssetDisplayBuckets(report).totalFactoryAssetRp).toBe(18_074_200);
    });

    it('verifies mobile SewingAssignmentsCard, QcQueueSidebar, QcInProcessFormModal, TabBagiGarapanKancing & 48px opaque edge masks', async () => {
      const { readSrc } = await getNodeTools();
      const [indexCssSrc, qcInProcessModalSrc, tabBagiKancingSrc, horizontalSliderSrc, aloraSubTabBarSrc] = [
        readSrc('index.css'), readSrc('features/produksi-wip/QcInProcessFormModal.tsx'),
        readSrc('features/produksi-wip/TabBagiGarapanKancing.tsx'),
        readSrc('components/shared/HorizontalScrollSlider.tsx'), readSrc('components/shared/AloraSubTabBar.tsx'),
      ];
      const state = createInitialAloraState();
      const sa = state.sewingAssignments.find((s) => s.id === 'sew-002')!;
      const defectLog: QcInProcessLog = {
        id: 'qcip-r24-1', spkId: sa.spkId, spkMotifId: sa.spkMotifId, sewingAssignmentId: sa.id,
        workerId: sa.workerId, sampledPcs: 5, passedPcs: 2, defectPcs: 3,
        actionNote: 'Dikembalikan ke penjahit untuk perbaikan jahitan',
        inspectedAt: '2026-12-10T10:00:00+07:00', loggedByName: 'Admin Produksi', loggedByRole: 'admin_produksi',
      };

      const sewCardHtml = renderToStaticMarkup(React.createElement(SewingAssignmentsCard, {
        ...prodBase(state), canWrite: true, sewingAssignments: state.sewingAssignments,
        qcInspections: state.qcInspections, qcInProcessLogs: [defectLog], onOpenTransfer: noop, onOpenQuickSampling: noop,
      }));
      const mobileBlock = sewCardHtml.split('hidden lg:block')[0];
      expect(mobileBlock).toMatch(/whitespace-nowrap[^>]*>SPK-/);
      expect(mobileBlock).not.toContain('• Belum QC');
      expect(mobileBlock).toContain('Cek QC');
      expect(mobileBlock).toContain('Oper');
      expect(mobileBlock).toContain('Temuan QC: 3 Pcs');

      const queueRows = state.sewingAssignments.map((assignment) => ({
        assignment, uninspectedPcs: getUninspectedAssignmentPcs(assignment, state.qcInspections),
      }));
      const sidebarReadOnlyHtml = renderToStaticMarkup(React.createElement(QcQueueSidebar, {
        ...prodBase(state), canWrite: false, rows: queueRows, qcInProcessLogs: [defectLog], onSelect: noop,
      }));
      expect(sidebarReadOnlyHtml).toContain('Pantau: 3 Temuan');
      expect(sidebarReadOnlyHtml).not.toContain('<button');

      const qcipModalHtml = renderToStaticMarkup(React.createElement(QcInProcessFormModal, {
        ...prodBase(state), open: true, initialAssignment: sa, sewingAssignments: state.sewingAssignments,
        onRecordQcInProcessLog: okRes, onFeedback: noop, onClose: noop,
      }));
      const [noSpk, noWorker] = [state.spks.find((s) => s.id === sa.spkId)!.spkCode, state.workers.find((w) => w.id === sa.workerId)!.fullName];
      for (const token of [noSpk, noWorker, 'Semua OK', 'Ada Temuan']) expect(qcipModalHtml).toContain(token);
      expect(qcInProcessModalSrc).not.toContain('\u2014');

      expect(tabBagiKancingSrc).toMatch(/<QcInProcessSamplingCard[\s\S]*afterServerConfirm=\{afterServerConfirm\}/);
      const tabBagiHtml = renderToStaticMarkup(React.createElement(TabBagiGarapanKancing, {
        ...prodBase(state), canWrite: true, sewingAssignments: state.sewingAssignments,
        buttoningAssignments: state.buttoningAssignments, qcInProcessLogs: [defectLog],
        qcInspections: state.qcInspections, pieceRateLedger: state.pieceRateLedger,
        onOpenWorkerModal: noop, onAssignSewing: okRes, onTransferSewing: okRes,
        onAssignButtoning: okRes, onRecordQcInProcessLog: okRes, onFeedback: noop,
      }));
      expect(tabBagiHtml).toMatch(/Ke Proses Kancing[\s\S]*rounded-full bg-alora-navy[^>]*>5</);

      expect(horizontalSliderSrc).toContain('isolate relative flex min-w-0 items-center');
      expect(horizontalSliderSrc).toContain('z-10 w-3');
      expect(horizontalSliderSrc).not.toContain('z-30');
      expect(aloraSubTabBarSrc).toContain('alora-subtab-fade-left');
      expect(aloraSubTabBarSrc).toContain('alora-subtab-shell isolate relative');
      expect(aloraSubTabBarSrc).not.toContain('z-30');
      expect(indexCssSrc).toMatch(/\.alora-subtab-shell\s*\{[^}]*isolation:\s*isolate;/);
      expect(indexCssSrc).toMatch(/\.alora-subtab-chevron\s*\{[^}]*position:\s*relative;[^}]*flex-shrink:\s*0;/);
    });
  });

  describe('K3. Efficiency, Valuation Memo Cache, Motion/Skeleton, Vector SVG Diagrams & Hygiene', () => {
    it('enforces Steam/QC/Outbound/GRN efficiency UX contracts', async () => {
      const { readSrc } = await getNodeTools();
      const [tabFinalQcSrc, qcPostSaveSrc, fgOutboundTabSrc, fabricGrnPanelSrc, gudangKainPageSrc] = [
        readSrc('features/produksi-wip/TabFinalQcSortir.tsx'), readSrc('features/produksi-wip/QcPostSaveActions.tsx'),
        readSrc('features/gudang-jadi/FgOutboundTab.tsx'),
        readSrc('features/gudang-kain/FabricGrnPanel.tsx'), readSrc('features/gudang-kain/GudangKainPage.tsx'),
      ];
      const kaya = createRichDemoAloraState();
      const steamHtml = renderToStaticMarkup(React.createElement(TabSteamSerahTerima, {
        ...prodBase(kaya), canWrite: true, qcInspections: kaya.qcInspections, steamEntries: kaya.steamEntries,
        fgBatches: kaya.fgBatches, fgUnits: kaya.fgUnits, rejectRecords: kaya.rejectRecords,
        onRecordSteamHandover: okRes, onPrintThermalLabels: noop, onFeedback: noop,
      }));
      const idxHistory = steamHtml.indexOf('Batch Serah Terima Gudang Jadi');
      const idxReject = steamHtml.search(/Area Reject &amp; (Tindak Lanjut|Disposisi) Fisik/);
      const idxLegacyDetails = steamHtml.indexOf('Penerbitan Label Manual Susulan');
      expect(idxHistory).toBeGreaterThan(-1);
      expect(idxReject).toBeGreaterThan(idxHistory);
      expect(idxLegacyDetails).toBeGreaterThan(idxReject);
      expect(steamHtml).toContain('<details');

      expect(qcPostSaveSrc).toContain('Pilih Garapan Berikutnya');
      expect(tabFinalQcSrc).toMatch(/inlineSavedSummary[\s\S]*QcPostSaveActions/);
      const qcProps = {
        ...prodBase(kaya), sewingAssignments: kaya.sewingAssignments, buttoningAssignments: kaya.buttoningAssignments,
        qcInProcessLogs: kaya.qcInProcessLogs, qcInspections: kaya.qcInspections, pieceRateLedger: kaya.pieceRateLedger,
        remnantPermakStocks: kaya.remnantPermakStocks, customerReturns: kaya.customerReturns,
        fgBatches: kaya.fgBatches, fgUnits: kaya.fgUnits, selectedSpkMotifId: 'spkm-k001-polka',
        onRecordQcInspection: okRes, onResolveCustomerReturnQc: okRes, onPrintThermalLabels: noop, onFeedback: noop,
      };
      const qcWriteHtml = renderToStaticMarkup(React.createElement(TabFinalQcSortir, { ...qcProps, canWrite: true }));
      const qcReadHtml = renderToStaticMarkup(React.createElement(TabFinalQcSortir, { ...qcProps, canWrite: false }));
      expect(qcWriteHtml).toContain('Pilih Garapan Berikutnya');
      expect(qcWriteHtml).toMatch(/<details[^>]*>[\s\S]*Daftar Cetak Ulang Batch Grade B/);
      expect(qcReadHtml).not.toContain('Daftar Cetak Ulang Batch Grade B');

      expect(fgOutboundTabSrc).not.toContain("setChannelNote('')");
      const readyBatches = kaya.fgBatches.filter((b) => b.status === 'in_stock' && b.inStockPcs > 0);
      const outboundProps = {
        readyBatches, selectedBatchId: readyBatches[0].id, selectedBatch: readyBatches[0],
        spkMap: new Map(kaya.spks.map((s) => [s.id, s])), spkMotifMap: new Map(kaya.spkMotifs.map((m) => [m.id, m])),
        modelMap: new Map(kaya.models.map((m) => [m.id, m])), motifMap: new Map(kaya.fabricMotifs.map((m) => [m.id, m])),
        channel: 'Shopee / TikTok', batchQty: 1, inStockUnitsForSelected: [],
        onSelectBatch: noop, onChangeChannel: noop, onChangeChannelNote: noop,
        onChangeBatchQty: noop, onSubmitBatch: noop, onOpenScanner: noop, onFullRemainingClearance: noop,
      };
      expect(renderToStaticMarkup(React.createElement(FgOutboundFormCard, { ...outboundProps, channelNote: 'Resi SPX-9901' }))).toContain('Bersihkan');
      expect(renderToStaticMarkup(React.createElement(FgOutboundFormCard, { ...outboundProps, channelNote: '   ' }))).not.toContain('Bersihkan');

      expect(fabricGrnPanelSrc).toContain('onJumpToScanIn');
      expect(fabricGrnPanelSrc).toContain('Lanjut Scan Masuk Rak');
      expect(gudangKainPageSrc).toMatch(/<FabricGrnPanel[\s\S]*onJumpToScanIn=/);
    });

    it('caches getCachedFactoryValuation across 14 ledger arrays, ignores metadata mutations, and locks Ringkas & Kaya baselines', () => {
      const ringkas = createInitialAloraState();
      const r1 = getCachedFactoryValuation(ringkas);
      expect(getCachedFactoryValuation(ringkas)).toBe(r1);
      const dummyAudit: AuditLogEntry = {
        id: 'aud-r24-meta', actorName: 'Owner', actorRole: 'owner', actionCode: 'META_CHECK',
        entityType: 'system', entityId: 'meta-1', summary: 'Non-ledger check', createdAt: '2026-12-10T10:00:00+07:00',
      };
      const dummyQcIp: QcInProcessLog = {
        id: 'qcip-r24-meta', spkId: 'spk-2026-001', spkMotifId: 'spkm-001-polka',
        sampledPcs: 5, passedPcs: 5, defectPcs: 0, actionNote: 'Sesuai standar, lanjut jahit',
        inspectedAt: '2026-12-10T10:05:00+07:00', loggedByName: 'Admin Produksi', loggedByRole: 'admin_produksi',
      };
      const metaChanged: AloraDataset = {
        ...ringkas, auditLogs: [dummyAudit, ...ringkas.auditLogs], qcInProcessLogs: [dummyQcIp, ...ringkas.qcInProcessLogs],
      };
      expect(getCachedFactoryValuation(metaChanged)).toBe(r1);
      expect(getCachedFactoryValuation({ ...ringkas, wasteLogs: [...ringkas.wasteLogs] })).not.toBe(r1);
      expect(getReconciledAssetDisplayBuckets(r1).totalFactoryAssetRp).toBe(18_074_200);
      expect(r1.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(150);
      expect(r1.conservationDriftExactRp).toBe(0);

      const kaya = createRichDemoAloraState();
      const k1 = getCachedFactoryValuation(kaya);
      expect(getCachedFactoryValuation({ ...kaya, auditLogs: [dummyAudit, ...kaya.auditLogs] })).toBe(k1);
      expect(getReconciledAssetDisplayBuckets(k1).totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
      expect(k1.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(RICH_DEMO_TOTAL_CUT_PCS);
      expect(k1.conservationDriftExactRp).toBe(0);
    });

    it('guards Atelier boot screen, filament, live sync footer, single reduced-motion/print CSS, SVG diagrams & <=400-line hygiene', async () => {
      const { fs, path, srcRoot, readSrc } = await getNodeTools();
      const [appSrc, appShellSrc, indexCssSrc] = [readSrc('App.tsx'), readSrc('features/auth/AppShell.tsx'), readSrc('index.css')];

      for (const token of ['data-testid="atelier-boot-plaque"', 'alora-glass-dark', 'alora-data-load-bar-active', 'alora-skeleton', 'doneSplashTrigger', 'POST_SPLASH_SHIELD_MS']) {
        expect(appSrc).toContain(token);
      }
      for (const token of ["cloudStatus === 'booting' || cloudStatus === 'saving' || isModuleTransitioning", 'data-loading-active="true"', 'data-testid="cloud-ledger-live-footer"', 'alora-confirm-flash']) {
        expect(appShellSrc).toContain(token);
      }
      expect(indexCssSrc.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)/g) ?? []).toHaveLength(1);
      expect(indexCssSrc.match(/@media\s+print\s*\{/g) ?? []).toHaveLength(1);
      expect(indexCssSrc).toMatch(/@media\s*\(max-width:\s*767px\)\s*\{[\s\S]*?\.max-h-72[\s\S]*?\.max-h-\\\[460px\\\][\s\S]*?max-height:\s*none\s*!important;/);

      const noStoreHtml = renderToStaticMarkup(React.createElement(WholeSystemFlowModal, { open: true, onClose: noop }));
      expect(noStoreHtml).toMatch(/<svg[\s\S]*viewBox="0 0 1160 796"/);
      expect(noStoreHtml).toContain('Peta Peran &amp; Tugas');
      expect(noStoreHtml).not.toContain('Cetak Diagram A4');
      const withStoreHtml = renderToStaticMarkup(React.createElement(AloraStoreProvider, null, React.createElement(WholeSystemFlowModal, { open: true, onClose: noop })));
      expect(withStoreHtml).toContain('<svg');
      expect(withStoreHtml).toContain('Cetak Diagram A4');
      const useCaseSvgHtml = renderToStaticMarkup(React.createElement(WholeSystemUseCaseSvgView));
      expect(useCaseSvgHtml).toMatch(/<svg[\s\S]*viewBox="0 0 1120 716"/);
      expect(useCaseSvgHtml).toContain('6 AKTOR LOGIN (SIM)');
      expect(useCaseSvgHtml).toContain('4 MITRA FISIK (TANPA AKUN)');

      const violations: string[] = [];
      const walk = (dir: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
            const lineCount = fs.readFileSync(full, 'utf8').split('\n').length;
            if (lineCount > 400) violations.push(`${full.slice(srcRoot.length + 1)} (${lineCount} lines)`);
          }
        }
      };
      walk(srcRoot);
      expect(violations).toEqual([]);
    });
  });
});
