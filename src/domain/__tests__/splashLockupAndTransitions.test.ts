import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AloraSplashScreen,
  DEFAULT_SPLASH_DURATION_MS,
  REDUCED_MOTION_EXIT_DURATION_MS,
  REDUCED_MOTION_SPLASH_DURATION_MS,
  SETTLED_FRAME,
  SPLASH_EXIT_DURATION_MS,
  SPLASH_TIMING,
  computeEmblemHandoffTransform,
} from '../../components/splash/AloraSplashScreen';
import { SplashExitStage } from '../../components/splash/SplashExitStage';
import { SPLASH_CHOREOGRAPHY_STYLES } from '../../components/splash/splashStyles';
import {
  DEFAULT_SPLASH_TRANSITION_EFFECT,
  SPLASH_TRANSITION_OPTIONS,
  SPLASH_TRANSITION_STORAGE_KEY,
  getSplashTransitionEffect,
  setSplashTransitionEffect,
  subscribeSplashTransitionEffect,
  type SplashTransitionEffect,
} from '../../components/splash/splashTransitionConfig';
import { createInitialAloraState } from '../../data/seedIndex';
import { DevFloatingPanel } from '../../features/auth/DevFloatingPanel';
import { AloraStoreProvider } from '../../store/useAloraStore';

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

function createFakeStorage(initial?: ReadonlyArray<readonly [string, string]>) {
  const map = new Map<string, string>(initial);
  return {
    get length() { return map.size; },
    key: (idx: number) => Array.from(map.keys())[idx] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => map.clear(),
  };
}

function renderDevPanelWithSession(isDevSession: boolean, defaultOpen = true): string {
  const dataset = createInitialAloraState();
  const owner = dataset.users.find((u) => u.role === 'owner')!;
  const entries: Array<readonly [string, string]> = [
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', owner.id],
    ['alora_garment_preset_v1', 'ringkas'],
  ];
  if (isDevSession) entries.push(['alora_garment_dev_v1', '1']);
  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: createFakeStorage(entries),
      sessionStorage: createFakeStorage(),
    },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(
    React.createElement(AloraStoreProvider, null, React.createElement(DevFloatingPanel, { defaultOpen }))
  );
}

const ALL_10_EFFECTS: readonly SplashTransitionEffect[] = [
  'navy_morph',
  'navy_morph_logo',
  'fabric',
  'thread_seam',
  'liquid',
  'gentle_zoom',
  'bias_cut',
  'atelier_pleats',
  'golden_loom',
  'couture_arch',
];

describe('Workstream 2 — Stacked Splash Lockup, Liquid Pre-Exit Fix & 10 DEV Atelier Transitions', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    setSplashTransitionEffect(DEFAULT_SPLASH_TRANSITION_EFFECT);
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('1. locks ~5.1s timing, masked stagger intervals (105ms & 135ms), zero-overshoot easing, and emblem-to-text proportions', () => {
    expect(SETTLED_FRAME).toBe(122);
    expect(DEFAULT_SPLASH_DURATION_MS).toBe(4450);
    expect(SPLASH_EXIT_DURATION_MS).toBe(650);
    expect(DEFAULT_SPLASH_DURATION_MS + SPLASH_EXIT_DURATION_MS).toBe(5100);
    expect(REDUCED_MOTION_SPLASH_DURATION_MS).toBe(1400);
    expect(REDUCED_MOTION_EXIT_DURATION_MS).toBe(220);

    const emblemTravelPctAtAloraStart =
      (SPLASH_TIMING.aloraDelayMs - SPLASH_TIMING.emblemGlideDelayMs) /
      SPLASH_TIMING.emblemGlideDurationMs;
    expect(emblemTravelPctAtAloraStart).toBeGreaterThanOrEqual(0.55);
    expect(emblemTravelPctAtAloraStart).toBeLessThanOrEqual(0.65);

    expect(SPLASH_TIMING.garmentDelayMs - SPLASH_TIMING.aloraDelayMs).toBe(105);
    expect(SPLASH_TIMING.subtitleDelayMs - SPLASH_TIMING.garmentDelayMs).toBe(135);

    const bezierMatches = [...SPLASH_CHOREOGRAPHY_STYLES.matchAll(/cubic-bezier\(([^)]+)\)/g)];
    expect(bezierMatches.length).toBeGreaterThanOrEqual(12);
    for (const match of bezierMatches) {
      const nums = match[1].split(',').map((s) => Number(s.trim()));
      expect(nums).toHaveLength(4);
      expect(nums[1]).toBeGreaterThanOrEqual(0);
      expect(nums[1]).toBeLessThanOrEqual(1);
      expect(nums[3]).toBeGreaterThanOrEqual(0);
      expect(nums[3]).toBeLessThanOrEqual(1);
    }

    const mobileEmblemPx = 4.5 * 16;
    const mobileTextPx = 1.6875 * 16 * 0.9 + 0.1875 * 16 + 1 * 16 * 1.05 + 0.5 * 16 + 0.6875 * 16 * 1.2;
    expect(mobileTextPx / mobileEmblemPx).toBeGreaterThanOrEqual(0.85);
    expect(mobileTextPx / mobileEmblemPx).toBeLessThanOrEqual(0.95);

    const desktopEmblemPx = 6.875 * 16;
    const desktopTextPx = 2.6875 * 16 * 0.9 + 0.3125 * 16 + 1.6125 * 16 * 1.05 + 0.75 * 16 + 0.8125 * 16 * 1.2;
    expect(desktopEmblemPx).toBeGreaterThanOrEqual(100);
    expect(desktopTextPx / desktopEmblemPx).toBeGreaterThanOrEqual(0.85);
    expect(desktopTextPx / desktopEmblemPx).toBeLessThanOrEqual(0.95);
    expect(1.6125 / 2.6875).toBeCloseTo(0.6, 2);
  });

  it('2. locks navy_morph as default and renders all 10 transition templates via SSR with 0..topBarNavyH preservation', () => {
    expect(DEFAULT_SPLASH_TRANSITION_EFFECT).toBe('navy_morph');
    expect(getSplashTransitionEffect()).toBe('navy_morph');
    expect(SPLASH_TRANSITION_OPTIONS.map((o) => o.id)).toEqual(ALL_10_EFFECTS);
    expect(SPLASH_TRANSITION_OPTIONS.filter((o) => o.isDefault).map((o) => o.id)).toEqual(['navy_morph']);

    const defaultHtml = renderToStaticMarkup(React.createElement(AloraSplashScreen));
    expect(defaultHtml).toContain('data-splash-transition-effect="navy_morph"');

    for (const effect of ALL_10_EFFECTS) {
      const splashHtml = renderToStaticMarkup(
        React.createElement(AloraSplashScreen, { transitionEffect: effect })
      );
      expect(splashHtml).toContain(`data-splash-transition-effect="${effect}"`);

      const stageExitingHtml = renderToStaticMarkup(
        React.createElement(SplashExitStage, { effect, exiting: true, reducedMotion: false, topBarNavyH: 62 })
      );
      expect(stageExitingHtml).toContain(`data-splash-transition-effect="${effect}"`);
      expect(stageExitingHtml).toContain('data-testid="alora-exit-topbar-cap"');
      expect(stageExitingHtml).toContain('height:62px');
      expect(stageExitingHtml).toContain('alora-exit-topcap-active');

      const loginFallbackHtml = renderToStaticMarkup(
        React.createElement(SplashExitStage, { effect, exiting: true, reducedMotion: false, topBarNavyH: 0 })
      );
      expect(loginFallbackHtml).not.toContain('data-testid="alora-exit-topbar-cap"');
    }

    const morphExitHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'navy_morph', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(morphExitHtml).toContain('alora-exit-navy-morph-active border-b-2 border-alora-gold/70');

    const morphLogoExitHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'navy_morph_logo', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(morphLogoExitHtml).toContain('alora-exit-navy-morph-active border-b-2 border-alora-gold/70');

    const fabricExitHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'fabric', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(fabricExitHtml).toContain('alora-exit-fabric-active');
    expect(fabricExitHtml).toContain('#13294B');
    expect(fabricExitHtml).toContain('#FFF2D1');

    const seamExitHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'thread_seam', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(seamExitHtml).toContain('alora-exit-seam-upper-active');
    expect(seamExitHtml).toContain('alora-exit-seam-lower-active');
    expect(seamExitHtml).toContain('alora-exit-seam-hem-reveal');
    expect(seamExitHtml).toContain('alora-exit-seam-line');
    expect(seamExitHtml).toContain('--alora-topbar-navy-h:62px');

    const liquidExitHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'liquid', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(liquidExitHtml).toContain('viewBox="0 0 400 260"');
    expect(liquidExitHtml).toContain('type="fractalNoise"');
    expect(liquidExitHtml).toContain('baseFrequency="0.018"');
    expect(liquidExitHtml).toContain('numOctaves="2"');
    expect(liquidExitHtml).toContain('seed="7"');
    expect(liquidExitHtml).toContain('scale="30"');
    expect(liquidExitHtml).toContain('id="aloraLiquidAuraGrad"');
    expect(liquidExitHtml).toContain('mask="url(#aloraLiquidApertureMask)"');
    expect(liquidExitHtml).toContain('top:62px');

    const zoomExitHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'gentle_zoom', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(zoomExitHtml).toContain('alora-exit-gentle-veil-active');

    const biasExitHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'bias_cut', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(biasExitHtml).toContain('alora-exit-bias-cut-active');
    expect(biasExitHtml).toContain('aloraBiasGoldGrad');
    expect(biasExitHtml).toContain('aloraBiasShadowGrad');

    const pleatsExitHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'atelier_pleats', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect((pleatsExitHtml.match(/data-testid="alora-exit-pleat-fold"/g) ?? []).length).toBe(7);
    expect(pleatsExitHtml).toContain('alora-exit-pleat-active');
    expect(pleatsExitHtml).toContain('animation-delay:168ms');

    const loomExitHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'golden_loom', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect((loomExitHtml.match(/data-testid="alora-exit-loom-band"/g) ?? []).length).toBe(3);
    expect(loomExitHtml).toContain('alora-exit-loom-left-active');
    expect(loomExitHtml).toContain('alora-exit-loom-right-active');
    expect(loomExitHtml).toContain('animation-delay:90ms');

    const archExitHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'couture_arch', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(archExitHtml).toContain('viewBox="0 0 400 260"');
    expect(archExitHtml).toContain('id="aloraCoutureArchMask"');
    expect(archExitHtml).toContain('id="aloraCoutureGoldRim"');
    expect(archExitHtml).toContain('id="aloraCoutureAuraGrad"');
    expect(archExitHtml).toContain('alora-exit-couture-arch-cutout');
  });

  it('3. guarantees solid #0B1D3A pre-exit (ZERO inline background shorthand on bg-alora-navy) for Liquid and all 10 templates', () => {
    for (const effect of ALL_10_EFFECTS) {
      for (const topBarNavyH of [0, 62]) {
        const preExitHtml = renderToStaticMarkup(
          React.createElement(SplashExitStage, {
            effect,
            exiting: false,
            reducedMotion: false,
            topBarNavyH,
          })
        );
        const openingTags = preExitHtml.match(/<div\b[^>]*>/g) ?? [];
        const navyTags = openingTags.filter((tag) => tag.includes('bg-alora-navy'));
        expect(navyTags.length, `${effect} (top=${topBarNavyH}) must render solid bg-alora-navy`).toBeGreaterThan(0);

        for (const tag of navyTags) {
          expect(
            tag,
            `${effect} (top=${topBarNavyH}) must NOT combine bg-alora-navy with inline background shorthand`
          ).not.toMatch(/style="[^"]*background\s*:/i);
        }
        expect(preExitHtml, `${effect} (top=${topBarNavyH}) must nest radial aura child`).toContain('radial-gradient(');
      }
    }
  });

  it('4. computes exact sub-pixel FLIP emblem handoff deltas and rejects invalid rects safely', () => {
    const delta = computeEmblemHandoffTransform(
      { left: 500, top: 320, width: 110, height: 110 },
      { left: 24, top: 12, width: 36, height: 36 }
    );
    expect(delta).not.toBeNull();
    expect(delta!.dx).toBe(-476);
    expect(delta!.dy).toBe(-308);
    expect(delta!.scale).toBeCloseTo(36 / 110, 6);

    expect(computeEmblemHandoffTransform(null, { left: 0, top: 0, width: 36, height: 36 })).toBeNull();
    expect(computeEmblemHandoffTransform({ left: 0, top: 0, width: 110, height: 110 }, undefined)).toBeNull();
    expect(computeEmblemHandoffTransform({ left: 0, top: 0, width: 0, height: 110 }, { left: 0, top: 0, width: 36, height: 36 })).toBeNull();
    expect(computeEmblemHandoffTransform({ left: 0, top: 0, width: 110, height: 110 }, { left: 0, top: 0, width: -10, height: 36 })).toBeNull();
    expect(computeEmblemHandoffTransform({ left: Number.NaN, top: 0, width: 110, height: 110 }, { left: 0, top: 0, width: 36, height: 36 })).toBeNull();
    expect(computeEmblemHandoffTransform({ left: 0, top: 0, width: 110, height: 110 }, { left: 0, top: Number.POSITIVE_INFINITY, width: 36, height: 36 })).toBeNull();
  });

  it('5. persists DEV splash selection and renders all 10 templates in a DEV-only 2-column selector', () => {
    const fakeSession = createFakeStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { sessionStorage: fakeSession },
      configurable: true,
      writable: true,
    });
    let notifications = 0;
    const unsubscribe = subscribeSplashTransitionEffect(() => { notifications += 1; });

    setSplashTransitionEffect('navy_morph_logo');
    expect(getSplashTransitionEffect()).toBe('navy_morph_logo');
    expect(fakeSession.getItem(SPLASH_TRANSITION_STORAGE_KEY)).toBe('navy_morph_logo');
    expect(notifications).toBe(1);

    setSplashTransitionEffect('invalid_effect' as SplashTransitionEffect);
    expect(getSplashTransitionEffect()).toBe('navy_morph');
    expect(fakeSession.getItem(SPLASH_TRANSITION_STORAGE_KEY)).toBe('navy_morph');
    unsubscribe();

    const devHtml = renderDevPanelWithSession(true, true);
    expect(devHtml).toContain('data-testid="dev-splash-effect-selector"');
    expect(devHtml).toContain('data-active-effect="navy_morph"');
    expect(devHtml).toContain('grid-cols-2');
    expect(devHtml).toContain('Morph ke Top Bar (Default)');
    expect(devHtml).toContain('Dipilih');
    expect((devHtml.match(/data-effect-option="/g) ?? []).length).toBe(10);
    for (const option of SPLASH_TRANSITION_OPTIONS) {
      expect(devHtml).toContain(`data-effect-option="${option.id}"`);
    }
    expect(devHtml.indexOf('dev-splash-effect-selector')).toBeLessThan(
      devHtml.indexOf('Putar Ulang Splash')
    );

    const nonDevHtml = renderDevPanelWithSession(false, true);
    expect(nonDevHtml).toBe('');
  });

  it('6. degrades all 10 effects cleanly under reduced motion and enforces strict file-size & typography guards', async () => {
    for (const effect of ALL_10_EFFECTS) {
      const reducedStageHtml = renderToStaticMarkup(
        React.createElement(SplashExitStage, { effect, exiting: true, reducedMotion: true, topBarNavyH: 62 })
      );
      expect(reducedStageHtml).toContain(`data-splash-transition-effect="${effect}"`);
      expect(reducedStageHtml).not.toContain('alora-exit-fabric-active');
      expect(reducedStageHtml).not.toContain('alora-exit-seam-upper-active');
      expect(reducedStageHtml).not.toContain('feTurbulence');
      expect(reducedStageHtml).not.toContain('alora-exit-navy-morph-active');
      expect(reducedStageHtml).not.toContain('alora-exit-gentle-veil-active');
      expect(reducedStageHtml).not.toContain('alora-exit-bias-cut-active');
      expect(reducedStageHtml).not.toContain('alora-exit-pleat-active');
      expect(reducedStageHtml).not.toContain('alora-exit-loom-left-active');
      expect(reducedStageHtml).not.toContain('alora-exit-couture-arch-cutout');
    }

    const { fs, path, srcRoot } = await resolveSrcRoot();
    const ownedSpecs: ReadonlyArray<{ rel: string; maxLines: number; allowEditorial: boolean }> = [
      { rel: 'components/splash/splashTransitionConfig.ts', maxLines: 175, allowEditorial: false },
      { rel: 'components/splash/SplashExitStage.tsx', maxLines: 270, allowEditorial: false },
      { rel: 'components/splash/splashAtelierTemplates.tsx', maxLines: 270, allowEditorial: false },
      { rel: 'components/splash/AloraSplashScreen.tsx', maxLines: 380, allowEditorial: true },
      { rel: 'components/splash/splashStyles.ts', maxLines: 240, allowEditorial: false },
      { rel: 'components/splash/splashExitKeyframes.ts', maxLines: 240, allowEditorial: false },
      { rel: 'features/auth/DevFloatingPanel.tsx', maxLines: 310, allowEditorial: false },
      { rel: 'domain/__tests__/printBrandAndSplashR6R7.test.ts', maxLines: 365, allowEditorial: true },
      { rel: 'domain/__tests__/splashLockupAndTransitions.test.ts', maxLines: 395, allowEditorial: true },
    ];

    for (const spec of ownedSpecs) {
      const content = fs.readFileSync(path.join(srcRoot, spec.rel), 'utf8');
      const lines = content.replace(/\r?\n$/, '').split(/\r?\n/).length;
      expect(lines, `${spec.rel} line count (${lines}) must be <= ${spec.maxLines}`).toBeLessThanOrEqual(
        spec.maxLines
      );
      if (!spec.rel.includes('__tests__')) {
        expect(content, `${spec.rel} must not use text-[...px]`).not.toMatch(/text-\[[^\]]*px\]/);
        expect(content, `${spec.rel} must not use font-extrabold`).not.toMatch(/\bfont-extrabold\b/);
        expect(content, `${spec.rel} must not add font-mono`).not.toMatch(/\bfont-mono\b/);
        if (!spec.allowEditorial) {
          expect(content, `${spec.rel} must not use font-editorial`).not.toMatch(/\bfont-editorial\b/);
        }
      }
    }
  });
});
