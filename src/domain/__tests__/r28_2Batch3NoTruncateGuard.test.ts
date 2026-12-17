import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AloraPrintBrandLockup } from '../../components/brand/AloraPrintBrandLockup';
import {
  AloraSelect,
  OverflowMarqueeText,
  computeMarqueeTiming,
} from '../../components/shared';
import { createInitialAloraState } from '../../data/seedIndex';
import { TopNavHeader } from '../../features/auth/TopNavHeader';

interface NodeDirent {
  name: string;
  isDirectory(): boolean;
}
interface NodeFs {
  readFileSync(p: string, enc: 'utf8'): string;
  readdirSync(p: string, opts: { withFileTypes: true }): NodeDirent[];
}
interface NodePath {
  dirname(p: string): string;
  resolve(...parts: string[]): string;
  join(...parts: string[]): string;
  relative(from: string, to: string): string;
}
interface NodeUrl {
  fileURLToPath(u: string): string;
}

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

async function getNodeTools() {
  const [fs, path, url] = await Promise.all([
    importNode<NodeFs>('node:fs'),
    importNode<NodePath>('node:path'),
    importNode<NodeUrl>('node:url'),
  ]);
  const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
  return { fs, path, srcRoot };
}

function collectSourceFiles(fs: NodeFs, path: NodePath, dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__') out.push(...collectSourceFiles(fs, path, full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

function stripCommentsPreserveLines(source: string): string {
  return source.replace(
    /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    (match) => {
      if (match.startsWith('//')) return '';
      if (match.startsWith('/*')) return match.replace(/[^\n]/g, ' ');
      return match;
    },
  );
}

// Permanent empty allowlist: zero raw truncate / line-clamp-* allowed across src/features and src/components.
const ALLOWED_FILES = new Set<string>();

const FORBIDDEN_TRUNCATE_RE = /\btruncate\b|\bline-clamp-(?:[0-9]+\b|\[)|\btext-ellipsis\b|\boverflow-ellipsis\b|webkit-line-clamp|WebkitLineClamp|textOverflow:\s*['"]ellipsis['"]/;

describe('R28.2 Batch 3B — Global Anti-Truncate Guard & OverflowMarqueeText Contract', () => {
  it('1. enforces zero truncate / line-clamp-* / ellipsis utility classes across src/features and src/components', async () => {
    const { fs, path, srcRoot } = await getNodeTools();
    const roots = [path.join(srcRoot, 'features'), path.join(srcRoot, 'components')];
    const violations: string[] = [];

    for (const root of roots) {
      for (const file of collectSourceFiles(fs, path, root)) {
        const rel = `src/${path.relative(srcRoot, file).replace(/\\/g, '/')}`;
        if (ALLOWED_FILES.has(rel)) continue;
        const stripped = stripCommentsPreserveLines(fs.readFileSync(file, 'utf8'));
        const lines = stripped.split(/\r?\n/);
        lines.forEach((line, idx) => {
          if (FORBIDDEN_TRUNCATE_RE.test(line)) {
            violations.push(`${rel}:${idx + 1}: ${line.trim()}`);
          }
        });
      }
    }

    expect(violations).toEqual([]);
  });

  it('2. computes clamped marquee timing and renders OverflowMarqueeText statically & naturally sized by default', () => {
    expect(computeMarqueeTiming(0)).toEqual({ shiftPx: -12, durationSec: 5.5 });
    expect(computeMarqueeTiming(-15)).toEqual({ shiftPx: -12, durationSec: 5.5 });
    expect(computeMarqueeTiming(96)).toEqual({ shiftPx: -108, durationSec: 8.16 });
    expect(computeMarqueeTiming(600).durationSec).toBe(12.5);

    const btnLabelHtml = renderToStaticMarkup(
      React.createElement(OverflowMarqueeText, { text: 'Ke Proses Kancing' }),
    );
    expect(btnLabelHtml).toContain('Ke Proses Kancing');
    expect(btnLabelHtml).toContain('data-text-marquee-active="false"');
    expect(btnLabelHtml).toContain('alora-marquee-host');
    expect(btnLabelHtml).toContain('min-w-0 max-w-full overflow-hidden');
    expect(btnLabelHtml).not.toContain('flex-1');
    expect(btnLabelHtml).not.toContain('alora-marquee-track');
    expect(btnLabelHtml).not.toContain('alora-marquee-fade');
    expect(btnLabelHtml).not.toContain('title=');

    const richHtml = renderToStaticMarkup(
      React.createElement(
        OverflowMarqueeText,
        {
          text: 'KTN-01 — Katun Combed Premium',
          className: 'flex-1 text-xs',
          textClassName: 'tracking-wide',
          fadeEdges: false,
        },
        React.createElement('span', { className: 'alora-code-mono' }, 'KTN-01'),
        ' — Katun Combed Premium',
      ),
    );
    expect(richHtml).toContain('data-text-marquee-active="false"');
    expect(richHtml).toContain('flex-1 text-xs');
    expect(richHtml).toContain('tracking-wide');
    expect(richHtml).toContain('<span class="alora-code-mono">KTN-01</span> — Katun Combed Premium');
    expect(richHtml).not.toContain('alora-marquee-fade');
  });

  it('3. preserves AloraSelect, TopNavHeader, AloraPrintBrandLockup, and TabBagiGarapanKancing contracts without truncate', async () => {
    const selHtml = renderToStaticMarkup(
      React.createElement(AloraSelect, {
        value: 'jht-1',
        onChange: () => undefined,
        options: [{ value: 'jht-1', label: 'JHT-001 - Mang Asep Supriatna (Mandor Jahit A)' }],
      }),
    );
    expect(selHtml).toContain('data-text-marquee-active="false"');
    expect(selHtml).toContain('title="JHT-001 - Mang Asep Supriatna (Mandor Jahit A)"');
    expect(selHtml).not.toMatch(/\btruncate\b/);

    const lockupHtml = renderToStaticMarkup(
      React.createElement(AloraPrintBrandLockup, {
        variant: 'thermal',
        companyName: 'CV Konveksi Nusantara Prima',
      }),
    );
    expect(lockupHtml).toContain('CV Konveksi Nusantara Prima');
    expect(lockupHtml).toContain('break-words');
    expect(lockupHtml).toContain('leading-tight');
    expect(lockupHtml).not.toMatch(/\btruncate\b/);

    const seed = createInitialAloraState();
    const prodUser = seed.users.find((u) => u.role === 'admin_produksi')!;
    const navHtml = renderToStaticMarkup(
      React.createElement(TopNavHeader, {
        currentUser: prodUser,
        companySettings: seed.companySettings,
        activeTab: 'produksi_cutting_jahit',
        minStockAlerts: [],
        onSelectTab: () => undefined,
        onOpenQuickQr: () => undefined,
        onLogout: () => undefined,
      }),
    );
    expect(navHtml).toContain('data-text-marquee-active="false"');
    expect(navHtml).toContain('Inventory &amp; Production System');
    expect(navHtml).not.toMatch(/\btruncate\b/);

    const { fs, path, srcRoot } = await getNodeTools();
    const tabBagiSrc = fs.readFileSync(
      path.join(srcRoot, 'features/produksi-wip/TabBagiGarapanKancing.tsx'),
      'utf8',
    );
    expect(tabBagiSrc).toContain("'Ke Proses Kancing'");
    expect(tabBagiSrc).toContain("'Ke Pantauan Kancing'");
  });

  it('4. configures GPU glide, right-edge fade mask, hover/focus pause, reduced-motion, and print fallbacks in src/index.css', async () => {
    const { fs, path, srcRoot } = await getNodeTools();
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');

    expect(css).toMatch(/@keyframes aloraPlaceholderGlide[\s\S]*?translate3d\(/);
    expect(css).toMatch(/\.alora-marquee-fade\s*\{[\s\S]*?-webkit-mask-image:[\s\S]*?mask-image:/);
    expect(css).toMatch(/\.alora-marquee-host:is\(:hover,\s*:focus,\s*:focus-within\)\s+\.alora-marquee-track/);
    expect(css).toMatch(/:is\(button,\s*a,\s*\[role="button"\],\s*label,\s*select\):is\(:hover,\s*:focus,\s*:focus-within\)\s+\.alora-marquee-track[\s\S]*?animation-play-state:\s*paused;/);
    expect(css).toMatch(/\.alora-marquee-host\[data-text-marquee-active="true"\]\s*\{[\s\S]*?text-align:\s*left;/);

    const reducedMatches = css.match(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/g) ?? [];
    expect(reducedMatches).toHaveLength(1);
    const reducedStart = css.indexOf(reducedMatches[0] ?? '');
    const printStart = css.indexOf('@media print {');
    expect(css.match(/@media\s+print\s*\{/g) ?? []).toHaveLength(1);

    const reducedBlock = css.slice(reducedStart, printStart);
    expect(reducedBlock).toContain('.alora-marquee-track');
    expect(reducedBlock).toContain('.alora-marquee-host > span');
    expect(reducedBlock).toContain('white-space: normal !important;');
    expect(reducedBlock).toContain('-webkit-mask-image: none !important;');
    expect(reducedBlock).toContain('mask-image: none !important;');

    const printBlock = css.slice(printStart);
    expect(printBlock).toContain('.alora-marquee-track');
    expect(printBlock).toContain('animation: none !important;');
    expect(printBlock).toContain('white-space: normal !important;');
    expect(printBlock).toContain('-webkit-mask-image: none !important;');
    expect(printBlock).toContain('mask-image: none !important;');
  });
});
