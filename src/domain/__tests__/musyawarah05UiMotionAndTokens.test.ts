import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AloraSelect } from '../../components/shared/AloraSelect';
import { EmptyState } from '../../components/shared/EmptyState';
import { MetricCard } from '../../components/shared/MetricCard';
import { StatusBadge } from '../../components/shared/StatusBadge';
import type { BadgeTone } from '../../components/shared/StatusBadge';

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

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) {
    throw new Error(`Invalid 6-digit hex color: ${hex}`);
  }
  return [
    Number.parseInt(clean.slice(0, 2), 16) / 255,
    Number.parseInt(clean.slice(2, 4), 16) / 255,
    Number.parseInt(clean.slice(4, 6), 16) / 255,
  ];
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

function extractThemeTokens(css: string): Map<string, string> {
  const tokens = new Map<string, string>();
  const themeMatch = css.match(/@theme\s*\{([\s\S]*?)\}/);
  if (!themeMatch) return tokens;
  const block = themeMatch[1];
  const regex = /(--color-alora-[a-z0-9-]+)\s*:\s*(#[0-9A-Fa-f]{6})\s*;/g;
  let match: RegExpExecArray | null = regex.exec(block);
  while (match !== null) {
    tokens.set(match[1], match[2].toUpperCase());
    match = regex.exec(block);
  }
  return tokens;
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
  const currentFile = url.fileURLToPath(import.meta.url);
  const srcRoot = path.resolve(path.dirname(currentFile), '..', '..');
  return { fs, path, srcRoot };
}

function walkSourceFiles(
  fs: NodeFsModule,
  path: NodePathModule,
  dir: string,
  acc: string[] = []
): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '__tests__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSourceFiles(fs, path, full, acc);
    } else if (entry.isFile() && /\.(ts|tsx|css)$/.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

const RAW_STATUS_CLASS_REGEX =
  /\b(?:bg|text|border(?:-[trblxy])?|ring|from|to|via|divide|placeholder|accent|fill|stroke)-(?:red|emerald|amber|green|yellow|rose|orange|blue|sky|indigo|teal|cyan)-[0-9]+\b/g;

describe('Musyawarah 05 — Bagian B1 Semantic Status Tokens & Regression Guards', () => {
  it('preserves all core Alora brand palette tokens untouched in src/index.css @theme', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');
    const tokens = extractThemeTokens(css);

    const expectedCore: ReadonlyArray<readonly [string, string]> = [
      ['--color-alora-navy', '#0B1D3A'],
      ['--color-alora-navy-light', '#152C52'],
      ['--color-alora-navy-dark', '#061022'],
      ['--color-alora-gold', '#B5895A'],
      ['--color-alora-gold-light', '#D4AF7A'],
      ['--color-alora-gold-muted', '#F5EFE6'],
      ['--color-alora-stone', '#F6F5F1'],
      ['--color-alora-linen', '#FAF9F5'],
      ['--color-alora-border', '#CFC9BA'],
      ['--color-alora-border-strong', '#B4AD9C'],
      ['--color-alora-muted', '#334155'],
      ['--color-alora-passive', '#526071'],
      ['--color-alora-gold-ink', '#7A5326'],
    ];

    for (const [name, expectedHex] of expectedCore) {
      expect(tokens.get(name), `Core token ${name} must stay intact`).toBe(expectedHex);
    }
  });

  it('proves every semantic status token pair in src/index.css meets WCAG 2.2 AA (>= 4.5:1)', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');
    const tokens = extractThemeTokens(css);

    const navyHex = tokens.get('--color-alora-navy');
    expect(navyHex).toBe('#0B1D3A');

    const families = ['danger', 'success', 'warning', 'info'] as const;
    for (const family of families) {
      const soft = tokens.get(`--color-alora-${family}-soft`);
      const badge = tokens.get(`--color-alora-${family}-badge`);
      const border = tokens.get(`--color-alora-${family}-border`);
      const solid = tokens.get(`--color-alora-${family}`);
      const hover = tokens.get(`--color-alora-${family}-hover`);
      const ink = tokens.get(`--color-alora-${family}-ink`);

      expect(soft, `--color-alora-${family}-soft must be defined`).toBeDefined();
      expect(badge, `--color-alora-${family}-badge must be defined`).toBeDefined();
      expect(border, `--color-alora-${family}-border must be defined`).toBeDefined();
      expect(solid, `--color-alora-${family} must be defined`).toBeDefined();
      expect(hover, `--color-alora-${family}-hover must be defined`).toBeDefined();
      expect(ink, `--color-alora-${family}-ink must be defined`).toBeDefined();

      if (!soft || !badge || !solid || !hover || !ink || !navyHex) continue;

      expect(
        contrastRatio(ink, soft),
        `${family}: ink (${ink}) on soft (${soft}) must meet WCAG AA`
      ).toBeGreaterThanOrEqual(4.5);

      expect(
        contrastRatio(ink, badge),
        `${family}: ink (${ink}) on badge (${badge}) must meet WCAG AA`
      ).toBeGreaterThanOrEqual(4.5);

      expect(
        contrastRatio(ink, '#FFFFFF'),
        `${family}: ink (${ink}) on white (#FFFFFF) must meet WCAG AA`
      ).toBeGreaterThanOrEqual(4.5);

      expect(
        contrastRatio('#FFFFFF', solid),
        `${family}: white (#FFFFFF) on solid (${solid}) must meet WCAG AA`
      ).toBeGreaterThanOrEqual(4.5);

      expect(
        contrastRatio('#FFFFFF', hover),
        `${family}: white (#FFFFFF) on hover (${hover}) must meet WCAG AA`
      ).toBeGreaterThanOrEqual(4.5);

      if (family !== 'info') {
        const onDark = tokens.get(`--color-alora-${family}-on-dark`);
        expect(onDark, `--color-alora-${family}-on-dark must be defined`).toBeDefined();
        if (onDark) {
          expect(
            contrastRatio(onDark, navyHex),
            `${family}: on-dark (${onDark}) on navy (${navyHex}) must meet WCAG AA`
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('enforces zero raw generic Tailwind status color classes across all non-test src/ files', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const files = walkSourceFiles(fs, path, srcRoot);
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const filePath of files) {
      const content = fs.readFileSync(filePath, 'utf8');
      const lines = content.split(/\r?\n/);
      lines.forEach((line, idx) => {
        const matches = line.match(RAW_STATUS_CLASS_REGEX);
        if (matches) {
          const rel = path.relative(srcRoot, filePath);
          violations.push(`${rel}:${idx + 1} -> ${matches.join(', ')}`);
        }
      });
    }

    expect(violations).toEqual([]);
  });

  it('renders StatusBadge and MetricCard semantic variants using Alora tokens without raw status classes', () => {
    const tones: readonly BadgeTone[] = [
      'neutral',
      'navy',
      'gold',
      'success',
      'warning',
      'danger',
      'info',
    ];
    for (const tone of tones) {
      const html = renderToStaticMarkup(
        React.createElement(StatusBadge, { label: tone, tone })
      );
      expect(html.match(RAW_STATUS_CLASS_REGEX)).toBeNull();
    }

    const infoHtml = renderToStaticMarkup(
      React.createElement(StatusBadge, { label: 'Info', tone: 'info' })
    );
    expect(infoHtml).toContain('bg-alora-info-badge');
    expect(infoHtml).toContain('text-alora-info-ink');

    const accents = [
      'navy',
      'gold',
      'emerald',
      'success',
      'warning',
      'danger',
      'info',
      'slate',
    ] as const;
    for (const accent of accents) {
      const html = renderToStaticMarkup(
        React.createElement(MetricCard, { label: accent, value: '100', accent })
      );
      expect(html.match(RAW_STATUS_CLASS_REGEX)).toBeNull();
    }
  });
});

describe('Musyawarah 05 — Bagian B2 Unified Motion System & B4 EmptyState', () => {
  it('defines all unified motion duration and easing tokens in src/index.css and wires pageTransition.css', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const indexCss = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');
    const ptCss = fs.readFileSync(path.join(srcRoot, 'features/auth/pageTransition.css'), 'utf8');

    const requiredTokens = [
      '--duration-micro: 150ms;',
      '--duration-enter: 220ms;',
      '--duration-page-out: 160ms;',
      '--duration-page-in: 240ms;',
      '--duration-modal: 260ms;',
      '--ease-out-atelier: cubic-bezier(0.16, 1, 0.3, 1);',
      '--ease-in-atelier: cubic-bezier(0.4, 0, 1, 1);',
      '--ease-standard: cubic-bezier(0.22, 1, 0.36, 1);',
    ];
    for (const token of requiredTokens) {
      expect(indexCss, `Missing token declaration: ${token}`).toContain(token);
    }

    expect(indexCss).toContain('.alora-surface-enter');
    expect(indexCss).toContain('.alora-stagger > *');
    expect(indexCss).toContain('.alora-card-interactive');
    expect(indexCss).toContain('.alora-toast-enter');
    expect(indexCss).toContain('.alora-chevron');

    expect(ptCss).toContain('var(--duration-page-out)');
    expect(ptCss).toContain('var(--duration-page-in)');
    expect(ptCss).toContain('var(--duration-enter)');
    expect(ptCss).toContain('var(--ease-out-atelier)');
    expect(ptCss).toContain('var(--ease-in-atelier)');
  });

  it('enforces tiered prefers-reduced-motion neutralization of transform across all motion utilities', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const indexCss = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');

    const reducedMatch = indexCss.match(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/
    );
    expect(reducedMatch).not.toBeNull();
    const reducedBlock = reducedMatch?.[1] ?? '';

    for (const selector of [
      '.alora-surface-enter',
      '.alora-stagger > *',
      '.alora-modal-enter',
      '.alora-toast-enter',
      '.alora-card-interactive',
      '.alora-chevron',
    ]) {
      expect(
        reducedBlock,
        `prefers-reduced-motion block must cover ${selector}`
      ).toContain(selector);
    }
    expect(reducedBlock).toContain('aloraFadeOnly 120ms ease-out backwards');
    expect(reducedBlock).toContain('transform: none !important');
    expect(reducedBlock).toContain('animation-delay: 0ms !important');
  });

  it('renders EmptyState with clean accessible SSR markup and zero raw status classes', () => {
    const html = renderToStaticMarkup(
      React.createElement(EmptyState, {
        icon: React.createElement('span', null, 'icon'),
        title: 'Belum Ada Data',
        description: 'Tambahkan entri baru untuk memulai pencatatan.',
        action: React.createElement('button', { type: 'button' }, 'Tambah Data'),
      })
    );

    expect(html).toContain('Belum Ada Data');
    expect(html).toContain('Tambahkan entri baru untuk memulai pencatatan.');
    expect(html).toContain('Tambah Data');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('border-dashed');
    expect(html.match(RAW_STATUS_CLASS_REGEX)).toBeNull();
  });
});

describe('Musyawarah 06 — C2–C5 Typography, Single-Language Tabs & AloraSelect', () => {
  it('declares 7-role --text-alora-* tokens in src/index.css and removes stacked underline in TopNavHeader', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const indexCss = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');
    const roles = ['display', 'heading', 'subheading', 'body', 'label', 'caption', 'meta'] as const;
    for (const role of roles) {
      expect(indexCss, `Missing --text-alora-${role}`).toContain(`--text-alora-${role}:`);
    }
    const topNav = fs.readFileSync(path.join(srcRoot, 'features/auth/TopNavHeader.tsx'), 'utf8');
    expect(topNav).not.toContain('bottom-1 h-0.5 bg-alora-gold-light');
    expect(topNav).not.toMatch(/bottom-1[^"'\n]*bg-alora-gold-light/);
  });

  it('renders AloraSelect with accessible combobox SSR markup and zero raw status classes', () => {
    const html = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: 'a',
        onChange: () => undefined,
        'aria-label': 'Status SPK',
        options: [{ value: 'a', label: 'Berjalan' }, { value: 'b', label: 'Selesai' }],
      })
    );
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('Berjalan');
    expect(html.match(RAW_STATUS_CLASS_REGEX)).toBeNull();
  });

  it('enforces zero native <select>, legacy scan text, and hardcoded supplier in src/features/', async () => {
    const { fs, path, srcRoot } = await resolveSrcRoot();
    const files = walkSourceFiles(fs, path, path.join(srcRoot, 'features'));
    const hits: string[] = [];
    for (const filePath of files) {
      const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
      lines.forEach((line, i) => {
        if (/<select\b/.test(line)) hits.push(`${path.relative(srcRoot, filePath)}:${i + 1} <select>`);
        if (line.includes('sudah berada di rak atau terpakai')) hits.push(`${path.relative(srcRoot, filePath)}:${i + 1} legacy-scan-msg`);
        if (line.includes('PT Tekstil Bandung Jaya')) hits.push(`${path.relative(srcRoot, filePath)}:${i + 1} hardcoded-supplier`);
      });
    }
    expect(hits).toEqual([]);
  });
});
