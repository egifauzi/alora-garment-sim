import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  AloraSelect,
  EntityThumbnail,
  ScannerSelectableList,
  buildSpkMotifSwatchStack,
} from '../../components/shared';
import { createInitialAloraState } from '../../data/seedIndex';
import { FgBatchMobileCards } from '../../features/gudang-jadi/FgBatchMobileCards';
import { FgCustomerReturnFormCard } from '../../features/gudang-jadi/FgCustomerReturnFormCard';
import { FgOutboundFormCard } from '../../features/gudang-jadi/FgOutboundFormCard';
import { FgOutboundHistoryTable } from '../../features/gudang-jadi/FgOutboundHistoryTable';
import { FgStockDesktopTable } from '../../features/gudang-jadi/FgStockDesktopTable';
import { OverTargetScanOutModal } from '../../features/gudang-kain/OverTargetScanOutModal';
import { detectOverTargetScanOut } from '../../features/gudang-kain/spkScanOutHelper';
import { SpkMonitoringDesktopCards } from '../../features/spk-koordinator/SpkMonitoringDesktopCards';
import { buildSpkMonitoringRows } from '../../features/spk-koordinator/spkMetricsHelper';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

interface NodeFsModule {
  readFileSync(filePath: string, encoding: 'utf8'): string;
}

interface NodePathModule {
  dirname(filePath: string): string;
  join(...segments: string[]): string;
  resolve(...segments: string[]): string;
}

interface NodeUrlModule {
  fileURLToPath(url: string): string;
}

async function importNodeBuiltin<T>(specifier: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ specifier);
  return mod as T;
}

async function resolveSrcRoot(): Promise<{ fs: NodeFsModule; path: NodePathModule; srcRoot: string }> {
  const [fs, path, url] = await Promise.all([
    importNodeBuiltin<NodeFsModule>('node:fs'),
    importNodeBuiltin<NodePathModule>('node:path'),
    importNodeBuiltin<NodeUrlModule>('node:url'),
  ]);
  const here = path.dirname(url.fileURLToPath(import.meta.url));
  return { fs, path, srcRoot: path.resolve(here, '../..') };
}

describe('Revisi Desain 3 Item — Locking Regression Suite (Items 0, 1, 2)', () => {
  it('Item 0(a): AloraSelect showSelectedThumbnail & ScannerSelectableList render motif thumbnails and F-G19 monogram fallbacks', () => {
    const m0 = createInitialAloraState().fabricMotifs[0];
    const opt = {
      value: m0.id,
      label: `${m0.motifCode} — ${m0.motifName}`,
      thumbnailSrc: m0.photoUrl,
      thumbnailAlt: m0.motifName,
      showThumbnail: true,
    };

    const closedDefaultThumb = renderToStaticMarkup(
      React.createElement(AloraSelect, { value: m0.id, onChange: () => undefined, options: [opt] }),
    );
    expect(closedDefaultThumb).toContain('<img');

    const closedSentinelAll = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: 'ALL',
        onChange: () => undefined,
        options: [{ value: 'ALL', label: 'Semua Motif' }, opt],
      }),
    );
    expect(closedSentinelAll).not.toContain('<img');

    const closedExplicitOptOut = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: m0.id,
        showSelectedThumbnail: false,
        onChange: () => undefined,
        options: [opt],
      }),
    );
    expect(closedExplicitOptOut).not.toContain('<img');

    const closedWithPhoto = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: m0.id,
        showSelectedThumbnail: true,
        onChange: () => undefined,
        options: [opt],
      }),
    );
    expect(closedWithPhoto).toContain('<img');
    expect(closedWithPhoto).toContain(m0.motifName);

    const closedWithSwatchFallback = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: 'mtf-fallback',
        showSelectedThumbnail: true,
        onChange: () => undefined,
        options: [{
          value: 'mtf-fallback',
          label: 'MTF-999 — Bunga Melati',
          thumbnailSrc: '',
          thumbnailColorHint: 'Sage Green',
          showThumbnail: true,
        }],
      }),
    );
    expect(closedWithSwatchFallback).toContain('data-swatch-fallback="true"');
    expect(closedWithSwatchFallback).toContain('background-color:#4E6B56');

    const scannerHtml = renderToStaticMarkup(
      React.createElement(ScannerSelectableList, {
        stagedQrs: new Set<string>(),
        onSelect: () => undefined,
        items: [
          { qrCode: 'ROLL-001', title: `${m0.motifName} (R01)`, thumbnailSrc: m0.photoUrl, thumbnailAlt: m0.motifName, showThumbnail: true },
          { qrCode: 'ROLL-002', title: 'Motif Tanpa Foto (R02)', thumbnailSrc: '', thumbnailColorHint: 'Deep Navy', showThumbnail: true },
        ],
      }),
    );
    expect(scannerHtml).toContain('<img');
    expect(scannerHtml).toContain('background-color:#0B1D3A');
  });

  it('Item 0(b): locks motif thumbnails across Permak, Gudang Kain, Gudang Jadi, Scanner lists & Finance confirmed groups', async () => {
    const seed = createInitialAloraState();
    const { fs, path, srcRoot } = await resolveSrcRoot();

    const showThumbnailFiles = [
      'features/produksi-wip/PermakStockCard.tsx',
      'features/gudang-kain/FabricStockTable.tsx',
      'features/gudang-jadi/FgOutboundFormCard.tsx',
      'features/gudang-jadi/FgCustomerReturnFormCard.tsx',
      'features/gudang-kain/FabricScanSpkTab.tsx',
      'features/gudang-jadi/FgStockScanInTab.tsx',
      'features/gudang-jadi/FgOutboundTab.tsx',
    ];
    for (const rel of showThumbnailFiles) {
      const content = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      expect(content, `${rel} must pass showThumbnail: true`).toContain('showThumbnail: true');
    }

    const pendingPanelSrc = fs.readFileSync(
      path.join(srcRoot, 'features/finance-hpp/PendingRollPriceAndPrintPanel.tsx'),
      'utf8',
    );
    expect((pendingPanelSrc.match(/<EntityThumbnail\b/g) ?? []).length).toBeGreaterThanOrEqual(2);

    const spkMap = new Map(seed.spks.map((s) => [s.id, s]));
    const spkMotifMap = new Map(seed.spkMotifs.map((sm) => [sm.id, sm]));
    const modelMap = new Map(seed.models.map((m) => [m.id, m]));
    const motifMap = new Map(seed.fabricMotifs.map((m) => [m.id, m]));
    const readyBatches = seed.fgBatches.filter((b) => b.status === 'in_stock' && b.inStockPcs > 0);
    const shippedBatches = seed.fgBatches.filter((b) => b.shippedPcs > 0);

    const outboundCardHtml = renderToStaticMarkup(
      React.createElement(FgOutboundFormCard, {
        readyBatches, selectedBatchId: readyBatches[0].id, selectedBatch: readyBatches[0],
        spkMap, spkMotifMap, modelMap, motifMap, channel: 'Shopee', channelNote: '', batchQty: 1,
        inStockUnitsForSelected: [], onSelectBatch: () => undefined, onChangeChannel: () => undefined,
        onChangeChannelNote: () => undefined, onChangeBatchQty: () => undefined,
        onSubmitBatch: () => undefined, onOpenScanner: () => undefined, onFullRemainingClearance: () => undefined,
      }),
    );
    expect(outboundCardHtml).toContain('h-6 w-6');

    const returnCardHtml = renderToStaticMarkup(
      React.createElement(FgCustomerReturnFormCard, {
        shippedBatches, selectedBatchId: shippedBatches[0].id, selectedBatch: shippedBatches[0],
        selectedOutboundId: '', matchingOutbounds: [], qtyPcs: 1, reason: 'Tukar ukuran',
        spkMap, spkMotifMap, modelMap, motifMap, onSelectBatch: () => undefined,
        onSelectOutbound: () => undefined, onChangeQtyPcs: () => undefined,
        onChangeReason: () => undefined, onSubmit: () => undefined,
      }),
    );
    expect(returnCardHtml).toContain('h-6 w-6');

    const spk1 = seed.spks.find((s) => s.spkCode === 'SPK-2612-001')!;
    const spk1Sm = seed.spkMotifs.find((sm) => sm.spkId === spk1.id)!;
    const inStockRoll = seed.fabricRolls.find((r) => r.motifId === spk1Sm.motifId && r.status === 'in_stock')!;
    const overDetails = detectOverTargetScanOut({
      spkId: spk1.id, qrCodes: [inStockRoll.qrCode], spkMotifs: [{ ...spk1Sm, targetRolls: 0 }],
      fabricRolls: seed.fabricRolls, fabricMotifs: seed.fabricMotifs,
    });
    expect(overDetails[0]?.photoUrl).toBeTruthy();
    const overModalHtml = renderToStaticMarkup(
      React.createElement(OverTargetScanOutModal, {
        open: true, spkCode: spk1.spkCode, rollCount: 1, details: overDetails,
        onConfirm: () => undefined, onCancel: () => undefined,
      }),
    );
    expect(overModalHtml).toContain('<img');
  });

  it('Item 1: locks independent SPK card separation on mobile & desktop while preserving 4-column stat strips', async () => {
    const seed = createInitialAloraState();
    const { fs, path, srcRoot } = await resolveSrcRoot();

    const separationFiles = [
      'features/spk-koordinator/SpkMonitoringMobileCard.tsx',
      'features/spk-koordinator/SpkMonitoringDesktopCards.tsx',
      'features/dashboard/SpkPipelineAndAuditPanel.tsx',
      'features/finance-hpp/SpkHppAccordion.tsx',
    ];
    for (const rel of separationFiles) {
      const src = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      expect(src, `${rel} must tag separated cards with data-spk-card`).toContain('data-spk-card');
      expect(src, `${rel} must use border-alora-border-strong`).toContain('border-alora-border-strong');
      expect(src, `${rel} must render crisp bg-white cards`).toContain('bg-white');
    }

    expect(fs.readFileSync(path.join(srcRoot, 'features/spk-koordinator/SpkMonitoringMobileCard.tsx'), 'utf8'))
      .toContain('grid-cols-4 divide-x divide-alora-border');
    expect(fs.readFileSync(path.join(srcRoot, 'features/dashboard/SpkPipelineAndAuditPanel.tsx'), 'utf8'))
      .toContain('grid-cols-4 divide-x divide-alora-border');

    const rows = buildSpkMonitoringRows({
      spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
      fabricMotifs: seed.fabricMotifs, fabricRolls: seed.fabricRolls,
      sewingAssignments: seed.sewingAssignments, buttoningAssignments: seed.buttoningAssignments,
      qcInspections: seed.qcInspections, steamEntries: seed.steamEntries, fgBatches: seed.fgBatches,
    });
    const desktopHtml = renderToStaticMarkup(
      React.createElement(SpkMonitoringDesktopCards, {
        rows,
        expandedSpkIds: Object.fromEntries(seed.spks.map((s) => [s.id, true])),
        onToggleSpk: () => undefined,
      }),
    );
    expect(desktopHtml).toContain('data-spk-card="SPK-2612-001"');
    expect(desktopHtml).toContain('data-spk-card="SPK-2612-002"');
  });

  it('Item 2: locks 1/2/3/4-motif swatch stacks, Gudang Jadi surfaces, and Rp 0 conservation baseline', async () => {
    const seed = createInitialAloraState();
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const spk1 = seed.spks.find((s) => s.spkCode === 'SPK-2612-001')!;
    const spk2 = seed.spks.find((s) => s.spkCode === 'SPK-2612-002')!;
    const spk1Motifs = seed.spkMotifs.filter((sm) => sm.spkId === spk1.id);

    const stack1 = buildSpkMotifSwatchStack({ spkId: spk2.id, spkMotifs: seed.spkMotifs, fabricMotifs: seed.fabricMotifs });
    expect(stack1).toHaveLength(1);
    expect(
      renderToStaticMarkup(React.createElement(EntityThumbnail, { src: seed.models[1].samplePhotoUrl, alt: 'Lala Gamis', secondaryItems: stack1 })),
    ).not.toContain('data-motif-stack');

    const stack2 = buildSpkMotifSwatchStack({
      spkId: spk1.id, spkMotifs: seed.spkMotifs, fabricMotifs: seed.fabricMotifs, activeSpkMotifId: spk1Motifs[1].id,
    });
    expect(stack2).toHaveLength(2);
    expect(stack2[0].fallbackCode).toBe(seed.fabricMotifs.find((m) => m.id === spk1Motifs[1].motifId)?.motifCode);
    expect(
      renderToStaticMarkup(React.createElement(EntityThumbnail, { src: seed.models[0].samplePhotoUrl, alt: 'Melisa', secondaryItems: stack2 })),
    ).toContain('data-motif-stack="2"');

    const html3 = renderToStaticMarkup(
      React.createElement(EntityThumbnail, { src: seed.models[0].samplePhotoUrl, alt: '3 Motif', secondaryItems: [stack2[0], stack2[1], stack1[0]] }),
    );
    expect(html3).toContain('data-motif-stack="3"');
    expect(html3).not.toContain('>+');

    const html4 = renderToStaticMarkup(
      React.createElement(EntityThumbnail, {
        src: seed.models[0].samplePhotoUrl, alt: '4 Motif',
        secondaryItems: [stack2[0], stack2[1], stack1[0], { alt: 'Motif 4', colorHint: 'Mocha', fallbackCode: 'MTF-004' }],
      }),
    );
    expect(html4).toContain('data-motif-stack="4"');
    expect(html4).not.toContain('data-motif-stack-overflow');

    const html5 = renderToStaticMarkup(
      React.createElement(EntityThumbnail, {
        src: seed.models[0].samplePhotoUrl, alt: '5 Motif',
        secondaryItems: [
          stack2[0], stack2[1], stack1[0],
          { alt: 'Motif 4', colorHint: 'Mocha', fallbackCode: 'MTF-004' },
          { alt: 'Motif 5', colorHint: 'Olive', fallbackCode: 'MTF-005' },
        ],
      }),
    );
    expect(html5).toContain('data-motif-stack="5"');
    expect(html5).toContain('+2');

    const spkMap = new Map(seed.spks.map((s) => [s.id, s]));
    const spkMotifMap = new Map(seed.spkMotifs.map((sm) => [sm.id, sm]));
    const modelMap = new Map(seed.models.map((m) => [m.id, m]));
    const motifMap = new Map(seed.fabricMotifs.map((m) => [m.id, m]));
    const batchMap = new Map(seed.fgBatches.map((b) => [b.id, b]));

    const fgMobileHtml = renderToStaticMarkup(
      React.createElement(FgBatchMobileCards, {
        batches: seed.fgBatches, fgUnits: seed.fgUnits, spkMap, spkMotifMap, modelMap, motifMap,
        canWrite: true, onPrintBatch: () => undefined, onPrintUnits: () => undefined,
        onToggleInspect: () => undefined, onOpenScanIn: () => undefined,
      }),
    );
    const fgDesktopHtml = renderToStaticMarkup(
      React.createElement(FgStockDesktopTable, {
        viewMode: 'ready_stock', batches: seed.fgBatches, fgUnits: seed.fgUnits,
        pendingUnitCountByBatch: new Map(), spkMap, spkMotifMap, modelMap, motifMap,
        canWrite: true, onPrintBatch: () => undefined, onPrintUnits: () => undefined,
        onToggleInspect: () => undefined, onOpenScanIn: () => undefined,
      }),
    );
    const outboundHistHtml = renderToStaticMarkup(
      React.createElement(FgOutboundHistoryTable, {
        outboundLogs: seed.outboundLogs, batchMap, spkMap, spkMotifMap, modelMap, motifMap,
      }),
    );
    expect(fgMobileHtml).toContain('data-motif-stack="2"');
    expect(fgDesktopHtml).toContain('data-motif-stack="2"');
    expect(outboundHistHtml).toContain('data-motif-stack="2"');
    expect(fs.readFileSync(path.join(srcRoot, 'features/gudang-jadi/FgCustomerReturnTab.tsx'), 'utf8'))
      .toContain('buildSpkMotifSwatchStack');

    const val = calculateFactoryValuation({
      models: seed.models, motifs: seed.fabricMotifs, rolls: seed.fabricRolls,
      spks: seed.spks, spkMotifs: seed.spkMotifs, qcInspections: seed.qcInspections,
      fgBatches: seed.fgBatches, outboundLogs: seed.outboundLogs, customerReturns: seed.customerReturns,
      inventoryItems: seed.inventoryItems, inventoryTransactions: seed.inventoryTransactions,
      pieceRateLedger: seed.pieceRateLedger, wasteLogs: seed.wasteLogs,
    });
    expect(getReconciledAssetDisplayBuckets(val).totalFactoryAssetRp).toBe(18_074_200);
    expect(val.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(150);
    expect(Math.abs(val.conservationDriftExactRp)).toBe(0);
  });
});
