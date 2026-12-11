import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { AloraLogo } from '../../components/brand/AloraLogo';
import { BRAND_WORDMARK_FONT_FAMILY } from '../../components/brand/AloraPrintBrandLockup';
import { createInitialAloraState } from '../../data/seedIndex';
import { LoginPage } from '../../features/auth/LoginPage';
import { TopNavHeader } from '../../features/auth/TopNavHeader';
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

async function resolveSrcRoot(): Promise<{
  fs: NodeFsModule;
  path: NodePathModule;
  srcRoot: string;
}> {
  const [fs, path, url] = await Promise.all([
    importNodeBuiltin<NodeFsModule>('node:fs'),
    importNodeBuiltin<NodePathModule>('node:path'),
    importNodeBuiltin<NodeUrlModule>('node:url'),
  ]);
  const here = path.dirname(url.fileURLToPath(import.meta.url));
  return { fs, path, srcRoot: path.resolve(here, '../..') };
}

describe('F1 — Global Cinzel Brand Wordmark across TopNavHeader, LoginPage & AloraLogo', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('1. renders tightened Cinzel lockup, 36px/32px emblem, navy handoff anchor, gold hairline & strict guards in TopNavHeader', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const topNavSrc = fs.readFileSync(path.join(srcRoot, 'features/auth/TopNavHeader.tsx'), 'utf8');

    expect(topNavSrc).toContain('BRAND_WORDMARK_FONT_FAMILY');
    expect(topNavSrc).toContain('alora-brand-wordmark');
    expect(topNavSrc).toContain('data-alora-topbar-navy="true"');
    expect(topNavSrc).toContain('data-testid="topbar-brand-emblem"');
    expect(topNavSrc).toContain('data-testid="topbar-brand-text-stack"');
    expect(topNavSrc).toContain('Inventory &amp; Production System');
    expect(topNavSrc).not.toContain('font-editorial');
    expect(topNavSrc).not.toMatch(/text-\[[^\]]*px\]/);
    expect(topNavSrc).not.toMatch(/\bfont-extrabold\b/);
    expect(topNavSrc).not.toMatch(/\bfont-mono\b/);
    expect(topNavSrc).not.toMatch(/bottom-1[^"'\n]*bg-alora-gold-light/);

    const seed = createInitialAloraState();
    const gudangUser = seed.users.find((u) => u.role === 'admin_gudang')!;
    const navHtml = renderToStaticMarkup(
      React.createElement(TopNavHeader, {
        currentUser: gudangUser,
        companySettings: seed.companySettings,
        activeTab: 'dashboard',
        minStockAlerts: [],
        onSelectTab: () => undefined,
        onOpenQuickQr: () => undefined,
        onLogout: () => undefined,
      }),
    );

    expect(navHtml).toContain('data-alora-topbar-navy="true"');
    expect(navHtml).toContain('data-testid="topbar-brand-emblem"');
    expect(navHtml).toContain('data-testid="topbar-brand-text-stack"');
    expect(navHtml).toContain('h-8 w-8 shrink-0 items-center justify-center sm:h-9 sm:w-9');
    expect(navHtml).toContain('h-full w-full [&amp;&gt;svg]:h-full [&amp;&gt;svg]:w-full');
    expect(navHtml).toContain('alora-brand-wordmark');
    expect(navHtml).toContain('--font-brand-wordmark');
    expect(navHtml).toContain('Cinzel');
    expect(navHtml).toContain('width="38"');
    expect(navHtml).toContain('height="38"');
    expect(navHtml).toContain('hidden h-8 w-px shrink-0 bg-alora-gold/35 sm:block');
    expect(navHtml).toContain('whitespace-nowrap');
    expect(navHtml).toContain('text-[0.875rem]');
    expect(navHtml).toContain('sm:text-[1.25rem]');
    expect(navHtml).toContain('leading-[0.85]');
    expect(navHtml).toContain('text-[0.6875rem]');
    expect(navHtml).toContain('leading-none');
    expect(navHtml).toContain('Inventory &amp; Production System');
    expect(navHtml).toContain('flex-nowrap items-center gap-1.5 overflow-x-auto');
    expect(navHtml).toContain('hidden shrink-0 items-center gap-1.5 xl:flex');
    expect(navHtml).toContain('Scan QR');
    expect(navHtml).not.toContain('font-editorial');
    expect(navHtml).not.toContain('scale-[0.92]');
  });

  it('2. renders Splash-twin Cinzel lockup, single-language subtitle, 6-digit SVG stops & 375px placeholder guards on LoginPage', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const loginSrc = fs.readFileSync(path.join(srcRoot, 'features/auth/LoginPage.tsx'), 'utf8');

    expect(loginSrc).toContain('BRAND_WORDMARK_FONT_FAMILY');
    expect(loginSrc).toContain('alora-brand-wordmark');
    expect(loginSrc).toContain('font-editorial');
    expect(loginSrc).not.toMatch(/text-\[[^\]]*px\]/);
    expect(loginSrc).not.toMatch(/\bfont-extrabold\b/);
    expect(loginSrc).not.toMatch(/\bfont-mono\b/);
    expect(loginSrc).not.toContain('Manajemen Produksi Garmen');

    // 375px placeholder fix & desktop >=640px parity invariants
    expect(loginSrc).toContain('p-4 sm:p-10');
    expect(loginSrc).toContain('pl-9 pr-3');
    expect(loginSrc).toContain('placeholder:text-xs');
    expect(loginSrc).toContain('sm:placeholder:text-sm');
    expect(loginSrc).toContain('placeholder="cth: gudang atau nama@aloragarment.id"');
    expect(loginSrc).toContain('autoCorrect="off"');

    // Every SVG stopColor in LoginPage must be an exact 6-digit hex (including #FFF2D1, never 5-digit #FF2D1)
    const stopColors = [...loginSrc.matchAll(/stopColor="([^"]+)"/g)].map((m) => m[1]);
    expect(stopColors.length).toBeGreaterThanOrEqual(5);
    for (const color of stopColors) {
      expect(color, `invalid stopColor ${color}`).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
    expect(stopColors).toContain('#FFF2D1');
    expect(loginSrc).not.toContain('#FF2D1');

    const seed = createInitialAloraState();
    const mem = new Map<string, string>([['alora_garment_sim_v1', JSON.stringify(seed)]]);
    const fakeStorage = {
      get length() {
        return mem.size;
      },
      key: (i: number) => Array.from(mem.keys())[i] ?? null,
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
      removeItem: (k: string) => {
        mem.delete(k);
      },
      clear: () => mem.clear(),
    };
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: fakeStorage, sessionStorage: fakeStorage },
      configurable: true,
      writable: true,
    });

    const loginHtml = renderToStaticMarkup(
      React.createElement(AloraStoreProvider, null, React.createElement(LoginPage)),
    );

    expect(loginHtml).toContain('data-testid="login-surface-card"');
    expect(loginHtml).toContain('data-testid="login-brand-lockup"');
    expect(loginHtml).toContain('data-testid="login-brand-emblem"');
    expect(loginHtml).toContain('data-testid="login-brand-wavy-divider"');
    expect(loginHtml).toContain('data-testid="login-brand-text-stack"');
    expect(loginHtml).toContain('data-testid="login-brand-wordmark-primary"');
    expect(loginHtml).toContain('data-testid="login-brand-wordmark-secondary"');
    expect(loginHtml).toContain('data-testid="login-brand-subtitle"');
    expect(loginHtml).toContain('id="aloraLoginDividerGold"');

    const subtitleMatches = loginHtml.match(/Inventory &amp; Production System/g) ?? [];
    expect(subtitleMatches).toHaveLength(1);
    expect(loginHtml).not.toContain('Manajemen Produksi Garmen');

    const h1Match = loginHtml.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/);
    expect(h1Match).not.toBeNull();
    expect(h1Match![0]).toContain('alora-brand-wordmark');
    expect(h1Match![0]).toContain('font-editorial');
    expect(h1Match![0]).toContain('--font-brand-wordmark');
    expect(h1Match![0]).toContain('Cinzel');
    const [firstWord, ...restWords] = seed.companySettings.companyName.trim().split(/\s+/);
    expect(h1Match![0]).toContain(`>${firstWord}</span>`);
    expect(h1Match![0]).toContain(`>${restWords.join(' ')}</span>`);

    // Single-word companyName omits secondary wordmark line cleanly
    const singleWordSeed = {
      ...seed,
      companySettings: { ...seed.companySettings, companyName: 'Alora' },
    };
    mem.set('alora_garment_sim_v1', JSON.stringify(singleWordSeed));
    const singleWordHtml = renderToStaticMarkup(
      React.createElement(AloraStoreProvider, null, React.createElement(LoginPage)),
    );
    expect(singleWordHtml).toContain('data-testid="login-brand-wordmark-primary"');
    expect(singleWordHtml).not.toContain('data-testid="login-brand-wordmark-secondary"');
  });

  it('3. unifies both ALORA and GARMENT spans in AloraLogo showWordmark mode with Cinzel without altering emblem SVG', () => {
    expect(BRAND_WORDMARK_FONT_FAMILY).toContain('Cinzel');

    for (const layout of ['horizontal', 'stacked'] as const) {
      const html = renderToStaticMarkup(
        React.createElement(AloraLogo, {
          variant: 'navy',
          size: 'md',
          layout,
          showWordmark: true,
        }),
      );

      expect(html).toContain('viewBox="0 0 120 120"');
      expect(html).toContain('font-editorial');

      const aloraSpan = html.match(/<span\b[^>]*>ALORA<\/span>/);
      const garmentSpan = html.match(/<span\b[^>]*>GARMENT<\/span>/);
      expect(aloraSpan).not.toBeNull();
      expect(garmentSpan).not.toBeNull();

      expect(aloraSpan![0]).toContain('alora-brand-wordmark');
      expect(aloraSpan![0]).toContain('--font-brand-wordmark');
      expect(aloraSpan![0]).toContain('Cinzel');

      expect(garmentSpan![0]).toContain('alora-brand-wordmark');
      expect(garmentSpan![0]).toContain('--font-brand-wordmark');
      expect(garmentSpan![0]).toContain('Cinzel');
      expect(garmentSpan![0]).not.toContain('font-display');
    }
  });

  it('4. enforces Cinzel across all brand wordmark surfaces and keeps every F1 file <= 400 lines', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();

    const brandWordmarkSurfaces = [
      'features/auth/TopNavHeader.tsx',
      'features/auth/LoginPage.tsx',
      'components/brand/AloraLogo.tsx',
      'components/brand/AloraPrintBrandLockup.tsx',
      'components/splash/AloraSplashScreen.tsx',
    ];

    for (const rel of brandWordmarkSurfaces) {
      const content = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      expect(content, `${rel} must apply alora-brand-wordmark`).toContain('alora-brand-wordmark');
      expect(content, `${rel} must wire BRAND_WORDMARK_FONT_FAMILY`).toContain(
        'BRAND_WORDMARK_FONT_FAMILY',
      );
    }

    const f1OwnedFiles = [
      'features/auth/TopNavHeader.tsx',
      'features/auth/LoginPage.tsx',
      'components/brand/AloraLogo.tsx',
      'domain/__tests__/f1GlobalBrandWordmark.test.ts',
    ];

    for (const rel of f1OwnedFiles) {
      const lines = fs.readFileSync(path.join(srcRoot, rel), 'utf8').split(/\r?\n/).length;
      expect(lines, `${rel} must stay <= 400 lines`).toBeLessThanOrEqual(400);
    }
  });
});
