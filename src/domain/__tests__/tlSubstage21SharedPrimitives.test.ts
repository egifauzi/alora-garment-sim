import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AloraSelect } from '../../components/shared/AloraSelect';
import { ScannerModal } from '../../components/shared/ScannerModal';
import { createInitialAloraState } from '../../data/seedIndex';
import {
  DEFAULT_REVEAL_FIELD_SELECTOR,
  REVEAL_COMFORT_TOP_MAX_PX,
  REVEAL_COMFORT_TOP_MIN_PX,
  SCROLL_IDLE_SETTLE_MS,
  SCROLL_MAX_WAIT_MS,
  isRectOutOfComfortBand,
  useFormRevealAndFocus,
  waitForScrollCompletion,
} from '../../hooks/useFormRevealAndFocus';

interface NodeFs {
  readFileSync(filePath: string, encoding: 'utf8'): string;
}
interface NodePath {
  dirname(filePath: string): string;
  resolve(...segments: string[]): string;
}
interface NodeUrl {
  fileURLToPath(url: string): string;
}

async function importBuiltin<T>(spec: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ spec);
  return mod as T;
}

const RevealHarness: React.FC<{ seq: number }> = ({ seq }) => {
  const ref = React.useRef<HTMLDivElement | null>(null);
  useFormRevealAndFocus({ targetRef: ref, revealSeq: seq });
  return React.createElement('div', { ref }, 'Panel Target');
};

describe('Wave 2 Substage 2.1 — Shared Pattern-Sweep Primitives (Family A + Family B)', () => {
  it('verifies useFormRevealAndFocus comfort-band math and SSR no-op safety', () => {
    expect(REVEAL_COMFORT_TOP_MIN_PX).toBe(104);
    expect(REVEAL_COMFORT_TOP_MAX_PX).toBe(240);
    expect(isRectOutOfComfortBand(-991)).toBe(true);
    expect(isRectOutOfComfortBand(103)).toBe(true);
    expect(isRectOutOfComfortBand(104)).toBe(false);
    expect(isRectOutOfComfortBand(168)).toBe(false);
    expect(isRectOutOfComfortBand(240)).toBe(false);
    expect(isRectOutOfComfortBand(241)).toBe(true);
    expect(isRectOutOfComfortBand(711)).toBe(true);
    expect(DEFAULT_REVEAL_FIELD_SELECTOR).toContain('button[aria-haspopup="listbox"]');

    const ssrHtml = renderToStaticMarkup(React.createElement(RevealHarness, { seq: 1 }));
    expect(ssrHtml).toContain('Panel Target');
  });

  it('verifies waitForScrollCompletion across reducedMotion, Promise race, scrollend, and idle/max timers', async () => {
    vi.useFakeTimers();
    try {
      const target = new EventTarget();
      let resolved = false;
      void waitForScrollCompletion(target, undefined, true).then(() => {
        resolved = true;
      });
      await Promise.resolve();
      expect(resolved).toBe(true);

      let resolvedOnScrollEnd = false;
      const pEnd = waitForScrollCompletion(target, undefined, false).then(() => {
        resolvedOnScrollEnd = true;
      });
      target.dispatchEvent(new Event('scrollend'));
      await pEnd;
      expect(resolvedOnScrollEnd).toBe(true);

      let resolvedOnIdle = false;
      const pIdle = waitForScrollCompletion(target, undefined, false).then(() => {
        resolvedOnIdle = true;
      });
      vi.advanceTimersByTime(60);
      target.dispatchEvent(new Event('scroll'));
      vi.advanceTimersByTime(60);
      expect(resolvedOnIdle).toBe(false);
      vi.advanceTimersByTime(SCROLL_IDLE_SETTLE_MS);
      await pIdle;
      expect(resolvedOnIdle).toBe(true);

      let resolvedHungPromise = false;
      const neverSettles = new Promise<void>(() => undefined);
      const pRace = waitForScrollCompletion(target, neverSettles, false).then(() => {
        resolvedHungPromise = true;
      });
      vi.advanceTimersByTime(SCROLL_MAX_WAIT_MS);
      await pRace;
      expect(resolvedHungPromise).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('verifies src/index.css reveal target scroll-margin-top, zero brown reveal outline, reduced-motion, and print rules', async () => {
    const [fs, path, url] = await Promise.all([
      importBuiltin<NodeFs>('node:fs'),
      importBuiltin<NodePath>('node:path'),
      importBuiltin<NodeUrl>('node:url'),
    ]);
    const here = path.dirname(url.fileURLToPath(import.meta.url));
    const css = fs.readFileSync(path.resolve(here, '..', '..', 'index.css'), 'utf8');

    expect(css).toContain('[data-alora-reveal-target="true"]');
    expect(css).toContain('scroll-margin-top: 6.75rem;');
    expect(css).not.toContain('[data-alora-revealed="true"]');
    expect(css).not.toContain('outline: 2px solid #B5895A;');
    expect(css).not.toContain('aloraRevealArrive');
    expect(css).toContain('outline: none !important;');
  });

  it('DEFECT-B0: AloraSelect defaults showSelectedThumbnail=true while keeping sentinel options text-only', () => {
    const m0 = createInitialAloraState().fabricMotifs[0];
    const opts = [
      { value: '', label: '-- Pilih Motif --' },
      { value: m0.id, label: m0.motifName, thumbnailSrc: m0.photoUrl, showThumbnail: true },
    ];
    const htmlWithPhoto = renderToStaticMarkup(
      React.createElement(AloraSelect, { value: m0.id, onChange: () => undefined, options: opts }),
    );
    expect(htmlWithPhoto).toContain('<img');
    expect(htmlWithPhoto).toContain('width="24"');

    const htmlPlaceholder = renderToStaticMarkup(
      React.createElement(AloraSelect, { value: '', onChange: () => undefined, options: opts }),
    );
    expect(htmlPlaceholder).not.toContain('<img');
    expect(htmlPlaceholder).not.toContain('data-swatch-fallback="true"');
  });

  it('DEFECT-B4: ScannerModal staged_batch chip tray renders 24x24 SelectOptionThumb for staged items', () => {
    const m0 = createInitialAloraState().fabricMotifs[0];
    const html = renderToStaticMarkup(
      React.createElement(ScannerModal, {
        open: true,
        title: 'Scan Roll ke SPK',
        mode: 'staged_batch',
        initialStagedCodes: ['alr-r-000101', 'ALR-R-000102'],
        selectableItems: [
          {
            qrCode: 'ALR-R-000101',
            title: m0.motifName,
            thumbnailSrc: m0.photoUrl,
            thumbnailAlt: m0.motifName,
            showThumbnail: true,
          },
          {
            qrCode: 'ALR-R-000102',
            title: 'Tenun Natural Kopi',
            thumbnailSrc: '',
            thumbnailColorHint: 'Warm Stone',
            thumbnailInitials: 'MTF-LNAG-002',
            showThumbnail: true,
          },
        ],
        onCommitBatch: () => undefined,
        onClose: () => undefined,
      }),
    );

    const chipTrayHtml = html.slice(html.indexOf('Roll Terpilih'));
    expect(chipTrayHtml).toContain('width="24"');
    expect(chipTrayHtml).toContain('data-swatch-fallback="true"');
    expect(chipTrayHtml).toContain('LNAG');
  });
});
