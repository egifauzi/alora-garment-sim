import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { FgBatchMobileCards } from '../../features/gudang-jadi/FgBatchMobileCards';
import { FgOutboundFormCard } from '../../features/gudang-jadi/FgOutboundFormCard';
import { FgStockDesktopTable } from '../../features/gudang-jadi/FgStockDesktopTable';
import { FgStockFilterBar } from '../../features/gudang-jadi/FgUnitInspectorDrawer';
import { CuttingMatrixCard } from '../../features/produksi-wip/CuttingMatrixCard';
import { GradeBBatchPrintCard } from '../../features/produksi-wip/GradeBBatchPrintCard';
import { QcInProcessFormModal } from '../../features/produksi-wip/QcInProcessFormModal';
import { QcInProcessSamplingCard } from '../../features/produksi-wip/QcInProcessSamplingCard';
import { buildThermalLabelsForBatch } from '../../features/produksi-wip/SteamBatchHistoryCard';
import { applyScanInFgBatchOrUnits } from '../../store/fgActions';
import { applyRecordQcInProcessLog } from '../../store/qcInProcessActions';
import { applyRecordQcInspection } from '../../store/qcAndSteamActions';
import { applyWasteAndPermakHelpers } from '../../store/spkAndSewingActions';
import { normalizeQrPayload } from '../../utils/formatters';

interface NodeDirEntry {
  name: string;
  isDirectory(): boolean;
  isFile(): boolean;
}
interface NodeFsModule {
  readdirSync(dir: string, options: { withFileTypes: true }): NodeDirEntry[];
  readFileSync(filePath: string, encoding: 'utf8'): string;
}
interface NodePathModule {
  dirname(filePath: string): string;
  join(...segments: string[]): string;
  relative(from: string, to: string): string;
  resolve(...segments: string[]): string;
}
interface NodeUrlModule {
  fileURLToPath(url: string): string;
}

async function importNodeBuiltin<T>(specifier: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ specifier);
  return mod as T;
}

async function collectNonTestSrcFiles(): Promise<{
  fs: NodeFsModule;
  path: NodePathModule;
  srcRoot: string;
  files: string[];
}> {
  const [fs, path, url] = await Promise.all([
    importNodeBuiltin<NodeFsModule>('node:fs'),
    importNodeBuiltin<NodePathModule>('node:path'),
    importNodeBuiltin<NodeUrlModule>('node:url'),
  ]);
  const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '__tests__') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) files.push(full);
    }
  };
  walk(srcRoot);
  return { fs, path, srcRoot, files };
}

describe('Drift Fix Wave 2B — Floor UI (A2, A3 Cancelled Lock, A6 Grade B QR & Obral, A7 UI)', () => {
  it('A2: CuttingMatrixCard renders + Sisa Permak (m) and obligation caption with zero > 1 m gate', () => {
    const seed = createInitialAloraState();
    const spk = seed.spks[0];
    const motifsInSpk = seed.spkMotifs.filter((sm) => sm.spkId === spk.id);
    const produksi = seed.users.find((u) => u.role === 'admin_produksi')!;

    const html = renderToStaticMarkup(
      React.createElement(CuttingMatrixCard, {
        canWrite: true, activeSpk: spk, motifsInSpk,
        fabricMotifs: seed.fabricMotifs, fabricRolls: seed.fabricRolls, remnantPermakStocks: seed.remnantPermakStocks,
        onSaveCuttingBreakdown: () => ({ ok: true, message: 'OK' }), onFeedback: () => undefined,
      })
    );
    expect(html).toContain('+ Sisa Permak (m)');
    expect(html).toContain('Catat realisasi potong per ukuran beserta wajib input sisa kain layak pakai ke Cadangan Permak (meter) per motif.');
    expect(html).not.toMatch(/>\s*1\s*(?:m\b|meter)/i);

    const subMeterPermak = applyWasteAndPermakHelpers(seed, produksi, {
      kind: 'permak', motifId: seed.fabricMotifs[0].id, meters: 0.4, notes: 'Sisa gelar 0.4 meter',
    });
    expect(subMeterPermak.ok).toBe(true);
  });

  it('A3 Cancelled Lock: non-test src/ contains zero rework_pending or Sedang Rework status/badges', async () => {
    const { fs, path, srcRoot, files } = await collectNonTestSrcFiles();
    expect(files.length).toBeGreaterThan(0);
    const hits = files
      .filter((f) => /rework_pending|Sedang Rework/i.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(srcRoot, f));
    expect(hits).toEqual([]);
  });

  it('A6: GradeBBatchPrintCard renders Grade B • Obral + QR trigger, and Gudang Jadi labels Grade B as Obral while keeping Grade A plain', () => {
    let state = createInitialAloraState();
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;

    const emptyHtml = renderToStaticMarkup(
      React.createElement(GradeBBatchPrintCard, {
        spks: state.spks, spkMotifs: state.spkMotifs, models: state.models,
        fabricMotifs: state.fabricMotifs, fgBatches: state.fgBatches, onPrintThermalLabels: () => undefined,
      })
    );
    expect(emptyHtml).toContain('Batch Grade B &amp; Cetak Label QR (0)');
    expect(emptyHtml).toContain('stiker thermal');
    expect(emptyHtml).not.toContain('50×30mm');

    const qcRes = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: 'sew-002', buttoningAssignmentId: 'btn-002', passedGradeAPcs: 28,
      reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 1, gradeBJahitPcs: 1,
    });
    expect(qcRes.ok).toBe(true);
    state = qcRes.data!.next;

    const gradeBBatch = state.fgBatches.find((b) => b.grade === 'B')!;
    expect(gradeBBatch.batchQr).toMatch(/^ALR-B-\d+$/);

    const cardHtml = renderToStaticMarkup(
      React.createElement(GradeBBatchPrintCard, {
        spks: state.spks, spkMotifs: state.spkMotifs, models: state.models,
        fabricMotifs: state.fabricMotifs, fgBatches: state.fgBatches, onPrintThermalLabels: () => undefined,
      })
    );
    expect(cardHtml).toContain('Grade B • Obral');
    expect(cardHtml).toContain('Cetak QR');
    expect(cardHtml).toContain(gradeBBatch.batchQr);
    expect(cardHtml).toContain('<img');
    expect(cardHtml).toContain('data-motif-stack="2"');

    const labels = buildThermalLabelsForBatch({
      batch: gradeBBatch, units: [], spks: state.spks,
      spkMotifs: state.spkMotifs, models: state.models, fabricMotifs: state.fabricMotifs,
    });
    expect(labels).toHaveLength(1);
    expect(normalizeQrPayload(labels[0].qrCode)).toBe(gradeBBatch.batchQr);
    expect(labels[0].metaRight).toBe('GRADE B');
    expect(labels[0].isFinishedGoods).toBe(false);
    expect(labels[0].thermalHandling).toBe('grade_b_direct');

    state = applyScanInFgBatchOrUnits(state, gudang, { batchId: gradeBBatch.id, scannedQrs: [gradeBBatch.batchQr] }).data!.next;
    const spkMap = new Map(state.spks.map((s) => [s.id, s]));
    const spkMotifMap = new Map(state.spkMotifs.map((sm) => [sm.id, sm]));
    const modelMap = new Map(state.models.map((m) => [m.id, m]));
    const motifMap = new Map(state.fabricMotifs.map((m) => [m.id, m]));
    const readyBatches = state.fgBatches.filter((b) => b.status === 'in_stock' && b.inStockPcs > 0);
    const scannedGradeB = readyBatches.find((b) => b.grade === 'B')!;

    const desktopHtml = renderToStaticMarkup(
      React.createElement(FgStockDesktopTable, {
        viewMode: 'ready_stock', batches: readyBatches, fgUnits: state.fgUnits, pendingUnitCountByBatch: new Map(),
        spkMap, spkMotifMap, modelMap, motifMap, canWrite: true,
        onPrintBatch: () => undefined, onPrintUnits: () => undefined, onToggleInspect: () => undefined, onOpenScanIn: () => undefined,
      })
    );
    expect(desktopHtml).toContain('Grade B • Obral');
    expect(desktopHtml).toContain('>Grade A<');
    expect(desktopHtml).not.toContain('Grade A • Obral');

    const mobileHtml = renderToStaticMarkup(
      React.createElement(FgBatchMobileCards, {
        batches: readyBatches, fgUnits: state.fgUnits, spkMap, spkMotifMap, modelMap, motifMap, canWrite: true,
        onPrintBatch: () => undefined, onPrintUnits: () => undefined, onToggleInspect: () => undefined, onOpenScanIn: () => undefined,
      })
    );
    expect(mobileHtml).toContain('Grade B • Obral');
    expect(mobileHtml).not.toContain('Grade A • Obral');

    const filterBarHtml = renderToStaticMarkup(
      React.createElement(FgStockFilterBar, {
        search: '', onChangeSearch: () => undefined, gradeFilter: 'B', onChangeGradeFilter: () => undefined,
        modeFilter: 'ALL', onChangeModeFilter: () => undefined, canWrite: true, rackInput: '', onChangeRackInput: () => undefined,
      })
    );
    expect(filterBarHtml).toContain('Grade B (Obral)');

    const outboundHtml = renderToStaticMarkup(
      React.createElement(FgOutboundFormCard, {
        readyBatches, selectedBatchId: scannedGradeB.id, selectedBatch: scannedGradeB,
        spkMap, spkMotifMap, modelMap, motifMap, channel: 'Shopee', channelNote: '', batchQty: 1,
        inStockUnitsForSelected: [], onSelectBatch: () => undefined, onChangeChannel: () => undefined,
        onChangeChannelNote: () => undefined, onChangeBatchQty: () => undefined,
        onSubmitBatch: () => undefined, onOpenScanner: () => undefined, onFullRemainingClearance: () => undefined,
      })
    );
    expect(outboundHtml).toContain('Grade B • Obral');
    expect(outboundHtml).not.toContain('Grade A (Obral)');
  });

  it('A7 UI: QcInProcessSamplingCard gates + Catat Sampling QC to admin_produksi and renders motif thumbnails & logged rows', () => {
    const initial = createInitialAloraState();
    const produksi = initial.users.find((u) => u.role === 'admin_produksi')!;
    const res = applyRecordQcInProcessLog(initial, produksi, {
      spkMotifId: 'spkm-001-polka', sewingAssignmentId: 'sew-001',
      sampledPcs: 5, passedPcs: 4, defectPcs: 1,
      actionNote: 'Dikembalikan ke penjahit untuk perbaikan jahitan',
      notes: 'Cek kerah 5 pcs sampel',
    });
    expect(res.ok).toBe(true);
    const next = res.data!.next;
    const entry = res.data!.entry;

    const baseProps = {
      spks: next.spks, spkMotifs: next.spkMotifs, models: next.models,
      fabricMotifs: next.fabricMotifs, workers: next.workers,
      sewingAssignments: next.sewingAssignments, qcInProcessLogs: next.qcInProcessLogs,
      onRecordQcInProcessLog: () => ({ ok: true, message: 'OK', data: entry }),
      onFeedback: () => undefined,
    };

    const prodHtml = renderToStaticMarkup(React.createElement(QcInProcessSamplingCard, { ...baseProps, canWrite: true }));
    expect(prodHtml).toContain('+ Catat Sampling QC');
    expect(prodHtml).toContain('SPK-2612-001');
    expect(prodHtml).toContain('5 Pcs');
    expect(prodHtml).toContain('4 OK');
    expect(prodHtml).toContain('1 Temuan');
    expect(prodHtml).toContain('Dikembalikan ke penjahit untuk perbaikan jahitan');
    expect(prodHtml).toContain('Cek kerah 5 pcs sampel');
    expect(prodHtml).toContain('<img');
    expect(prodHtml).toContain('data-motif-stack="2"');

    const readOnlyHtml = renderToStaticMarkup(React.createElement(QcInProcessSamplingCard, { ...baseProps, canWrite: false }));
    expect(readOnlyHtml).not.toContain('+ Catat Sampling QC');
    expect(readOnlyHtml).toContain('SPK-2612-001');
    expect(readOnlyHtml).toContain('Dikembalikan ke penjahit untuk perbaikan jahitan');

    const modalHtml = renderToStaticMarkup(
      React.createElement(QcInProcessFormModal, { ...baseProps, open: true, onClose: () => undefined })
    );
    expect(modalHtml).toContain('role="dialog"');
    expect(modalHtml).toContain('<img');
    expect(modalHtml).toContain('Tindak Lanjut Sampling');
  });
});
