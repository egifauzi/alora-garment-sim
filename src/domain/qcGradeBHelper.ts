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
] as const;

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
}): ResolvedQcGradeBBuckets {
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
    const gradeBKainPcs = (bd.cacat_kain_supplier ?? 0) + (bd.habis_bahan ?? 0) + (bd.rework ?? 0);
    const gradeBJahitPcs = bd.kesalahan_penjahit ?? 0;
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
        : gradeBJahitPcs > 0
          ? 'kesalahan_penjahit'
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
      params.gradeBReason && params.gradeBReason !== 'kesalahan_penjahit'
        ? params.gradeBReason
        : 'cacat_kain_supplier';
    buckets.push({ reason: nonTailor, qtyPcs: gradeBKainPcs }, { reason: 'kesalahan_penjahit', qtyPcs: gradeBJahitPcs });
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
  settings?: Pick<CompanySettings, 'gradeBTailorFaultReductionPct' | 'gradeBNonFaultReductionPct'>;
  timestampMs: number;
  salt: string;
  nowIso: string;
}): PieceRateLedgerRow[] {
  return params.buckets.map((bucket, idx) => {
    const isTailorFault = bucket.reason === 'kesalahan_penjahit';
    const sewPct = isTailorFault
      ? (params.settings?.gradeBTailorFaultReductionPct ?? 20)
      : (params.settings?.gradeBNonFaultReductionPct ?? 0);
    const sewAdj = sewPct > 0 ? -Math.round((bucket.qtyPcs * params.sewRate * sewPct) / 100) : 0;
    const reasonLabel = GRADE_B_REASON_LABELS[bucket.reason];
    const sewAdjNote = isTailorFault
      ? `Ada penyesuaian karena ada hasil jahitan Grade B (Kesalahan penjahit${params.cleanGradeBNote ? ` — ${params.cleanGradeBNote}` : ''})`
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
  qc: Pick<QcInspection, 'gradeBReason' | 'gradeBReasonBreakdown'>,
): string | null {
  if (qc.gradeBReasonBreakdown) {
    const entries = GRADE_B_ALL_REASONS.map((r) => ({ reason: r, qty: qc.gradeBReasonBreakdown?.[r] ?? 0 })).filter((e) => e.qty > 0);
    if (entries.length >= 2) return entries.map((e) => `${GRADE_B_REASON_LABELS[e.reason]}: ${e.qty} Pcs`).join(' • ');
    if (entries.length === 1) return GRADE_B_REASON_LABELS[entries[0].reason];
  }
  return qc.gradeBReason ? GRADE_B_REASON_LABELS[qc.gradeBReason] : null;
}

export function buildPayrollGradeBBenchmarkHint(
  row: PieceRateLedgerRow,
  settings?: Pick<CompanySettings, 'gradeBTailorFaultReductionPct' | 'gradeBNonFaultReductionPct' | 'gradeBButtonReductionPct'>,
): string | null {
  if (row.gradeAttributed !== 'B') return null;
  const reasonText = row.gradeBReason ? GRADE_B_REASON_LABELS[row.gradeBReason] : 'Alasan belum tercatat';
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

export function buildPayrollZeroAdjustmentCaption(row: PieceRateLedgerRow): string | null {
  if (row.gradeAttributed !== 'B' || row.adjustmentRp !== 0) return null;
  const isTailorFault =
    row.needsTailorFaultAdjustment === true ||
    (row.needsTailorFaultAdjustment !== false && row.roleCategory === 'sewing' && row.gradeBReason === 'kesalahan_penjahit');
  if (isTailorFault) return 'Belum ada potongan (Rp 0)';
  return row.gradeBReason ? 'Tanpa potongan (0%)' : 'Belum ada koreksi (Rp 0)';
}
