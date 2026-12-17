import { describe, expect, it } from 'vitest';
import { isDevSafeMode, parseDevSafeModeFlag } from '../../config/runtimeMode';
import {
  createInitialAloraState,
  createRichDemoAloraState,
  RICH_DEMO_TOTAL_ASSET_RP,
} from '../../data/seedIndex';
import { computeFabricAgeDays, getFabricAgingMeta } from '../fabricAgingHelper';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';
import { applyUpsertModelOp } from '../../store/adminAndPayrollHelpers';
import { applyScanOutRollsToSpk } from '../../store/fabricActions';
import { applyRecordQcInspection } from '../../store/qcAndSteamActions';
import { MAX_QC_EVIDENCE_PHOTOS, sanitizeQcEvidencePhotos } from '../../store/rejectDispositionActions';
import {
  applyAssignSewingWork,
  applyCreateMultiMotifSpk,
  applySaveCuttingBreakdown,
} from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import { REJECT_DISPOSITION_LABELS, type FabricRollStatus, type SupplierReturnStatus } from '../../types';
import { FABRIC_STATUS_META } from '../../features/gudang-kain/fabricUiHelpers';
import { formatFabricRollStatus, formatSupplierReturnStatus } from '../../utils/formatters';

interface NodeFs {
  readFileSync(p: string, enc: 'utf8'): string;
  readdirSync(p: string, opts: { withFileTypes: true }): Array<{ name: string; isDirectory(): boolean }>;
}
interface NodePath {
  resolve(...s: string[]): string;
  dirname(p: string): string;
  join(...s: string[]): string;
  relative(a: string, b: string): string;
}
interface NodeUrl {
  fileURLToPath(u: string): string;
}

const importBuiltin = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

function collectTsFiles(fs: NodeFs, path: NodePath, dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsFiles(fs, path, full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function evalValuation(s: AloraDataset) {
  const report = calculateFactoryValuation({
    models: s.models,
    motifs: s.fabricMotifs,
    rolls: s.fabricRolls,
    spks: s.spks,
    spkMotifs: s.spkMotifs,
    qcInspections: s.qcInspections,
    fgBatches: s.fgBatches,
    outboundLogs: s.outboundLogs,
    customerReturns: s.customerReturns,
    inventoryItems: s.inventoryItems,
    inventoryTransactions: s.inventoryTransactions,
    pieceRateLedger: s.pieceRateLedger,
    wasteLogs: s.wasteLogs,
  });
  return { report, buckets: getReconciledAssetDisplayBuckets(report) };
}

describe('R27 — Safe DEV Mode, Umur Kain, Foto Bukti QC, SPK Urgent, Tarif Cutting & Mobile Row Guards', () => {
  it('1. enforces isDevSafeMode & parseDevSafeModeFlag', () => {
    expect(parseDevSafeModeFlag('true')).toBe(true);
    expect(parseDevSafeModeFlag('1')).toBe(true);
    expect(parseDevSafeModeFlag('false')).toBe(false);
    expect(parseDevSafeModeFlag(undefined)).toBe(false);

    expect(isDevSafeMode(true)).toBe(true);
    expect(isDevSafeMode({ devSafeFlag: 'true', isSupabaseAuthMode: false })).toBe(true);
    expect(isDevSafeMode({ devSafeFlag: 'false', isSupabaseAuthMode: true })).toBe(true);
    expect(isDevSafeMode({ devSafeFlag: 'false', isSupabaseAuthMode: false })).toBe(false);
  });

  it('2. computes Umur Kain in Asia/Jakarta (UTC+7) calendar days and highlights only active warehouse rolls', () => {
    // 2026-12-16T20:00:00Z is 2026-12-17 03:00 WIB -> +1 calendar day in UTC+7!
    expect(computeFabricAgeDays('2026-12-16T23:00:00+07:00', '2026-12-16T20:00:00Z')).toBe(1);
    expect(computeFabricAgeDays('2026-11-17T08:00:00+07:00', '2026-12-17T09:00:00+07:00')).toBe(30);

    const fresh = getFabricAgingMeta({ status: 'in_stock', receivedAt: '2026-12-01T08:00:00+07:00' }, '2026-12-17T09:00:00+07:00');
    expect(fresh).toMatchObject({ ageDays: 16, tier: 'normal', tone: 'neutral', isHighlighted: false, shortAgeLabel: 'Umur: 16 hari' });

    const warning = getFabricAgingMeta({ status: 'in_stock', receivedAt: '2026-11-10T08:00:00+07:00' }, '2026-12-17T09:00:00+07:00');
    expect(warning).toMatchObject({ ageDays: 37, tier: 'warning', tone: 'warning', isHighlighted: true, statusLabel: 'Mulai Lama' });

    const stale = getFabricAgingMeta({ status: 'pending_scan_in', receivedAt: '2026-10-01T08:00:00+07:00' }, '2026-12-17T09:00:00+07:00');
    expect(stale).toMatchObject({ ageDays: 77, tier: 'stale', tone: 'danger', isHighlighted: true, statusLabel: 'Stok Lama' });

    for (const inactiveStatus of ['consumed_in_spk', 'karantina_retur', 'dikirim_ke_supplier', 'selesai_retur'] as const) {
      const inactive = getFabricAgingMeta({ status: inactiveStatus, receivedAt: '2026-09-01T08:00:00+07:00' }, '2026-12-17T09:00:00+07:00');
      expect(inactive.isHighlighted).toBe(false);
      expect(inactive.tone).toBe('neutral');
    }
  });

  it('3. sanitizes QC evidencePhotos (max 3, safe URLs only) and persists onto QcInspection & RejectInventoryRecord', () => {
    const cleaned = sanitizeQcEvidencePhotos([
      'javascript:alert(1)',
      'http://insecure.local/x.jpg',
      'data:image/jpeg;base64,AAA',
      'data:image/jpeg;base64,AAA',
      'https://cdn.example.com/qc1.jpg',
      'data:image/png;base64,BBB',
      'data:image/webp;base64,CCC',
    ]);
    expect(cleaned).toHaveLength(MAX_QC_EVIDENCE_PHOTOS);
    expect(cleaned).toEqual([
      'data:image/jpeg;base64,AAA',
      'https://cdn.example.com/qc1.jpg',
      'data:image/png;base64,BBB',
    ]);

    let state = createInitialAloraState();
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
    const spkRes = applyCreateMultiMotifSpk(state, koord, {
      modelId: 'mdl-lala',
      motifs: [{ motifId: 'mtf-crinkle-mocha', targetRolls: 1 }],
    }).data!;
    state = applyScanOutRollsToSpk(spkRes.next, gudang, spkRes.spk.id, ['ALR-R-000302']).data!.next;
    const sm = state.spkMotifs.find((m) => m.spkId === spkRes.spk.id)!;
    state = applySaveCuttingBreakdown(state, produksi, {
      spkMotifId: sm.id,
      sizeCutBreakdown: { ALL: 5, S: 0, M: 0, L: 0, XL: 0 },
    }).data!;
    const tailor = state.workers.find((w) => w.workerType === 'penjahit_internal' && w.isActive)!;
    const sewRes = applyAssignSewingWork(state, produksi, {
      spkMotifId: sm.id,
      workerId: tailor.id,
      assignedPcs: 5,
      sizeBreakdown: { ALL: 5 },
    }).data!;
    state = sewRes.next;

    const qcRes = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: sewRes.assignment.id,
      passedGradeAPcs: 4,
      reworkSeamPcs: 0,
      reworkPanelPcs: 0,
      permakMetersUsed: 0,
      gradeBKainPcs: 0,
      gradeBJahitPcs: 0,
      rejectTailorPcs: 1,
      rejectStorageLocation: 'BP-REJECT-01',
      rejectReasonNote: 'Jahitan bolong QC',
      evidencePhotos: ['javascript:bad()', 'data:image/jpeg;base64,EVIDENCE1'],
    });
    expect(qcRes.ok).toBe(true);
    const next = qcRes.data!.next;
    expect(qcRes.data!.qc.evidencePhotos).toEqual(['data:image/jpeg;base64,EVIDENCE1']);
    expect(next.rejectRecords[0].qcInspectionId).toBe(qcRes.data!.qc.id);
    expect(next.rejectRecords[0].evidencePhotos).toBeUndefined();
  });

  it('4. supports SPK isUrgent flag and optional Model cuttingRateRp (default 0, preserved on non-finance edit, Rp 0 drift)', () => {
    let state = createInitialAloraState();
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const finance = state.users.find((u) => u.role === 'admin_finance')!;

    const spkRes = applyCreateMultiMotifSpk(state, koord, {
      modelId: 'mdl-melisa',
      motifs: [{ motifId: state.fabricMotifs[0].id, targetRolls: 1 }],
      isUrgent: true,
    });
    expect(spkRes.ok).toBe(true);
    expect(spkRes.data!.spk.isUrgent).toBe(true);
    state = spkRes.data!.next;

    const model = state.models[0];
    expect(model.cuttingRateRp ?? 0).toBe(0);
    const finEdit = applyUpsertModelOp(
      state,
      finance,
      {
        id: model.id,
        modelCode: model.modelCode,
        modelName: model.modelName,
        category: model.category,
        closureType: model.closureType,
        titikKancing: model.titikKancing,
        sewingRateRp: model.sewingRateRp,
        cmtRateRp: model.cmtRateRp,
        lubangRatePerTitikRp: model.lubangRatePerTitikRp,
        pasangRatePerTitikRp: model.pasangRatePerTitikRp,
        sellingPriceEstimateRp: model.sellingPriceEstimateRp,
        cuttingRateRp: 3_500,
      },
      '2026-12-17T08:00:00+07:00',
    );
    expect(finEdit.ok).toBe(true);
    expect(finEdit.data!.model.cuttingRateRp).toBe(3_500);

    // Non-finance Koordinator edit preserves existing cuttingRateRp (cannot wipe to 0)
    const koordEdit = applyUpsertModelOp(
      finEdit.data!.next,
      koord,
      {
        id: model.id,
        modelCode: model.modelCode,
        modelName: `${model.modelName} Rev`,
        category: model.category,
        closureType: model.closureType,
        titikKancing: model.titikKancing,
        sewingRateRp: model.sewingRateRp,
        cmtRateRp: model.cmtRateRp,
        lubangRatePerTitikRp: model.lubangRatePerTitikRp,
        pasangRatePerTitikRp: model.pasangRatePerTitikRp,
        sellingPriceEstimateRp: model.sellingPriceEstimateRp,
        cuttingRateRp: 0,
      },
      '2026-12-17T08:05:00+07:00',
    );
    expect(koordEdit.ok).toBe(true);
    expect(koordEdit.data!.model.cuttingRateRp).toBe(3_500);

    const { report, buckets } = evalValuation(koordEdit.data!.next);
    expect(report.conservationDriftExactRp).toBe(0);
    expect(buckets.totalFactoryAssetRp).toBe(18_074_200);
  });

  it('5. verifies seed sparepart/zero-ATK, zero visible Karantina labels, and static mobile row/px anti-regression', async () => {
    const ringkas = createInitialAloraState();
    const kaya = createRichDemoAloraState();

    for (const [ds, expectedRp] of [
      [ringkas, 18_074_200],
      [kaya, RICH_DEMO_TOTAL_ASSET_RP],
    ] as const) {
      const jarum = ds.inventoryItems.filter((i) => /jarum/i.test(i.name));
      expect(jarum.length).toBeGreaterThan(0);
      expect(jarum.every((i) => i.category === 'sparepart')).toBe(true);
      expect(ds.inventoryItems.some((i) => /pulpen|bolpoin|buku\s*tulis|spidol|lakban/i.test(i.name))).toBe(false);

      const { report, buckets } = evalValuation(ds);
      expect(report.conservationDriftExactRp).toBe(0);
      expect(buckets.totalFactoryAssetRp).toBe(expectedRp);
    }

    const rollStatuses: FabricRollStatus[] = [
      'pending_scan_in', 'in_stock', 'issued_to_cutting', 'consumed_in_spk',
      'menunggu_kembali_rak', 'ditahan_meja_gelar', 'menunggu_terima_retur',
      'karantina_retur', 'dikirim_ke_supplier', 'selesai_retur', 'in_transit_warehouse',
    ];
    for (const st of rollStatuses) {
      expect(formatFabricRollStatus(st)).not.toMatch(/karantina/i);
    }
    const sjStatuses: SupplierReturnStatus[] = ['karantina_retur', 'dikirim_ke_supplier', 'selesai_retur'];
    for (const st of sjStatuses) {
      expect(formatSupplierReturnStatus(st)).not.toMatch(/karantina/i);
    }
    for (const label of Object.values(REJECT_DISPOSITION_LABELS)) {
      expect(label).not.toMatch(/karantina/i);
    }
    for (const meta of Object.values(FABRIC_STATUS_META)) {
      expect(meta.label).not.toMatch(/karantina/i);
    }

    const [fs, path, url] = await Promise.all([
      importBuiltin<NodeFs>('node:fs'),
      importBuiltin<NodePath>('node:path'),
      importBuiltin<NodeUrl>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const mejaGelarSrc = fs.readFileSync(path.join(srcRoot, 'features/produksi-wip/TabMejaGelarCutting.tsx'), 'utf8');
    expect(mejaGelarSrc).toContain('Catat Kain Cacat / Kembalikan Roll');
    expect(mejaGelarSrc).not.toContain('Scan Hasil Gelar (2 Tahap)');
    for (const utilRel of ['utils/flowGuidePdfDiagramPages.ts', 'utils/scanAudio.ts']) {
      expect(fs.readFileSync(path.join(srcRoot, utilRel), 'utf8')).not.toMatch(/karantina/i);
    }
    for (const folder of ['features', 'components']) {
      for (const file of collectTsFiles(fs, path, path.join(srcRoot, folder))) {
        const rel = path.relative(srcRoot, file).replace(/\\/g, '/');
        const content = fs.readFileSync(file, 'utf8');
        expect(content, `${rel} must not use min-[390px]:grid-cols-2`).not.toContain('min-[390px]:grid-cols-2');
      }
    }
    for (const rel of [
      'features/spk-koordinator/SpkMotifEditControls.tsx',
      'features/spk-koordinator/SpkMotifTargetRowControl.tsx',
    ]) {
      const content = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      expect(content).toContain('grid-cols-2');
      expect(content).not.toMatch(/text-\[\d+px\]/);
    }
    for (const rel of [
      'features/dashboard/CodeGlossarySection.tsx',
      'features/produksi-wip/QcEvidencePhotoPicker.tsx',
    ]) {
      expect(fs.readFileSync(path.join(srcRoot, rel), 'utf8')).not.toMatch(/text-\[\d+px\]/);
    }
  });
});
