import {
  GRADE_B_REASON_LABELS,
  type CompanySettings,
  type GradeBReasonBreakdown,
  type GradeBReasonCode,
  type PieceRateLedgerRow,
  type QcInspection,
} from '../types';
import { computePieceRateGrossRp } from './payrollEngine';

export const GRADE_B_NON_TAILOR_REASONS = ['cacat_kain_supplier', 'habis_bahan', 'rework'] as const;
export const GRADE_B_ALL_REASONS = [
  'cacat_kain_supplier',
  'habis_bahan',
  'rework',
  'kesalahan_penjahit',
  'lainnya',
] as const;

export function formatGradeBReasonText(
  reason: GradeBReasonCode,
  customReasonLabel?: string,
): string {
  if (reason === 'lainnya') {
    const clean = customReasonLabel?.trim();
    return clean || GRADE_B_REASON_LABELS.lainnya;
  }
  return GRADE_B_REASON_LABELS[reason];
}

export interface GradeBReasonBucket {
  reason: GradeBReasonCode;
  qtyPcs: number;
}

export interface ResolvedQcGradeBBuckets {
  ok: boolean;
  errorMessage?: string;
  gradeBKainPcs: number;
  gradeBJahitPcs: number;
  totalGradeB: number;
  buckets: GradeBReasonBucket[];
  normalizedBreakdown?: GradeBReasonBreakdown;
  primaryReason?: GradeBReasonCode;
}

export function resolveQcGradeBBuckets(params: {
  gradeBKainPcs: number;
  gradeBJahitPcs: number;
  gradeBReason?: GradeBReasonCode;
  gradeBReasonBreakdown?: GradeBReasonBreakdown;
  gradeBCustomIsTailorFault?: boolean;
}): ResolvedQcGradeBBuckets {
  const customIsTailor = params.gradeBCustomIsTailorFault === true;
  const bd = params.gradeBReasonBreakdown;
  const hasBreakdownKey = bd !== undefined && GRADE_B_ALL_REASONS.some((c) => bd[c] !== undefined);

  if (hasBreakdownKey && bd) {
    for (const code of GRADE_B_ALL_REASONS) {
      const val = bd[code];
      if (val !== undefined && (!Number.isInteger(val) || val < 0)) {
        return {
          ok: false,
          errorMessage: 'Jumlah Pcs Grade B per alasan wajib berupa bilangan bulat >= 0.',
          gradeBKainPcs: 0,
          gradeBJahitPcs: 0,
          totalGradeB: 0,
          buckets: [],
        };
      }
    }
    const lainnyaPcs = bd.lainnya ?? 0;
    const gradeBKainPcs =
      (bd.cacat_kain_supplier ?? 0) +
      (bd.habis_bahan ?? 0) +
      (bd.rework ?? 0) +
      (customIsTailor ? 0 : lainnyaPcs);
    const gradeBJahitPcs = (bd.kesalahan_penjahit ?? 0) + (customIsTailor ? lainnyaPcs : 0);
    const buckets: GradeBReasonBucket[] = [];
    const normalized: GradeBReasonBreakdown = {};
    for (const reason of GRADE_B_ALL_REASONS) {
      const qtyPcs = bd[reason] ?? 0;
      if (qtyPcs > 0) {
        buckets.push({ reason, qtyPcs });
        normalized[reason] = qtyPcs;
      }
    }
    const primaryReason: GradeBReasonCode | undefined =
      buckets.length === 1
        ? buckets[0].reason
        : (bd.kesalahan_penjahit ?? 0) > 0
          ? 'kesalahan_penjahit'
          : customIsTailor && lainnyaPcs > 0
            ? 'lainnya'
            : buckets[0]?.reason;
    return {
      ok: true,
      gradeBKainPcs,
      gradeBJahitPcs,
      totalGradeB: gradeBKainPcs + gradeBJahitPcs,
      buckets,
      normalizedBreakdown: buckets.length > 0 ? normalized : undefined,
      primaryReason,
    };
  }

  const { gradeBKainPcs, gradeBJahitPcs } = params;
  const buckets: GradeBReasonBucket[] = [];
  if (gradeBKainPcs > 0 && gradeBJahitPcs > 0) {
    const nonTailor: GradeBReasonCode =
      params.gradeBReason &&
      params.gradeBReason !== 'kesalahan_penjahit' &&
      !(params.gradeBReason === 'lainnya' && customIsTailor)
        ? params.gradeBReason
        : 'cacat_kain_supplier';
    const tailorReason: GradeBReasonCode =
      params.gradeBReason === 'lainnya' && customIsTailor ? 'lainnya' : 'kesalahan_penjahit';
    buckets.push({ reason: nonTailor, qtyPcs: gradeBKainPcs }, { reason: tailorReason, qtyPcs: gradeBJahitPcs });
  } else if (gradeBJahitPcs > 0) {
    buckets.push({ reason: params.gradeBReason ?? 'kesalahan_penjahit', qtyPcs: gradeBJahitPcs });
  } else if (gradeBKainPcs > 0) {
    buckets.push({ reason: params.gradeBReason ?? 'cacat_kain_supplier', qtyPcs: gradeBKainPcs });
  }

  const normalized: GradeBReasonBreakdown = {};
  for (const b of buckets) normalized[b.reason] = (normalized[b.reason] ?? 0) + b.qtyPcs;
  const primaryReason: GradeBReasonCode | undefined =
    buckets.length === 1
      ? buckets[0].reason
      : buckets.some((b) => b.reason === 'kesalahan_penjahit')
        ? 'kesalahan_penjahit'
        : customIsTailor && buckets.some((b) => b.reason === 'lainnya')
          ? 'lainnya'
          : buckets[0]?.reason;

  return {
    ok: true,
    gradeBKainPcs,
    gradeBJahitPcs,
    totalGradeB: gradeBKainPcs + gradeBJahitPcs,
    buckets,
    normalizedBreakdown: buckets.length > 0 ? normalized : undefined,
    primaryReason,
  };
}

export function buildQcGradeBSewingRows(params: {
  buckets: readonly GradeBReasonBucket[];
  qcId: string;
  spkId: string;
  spkMotifId: string;
  modelId: string;
  workerId: string;
  titikKancing: number;
  sewRate: number;
  cleanGradeBNote?: string;
  gradeBCustomReasonLabel?: string;
  gradeBCustomIsTailorFault?: boolean;
  settings?: Pick<CompanySettings, 'gradeBTailorFaultReductionPct' | 'gradeBNonFaultReductionPct'>;
  timestampMs: number;
  salt: string;
  nowIso: string;
}): PieceRateLedgerRow[] {
  return params.buckets.map((bucket, idx) => {
    const isTailorFault =
      bucket.reason === 'kesalahan_penjahit' ||
      (bucket.reason === 'lainnya' && params.gradeBCustomIsTailorFault === true);
    const sewPct = isTailorFault
      ? (params.settings?.gradeBTailorFaultReductionPct ?? 20)
      : (params.settings?.gradeBNonFaultReductionPct ?? 0);
    const sewAdj = sewPct > 0 ? -Math.round((bucket.qtyPcs * params.sewRate * sewPct) / 100) : 0;
    const cleanCustomLabel =
      bucket.reason === 'lainnya' ? params.gradeBCustomReasonLabel?.trim() || undefined : undefined;
    const reasonLabel = formatGradeBReasonText(bucket.reason, cleanCustomLabel);
    const sewAdjNote = isTailorFault
      ? `Ada penyesuaian karena ada hasil jahitan Grade B (${reasonLabel}${params.cleanGradeBNote ? ` — ${params.cleanGradeBNote}` : ''})`
      : sewPct > 0
        ? `Ada penyesuaian karena hasil Grade B (${reasonLabel})`
        : `Grade B — ${reasonLabel} (bukan kesalahan penjahit)`;
    const rowId =
      params.buckets.length === 1
        ? `prl-${params.timestampMs}-${params.salt}-sewB`
        : `prl-${params.timestampMs}-${params.salt}-sewB-${bucket.reason}-${idx}`;
    return {
      id: rowId,
      qcInspectionId: params.qcId,
      spkId: params.spkId,
      spkMotifId: params.spkMotifId,
      modelId: params.modelId,
      workerId: params.workerId,
      roleCategory: 'sewing',
      gradeAttributed: 'B',
      qtyPcs: bucket.qtyPcs,
      titikKancing: params.titikKancing,
      unitRateRp: params.sewRate,
      adjustmentRp: sewAdj,
      adjustmentNote: sewAdjNote,
      gradeBReason: bucket.reason,
      ...(params.cleanGradeBNote ? { gradeBReasonNote: params.cleanGradeBNote } : {}),
      ...(cleanCustomLabel ? { gradeBCustomReasonLabel: cleanCustomLabel } : {}),
      needsTailorFaultAdjustment: isTailorFault,
      grossPayRp: computePieceRateGrossRp({
        roleCategory: 'sewing',
        qtyPcs: bucket.qtyPcs,
        titikKancing: params.titikKancing,
        unitRateRp: params.sewRate,
        adjustmentRp: sewAdj,
      }),
      status: 'unpaid',
      earnedAt: params.nowIso,
    };
  });
}

export interface GradeBBucketCursor {
  bucketIdx: number;
  usedInBucketPcs: number;
}

export function splitButtoningGradeBSliceByReasons(
  sliceQtyPcs: number,
  buckets: readonly GradeBReasonBucket[],
  cursor: GradeBBucketCursor,
): GradeBReasonBucket[] {
  let remaining = sliceQtyPcs;
  const parts: GradeBReasonBucket[] = [];
  while (remaining > 0 && cursor.bucketIdx < buckets.length) {
    const cur = buckets[cursor.bucketIdx];
    const avail = Math.max(0, cur.qtyPcs - cursor.usedInBucketPcs);
    if (avail <= 0) {
      cursor.bucketIdx += 1;
      cursor.usedInBucketPcs = 0;
      continue;
    }
    const take = Math.min(remaining, avail);
    parts.push({ reason: cur.reason, qtyPcs: take });
    remaining -= take;
    cursor.usedInBucketPcs += take;
    if (cursor.usedInBucketPcs >= cur.qtyPcs) {
      cursor.bucketIdx += 1;
      cursor.usedInBucketPcs = 0;
    }
  }
  if (remaining > 0) {
    parts.push({ reason: buckets[buckets.length - 1]?.reason ?? 'cacat_kain_supplier', qtyPcs: remaining });
  }
  return parts;
}

export function formatQcGradeBBreakdownLabel(
  qc: Pick<QcInspection, 'gradeBReason' | 'gradeBReasonBreakdown' | 'gradeBCustomReasonLabel'>,
): string | null {
  const labelOf = (r: GradeBReasonCode) => formatGradeBReasonText(r, qc.gradeBCustomReasonLabel);
  if (qc.gradeBReasonBreakdown) {
    const entries = GRADE_B_ALL_REASONS.map((r) => ({ reason: r, qty: qc.gradeBReasonBreakdown?.[r] ?? 0 })).filter((e) => e.qty > 0);
    if (entries.length >= 2) return entries.map((e) => `${labelOf(e.reason)}: ${e.qty} Pcs`).join(' • ');
    if (entries.length === 1) return labelOf(entries[0].reason);
  }
  return qc.gradeBReason ? labelOf(qc.gradeBReason) : null;
}

export function buildPayrollGradeBBenchmarkHint(
  row: PieceRateLedgerRow,
  settings?: Pick<CompanySettings, 'gradeBTailorFaultReductionPct' | 'gradeBNonFaultReductionPct' | 'gradeBButtonReductionPct'>,
): string | null {
  if (row.gradeAttributed !== 'B') return null;
  const reasonText = row.gradeBReason
    ? formatGradeBReasonText(row.gradeBReason, row.gradeBCustomReasonLabel)
    : 'Alasan belum tercatat';
  const tailorPct = settings?.gradeBTailorFaultReductionPct ?? 20;
  const nonFaultPct = settings?.gradeBNonFaultReductionPct ?? 0;
  const btnPct = settings?.gradeBButtonReductionPct ?? 10;
  const tailorStr = tailorPct > 0 ? `-${tailorPct}%` : '0%';
  const nonFaultStr = nonFaultPct > 0 ? `-${nonFaultPct}%` : '0%';
  const btnStr = btnPct > 0 ? `-${btnPct}%` : '0%';
  return row.roleCategory === 'sewing'
    ? `Alasan: ${reasonText} • Patokan kesalahan penjahit ${tailorStr} | Non-penjahit ${nonFaultStr}`
    : `Alasan: ${reasonText} • Patokan op. kancing ${btnStr} | Patokan kesalahan penjahit ${tailorStr} | Non-penjahit ${nonFaultStr}`;
}

export type GradeBRuleFieldKey = 'tailorFault' | 'nonFault' | 'button';

const GRADE_B_RULE_FIELD_LABELS: Record<GradeBRuleFieldKey, string> = {
  tailorFault: '% Pengurangan Kesalahan Penjahit',
  nonFault: '% Grade B Habis Bahan / Non-Penjahit',
  button: '% Grade B Operator Kancing',
};

export function parseGradeBPercentInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(trimmed)) return null;
  const parsed = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) return null;
  return Math.round(parsed * 100) / 100;
}

export function validateGradeBRuleDrafts(drafts: {
  tailorFault: string;
  nonFault: string;
  button: string;
}) {
  const keys: readonly GradeBRuleFieldKey[] = ['tailorFault', 'nonFault', 'button'];
  const parsedMap: Partial<Record<GradeBRuleFieldKey, number>> = {};
  const invalidKeys: GradeBRuleFieldKey[] = [];
  for (const key of keys) {
    const val = parseGradeBPercentInput(drafts[key]);
    if (val === null) invalidKeys.push(key);
    else parsedMap[key] = val;
  }
  if (invalidKeys.length > 0) {
    const invalidLabels = invalidKeys.map((k) => GRADE_B_RULE_FIELD_LABELS[k]);
    return {
      ok: false as const,
      invalidKeys,
      message: `Persentase tidak valid pada ${invalidLabels.join(', ')}. Masukkan angka 0 sampai 100 (tanpa huruf); aturan sebelumnya tetap dipertahankan.`,
    };
  }
  return {
    ok: true as const,
    invalidKeys: [] as GradeBRuleFieldKey[],
    values: {
      gradeBTailorFaultReductionPct: parsedMap.tailorFault!,
      gradeBNonFaultReductionPct: parsedMap.nonFault!,
      gradeBButtonReductionPct: parsedMap.button!,
    },
  };
}

function hasTailorFaultFlag(row: PieceRateLedgerRow): boolean {
  if (row.gradeAttributed !== 'B') return false;
  if (row.needsTailorFaultAdjustment === true) return true;
  if (row.needsTailorFaultAdjustment === false) return false;
  return row.roleCategory === 'sewing' && row.gradeBReason === 'kesalahan_penjahit';
}

export function isTailorFaultPendingAdjustment(row: PieceRateLedgerRow): boolean {
  return hasTailorFaultFlag(row) && row.adjustmentRp === 0;
}

export function isTailorFaultAdjusted(row: PieceRateLedgerRow): boolean {
  return hasTailorFaultFlag(row) && row.adjustmentRp !== 0;
}

export function formatPayrollGradeBReasonNote(
  row: Pick<PieceRateLedgerRow, 'gradeAttributed' | 'adjustmentRp' | 'gradeBReasonNote'>,
): string | undefined {
  if (!row.gradeBReasonNote) return undefined;
  if (row.gradeAttributed !== 'B' || row.adjustmentRp === 0) return row.gradeBReasonNote;
  return row.gradeBReasonNote
    .replace(/\(\s*belum dikoreksi potongan\s*\)/gi, '(sudah dikoreksi potongan)')
    .replace(/\bbelum dikoreksi potongan\b/gi, 'sudah dikoreksi potongan')
    .replace(/\(\s*belum dikoreksi\s*\)/gi, '(sudah dikoreksi)')
    .replace(/\bbelum dikoreksi\b/gi, 'sudah dikoreksi')
    .replace(/\(\s*perlu penyesuaian(?:\s+upah)?\s*\)/gi, '(sudah dikoreksi potongan)')
    .replace(/\bperlu penyesuaian upah\b/gi, 'sudah dikoreksi potongan');
}

export function buildPayrollZeroAdjustmentCaption(row: PieceRateLedgerRow): string | null {
  if (row.gradeAttributed !== 'B' || row.adjustmentRp !== 0) return null;
  if (hasTailorFaultFlag(row)) return 'Belum ada potongan (Rp 0)';
  return row.gradeBReason ? 'Tanpa potongan (0%)' : 'Belum ada koreksi (Rp 0)';
}
