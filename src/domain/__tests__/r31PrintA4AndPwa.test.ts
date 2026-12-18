import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
import { describe, expect, it, vi } from 'vitest';
import { buildA4PrintPageCss } from '../../components/shared/PrintA4Modal';
import printA4Src from '../../components/shared/PrintA4Modal.tsx?raw';
import { getThermalSilentPrintNotice, resolveThermalUnsupportedShareNotice } from '../../components/shared/ThermalLabelModal';
import thermalModalSrc from '../../components/shared/ThermalLabelModal.tsx?raw';
import devFlowSrc from '../../features/auth/DevFlowGuideSection.tsx?raw';
import wholeFlowSrc from '../../features/dashboard/WholeSystemFlowModal.tsx?raw';
import { A4_PORTRAIT_H, A4_PORTRAIT_W, buildA4DocumentPdf, extractA4PdfSpecFromContainer } from '../../utils/a4PdfDocumentBuilder';
import { THERMAL_PDF_DOWNLOADED_NOTICE, extractQrSvgGraphic, parseQrSvgRects } from '../../utils/a4PdfQrHelper';
import { classifyCameraError } from '../../utils/cameraErrorHelper';
import { FLOW_GUIDE_PDF_FILENAME, downloadFlowGuidePdfDocument } from '../../utils/flowGuidePdfBuilder';
import { A4_LANDSCAPE_H, A4_LANDSCAPE_W } from '../../utils/pdfVectorDocumentWriter';
import { shareThermalPdfWithGesture } from '../../utils/thermalPdfShare';

interface NodeFs { existsSync(p: string): boolean; readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; resolve(...s: string[]): string; join(...s: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }
const importNode = async <T,>(s: string): Promise<T> => (await import(/* @vite-ignore */ s)) as T;

interface MiniText { nodeType: 3; textContent: string; }
interface MiniEl {
  nodeType: 1; tagName: string; attrs: Record<string, string>;
  parentElement: MiniEl | null; children: MiniEl[]; childNodes: Array<MiniEl | MiniText>;
  readonly textContent: string;
  getAttribute(name: string): string | null;
  closest(selector: string): MiniEl | null;
  querySelector(selector: string): MiniEl | null;
  querySelectorAll(selector: string): MiniEl[];
}
const SVG_TAGS = new Set(['svg', 'path', 'rect', 'circle', 'g', 'line', 'polygon']);

function matchesSimple(el: MiniEl, part: string): boolean {
  if (part.startsWith('.')) return (el.attrs.class ?? '').split(/\s+/).includes(part.slice(1));
  const eq = /^\[([^=\]]+)="([^"]*)"\]$/.exec(part);
  if (eq) return el.getAttribute(eq[1]) === eq[2];
  const has = /^\[([^\]]+)\]$/.exec(part);
  return has ? el.getAttribute(has[1]) !== null : el.tagName.toLowerCase() === part.toLowerCase();
}

function matchesSelector(el: MiniEl, selector: string): boolean {
  return selector.split(',').some((branch) => {
    const chain = branch.trim().split(/\s+/).filter(Boolean);
    if (chain.length === 0 || !matchesSimple(el, chain[chain.length - 1])) return false;
    let cur = el.parentElement;
    for (let i = chain.length - 2; i >= 0; i -= 1) {
      while (cur && !matchesSimple(cur, chain[i])) cur = cur.parentElement;
      if (!cur) return false;
      cur = cur.parentElement;
    }
    return true;
  });
}

function mkEl(tag: string, attrs: Record<string, string> = {}, items: Array<MiniEl | string> = []): MiniEl {
  const el: MiniEl = {
    nodeType: 1, tagName: SVG_TAGS.has(tag.toLowerCase()) ? tag.toLowerCase() : tag.toUpperCase(),
    attrs, parentElement: null, children: [], childNodes: [],
    get textContent() { return el.childNodes.map((n) => n.textContent).join(''); },
    getAttribute(n) { return Object.prototype.hasOwnProperty.call(el.attrs, n) ? el.attrs[n] : null; },
    closest(sel) { let c: MiniEl | null = el; while (c) { if (matchesSelector(c, sel)) return c; c = c.parentElement; } return null; },
    querySelector(sel) { return el.querySelectorAll(sel)[0] ?? null; },
    querySelectorAll(sel) {
      const out: MiniEl[] = [];
      const walk = (n: MiniEl): void => { for (const c of n.children) { if (matchesSelector(c, sel)) out.push(c); walk(c); } };
      walk(el);
      return out;
    },
  };
  for (const item of items) {
    if (typeof item === 'string') el.childNodes.push({ nodeType: 3, textContent: item });
    else { item.parentElement = el; el.children.push(item); el.childNodes.push(item); }
  }
  return el;
}

function renderQrMiniSvg(value: string, size: number): MiniEl {
  const markup = renderToStaticMarkup(
    React.createElement(QRCodeSVG, { value, size, level: 'Q', bgColor: '#FFFFFF', fgColor: '#000000', marginSize: 0 }),
  );
  const parseAttrs = (raw: string): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const m of raw.matchAll(/([a-zA-Z0-9:-]+)="([^"]*)"/g)) out[m[1]] = m[2];
    return out;
  };
  const svgOpen = /<svg([^>]*)>/.exec(markup);
  const paths = Array.from(markup.matchAll(/<path([^>]*?)\s*\/?>(?:<\/path>)?/g)).map((m) => mkEl('path', parseAttrs(m[1])));
  return mkEl('svg', svgOpen ? parseAttrs(svgOpen[1]) : {}, paths);
}

describe('R31 — A-18 A4 PDF QR/Orientation & A-51 PWA/Print Fallback/Camera Copy', () => {
  it('A-18.1: derives dynamic @page portrait/landscape CSS in PrintA4Modal', () => {
    expect(buildA4PrintPageCss()).toBe('@page { size: A4 portrait; margin: 12mm; }');
    expect(buildA4PrintPageCss('portrait')).toBe('@page { size: A4 portrait; margin: 12mm; }');
    expect(buildA4PrintPageCss('landscape')).toBe('@page { size: A4 landscape; margin: 12mm; }');
    expect(printA4Src).toContain('buildA4PrintPageCss(pdfOrientation)');
    expect(printA4Src).not.toContain('const A4_PRINT_PAGE_CSS');
  });

  it('A-18.2: parses rectilinear QR SVG paths and rejects curved/diagonal/decorative icons', () => {
    expect(parseQrSvgRects('M0 0h7v1H0zM14,0 h7v1H14zM2 3 L5 3 L5 4 L2 4 Z M0 0 h1 v1 H0 V0 z')).toEqual([
      { x: 0, y: 0, w: 7, h: 1 }, { x: 14, y: 0, w: 7, h: 1 },
      { x: 2, y: 3, w: 3, h: 1 }, { x: 0, y: 0, w: 1, h: 1 },
    ]);
    expect(parseQrSvgRects('M0 0 C1 1 2 2 3 3 Z')).toEqual([]);
    expect(parseQrSvgRects('M0 0 L10 10 L0 10 Z')).toEqual([]);

    const lucide = mkEl('svg', { class: 'lucide lucide-printer', width: '16', height: '16', viewBox: '0 0 24 24', fill: 'none' }, [mkEl('path', { d: 'M6 9V2h12v7', fill: 'none' })]);
    const curved = mkEl('svg', { role: 'img', width: '64', height: '64', viewBox: '0 0 64 64' }, [mkEl('path', { fill: '#000', d: 'M0 0 C10 10 20 20 30 30 Z' })]);
    const solid = mkEl('svg', { role: 'img', width: '64', height: '64', viewBox: '0 0 21 21' }, [mkEl('path', { fill: '#000', d: 'M0 0h21v21H0z' })]);
    const largeQr = mkEl('svg', { role: 'img', width: '64', height: '64', viewBox: '0 0 21 21' }, [mkEl('path', { fill: '#000', d: 'M0 0h7v7H0z' })]);
    expect(extractQrSvgGraphic(lucide as unknown as Element)).toBeNull();
    expect(extractQrSvgGraphic(curved as unknown as Element)).toBeNull();
    expect(extractQrSvgGraphic(solid as unknown as Element)).toBeNull();
    expect(extractQrSvgGraphic(largeQr as unknown as Element)?.displaySizePt).toBe(48);

    const qrA = renderQrMiniSvg('ALR-R-000101', 48);
    const qrB = renderQrMiniSvg('ALR-R-000202', 48);
    mkEl('div', {}, [mkEl('div', { 'data-thermal-qr-code': 'ALR-R-000101' }, [qrA]), mkEl('div', { 'data-thermal-qr-code': 'ALR-R-000202' }, [qrB])]);
    expect(extractQrSvgGraphic(qrA as unknown as Element)?.pathD).not.toBe(extractQrSvgGraphic(qrB as unknown as Element)?.pathD);
  });

  it('A-18.3: extracts sm:grid-cols-2, lowercase QRCodeSVG, skips no-print/sr-only, preserves colSpan & emits QR PDF vector ops', () => {
    const body = mkEl('div', { 'data-a4-pdf-body': 'true' }, [
      mkEl('div', { class: 'no-print' }, ['RAHASIA_NO_PRINT_BLOCK']),
      mkEl('div', { class: 'sr-only' }, ['RAHASIA_SR_ONLY_BLOCK']),
      mkEl('div', { class: 'grid grid-cols-1 gap-4 rounded border border-black p-3 sm:grid-cols-2' }, [
        mkEl('div', {}, [mkEl('div', {}, ['Gudang Asal: Bojong Parang']), mkEl('div', { class: 'no-print' }, ['RAHASIA_BOX_LINE'])]),
        mkEl('div', { class: 'flex items-start justify-between gap-3 sm:justify-end' }, [
          mkEl('div', {}, [mkEl('div', {}, ['No. SJ: SJ-TRF-261216-001']), mkEl('div', {}, ['Status: Transit'])]),
          mkEl('div', { class: 'shrink-0 border' }, [renderQrMiniSvg('SJ-TRF-261216-001', 64)]),
        ]),
      ]),
      mkEl('svg', { class: 'lucide h-4 w-4', width: '16', height: '16', viewBox: '0 0 24 24' }, [mkEl('path', { fill: 'none', d: 'M4 4h16v16H4z' })]),
      mkEl('div', { 'data-thermal-qr-code': 'ALR-R-000101' }, [renderQrMiniSvg('ALR-R-000101', 48)]),
      mkEl('table', {}, [
        mkEl('thead', {}, [mkEl('tr', {}, [mkEl('th', {}, ['No']), mkEl('th', {}, ['QR']), mkEl('th', { class: 'text-right' }, ['Qty']), mkEl('th', { class: 'no-print' }, ['Aksi'])])]),
        mkEl('tbody', {}, [
          mkEl('tr', {}, [
            mkEl('td', {}, ['1']),
            mkEl('td', {}, [renderQrMiniSvg('ALR-R-000101', 28), mkEl('span', {}, ['ALR-R-000101']), mkEl('span', { class: 'no-print' }, ['HIDE_CELL_TEXT'])]),
            mkEl('td', { class: 'text-right' }, ['50 yd']),
            mkEl('td', { class: 'no-print' }, ['Hapus']),
          ]),
          mkEl('tr', { class: 'no-print' }, [mkEl('td', {}, ['HIDE_ROW'])]),
        ]),
        mkEl('tfoot', {}, [mkEl('tr', {}, [mkEl('td', { colspan: '2', class: 'text-right' }, ['TOTAL']), mkEl('td', { class: 'text-right' }, ['50 yd'])])]),
      ]),
    ]);

    const spec = extractA4PdfSpecFromContainer(body as unknown as HTMLElement, {
      companyName: 'Alora Garment', documentTitle: 'SURAT JALAN PINDAH GUDANG',
      documentCode: 'SJ-TRF-261216-001', printedAtLabel: '19/12/2026 06:30', orientation: 'portrait',
    });
    const kv = spec.blocks.find((b) => b.kind === 'keyValueGrid');
    expect(kv?.kind).toBe('keyValueGrid');
    if (kv?.kind === 'keyValueGrid') {
      expect(kv.leftLines).toEqual(['Gudang Asal: Bojong Parang']);
      expect(kv.rightLines).toEqual(['No. SJ: SJ-TRF-261216-001', 'Status: Transit']);
      expect(kv.rightQr?.viewBoxSize).toBeGreaterThanOrEqual(21);
    }
    expect(spec.blocks.some((b) => b.kind === 'qr')).toBe(true);
    const tbl = spec.blocks.find((b) => b.kind === 'table');
    expect(tbl?.kind).toBe('table');
    if (tbl?.kind === 'table') {
      expect(tbl.headers).toEqual(['No', 'QR', 'Qty']);
      expect(tbl.rows).toHaveLength(1);
      expect(tbl.rows[0][1].text).toBe('ALR-R-000101');
      expect(tbl.rows[0][1].qr?.viewBoxSize).toBeGreaterThanOrEqual(21);
      expect(tbl.footerRows?.[0][0].colSpan).toBe(2);
    }

    const withQrPdf = new TextDecoder('latin1').decode(buildA4DocumentPdf(spec));
    const withoutQrSpec = {
      ...spec,
      blocks: spec.blocks.filter((b) => b.kind !== 'qr').map((b) => (
        b.kind === 'keyValueGrid' ? { ...b, leftQr: undefined, rightQr: undefined }
          : b.kind === 'table' ? { ...b, rows: b.rows.map((r) => r.map((c) => ({ ...c, qr: undefined }))) } : b
      )),
    };
    const withoutQrPdf = new TextDecoder('latin1').decode(buildA4DocumentPdf(withoutQrSpec));
    const countBlackRects = (pdf: string): number => (pdf.match(/0\.000 0\.000 0\.000 rg [^\n]+ re f Q/g) ?? []).length;
    expect(withQrPdf.startsWith('%PDF-1.4\n')).toBe(true);
    expect(withQrPdf).toContain(`/MediaBox [0 0 ${A4_PORTRAIT_W.toFixed(2)} ${A4_PORTRAIT_H.toFixed(2)}]`);
    expect(withQrPdf).toContain('%%EOF');
    expect(countBlackRects(withQrPdf)).toBeGreaterThan(countBlackRects(withoutQrPdf) + 100);
    for (const secret of ['RAHASIA_NO_PRINT_BLOCK', 'RAHASIA_SR_ONLY_BLOCK', 'RAHASIA_BOX_LINE', 'HIDE_CELL_TEXT', 'HIDE_ROW']) {
      expect(withQrPdf).not.toContain(secret);
    }
    const landscapePdf = new TextDecoder('latin1').decode(buildA4DocumentPdf({ ...withoutQrSpec, orientation: 'landscape' }));
    expect(landscapePdf).toContain(`/MediaBox [0 0 ${A4_LANDSCAPE_W.toFixed(2)} ${A4_LANDSCAPE_H.toFixed(2)}]`);
  });

  it('A-51.1: uses OS-aware thermal silent print notice and downloads PDF on unsupported share fallback', async () => {
    expect(getThermalSilentPrintNotice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)', 5)).toContain('Safari');
    expect(getThermalSilentPrintNotice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5)).toContain('Safari');
    for (const msg of [
      getThermalSilentPrintNotice('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0.0.0 Mobile Safari/537.36', 5),
      getThermalSilentPrintNotice('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) Safari/605.1.15', 0),
      getThermalSilentPrintNotice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0', 0),
    ]) {
      expect(msg).not.toContain('Safari');
      expect(msg).toContain('Cetak dari menu browser');
    }

    const origNav = globalThis.navigator;
    const origDoc = (globalThis as { document?: unknown }).document;
    const origUrl = globalThis.URL;
    vi.useFakeTimers();
    try {
      const sampleFile = new File([new Uint8Array([37, 80, 68, 70])], 'Alora-Thermal-50x30-1.pdf', { type: 'application/pdf' });
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { canShare: () => false, share: async () => undefined } });
      expect(await shareThermalPdfWithGesture(sampleFile, 'Cetak')).toBe('unsupported');

      let downloadedName = '';
      let clicked = false;
      let removed = false;
      let revoked = '';
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
          createElement: () => ({ href: '', set download(v: string) { downloadedName = v; }, rel: '', click: () => { clicked = true; }, remove: () => { removed = true; } }),
          body: { appendChild: () => undefined },
        },
      });
      Object.defineProperty(globalThis, 'URL', {
        configurable: true,
        value: { createObjectURL: () => 'blob:thermal-r31', revokeObjectURL: (u: string) => { revoked = u; } },
      });
      const notice = resolveThermalUnsupportedShareNotice(sampleFile);
      expect({ downloadedName, clicked, removed }).toEqual({ downloadedName: 'Alora-Thermal-50x30-1.pdf', clicked: true, removed: true });
      expect(notice).toBe(THERMAL_PDF_DOWNLOADED_NOTICE);
      expect(notice).toBe('File PDF stiker diunduh. Buka file PDF lalu pilih Cetak / Bagikan.');
      vi.advanceTimersByTime(1600);
      expect(revoked).toBe('blob:thermal-r31');
    } finally {
      vi.useRealTimers();
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: origNav });
      if (origDoc === undefined) delete (globalThis as { document?: unknown }).document;
      else Object.defineProperty(globalThis, 'document', { configurable: true, value: origDoc });
      Object.defineProperty(globalThis, 'URL', { configurable: true, value: origUrl });
    }
    expect(thermalModalSrc).toContain('Cetak Label');
    expect(thermalModalSrc).toContain('Bagikan untuk Cetak');
    expect(thermalModalSrc).toContain('resolveThermalUnsupportedShareNotice');
  });

  it('A-51.2: ships valid manifest.webmanifest linked in index.html, zxing-wasm dep + lockfile, and vercel.json asset exclusion', async () => {
    const [fs, path, url] = await Promise.all([importNode<NodeFs>('node:fs'), importNode<NodePath>('node:path'), importNode<NodeUrl>('node:url')]);
    const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/manifest.webmanifest'), 'utf8')) as {
      name: string; short_name: string; start_url: string; display: string; background_color: string; theme_color: string;
      icons: Array<{ src: string }>;
    };
    expect(manifest).toMatchObject({ short_name: 'Alora SIM', start_url: '/', display: 'standalone', background_color: '#0B1D3A', theme_color: '#0B1D3A' });
    expect(manifest.name).toContain('Alora Garment');
    expect(manifest.icons.map((i) => i.src)).toEqual(expect.arrayContaining(['/favicon-32x32.png', '/apple-touch-icon.png']));
    for (const icon of manifest.icons) expect(fs.existsSync(path.join(root, 'public', icon.src.replace(/^\//, '')))).toBe(true);

    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    for (const tag of [
      '<link rel="manifest" href="/manifest.webmanifest" />',
      '<meta name="apple-mobile-web-app-capable" content="yes" />',
      '<meta name="mobile-web-app-capable" content="yes" />',
      '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
      '<meta name="apple-mobile-web-app-title" content="Alora SIM" />',
    ]) expect(html).toContain(tag);

    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
    expect(pkg.dependencies['zxing-wasm']).toBe('^3.1.8');
    const lockPath = path.join(root, 'package-lock.json');
    if (fs.existsSync(lockPath)) {
      const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as { packages: Record<string, { version?: string; dependencies?: Record<string, string> }> };
      expect(lock.packages[''].dependencies?.['zxing-wasm']).toBe('^3.1.8');
      expect(lock.packages['node_modules/zxing-wasm']?.version).toBe('3.1.8');
    }

    const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')) as { rewrites: Array<{ source: string }> };
    const src = vercel.rewrites[0].source;
    expect(src).toBe('/((?!assets/|manifest\\.webmanifest|favicon|apple-touch-icon).*)');
    const re = new RegExp(`^${src}$`);
    for (const p of ['/assets/index-abc.js', '/assets/zxing_reader-xyz.wasm', '/assets/app.css', '/manifest.webmanifest', '/favicon.svg', '/favicon-32x32.png', '/apple-touch-icon.png']) {
      expect(re.test(p), p).toBe(false);
    }
    for (const p of ['/', '/dashboard', '/gudang-kain']) expect(re.test(p), p).toBe(true);
  });

  it('A-51.3: returns cancelled on AbortError from downloadFlowGuidePdfDocument and handles it truthfully in modals', async () => {
    const origNav = globalThis.navigator;
    const origWin = (globalThis as { window?: unknown }).window;
    const origDoc = (globalThis as { document?: unknown }).document;
    let downloadClicked = false;
    try {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: { matchMedia: () => ({ matches: true }) } });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: { createElement: () => ({ href: '', download: '', rel: '', click: () => { downloadClicked = true; }, remove: () => undefined }), body: { appendChild: () => undefined } },
      });
      const baseNav = { standalone: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', canShare: () => true };
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { ...baseNav, share: async () => { throw new DOMException('Cancelled', 'AbortError'); } } });
      expect(await downloadFlowGuidePdfDocument()).toEqual({ method: 'cancelled', filename: FLOW_GUIDE_PDF_FILENAME });
      expect(downloadClicked).toBe(false);
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { ...baseNav, share: async () => undefined } });
      expect(await downloadFlowGuidePdfDocument()).toEqual({ method: 'share', filename: FLOW_GUIDE_PDF_FILENAME });
    } finally {
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: origNav });
      if (origWin === undefined) delete (globalThis as { window?: unknown }).window;
      else Object.defineProperty(globalThis, 'window', { configurable: true, value: origWin });
      if (origDoc === undefined) delete (globalThis as { document?: unknown }).document;
      else Object.defineProperty(globalThis, 'document', { configurable: true, value: origDoc });
    }
    for (const src of [wholeFlowSrc, devFlowSrc]) {
      expect(src).toContain("result.method === 'cancelled'");
      expect(src).toContain('PDF Dibagikan');
      expect(src).toContain("setPdfState('idle')");
    }
  });

  it('A-51.4: detects iPadOS 13+ desktop UA and directs users to input manual di atas', () => {
    const ipadUa = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
    const ipadPerm = classifyCameraError({ name: 'NotAllowedError' }, { userAgent: ipadUa, maxTouchPoints: 5 });
    expect(ipadPerm.steps.join(' ')).toContain('aA / Pengaturan Situs');
    expect(ipadPerm.steps.join(' ')).not.toContain('Buka Safari > Pengaturan untuk situs ini');
    expect(classifyCameraError({ name: 'NotAllowedError' }, { userAgent: ipadUa, maxTouchPoints: 0 }).steps.join(' ')).toContain('Buka Safari > Pengaturan untuk situs ini');

    const origNav = globalThis.navigator;
    try {
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: ipadUa, maxTouchPoints: 5 } });
      expect(classifyCameraError({ name: 'NotAllowedError' }).steps.join(' ')).toContain('aA / Pengaturan Situs');
    } finally {
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: origNav });
    }

    const samples = [
      classifyCameraError(null, { isSecureContext: false }),
      classifyCameraError(null, { hasMediaDevices: false }),
      classifyCameraError({ name: 'NotAllowedError' }),
      classifyCameraError({ name: 'OverconstrainedError' }),
      classifyCameraError({ name: 'NotFoundError' }),
      classifyCameraError({ kind: 'timeout' }),
      classifyCameraError(new Error('unexpected')),
    ];
    for (const info of samples) {
      const combined = `${info.message} ${info.steps.join(' ')}`;
      expect(combined).toContain('input manual di atas');
      expect(combined).not.toMatch(/input manual\s*(\/|dan)?\s*(daftar\s*)?di bawah/i);
    }
    expect(`${samples[1].title} ${samples[1].message}`.toLowerCase()).not.toContain('browser');
  });
});
