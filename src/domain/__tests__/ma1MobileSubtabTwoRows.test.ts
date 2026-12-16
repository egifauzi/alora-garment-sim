import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { computeCenteredScrollLeft, computeSubTabScrollFlags } from '../../components/shared/AloraSubTabBar';
import { MetricCard } from '../../components/shared/MetricCard';
import { createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { AksesorisPage } from '../../features/aksesoris/AksesorisPage';
import { LaporanValuasiPage } from '../../features/finance-hpp/LaporanValuasiPage';
import { GudangJadiPage } from '../../features/gudang-jadi/GudangJadiPage';
import { GudangKainPage } from '../../features/gudang-kain/GudangKainPage';
import { ProduksiWipPage } from '../../features/produksi-wip/ProduksiWipPage';
import { SpkKoordinatorPage } from '../../features/spk-koordinator/SpkKoordinatorPage';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { UserRole } from '../../types';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

interface NodeFs { readFileSync(filePath: string, encoding: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...s: string[]): string; resolve(...s: string[]): string; }
interface NodeUrl { fileURLToPath(url: string): string; }
interface CssBlock { header: string; body: string; }
interface ParsedSubtab { tabId: string; label: string; badge: string | null; badgeHasBorder: boolean; }
interface ModuleCase {
  name: string;
  role: UserRole;
  element: () => React.ReactElement;
  expectedTabCount: number;
  expectedLabels: readonly string[];
  expectedPeekTabLabel: string | null;
  expectedBadgesRingkas: readonly string[];
  expectedBadgesKaya: readonly string[];
}

const FILE_LINE_CAPS: ReadonlyArray<{ relPath: string; maxLines: number; isPage?: boolean; minKpiClicks?: number }> = [
  { relPath: 'components/shared/AloraSubTabBar.tsx', maxLines: 195 },
  { relPath: 'components/shared/MetricCard.tsx', maxLines: 85 },
  { relPath: 'features/produksi-wip/ProduksiWipPage.tsx', maxLines: 385, isPage: true, minKpiClicks: 5 },
  { relPath: 'features/gudang-jadi/GudangJadiPage.tsx', maxLines: 370, isPage: true, minKpiClicks: 4 },
  { relPath: 'features/gudang-kain/GudangKainPage.tsx', maxLines: 320, isPage: true, minKpiClicks: 3 },
  { relPath: 'features/spk-koordinator/SpkKoordinatorPage.tsx', maxLines: 360, isPage: true, minKpiClicks: 1 },
  { relPath: 'features/aksesoris/AksesorisPage.tsx', maxLines: 365, isPage: true, minKpiClicks: 3 },
  { relPath: 'features/finance-hpp/LaporanValuasiPage.tsx', maxLines: 270, isPage: true, minKpiClicks: 1 },
];

const VIEWPORT_375_TRACK_INNER_PX = 375 - 24 - 2 - 8; // 341px
const TRACK_GAP_PX = 4;
const MOBILE_BTN_CHROME_PX = 20; // 2px border + 18px pad (0.5625rem * 2)
const MOBILE_BTN_GAP_PX = 5; // 0.3125rem
const INTER_12PX_600_CHAR_PX = 5.8;
const INTER_11PX_BADGE_CHAR_PX = 5.6;
const MAX_FIRST_TWO_TABS_PX = 315;
const MIN_TAB3_PEEK_PX = 26;

async function importNodeBuiltin<T>(specifier: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ specifier);
  return mod as T;
}

async function resolveSrcRoot(): Promise<{ fs: NodeFs; path: NodePath; srcRoot: string }> {
  const [fs, path, url] = await Promise.all([
    importNodeBuiltin<NodeFs>('node:fs'),
    importNodeBuiltin<NodePath>('node:path'),
    importNodeBuiltin<NodeUrl>('node:url'),
  ]);
  return { fs, path, srcRoot: path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..') };
}

function extractCssBlocks(rawCss: string): CssBlock[] {
  const css = rawCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks: CssBlock[] = [];
  let cursor = 0;
  while (cursor < css.length) {
    const openIdx = css.indexOf('{', cursor);
    if (openIdx === -1) break;
    const rawHeader = css.slice(cursor, openIdx);
    const semiIdx = rawHeader.lastIndexOf(';');
    const header = (semiIdx === -1 ? rawHeader : rawHeader.slice(semiIdx + 1)).replace(/\s+/g, ' ').trim();
    let depth = 1;
    let idx = openIdx + 1;
    while (idx < css.length && depth > 0) {
      if (css[idx] === '{') depth += 1;
      else if (css[idx] === '}') depth -= 1;
      idx += 1;
    }
    blocks.push({ header, body: css.slice(openIdx + 1, idx - 1) });
    cursor = idx;
  }
  return blocks;
}

function decodeHtml(text: string): string {
  return text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'");
}

function extractTablistHtml(html: string): string {
  const roleIdx = html.indexOf('role="tablist"');
  if (roleIdx === -1) return '';
  const openTagStart = html.lastIndexOf('<div', roleIdx);
  if (openTagStart === -1) return '';
  const tagRegex = /<\/?div\b[^>]*>/gi;
  tagRegex.lastIndex = openTagStart;
  let depth = 0;
  let match: RegExpExecArray | null = tagRegex.exec(html);
  while (match !== null) {
    if (match[0].startsWith('</')) {
      depth -= 1;
      if (depth === 0) return html.slice(openTagStart, match.index + match[0].length);
    } else if (!match[0].endsWith('/>')) {
      depth += 1;
    }
    match = tagRegex.exec(html);
  }
  return '';
}

function parseSubtabs(tablistHtml: string): ParsedSubtab[] {
  return [...tablistHtml.matchAll(/<button\b([^>]*)role="tab"([^>]*)>([\s\S]*?)<\/button>/gi)].map((btnMatch) => {
    const attrs = `${btnMatch[1] ?? ''} ${btnMatch[2] ?? ''}`;
    const inner = btnMatch[3] ?? '';
    const tabId = attrs.match(/data-tab-id="([^"]+)"/)?.[1] ?? '';
    const labelMatch = inner.match(/<span\b[^>]*class="[^"]*\balora-subtab-label\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const label = decodeHtml((labelMatch?.[1] ?? '').replace(/<[^>]+>/g, '')).trim();
    const badgeSpan = [...inner.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi)].find((s) => !/\balora-subtab-label\b/.test(s[1] ?? ''));
    const badge = badgeSpan ? decodeHtml(badgeSpan[2].replace(/<[^>]+>/g, '')).trim() : null;
    return { tabId, label, badge, badgeHasBorder: /\bborder\b/.test(badgeSpan?.[1] ?? '') };
  });
}

function estimateMobileTabWidthPx(tab: ParsedSubtab): number {
  const labelPx = tab.label.length * INTER_12PX_600_CHAR_PX;
  const badgeChromePx = tab.badge ? (tab.badgeHasBorder ? 14 : 12) : 0;
  const badgePx = tab.badge ? MOBILE_BTN_GAP_PX + badgeChromePx + tab.badge.length * INTER_11PX_BADGE_CHAR_PX : 0;
  return MOBILE_BTN_CHROME_PX + labelPx + badgePx;
}

function renderModuleWithSession(
  datasetJson: string,
  dataset: AloraDataset,
  preset: 'ringkas' | 'kaya',
  role: UserRole,
  element: React.ReactElement,
): string {
  const user = dataset.users.find((u) => u.role === role);
  if (!user) throw new Error(`Missing seed user for role ${role}`);
  const store = new Map<string, string>([
    ['alora_garment_sim_v1', datasetJson],
    ['alora_garment_user_v1', user.id],
    ['alora_garment_preset_v1', preset],
  ]);
  const fakeStorage = {
    get length() { return store.size; },
    key: (idx: number) => Array.from(store.keys())[idx] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(),
  };
  Object.defineProperty(globalThis, 'window', { value: { localStorage: fakeStorage }, configurable: true, writable: true });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, element));
}

const MODULE_CASES: readonly ModuleCase[] = [
  {
    name: 'ProduksiWipPage (owner)', role: 'owner', element: () => React.createElement(ProduksiWipPage),
    expectedTabCount: 4, expectedLabels: ['Meja Gelar & Cutting', 'Jahit & Kancing', 'Final QC', 'Label FG & Reject'],
    expectedPeekTabLabel: 'Final QC', expectedBadgesRingkas: ['45', '42', '26'], expectedBadgesKaya: ['8', '50', '161', '46'],
  },
  {
    name: 'GudangJadiPage (owner)', role: 'owner', element: () => React.createElement(GudangJadiPage),
    expectedTabCount: 4, expectedLabels: ['Stok Siap Jual', 'Antrean Masuk FG', 'Riwayat Pengiriman', 'Retur Pelanggan'],
    expectedPeekTabLabel: 'Riwayat Pengiriman', expectedBadgesRingkas: [], expectedBadgesKaya: ['29 Pcs'],
  },
  {
    name: 'GudangJadiPage (admin_gudang)', role: 'admin_gudang', element: () => React.createElement(GudangJadiPage),
    expectedTabCount: 4, expectedLabels: ['Stok Siap Jual', 'Scan Masuk FG', 'Pengiriman', 'Retur Pelanggan'],
    expectedPeekTabLabel: 'Pengiriman', expectedBadgesRingkas: [], expectedBadgesKaya: ['29 Pcs'],
  },
  {
    name: 'GudangKainPage (owner)', role: 'owner', element: () => React.createElement(GudangKainPage),
    expectedTabCount: 3, expectedLabels: ['Stok & Kain Masuk', 'Kesiapan Kain SPK', 'Retur Supplier'],
    expectedPeekTabLabel: 'Retur Supplier', expectedBadgesRingkas: ['1', '1'], expectedBadgesKaya: ['15', '3'],
  },
  {
    name: 'GudangKainPage (admin_gudang)', role: 'admin_gudang', element: () => React.createElement(GudangKainPage),
    expectedTabCount: 3, expectedLabels: ['Stok & Kain Masuk', 'Scan ke Cutting (SPK)', 'Retur Supplier'],
    expectedPeekTabLabel: 'Retur Supplier', expectedBadgesRingkas: ['1', '1'], expectedBadgesKaya: ['15', '3'],
  },
  {
    name: 'SpkKoordinatorPage (koordinator_produksi)', role: 'koordinator_produksi', element: () => React.createElement(SpkKoordinatorPage),
    expectedTabCount: 3, expectedLabels: ['Daftar SPK Aktif', 'Buat SPK Baru', 'Katalog Model'],
    expectedPeekTabLabel: 'Katalog Model', expectedBadgesRingkas: ['2', '3'], expectedBadgesKaya: ['10', '9'],
  },
  {
    name: 'SpkKoordinatorPage (owner)', role: 'owner', element: () => React.createElement(SpkKoordinatorPage),
    expectedTabCount: 2, expectedLabels: ['Daftar SPK Aktif', 'Katalog Model'],
    expectedPeekTabLabel: null, expectedBadgesRingkas: ['2', '3'], expectedBadgesKaya: ['10', '9'],
  },
  {
    name: 'AksesorisPage (owner)', role: 'owner', element: () => React.createElement(AksesorisPage),
    expectedTabCount: 3, expectedLabels: ['Daftar Barang', 'Riwayat Mutasi', 'Riwayat Opname'],
    expectedPeekTabLabel: 'Riwayat Opname', expectedBadgesRingkas: ['2 Menipis'], expectedBadgesKaya: ['3 Menipis'],
  },
  {
    name: 'AksesorisPage (admin_inventory)', role: 'admin_inventory', element: () => React.createElement(AksesorisPage),
    expectedTabCount: 3, expectedLabels: ['Daftar Barang', 'Mutasi Masuk/Keluar', 'Stock Opname'],
    expectedPeekTabLabel: 'Stock Opname', expectedBadgesRingkas: ['2 Menipis'], expectedBadgesKaya: ['3 Menipis'],
  },
  {
    name: 'LaporanValuasiPage (owner)', role: 'owner', element: () => React.createElement(LaporanValuasiPage),
    expectedTabCount: 3, expectedLabels: ['Valuasi Persediaan', 'HPP SPK & Tarif Model', 'Tren & Produk Terlaris'],
    expectedPeekTabLabel: 'Tren & Produk Terlaris', expectedBadgesRingkas: [], expectedBadgesKaya: [],
  },
];

describe('Workstream 4 — Uniform 1-Row Mobile Sub-Tab Slider, Natural Peek, Fade/Chevron, Auto-Center & KPI Tap', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('1. enforces uniform 1-row flex slider CSS, calibrated mobile peek tokens, fade/chevron rules, gold active bar & single reduced-motion block', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');
    const topBlocks = extractCssBlocks(css);

    const baseTrack = topBlocks.find((b) => b.header === '.alora-subtab-track');
    expect(baseTrack).toBeDefined();
    expect(baseTrack!.body).toMatch(/display:\s*flex\b/);
    expect(baseTrack!.body).toMatch(/align-items:\s*center\b/);
    expect(baseTrack!.body).toMatch(/overflow-x:\s*auto\b/);
    expect(baseTrack!.body).not.toMatch(/display:\s*grid\b/);

    const baseBtn = topBlocks.find((b) => b.header === '.alora-subtab-btn');
    expect(baseBtn).toBeDefined();
    expect(baseBtn!.body).toMatch(/display:\s*inline-flex\b/);
    expect(baseBtn!.body).toMatch(/flex-shrink:\s*0\b/);
    expect(baseBtn!.body).toMatch(/white-space:\s*nowrap\b/);
    expect(baseBtn!.body).toMatch(/min-height:\s*2\.5rem\b/);
    expect(baseBtn!.body).toMatch(/gap:\s*0\.3125rem\b/);
    expect(baseBtn!.body).toMatch(/padding:\s*0\.4rem\s+0\.5625rem\b/);
    expect(baseBtn!.body).toMatch(/font-size:\s*0\.75rem\b/);

    const desktopMedia = topBlocks.find(
      (b) => /^@media\s*\(\s*min-width:\s*640px\s*\)$/.test(b.header) && b.body.includes('.alora-subtab-btn'),
    );
    expect(desktopMedia).toBeDefined();
    const desktopBtn = extractCssBlocks(desktopMedia!.body).find((b) => b.header === '.alora-subtab-btn');
    expect(desktopBtn!.body).toMatch(/gap:\s*0\.5rem\b/);
    expect(desktopBtn!.body).toMatch(/padding:\s*0\.45rem\s+0\.875rem\b/);

    for (const sel of [
      ".alora-subtab-btn[data-active='true']::before",
      '.alora-subtab-shell',
      '.alora-subtab-fade-left',
      '.alora-subtab-fade-right',
      '.alora-subtab-chevron',
    ]) {
      expect(css).toContain(sel);
    }

    expect(css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)/g) ?? []).toHaveLength(1);
    const reducedBlock = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
    expect(reducedBlock).toContain('.alora-subtab-btn');
    expect(reducedBlock).toContain('.alora-subtab-chevron');
  });

  it('2. verifies <AloraSubTabBar /> adoption, KPI shortcuts, line caps, and anti-slop typography hygiene across all owned files', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    for (const entry of FILE_LINE_CAPS) {
      const content = fs.readFileSync(path.join(srcRoot, entry.relPath), 'utf8');
      expect(content.split('\n').length, `${entry.relPath} line cap`).toBeLessThanOrEqual(entry.maxLines);
      expect(content).not.toMatch(/text-\[[^\]]*px\]/);
      expect(content).not.toMatch(/\bfont-extrabold\b/);
      expect(content).not.toMatch(/\bfont-editorial\b/);
      if (entry.isPage) {
        expect(content).toContain('<AloraSubTabBar');
        expect(content).not.toContain('role="tablist"');
        const kpiCards = content.match(/<MetricCard\b[\s\S]*?\n\s*\/>/g) ?? [];
        expect(kpiCards.filter((tag) => tag.includes('onClick=')).length).toBeGreaterThanOrEqual(entry.minKpiClicks ?? 1);
      }
    }

    const barSrc = fs.readFileSync(path.join(srcRoot, 'components/shared/AloraSubTabBar.tsx'), 'utf8');
    for (const token of ['subtab-chevron-left', 'subtab-chevron-right', 'Geser sub-menu ke kiri', 'Geser sub-menu ke kanan', 'ResizeObserver', 'ArrowRight', 'ArrowLeft']) {
      expect(barSrc).toContain(token);
    }
  });

  it('3. SSR-renders all 6 modules in Ringkas & Kaya with exact labels/badges and guaranteed 375px Natural Peek (>= 26px)', () => {
    const datasets: Array<{ preset: 'ringkas' | 'kaya'; state: AloraDataset }> = [
      { preset: 'ringkas', state: createInitialAloraState() },
      { preset: 'kaya', state: createRichDemoAloraState() },
    ];
    expect(VIEWPORT_375_TRACK_INNER_PX).toBe(341);

    for (const { preset, state } of datasets) {
      const datasetJson = JSON.stringify(state);
      for (const mod of MODULE_CASES) {
        const html = renderModuleWithSession(datasetJson, state, preset, mod.role, mod.element());
        expect(html).toContain('alora-subtab-shell');
        const tabs = parseSubtabs(extractTablistHtml(html));
        expect(tabs.length).toBe(mod.expectedTabCount);
        expect(tabs.map((t) => t.label)).toEqual([...mod.expectedLabels]);
        expect(tabs.every((t) => t.tabId.length > 0)).toBe(true);

        const expectedBadges = preset === 'ringkas' ? mod.expectedBadgesRingkas : mod.expectedBadgesKaya;
        expect(tabs.map((t) => t.badge).filter((b): b is string => b !== null)).toEqual([...expectedBadges]);

        const firstTwoPx = estimateMobileTabWidthPx(tabs[0]) + TRACK_GAP_PX + estimateMobileTabWidthPx(tabs[1]);
        if (mod.expectedPeekTabLabel) {
          expect(tabs[2]?.label).toBe(mod.expectedPeekTabLabel);
          expect(firstTwoPx).toBeLessThanOrEqual(MAX_FIRST_TWO_TABS_PX);
          expect(VIEWPORT_375_TRACK_INNER_PX - firstTwoPx).toBeGreaterThanOrEqual(MIN_TAB3_PEEK_PX);
        } else {
          expect(firstTwoPx).toBeLessThanOrEqual(VIEWPORT_375_TRACK_INNER_PX);
        }
      }
    }
  }, 15_000);

  it('4. verifies dynamic edge-fade flags, active-tab auto-center clamping, and zero-risk optional MetricCard onClick', () => {
    expect(computeSubTabScrollFlags(0, 680, 520)).toEqual({ canScrollLeft: false, canScrollRight: false });
    expect(computeSubTabScrollFlags(0, 341, 520)).toEqual({ canScrollLeft: false, canScrollRight: true });
    expect(computeSubTabScrollFlags(80, 341, 520)).toEqual({ canScrollLeft: true, canScrollRight: true });
    expect(computeSubTabScrollFlags(179, 341, 520)).toEqual({ canScrollLeft: true, canScrollRight: false });

    expect(computeCenteredScrollLeft(4, 150, 341, 520)).toBe(0);
    expect(computeCenteredScrollLeft(300, 100, 341, 520)).toBe(179);
    expect(computeCenteredScrollLeft(180, 110, 341, 520)).toBeCloseTo(64.5, 1);

    const staticCard = renderToStaticMarkup(React.createElement(MetricCard, { label: 'Static KPI', value: '12 Pcs' }));
    expect(staticCard).not.toContain('role="button"');
    expect(staticCard).not.toContain('cursor-pointer');
    expect(staticCard).not.toContain('font-mono');

    const clickableCard = renderToStaticMarkup(
      React.createElement(MetricCard, { label: 'Clickable KPI', value: '12 Pcs', onClick: () => undefined }),
    );
    expect(clickableCard).toContain('role="button"');
    expect(clickableCard).toContain('tabindex="0"');
    expect(clickableCard).toContain('cursor-pointer');
    expect(clickableCard).toContain('focus-visible:outline-alora-gold');
    expect(clickableCard).not.toContain('font-mono');
  });

  it('5. preserves canonical Ringkas and Kaya Zero-Leak valuation & unit baselines intact', () => {
    const checkBaseline = (state: AloraDataset, expectedAssetRp: number, expectedCutPcs: number) => {
      const report = calculateFactoryValuation({
        models: state.models, motifs: state.fabricMotifs, rolls: state.fabricRolls,
        suratJalanReturs: state.suratJalanReturs, spks: state.spks, spkMotifs: state.spkMotifs,
        qcInspections: state.qcInspections, fgBatches: state.fgBatches, outboundLogs: state.outboundLogs,
        customerReturns: state.customerReturns, inventoryItems: state.inventoryItems,
        inventoryTransactions: state.inventoryTransactions, pieceRateLedger: state.pieceRateLedger, wasteLogs: state.wasteLogs,
      });
      const buckets = getReconciledAssetDisplayBuckets(report);
      expect(buckets.totalFactoryAssetRp).toBe(expectedAssetRp);
      expect(report.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(expectedCutPcs);
      expect(Math.abs(report.conservationDriftExactRp)).toBe(0);
    };
    checkBaseline(createInitialAloraState(), 18_074_200, 150);
    checkBaseline(createRichDemoAloraState(), RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS);
  });
});
