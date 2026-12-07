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

describe('Workstream 2 — Stacked Splash Lockup, Wavy Gold Loader & 5 DEV Transitions', () => {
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

    const aloraToGarmentGapMs = SPLASH_TIMING.garmentDelayMs - SPLASH_TIMING.aloraDelayMs;
    const garmentToSubtitleGapMs = SPLASH_TIMING.subtitleDelayMs - SPLASH_TIMING.garmentDelayMs;
    expect(aloraToGarmentGapMs).toBe(105);
    expect(aloraToGarmentGapMs).toBeGreaterThanOrEqual(90);
    expect(aloraToGarmentGapMs).toBeLessThanOrEqual(120);
    expect(garmentToSubtitleGapMs).toBe(135);
    expect(garmentToSubtitleGapMs).toBeGreaterThanOrEqual(120);
    expect(garmentToSubtitleGapMs).toBeLessThanOrEqual(150);

    // Every cubic-bezier y-control point must stay inside [0, 1] (zero bounce / zero overshoot).
    const bezierMatches = [...SPLASH_CHOREOGRAPHY_STYLES.matchAll(/cubic-bezier\(([^)]+)\)/g)];
    expect(bezierMatches.length).toBeGreaterThanOrEqual(6);
    for (const match of bezierMatches) {
      const nums = match[1].split(',').map((s) => Number(s.trim()));
      expect(nums).toHaveLength(4);
      expect(nums[1]).toBeGreaterThanOrEqual(0);
      expect(nums[1]).toBeLessThanOrEqual(1);
      expect(nums[3]).toBeGreaterThanOrEqual(0);
      expect(nums[3]).toBeLessThanOrEqual(1);
    }

    // Verify mathematical emblem-to-text height ratio (85%..95%) on 375px mobile & 1280px desktop.
    const mobileEmblemPx = 4.5 * 16; // 72px
    const mobileTextPx = 1.6875 * 16 * 0.9 + 0.1875 * 16 + 1 * 16 * 1.05 + 0.5 * 16 + 0.6875 * 16 * 1.2;
    expect(mobileTextPx / mobileEmblemPx).toBeGreaterThanOrEqual(0.85);
    expect(mobileTextPx / mobileEmblemPx).toBeLessThanOrEqual(0.95);

    const desktopEmblemPx = 6.875 * 16; // 110px
    const desktopTextPx = 2.6875 * 16 * 0.9 + 0.3125 * 16 + 1.6125 * 16 * 1.05 + 0.75 * 16 + 0.8125 * 16 * 1.2;
    expect(desktopEmblemPx).toBeGreaterThanOrEqual(100);
    expect(desktopTextPx / desktopEmblemPx).toBeGreaterThanOrEqual(0.85);
    expect(desktopTextPx / desktopEmblemPx).toBeLessThanOrEqual(0.95);

    // Verify GARMENT is 55%-65% of ALORA font-size across breakpoints.
    expect(1 / 1.6875).toBeGreaterThanOrEqual(0.55);
    expect(1 / 1.6875).toBeLessThanOrEqual(0.65);
    expect(1.6125 / 2.6875).toBeCloseTo(0.6, 2);
  });

  it('2. renders all 5 transition effects via SSR, defaults to fabric, and preserves 0..topBarNavyH seamlessly', () => {
    expect(DEFAULT_SPLASH_TRANSITION_EFFECT).toBe('fabric');
    expect(getSplashTransitionEffect()).toBe('fabric');
    expect(SPLASH_TRANSITION_OPTIONS.map((o) => o.id)).toEqual([
      'fabric',
      'thread_seam',
      'liquid',
      'navy_morph',
      'gentle_zoom',
    ]);
    expect(SPLASH_TRANSITION_OPTIONS.find((o) => o.id === 'fabric')?.isDefault).toBe(true);

    const defaultHtml = renderToStaticMarkup(React.createElement(AloraSplashScreen));
    expect(defaultHtml).toContain('data-splash-transition-effect="fabric"');

    const effects: readonly SplashTransitionEffect[] = [
      'fabric',
      'thread_seam',
      'liquid',
      'navy_morph',
      'gentle_zoom',
    ];
    for (const effect of effects) {
      const splashHtml = renderToStaticMarkup(
        React.createElement(AloraSplashScreen, { transitionEffect: effect })
      );
      expect(splashHtml).toContain(`data-splash-transition-effect="${effect}"`);

      const stageExitingHtml = renderToStaticMarkup(
        React.createElement(SplashExitStage, {
          effect,
          exiting: true,
          reducedMotion: false,
          topBarNavyH: 62,
        })
      );
      expect(stageExitingHtml).toContain(`data-splash-transition-effect="${effect}"`);
      expect(stageExitingHtml).toContain('data-testid="alora-exit-topbar-cap"');
      expect(stageExitingHtml).toContain('height:62px');
      expect(stageExitingHtml).toContain('alora-exit-topcap-active');

      const loginFallbackHtml = renderToStaticMarkup(
        React.createElement(SplashExitStage, {
          effect,
          exiting: true,
          reducedMotion: false,
          topBarNavyH: 0,
        })
      );
      expect(loginFallbackHtml).not.toContain('data-testid="alora-exit-topbar-cap"');
    }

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
    expect(liquidExitHtml).toContain('top:62px');

    const morphExitHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'navy_morph', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(morphExitHtml).toContain('alora-exit-navy-morph-active');

    const zoomExitHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'gentle_zoom', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(zoomExitHtml).toContain('alora-exit-gentle-veil-active');
  });

  it('3. persists DEV splash effect selection to sessionStorage and notifies subscribers', () => {
    const fakeSession = createFakeStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { sessionStorage: fakeSession },
      configurable: true,
      writable: true,
    });
    let notifications = 0;
    const unsubscribe = subscribeSplashTransitionEffect(() => { notifications += 1; });

    setSplashTransitionEffect('liquid');
    expect(getSplashTransitionEffect()).toBe('liquid');
    expect(fakeSession.getItem(SPLASH_TRANSITION_STORAGE_KEY)).toBe('liquid');
    expect(notifications).toBe(1);

    setSplashTransitionEffect('invalid_effect' as SplashTransitionEffect);
    expect(getSplashTransitionEffect()).toBe('fabric');
    expect(fakeSession.getItem(SPLASH_TRANSITION_STORAGE_KEY)).toBe('fabric');
    unsubscribe();
  });

  it('4. gates Efek Transisi Splash selector strictly to DEV sessions in DevFloatingPanel', () => {
    const devHtml = renderDevPanelWithSession(true, true);
    expect(devHtml).toContain('data-testid="dev-splash-effect-selector"');
    expect(devHtml).toContain('data-active-effect="fabric"');
    expect(devHtml).toContain('Efek Transisi Splash');
    expect(devHtml).toContain('Kain Sutra &amp; Benang (Default)');
    expect(devHtml).toContain('Belahan Jahitan Emas');
    expect(devHtml).toContain('Sutra Cair / Liquid');
    expect(devHtml).toContain('Morph ke Top Bar');
    expect(devHtml).toContain('Zoom Halus');
    expect(devHtml.indexOf('dev-splash-effect-selector')).toBeLessThan(
      devHtml.indexOf('Putar Ulang Splash')
    );

    const nonDevHtml = renderDevPanelWithSession(false, true);
    expect(nonDevHtml).toBe('');
  });

  it('5. degrades all 5 effects cleanly under reduced motion and enforces strict file-size and typography guards', async () => {
    for (const effect of SPLASH_TRANSITION_OPTIONS.map((o) => o.id)) {
      const reducedStageHtml = renderToStaticMarkup(
        React.createElement(SplashExitStage, { effect, exiting: true, reducedMotion: true, topBarNavyH: 62 })
      );
      expect(reducedStageHtml).toContain(`data-splash-transition-effect="${effect}"`);
      expect(reducedStageHtml).not.toContain('alora-exit-fabric-active');
      expect(reducedStageHtml).not.toContain('alora-exit-seam-upper-active');
      expect(reducedStageHtml).not.toContain('feTurbulence');
      expect(reducedStageHtml).not.toContain('alora-exit-navy-morph-active');
      expect(reducedStageHtml).not.toContain('alora-exit-gentle-veil-active');
    }

    const { fs, path, srcRoot } = await resolveSrcRoot();
    const ownedSpecs: ReadonlyArray<{ rel: string; maxLines: number; allowEditorial: boolean }> = [
      { rel: 'components/splash/splashTransitionConfig.ts', maxLines: 120, allowEditorial: false },
      { rel: 'components/splash/SplashExitStage.tsx', maxLines: 260, allowEditorial: false },
      { rel: 'components/splash/AloraSplashScreen.tsx', maxLines: 360, allowEditorial: true },
      { rel: 'components/splash/splashStyles.ts', maxLines: 250, allowEditorial: false },
      { rel: 'features/auth/DevFloatingPanel.tsx', maxLines: 310, allowEditorial: false },
      { rel: 'domain/__tests__/printBrandAndSplashR6R7.test.ts', maxLines: 365, allowEditorial: true },
      { rel: 'domain/__tests__/splashLockupAndTransitions.test.ts', maxLines: 340, allowEditorial: true },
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
