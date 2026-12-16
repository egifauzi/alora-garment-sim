import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createBlankAloraState, createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP,
} from '../../data/seedIndex';
import { DashboardPage } from '../../features/dashboard/DashboardPage';
import { MinStockAlertPanel } from '../../features/dashboard/MinStockAlertPanel';
import { SpkPipelineAndAuditPanel } from '../../features/dashboard/SpkPipelineAndAuditPanel';
import { computeMinStockAlerts } from '../../store/inventoryActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { AuditLogEntry, ProductionSpk, QcInspection } from '../../types';
import { formatDateTimeSecondsWib, formatRp, formatSpkPausedDaysBadge } from '../../utils/formatters';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

interface NodeDirEntry {
  name: string;
  isFile(): boolean;
}
interface NodeFsModule {
  readdirSync(dir: string, options: { withFileTypes: true }): NodeDirEntry[];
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

async function resolveDashboardDir(): Promise<{
  fs: NodeFsModule;
  path: NodePathModule;
  dashboardDir: string;
}> {
  const [fs, path, url] = await Promise.all([
    importNodeBuiltin<NodeFsModule>('node:fs'),
    importNodeBuiltin<NodePathModule>('node:path'),
    importNodeBuiltin<NodeUrlModule>('node:url'),
  ]);
  const here = path.dirname(url.fileURLToPath(import.meta.url));
  const dashboardDir = path.resolve(here, '../../features/dashboard');
  return { fs, path, dashboardDir };
}

function renderDashboardWithDataset(
  dataset: AloraDataset,
  preset: 'ringkas' | 'kaya' = 'ringkas'
): string {
  const owner = dataset.users.find((u) => u.role === 'owner')!;
  const store = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', owner.id],
    ['alora_garment_preset_v1', preset],
  ]);
  const fakeStorage = {
    get length() {
      return store.size;
    },
    key: (idx: number) => Array.from(store.keys())[idx] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(
    React.createElement(AloraStoreProvider, null, React.createElement(DashboardPage))
  );
}

describe('Package 4 — Dashboard Zero-Overflow Tables, Paused SPK Badge & HH:MM:SS Activity Log', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('(9a) sweeps ALL dashboard files: zero overflow-x-auto, zero min-w-[...], <= 400 lines, full-width SPK stack', async () => {
    const { fs, path, dashboardDir } = await resolveDashboardDir();
    const files = fs
      .readdirSync(dashboardDir, { withFileTypes: true })
      .filter((e) => e.isFile() && /\.(ts|tsx)$/.test(e.name))
      .map((e) => e.name)
      .sort();

    expect(files.length).toBeGreaterThanOrEqual(7);

    for (const fileName of files) {
      const content = fs.readFileSync(path.join(dashboardDir, fileName), 'utf8');
      const lineCount = content.split('\n').length;
      expect(lineCount, `${fileName} must stay <= 400 lines`).toBeLessThanOrEqual(400);
      expect(content, `${fileName} must have zero overflow-x-auto`).not.toContain('overflow-x-auto');
      expect(content, `${fileName} must have zero min-w-[...]`).not.toMatch(/min-w-\[[^\]]+\]/);
      expect(content, `${fileName} must have zero text-[...px]`).not.toMatch(/text-\[[^\]]*px\]/);
      expect(content, `${fileName} must have zero font-extrabold`).not.toMatch(/\bfont-extrabold\b/);
    }

    const spkPanelSrc = fs.readFileSync(path.join(dashboardDir, 'SpkPipelineAndAuditPanel.tsx'), 'utf8');
    expect(spkPanelSrc).not.toContain('xl:col-span-7');
    expect(spkPanelSrc).not.toContain('xl:col-span-5');
    expect(spkPanelSrc).not.toContain('min-w-[720px]');
    expect(spkPanelSrc).toContain('space-y-6');
    expect(spkPanelSrc).toContain('lg:hidden');
    expect(spkPanelSrc).toContain('lg:block');
    const spkCols = [...spkPanelSrc.matchAll(/<col className="w-\[(\d+)%\]" \/>/g)].map((m) =>
      Number(m[1])
    );
    expect(spkCols).toEqual([22, 10, 8, 8, 11, 9, 11, 21]);
    expect(spkCols.reduce((a, b) => a + b, 0)).toBe(100);

    const minStockSrc = fs.readFileSync(path.join(dashboardDir, 'MinStockAlertPanel.tsx'), 'utf8');
    expect(minStockSrc).not.toContain('overflow-x-auto');
    expect(minStockSrc).toContain('flex-wrap');
    expect(minStockSrc).toContain('table-fixed');
    expect(minStockSrc).toContain('lg:hidden');
    expect(minStockSrc).toContain('hidden lg:block');
    const minStockCols = [...minStockSrc.matchAll(/<col className="w-\[(\d+)%\]" \/>/g)].map((m) =>
      Number(m[1])
    );
    expect(minStockCols).toEqual([13, 13, 29, 11, 11, 10, 13]);
    expect(minStockCols.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('(9b) renders Sebagian Gudang, Proses Cutting, Ditunda (Kain Cacat), Ditunda (N hari) & pauseReason on mobile + desktop', () => {
    const kaya = createRichDemoAloraState();
    const pausedIso = new Date(Date.now() - 3 * 86_400_000 - 3_600_000).toISOString();
    const expectedPausedBadge = formatSpkPausedDaysBadge(pausedIso)!;
    expect(expectedPausedBadge).toBe('Ditunda (3 hari)');

    const pausedSpk: ProductionSpk = {
      ...kaya.spks[0],
      id: 'spk-paused-test',
      spkCode: 'SPK-2612-PAUSE',
      status: 'ditunda_kain_cacat',
      pausedAt: pausedIso,
      pauseReason: 'Menunggu kain pengganti dari supplier motif floral',
    };

    const html = renderToStaticMarkup(
      React.createElement(SpkPipelineAndAuditPanel, {
        spks: [...kaya.spks, pausedSpk],
        spkMotifs: kaya.spkMotifs,
        models: kaya.models,
        fabricMotifs: kaya.fabricMotifs,
        fabricRolls: kaya.fabricRolls,
        sewingAssignments: kaya.sewingAssignments,
        buttoningAssignments: kaya.buttoningAssignments,
        qcInspections: kaya.qcInspections,
        fgBatches: kaya.fgBatches,
        outboundLogs: kaya.outboundLogs,
        auditLogs: kaya.auditLogs,
      })
    );

    expect(html).not.toContain('overflow-x-auto');
    expect(html).not.toContain('min-w-[720px]');

    const desktopSplit = html.indexOf('hidden bg-alora-stone/85 p-4 lg:block');
    expect(desktopSplit).toBeGreaterThan(0);
    const mobileHtml = html.slice(0, desktopSplit);
    const desktopHtml = html.slice(desktopSplit);

    for (const chunk of [mobileHtml, desktopHtml]) {
      expect(chunk).toContain('Sebagian Gudang');
      expect(chunk).toContain('Proses Cutting');
      expect(chunk).toContain('Ditunda (Kain Cacat)');
      expect(chunk).toContain('Ditunda (3 hari)');
      expect(chunk).toContain('Menunggu kain pengganti dari supplier motif floral');
    }

    const alerts = computeMinStockAlerts(kaya);
    const minStockHtml = renderToStaticMarkup(
      React.createElement(MinStockAlertPanel, {
        alerts,
        allowedTabs: ['dashboard', 'gudang_kain', 'aksesoris_sparepart'],
        onNavigateTab: () => undefined,
      })
    );
    expect(minStockHtml).not.toContain('overflow-x-auto');
    expect(minStockHtml).toContain('table-fixed');
    expect(minStockHtml).toContain('hidden lg:block');
  });

  it('(9c) keeps DashboardPage activeSpkCount, unitBalanced (with Reject pcs) & roll sublabels accurate', () => {
    const seed = createInitialAloraState();
    const pausedIso = new Date(Date.now() - 2 * 86_400_000).toISOString();
    const firstMotif = seed.spkMotifs[0];
    const firstSewing = seed.sewingAssignments.find((sa) => sa.spkMotifId === firstMotif.id)!;

    const rejectQc: QcInspection = {
      id: 'qc-reject-test',
      spkId: firstMotif.spkId,
      spkMotifId: firstMotif.id,
      sewingAssignmentId: firstSewing.id,
      passedGradeAPcs: 0,
      reworkSeamPcs: 0,
      reworkPanelPcs: 0,
      permakMetersUsed: 0,
      gradeBKainPcs: 0,
      gradeBJahitPcs: 0,
      rejectTailorPcs: 2,
      rejectReasonNote: 'Jahitan robek permanen',
      inspectedAt: '2026-12-07T02:15:30.000Z',
    };

    const mutated: AloraDataset = {
      ...seed,
      spks: [
        ...seed.spks,
        {
          ...seed.spks[0],
          id: 'spk-paused-dash',
          spkCode: 'SPK-2612-TND',
          status: 'ditunda_kain_cacat',
          pausedAt: pausedIso,
          pauseReason: 'Roll motif utama cacat',
        },
      ],
      qcInspections: [...seed.qcInspections, rejectQc],
      fabricRolls: [
        ...seed.fabricRolls,
        { ...seed.fabricRolls[0], id: 'r-wait-rack', qrCode: 'ALR-901', status: 'menunggu_kembali_rak' },
        { ...seed.fabricRolls[0], id: 'r-held-gelar', qrCode: 'ALR-902', status: 'ditahan_meja_gelar' },
      ],
    };

    const html = renderDashboardWithDataset(mutated, 'ringkas');
    expect(html).not.toContain('Hitungan Potong Cocok');
    expect(html).not.toContain('Selisih Hitungan Potong');
    expect(html).toContain('3 SPK');
    expect(html).toContain('tunggu rak');
    expect(html).toContain('ditahan gelar');
    expect(html).toContain('Ditunda (Kain Cacat)');
  });

  it('(11) renders Aktivitas Terbaru Pabrik timestamps with full date + HH:MM:SS WIB', () => {
    expect(formatDateTimeSecondsWib('2026-12-07T01:30:45.000Z')).toBe('07 Des 2026, 08:30:45 WIB');
    expect(formatDateTimeSecondsWib('2026-12-06T17:05:09.000Z')).toBe('07 Des 2026, 00:05:09 WIB');

    const seed = createInitialAloraState();
    const customLogs: AuditLogEntry[] = [
      {
        id: 'log-sec-1',
        actorName: 'Hendra Wijaya',
        actorRole: 'koordinator_produksi',
        actionCode: 'CREATE_SPK',
        entityType: 'production_spk',
        entityId: 'spk-009',
        summary: 'Menerbitkan SPK-2612-009 dengan 2 motif.',
        createdAt: '2026-12-07T01:30:45.000Z',
      },
      {
        id: 'log-sec-2',
        actorName: 'Dedi Kurniawan',
        actorRole: 'admin_gudang',
        actionCode: 'SCAN_IN_ROLL',
        entityType: 'fabric_roll',
        entityId: 'roll-099',
        summary: 'Konfirmasi scan masuk roll ALR-099 di rak A1.',
        createdAt: '2026-12-07T06:42:19.000Z',
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(SpkPipelineAndAuditPanel, {
        spks: seed.spks,
        spkMotifs: seed.spkMotifs,
        models: seed.models,
        fabricMotifs: seed.fabricMotifs,
        fabricRolls: seed.fabricRolls,
        sewingAssignments: seed.sewingAssignments,
        buttoningAssignments: seed.buttoningAssignments,
        qcInspections: seed.qcInspections,
        fgBatches: seed.fgBatches,
        outboundLogs: seed.outboundLogs,
        auditLogs: customLogs,
      })
    );

    expect(html).toContain('Aktivitas Terbaru Pabrik');
    expect(html).toContain('grid-cols-1 lg:grid-cols-2');
    expect(html).toContain('07 Des 2026');
    expect(html).toContain('08:30:45 WIB');
    expect(html).toContain('13:42:19 WIB');
    const hhmmssMatches = html.match(/\d{2}:\d{2}:\d{2}\s+WIB/g) ?? [];
    expect(hhmmssMatches).toHaveLength(2);
  });

  it('(12) preserves both Dataset Ringkas and Dataset Demo Kaya Zero-Leak baselines 100% intact', () => {
    const ringkas = createInitialAloraState();
    const ringkasReport = calculateFactoryValuation({
      models: ringkas.models,
      motifs: ringkas.fabricMotifs,
      rolls: ringkas.fabricRolls,
      spks: ringkas.spks,
      spkMotifs: ringkas.spkMotifs,
      qcInspections: ringkas.qcInspections,
      fgBatches: ringkas.fgBatches,
      outboundLogs: ringkas.outboundLogs,
      customerReturns: ringkas.customerReturns,
      inventoryItems: ringkas.inventoryItems,
      inventoryTransactions: ringkas.inventoryTransactions,
      pieceRateLedger: ringkas.pieceRateLedger,
      wasteLogs: ringkas.wasteLogs,
    });
    const ringkasBuckets = getReconciledAssetDisplayBuckets(ringkasReport);
    expect(ringkasBuckets.totalFactoryAssetRp).toBe(18_074_200);
    expect(ringkasReport.conservationDriftExactRp).toBe(0);

    const ringkasHtml = renderDashboardWithDataset(ringkas, 'ringkas');
    expect(ringkasHtml).not.toContain('Hitungan Potong Cocok');
    expect(ringkasHtml).not.toContain('Selisih Hitungan Potong');
    expect(ringkasHtml).toContain(formatRp(18_074_200, ringkas.users[0]));
    expect(ringkasHtml).not.toContain('overflow-x-auto');
    expect(ringkasHtml).toMatch(/\d{2}:\d{2}:\d{2}\s+WIB/);

    const kaya = createRichDemoAloraState();
    const kayaReport = calculateFactoryValuation({
      models: kaya.models,
      motifs: kaya.fabricMotifs,
      rolls: kaya.fabricRolls,
      spks: kaya.spks,
      spkMotifs: kaya.spkMotifs,
      qcInspections: kaya.qcInspections,
      fgBatches: kaya.fgBatches,
      outboundLogs: kaya.outboundLogs,
      customerReturns: kaya.customerReturns,
      inventoryItems: kaya.inventoryItems,
      inventoryTransactions: kaya.inventoryTransactions,
      pieceRateLedger: kaya.pieceRateLedger,
      wasteLogs: kaya.wasteLogs,
    });
    const kayaBuckets = getReconciledAssetDisplayBuckets(kayaReport);
    expect(kayaBuckets.totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
    expect(kayaReport.conservationDriftExactRp).toBe(0);

    const kayaHtml = renderDashboardWithDataset(kaya, 'kaya');
    expect(kayaHtml).not.toContain('Hitungan Potong Cocok');
    expect(kayaHtml).not.toContain('Selisih Hitungan Potong');
    expect(kayaHtml).toContain('<h1 ');
    expect(kayaHtml).toContain('Rekonsiliasi Nilai Persediaan');
    expect(kayaHtml).not.toContain('Valuasi Real-Time');
    expect(kayaHtml).not.toContain('Alur Unit Seimbang');
    expect(kayaHtml).not.toContain('Bukti Rekonsiliasi Zero-Drift');
    expect(kayaHtml).not.toContain('text-slate-200');
    expect(kayaHtml).not.toContain('text-slate-300');
    expect(kayaHtml).toContain(formatRp(RICH_DEMO_TOTAL_ASSET_RP, kaya.users[0]));
    expect(kayaHtml).toContain('Sebagian Gudang');
    expect(kayaHtml).not.toContain('overflow-x-auto');
    expect(kayaHtml).toMatch(/\d{2}:\d{2}:\d{2}\s+WIB/);

    const blankHtml = renderDashboardWithDataset(createBlankAloraState(), 'ringkas');
    expect(blankHtml).toContain('<h1 ');
    expect(blankHtml).toContain('Belum Ada Data');
    expect(blankHtml).not.toContain('>Lengkap<');
    expect(blankHtml).not.toContain('>Lancar<');
    expect(blankHtml).not.toContain('>Tuntas<');
  });
});
