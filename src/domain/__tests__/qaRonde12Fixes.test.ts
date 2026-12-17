import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FeedbackBanner } from '../../components/shared/FeedbackBanner';
import { createInitialAloraState } from '../../data/seedIndex';
import { SpkMotifRowsEditor } from '../../features/spk-koordinator/SpkMotifRowsEditor';
import { applyAddFabricType } from '../../store/fabricActions';
import { applyCreateMultiMotifSpk } from '../../store/spkAndSewingActions';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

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

async function resolveProjectPaths(): Promise<{
  fs: NodeFsModule;
  path: NodePathModule;
  srcRoot: string;
  repoRoot: string;
}> {
  const [fs, path, url] = await Promise.all([
    importNodeBuiltin<NodeFsModule>('node:fs'),
    importNodeBuiltin<NodePathModule>('node:path'),
    importNodeBuiltin<NodeUrlModule>('node:url'),
  ]);
  const here = path.dirname(url.fileURLToPath(import.meta.url));
  const srcRoot = path.resolve(here, '../..');
  const repoRoot = path.resolve(srcRoot, '..');
  return { fs, path, srcRoot, repoRoot };
}

function collectSrcFiles(fs: NodeFsModule, path: NodePathModule, dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectSrcFiles(fs, path, full));
    } else if (entry.isFile() && /\.(ts|tsx|css)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function contrastRatio(hexA: string, hexB: string): number {
  const lum = (hex: string): number => {
    const clean = hex.trim().replace(/^#/, '');
    const lin = (c: number): number =>
      c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    const r = lin(Number.parseInt(clean.slice(0, 2), 16) / 255);
    const g = lin(Number.parseInt(clean.slice(2, 4), 16) / 255);
    const b = lin(Number.parseInt(clean.slice(4, 6), 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = lum(hexA);
  const l2 = lum(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe('QA Round 12 Fixes — Complete 5-Item Regression Suite', () => {
  it('Item 1: clarifies SPK over-stock inline & dialog soft warning while keeping over-stock SPK creation non-blocking', async () => {
    const seed = createInitialAloraState();
    const motif = seed.fabricMotifs[0];
    const html = renderToStaticMarkup(
      React.createElement(SpkMotifRowsEditor, {
        motifRows: [{ rowKey: 'r-1', motifId: motif.id, targetRolls: 3 }],
        activeMotifs: seed.fabricMotifs,
        motifStockStats: new Map([
          [motif.id, { inStockRolls: 2, inStockYards: 180, pendingRolls: 0, fabricName: 'Rayon Twill' }],
        ]),
        totalTargetRolls: 3,
        onAddRow: () => undefined,
        onChangeMotif: () => undefined,
        onChangeTargetRolls: () => undefined,
        onRemoveRow: () => undefined,
      })
    );
    expect(html).toContain('SPK tetap dapat diterbitkan sebagai rencana');
    expect(html).toContain('kontrol stok berlaku saat scan-out rak');

    const { fs, path, srcRoot } = await resolveProjectPaths();
    const formSrc = fs.readFileSync(
      path.join(srcRoot, 'features/spk-koordinator/CreateSpkFormCard.tsx'),
      'utf8'
    );
    expect(formSrc).toContain('SPK tetap dapat diterbitkan sebagai rencana; kontrol stok berlaku saat scan-out rak.');

    const koordinator = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const inStockCount = seed.fabricRolls.filter(
      (r) => r.motifId === motif.id && r.status === 'in_stock'
    ).length;
    const spkRes = applyCreateMultiMotifSpk(seed, koordinator, {
      modelId: seed.models[0].id,
      titikKancing: 5,
      motifs: [{ motifId: motif.id, targetRolls: inStockCount + 3 }],
    });
    expect(spkRes.ok).toBe(true);
    expect(spkRes.data?.spk.status).toBe('planned');

    const baseVal = calculateFactoryValuation({
      models: seed.models,
      motifs: seed.fabricMotifs,
      rolls: seed.fabricRolls,
      spks: seed.spks,
      spkMotifs: seed.spkMotifs,
      qcInspections: seed.qcInspections,
      fgBatches: seed.fgBatches,
      outboundLogs: seed.outboundLogs,
      customerReturns: seed.customerReturns,
      inventoryItems: seed.inventoryItems,
      inventoryTransactions: seed.inventoryTransactions,
      pieceRateLedger: seed.pieceRateLedger,
      wasteLogs: seed.wasteLogs,
    });
    const buckets = getReconciledAssetDisplayBuckets(baseVal);
    const totalCutUnits = baseVal.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0);
    expect(buckets.totalFactoryAssetRp).toBe(18_074_200);
    expect(totalCutUnits).toBe(150);
    expect(Math.abs(baseVal.conservationDriftExactRp)).toBe(0);
  });

  it('Item 2: enforces "jenis bahan" in applyAddFabricType and confirms 0 legacy term matches across src/', async () => {
    const seed = createInitialAloraState();
    expect(applyAddFabricType(seed, '', '').message).toBe('Kode dan nama jenis bahan wajib diisi.');
    expect(applyAddFabricType(seed, '', 'Rayon').message).toBe('Kode jenis bahan wajib diisi.');
    expect(applyAddFabricType(seed, 'RYN9', '').message).toBe('Nama jenis bahan wajib diisi.');

    const { fs, path, srcRoot } = await resolveProjectPaths();
    const legacyTermRegex = new RegExp('jenis' + '[ _-]?' + 'kain', 'i');
    const matches: string[] = [];
    for (const file of collectSrcFiles(fs, path, srcRoot)) {
      if (legacyTermRegex.test(fs.readFileSync(file, 'utf8'))) {
        matches.push(path.relative(srcRoot, file));
      }
    }
    expect(matches).toEqual([]);
  });

  it('Item 3: locks Warm Stone & Muted Navy neutral/planned tokens with WCAG AA contrast and 0 raw slate hexes', async () => {
    const { fs, path, srcRoot } = await resolveProjectPaths();
    const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');
    expect(css).toContain('--color-alora-neutral-bg: #E5E0D5;');
    expect(css).toContain('--color-alora-neutral-border: #928A7A;');
    expect(css).toContain('--color-alora-neutral-ink: #14171A;');
    expect(css).toContain('--color-alora-planned: #526071;');

    expect(contrastRatio('#14171A', '#E5E0D5')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#526071', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#526071', '#EAE6DD')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#928A7A', '#FFFFFF')).toBeGreaterThanOrEqual(3.0);

    const rawSlateRegex = new RegExp('#(' + ['64748B', '94A3B8', 'E2E8F0'].join('|') + ')', 'i');
    const violations: string[] = [];
    for (const file of collectSrcFiles(fs, path, srcRoot)) {
      if (rawSlateRegex.test(fs.readFileSync(file, 'utf8'))) {
        violations.push(path.relative(srcRoot, file));
      }
    }
    expect(violations).toEqual([]);
  });

  it('Item 4: converges all module MetricCard usages with Lucide icons, neutral accents, preserved F-G14 strips & SKILL.md 3-tier rule', async () => {
    const { fs, path, srcRoot, repoRoot } = await resolveProjectPaths();
    const featuresDir = path.join(srcRoot, 'features');
    const missingIcon: string[] = [];
    const slateAccent: string[] = [];
    let totalMetricCards = 0;

    for (const file of collectSrcFiles(fs, path, featuresDir)) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(srcRoot, file);
      const tags = content.match(/<MetricCard[\s\S]*?\/>/g) ?? [];
      for (const tag of tags) {
        totalMetricCards += 1;
        if (!tag.includes('icon={')) missingIcon.push(rel);
        if (/['"]slate['"]/.test(tag)) slateAccent.push(rel);
      }
    }
    expect(totalMetricCards).toBeGreaterThanOrEqual(39);
    expect(missingIcon).toEqual([]);
    expect(slateAccent).toEqual([]);

    const spkMobileCard = fs.readFileSync(path.join(srcRoot, 'features/spk-koordinator/SpkMonitoringMobileCard.tsx'), 'utf8');
    const dashPipe = fs.readFileSync(path.join(srcRoot, 'features/dashboard/SpkPipelineAndAuditPanel.tsx'), 'utf8');
    expect(spkMobileCard).toContain('grid-cols-4 divide-x divide-alora-border');
    expect(dashPipe).toContain('grid-cols-4 divide-x divide-alora-border');

    const skillMd = fs.readFileSync(path.join(repoRoot, '.agents/skills/alora-ui-craft/SKILL.md'), 'utf8');
    expect(skillMd).toContain('--color-alora-neutral-bg: #E5E0D5');
    expect(skillMd).toContain('--color-alora-planned: #526071');
    expect(skillMd).toContain('3-Tier Summary Stat Card Rule');
    expect(skillMd).toContain('Tier 1');
    expect(skillMd).toContain('Tier 2');
    expect(skillMd).toContain('Tier 3');
  });

  it('Item 5: positions FeedbackBanner toast at bottom-center clear of TopNavHeader and DevFloatingPanel', async () => {
    const html = renderToStaticMarkup(
      React.createElement(FeedbackBanner, {
        feedback: { ok: true, text: 'SPK berhasil diterbitkan.' },
        onDismiss: () => undefined,
      })
    );
    expect(html).toContain('bottom-[4.25rem]');
    expect(html).toContain('md:bottom-5');
    expect(html).toContain('left-1/2');
    expect(html).toContain('-translate-x-1/2');
    expect(html).not.toContain('top-4');

    const { fs, path, srcRoot } = await resolveProjectPaths();
    const bannerSrc = fs.readFileSync(path.join(srcRoot, 'components/shared/FeedbackBanner.tsx'), 'utf8');
    expect(bannerSrc).not.toContain('top-4');
  });
});
