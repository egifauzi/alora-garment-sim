import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AloraSplashScreen, DEFAULT_SPLASH_DURATION_MS, LOTTIE_PLAYBACK_SPEED,
  REDUCED_MOTION_EXIT_DURATION_MS, REDUCED_MOTION_SPLASH_DURATION_MS,
  SETTLED_FRAME, SPLASH_EXIT_DURATION_MS, SPLASH_LOCKUP_TIMING,
  computeAnchoredEmblemFlight,
} from '../../components/splash/AloraSplashScreen';
import { SplashExitStage } from '../../components/splash/SplashExitStage';
import { SPLASH_CHOREOGRAPHY_STYLES } from '../../components/splash/splashStyles';
import {
  DEFAULT_SPLASH_TRANSITION_EFFECT, SPLASH_TRANSITION_OPTIONS,
  SPLASH_TRANSITION_STORAGE_KEY, getSplashTransitionEffect,
  isSplashTransitionEffect, setSplashTransitionEffect,
  subscribeSplashTransitionEffect, type SplashTransitionEffect,
} from '../../components/splash/splashTransitionConfig';
import { createInitialAloraState } from '../../data/seedIndex';
import { DevFloatingPanel } from '../../features/auth/DevFloatingPanel';
import { AloraStoreProvider } from '../../store/useAloraStore';

interface NodeFsModule { readFileSync(filePath: string, encoding: 'utf8'): string; }
interface NodePathModule { dirname(p: string): string; join(...s: string[]): string; resolve(...s: string[]): string; }
interface NodeUrlModule { fileURLToPath(url: string): string; }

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
  return { fs, path, srcRoot: path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..') };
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
    value: { localStorage: createFakeStorage(entries), sessionStorage: createFakeStorage() },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(
    React.createElement(AloraStoreProvider, null, React.createElement(DevFloatingPanel, { defaultOpen }))
  );
}

const ALL_8_EFFECTS: readonly SplashTransitionEffect[] = [
  'navy_morph', 'navy_morph_logo', 'atelier_symphony', 'bowed_silk',
  'velvet_luma', 'header_seam', 'liquid', 'fabric',
];
const REMOVED_6_EFFECTS = [
  'atelier_pleats', 'golden_loom', 'couture_arch', 'bias_cut', 'gentle_zoom', 'thread_seam',
] as const;

describe('Splash Choreography (5.95s), Anchored Mid-Skip FLIP, Tap-Anywhere UX & 8 Curated Templates', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    setSplashTransitionEffect(DEFAULT_SPLASH_TRANSITION_EFFECT);
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('1. locks 5.95s timing (5250+700ms), 1.1x Lottie speed, stagger intervals, zero-overshoot easing, and tap-anywhere UX', async () => {
    expect(SETTLED_FRAME).toBe(122);
    expect(LOTTIE_PLAYBACK_SPEED).toBe(1.1);
    expect(DEFAULT_SPLASH_DURATION_MS).toBe(5250);
    expect(SPLASH_EXIT_DURATION_MS).toBe(700);
    expect(DEFAULT_SPLASH_DURATION_MS + SPLASH_EXIT_DURATION_MS).toBe(5950);
    expect(REDUCED_MOTION_SPLASH_DURATION_MS).toBe(1400);
    expect(REDUCED_MOTION_EXIT_DURATION_MS).toBe(220);

    const emblemTravelPctAtAloraStart =
      (SPLASH_LOCKUP_TIMING.aloraDelayMs - SPLASH_LOCKUP_TIMING.emblemGlideDelayMs) /
      SPLASH_LOCKUP_TIMING.emblemGlideDurationMs;
    expect(emblemTravelPctAtAloraStart).toBeCloseTo(0.6, 4);
    expect(SPLASH_LOCKUP_TIMING.garmentDelayMs - SPLASH_LOCKUP_TIMING.aloraDelayMs).toBe(105);
    expect(SPLASH_LOCKUP_TIMING.subtitleDelayMs - SPLASH_LOCKUP_TIMING.garmentDelayMs).toBe(135);
    expect(SPLASH_LOCKUP_TIMING.shimmerDelayMs).toBe(3180);

    const bezierMatches = [...SPLASH_CHOREOGRAPHY_STYLES.matchAll(/cubic-bezier\(([^)]+)\)/g)];
    expect(bezierMatches.length).toBeGreaterThanOrEqual(10);
    for (const match of bezierMatches) {
      const nums = match[1].split(',').map((s) => Number(s.trim()));
      expect(nums).toHaveLength(4);
      expect(nums[1]).toBeGreaterThanOrEqual(0);
      expect(nums[1]).toBeLessThanOrEqual(1);
      expect(nums[3]).toBeGreaterThanOrEqual(0);
      expect(nums[3]).toBeLessThanOrEqual(1);
    }

    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('aloraSplashTapHintEnter 600ms cubic-bezier(0.16, 1, 0.3, 1) 750ms both');

    const splashHtml = renderToStaticMarkup(React.createElement(AloraSplashScreen));
    expect(splashHtml).not.toContain('Lewati');
    expect(splashHtml).not.toContain('<button');
    expect(splashHtml).toContain('data-testid="alora-splash-tap-hint"');
    expect(splashHtml).toContain('Ketuk di mana saja untuk melanjutkan');
    expect(splashHtml).toContain('alora-splash-tap-hint-enter');
    expect(splashHtml).toContain('pointer-events-auto');
    expect(splashHtml).toContain('bottom-6');
    expect(splashHtml).toContain('sm:bottom-8');
    expect(splashHtml).toContain('text-[#E6DEC8]/45');

    const { fs, path, srcRoot } = await resolveSrcRoot();
    const splashSrc = fs.readFileSync(path.join(srcRoot, 'components/splash/AloraSplashScreen.tsx'), 'utf8');
    expect(splashSrc).not.toContain("exiting ? 'pointer-events-none'");
    expect(splashSrc).toContain('exitingRef.current');
    expect(splashSrc).toContain("e.key === 'Escape' || e.key === 'Enter' || e.key === ' '");
    expect(splashSrc).toContain('onClick={handleSkip}');
  });

  it('2. locks navy_morph default, exact 8 curated templates, and renders Top Bar cap + LoginPage fallback cleanly', () => {
    expect(DEFAULT_SPLASH_TRANSITION_EFFECT).toBe('navy_morph');
    expect(getSplashTransitionEffect()).toBe('navy_morph');
    expect(SPLASH_TRANSITION_OPTIONS.map((o) => o.id)).toEqual(ALL_8_EFFECTS);
    expect(SPLASH_TRANSITION_OPTIONS.filter((o) => o.isDefault).map((o) => o.id)).toEqual(['navy_morph']);

    for (const removed of REMOVED_6_EFFECTS) expect(isSplashTransitionEffect(removed)).toBe(false);

    const defaultHtml = renderToStaticMarkup(React.createElement(AloraSplashScreen));
    expect(defaultHtml).toContain('data-splash-transition-effect="navy_morph"');

    for (const effect of ALL_8_EFFECTS) {
      const splashHtml = renderToStaticMarkup(React.createElement(AloraSplashScreen, { transitionEffect: effect }));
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

    for (const morphEffect of ['navy_morph', 'navy_morph_logo', 'atelier_symphony'] as const) {
      const html = renderToStaticMarkup(
        React.createElement(SplashExitStage, { effect: morphEffect, exiting: true, reducedMotion: false, topBarNavyH: 62 })
      );
      expect(html).toContain('alora-exit-navy-morph-active border-b-2 border-alora-gold/70');
    }

    const bowedHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'bowed_silk', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(bowedHtml).toContain('data-testid="alora-exit-bowed-silk-svg"');
    expect(bowedHtml).toContain('data-testid="alora-exit-bowed-silk-stroke"');
    expect(bowedHtml).toContain('stroke-width="1.5"');

    const velvetHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'velvet_luma', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(velvetHtml).toContain('data-testid="alora-exit-velvet-luma-svg"');
    expect(velvetHtml).toContain('id="aloraVelvetLumaMask"');
    expect(velvetHtml).toContain('id="aloraVelvetChampagneRing"');
    expect(velvetHtml).toContain('alora-exit-velvet-cutout');

    const seamHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'header_seam', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(seamHtml).toContain('data-testid="alora-exit-header-seam-stitch"');
    expect(seamHtml).toContain('alora-exit-header-seam-line');
    expect(seamHtml).toContain('data-testid="alora-exit-header-seam-body"');
    expect(seamHtml).toContain('alora-exit-header-seam-body-active');

    const liquidHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'liquid', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(liquidHtml).toContain('type="fractalNoise"');
    expect(liquidHtml).toContain('mask="url(#aloraLiquidApertureMask)"');

    const fabricHtml = renderToStaticMarkup(
      React.createElement(SplashExitStage, { effect: 'fabric', exiting: true, reducedMotion: false, topBarNavyH: 62 })
    );
    expect(fabricHtml).toContain('alora-exit-fabric-active');
    expect(fabricHtml).toContain('#13294B');
  });

  it('3. guarantees opaque solid #0B1D3A pre-exit (alora-exit-solid-navy, zero inline background shorthand) on all 8 templates', () => {
    for (const effect of ALL_8_EFFECTS) {
      for (const topBarNavyH of [0, 62]) {
        const preExitHtml = renderToStaticMarkup(
          React.createElement(SplashExitStage, { effect, exiting: false, reducedMotion: false, topBarNavyH })
        );
        expect(preExitHtml, `${effect} (top=${topBarNavyH}) must render alora-exit-solid-navy`).toContain(
          'data-testid="alora-exit-solid-navy"'
        );
        const navyTags = (preExitHtml.match(/<div\b[^>]*>/g) ?? []).filter((tag) => tag.includes('bg-alora-navy'));
        expect(navyTags.length, `${effect} (top=${topBarNavyH}) must render solid bg-alora-navy`).toBeGreaterThan(0);
        for (const tag of navyTags) expect(tag).not.toMatch(/style="[^"]*background\s*:/i);
        expect(preExitHtml).toContain('radial-gradient(');
      }
    }
  });

  it('4. verifies computeAnchoredEmblemFlight 0.00px precision across early (+190px, 1.1x), mid-glide (+95px, 1.05x), and settled (0px, 1.0x)', () => {
    const baseRect = { left: 400, top: 320, width: 110, height: 110 };
    const toRect = { left: 24, top: 12, width: 36, height: 36 };
    const moments = [
      { label: 'early centered (+190px, 1.1x)', visualRect: { left: 584.5, top: 314.5, width: 121, height: 121 } },
      { label: 'mid-glide (+95px, 1.05x)', visualRect: { left: 492.25, top: 317.25, width: 115.5, height: 115.5 } },
      { label: 'settled (0px, 1.0x)', visualRect: { left: 400, top: 320, width: 110, height: 110 } },
    ] as const;

    for (const m of moments) {
      const flight = computeAnchoredEmblemFlight(m.visualRect, baseRect, toRect);
      expect(flight, m.label).not.toBeNull();
      expect(baseRect.left + flight!.fromDx, `${m.label} start X`).toBeCloseTo(m.visualRect.left, 6);
      expect(baseRect.top + flight!.fromDy, `${m.label} start Y`).toBeCloseTo(m.visualRect.top, 6);
      expect(baseRect.width * flight!.fromScale, `${m.label} start W`).toBeCloseTo(m.visualRect.width, 6);
      expect(baseRect.left + flight!.toDx, `${m.label} end X`).toBeCloseTo(toRect.left, 6);
      expect(baseRect.top + flight!.toDy, `${m.label} end Y`).toBeCloseTo(toRect.top, 6);
      expect(baseRect.width * flight!.toScale, `${m.label} end W`).toBeCloseTo(toRect.width, 6);
      expect(flight!.fromTransform).toBe(`translate3d(${flight!.fromDx}px, ${flight!.fromDy}px, 0) scale(${flight!.fromScale})`);
      expect(flight!.toTransform).toBe(`translate3d(${flight!.toDx}px, ${flight!.toDy}px, 0) scale(${flight!.toScale})`);
    }

    const settled = computeAnchoredEmblemFlight(baseRect, baseRect, toRect)!;
    expect(settled.fromDx).toBe(0);
    expect(settled.fromDy).toBe(0);
    expect(settled.fromScale).toBe(1);

    expect(computeAnchoredEmblemFlight(null, baseRect, toRect)).toBeNull();
    expect(computeAnchoredEmblemFlight(baseRect, undefined, toRect)).toBeNull();
    expect(computeAnchoredEmblemFlight(baseRect, { ...baseRect, width: 0 }, toRect)).toBeNull();
    expect(computeAnchoredEmblemFlight(baseRect, baseRect, { ...toRect, width: -1 })).toBeNull();
    expect(computeAnchoredEmblemFlight({ ...baseRect, left: Number.NaN }, baseRect, toRect)).toBeNull();
  });

  it('5. sanitizes all 6 removed templates to navy_morph and renders 8 templates in DEV-only 2-column selector', () => {
    const fakeSession = createFakeStorage();
    Object.defineProperty(globalThis, 'window', { value: { sessionStorage: fakeSession }, configurable: true, writable: true });
    let notifications = 0;
    const unsubscribe = subscribeSplashTransitionEffect(() => { notifications += 1; });

    setSplashTransitionEffect('atelier_symphony');
    expect(getSplashTransitionEffect()).toBe('atelier_symphony');
    expect(fakeSession.getItem(SPLASH_TRANSITION_STORAGE_KEY)).toBe('atelier_symphony');
    expect(notifications).toBe(1);

    for (const removed of REMOVED_6_EFFECTS) {
      setSplashTransitionEffect(removed as unknown as SplashTransitionEffect);
      expect(getSplashTransitionEffect()).toBe('navy_morph');
      expect(fakeSession.getItem(SPLASH_TRANSITION_STORAGE_KEY)).toBe('navy_morph');
    }
    unsubscribe();

    const devHtml = renderDevPanelWithSession(true, true);
    expect(devHtml).toContain('data-testid="dev-splash-effect-selector"');
    expect(devHtml).toContain('data-active-effect="navy_morph"');
    expect(devHtml).toContain('grid-cols-2');
    expect(devHtml).toContain('Morph ke Top Bar (Default)');
    expect(devHtml).toContain('Dipilih');
    expect((devHtml.match(/data-effect-option="/g) ?? []).length).toBe(8);
    for (const option of SPLASH_TRANSITION_OPTIONS) expect(devHtml).toContain(`data-effect-option="${option.id}"`);
    for (const removed of REMOVED_6_EFFECTS) expect(devHtml).not.toContain(`data-effect-option="${removed}"`);
    expect(renderDevPanelWithSession(false, true)).toBe('');
  });

  it('6. degrades all 8 effects cleanly under reduced motion and enforces file-size & typography guards', async () => {
    for (const effect of ALL_8_EFFECTS) {
      const reducedStageHtml = renderToStaticMarkup(
        React.createElement(SplashExitStage, { effect, exiting: true, reducedMotion: true, topBarNavyH: 62 })
      );
      expect(reducedStageHtml).toContain(`data-splash-transition-effect="${effect}"`);
      expect(reducedStageHtml).not.toContain('alora-exit-fabric-active');
      expect(reducedStageHtml).not.toContain('feTurbulence');
      expect(reducedStageHtml).not.toContain('alora-exit-navy-morph-active');
      expect(reducedStageHtml).not.toContain('alora-exit-bowed-silk-svg');
      expect(reducedStageHtml).not.toContain('alora-exit-velvet-luma-svg');
      expect(reducedStageHtml).not.toContain('alora-exit-header-seam-stitch');
    }

    const { fs, path, srcRoot } = await resolveSrcRoot();
    const ownedSpecs: ReadonlyArray<{ rel: string; maxLines: number; allowEditorial: boolean }> = [
      { rel: 'components/splash/splashTransitionConfig.ts', maxLines: 185, allowEditorial: false },
      { rel: 'components/splash/SplashExitStage.tsx', maxLines: 260, allowEditorial: false },
      { rel: 'components/splash/splashAtelierTemplates.tsx', maxLines: 275, allowEditorial: false },
      { rel: 'components/splash/AloraSplashScreen.tsx', maxLines: 395, allowEditorial: true },
      { rel: 'components/splash/splashStyles.ts', maxLines: 245, allowEditorial: false },
      { rel: 'components/splash/splashExitKeyframes.ts', maxLines: 150, allowEditorial: false },
      { rel: 'features/auth/DevFloatingPanel.tsx', maxLines: 290, allowEditorial: false },
      { rel: 'domain/__tests__/printBrandAndSplashR6R7.test.ts', maxLines: 365, allowEditorial: true },
      { rel: 'domain/__tests__/splashLockupAndTransitions.test.ts', maxLines: 395, allowEditorial: true },
    ];

    for (const spec of ownedSpecs) {
      const content = fs.readFileSync(path.join(srcRoot, spec.rel), 'utf8');
      const lines = content.replace(/\r?\n$/, '').split(/\r?\n/).length;
      expect(lines, `${spec.rel} line count (${lines}) must be <= ${spec.maxLines}`).toBeLessThanOrEqual(spec.maxLines);
      if (!spec.rel.includes('__tests__')) {
        expect(content, `${spec.rel} must not use text-[...px]`).not.toMatch(/text-\[[^\]]*px\]/);
        expect(content, `${spec.rel} must not use font-extrabold`).not.toMatch(/\bfont-extrabold\b/);
        expect(content, `${spec.rel} must not add font-mono`).not.toMatch(/\bfont-mono\b/);
        if (!spec.allowEditorial) expect(content, `${spec.rel} must not use font-editorial`).not.toMatch(/\bfont-editorial\b/);
      }
    }
  });
});
