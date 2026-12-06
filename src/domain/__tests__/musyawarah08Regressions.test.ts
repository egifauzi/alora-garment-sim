import { describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';
import { buildMotifComboboxGroups } from '../../features/gudang-kain/motifComboboxHelper';
import {
  detectOverTargetScanOut,
  evaluateSpkMotifScanStatus,
} from '../../features/gudang-kain/spkScanOutHelper';
import { buildMonogramInitials, resolveSwatchStyle } from '../../components/shared/swatchColorFallback';
import {
  applyReceiveFabricRolls,
  applyScanInFabricRolls,
  applyScanOutRollsToSpk,
} from '../../store/fabricActions';
import { applyCreateMultiMotifSpk } from '../../store/spkAndSewingActions';

function hexToLinearRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const toLinear = (channel: number): number => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return [
    toLinear(parseInt(clean.slice(0, 2), 16)),
    toLinear(parseInt(clean.slice(2, 4), 16)),
    toLinear(parseInt(clean.slice(4, 6), 16)),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToLinearRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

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

async function importBuiltin<T>(specifier: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ specifier);
  return mod as T;
}

async function readIndexCss(): Promise<string> {
  const [fs, path, url] = await Promise.all([
    importBuiltin<NodeFs>('node:fs'),
    importBuiltin<NodePath>('node:path'),
    importBuiltin<NodeUrl>('node:url'),
  ]);
  const here = path.dirname(url.fileURLToPath(import.meta.url));
  return fs.readFileSync(path.resolve(here, '../..', 'index.css'), 'utf8');
}

function extractThemeTokens(css: string): Map<string, string> {
  const blockMatch = css.match(/@theme\s*\{([\s\S]*?)\}/);
  const tokens = new Map<string, string>();
  if (!blockMatch) return tokens;
  const regex = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let m: RegExpExecArray | null = regex.exec(blockMatch[1]);
  while (m) {
    tokens.set(m[1], m[2].trim());
    m = regex.exec(blockMatch[1]);
  }
  return tokens;
}

describe('Musyawarah 08 — Bagian A (F-G12 Surface Calibration & WCAG 1.4.11)', () => {
  it('locks final calibrated neutral surface & elevation tokens in src/index.css @theme', async () => {
    const css = await readIndexCss();
    const tokens = extractThemeTokens(css);

    expect(tokens.get('--color-alora-stone')).toBe('#EAE6DD');
    expect(tokens.get('--color-alora-linen')).toBe('#F5F3EC');
    expect(tokens.get('--color-alora-border')).toBe('#C8C1B2');
    expect(tokens.get('--color-alora-border-strong')).toBe('#928A7A');
    expect(tokens.get('--color-alora-divider')).toBe('#DFDAD0');
    expect(tokens.get('--shadow-2xs')).toContain('rgba(11, 29, 58, 0.06)');
  });

  it('proves --color-alora-border-strong meets WCAG 2.2 AA 1.4.11 (>= 3.0:1) on both #FFFFFF and linen', async () => {
    const css = await readIndexCss();
    const tokens = extractThemeTokens(css);
    const borderStrong = tokens.get('--color-alora-border-strong');
    const linen = tokens.get('--color-alora-linen');
    const stone = tokens.get('--color-alora-stone');

    expect(borderStrong).toBeDefined();
    expect(linen).toBeDefined();
    expect(stone).toBeDefined();
    if (!borderStrong || !linen || !stone) return;

    expect(contrastRatio(borderStrong, '#FFFFFF')).toBeGreaterThanOrEqual(3.0);
    expect(contrastRatio(borderStrong, linen)).toBeGreaterThanOrEqual(3.0);

    // Proves white card vs stone canvas separation improved markedly (>= 1.24:1)
    expect(contrastRatio('#FFFFFF', stone)).toBeGreaterThanOrEqual(1.24);
    // Proves text-alora-linen on Deep Navy stays WCAG AAA (>= 7:1)
    expect(contrastRatio(linen, '#0B1D3A')).toBeGreaterThanOrEqual(7.0);
    // Proves warning-ink on new stone canvas meets WCAG AAA (>= 7:1)
    expect(contrastRatio('#5E3F12', stone)).toBeGreaterThanOrEqual(7.0);
  });
});

describe('Musyawarah 08 — Bagian G (F-G18 MotifCombobox Grouping & Search)', () => {
  it('groups motifs by Jenis Bahan with selected type first and active stock prioritized', () => {
    const seed = createInitialAloraState();
    const crinkleId = seed.fabricTypes.find((ft) => ft.code === 'CRKL')?.id ?? '';
    const res = buildMotifComboboxGroups({
      fabricTypes: seed.fabricTypes,
      fabricMotifs: seed.fabricMotifs,
      fabricRolls: seed.fabricRolls,
      selectedFabricTypeId: crinkleId,
      query: '',
    });

    expect(res.groups.length).toBeGreaterThanOrEqual(2);
    expect(res.groups[0].fabricTypeId).toBe(crinkleId);
    expect(res.groups[0].isSelectedType).toBe(true);
    expect(res.flatItems.length).toBe(seed.fabricMotifs.filter((m) => m.isActive).length);
  });

  it('filters across motif name, color, code, and Jenis Bahan while flagging non-exact new motif input', () => {
    const seed = createInitialAloraState();
    const rayonId = seed.fabricTypes.find((ft) => ft.code === 'RTWL')?.id ?? '';

    const exact = buildMotifComboboxGroups({
      fabricTypes: seed.fabricTypes,
      fabricMotifs: seed.fabricMotifs,
      fabricRolls: seed.fabricRolls,
      selectedFabricTypeId: rayonId,
      query: 'Polkadot Klasik',
    });
    expect(exact.exactMatch?.motifName).toBe('Polkadot Klasik');
    expect(exact.flatItems.length).toBeGreaterThanOrEqual(1);

    const novel = buildMotifComboboxGroups({
      fabricTypes: seed.fabricTypes,
      fabricMotifs: seed.fabricMotifs,
      fabricRolls: seed.fabricRolls,
      selectedFabricTypeId: rayonId,
      query: 'Bunga Melati Baru',
    });
    expect(novel.exactMatch).toBeNull();
    expect(novel.groups).toHaveLength(0);
  });
});

describe('Musyawarah 08 — Bagian I (F-G19 Swatch Color & Monogram Fallback)', () => {
  it('resolves color-matched swatch styles and 2-letter monogram initials', () => {
    const navy = resolveSwatchStyle('Deep Navy', 'Polkadot Klasik');
    expect(contrastRatio(navy.fg, navy.bg)).toBeGreaterThanOrEqual(4.5);

    const sage = resolveSwatchStyle('Sage', 'Bunga Liar');
    expect(contrastRatio(sage.fg, sage.bg)).toBeGreaterThanOrEqual(4.5);

    expect(buildMonogramInitials('MTF-RTWL-001 — Polkadot Klasik')).toBe('PK');
    expect(buildMonogramInitials('MDL-TNK-01 — Tunik Alora')).toBe('TA');
  });
});

describe('Musyawarah 08 — Bagian L (F-G22 5-Status Model, Soft-Block Over-Issue & Zero-Leak)', () => {
  it('evaluates all 5 SPK motif scan-out statuses accurately without false rack-empty alerts', () => {
    // 1. Target Terpenuhi even when rack is 0 (must NOT show danger rack-empty)
    const fulfilledZeroRack = evaluateSpkMotifScanStatus({
      issuedCount: 1,
      targetRolls: 1,
      readyRackCount: 0,
    });
    expect(fulfilledZeroRack.code).toBe('fulfilled');
    expect(fulfilledZeroRack.label).toBe('Target Terpenuhi');
    expect(fulfilledZeroRack.tone).toBe('success');
    expect(fulfilledZeroRack.rackNote).toBe('Sisa di rak: 0 roll');

    // 2. Melebihi Target (+2 Roll)
    const overTarget = evaluateSpkMotifScanStatus({
      issuedCount: 4,
      targetRolls: 2,
      readyRackCount: 0,
    });
    expect(overTarget.code).toBe('over_target');
    expect(overTarget.label).toBe('Melebihi Target (+2 Roll)');
    expect(overTarget.tone).toBe('warning');

    // 3. Stok Rak Habis ONLY when issued < target & rack == 0
    const rackEmptyShort = evaluateSpkMotifScanStatus({
      issuedCount: 1,
      targetRolls: 3,
      readyRackCount: 0,
    });
    expect(rackEmptyShort.code).toBe('rack_empty_short');
    expect(rackEmptyShort.label).toBe('Stok Rak Habis (Kurang 2 Roll)');
    expect(rackEmptyShort.tone).toBe('danger');

    // 4. Sebagian
    const partial = evaluateSpkMotifScanStatus({
      issuedCount: 1,
      targetRolls: 3,
      readyRackCount: 1,
    });
    expect(partial.code).toBe('partial');
    expect(partial.label).toBe('Sebagian (Kurang 2 Roll)');
    expect(partial.tone).toBe('info');
    expect(partial.rackShortageWarning).toContain('kurang dari sisa kebutuhan');

    // 5. Menunggu Scan-Out
    const waiting = evaluateSpkMotifScanStatus({
      issuedCount: 0,
      targetRolls: 2,
      readyRackCount: 4,
    });
    expect(waiting.code).toBe('waiting');
    expect(waiting.label).toBe('Menunggu Scan-Out');
    expect(waiting.tone).toBe('neutral');
    expect(waiting.rackShortageWarning).toBeUndefined();
  });

  it('enforces soft-block over-issue (mandatory reason + audit log) while keeping Zero-Leak drift Rp 0', () => {
    const seed = createInitialAloraState();
    const koordinator = seed.users.find((u) => u.role === 'koordinator_produksi') ?? null;
    const gudang = seed.users.find((u) => u.role === 'admin_gudang') ?? null;

    // Receive & Scan-In 2 fresh rolls so motif has >= 2 in_stock rolls
    const grnRes = applyReceiveFabricRolls(seed, gudang, {
      fabricTypeId: seed.fabricTypes[0].id,
      motifName: 'Uji Over Issue M08',
      colorVariant: 'Deep Navy',
      supplierName: 'Supplier Uji',
      rackLocation: 'RAK-A1',
      rollCount: 2,
      yardPerRoll: 50,
      rollYards: [50, 50],
      pricePerYardRp: 32000,
      priceStatus: 'confirmed',
      minStockYards: 50,
    });
    expect(grnRes.ok).toBe(true);
    const motifWithRolls = grnRes.data!.motif;
    const scanInRes = applyScanInFabricRolls(
      grnRes.data!.next,
      gudang,
      grnRes.data!.rolls.map((r) => r.qrCode),
      'RAK-A1'
    );
    expect(scanInRes.ok).toBe(true);
    const stateWithStock = scanInRes.data!.next;

    const readyRolls = stateWithStock.fabricRolls.filter(
      (r) => r.motifId === motifWithRolls.id && r.status === 'in_stock'
    );
    expect(readyRolls.length).toBe(2);

    const spkRes = applyCreateMultiMotifSpk(stateWithStock, koordinator, {
      modelId: seed.models[0].id,
      titikKancing: seed.models[0].titikKancing,
      motifs: [{ motifId: motifWithRolls.id, targetRolls: 1 }],
    });
    expect(spkRes.ok).toBe(true);
    const afterSpk = spkRes.data!.next;
    const spk = spkRes.data!.spk;

    const twoQrs = [readyRolls[0].qrCode, readyRolls[1].qrCode];
    const detected = detectOverTargetScanOut({
      spkId: spk.id,
      qrCodes: twoQrs,
      spkMotifs: afterSpk.spkMotifs,
      fabricRolls: afterSpk.fabricRolls,
      fabricMotifs: afterSpk.fabricMotifs,
    });
    expect(detected).toHaveLength(1);
    expect(detected[0].overBy).toBe(1);

    // Without allowOverTarget -> blocked
    const blockedNoFlag = applyScanOutRollsToSpk(afterSpk, gudang, spk.id, twoQrs);
    expect(blockedNoFlag.ok).toBe(false);

    // With allowOverTarget but blank reason -> blocked
    const blockedNoReason = applyScanOutRollsToSpk(afterSpk, gudang, spk.id, twoQrs, {
      allowOverTarget: true,
      overTargetReason: '   ',
    });
    expect(blockedNoReason.ok).toBe(false);

    // With allowOverTarget + mandatory reason -> succeeds, logs reason, drift stays Rp 0
    const approved = applyScanOutRollsToSpk(afterSpk, gudang, spk.id, twoQrs, {
      allowOverTarget: true,
      overTargetReason: 'Yard aktual kurang 4 yard di meja gelar',
    });
    expect(approved.ok).toBe(true);
    expect(approved.message).toContain('+1 ekstra');

    const nextState = approved.data!.next;
    expect(nextState.auditLogs[0].actionCode).toBe('SCAN_OUT_FABRIC_SPK');
    expect(nextState.auditLogs[0].summary).toContain('Yard aktual kurang 4 yard di meja gelar');

    const report = calculateFactoryValuation({
      models: nextState.models,
      motifs: nextState.fabricMotifs,
      rolls: nextState.fabricRolls,
      spks: nextState.spks,
      spkMotifs: nextState.spkMotifs,
      qcInspections: nextState.qcInspections,
      fgBatches: nextState.fgBatches,
      outboundLogs: nextState.outboundLogs,
      customerReturns: nextState.customerReturns,
      inventoryItems: nextState.inventoryItems,
      inventoryTransactions: nextState.inventoryTransactions,
      pieceRateLedger: nextState.pieceRateLedger,
      wasteLogs: nextState.wasteLogs,
    });
    expect(Math.abs(report.conservationDriftExactRp)).toBeLessThan(1e-6);
  });

  it('preserves exact simulation baseline invariants (Rp 19.834.200, 150 units, Rp 0 drift)', () => {
    const seed = createInitialAloraState();
    const report = calculateFactoryValuation({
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
    const buckets = getReconciledAssetDisplayBuckets(report);

    const wipUnits = report.motifBreakdowns.reduce((s, m) => s + m.preQcPcs, 0);
    const transitUnits = report.motifBreakdowns.reduce((s, m) => s + m.transitGradeAPcs + m.transitGradeBPcs + m.returnPendingQcPcs, 0);
    const readyUnits = report.motifBreakdowns.reduce((s, m) => s + m.fgReadyGradeAPcs + m.fgReadyGradeBPcs, 0);
    const shippedUnits = report.motifBreakdowns.reduce((s, m) => s + m.netShippedGradeAPcs + m.netShippedGradeBPcs, 0);

    expect(buckets.totalFactoryAssetRp).toBe(19_834_200);
    expect(wipUnits).toBe(87);
    expect(transitUnits).toBe(28);
    expect(readyUnits).toBe(23);
    expect(shippedUnits).toBe(12);
    expect(wipUnits + transitUnits + readyUnits + shippedUnits).toBe(150);
    expect(Math.abs(report.conservationDriftExactRp)).toBeLessThan(1e-6);
  });
});
