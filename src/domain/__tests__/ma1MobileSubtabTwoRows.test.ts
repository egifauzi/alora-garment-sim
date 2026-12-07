import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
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
interface ParsedSubtab { label: string; badge: string | null; badgeChromePx: number; hasIcon: boolean; iconPx: number; }
interface ModuleCase {
  name: string;
  role: UserRole;
  element: () => React.ReactElement;
  expectedTabCount: number;
  expectedRowsAt375: number;
  expectedLabels: readonly string[];
  expectedBadgesRingkas: readonly string[];
  expectedBadgesKaya: readonly string[];
}

const MODULE_PAGE_FILES = [
  'features/produksi-wip/ProduksiWipPage.tsx',
  'features/gudang-jadi/GudangJadiPage.tsx',
  'features/gudang-kain/GudangKainPage.tsx',
  'features/spk-koordinator/SpkKoordinatorPage.tsx',
  'features/aksesoris/AksesorisPage.tsx',
  'features/finance-hpp/LaporanValuasiPage.tsx',
] as const;

const VIEWPORT_375_TRACK_INNER_PX = 375 - 24 - 2 - 8; // 341px
const VIEWPORT_375_COL_WIDTH_PX = (VIEWPORT_375_TRACK_INNER_PX - 4) / 2; // 168.5px
const BUTTON_BORDER_AND_PAD_PX = 18; // 2px border + 16px pad (0.5rem * 2)
const MOBILE_BTN_GAP_PX = 6; // 0.375rem
const CONSERVATIVE_CHAR_PX = 7.2; // 12px Inter 600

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
  const buttons = [...tablistHtml.matchAll(/<button\b[^>]*role="tab"[^>]*>([\s\S]*?)<\/button>/gi)];
  return buttons.map((btnMatch) => {
    const inner = btnMatch[1] ?? '';
    const hasIcon = /<svg\b/i.test(inner);
    const iconPx = !hasIcon ? 0 : /\bw-3\.5\b/.test(inner) ? 14 : 16;
    const labelMatch = inner.match(
      /<span\b[^>]*class="[^"]*\balora-subtab-label\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i
    );
    const label = decodeHtml((labelMatch?.[1] ?? '').replace(/<[^>]+>/g, '')).trim();
    const allSpans = [...inner.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi)];
    const badgeSpan = allSpans.find((s) => !/\balora-subtab-label\b/.test(s[1] ?? ''));
    const badgeAttrs = badgeSpan?.[1] ?? '';
    const badge = badgeSpan ? decodeHtml(badgeSpan[2].replace(/<[^>]+>/g, '')).trim() : null;
    const badgeChromePx = !badge ? 0 : /\bpx-2\.5\b/.test(badgeAttrs) ? 22 : /\bborder\b/.test(badgeAttrs) ? 18 : 16;
    return { label, badge, badgeChromePx, hasIcon, iconPx };
  });
}

function computeIrreducibleTabWidthPx(tab: ParsedSubtab): number {
  const itemCount = 1 + (tab.hasIcon ? 1 : 0) + (tab.badge ? 1 : 0);
  const gapsPx = Math.max(0, itemCount - 1) * MOBILE_BTN_GAP_PX;
  const badgeUnbreakablePx = tab.badge ? tab.badgeChromePx + tab.badge.length * CONSERVATIVE_CHAR_PX : 0;
  const longestWordChars = tab.label
    .split(/\s+/)
    .filter(Boolean)
    .reduce((max, w) => Math.max(max, w.length), 0);
  return BUTTON_BORDER_AND_PAD_PX + tab.iconPx + gapsPx + badgeUnbreakablePx + longestWordChars * CONSERVATIVE_CHAR_PX;
}

function renderModuleWithSession(
  dataset: AloraDataset,
  preset: 'ringkas' | 'kaya',
  role: UserRole,
  element: React.ReactElement
): string {
  const user = dataset.users.find((u) => u.role === role);
  if (!user) throw new Error(`Missing seed user for role ${role}`);
  const store = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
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
    name: 'ProduksiWipPage (owner)',
    role: 'owner',
    element: () => React.createElement(ProduksiWipPage),
    expectedTabCount: 4,
    expectedRowsAt375: 2,
    expectedLabels: ['Meja Gelar & Cutting', 'Jahit & Kancing', 'Final QC', 'Uap & Serah Terima'],
    expectedBadgesRingkas: ['45', '42', '26'],
    expectedBadgesKaya: ['7', '40', '131', '45'],
  },
  {
    name: 'GudangJadiPage (owner)',
    role: 'owner',
    element: () => React.createElement(GudangJadiPage),
    expectedTabCount: 4,
    expectedRowsAt375: 2,
    expectedLabels: ['Stok Siap Jual', 'Scan Masuk (Uap)', 'Pengiriman', 'Retur Pelanggan'],
    expectedBadgesRingkas: [],
    expectedBadgesKaya: ['18 Pcs'],
  },
  {
    name: 'GudangKainPage (owner)',
    role: 'owner',
    element: () => React.createElement(GudangKainPage),
    expectedTabCount: 3,
    expectedRowsAt375: 2,
    expectedLabels: ['Stok & Kain Masuk', 'Scan ke Cutting (SPK)', 'Retur Supplier'],
    expectedBadgesRingkas: ['1', '1'],
    expectedBadgesKaya: ['5', '3'],
  },
  {
    name: 'SpkKoordinatorPage (koordinator_produksi)',
    role: 'koordinator_produksi',
    element: () => React.createElement(SpkKoordinatorPage),
    expectedTabCount: 3,
    expectedRowsAt375: 2,
    expectedLabels: ['Daftar SPK Aktif', 'Buat SPK Baru', 'Katalog Model'],
    expectedBadgesRingkas: ['2', '3'],
    expectedBadgesKaya: ['7', '7'],
  },
  {
    name: 'SpkKoordinatorPage (owner)',
    role: 'owner',
    element: () => React.createElement(SpkKoordinatorPage),
    expectedTabCount: 2,
    expectedRowsAt375: 1,
    expectedLabels: ['Daftar SPK Aktif', 'Katalog Model'],
    expectedBadgesRingkas: ['2', '3'],
    expectedBadgesKaya: ['7', '7'],
  },
  {
    name: 'AksesorisPage (owner)',
    role: 'owner',
    element: () => React.createElement(AksesorisPage),
    expectedTabCount: 3,
    expectedRowsAt375: 2,
    expectedLabels: ['Daftar Barang', 'Mutasi Masuk/Keluar', 'Stock Opname'],
    expectedBadgesRingkas: ['2 Menipis'],
    expectedBadgesKaya: ['3 Menipis'],
  },
  {
    name: 'LaporanValuasiPage (owner)',
    role: 'owner',
    element: () => React.createElement(LaporanValuasiPage),
    expectedTabCount: 3,
    expectedRowsAt375: 2,
    expectedLabels: ['Valuasi Persediaan', 'HPP SPK & Tarif Model', 'Tren & Produk Terlaris'],
    expectedBadgesRingkas: [],
    expectedBadgesKaya: [],
  },
];

describe('M-A1 (Option B) — 375px Two-Row Sub-Tab Bar Regression Suite', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('1. enforces mobile (< 640px) 2-column grid CSS contract, desktop (>= 640px) 1-row flex contract, and single reduced-motion block', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');
    const topBlocks = extractCssBlocks(css);

    const baseTrack = topBlocks.find((b) => b.header === '.alora-subtab-track');
    expect(baseTrack, 'missing base .alora-subtab-track').toBeDefined();
    expect(baseTrack!.body).toMatch(/display:\s*grid\b/);
    expect(baseTrack!.body).toMatch(/grid-template-columns:\s*repeat\(\s*2\s*,\s*minmax\(\s*0\s*,\s*1fr\s*\)\s*\)/);
    expect(baseTrack!.body).toMatch(/overflow-x:\s*visible\b/);
    expect(baseTrack!.body).not.toMatch(/overflow-x:\s*auto\b/);

    const baseBtn = topBlocks.find((b) => b.header === '.alora-subtab-btn');
    expect(baseBtn, 'missing base .alora-subtab-btn').toBeDefined();
    expect(baseBtn!.body).toMatch(/min-width:\s*0\b/);
    expect(baseBtn!.body).toMatch(/min-height:\s*2\.75rem\b/);
    expect(baseBtn!.body).toMatch(/white-space:\s*normal\b/);
    expect(baseBtn!.body).not.toMatch(/white-space:\s*nowrap\b/);

    const baseBtnSvg = topBlocks.find((b) => b.header === '.alora-subtab-btn > svg');
    expect(baseBtnSvg, 'missing .alora-subtab-btn > svg').toBeDefined();
    expect(baseBtnSvg!.body).toMatch(/flex-shrink:\s*0\b/);

    const baseLabel = topBlocks.find((b) => b.header === '.alora-subtab-label');
    expect(baseLabel, 'missing .alora-subtab-label').toBeDefined();
    expect(baseLabel!.body).toMatch(/min-width:\s*0\b/);
    expect(baseLabel!.body).toMatch(/overflow-wrap:\s*break-word\b/);

    const desktopMedia = topBlocks.find(
      (b) =>
        /^@media\s*\(\s*min-width:\s*640px\s*\)$/.test(b.header) &&
        b.body.includes('.alora-subtab-track') &&
        b.body.includes('.alora-subtab-btn')
    );
    expect(desktopMedia, 'missing @media (min-width: 640px) block for subtabs').toBeDefined();

    const desktopBlocks = extractCssBlocks(desktopMedia!.body);
    const desktopTrack = desktopBlocks.find((b) => b.header === '.alora-subtab-track');
    expect(desktopTrack, 'missing desktop .alora-subtab-track').toBeDefined();
    expect(desktopTrack!.body).toMatch(/display:\s*flex\b/);
    expect(desktopTrack!.body).toMatch(/align-items:\s*center\b/);
    expect(desktopTrack!.body).toMatch(/overflow-x:\s*auto\b/);

    const desktopBtn = desktopBlocks.find((b) => b.header === '.alora-subtab-btn');
    expect(desktopBtn, 'missing desktop .alora-subtab-btn').toBeDefined();
    expect(desktopBtn!.body).toMatch(/display:\s*inline-flex\b/);
    expect(desktopBtn!.body).toMatch(/flex-shrink:\s*0\b/);
    expect(desktopBtn!.body).toMatch(/white-space:\s*nowrap\b/);
    expect(desktopBtn!.body).toMatch(/min-height:\s*2\.5rem\b/);
    expect(desktopBtn!.body).toMatch(/padding:\s*0\.45rem\s+0\.875rem\b/);
    expect(desktopBtn!.body).toMatch(/gap:\s*0\.5rem\b/);

    const reducedMotionBlocks = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)/g) ?? [];
    expect(reducedMotionBlocks).toHaveLength(1);
  });

  it('2. verifies source hygiene across all 6 module pages (<= 400 lines, clean sub-tab markup, zero text-[...px])', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    for (const relPath of MODULE_PAGE_FILES) {
      const content = fs.readFileSync(path.join(srcRoot, relPath), 'utf8');
      expect(content.split('\n').length, `${relPath} must stay <= 400 lines`).toBeLessThanOrEqual(400);
      expect(content, `${relPath} missing role="tablist"`).toContain('role="tablist"');
      expect(content, `${relPath} missing alora-subtab-track`).toContain('alora-subtab-track');
      expect(content, `${relPath} missing alora-subtab-btn`).toContain('alora-subtab-btn');
      expect(content, `${relPath} missing alora-subtab-label`).toContain('alora-subtab-label');
      expect(content, `${relPath} must not have alora-subtab-btn shrink-0`).not.toContain('alora-subtab-btn shrink-0');
      expect(content, `${relPath} must not have from-alora-linen overlay`).not.toContain('from-alora-linen');
      expect(content, `${relPath} must have zero text-[...px]`).not.toMatch(/text-\[[^\]]*px\]/);

      const tablistStart = content.indexOf('alora-subtab-track');
      const tablistSlice = content.slice(tablistStart, tablistStart + 1800);
      expect(tablistSlice, `${relPath} must not put <select inside sub-tab track`).not.toMatch(/<select\b/i);
    }
  });

  it('3. SSR-renders all 6 modules in Ringkas & Kaya with exact 375px 2-row counts, labels/badges, and <= 168.5px column fit', () => {
    const datasets: Array<{ preset: 'ringkas' | 'kaya'; state: AloraDataset }> = [
      { preset: 'ringkas', state: createInitialAloraState() },
      { preset: 'kaya', state: createRichDemoAloraState() },
    ];
    expect(VIEWPORT_375_TRACK_INNER_PX).toBe(341);
    expect(VIEWPORT_375_COL_WIDTH_PX).toBe(168.5);

    for (const { preset, state } of datasets) {
      for (const mod of MODULE_CASES) {
        const html = renderModuleWithSession(state, preset, mod.role, mod.element());
        const tablistHtml = extractTablistHtml(html);
        expect(tablistHtml.length, `${mod.name} (${preset}) missing role="tablist"`).toBeGreaterThan(0);
        expect(tablistHtml).not.toMatch(/<select\b/i);

        const tabs = parseSubtabs(tablistHtml);
        expect(tabs.length, `${mod.name} (${preset}) unexpected tab count`).toBe(mod.expectedTabCount);
        expect(Math.ceil(tabs.length / 2), `${mod.name} (${preset}) unexpected 375px row count`).toBe(
          mod.expectedRowsAt375
        );
        expect(tabs.map((t) => t.label)).toEqual([...mod.expectedLabels]);

        const expectedBadges = preset === 'ringkas' ? mod.expectedBadgesRingkas : mod.expectedBadgesKaya;
        const renderedBadges = tabs.map((t) => t.badge).filter((b): b is string => b !== null);
        expect(renderedBadges, `${mod.name} (${preset}) unexpected sub-tab badges`).toEqual([...expectedBadges]);

        for (const tab of tabs) {
          const irreduciblePx = computeIrreducibleTabWidthPx(tab);
          expect(
            irreduciblePx,
            `${mod.name} (${preset}) tab "${tab.label}" (${tab.badge ?? 'no badge'}) width ${irreduciblePx.toFixed(1)}px > ${VIEWPORT_375_COL_WIDTH_PX}px`
          ).toBeLessThanOrEqual(VIEWPORT_375_COL_WIDTH_PX);
        }
      }
    }
  });

  it('4. preserves canonical Ringkas and Kaya Zero-Leak valuation & unit baselines intact', () => {
    const checkBaseline = (state: AloraDataset, expectedAssetRp: number, expectedCutPcs: number) => {
      const report = calculateFactoryValuation({
        models: state.models,
        motifs: state.fabricMotifs,
        rolls: state.fabricRolls,
        suratJalanReturs: state.suratJalanReturs,
        spks: state.spks,
        spkMotifs: state.spkMotifs,
        qcInspections: state.qcInspections,
        fgBatches: state.fgBatches,
        outboundLogs: state.outboundLogs,
        customerReturns: state.customerReturns,
        inventoryItems: state.inventoryItems,
        inventoryTransactions: state.inventoryTransactions,
        pieceRateLedger: state.pieceRateLedger,
        wasteLogs: state.wasteLogs,
      });
      const buckets = getReconciledAssetDisplayBuckets(report);
      const cutPcs = report.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0);
      expect(buckets.totalFactoryAssetRp).toBe(expectedAssetRp);
      expect(cutPcs).toBe(expectedCutPcs);
      expect(Math.abs(report.conservationDriftExactRp)).toBe(0);
    };

    checkBaseline(createInitialAloraState(), 18_074_200, 150);
    checkBaseline(createRichDemoAloraState(), 77_145_819, 445);
  });
});
