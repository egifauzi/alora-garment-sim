import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MetricCard } from '../../components/shared/MetricCard';
import { NumericInput } from '../../components/shared/NumericInput';
import { createInitialAloraState } from '../../data/seedIndex';
import { ExecutiveAssetBanner } from '../../features/dashboard/ExecutiveAssetBanner';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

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

async function resolveProjectPaths(): Promise<{
  fs: NodeFsModule;
  path: NodePathModule;
  srcRoot: string;
  repoRoot: string;
}> {
  const [fs, path, url] = await Promise.all([
    importNodeBuiltin<NodeFsModule>('node:fs'),
    importNodeBuiltin<NodePathModule>('node:path'),
    importNodeBuiltin<NodeUrlModule>('node:url'),
  ]);
  const here = path.dirname(url.fileURLToPath(import.meta.url));
  const srcRoot = path.resolve(here, '../..');
  const repoRoot = path.resolve(srcRoot, '..');
  return { fs, path, srcRoot, repoRoot };
}

function collectNonTestSrcFiles(fs: NodeFsModule, path: NodePathModule, dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '__tests__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectNonTestSrcFiles(fs, path, full));
    } else if (
      entry.isFile() &&
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx)$/.test(entry.name)
    ) {
      out.push(full);
    }
  }
  return out;
}

type RgbTuple = readonly [number, number, number];

function hexToRgb(hex: string): RgbTuple {
  const clean = hex.trim().replace(/^#/, '');
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function compositeOver(fg: RgbTuple, alpha: number, bg: RgbTuple): RgbTuple {
  return [
    fg[0] * alpha + bg[0] * (1 - alpha),
    fg[1] * alpha + bg[1] * (1 - alpha),
    fg[2] * alpha + bg[2] * (1 - alpha),
  ];
}

function relativeLuminance(rgb: RgbTuple): number {
  const lin = (channel255: number): number => {
    const s = channel255 / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}

function contrastRatioRgb(rgbA: RgbTuple, rgbB: RgbTuple): number {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe('Design Round 2 — Font Option 1 & Background Option A Invariants', () => {
  it('1. locks the 7-weight (-50%) Google Fonts URL with display=swap in index.html', async () => {
    const { fs, path, repoRoot } = await resolveProjectPaths();
    const html = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8');
    const fontHrefMatch = html.match(/href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)"/);
    expect(fontHrefMatch).not.toBeNull();
    const fontUrl = fontHrefMatch![1];

    expect(fontUrl).toContain('family=Cormorant+Garamond:wght@600');
    expect(fontUrl).toContain('family=Inter:wght@400;500;600');
    expect(fontUrl).toContain('family=JetBrains+Mono:wght@500');
    expect(fontUrl).toContain('family=Plus+Jakarta+Sans:wght@600;700');
    expect(fontUrl).toContain('display=swap');

    const weightGroups = [...fontUrl.matchAll(/wght@([0-9;]+)/g)];
    const totalWeights = weightGroups.reduce((sum, m) => sum + m[1].split(';').length, 0);
    expect(totalWeights).toBe(7);
  });

  it('2. locks F-G12 tokens, typography features, .alora-canvas-atelier fallbacks, and DESIGN.md schema', async () => {
    const { fs, path, srcRoot, repoRoot } = await resolveProjectPaths();
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');

    expect(css).toContain('--color-alora-navy: #0B1D3A;');
    expect(css).toContain('--color-alora-gold: #B5895A;');
    expect(css).toContain('--color-alora-stone: #EAE6DD;');
    expect(css).toContain('--color-alora-linen: #F5F3EC;');
    expect(css).toContain('--color-alora-border: #C8C1B2;');
    expect(css).toContain('--color-alora-border-strong: #928A7A;');
    expect(css).toContain('--color-alora-divider: #DFDAD0;');

    expect(css).toContain('font-size-adjust: from-font;');
    expect(css).toContain('font-feature-settings: "tnum" 1, "cv02" 1, "cv03" 1, "cv04" 1, "cv11" 1;');
    expect(css).toContain('.alora-type-display-kpi');
    expect(css).toContain('.alora-type-kpi');
    expect(css).toContain('.alora-type-table');
    expect(css).toContain('.alora-canvas-atelier');
    expect(css).toContain('linear-gradient(180deg in oklab, #EFECE4 0%, #EAE6DD 48%, #E6E2D8 100%)');
    expect(css).toMatch(/@media\s*\(prefers-reduced-transparency:\s*reduce\)[\s\S]*?\.alora-canvas-atelier/);
    expect(css).toMatch(/@media\s*\(forced-colors:\s*active\)[\s\S]*?\.alora-canvas-atelier/);
    expect(css).toMatch(/@media\s*print[\s\S]*?\.alora-canvas-atelier/);

    const appShell = fs.readFileSync(path.join(srcRoot, 'features/auth/AppShell.tsx'), 'utf8');
    const loginPage = fs.readFileSync(path.join(srcRoot, 'features/auth/LoginPage.tsx'), 'utf8');
    expect(appShell).toContain('alora-canvas-atelier');
    expect(loginPage).toContain('alora-canvas-atelier');

    const designMd = fs.readFileSync(path.join(repoRoot, 'DESIGN.md'), 'utf8');
    expect(designMd).toMatch(/^---\nversion:\s*alpha\nname:\s*Alora Garment Atelier ERP/);
    expect(designMd).toContain('canvas-base: "#EAE6DD"');
    expect(designMd).toContain('canvas-bottom: "#E6E2D8"');
    const yamlTopKeys = [...designMd.matchAll(/```yaml\n([\s\S]*?)```/g)].flatMap((m) =>
      m[1]
        .split('\n')
        .filter((line) => /^[a-zA-Z0-9_-]+:/.test(line))
        .map((line) => line.split(':')[0]),
    );
    expect(yamlTopKeys).toEqual(['colors', 'typography', 'spacing', 'rounded', 'motion', 'components']);
  });

  it('3. enforces Disciplined Atelier Duo SSR & repo-wide typography/mono/editorial discipline', async () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;

    const metricHtml = renderToStaticMarkup(
      React.createElement(MetricCard, {
        label: 'Roll tersedia di rak',
        value: '2 Roll',
        sublabel: 'Siap dialokasikan ke SPK',
      }),
    );
    expect(metricHtml).toContain('alora-type-kpi');
    expect(metricHtml).toContain('font-display');
    expect(metricHtml).toContain('tabular-nums');
    expect(metricHtml).toContain('Roll tersedia di rak');
    expect(metricHtml).not.toContain('font-mono');
    expect(metricHtml).not.toContain('uppercase');

    const bannerHtml = renderToStaticMarkup(
      React.createElement(ExecutiveAssetBanner, {
        companyName: seed.companySettings.companyName,
        currentUser: owner,
        allowedTabs: ['dashboard', 'laporan_valuasi'],
        totalFactoryAssetRp: 19_834_200,
        fabricAssetRp: 7_200_000,
        quarantineClaimRp: 0,
        accAssetRp: 2_000_000,
        wipAssetRp: 6_500_000,
        fgAssetRp: 4_134_200,
        netShippedCogsRp: 1_200_000,
        readyRollCount: 2,
        readyYards: 180,
        inventoryCount: 5,
        cutPcs: 150,
        preQcPcs: 87,
        transitPcs: 28,
        fgTotalPcs: 23,
        fgGradeA: 20,
        fgGradeB: 3,
        shippedPcs: 12,
        unitBalanced: true,
        onNavigateTab: () => undefined,
      }),
    );
    expect(bannerHtml).toContain('alora-type-display-kpi');
    expect(bannerHtml).toContain('font-display');
    expect(bannerHtml).toContain('tabular-nums');
    expect(bannerHtml).not.toContain('font-mono');
    expect(bannerHtml).not.toContain('font-editorial');

    const numericHtml = renderToStaticMarkup(
      React.createElement(NumericInput, {
        value: 1500,
        onChange: () => undefined,
        formatThousands: true,
        showStepper: true,
      }),
    );
    expect(numericHtml).toContain('tabular-nums');
    expect(numericHtml).not.toContain('font-mono');

    const { fs, path, srcRoot } = await resolveProjectPaths();
    const nonTestFiles = collectNonTestSrcFiles(fs, path, srcRoot);
    const rawPxViolations: string[] = [];
    const extraBoldViolations: string[] = [];
    const editorialFiles: string[] = [];
    let totalMono = 0;

    for (const file of nonTestFiles) {
      const rel = path.relative(srcRoot, file).replace(/\\/g, '/');
      const content = fs.readFileSync(file, 'utf8');
      if (/text-\[[^\]]*px\]/.test(content)) rawPxViolations.push(rel);
      if (/\bfont-extrabold\b/.test(content)) extraBoldViolations.push(rel);
      if (/\bfont-editorial\b/.test(content)) editorialFiles.push(rel);
      totalMono += (content.match(/\bfont-mono\b/g) ?? []).length;
    }

    expect(rawPxViolations).toEqual([]);
    expect(extraBoldViolations).toEqual([]);
    expect(editorialFiles.sort()).toEqual([
      'components/brand/AloraLogo.tsx',
      'components/splash/AloraSplashScreen.tsx',
      'features/auth/LoginPage.tsx',
    ]);
    expect(totalMono).toBeLessThanOrEqual(130);

    for (const retiredUiHeading of [
      'features/auth/TopNavHeader.tsx',
      'features/dashboard/DashboardPage.tsx',
      'features/dashboard/ExecutiveAssetBanner.tsx',
    ]) {
      const src = fs.readFileSync(path.join(srcRoot, retiredUiHeading), 'utf8');
      expect(src).not.toContain('font-editorial');
    }
  });

  it('4. proves every WCAG 2.2 AA contrast pair across .alora-canvas-atelier >= 4.5:1 and >= Proposal §3.4', () => {
    const topStop = hexToRgb('#EFECE4');
    const midStop = hexToRgb('#EAE6DD');
    const botStop = hexToRgb('#E6E2D8');
    const navy = hexToRgb('#0B1D3A');
    const gold = hexToRgb('#B5895A');
    const white = hexToRgb('#FFFFFF');
    const linen = hexToRgb('#F5F3EC');

    const topPlusGold = compositeOver(gold, 0.04, topStop);
    const topPlusNavy = compositeOver(navy, 0.032, topStop);
    const darkestDotPixel = compositeOver(navy, 0.024, botStop);

    const proposalPairs: ReadonlyArray<{
      hex: string;
      midBaseline: number;
      darkStopBaseline: number;
      dotPixelBaseline: number;
    }> = [
      { hex: '#14171A', midBaseline: 14.45, darkStopBaseline: 13.54, dotPixelBaseline: 13.26 },
      { hex: '#0B1D3A', midBaseline: 13.48, darkStopBaseline: 12.63, dotPixelBaseline: 12.38 },
      { hex: '#334155', midBaseline: 8.31, darkStopBaseline: 7.79, dotPixelBaseline: 7.63 },
      { hex: '#526071', midBaseline: 5.16, darkStopBaseline: 4.83, dotPixelBaseline: 4.73 },
      { hex: '#7A5326', midBaseline: 5.45, darkStopBaseline: 5.11, dotPixelBaseline: 5.01 },
      { hex: '#5E3F12', midBaseline: 7.68, darkStopBaseline: 7.20, dotPixelBaseline: 7.05 },
      { hex: '#6E2319', midBaseline: 8.79, darkStopBaseline: 8.24, dotPixelBaseline: 8.07 },
      { hex: '#24422C', midBaseline: 8.92, darkStopBaseline: 8.36, dotPixelBaseline: 8.19 },
    ];

    for (const pair of proposalPairs) {
      const fg = hexToRgb(pair.hex);
      for (const surface of [topStop, topPlusGold, topPlusNavy, midStop, botStop, darkestDotPixel]) {
        expect(contrastRatioRgb(fg, surface)).toBeGreaterThanOrEqual(4.5);
      }
      expect(Number(contrastRatioRgb(fg, midStop).toFixed(2))).toBeGreaterThanOrEqual(pair.midBaseline);
      expect(Number(contrastRatioRgb(fg, botStop).toFixed(2))).toBeGreaterThanOrEqual(pair.darkStopBaseline);
      expect(Number(contrastRatioRgb(fg, darkestDotPixel).toFixed(2))).toBeGreaterThanOrEqual(
        pair.dotPixelBaseline,
      );
    }

    for (const cardInk of ['#14171A', '#334155', '#526071']) {
      expect(contrastRatioRgb(hexToRgb(cardInk), white)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatioRgb(hexToRgb(cardInk), linen)).toBeGreaterThanOrEqual(4.5);
    }
    for (const bannerInk of ['#FFFFFF', '#F5EFE6', '#D4AF7A']) {
      expect(contrastRatioRgb(hexToRgb(bannerInk), navy)).toBeGreaterThanOrEqual(4.5);
    }
    expect(Number(contrastRatioRgb(hexToRgb('#928A7A'), white).toFixed(2))).toBe(3.42);
    expect(Number(contrastRatioRgb(hexToRgb('#928A7A'), linen).toFixed(2))).toBe(3.08);
  });

  it('5. preserves the canonical Zero-Leak baseline (Rp 19.834.200 / 150 = 87+28+23+12 / Selisih Rp 0)', () => {
    const seed = createInitialAloraState();
    const report = calculateFactoryValuation({
      models: seed.models,
      motifs: seed.fabricMotifs,
      rolls: seed.fabricRolls,
      spks: seed.spks,
      spkMotifs: seed.spkMotifs,
      qcInspections: seed.qcInspections,
      fgBatches: seed.fgBatches,
      outboundLogs: seed.outboundLogs,
      customerReturns: seed.customerReturns,
      inventoryItems: seed.inventoryItems,
      inventoryTransactions: seed.inventoryTransactions,
      pieceRateLedger: seed.pieceRateLedger,
      wasteLogs: seed.wasteLogs,
    });
    const buckets = getReconciledAssetDisplayBuckets(report);

    const cutPcs = report.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0);
    const wipPcs = report.motifBreakdowns.reduce((s, m) => s + m.preQcPcs, 0);
    const transitPcs = report.motifBreakdowns.reduce(
      (s, m) => s + m.transitGradeAPcs + m.transitGradeBPcs + m.returnPendingQcPcs,
      0,
    );
    const readyFgPcs = report.motifBreakdowns.reduce(
      (s, m) => s + m.fgReadyGradeAPcs + m.fgReadyGradeBPcs,
      0,
    );
    const shippedPcs = report.motifBreakdowns.reduce(
      (s, m) => s + m.netShippedGradeAPcs + m.netShippedGradeBPcs,
      0,
    );

    expect(buckets.totalFactoryAssetRp).toBe(19_834_200);
    expect(cutPcs).toBe(150);
    expect(wipPcs).toBe(87);
    expect(transitPcs).toBe(28);
    expect(readyFgPcs).toBe(23);
    expect(shippedPcs).toBe(12);
    expect(wipPcs + transitPcs + readyFgPcs + shippedPcs).toBe(150);
    expect(Math.abs(report.conservationDriftExactRp)).toBe(0);
  });
});
