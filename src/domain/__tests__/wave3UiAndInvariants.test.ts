import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AloraLogo } from '../../components/brand/AloraLogo';
import { EntityThumbnail, MetricCard, StatusBadge } from '../../components/shared';
import { SETTLED_FRAME } from '../../components/splash/AloraSplashScreen';
import aloraLogoRevealLottie from '../../components/splash/aloraLogoRevealLottie.json';
import { createBlankAloraState, createInitialAloraState } from '../../data/seedIndex';
import { SEED_MODEL_SWATCHES, SEED_MOTIF_SWATCHES } from '../../data/seedSwatches';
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

interface LottieAssetLike {
  id?: string;
  p?: string;
  u?: string;
  e?: number;
}

async function importNodeBuiltin<T>(specifier: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ specifier);
  return mod as T;
}

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) {
    throw new Error(`Invalid 6-digit hex color: ${hex}`);
  }
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function srgbToLinear(channel: number): number {
  return channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexToRgb(hex);
  return (
    0.2126 * srgbToLinear(r) +
    0.7152 * srgbToLinear(g) +
    0.0722 * srgbToLinear(b)
  );
}

function contrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function countLines(content: string): number {
  if (content.length === 0) return 0;
  return content.replace(/\r?\n$/, '').split(/\r?\n/).length;
}

function inspectLottieTree(root: unknown): { trimPathCount: number; bezierXValues: number[] } {
  let trimPathCount = 0;
  const bezierXValues: number[] = [];
  const collectX = (tangent: unknown): void => {
    if (!tangent || typeof tangent !== 'object') return;
    const x = (tangent as { x?: unknown }).x;
    if (typeof x === 'number') bezierXValues.push(x);
    else if (Array.isArray(x)) {
      for (const item of x) if (typeof item === 'number') bezierXValues.push(item);
    }
  };
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (!node || typeof node !== 'object') return;
    const rec = node as Record<string, unknown>;
    if (rec.ty === 'tm') trimPathCount += 1;
    if (typeof rec.t === 'number') {
      collectX(rec.o);
      collectX(rec.i);
    }
    for (const value of Object.values(rec)) visit(value);
  };
  visit(root);
  return { trimPathCount, bezierXValues };
}

describe('Wave 3 UI Contracts & Architectural Invariants', () => {
  describe('1. WCAG 2.2 AA Contrast Ratio Mathematical Proof', () => {
    it('proves --color-alora-muted (#334155) meets WCAG AA (>= 4.5) on all light surfaces', () => {
      const surfaces = ['#FFFFFF', '#F5F3EC', '#EAE6DD'] as const;
      for (const bg of surfaces) {
        expect(contrastRatio('#334155', bg)).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('proves --color-alora-passive (#526071) meets WCAG AA (>= 4.5) on calibrated light surfaces', () => {
      const surfaces = ['#FFFFFF', '#F5F3EC', '#EAE6DD'] as const;
      for (const bg of surfaces) {
        expect(contrastRatio('#526071', bg)).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('proves --color-alora-gold-ink (#7A5326) meets WCAG AA (>= 4.5) on white and linen surfaces', () => {
      const surfaces = ['#FFFFFF', '#F5F3EC', '#EAE6DD'] as const;
      for (const bg of surfaces) {
        expect(contrastRatio('#7A5326', bg)).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('proves dark-surface text and focus rings (#D4AF7A and #F5EFE6) meet WCAG AA (>= 4.5) on #0B1D3A', () => {
      expect(contrastRatio('#D4AF7A', '#0B1D3A')).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio('#F5EFE6', '#0B1D3A')).toBeGreaterThanOrEqual(4.5);
    });

    it('proves all StatusBadge foreground/background pairs & neutral/planned tokens meet WCAG AA', () => {
      const badgePairs: ReadonlyArray<{ tone: string; fg: string; bg: string }> = [
        { tone: 'neutral', fg: '#14171A', bg: '#E5E0D5' },
        { tone: 'navy', fg: '#FFFFFF', bg: '#0B1D3A' },
        { tone: 'gold', fg: '#5C3A16', bg: '#F2E4D0' },
        { tone: 'success', fg: '#24422C', bg: '#E2ECE0' },
        { tone: 'warning', fg: '#5E3F12', bg: '#F4E8CD' },
        { tone: 'danger', fg: '#6E2319', bg: '#F3E4DF' },
        { tone: 'info', fg: '#122642', bg: '#E0E8F2' },
      ];
      for (const pair of badgePairs) {
        expect(contrastRatio(pair.fg, pair.bg)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrastRatio('#14171A', '#E5E0D5')).toBeGreaterThanOrEqual(8);
      const neutralHtml = renderToStaticMarkup(React.createElement(StatusBadge, { label: 'Rencana', tone: 'neutral' }));
      expect(neutralHtml).toContain('border-alora-neutral-border bg-alora-neutral-bg text-alora-neutral-ink');
      for (const accent of ['slate', 'neutral'] as const) {
        const cardHtml = renderToStaticMarkup(React.createElement(MetricCard, { label: 'KPI', value: '0', accent }));
        expect(cardHtml).toContain('border-l-alora-planned');
      }
    });

    it('proves legacy #8C9298 and decorative #B5895A fail WCAG AA (< 4.5) on #FFFFFF', () => {
      expect(contrastRatio('#8C9298', '#FFFFFF')).toBeLessThan(4.5);
      expect(contrastRatio('#B5895A', '#FFFFFF')).toBeLessThan(4.5);
    });
  });

  describe('2. EntityThumbnail & seedSwatches Behavior', () => {
    it('populates valid compact SVG data-URI swatches (< 2048 chars) on all seed models and motifs while blank state stays empty', () => {
      const seed = createInitialAloraState();
      const blank = createBlankAloraState();

      expect(seed.models.length).toBeGreaterThan(0);
      expect(seed.fabricMotifs.length).toBeGreaterThan(0);
      expect(blank.models).toHaveLength(0);
      expect(blank.fabricMotifs).toHaveLength(0);

      for (const model of seed.models) {
        expect(model.samplePhotoUrl.startsWith('data:image/svg+xml')).toBe(true);
        expect(model.samplePhotoUrl.length).toBeLessThan(2048);
        expect(decodeURIComponent(model.samplePhotoUrl)).toContain('<svg');
      }

      for (const motif of seed.fabricMotifs) {
        expect(motif.photoUrl.startsWith('data:image/svg+xml')).toBe(true);
        expect(motif.photoUrl.length).toBeLessThan(2048);
        expect(decodeURIComponent(motif.photoUrl)).toContain('<svg');
      }
    });

    it('renders paired EntityThumbnail with 2 lazy-loaded img tags and proper alt attributes', () => {
      const markup = renderToStaticMarkup(
        React.createElement(EntityThumbnail, {
          src: SEED_MODEL_SWATCHES['MDL-MLS'],
          alt: 'Melisa Oneset Kancing',
          secondarySrc: SEED_MOTIF_SWATCHES['mtf-polka-navy'],
          secondaryAlt: 'Polkadot Klasik Deep Navy',
          fallbackCode: 'MDL-MLS',
          size: 'md',
        })
      );

      const imgMatches = markup.match(/<img\b[^>]*>/g) ?? [];
      expect(imgMatches).toHaveLength(2);
      for (const imgTag of imgMatches) {
        expect(imgTag).toContain('loading="lazy"');
      }
      expect(markup).toContain('alt="Melisa Oneset Kancing"');
      expect(markup).toContain('alt="Polkadot Klasik Deep Navy"');
    });

    it('renders crisp fallback code "01" with aria-label when src is empty and fallbackCode is "MDL-01"', () => {
      const markup = renderToStaticMarkup(
        React.createElement(EntityThumbnail, {
          src: '',
          alt: 'Model Sampel 01',
          fallbackCode: 'MDL-01',
          size: 'sm',
        })
      );

      expect(markup).not.toContain('<img');
      expect(markup).toContain('aria-label="Model Sampel 01"');
      expect(markup).toContain('>01</span>');
    });
  });

  describe('3. Splash Lottie Asset Integrity', () => {
    it('satisfies lightweight pure-vector v3 Lottie constraints, Trim Paths, easing bounds, and settled frame', () => {
      const serialized = JSON.stringify(aloraLogoRevealLottie);
      const byteLength = new TextEncoder().encode(serialized).byteLength;
      const assets = aloraLogoRevealLottie.assets as ReadonlyArray<LottieAssetLike>;
      const { trimPathCount, bezierXValues } = inspectLottieTree(aloraLogoRevealLottie);

      expect(byteLength).toBeLessThanOrEqual(20_000);
      expect(aloraLogoRevealLottie.fr).toBe(60);
      expect(aloraLogoRevealLottie.ip).toBe(0);
      expect(aloraLogoRevealLottie.op).toBeGreaterThan(0);
      expect(aloraLogoRevealLottie.op).toBeLessThanOrEqual(144);
      expect(Array.isArray(assets)).toBe(true);
      expect(assets).toHaveLength(0);
      expect(
        assets.filter(
          (asset) =>
            typeof asset.p === 'string' &&
            (/\.(png|jpe?g|webp|gif|bmp)$/i.test(asset.p) ||
              asset.p.startsWith('data:image/'))
        )
      ).toHaveLength(0);
      expect(aloraLogoRevealLottie.layers.length).toBeGreaterThan(0);
      expect(trimPathCount).toBeGreaterThan(0);
      expect(bezierXValues.length).toBeGreaterThan(0);
      for (const x of bezierXValues) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
      }
      expect(serialized).not.toContain('AtelierRing');
      expect(aloraLogoRevealLottie.w).toBe(360);
      expect(aloraLogoRevealLottie.h).toBe(360);
      expect(SETTLED_FRAME).toBeGreaterThanOrEqual(100);
      expect(SETTLED_FRAME).toBeLessThanOrEqual(aloraLogoRevealLottie.op);
    });

    it('renders official AloraLogo across navy, light, strict 1-bit monochrome, and xs thermal size', () => {
      const navyHtml = renderToStaticMarkup(
        React.createElement(AloraLogo, { variant: 'navy', size: 'md', showWordmark: false })
      );
      const lightHtml = renderToStaticMarkup(
        React.createElement(AloraLogo, { variant: 'light', size: 'md', showWordmark: false })
      );
      const monoHtml = renderToStaticMarkup(
        React.createElement(AloraLogo, { variant: 'monochrome', size: 'xs', showWordmark: false })
      );

      expect(navyHtml).toContain('viewBox="0 0 120 120"');
      expect(navyHtml).toContain('<linearGradient');
      expect(lightHtml).toContain('viewBox="0 0 120 120"');
      expect(lightHtml).toContain('<linearGradient');

      expect(monoHtml).toContain('viewBox="0 0 120 120"');
      expect(monoHtml).toContain('width="18"');
      expect(monoHtml).toContain('height="18"');
      expect(monoHtml).not.toContain('<linearGradient');
      expect(monoHtml).not.toContain('opacity=');

      const paintMatches = [...monoHtml.matchAll(/\b(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]);
      expect(paintMatches.length).toBeGreaterThan(0);
      for (const paint of paintMatches) {
        expect(['#000000', '#FFFFFF', 'none']).toContain(paint);
      }
    });

    it('declares SVG/PNG favicons, apple-touch-icon, and theme-color in index.html', async () => {
      const fs = await importNodeBuiltin<NodeFsModule>('node:fs');
      const path = await importNodeBuiltin<NodePathModule>('node:path');
      const url = await importNodeBuiltin<NodeUrlModule>('node:url');
      const repoRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');
      const indexHtml = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8');

      expect(indexHtml).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg" />');
      expect(indexHtml).toContain('<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />');
      expect(indexHtml).toContain('<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />');
      expect(indexHtml).toContain('<meta name="theme-color" content="#0B1D3A" />');
    });
  });

  describe('4. Zero-Leak Ledger Conservation & Display Bucket Reconciliation', () => {
    it('maintains < 1e-9 exact conservation drift and exact Rp 0 integer reconciliation on seed data', () => {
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

      expect(Math.abs(report.conservationDriftExactRp)).toBeLessThan(1e-9);

      const buckets = getReconciledAssetDisplayBuckets(report);

      expect(buckets.totalSpkInputsRp).toBeGreaterThan(0);
      expect(buckets.totalFactoryAssetRp).toBeGreaterThan(0);
      expect(buckets.inGrossKainRp - buckets.removedDefectiveKainRp).toBe(buckets.inNetKainRp);
      expect(buckets.inNetKainRp + buckets.inNetAccRp + buckets.inLaborRp).toBe(
        buckets.totalSpkInputsRp
      );
      expect(
        buckets.preQcWipRp +
          buckets.postQcTransitRp +
          buckets.fgReadyGradeARp +
          buckets.fgReadyGradeBRp +
          buckets.shippedCogsRp
      ).toBe(buckets.totalSpkAccountedRp);
      expect(buckets.totalSpkInputsRp).toBe(buckets.totalSpkAccountedRp);
      expect(buckets.fgAssetRp).toBe(
        buckets.fgReadyGradeARp + buckets.fgReadyGradeBRp
      );
      expect(buckets.totalFactoryAssetRp).toBe(
        buckets.fabricAssetRp +
          buckets.accAssetRp +
          buckets.wipAssetRp +
          buckets.fgAssetRp
      );
    });
  });

  describe('5. Project-Wide <= 400 Lines Modularity Guard (AGENTS.md)', () => {
    it('enforces <= 400 lines on every .ts and .tsx file inside src/', async () => {
      const fs = await importNodeBuiltin<NodeFsModule>('node:fs');
      const path = await importNodeBuiltin<NodePathModule>('node:path');
      const url = await importNodeBuiltin<NodeUrlModule>('node:url');

      const testFilePath = url.fileURLToPath(import.meta.url);
      const srcDir = path.resolve(path.dirname(testFilePath), '../..');
      const discovered: string[] = [];

      const walk = (dir: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(fullPath);
          } else if (
            entry.isFile() &&
            (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))
          ) {
            discovered.push(fullPath);
          }
        }
      };

      walk(srcDir);
      expect(discovered.length).toBeGreaterThan(0);

      const violations: string[] = [];
      for (const filePath of discovered) {
        const lineCount = countLines(fs.readFileSync(filePath, 'utf8'));
        if (lineCount > 400) {
          violations.push(`${path.relative(srcDir, filePath)}: ${lineCount} lines`);
        }
      }

      expect(violations).toEqual([]);
    });
  });
});
