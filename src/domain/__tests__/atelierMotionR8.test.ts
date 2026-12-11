import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { EntityThumbnail } from '../../components/shared/EntityThumbnail';
import { ListLoadMoreBar } from '../../components/shared/ListLoadMoreBar';
import { createInitialAloraState } from '../../data/seedIndex';
import { SEED_MODEL_SWATCHES, SEED_MOTIF_SWATCHES } from '../../data/seedSwatches';
import { TopNavHeader } from '../../features/auth/TopNavHeader';
import {
  ATELIER_COUTURE_EASING,
  ATELIER_GLIDE_MS,
  computeFlipDelta,
  computeScrollProgress,
  isBelowScrollRevealThreshold,
  runFlipPillGlide,
} from '../../hooks/useAtelierChoreography';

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
  const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
  return { fs, path, srcRoot };
}

describe('R8 — Calm-Soft Atelier UI Motion & Brand Wordmark Token', () => {
  it('1. declares --font-brand-wordmark, .alora-brand-wordmark, additive R8 tokens, and silk page transitions', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');
    const ptCss = fs.readFileSync(path.join(srcRoot, 'features/auth/pageTransition.css'), 'utf8');

    expect(css).toContain('--font-brand-wordmark: "Cinzel", "Cormorant Garamond", Georgia, serif;');
    expect(css).toContain('.alora-brand-wordmark');
    expect(css).toContain('font-family: var(--font-brand-wordmark);');
    expect(css).toContain('font-synthesis: none;');

    for (const token of [
      '--duration-atelier-glide: 380ms;',
      '--duration-atelier-scroll: 460ms;',
      '--duration-atelier-shimmer: 540ms;',
      '--ease-couture: cubic-bezier(0.22, 1, 0.36, 1);',
    ]) {
      expect(css).toContain(token);
    }

    expect(css).toContain('.alora-scroll-filament');
    expect(css).toContain('scaleX(var(--alora-scroll-progress, 0))');
    expect(css).toContain('.alora-vt-header[data-scrolled="true"] .alora-glass-linen');
    expect(css).toContain('[data-alora-scroll-reveal="pending"]');
    expect(css).toContain('[data-alora-scroll-reveal="visible"]');
    expect(css).toContain('.alora-data-load-bar');
    expect(css).toContain('.alora-loadmore-summary');
    expect(css).toContain('.alora-loadmore-btn-pulse');
    expect(css).toContain('.alora-subtab-btn[data-active=\'true\']::before');

    expect(ptCss).toContain('translate3d(0, 8px, 0)');
    expect(ptCss).not.toContain('::view-transition-old(alora-header)');
  });

  it('2. keeps a single prefers-reduced-motion block and print block covering every R8 motion selector', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');

    const reducedMatches = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)/g) ?? [];
    expect(reducedMatches).toHaveLength(1);

    const reducedBlock = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
    for (const sel of [
      '.alora-scrim-frost',
      '.alora-loadmore-summary',
      '.alora-loadmore-btn-pulse',
      '.alora-data-load-bar::after',
      '[data-alora-scroll-reveal="pending"]',
      '[data-alora-scroll-reveal="visible"]',
      '.alora-scroll-filament',
      '.alora-subtab-btn',
    ]) {
      expect(reducedBlock, `reduced-motion missing ${sel}`).toContain(sel);
    }

    const printBlock = css.match(/@media\s*print\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
    for (const sel of [
      '.alora-scroll-filament',
      '.alora-data-load-bar',
      '.alora-loadmore-summary',
      '.alora-loadmore-btn-pulse',
      '[data-alora-scroll-reveal="pending"]',
      '[data-alora-scroll-reveal="visible"]',
    ]) {
      expect(printBlock, `print block missing ${sel}`).toContain(sel);
    }
  });

  it('3. computes FLIP glide purely with translate3d (zero scaleX), respects reduced motion, and bounds scroll metrics', () => {
    expect(computeFlipDelta({ left: 20, top: 10, width: 90, height: 40 }, { left: 140, top: 10, width: 110, height: 40 })).toEqual({
      dx: -120,
      dy: 0,
    });
    expect(computeFlipDelta({ left: 20, top: 10, width: 90, height: 40 }, { left: 20.4, top: 10.2, width: 90, height: 40 })).toBeNull();
    expect(computeFlipDelta({ left: 0, top: 0, width: 0, height: 40 }, { left: 50, top: 0, width: 90, height: 40 })).toBeNull();

    const animateSpy = vi.fn();
    const fakeEl = {
      getBoundingClientRect: () => ({ left: 160, top: 12, width: 120, height: 44 }),
      animate: animateSpy,
    } as unknown as HTMLElement;

    expect(runFlipPillGlide(fakeEl, { left: 40, top: 12, width: 100, height: 44 }, true)).toBe(false);
    expect(animateSpy).not.toHaveBeenCalled();

    expect(runFlipPillGlide(fakeEl, { left: 40, top: 12, width: 100, height: 44 }, false)).toBe(true);
    expect(animateSpy).toHaveBeenCalledWith(
      [{ transform: 'translate3d(-120px, 0px, 0)' }, { transform: 'none' }],
      { duration: ATELIER_GLIDE_MS, easing: ATELIER_COUTURE_EASING },
    );
    const keyframesArg = JSON.stringify(animateSpy.mock.calls[0]?.[0] ?? []);
    expect(keyframesArg).not.toContain('scaleX');

    expect(computeScrollProgress(0, 2000, 800)).toBe(0);
    expect(computeScrollProgress(600, 2000, 800)).toBe(0.5);
    expect(computeScrollProgress(1500, 2000, 800)).toBe(1);
    expect(computeScrollProgress(100, 700, 800)).toBe(0);

    expect(isBelowScrollRevealThreshold(500, 800)).toBe(false);
    expect(isBelowScrollRevealThreshold(736, 800)).toBe(false);
    expect(isBelowScrollRevealThreshold(740, 800)).toBe(true);
  });

  it('4. renders TopNavHeader scroll filament safely and wires useAtelierChoreography + shimmer in AppShell', async () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const navHtml = renderToStaticMarkup(
      React.createElement(TopNavHeader, {
        currentUser: owner,
        companySettings: seed.companySettings,
        activeTab: 'dashboard',
        minStockAlerts: [],
        onSelectTab: () => undefined,
        onOpenQuickQr: () => undefined,
        onLogout: () => undefined,
      }),
    );
    expect(navHtml).toContain('alora-scroll-filament no-print');
    expect(navHtml).toContain('flex-nowrap items-center gap-1.5 overflow-x-auto');
    expect(navHtml).toContain('hidden shrink-0 items-center gap-1.5 xl:flex');
    expect(navHtml).not.toContain('bottom-1 h-0.5 bg-alora-gold-light');

    const { fs, path, srcRoot } = await resolveSrcRoot();
    const shellSrc = fs.readFileSync(path.join(srcRoot, 'features/auth/AppShell.tsx'), 'utf8');
    expect(shellSrc).toContain('useAtelierChoreography');
    expect(shellSrc).toContain('datasetEpoch');
    expect(shellSrc).toContain('alora-data-load-bar');
    expect(shellSrc).toContain('<PageTransitionStage');
    expect(shellSrc).not.toContain('vtActive');
    expect(shellSrc).not.toContain('data-vt-active');
  });

  it('5. renders ListLoadMoreBar arrival class and EntityThumbnail instant SSR/data-URI opacity-100 with fade classes', () => {
    const loadMoreHtml = renderToStaticMarkup(
      React.createElement(ListLoadMoreBar, {
        shownCount: 15,
        totalCount: 40,
        step: 15,
        unitLabel: 'roll',
        onLoadMore: () => undefined,
      }),
    );
    expect(loadMoreHtml).toContain('alora-loadmore-summary');
    expect(loadMoreHtml).toContain('Menampilkan 15 dari 40 roll');
    expect(loadMoreHtml).toContain('Muat lebih banyak (+15)');

    const dataUriHtml = renderToStaticMarkup(
      React.createElement(EntityThumbnail, {
        src: SEED_MODEL_SWATCHES['MDL-MLS'],
        alt: 'Melisa Oneset Kancing',
        secondarySrc: SEED_MOTIF_SWATCHES['mtf-polka-navy'],
        secondaryAlt: 'Polkadot Klasik Deep Navy',
        size: 'md',
      }),
    );
    expect(dataUriHtml).toContain('transition-opacity duration-300 ease-out opacity-100');
    expect(dataUriHtml).toContain('loading="lazy"');
    expect(dataUriHtml).toContain('alt="Melisa Oneset Kancing"');
    expect(dataUriHtml).toContain('alt="Polkadot Klasik Deep Navy"');

    const externalSsrHtml = renderToStaticMarkup(
      React.createElement(EntityThumbnail, {
        src: 'https://cdn.example.test/sample-fabric.jpg',
        alt: 'Kain Eksternal',
        size: 'sm',
      }),
    );
    expect(externalSsrHtml).toContain('transition-opacity duration-300 ease-out opacity-100');
    expect(externalSsrHtml).toContain('loading="lazy"');
    expect(externalSsrHtml).toContain('alt="Kain Eksternal"');
  });
});
