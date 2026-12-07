import { describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { computeMinStockAlerts } from '../../store/inventoryActions';
import type { UserProfile, UserRole } from '../../types';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import {
  buildOperationalInsights,
  type OperationalInsightCard,
} from '../operationalInsights';

interface NodeFsModule { readFileSync(filePath: string, encoding: 'utf8'): string; }
interface NodePathModule { dirname(filePath: string): string; resolve(...segments: string[]): string; }
interface NodeUrlModule { fileURLToPath(url: string): string; }
interface LottieKeyframe { t: number; s?: number[]; }
interface LottieAnimatedProp<T> { a: number; k: T; }
interface LottieBezierData { v: [number, number][]; }
interface LottieShapeItem {
  ty: string;
  nm?: string;
  r?: number;
  it?: LottieShapeItem[];
  ks?: LottieAnimatedProp<LottieBezierData | Array<{ s?: LottieBezierData[] }>>;
  s?: LottieAnimatedProp<number | LottieKeyframe[]>;
  e?: LottieAnimatedProp<number | LottieKeyframe[]>;
}
interface LottieLayer {
  ind: number;
  ty: number;
  nm: string;
  ks?: { p?: LottieAnimatedProp<number[] | LottieKeyframe[]> };
  shapes?: LottieShapeItem[];
}
interface LottieJson { fr: number; op: number; assets: unknown[]; layers: LottieLayer[]; }

async function importNodeBuiltin<T>(specifier: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ specifier);
  return mod as T;
}

async function loadSplashLottie(): Promise<{ raw: string; json: LottieJson }> {
  const [fs, path, url] = await Promise.all([
    importNodeBuiltin<NodeFsModule>('node:fs'),
    importNodeBuiltin<NodePathModule>('node:path'),
    importNodeBuiltin<NodeUrlModule>('node:url'),
  ]);
  const currentFile = url.fileURLToPath(import.meta.url);
  const jsonPath = path.resolve(
    path.dirname(currentFile),
    '../../components/splash/aloraLogoRevealLottie.json'
  );
  const raw = fs.readFileSync(jsonPath, 'utf8');
  return { raw, json: JSON.parse(raw) as LottieJson };
}

function collectShapes(items: LottieShapeItem[] | undefined): LottieShapeItem[] {
  const out: LottieShapeItem[] = [];
  if (!items) return out;
  for (const item of items) {
    out.push(item);
    if (item.ty === 'gr' && Array.isArray(item.it)) {
      out.push(...collectShapes(item.it));
    }
  }
  return out;
}

function extractVertices(layer: LottieLayer): [number, number][] {
  const vertices: [number, number][] = [];
  for (const item of collectShapes(layer.shapes)) {
    if (item.ty !== 'sh' || !item.ks) continue;
    if (item.ks.a === 0) {
      const data = item.ks.k as LottieBezierData;
      if (Array.isArray(data?.v)) vertices.push(...data.v);
    } else if (Array.isArray(item.ks.k)) {
      for (const kf of item.ks.k) {
        for (const seg of kf.s ?? []) {
          if (Array.isArray(seg?.v)) vertices.push(...seg.v);
        }
      }
    }
  }
  return vertices;
}

function extractTrimTimes(layer: LottieLayer): number[] {
  const times: number[] = [];
  for (const item of collectShapes(layer.shapes)) {
    if (item.ty !== 'tm') continue;
    for (const prop of [item.s, item.e]) {
      if (prop && prop.a === 1 && Array.isArray(prop.k)) {
        for (const kf of prop.k) {
          if (typeof kf.t === 'number') times.push(kf.t);
        }
      }
    }
  }
  return times;
}

function minDistanceTo(vertices: [number, number][], target: [number, number]): number {
  return vertices.reduce(
    (best, [x, y]) => Math.min(best, Math.hypot(x - target[0], y - target[1])),
    Number.POSITIVE_INFINITY
  );
}

describe('Suite A — F-QA8-SPLASH JSON Layer & Geometry Invariants', () => {
  it('places ThreadThroughEye strictly above SewingNeedle (ind < SewingNeedle.ind)', async () => {
    const { json } = await loadSplashLottie();
    const threadThroughEye = json.layers.find((l) => l.nm === 'ThreadThroughEye');
    const sewingNeedle = json.layers.find((l) => l.nm === 'SewingNeedle');

    expect(threadThroughEye).toBeDefined();
    expect(sewingNeedle).toBeDefined();
    expect(threadThroughEye!.ind).toBeLessThan(sewingNeedle!.ind);
    expect(json.layers.indexOf(threadThroughEye!)).toBeLessThan(
      json.layers.indexOf(sewingNeedle!)
    );
  });

  it('removes opaque EyeKnockout and punches true even-odd NeedleBody compound eye', async () => {
    const { json } = await loadSplashLottie();
    const sewingNeedle = json.layers.find((l) => l.nm === 'SewingNeedle');
    expect(sewingNeedle).toBeDefined();

    const needleItems = collectShapes(sewingNeedle!.shapes);
    expect(needleItems.some((s) => s.nm === 'EyeKnockout')).toBe(false);
    expect(needleItems.some((s) => s.ty === 'fl')).toBe(false);

    const needleBody = needleItems.find((s) => s.ty === 'gr' && s.nm === 'NeedleBody');
    expect(needleBody).toBeDefined();

    const bodyItems = needleBody!.it ?? [];
    const shItems = bodyItems.filter((s) => s.ty === 'sh');
    expect(shItems.length).toBeGreaterThanOrEqual(2);
    expect(shItems.some((s) => s.nm === 'BodyPath')).toBe(true);
    expect(shItems.some((s) => s.nm === 'EyePath')).toBe(true);

    const evenOddFill = bodyItems.find((s) => (s.ty === 'gf' || s.ty === 'fl') && s.r === 2);
    expect(evenOddFill).toBeDefined();
  });

  it('threads both GoldThreadLoop and ThreadThroughEye within < 1.0px of eye center [123.0, -115.9]', async () => {
    const { json } = await loadSplashLottie();
    const eyeCenter: [number, number] = [123.0, -115.9];
    const goldLoop = json.layers.find((l) => l.nm === 'GoldThreadLoop');
    const threadEye = json.layers.find((l) => l.nm === 'ThreadThroughEye');

    expect(goldLoop).toBeDefined();
    expect(threadEye).toBeDefined();
    expect(minDistanceTo(extractVertices(goldLoop!), eyeCenter)).toBeLessThan(1.0);
    expect(minDistanceTo(extractVertices(threadEye!), eyeCenter)).toBeLessThan(1.0);
  });

  it('retimes SewingNeedle settle (<= 68) strictly before ThreadThroughEye trim start (>= 72) and thread end (>= 90)', async () => {
    const { json } = await loadSplashLottie();
    const sewingNeedle = json.layers.find((l) => l.nm === 'SewingNeedle');
    const threadEye = json.layers.find((l) => l.nm === 'ThreadThroughEye');
    const goldLoop = json.layers.find((l) => l.nm === 'GoldThreadLoop');

    expect(sewingNeedle?.ks?.p?.a).toBe(1);
    const posKeyframes = sewingNeedle!.ks!.p!.k as LottieKeyframe[];
    const needleFinalT = Math.max(...posKeyframes.map((kf) => kf.t));

    const eyeTrimTimes = extractTrimTimes(threadEye!);
    const goldTrimTimes = extractTrimTimes(goldLoop!);
    expect(eyeTrimTimes.length).toBeGreaterThanOrEqual(2);

    const eyeTrimStartT = Math.min(...eyeTrimTimes);
    const threadEndT = Math.max(...eyeTrimTimes, ...goldTrimTimes);

    expect(needleFinalT).toBeLessThanOrEqual(68);
    expect(eyeTrimStartT).toBeGreaterThanOrEqual(72);
    expect(threadEndT).toBeGreaterThanOrEqual(90);
    expect(needleFinalT).toBeLessThan(eyeTrimStartT);
    expect(needleFinalT).toBeLessThan(threadEndT);
  });

  it('respects asset budget: <= 20,000 bytes, fr=60, op<=144, zero AtelierRing, zero raster assets', async () => {
    const { raw, json } = await loadSplashLottie();
    expect(new TextEncoder().encode(raw).length).toBeLessThanOrEqual(20_000);
    expect(json.fr).toBe(60);
    expect(json.op).toBeLessThanOrEqual(144);
    expect(raw.includes('AtelierRing')).toBe(false);
    expect(json.assets).toHaveLength(0);
    expect(json.layers.some((l) => l.ty === 2)).toBe(false);
  });
});

function buildFullBottleneckDataset() {
  const state = createInitialAloraState();
  if (!state.fabricRolls.some((r) => r.status === 'karantina_retur')) {
    state.fabricRolls[0] = { ...state.fabricRolls[0], status: 'karantina_retur' };
  }
  if (!state.fabricRolls.some((r) => r.status === 'pending_scan_in')) {
    state.fabricRolls[1] = { ...state.fabricRolls[1], status: 'pending_scan_in' };
  }
  state.fabricRolls[0] = { ...state.fabricRolls[0], priceStatus: 'pending_finance' };
  state.models[0] = { ...state.models[0], sewingRateRp: 0 };
  if (!state.fgBatches.some((b) => b.status === 'pending_scan_in')) {
    state.fgBatches[0] = { ...state.fgBatches[0], status: 'pending_scan_in' };
  }

  const targetSpkMotif = state.spkMotifs[0];
  const targetSpk = state.spks.find((s) => s.id === targetSpkMotif.spkId)!;
  targetSpk.titikKancing = Math.max(targetSpk.titikKancing, 5);
  state.qcInspections.push({
    id: 'qc-m6-backlog',
    spkId: targetSpkMotif.spkId,
    spkMotifId: targetSpkMotif.id,
    sewingAssignmentId: state.sewingAssignments[0].id,
    passedGradeAPcs: 25,
    reworkSeamPcs: 0,
    reworkPanelPcs: 0,
    permakMetersUsed: 0,
    gradeBKainPcs: 0,
    gradeBJahitPcs: 0,
    inspectedAt: '2026-12-05T09:00:00+07:00',
  });

  if (state.inventoryItems.length > 0) {
    state.inventoryItems[0] = {
      ...state.inventoryItems[0],
      currentStock: 0,
      minStock: Math.max(state.inventoryItems[0].minStock, 10),
    };
  }
  return state;
}

function getInsightsForViewer(
  state: ReturnType<typeof createInitialAloraState>,
  viewer: UserProfile
): OperationalInsightCard[] {
  return buildOperationalInsights({
    viewer,
    allowedTabs: getEffectiveAllowedTabs(viewer, true),
    fabricRolls: state.fabricRolls,
    spks: state.spks,
    spkMotifs: state.spkMotifs,
    models: state.models,
    sewingAssignments: state.sewingAssignments,
    buttoningAssignments: state.buttoningAssignments,
    qcInspections: state.qcInspections,
    steamEntries: state.steamEntries,
    fgBatches: state.fgBatches,
    minStockAlerts: computeMinStockAlerts(state),
    pieceRateLedger: state.pieceRateLedger,
    enablePayrollModule: true,
  });
}

describe('Suite B — F-QA8-NAV B1 Deep-Links & B2 Role Honesty', () => {
  it('attaches exact targetIntent payloads to every operational and financial CTA (Label = Tujuan)', () => {
    const state = buildFullBottleneckDataset();
    const byLabel = (cards: OperationalInsightCard[], label: string) =>
      cards.find((c) => c.actionLabel === label);

    const gudangCards = getInsightsForViewer(
      state,
      state.users.find((u) => u.role === 'admin_gudang')!
    );
    expect(byLabel(gudangCards, 'Buat Surat Jalan Retur')).toMatchObject({
      targetTab: 'gudang_kain',
      targetIntent: { subTab: 'retur_supplier' },
    });
    expect(byLabel(gudangCards, 'Scan Masuk Rak')).toMatchObject({
      targetTab: 'gudang_kain',
      targetIntent: { subTab: 'scan_spk', openScanner: 'fabric_scan_in' },
    });
    expect(byLabel(gudangCards, 'Scan Masuk Gudang Jadi')).toMatchObject({
      targetTab: 'gudang_jadi',
      targetIntent: { subTab: 'scan_masuk_uap', openScanner: 'fg_scan_in' },
    });

    const produksiCards = getInsightsForViewer(
      state,
      state.users.find((u) => u.role === 'admin_produksi')!
    );
    expect(byLabel(produksiCards, 'Bagi Garapan Jahit')).toMatchObject({
      targetTab: 'produksi_cutting_jahit',
      targetIntent: { subTab: 'sewing_button' },
    });
    expect(byLabel(produksiCards, 'Catat Proses Kancing')).toMatchObject({
      targetTab: 'produksi_cutting_jahit',
      targetIntent: { subTab: 'sewing_button', focusSection: 'buttoning' },
    });
    expect(byLabel(produksiCards, 'Proses Tempat Uap')).toMatchObject({
      targetTab: 'produksi_cutting_jahit',
      targetIntent: { subTab: 'steam_fg' },
    });

    const inventoryCards = getInsightsForViewer(
      state,
      state.users.find((u) => u.role === 'admin_inventory')!
    );
    expect(byLabel(inventoryCards, 'Catat Stok Masuk')).toMatchObject({
      targetTab: 'aksesoris_sparepart',
      targetIntent: { subTab: 'mutasi' },
    });

    const financeCards = getInsightsForViewer(
      state,
      state.users.find((u) => u.role === 'admin_finance')!
    );
    expect(byLabel(financeCards, 'Konfirmasi Harga Nota')).toMatchObject({
      targetTab: 'laporan_valuasi',
      targetIntent: { subTab: 'rekonsiliasi_aset', focusSection: 'pending_roll_price' },
    });
    expect(byLabel(financeCards, 'Lengkapi Tarif Model')).toMatchObject({
      targetTab: 'laporan_valuasi',
      targetIntent: { subTab: 'hpp_tarif' },
    });
    expect(byLabel(financeCards, 'Tinjau Rekap Payroll')).toMatchObject({
      targetTab: 'payroll_borongan',
    });
  });

  it('never leaks warehouse/floor write CTAs to read-only roles and unlocks them immediately via extraCapabilities', () => {
    const state = buildFullBottleneckDataset();
    const forbiddenLabels = [
      'Buat Surat Jalan Retur',
      'Scan Masuk Rak',
      'Bagi Garapan Jahit',
      'Scan Masuk Gudang Jadi',
      'Catat Proses Kancing',
      'Proses Tempat Uap',
      'Catat Stok Masuk',
    ];

    const readOnlyRoles: UserRole[] = ['owner', 'admin_finance', 'koordinator_produksi'];
    for (const role of readOnlyRoles) {
      const cards = getInsightsForViewer(state, state.users.find((u) => u.role === role)!);
      for (const label of forbiddenLabels) {
        expect(cards.some((c) => c.actionLabel === label)).toBe(false);
      }
    }

    const owner = state.users.find((u) => u.role === 'owner')!;
    const ownerWithGudang: UserProfile = { ...owner, extraCapabilities: ['admin_gudang'] };
    const elevatedCards = getInsightsForViewer(state, ownerWithGudang);
    expect(elevatedCards.some((c) => c.actionLabel === 'Buat Surat Jalan Retur')).toBe(true);
    expect(elevatedCards.some((c) => c.actionLabel === 'Scan Masuk Rak')).toBe(true);
  });
});
