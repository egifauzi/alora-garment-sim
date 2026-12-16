import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  EntityThumbnail,
  MotifSwatchStrip,
  SwatchPreviewModal,
  buildModelMotifSwatchStack,
  buildSpkMotifSwatchStack,
  sliceMaxFourSwatches,
} from '../../components/shared';
import { AloraSelectOptionRow } from '../../components/shared/AloraSelectOptionRow';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP,
} from '../../data/seedIndex';
import { WarehouseDirectoryViews } from '../../features/dashboard/WarehouseDirectoryViews';
import { ModelCatalogPanel } from '../../features/spk-koordinator/ModelCatalogPanel';
import type { AloraDataset } from '../../store/storeTypes';
import {
  calculateFactoryValuation,
  getReconciledAssetDisplayBuckets,
} from '../valuationEngine';
import { buildWarehouseDirectoryItems } from '../warehouseDirectoryEngine';

interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; resolve(...parts: string[]): string; join(...parts: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

async function readSrcFile(relPath: string): Promise<string> {
  const [fs, path, url] = await Promise.all([
    importNode<NodeFs>('node:fs'), importNode<NodePath>('node:path'), importNode<NodeUrl>('node:url'),
  ]);
  const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
  return fs.readFileSync(path.join(srcRoot, relPath), 'utf8');
}

function calcVal(s: AloraDataset) {
  return calculateFactoryValuation({
    models: s.models, motifs: s.fabricMotifs, rolls: s.fabricRolls,
    suratJalanReturs: s.suratJalanReturs, spks: s.spks, spkMotifs: s.spkMotifs,
    qcInspections: s.qcInspections, fgBatches: s.fgBatches, outboundLogs: s.outboundLogs,
    customerReturns: s.customerReturns, inventoryItems: s.inventoryItems,
    inventoryTransactions: s.inventoryTransactions, pieceRateLedger: s.pieceRateLedger,
    wasteLogs: s.wasteLogs,
  });
}

describe('R21 Post-Bundle-B — Wordmark Size Lock & Max-4 Layered Motif Previews', () => {
  it('1. Item 1: locks .alora-brand-wordmark and .alora-vt-header against font-size-adjust & :active scale drift during pull-to-refresh and overscroll', async () => {
    const css = await readSrcFile('index.css');
    const topNavSrc = await readSrcFile('features/auth/TopNavHeader.tsx');

    expect(css).toMatch(/\.alora-brand-wordmark\s*\{[\s\S]*?font-size-adjust:\s*none;/);
    expect(css).toMatch(/\.alora-brand-wordmark\s*\{[\s\S]*?-webkit-text-size-adjust:\s*100%;/);
    expect(css).toMatch(/\.alora-vt-header,\s*\[data-testid="topbar-brand-text-stack"\]\s*\{[\s\S]*?font-size-adjust:\s*none;/);
    expect(css).toMatch(/\.alora-topbar-brand-btn:not\(:disabled\):active\s*\{[\s\S]*?transform:\s*none;/);
    expect(topNavSrc).toContain('alora-topbar-brand-btn');
  });

  it('2. Item 2: sliceMaxFourSwatches, EntityThumbnail, MotifSwatchStrip, and AloraSelectOptionRow enforce <=4 all shown & >=5 3+sisa globally', () => {
    const swatches = [
      { src: 'data:image/svg+xml;utf8,<svg/>', alt: 'Polkadot Klasik', fallbackCode: 'MTF-001', name: 'Polkadot Klasik', code: 'MTF-001' },
      { src: 'data:image/svg+xml;utf8,<svg/>', alt: 'Bunga Aster', fallbackCode: 'MTF-002', name: 'Bunga Aster', code: 'MTF-002' },
      { src: 'data:image/svg+xml;utf8,<svg/>', alt: 'Garis Kemeja', fallbackCode: 'MTF-003', name: 'Garis Kemeja', code: 'MTF-003' },
      { src: 'data:image/svg+xml;utf8,<svg/>', alt: 'Abstrak Daun', fallbackCode: 'MTF-004', name: 'Abstrak Daun', code: 'MTF-004' },
      { src: 'data:image/svg+xml;utf8,<svg/>', alt: 'Polos Mocha', fallbackCode: 'MTF-005', name: 'Polos Mocha', code: 'MTF-005' },
    ];

    // 4 motifs -> 4 visible swatches, 0 overflow chip
    const slice4 = sliceMaxFourSwatches(swatches.slice(0, 4));
    expect(slice4.visible).toHaveLength(4);
    expect(slice4.overflowCount).toBe(0);

    const thumb4Html = renderToStaticMarkup(
      React.createElement(EntityThumbnail, {
        src: 'data:image/svg+xml;utf8,<svg/>',
        alt: 'Melisa Oneset Kancing',
        secondaryItems: swatches.slice(0, 4),
      }),
    );
    expect(thumb4Html).toContain('data-motif-stack="4"');
    expect(thumb4Html).not.toContain('data-motif-stack-overflow');
    expect((thumb4Html.match(/<img\b/g) ?? [])).toHaveLength(5);

    const strip4Html = renderToStaticMarkup(
      React.createElement(MotifSwatchStrip, {
        items: swatches.slice(0, 4),
        label: '4 Motif Terhubung',
      }),
    );
    expect(strip4Html).toContain('data-motif-strip="4"');
    expect(strip4Html).toContain('4 Motif Terhubung');
    expect(strip4Html).not.toContain('data-motif-strip-overflow');
    expect((strip4Html.match(/<img\b/g) ?? [])).toHaveLength(4);

    // 5 motifs -> 3 visible swatches + "+2" overflow chip (4 elements total)
    const slice5 = sliceMaxFourSwatches(swatches);
    expect(slice5.visible).toHaveLength(3);
    expect(slice5.overflowCount).toBe(2);

    const thumb5Html = renderToStaticMarkup(
      React.createElement(EntityThumbnail, {
        src: 'data:image/svg+xml;utf8,<svg/>',
        alt: '5 Motif Model',
        secondaryItems: swatches,
      }),
    );
    expect(thumb5Html).toContain('data-motif-stack="5"');
    expect(thumb5Html).toContain('+2');
    expect((thumb5Html.match(/<img\b/g) ?? [])).toHaveLength(4);

    const strip5Html = renderToStaticMarkup(
      React.createElement(MotifSwatchStrip, {
        items: swatches,
        label: '5 Motif Terhubung',
      }),
    );
    expect(strip5Html).toContain('data-motif-strip="5"');
    expect(strip5Html).toContain('+2');
    expect((strip5Html.match(/<img\b/g) ?? [])).toHaveLength(3);

    const opt4Html = renderToStaticMarkup(
      React.createElement(AloraSelectOptionRow, {
        option: { value: 'spk-4', label: 'SPK 4 Motif', entityKind: 'spk', showThumbnail: true, thumbnailSrc: 'data:image/svg+xml;utf8,<svg/>', motifSwatches: swatches.slice(0, 4) },
        optionId: 'opt-4', isSelected: false, isHighlighted: false,
        onHighlight: () => undefined, onChoose: () => undefined, onPreview: () => undefined,
      }),
    );
    expect((opt4Html.match(/<img\b/g) ?? [])).toHaveLength(5);
    expect(opt4Html).not.toContain('>+');

    const opt5Html = renderToStaticMarkup(
      React.createElement(AloraSelectOptionRow, {
        option: { value: 'spk-5', label: 'SPK 5 Motif', entityKind: 'spk', showThumbnail: true, thumbnailSrc: 'data:image/svg+xml;utf8,<svg/>', motifSwatches: swatches },
        optionId: 'opt-5', isSelected: false, isHighlighted: false,
        onHighlight: () => undefined, onChoose: () => undefined, onPreview: () => undefined,
      }),
    );
    expect((opt5Html.match(/<img\b/g) ?? [])).toHaveLength(4);
    expect(opt5Html).toContain('+2');
  });

  it('3. Melisa Oneset Kancing (MDL-MLS) in Kaya dataset renders all 4 connected motifs visibly in Directory and ModelCatalogPanel, with zero Lapisan Motif Kain and zero self-repeating motifs', () => {
    const kaya = createRichDemoAloraState();
    const melisa = kaya.models.find((m) => m.modelCode === 'MDL-MLS')!;
    expect(melisa).toBeDefined();

    const melisaStack = buildModelMotifSwatchStack({
      modelId: melisa.id,
      spks: kaya.spks,
      spkMotifs: kaya.spkMotifs,
      fabricMotifs: kaya.fabricMotifs,
    });
    expect(melisaStack).toHaveLength(4);

    const dirItems = buildWarehouseDirectoryItems({
      fabricTypes: kaya.fabricTypes,
      fabricMotifs: kaya.fabricMotifs,
      fabricRolls: kaya.fabricRolls,
      remnantPermakStocks: kaya.remnantPermakStocks,
      fgBatches: kaya.fgBatches,
      fgUnits: kaya.fgUnits,
      inventoryItems: kaya.inventoryItems,
      models: kaya.models,
      spks: kaya.spks,
      spkMotifs: kaya.spkMotifs,
    });

    const melisaDirItem = dirItems.find((i) => i.code === 'MDL-MLS')!;
    expect(melisaDirItem.minLabel).toBe('4 Motif Terhubung');
    expect(melisaDirItem.motifStack).toHaveLength(4);

    const pureMotifItem = dirItems.find((i) => i.category === 'kain')!;
    expect(pureMotifItem.motifStack).toHaveLength(0);

    for (const viewStyle of ['grid', 'list'] as const) {
      const dirHtml = renderToStaticMarkup(
        React.createElement(WarehouseDirectoryViews, {
          items: [melisaDirItem, pureMotifItem],
          viewStyle,
          allowedTabs: ['perencanaan_spk', 'gudang_kain'],
          onNavigateTab: () => undefined,
          onPreviewItem: () => undefined,
        }),
      );
      expect(dirHtml).toContain('4 Motif Terhubung');
      expect(dirHtml).toContain('data-motif-strip="4"');
      expect(dirHtml).not.toContain('data-motif-strip-overflow');
      expect(dirHtml).not.toContain('Lapisan Motif Kain');
    }

    const catalogHtml = renderToStaticMarkup(
      React.createElement(ModelCatalogPanel, {
        canWrite: true,
        models: kaya.models,
        spks: kaya.spks,
        spkMotifs: kaya.spkMotifs,
        fabricMotifs: kaya.fabricMotifs,
        onAddNew: () => undefined,
        onEditModel: () => undefined,
      }),
    );
    expect(catalogHtml).toContain('4 Motif Terhubung');
    expect(catalogHtml).toContain('data-motif-strip="4"');

    const dupStack = buildSpkMotifSwatchStack({
      spkId: kaya.spks[0].id,
      spkMotifs: [...kaya.spkMotifs, ...kaya.spkMotifs],
      fabricMotifs: kaya.fabricMotifs,
    });
    const normalStack = buildSpkMotifSwatchStack({
      spkId: kaya.spks[0].id,
      spkMotifs: kaya.spkMotifs,
      fabricMotifs: kaya.fabricMotifs,
    });
    expect(dupStack).toHaveLength(normalStack.length);

    const singleMotifPreviewHtml = renderToStaticMarkup(
      React.createElement(SwatchPreviewModal, {
        open: true,
        entityKind: 'motif',
        title: kaya.fabricMotifs[0].motifName,
        primaryImageSrc: kaya.fabricMotifs[0].photoUrl,
        primaryCode: kaya.fabricMotifs[0].motifCode,
        swatches: [{ name: kaya.fabricMotifs[0].motifName, code: kaya.fabricMotifs[0].motifCode, src: kaya.fabricMotifs[0].photoUrl }],
        onClose: () => undefined,
      }),
    );
    expect(singleMotifPreviewHtml).not.toContain('Lapisan Motif Kain');
  });

  it('4. preserves Zero-Leak Rp 0 financial conservation baselines across Ringkas and Kaya datasets', () => {
    const ringkasVal = calcVal(createInitialAloraState());
    expect(getReconciledAssetDisplayBuckets(ringkasVal).totalFactoryAssetRp).toBe(18_074_200);
    expect(Math.abs(ringkasVal.conservationDriftExactRp)).toBe(0);

    const kayaVal = calcVal(createRichDemoAloraState());
    expect(getReconciledAssetDisplayBuckets(kayaVal).totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
    expect(Math.abs(kayaVal.conservationDriftExactRp)).toBe(0);
  });
});
