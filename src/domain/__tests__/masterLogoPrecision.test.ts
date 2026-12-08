import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AloraLogo } from '../../components/brand/AloraLogo';
import {
  ALORA_EMBLEM_VIEWBOX,
  ALORA_MASTER_LAYERS,
  ALORA_MASTER_NEEDLE_EYE_120,
  ALORA_MASTER_NEEDLE_EYE_LOTTIE_360,
} from '../../components/brand/aloraEmblemPaths';
import { BRAND_WORDMARK_FONT_FAMILY } from '../../components/brand/AloraPrintBrandLockup';
import { SETTLED_FRAME } from '../../components/splash/AloraSplashScreen';
import aloraLogoRevealLottie from '../../components/splash/aloraLogoRevealLottie.json';

interface NodeFsModule { readFileSync(filePath: string, encoding: 'utf8'): string; }
interface NodePathModule {
  dirname(filePath: string): string;
  join(...segments: string[]): string;
  resolve(...segments: string[]): string;
}
interface NodeUrlModule { fileURLToPath(url: string): string; }

async function importNodeBuiltin<T>(specifier: string): Promise<T> {
  return (await import(/* @vite-ignore */ specifier)) as T;
}

interface SubpathMetrics {
  minX: number; minY: number; maxX: number; maxY: number;
  width: number; height: number; area: number;
}

function extractSubpathMetrics(pathData: string): SubpathMetrics[] {
  const cmdRe = /([MLCZ])|(-?(?:\d+\.?\d*|\.\d+))/g;
  const tokens: string[] = [];
  let match: RegExpExecArray | null = cmdRe.exec(pathData);
  while (match !== null) {
    tokens.push(match[0]);
    match = cmdRe.exec(pathData);
  }

  const results: SubpathMetrics[] = [];
  let points: Array<[number, number]> = [];
  let cur: [number, number] = [0, 0];
  let start: [number, number] = [0, 0];
  let cmd = '';
  let i = 0;

  const flushSubpath = () => {
    if (points.length < 2) return;
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    let area2 = 0;
    for (let k = 0; k < points.length; k++) {
      const [x, y] = points[k];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      const [nx, ny] = points[(k + 1) % points.length];
      area2 += x * ny - nx * y;
    }
    results.push({
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
      area: Math.abs(area2) / 2,
    });
    points = [];
  };

  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok === 'M' || tok === 'L' || tok === 'C' || tok === 'Z') {
      cmd = tok;
      i += 1;
      if (cmd === 'M') {
        flushSubpath();
        const x = Number(tokens[i]);
        const y = Number(tokens[i + 1]);
        i += 2;
        cur = [x, y];
        start = [x, y];
        points.push(cur);
        cmd = 'L';
      } else if (cmd === 'Z') {
        points.push(start);
        cur = start;
      }
      continue;
    }

    if (cmd === 'L') {
      const x = Number(tokens[i]);
      const y = Number(tokens[i + 1]);
      i += 2;
      cur = [x, y];
      points.push(cur);
    } else if (cmd === 'C') {
      const x1 = Number(tokens[i]);
      const y1 = Number(tokens[i + 1]);
      const x2 = Number(tokens[i + 2]);
      const y2 = Number(tokens[i + 3]);
      const x3 = Number(tokens[i + 4]);
      const y3 = Number(tokens[i + 5]);
      i += 6;
      for (let s = 1; s <= 8; s++) {
        const t = s / 8;
        const mt = 1 - t;
        const px = mt ** 3 * cur[0] + 3 * mt ** 2 * t * x1 + 3 * mt * t ** 2 * x2 + t ** 3 * x3;
        const py = mt ** 3 * cur[1] + 3 * mt ** 2 * t * y1 + 3 * mt * t ** 2 * y2 + t ** 3 * y3;
        points.push([px, py]);
      }
      cur = [x3, y3];
    } else {
      i += 1;
    }
  }
  flushSubpath();
  return results;
}

interface LottieKeyframeLike {
  readonly t: number;
  readonly s?: ReadonlyArray<number>;
}
interface LottieAnimPropLike {
  readonly a: number;
  readonly k: number | ReadonlyArray<number> | ReadonlyArray<LottieKeyframeLike>;
}
interface LottieShapeLike {
  readonly ty: string;
  readonly nm?: string;
  readonly it?: ReadonlyArray<LottieShapeLike>;
  readonly c?: LottieAnimPropLike;
  readonly o?: LottieAnimPropLike;
  readonly e?: LottieAnimPropLike;
  readonly g?: { readonly p: number; readonly k: { readonly a: number; readonly k: ReadonlyArray<number> } };
}
interface LottieLayerLike {
  readonly ind: number;
  readonly nm: string;
  readonly td?: number;
  readonly tt?: number;
  readonly ks?: { readonly o?: LottieAnimPropLike; readonly s?: LottieAnimPropLike };
  readonly shapes?: ReadonlyArray<LottieShapeLike>;
}

function collectLottieShapes(items: ReadonlyArray<LottieShapeLike> | undefined): LottieShapeLike[] {
  const out: LottieShapeLike[] = [];
  if (!items) return out;
  for (const item of items) {
    out.push(item);
    if (item.ty === 'gr' && Array.isArray(item.it)) {
      out.push(...collectLottieShapes(item.it));
    }
  }
  return out;
}

describe('Master Vector Logo Precision & Upgraded Lottie Reveal', () => {
  it('1. crops cleaned 6-tone master layers tightly inside viewBox="0 0 120 120" ([2..118]) with zero microscopic trace specks', () => {
    expect(ALORA_EMBLEM_VIEWBOX).toBe('0 0 120 120');

    let globalMinX = Number.POSITIVE_INFINITY;
    let globalMinY = Number.POSITIVE_INFINITY;
    let globalMaxX = Number.NEGATIVE_INFINITY;
    let globalMaxY = Number.NEGATIVE_INFINITY;

    for (const [layerName, pathData] of Object.entries(ALORA_MASTER_LAYERS)) {
      expect(pathData.length, `${layerName} must be non-empty`).toBeGreaterThan(20);
      const subpaths = extractSubpathMetrics(pathData);
      expect(subpaths.length, `${layerName} must contain subpaths`).toBeGreaterThan(0);

      for (const sp of subpaths) {
        globalMinX = Math.min(globalMinX, sp.minX);
        globalMinY = Math.min(globalMinY, sp.minY);
        globalMaxX = Math.max(globalMaxX, sp.maxX);
        globalMaxY = Math.max(globalMaxY, sp.maxY);

        expect(sp.minX, `${layerName} subpath minX must stay >= 2`).toBeGreaterThanOrEqual(2);
        expect(sp.maxX, `${layerName} subpath maxX must stay <= 118`).toBeLessThanOrEqual(118);
        expect(sp.minY, `${layerName} subpath minY must stay >= 2`).toBeGreaterThanOrEqual(2);
        expect(sp.maxY, `${layerName} subpath maxY must stay <= 118`).toBeLessThanOrEqual(118);

        // Zero microscopic auto-trace dust: every kept subpath spans >= 0.8 units in 120x120 (>= ~3.8px source) and encloses area > 0.2
        expect(Math.max(sp.width, sp.height), `${layerName} must have zero dust specks`).toBeGreaterThanOrEqual(0.8);
        expect(sp.area, `${layerName} must have zero degenerate area specks`).toBeGreaterThan(0.2);
      }
    }

    expect(globalMinX).toBeGreaterThanOrEqual(3.5);
    expect(globalMaxX).toBeLessThanOrEqual(116.5);
    expect(globalMaxX - globalMinX).toBeGreaterThanOrEqual(108);
    expect(globalMaxY - globalMinY).toBeGreaterThanOrEqual(100);
  });

  it('2. renders crisp navy (with #FFFFFF specular highlight), light (gold + deep navy), and strict 1-bit monochrome variants', () => {
    const navyHtml = renderToStaticMarkup(
      React.createElement(AloraLogo, { variant: 'navy', size: 'lg', showWordmark: true })
    );
    const lightHtml = renderToStaticMarkup(
      React.createElement(AloraLogo, { variant: 'light', size: 'md', showWordmark: true })
    );
    const monoHtml = renderToStaticMarkup(
      React.createElement(AloraLogo, { variant: 'monochrome', size: 'xs', showWordmark: false })
    );

    expect(navyHtml).toContain('viewBox="0 0 120 120"');
    expect(navyHtml).toContain('<linearGradient');
    expect(navyHtml).toContain('fill="#FFFFFF"');
    expect(navyHtml).toContain('font-editorial');
    expect(navyHtml).toContain('alora-brand-wordmark');
    expect(navyHtml).toContain(BRAND_WORDMARK_FONT_FAMILY.split(',')[0]);

    expect(lightHtml).toContain('viewBox="0 0 120 120"');
    expect(lightHtml).toContain('<linearGradient');
    expect(lightHtml).toContain('#0B1D3A');
    expect(lightHtml).toContain('#B5895A');

    expect(monoHtml).toContain('viewBox="0 0 120 120"');
    expect(monoHtml).toContain('width="18"');
    expect(monoHtml).toContain('height="18"');
    expect(monoHtml).not.toContain('<linearGradient');
    expect(monoHtml).not.toContain('opacity=');
    const monoPaints = [...monoHtml.matchAll(/\b(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]);
    expect(monoPaints.length).toBeGreaterThan(0);
    for (const paint of monoPaints) {
      expect(['#000000', '#FFFFFF', 'none']).toContain(paint);
    }
  });

  it('3. keeps upgraded Lottie reveal <= 20,000 bytes and locks needle-eye center between 120x120 SVG and 360x360 Lottie', () => {
    const serialized = JSON.stringify(aloraLogoRevealLottie);
    const bytes = new TextEncoder().encode(serialized).byteLength;

    expect(bytes).toBeLessThanOrEqual(20_000);
    expect(aloraLogoRevealLottie.w).toBe(360);
    expect(aloraLogoRevealLottie.h).toBe(360);
    expect(aloraLogoRevealLottie.fr).toBe(60);
    expect(aloraLogoRevealLottie.op).toBeLessThanOrEqual(144);
    expect(SETTLED_FRAME).toBeLessThanOrEqual(aloraLogoRevealLottie.op);
    expect(aloraLogoRevealLottie.assets).toHaveLength(0);

    const expectedLottieX = (ALORA_MASTER_NEEDLE_EYE_120[0] - 60) * 3;
    const expectedLottieY = (ALORA_MASTER_NEEDLE_EYE_120[1] - 60) * 3;
    expect(Math.abs(ALORA_MASTER_NEEDLE_EYE_LOTTIE_360[0] - expectedLottieX)).toBeLessThan(0.2);
    expect(Math.abs(ALORA_MASTER_NEEDLE_EYE_LOTTIE_360[1] - expectedLottieY)).toBeLessThan(0.2);
  });

  it('4. enforces <= 400-line modularity limit across every Workstream 1 owned TypeScript/TSX file', async () => {
    const [fs, path, url] = await Promise.all([
      importNodeBuiltin<NodeFsModule>('node:fs'),
      importNodeBuiltin<NodePathModule>('node:path'),
      importNodeBuiltin<NodeUrlModule>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');

    const budgets: ReadonlyArray<{ readonly rel: string; readonly maxLines: number }> = [
      { rel: 'components/brand/aloraEmblemMasterLayers.ts', maxLines: 260 },
      { rel: 'components/brand/aloraEmblemPaths.ts', maxLines: 260 },
      { rel: 'components/brand/AloraLogo.tsx', maxLines: 230 },
      { rel: 'domain/__tests__/masterLogoPrecision.test.ts', maxLines: 400 },
    ];

    for (const { rel, maxLines } of budgets) {
      const content = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      const lineCount = content.split(/\r?\n/).length;
      expect(lineCount, `${rel} must be <= ${maxLines} lines`).toBeLessThanOrEqual(maxLines);
      if (rel.endsWith('.tsx')) {
        expect(content).not.toMatch(/text-\[[^\]]*px\]/);
        expect(content).not.toMatch(/\bfont-mono\b/);
      }
    }
  });

  it('5. uses 3 pure-white staggered calligraphic track-matte pairs with zero wire-guides and zero frame-0 uniform fade', () => {
    const layers = aloraLogoRevealLottie.layers as ReadonlyArray<LottieLayerLike>;
    const allNames = layers.flatMap((layer) => collectLottieShapes(layer.shapes).map((s) => s.nm ?? ''));
    for (const forbidden of ['SilkUpperGuide', 'SilkLowerGuide', 'MonogramGuideLeft', 'MonogramGuideRight']) {
      expect(allNames, `${forbidden} wire-guide group must be removed`).not.toContain(forbidden);
    }

    const pairs = [
      { matte: 'LeftStemMatte', content: 'MonogramALeft', minStart: 0, maxStart: 0, maxEnd: 26 },
      { matte: 'RightBevelMatte', content: 'MonogramARight', minStart: 10, maxStart: 18, maxEnd: 40 },
      { matte: 'SilkRibbonMatte', content: 'TwinSilkRibbon', minStart: 16, maxStart: 24, maxEnd: 56 },
    ] as const;

    const starts: number[] = [];
    for (const { matte, content, minStart, maxStart, maxEnd } of pairs) {
      const matteIdx = layers.findIndex((l) => l.nm === matte);
      const contentIdx = layers.findIndex((l) => l.nm === content);
      expect(matteIdx, `${matte} must exist`).toBeGreaterThanOrEqual(0);
      expect(contentIdx, `${content} must immediately follow ${matte}`).toBe(matteIdx + 1);

      const matteLayer = layers[matteIdx];
      const contentLayer = layers[contentIdx];
      expect(matteLayer.td, `${matte} must declare td: 1`).toBe(1);
      expect(contentLayer.tt, `${content} must declare tt: 1`).toBe(1);
      expect(matteLayer.ks?.o).toMatchObject({ a: 0, k: 100 });
      expect(contentLayer.ks?.o, `${content} must not use frame-0 uniform fade`).toMatchObject({ a: 0, k: 100 });

      const matteShapes = collectLottieShapes(matteLayer.shapes);
      const stroke = matteShapes.find((s) => s.ty === 'st');
      expect(stroke?.c, `${matte} stroke must be pure #FFFFFF [1,1,1,1]`).toMatchObject({ a: 0, k: [1, 1, 1, 1] });
      expect(stroke?.o?.k).toBe(100);

      const trim = matteShapes.find((s) => s.ty === 'tm');
      expect(trim?.e?.a).toBe(1);
      const trimKfs = trim!.e!.k as ReadonlyArray<LottieKeyframeLike>;
      const startT = trimKfs[0]!.t;
      const endT = trimKfs[trimKfs.length - 1]!.t;
      expect(startT).toBeGreaterThanOrEqual(minStart);
      expect(startT).toBeLessThanOrEqual(maxStart);
      expect(endT).toBeLessThanOrEqual(maxEnd);
      expect(trimKfs[0]?.s?.[0]).toBe(0);
      expect(trimKfs[trimKfs.length - 1]?.s?.[0]).toBe(100);
      starts.push(startT);

      for (const item of collectLottieShapes(contentLayer.shapes)) {
        if (item.ty === 'tr') expect(item.o, `${content} child transform must not delay opacity`).toMatchObject({ a: 0, k: 100 });
      }
    }
    expect(starts[0]).toBeLessThan(starts[1]);
    expect(starts[1]).toBeLessThan(starts[2]);
  });

  it('6. keeps GoldThreadLoop behind MonogramALeft/Right with warm gold stops (R>G>B) and smooth eye threading', () => {
    const layers = aloraLogoRevealLottie.layers as ReadonlyArray<LottieLayerLike>;
    const monoLeft = layers.find((l) => l.nm === 'MonogramALeft');
    const monoRight = layers.find((l) => l.nm === 'MonogramARight');
    const goldLoop = layers.find((l) => l.nm === 'GoldThreadLoop');
    const threadEye = layers.find((l) => l.nm === 'ThreadThroughEye');

    expect(monoLeft).toBeDefined();
    expect(monoRight).toBeDefined();
    expect(goldLoop).toBeDefined();
    expect(threadEye).toBeDefined();
    expect(goldLoop!.ind).toBeGreaterThan(monoLeft!.ind);
    expect(goldLoop!.ind).toBeGreaterThan(monoRight!.ind);
    expect(layers.indexOf(goldLoop!)).toBeGreaterThan(layers.indexOf(monoLeft!));

    const goldShapes = collectLottieShapes(goldLoop!.shapes);
    const goldTrim = goldShapes.find((s) => s.ty === 'tm');
    expect(goldTrim?.e?.a).toBe(1);
    const goldTrimKfs = goldTrim!.e!.k as ReadonlyArray<LottieKeyframeLike>;
    expect(goldTrimKfs[0]?.t).toBe(58);
    expect(goldTrimKfs[goldTrimKfs.length - 1]?.t).toBe(76);

    const eyeShapes = collectLottieShapes(threadEye!.shapes);
    const eyeTrim = eyeShapes.find((s) => s.ty === 'tm');
    expect(eyeTrim?.e?.a).toBe(1);
    const eyeTrimKfs = eyeTrim!.e!.k as ReadonlyArray<LottieKeyframeLike>;
    expect(eyeTrimKfs[0]?.t).toBeGreaterThanOrEqual(72);
    expect(eyeTrimKfs[eyeTrimKfs.length - 1]?.t).toBeGreaterThanOrEqual(90);

    for (const [label, shapes] of [
      ['GoldThreadLoop', goldShapes],
      ['ThreadThroughEye', eyeShapes],
    ] as const) {
      const gradStroke = shapes.find((s) => s.ty === 'gs');
      expect(gradStroke?.g, `${label} must use gradient stroke`).toBeDefined();
      const { p, k } = gradStroke!.g!;
      expect(p).toBeGreaterThanOrEqual(3);
      for (let idx = 0; idx < p; idx++) {
        const r = k.k[idx * 4 + 1];
        const g = k.k[idx * 4 + 2];
        const b = k.k[idx * 4 + 3];
        expect(r, `${label} stop ${idx} must have R > G`).toBeGreaterThan(g);
        expect(g, `${label} stop ${idx} must have G > B`).toBeGreaterThan(b);
      }
    }
  });
});
