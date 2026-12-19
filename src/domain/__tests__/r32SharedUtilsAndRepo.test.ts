import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { formatAuditActionLabel } from '../../components/shared/auditActionLabels';
import { AuditSyncAlertBanner } from '../../components/shared/AuditSyncAlertBanner';
import { CloudLedgerAlertBannerView } from '../../components/shared/CloudLedgerAlertBanner';
import { EntityThumbnail, buildEntityFallbackMonogram } from '../../components/shared/EntityThumbnail';
import { getA4SilentPrintNotice } from '../../components/shared/PrintA4Modal';
import { buildMonogramInitials } from '../../components/shared/swatchColorFallback';
import { SwatchPreviewModal } from '../../components/shared/SwatchPreviewModal';
import { WarehouseSiteFilterBar } from '../../components/warehouse/WarehouseSiteFilterBar';
import { WarehouseTransferHistoryDrawer } from '../../components/warehouse/WarehouseTransferHistoryDrawer';
import { WarehouseTransferModal } from '../../components/warehouse/WarehouseTransferModal';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import {
  AUDIT_SYNC_QUEUE_STORAGE_KEY,
  redactFinancialAuditSummary,
  type AuditSyncQueueItem,
} from '../../services/auditLogSync';
import { isValidHttpUrl } from '../../services/supabaseClient';
import { SESSION_USER_KEY, STORAGE_KEY } from '../../store/storeHydration';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { DEFAULT_WAREHOUSE_ID, SECONDARY_WAREHOUSE_ID, type WarehouseTransferRecord } from '../../types';
import { cleanVisibleText } from '../../utils/a4PdfQrHelper';
import { formatSpkPausedDaysBadge } from '../../utils/formatters';

interface NodeFs { existsSync(p: string): boolean; readFileSync(p: string, enc: 'utf8'): string; }
interface NodePath { dirname(p: string): string; resolve(...s: string[]): string; join(...s: string[]): string; }
interface NodeUrl { fileURLToPath(u: string): string; }
const importNode = async <T,>(s: string): Promise<T> => (await import(/* @vite-ignore */ s)) as T;

interface MiniText { nodeType: 3; textContent: string; }
interface MiniEl {
  nodeType: 1;
  tagName: string;
  attrs: Record<string, string>;
  children: MiniEl[];
  childNodes: Array<MiniEl | MiniText>;
  readonly textContent: string;
  getAttribute(name: string): string | null;
}

function mkEl(tag: string, attrs: Record<string, string> = {}, items: Array<MiniEl | string> = []): MiniEl {
  const el: MiniEl = {
    nodeType: 1,
    tagName: tag.toLowerCase() === 'svg' ? 'svg' : tag.toUpperCase(),
    attrs,
    children: [],
    childNodes: [],
    get textContent() { return el.childNodes.map((n) => n.textContent).join(''); },
    getAttribute(n) { return Object.prototype.hasOwnProperty.call(el.attrs, n) ? el.attrs[n] : null; },
  };
  for (const item of items) {
    if (typeof item === 'string') el.childNodes.push({ nodeType: 3, textContent: item });
    else { el.children.push(item); el.childNodes.push(item); }
  }
  return el;
}

function makeMockWindow(entries: ReadonlyArray<readonly [string, string]>) {
  const store = new Map<string, string>(entries);
  return {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
    sessionStorage: {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    },
    matchMedia: () => ({ matches: false }),
  };
}

describe('R32 — Shared Banners, WIB Pause Badge, Safe Supabase URL, A4 Text/Notice, A-36 & AGENTS.md', () => {
  it('A-39: computes formatSpkPausedDaysBadge from WIB calendar dates across midnight', () => {
    expect(formatSpkPausedDaysBadge('2026-12-10T23:00:00+07:00', '2026-12-11T08:00:00+07:00')).toBe('Ditunda (1 hari)');
    expect(formatSpkPausedDaysBadge('2026-12-10T16:59:00Z', '2026-12-10T17:01:00Z')).toBe('Ditunda (1 hari)');
    expect(formatSpkPausedDaysBadge('2026-12-10T01:00:00+07:00', '2026-12-10T23:59:00+07:00')).toBe('Ditunda (0 hari)');
    expect(formatSpkPausedDaysBadge('2026-12-12T08:00:00+07:00', '2026-12-11T08:00:00+07:00')).toBe('Ditunda (0 hari)');
    expect(formatSpkPausedDaysBadge(undefined)).toBeNull();
    expect(formatSpkPausedDaysBadge('bukan-tanggal')).toBeNull();
  });

  it('A-52a: strips punctuation/hyphens in EntityThumbnail & buildMonogramInitials while preserving valid codes', () => {
    expect(buildMonogramInitials('Salur - Navy')).toBe('SN');
    expect(buildMonogramInitials('Sakura — Rose')).toBe('SR');
    expect(buildMonogramInitials('Sage / Olive')).toBe('SO');
    expect(buildMonogramInitials('S-01')).toBe('S0');
    expect(buildMonogramInitials('---')).toBe('AL');
    expect(buildMonogramInitials('MTF-RTWL-001 — Polkadot Klasik')).toBe('PK');

    expect(buildEntityFallbackMonogram('S-', 'Salur - Navy')).toBe('SN');
    expect(buildEntityFallbackMonogram('---', 'Safira Gamis')).toBe('SG');
    expect(buildEntityFallbackMonogram('MDL-01', 'Model Sampel 01')).toBe('01');
    expect(buildEntityFallbackMonogram('MTF-LNAG-002', 'Tenun Natural Kopi')).toBe('LNAG');

    const html = renderToStaticMarkup(
      React.createElement(EntityThumbnail, {
        src: '',
        alt: 'Salur - Navy',
        fallbackCode: 'S-',
        secondaryItems: [
          { alt: 'Salur - Navy' },
          { alt: 'S-', fallbackCode: 'MTF-PL-01' },
        ],
      }),
    );
    expect(html).toContain('>SN</span>');
    expect(html).toContain('>PL</span>');
    expect(html).not.toContain('>S-</span>');
  });

  it('A-52b: rejects malformed Supabase URLs without throwing and leaves supabaseClient unconfigured', async () => {
    for (const bad of ['', '   ', undefined, null, 'not-a-url', 'ftp://example.com', 'javascript:alert(1)', 'https://']) {
      expect(isValidHttpUrl(bad), String(bad)).toBe(false);
    }
    for (const good of ['https://abcxyz.supabase.co', 'http://127.0.0.1:54321', ' https://demo.example.id/path ']) {
      expect(isValidHttpUrl(good), good).toBe(true);
    }

    vi.stubEnv('MODE', 'production');
    vi.stubEnv('VITE_SUPABASE_URL', 'not-a-valid-supabase-url');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb-real-looking-anon-key');
    vi.resetModules();
    try {
      const mod = await import('../../services/supabaseClient');
      expect(mod.isSupabaseConfigured).toBe(false);
      expect(mod.supabase).toBeNull();
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

  it('R30 note 2: redacts reason suffixes on IDR-only and Rp.-variant audit summaries', () => {
    const idrSamples = [
      'Biaya IDR 150.000 — diskon rahasia supplier',
      'Biaya idr 150.000 | Alasan: nota khusus',
      'Biaya Rp.  150.000 — margin tambahan',
      'Biaya IDR 150.000 (alasan: harga beli naik)',
    ];
    for (const sample of idrSamples) {
      const redacted = redactFinancialAuditSummary(sample, false);
      expect(redacted).toContain('[Nominal Disembunyikan]');
      expect(redacted).not.toMatch(/150|diskon rahasia|nota khusus|margin tambahan|harga beli naik|IDR|Rp\./i);
      expect(redactFinancialAuditSummary(sample, true)).toBe(sample);
    }
    expect(redactFinancialAuditSummary('Reject roll • Nilai dikeluarkan dari buku: IDR 2.280.000', false)).not.toMatch(/2\.280|IDR/i);
    expect(redactFinancialAuditSummary('Dikoreksi idr 15.000/yd -> IDR 20.000/yd (naik)', false)).toContain('Harga faktur diperbarui Finance');
    expect(redactFinancialAuditSummary('Scan out roll ALR-R-001 — rak utama', false)).toBe('Scan out roll ALR-R-001 — rak utama');
  });

  it('R31 note 2: cleanVisibleText omits bogus spaces inside parentheses while separating sibling chunks', () => {
    expect(cleanVisibleText(mkEl('div', {}, ['(', mkEl('span', {}, ['01']), ')']) as unknown as Element)).toBe('(01)');
    expect(cleanVisibleText(mkEl('div', {}, ['Polkadot (', mkEl('span', {}, ['Navy']), ')']) as unknown as Element)).toBe('Polkadot (Navy)');
    expect(cleanVisibleText(mkEl('div', {}, [mkEl('span', {}, ['(']), mkEl('span', {}, ['01']), mkEl('span', {}, [')'])]) as unknown as Element)).toBe('(01)');
    expect(cleanVisibleText(mkEl('div', {}, [mkEl('span', {}, ['ALR-R-001']), mkEl('span', {}, ['50 yd'])]) as unknown as Element)).toBe('ALR-R-001 50 yd');
    expect(cleanVisibleText(mkEl('div', {}, [mkEl('span', {}, ['Rp 25.000']), mkEl('span', {}, ['/']), mkEl('span', {}, ['yd'])]) as unknown as Element)).toBe('Rp 25.000/yd');
    expect(cleanVisibleText(mkEl('div', {}, [mkEl('span', {}, ['Total']), mkEl('span', {}, ['-5'])]) as unknown as Element)).toBe('Total -5');
    expect(cleanVisibleText(mkEl('div', {}, ['(', mkEl('span', {}, ['01']), ')', mkEl('span', { class: 'no-print' }, ['HIDE'])]) as unknown as Element)).toBe('(01)');
  });

  it('R31 note 3: getA4SilentPrintNotice keeps exact Safari copy on iOS/iPadOS 13+ and removes Safari on Android/desktop', () => {
    const exactIos = 'Dialog cetak tidak terbuka otomatis. Buka halaman ini di Safari untuk cetak langsung ke printer.';
    expect(getA4SilentPrintNotice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)', 5)).toBe(exactIos);
    expect(getA4SilentPrintNotice('Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X)', 5)).toBe(exactIos);
    expect(getA4SilentPrintNotice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5)).toBe(exactIos);
    for (const msg of [
      getA4SilentPrintNotice('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0.0.0 Mobile Safari/537.36', 5),
      getA4SilentPrintNotice('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) Safari/605.1.15', 0),
      getA4SilentPrintNotice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0', 0),
    ]) {
      expect(msg).not.toContain('Safari');
      expect(msg).toContain('Cetak dari menu browser');
    }
  });

  it('A-34: renders plain Indonesian audit action labels in AuditSyncAlertBanner and Data Demo Diatur Ulang in CloudLedgerAlertBanner', () => {
    expect(formatAuditActionLabel('QC_INSPECTION')).toBe('Pemeriksaan QC Akhir');
    expect(formatAuditActionLabel('FABRIC_GRN')).toBe('Terima Roll Kain');
    expect(formatAuditActionLabel('GRN_FABRIC_ROLLS')).toBe('Terima Roll Kain');
    expect(formatAuditActionLabel('FG_SCAN_IN')).toBe('Scan Masuk Barang Jadi');
    expect(formatAuditActionLabel('ADD_FABRIC_TYPE')).toBe('Tambah Jenis Bahan');
    expect(formatAuditActionLabel('CUSTOM_FLOOR_CHECK')).toBe('Custom Floor Check');
    expect(formatAuditActionLabel('')).toBe('Aktivitas Pabrik');

    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const queue: AuditSyncQueueItem[] = [
      { entry: { id: 'q1', actorName: 'Sinta', actorRole: 'admin_produksi', actionCode: 'QC_INSPECTION', entityType: 'qc', entityId: '1', summary: 'Cek QC selesai', createdAt: '2026-12-19T08:00:00+07:00' }, status: 'failed', errorMessage: 'Timeout', attempts: 1, updatedAt: '2026-12-19T08:00:00+07:00' },
      { entry: { id: 'q2', actorName: 'Dedi', actorRole: 'admin_gudang', actionCode: 'FABRIC_GRN', entityType: 'roll', entityId: '2', summary: 'Terima kain', createdAt: '2026-12-19T08:01:00+07:00' }, status: 'failed', errorMessage: 'Timeout', attempts: 1, updatedAt: '2026-12-19T08:01:00+07:00' },
      { entry: { id: 'q3', actorName: 'Dedi', actorRole: 'admin_gudang', actionCode: 'FG_SCAN_IN', entityType: 'fg', entityId: '3', summary: 'Masuk FG', createdAt: '2026-12-19T08:02:00+07:00' }, status: 'failed', errorMessage: 'Timeout', attempts: 1, updatedAt: '2026-12-19T08:02:00+07:00' },
      { entry: { id: 'q4', actorName: 'Amin', actorRole: 'koordinator_produksi', actionCode: 'CUSTOM_FLOOR_CHECK', entityType: 'spk', entityId: '4', summary: 'Cek lantai', createdAt: '2026-12-19T08:03:00+07:00' }, status: 'failed', errorMessage: 'Timeout', attempts: 1, updatedAt: '2026-12-19T08:03:00+07:00' },
    ];
    const origWin = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: makeMockWindow([
        [STORAGE_KEY, JSON.stringify(seed)],
        [SESSION_USER_KEY, owner.id],
        [AUDIT_SYNC_QUEUE_STORAGE_KEY, JSON.stringify(queue)],
      ]),
    });
    try {
      const bannerHtml = renderToStaticMarkup(
        React.createElement(AloraStoreProvider, {
          demoLedgerTransport: null,
          auditRpcTransport: async () => ({ data: null, error: { message: 'Timeout' } }),
          children: React.createElement(AuditSyncAlertBanner),
        }),
      );
      const visibleText = bannerHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      expect(visibleText).toContain('Pemeriksaan QC Akhir');
      expect(visibleText).toContain('Terima Roll Kain');
      expect(visibleText).toContain('Scan Masuk Barang Jadi');
      expect(visibleText).toContain('Custom Floor Check');
      expect(visibleText).not.toMatch(/\b[A-Z]{2,}_[A-Z0-9_]+\b/);
    } finally {
      if (origWin === undefined) delete (globalThis as { window?: unknown }).window;
      else Object.defineProperty(globalThis, 'window', { configurable: true, value: origWin });
    }

    const cloudHtml = renderToStaticMarkup(
      React.createElement(CloudLedgerAlertBannerView, {
        cloudStatus: 'conflict',
        cloudNotice: { kind: 'reset_epoch_changed', title: 'Data Diperbarui', message: 'Muat ulang data terbaru.' },
        currentUser: owner,
        onReload: () => undefined,
      }),
    );
    expect(cloudHtml).toContain('Data Demo Diatur Ulang');
    expect(cloudHtml).not.toContain('Dataset Direset');
  });

  it('Mobile sweep: shared/warehouse paired buttons use 2-col grid and pill strips use horizontal slider', () => {
    const noop = () => undefined;
    const previewHtml = renderToStaticMarkup(
      React.createElement(SwatchPreviewModal, {
        open: true,
        title: 'Polkadot Navy',
        action: { label: 'Buka Detail', onClick: noop },
        onClose: noop,
      }),
    );
    expect(previewHtml).toContain('grid w-full grid-cols-2 gap-1.5');

    const rich = createRichDemoAloraState();
    const gudang = rich.users.find((u) => u.role === 'admin_gudang')!;
    const trf: WarehouseTransferRecord = {
      id: 'w-r32-1',
      sjNumber: 'SJ-TRF-261219-001',
      fromWarehouseId: DEFAULT_WAREHOUSE_ID,
      toWarehouseId: SECONDARY_WAREHOUSE_ID,
      assetKind: 'fabric_roll',
      mode: 'two_step',
      status: 'in_transit',
      items: [{ kind: 'fabric_roll', refId: 'r1', code: 'ALR-R-000101', label: 'Motif A', qty: 50, unit: 'Yd' }],
      createdBy: gudang.fullName,
      createdAt: '2026-12-19T08:00:00+07:00',
    };
    const ds = {
      ...rich,
      companySettings: { ...rich.companySettings, enableMultiWarehouse: true },
      warehouseTransfers: [trf],
    };
    const origWin = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: makeMockWindow([
        [STORAGE_KEY, JSON.stringify(ds)],
        [SESSION_USER_KEY, gudang.id],
      ]),
    });
    try {
      const barHtml = renderToStaticMarkup(
        React.createElement(AloraStoreProvider, {
          demoLedgerTransport: null,
          auditRpcTransport: null,
          children: React.createElement(WarehouseSiteFilterBar, {
            assetKind: 'fabric_roll',
            selectedWarehouseId: 'ALL',
            onSelectWarehouse: noop,
            canWrite: true,
            onOpenTransfer: noop,
            onPrintTransfer: noop,
          }),
        }),
      );
      expect(barHtml).toContain('aria-label="Daftar lokasi gudang"');
      expect(barHtml).toContain('grid w-full grid-cols-2 gap-1.5');
      expect(barHtml).toContain('alora-odd-last-full');

      const histHtml = renderToStaticMarkup(
        React.createElement(AloraStoreProvider, {
          demoLedgerTransport: null,
          auditRpcTransport: null,
          children: React.createElement(WarehouseTransferHistoryDrawer, {
            open: true,
            assetKind: 'fabric_roll',
            selectedWarehouseId: 'ALL',
            onClose: noop,
            onPrintTransfer: noop,
          }),
        }),
      );
      expect(histHtml).toContain('aria-label="Status dan label SJ-TRF-261219-001"');
      expect(histHtml).toContain('grid w-full grid-cols-2 gap-1.5');

      const modalHtml = renderToStaticMarkup(
        React.createElement(AloraStoreProvider, {
          demoLedgerTransport: null,
          auditRpcTransport: null,
          children: React.createElement(WarehouseTransferModal, {
            open: true,
            assetKind: 'fabric_roll',
            onClose: noop,
          }),
        }),
      );
      expect(modalHtml).toContain('grid w-full grid-cols-2 gap-1.5');
    } finally {
      if (origWin === undefined) delete (globalThis as { window?: unknown }).window;
      else Object.defineProperty(globalThis, 'window', { configurable: true, value: origWin });
    }
  });

  it('A-36 & /learn: .gitignore ignores *.tsbuildinfo and AGENTS.md contains the 3 ratified rules verbatim', async () => {
    const [fs, path, url] = await Promise.all([
      importNode<NodeFs>('node:fs'),
      importNode<NodePath>('node:path'),
      importNode<NodeUrl>('node:url'),
    ]);
    const repoRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');
    const gitignore = fs.readFileSync(path.join(repoRoot, '.gitignore'), 'utf8');
    expect(gitignore.split(/\r?\n/)).toContain('*.tsbuildinfo');

    const agents = fs.readFileSync(path.join(repoRoot, 'AGENTS.md'), 'utf8');
    const expectedRules = [
      '- **Larangan Teks Terpotong Polos (`truncate` / `line-clamp-`):** Dilarang memakai kelas Tailwind `truncate` atau `line-clamp-*` secara langsung pada label/teks terlihat di `src/features/` dan `src/components/`. Label 1 baris (tombol, dropdown `AloraSelect`, judul/subjudul kartu, nama penjahit/model/motif, kode, lokasi rak) wajib memakai `OverflowMarqueeText` (hanya bergerak bila `scrollWidth > clientWidth`, rata tengah saat muat, jeda saat hover/fokus, dan hormati `prefers-reduced-motion`). Catatan/deskripsi multi-baris wajib turun baris penuh (*wrap*) tanpa elipsis `...`. Dijaga otomatis oleh tes regresi Vitest.',
      '- **Definisi `All Size` (Eksklusif — Bukan `MIX`):** `ALL` / `All Size` berarti **satu ukuran standar (*One Size Fits All*)**, bukan campur/acak `S–XL`. Satu `SpkMotifItem` wajib memilih salah satu secara eksklusif (`Seri S–XL` atau `All Size — 1 Ukuran`). Tampilkan label `All Size` (bukan `Size ALL` dan jangan pernah jatuh ke `MIX`) dari Cutting, Bagi Garapan, Oper, QC, Steam (default otomatis `ALL`, sembunyikan `MIX`), hingga Stiker QR dan Gudang Jadi. `MIX (Campur)` khusus untuk karung batch gabungan beberapa ukuran `S–XL`.',
      '- **Stiker QR Thermal Nol Potong (Layar & PDF Bagikan):** Kertas tidak bisa bergerak/marquee. Semua stiker thermal (`40×30`, `50×30`, `60×40`, `100×50 mm`) — baik pratinjau/cetak browser (`ThermalLabelModal.tsx`) maupun PDF Bagikan iOS (`thermalPdfShare.ts`) — wajib bebas `...` dengan pembungkusan multi-baris + pengecilan huruf otomatis bertingkat. Semua builder produk jadi (batch `ALR-B`, satuan `ALR-U`, Steam/QC, Grade B) dan roll kain (`ALR-R`) wajib menyertakan model, motif, dan warna (`colorVariant`) secara utuh, serta pratinjau mobile berskala pas layar tanpa memotong tepi kartu.',
    ];
    for (const rule of expectedRules) {
      expect(agents).toContain(rule);
    }
  });
});
