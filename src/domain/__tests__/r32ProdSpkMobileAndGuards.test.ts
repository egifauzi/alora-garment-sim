import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { CuttingMatrixCard } from '../../features/produksi-wip/CuttingMatrixCard';
import { GradeBBatchPrintCard } from '../../features/produksi-wip/GradeBBatchPrintCard';
import { QcPostSaveActions } from '../../features/produksi-wip/QcPostSaveActions';
import { SewingAssignmentsCard } from '../../features/produksi-wip/SewingAssignmentsCard';
import { TabMejaGelarCutting } from '../../features/produksi-wip/TabMejaGelarCutting';
import { buildSpkMonitoringRows } from '../../features/spk-koordinator/spkMetricsHelper';
import { SpkMonitoringDesktopCards } from '../../features/spk-koordinator/SpkMonitoringDesktopCards';
import { SpkMonitoringMobileCard } from '../../features/spk-koordinator/SpkMonitoringMobileCard';
import { buildSpkCancelEligibilityDataset } from '../../features/spk-koordinator/spkActiveDialogState';
import type { ActionResult, FabricRoll, ProductionSpk, SpkMotifItem, WasteLog } from '../../types';
import { formatSpkPausedDaysBadge } from '../../utils/formatters';
import { findNodes, fireChange, getTreeText, mountReactTree } from './reactTestHost';

interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...s: string[]): string; resolve(...s: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;
const getReadSrc = async () => {
  const [fs, path, url] = await Promise.all([
    importNode<NodeFs>('node:fs'),
    importNode<NodePath>('node:path'),
    importNode<NodeUrl>('node:url'),
  ]);
  const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
  return (rel: string) => fs.readFileSync(path.join(srcRoot, rel), 'utf8');
};

const noop = () => undefined;
const okRes = (): ActionResult => ({ ok: true, message: 'OK' });
const failRoll = (): ActionResult<FabricRoll> => ({ ok: false, message: 'noop' });
const failWaste = (): ActionResult<WasteLog> => ({ ok: false, message: 'noop' });

describe('R32 — Produksi & SPK Mobile Bars, Jump Slider, A-40/43/44/48/52', () => {
  it('1. TabMejaGelarCutting uses HorizontalScrollSlider for jump bar and filters droppedAt motifs (A-52)', async () => {
    const readSrc = await getReadSrc();
    const src = readSrc('features/produksi-wip/TabMejaGelarCutting.tsx');
    expect(src).toContain('<HorizontalScrollSlider');
    expect(src).toContain('fadeBg="white"');
    expect(src).toContain('min-h-11');
    expect(src).toContain('sm:min-h-9');
    expect(src).toContain('!sm.droppedAt');

    const seed = createInitialAloraState();
    const prod = seed.users.find((u) => u.role === 'admin_produksi')!;
    const spk = seed.spks[0];
    const [mActive, mDropped] = seed.fabricMotifs;
    const smActive: SpkMotifItem = {
      ...seed.spkMotifs[0],
      id: 'sm-r32-active',
      spkId: spk.id,
      motifId: mActive.id,
      sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 },
      totalCutPcs: 0,
      droppedAt: undefined,
    };
    const smDropped: SpkMotifItem = {
      ...smActive,
      id: 'sm-r32-dropped',
      motifId: mDropped.id,
      droppedAt: '2026-12-18T09:00:00+07:00',
    };

    const html = renderToStaticMarkup(
      React.createElement(TabMejaGelarCutting, {
        canWrite: true,
        currentUser: prod,
        spks: [spk],
        spkMotifs: [smActive, smDropped],
        models: seed.models,
        fabricMotifs: [mActive, mDropped],
        fabricRolls: seed.fabricRolls,
        remnantPermakStocks: seed.remnantPermakStocks,
        wasteLogs: [],
        onFlagDefectiveRoll: failRoll,
        onSaveCuttingBreakdown: okRes,
        onLogPermakManual: okRes,
        onLogWasteMajun: failWaste,
        onMarkWasteSold: okRes,
        onFeedback: noop,
      }),
    );
    expect(html).toContain('aria-label="Lompat ke bagian Meja Gelar dan Cutting"');
    expect(html).toContain('Matriks Cutting');
    expect(html).toContain('Roll SPK');
    expect(html).toContain('Permak &amp; Majun');
    const matrixStart = html.indexOf('id="alora-cutting-matrix"');
    const rollsStart = html.indexOf('id="alora-cutting-rolls"');
    expect(matrixStart).toBeGreaterThan(-1);
    expect(rollsStart).toBeGreaterThan(matrixStart);
    const matrixHtml = html.slice(matrixStart, rollsStart);
    expect(matrixHtml).toContain(mActive.motifName);
    expect(matrixHtml).not.toContain(mDropped.motifName);
  });

  it('2. A-52: CuttingMatrixCard shows amber pre-submit warning when netUsedYards === 0 and draft pcs > 0', () => {
    const seed = createInitialAloraState();
    const spk: ProductionSpk = { ...seed.spks[0], id: 'spk-r32-zero', status: 'planned' };
    const motif = seed.fabricMotifs[0];
    const sm: SpkMotifItem = {
      ...seed.spkMotifs[0],
      id: 'sm-r32-zero',
      spkId: spk.id,
      motifId: motif.id,
      sizeCutBreakdown: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 },
      totalCutPcs: 0,
      droppedAt: undefined,
    };

    const treeNoRoll = mountReactTree(
      React.createElement(CuttingMatrixCard, {
        canWrite: true,
        activeSpk: spk,
        motifsInSpk: [sm],
        fabricMotifs: [motif],
        fabricRolls: [],
        remnantPermakStocks: [],
        onSaveCuttingBreakdown: okRes,
        onFeedback: noop,
      }),
    );
    expect(getTreeText(treeNoRoll.root)).not.toContain('0 Yard terpakai');
    const mobileS = findNodes(treeNoRoll.root, (n) => n.type === 'input' && n.props.id === `cut-mobile-${sm.id}-S`)[0];
    fireChange(mobileS, '12');
    expect(getTreeText(treeNoRoll.root)).toContain('0 Yard terpakai');
    expect(getTreeText(treeNoRoll.root)).toContain('12 Pcs');
    const amberBanners = findNodes(
      treeNoRoll.root,
      (n) => n.type === 'div' && n.props.role === 'status' && String(n.props.className ?? '').includes('bg-alora-warning-soft'),
    );
    expect(amberBanners.length).toBeGreaterThanOrEqual(2);
    treeNoRoll.unmount();

    const usableRoll: FabricRoll = {
      ...seed.fabricRolls[0],
      id: 'roll-r32-ok',
      spkId: spk.id,
      motifId: motif.id,
      status: 'issued_to_cutting',
      yardInitial: 50,
      yardUsedInSpk: 50,
      yardReturned: 0,
    };
    const treeWithRoll = mountReactTree(
      React.createElement(CuttingMatrixCard, {
        canWrite: true,
        activeSpk: spk,
        motifsInSpk: [sm],
        fabricMotifs: [motif],
        fabricRolls: [usableRoll],
        remnantPermakStocks: [],
        onSaveCuttingBreakdown: okRes,
        onFeedback: noop,
      }),
    );
    const mobileS2 = findNodes(treeWithRoll.root, (n) => n.type === 'input' && n.props.id === `cut-mobile-${sm.id}-S`)[0];
    fireChange(mobileS2, '12');
    expect(getTreeText(treeWithRoll.root)).not.toContain('0 Yard terpakai');
    treeWithRoll.unmount();
  });

  it('3. A-43 & mobile paired/pill bars: SewingAssignmentsCard uses grid-cols-2 and key bars avoid flex-wrap orphan stacking', async () => {
    const readSrc = await getReadSrc();
    const sewSrc = readSrc('features/produksi-wip/SewingAssignmentsCard.tsx');
    expect(sewSrc).toContain('grid-cols-2');
    expect(sewSrc).not.toContain('flex shrink-0 flex-col gap-1.5 sm:flex-row');

    const seed = createInitialAloraState();
    const sewHtml = renderToStaticMarkup(
      React.createElement(SewingAssignmentsCard, {
        canWrite: true,
        spks: seed.spks,
        spkMotifs: seed.spkMotifs,
        models: seed.models,
        fabricMotifs: seed.fabricMotifs,
        workers: seed.workers,
        sewingAssignments: seed.sewingAssignments,
        qcInspections: [],
        onOpenTransfer: noop,
        onOpenQuickSampling: noop,
      }),
    );
    expect(sewHtml).toContain('Cek QC');
    expect(sewHtml).toContain('Oper');
    expect(sewHtml).toContain('alora-odd-last-full grid w-full shrink-0 grid-cols-2');

    expect(readSrc('features/produksi-wip/RejectQuarantineCard.tsx')).toContain('<HorizontalScrollSlider');
    expect(readSrc('features/produksi-wip/SteamBatchHistoryCard.tsx')).toContain('<HorizontalScrollSlider');
    expect(readSrc('features/produksi-wip/GelarBatchRollCard.tsx')).toContain('alora-odd-last-full grid grid-cols-2');
    expect(readSrc('features/produksi-wip/CuttingRejectModal.tsx')).toContain('alora-odd-last-full grid grid-cols-2');
    expect(readSrc('features/produksi-wip/QcInProcessFormModal.tsx')).toContain('grid w-full grid-cols-3');
    expect(readSrc('features/produksi-wip/QcInProcessFormModal.tsx')).toContain('alora-odd-last-full grid grid-cols-2');
    expect(readSrc('features/produksi-wip/FinalQcButtoningSelector.tsx')).toContain('grid w-full grid-cols-2');
    expect(readSrc('features/produksi-wip/CustomerReturnQcCard.tsx')).toContain('alora-odd-last-full grid w-full grid-cols-2');
    expect(readSrc('features/spk-koordinator/CreateSpkFormCard.tsx')).toContain('grid w-full grid-cols-2');
    expect(readSrc('features/spk-koordinator/SpkMotifTargetRowControl.tsx')).toContain('<SpkMotifDropButton');
  });

  it('4. A-40: all 12 md:grid-cols-2 lg:hidden mobile grids carry alora-odd-last-full and QcReworkQueueCard carries lg-3 variant', async () => {
    const readSrc = await getReadSrc();
    const twelveFiles = [
      'features/produksi-wip/ButtoningTrackingTable.tsx',
      'features/produksi-wip/CustomerReturnQcCard.tsx',
      'features/produksi-wip/CuttingSpkRollsCard.tsx',
      'features/produksi-wip/GradeBBatchPrintCard.tsx',
      'features/produksi-wip/QcInProcessSamplingCard.tsx',
      'features/produksi-wip/QcInspectionHistoryTable.tsx',
      'features/produksi-wip/RejectQuarantineCard.tsx',
      'features/produksi-wip/SewingAssignmentsCard.tsx',
      'features/produksi-wip/SteamBatchHistoryCard.tsx',
      'features/produksi-wip/WasteMajunCard.tsx',
      'features/spk-koordinator/ModelCatalogPanel.tsx',
      'features/spk-koordinator/SpkMonitoringTable.tsx',
    ];
    for (const rel of twelveFiles) {
      const src = readSrc(rel);
      expect(src, `${rel} missing alora-odd-last-full on mobile md:grid-cols-2 lg:hidden grid`).toMatch(
        /className="[^"]*\balora-odd-last-full\b[^"]*\bmd:grid-cols-2\b[^"]*\blg:hidden\b/,
      );
    }
    const reworkSrc = readSrc('features/produksi-wip/QcReworkQueueCard.tsx');
    expect(reworkSrc).toMatch(/alora-odd-last-full\s+alora-odd-last-full-lg-3/);
  });

  it('5. A-44: GradeBBatchPrintCard removes hardcoded 50×30mm and QcPostSaveActions unifies Cetak QR / Cetak QR (N)', () => {
    const seed = createInitialAloraState();
    const gradeBHtml = renderToStaticMarkup(
      React.createElement(GradeBBatchPrintCard, {
        canPrintQr: true,
        spks: seed.spks,
        spkMotifs: seed.spkMotifs,
        models: seed.models,
        fabricMotifs: seed.fabricMotifs,
        fgBatches: [],
        onPrintThermalLabels: noop,
      }),
    );
    expect(gradeBHtml).toContain('Grade B');
    expect(gradeBHtml).toContain('stiker thermal');
    expect(gradeBHtml).not.toContain('50×30mm');
    expect(gradeBHtml).not.toContain('50x30mm');

    const oneHtml = renderToStaticMarkup(
      React.createElement(QcPostSaveActions, {
        printableBatchCount: 1,
        canPrintQr: true,
        onPrint: noop,
        labelMotifId: 'sm-1',
        onOpenLabelTab: noop,
        hasNextPending: true,
        onPickNext: noop,
      }),
    );
    expect(oneHtml).toContain('Cetak QR');
    expect(oneHtml).not.toContain('Cetak QR (1)');
    expect(oneHtml).not.toContain('Cetak Label Hasil QC');
    expect(oneHtml).toContain('alora-odd-last-full grid w-full grid-cols-2');

    const threeHtml = renderToStaticMarkup(
      React.createElement(QcPostSaveActions, {
        printableBatchCount: 3,
        canPrintQr: true,
        onPrint: noop,
        labelMotifId: null,
        hasNextPending: false,
        onPickNext: noop,
      }),
    );
    expect(threeHtml).toContain('Cetak QR (3)');
  });

  it('6. A-48: paused SPK card renders Ditunda once (with days count) with no duplicate in banner', () => {
    const rich = createRichDemoAloraState();
    const spk10 = rich.spks.find((s) => s.spkCode === 'SPK-2612-010')!;
    const expectedDays = formatSpkPausedDaysBadge(spk10.pausedAt)!;
    const rows = buildSpkMonitoringRows({ ...rich, spks: [spk10] });
    const guardDataset = buildSpkCancelEligibilityDataset({ ...rich, spks: [spk10] });

    const mobileHtml = renderToStaticMarkup(
      React.createElement(SpkMonitoringMobileCard, {
        row: rows[0],
        isOpen: false,
        onToggle: noop,
        showWh: true,
        warehouses: rich.warehouses,
        canWriteSpk: true,
        fabricMotifs: rich.fabricMotifs,
        guardDataset,
        onResumePausedSpk: () => ({ ok: true, message: 'OK', data: spk10 }),
        resumeDialogActive: false,
        editDialogActive: false,
        onResumeDialogChange: noop,
        onEditDialogChange: noop,
      }),
    );
    const desktopHtml = renderToStaticMarkup(
      React.createElement(SpkMonitoringDesktopCards, {
        rows,
        warehouses: rich.warehouses,
        expandedSpkIds: { [spk10.id]: false },
        onToggleSpk: noop,
        canWriteSpk: true,
        fabricMotifs: rich.fabricMotifs,
        guardDataset,
        onResumePausedSpk: () => ({ ok: true, message: 'OK', data: spk10 }),
      }),
    );

    for (const [label, html] of [['mobile', mobileHtml], ['desktop', desktopHtml]] as const) {
      expect(html, `${label} must show days badge`).toContain(expectedDays);
      expect(html, `${label} must show pauseReason`).toContain(spk10.pauseReason!);
      expect(html, `${label} must show Lanjutkan SPK`).toContain('Lanjutkan SPK');
      expect((html.match(/Ditunda/g) ?? []).length, `${label} must not duplicate Ditunda`).toBe(1);
    }

    const noDateSpk: ProductionSpk = { ...spk10, id: 'spk-r32-nodate', spkCode: 'SPK-2612-ND', pausedAt: undefined };
    const noDateRows = buildSpkMonitoringRows({ ...rich, spks: [noDateSpk] });
    const noDateHtml = renderToStaticMarkup(
      React.createElement(SpkMonitoringMobileCard, {
        row: noDateRows[0],
        isOpen: false,
        onToggle: noop,
        showWh: false,
        canWriteSpk: true,
        fabricMotifs: rich.fabricMotifs,
        guardDataset,
        resumeDialogActive: false,
        editDialogActive: false,
        onResumeDialogChange: noop,
        onEditDialogChange: noop,
      }),
    );
    expect(noDateHtml).toContain('Ditunda (Kain Cacat)');
    expect((noDateHtml.match(/Ditunda/g) ?? []).length).toBe(1);
  });
});
