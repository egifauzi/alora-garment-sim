import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AloraInlineSpinner,
  AloraSurfaceSkeleton,
  AloraTopLoadBar,
} from '../../components/shared/AloraLoadingIndicator';
import { isBodyScrollLocked, syncModalScrollLock } from '../../hooks/useModalDialogA11y';

interface NodeFs { readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; join(...s: string[]): string; resolve(...s: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }

const importNode = async <T,>(s: string): Promise<T> => (await import(/* @vite-ignore */ s)) as T;

async function readSrc(rel: string): Promise<string> {
  const [fs, path, url] = await Promise.all([
    importNode<NodeFs>('node:fs'),
    importNode<NodePath>('node:path'),
    importNode<NodeUrl>('node:url'),
  ]);
  const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
  return fs.readFileSync(path.join(srcRoot, rel), 'utf8');
}

function makeFakeDom(scrollY: number) {
  const classes = (): { set: Set<string>; list: { add(c: string): void; remove(c: string): void; contains(c: string): boolean } } => {
    const set = new Set<string>();
    return { set, list: { add: (c) => void set.add(c), remove: (c) => void set.delete(c), contains: (c) => set.has(c) } };
  };
  const rootCls = classes();
  const bodyCls = classes();
  const vars = new Map<string, string>();
  const scrollTo = vi.fn();
  const root = {
    classList: rootCls.list,
    clientWidth: 985,
    style: {
      setProperty: (k: string, v: string) => void vars.set(k, v),
      removeProperty: (k: string) => void vars.delete(k),
    },
  };
  vi.stubGlobal('window', { scrollY, innerWidth: 1000, scrollTo });
  vi.stubGlobal('document', { documentElement: root, body: { classList: bodyCls.list } });
  return { rootCls: rootCls.set, bodyCls: bodyCls.set, vars, scrollTo };
}

describe('R32.1 — Modal background scroll lock & 60fps loading indicators', () => {
  beforeEach(() => {
    syncModalScrollLock(0);
  });
  afterEach(() => {
    syncModalScrollLock(0);
    vi.unstubAllGlobals();
  });

  it('1. ref-counts the lock across nested modals and restores scroll only on the last close', () => {
    const dom = makeFakeDom(420);
    expect(isBodyScrollLocked()).toBe(false);

    syncModalScrollLock(1);
    expect(isBodyScrollLocked()).toBe(true);
    expect(dom.rootCls.has('alora-scroll-locked')).toBe(true);
    expect(dom.bodyCls.has('alora-scroll-locked')).toBe(true);
    expect(dom.vars.get('--alora-scroll-lock-top')).toBe('-420px');
    expect(dom.vars.get('--alora-scrollbar-comp')).toBe('15px');

    // Nested modal opens: scroll position changes under fixed body must not overwrite the saved offset.
    vi.stubGlobal('window', { scrollY: 0, innerWidth: 1000, scrollTo: dom.scrollTo });
    syncModalScrollLock(2);
    expect(dom.vars.get('--alora-scroll-lock-top')).toBe('-420px');
    syncModalScrollLock(1);
    expect(isBodyScrollLocked()).toBe(true);
    expect(dom.scrollTo).not.toHaveBeenCalled();

    syncModalScrollLock(0);
    expect(isBodyScrollLocked()).toBe(false);
    expect(dom.rootCls.size).toBe(0);
    expect(dom.bodyCls.size).toBe(0);
    expect(dom.vars.size).toBe(0);
    expect(dom.scrollTo).toHaveBeenCalledTimes(1);
    expect(dom.scrollTo).toHaveBeenCalledWith({ top: 420, behavior: 'instant' });
  });

  it('2. wires the lock into the modalStack push/splice and guards print + scrim containment in CSS', async () => {
    const hook = await readSrc('hooks/useModalDialogA11y.ts');
    expect(hook).toContain('modalStack.push(token);\n    syncModalScrollLock(modalStack.length);'.replace(/\n/g, hook.includes('\r\n') ? '\r\n' : '\n'));
    expect(hook).toContain('syncModalScrollLock(modalStack.length)');

    const css = await readSrc('index.css');
    expect(css).toMatch(/\.alora-scrim-frost\s*\{[^}]*overscroll-behavior:\s*contain;/);
    expect(css).toMatch(/body\.alora-scroll-locked\s*\{[^}]*position:\s*fixed;[^}]*top:\s*var\(--alora-scroll-lock-top, 0\);/);
    expect(css).toMatch(/html\.alora-scroll-locked\s*\{[^}]*overscroll-behavior:\s*none;/);
    const printBlock = css.match(/@media\s*print\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
    expect(printBlock).toContain('html.alora-scroll-locked');
    expect(printBlock).toContain('body.alora-scroll-locked');
    expect(printBlock).toMatch(/position:\s*static\s*!important/);
    expect(printBlock).toMatch(/overflow:\s*visible\s*!important/);
    expect(printBlock).toMatch(/padding-right:\s*0\s*!important/);
    expect(printBlock).toContain('.alora-skeleton-shimmer::after');
    expect(printBlock).toContain('.alora-load-bar-indeterminate::after');
  });

  it('3. keeps dropdown scroll contained without locking the page', async () => {
    const select = await readSrc('components/shared/AloraSelect.tsx');
    expect(select).toMatch(/role="listbox"[\s\S]{0,200}overscroll-contain/);
    expect(select).not.toContain('useModalDialogA11y');
  });

  it('4. renders spinner, skeleton and top load bar with reduced-motion fallbacks', async () => {
    const spinner = renderToStaticMarkup(React.createElement(AloraInlineSpinner, { size: 16, tone: 'navy' }));
    expect(spinner).toContain('motion-safe:animate-spin');
    expect(spinner).toContain('opacity-70');
    expect(spinner).toContain('aria-hidden="true"');

    const skeleton = renderToStaticMarkup(
      React.createElement(AloraSurfaceSkeleton, { label: 'Memuat panel', tone: 'navy', className: 'min-h-[200px]' }),
    );
    expect(skeleton).toContain('alora-skeleton-shimmer');
    expect(skeleton).toContain('role="status"');

    const active = renderToStaticMarkup(
      React.createElement(AloraTopLoadBar, { active: true, label: 'Menyimpan data...' }),
    );
    expect(active).toContain('data-alora-data-load-bar="true"');
    expect(active).toContain('data-loading-active="true"');
    expect(active).toContain('alora-load-bar-indeterminate');
    expect(active).toContain('aria-live="polite"');
    expect(active).toContain('Menyimpan data...');
    expect(active).toContain('bg-white');
    expect(active).toContain('no-print');

    const idle = renderToStaticMarkup(React.createElement(AloraTopLoadBar, { active: false }));
    expect(idle).not.toContain('data-loading-active');
    expect(idle).not.toContain('data-alora-data-load-bar');
    const sweep = renderToStaticMarkup(React.createElement(AloraTopLoadBar, { active: false, shimmerSeq: 2 }));
    expect(sweep).toContain('data-alora-data-load-bar="true"');
    expect(sweep).not.toContain('data-loading-active');

    const css = await readSrc('index.css');
    const reduced = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
    expect(reduced).toContain('.alora-load-bar-indeterminate::after');
    expect(reduced).toContain('.alora-skeleton-shimmer::after');
    const keyframes = css.match(/@keyframes aloraLoadBarIndeterminate\s*\{[\s\S]*?\n\}\n/)?.[0] ?? '';
    expect(keyframes).toContain('translate3d');
    expect(keyframes).not.toMatch(/\b(left|width|margin)\s*:/);
  });

  it('5. wires the loading bar into AppShell and the camera skeleton into ScannerModal', async () => {
    const shell = await readSrc('features/auth/AppShell.tsx');
    expect(shell).toContain('<AloraTopLoadBar active={isLoadingActive} label={loadingLabel} hairline={false} />');
    expect(shell).toContain('alora-load-bar-indeterminate');
    expect(shell).toContain('data-loading-active="true"');
    expect(shell.split('\n').length).toBeLessThanOrEqual(400);

    const scanner = await readSrc('components/shared/ScannerModal.tsx');
    expect(scanner).toContain('AloraSurfaceSkeleton');
    expect(scanner).toContain('min-h-[200px]');
    expect(scanner).toContain('Memuat modul kamera QR...');
    expect(scanner.split('\n').length).toBeLessThanOrEqual(400);

    const idx = await readSrc('components/shared/index.ts');
    expect(idx).toContain("./AloraLoadingIndicator");
    const comp = await readSrc('components/shared/AloraLoadingIndicator.tsx');
    expect(comp.split('\n').length).toBeLessThanOrEqual(160);
    expect(comp).not.toMatch(/\btruncate\b|line-clamp-/);
  });
});
