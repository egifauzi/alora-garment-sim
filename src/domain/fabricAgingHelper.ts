import type { FabricRoll, FabricRollStatus } from '../types';
import { toWibDateKey } from '../utils/formatters';

export type FabricAgingTier = 'normal' | 'warning' | 'stale';
export type FabricAgingTone = 'neutral' | 'warning' | 'danger';

export interface FabricAgingMeta {
  ageDays: number;
  tier: FabricAgingTier;
  tone: FabricAgingTone;
  isHighlighted: boolean;
  statusLabel: 'Mulai Lama' | 'Stok Lama' | null;
  shortAgeLabel: string;
  badgeLabel: string;
}

export const ACTIVE_WAREHOUSE_AGING_STATUSES: ReadonlySet<FabricRollStatus> = new Set([
  'in_stock',
  'pending_scan_in',
  'menunggu_kembali_rak',
  'in_transit_warehouse',
]);

export function isRollEligibleForAgingHighlight(status: FabricRollStatus): boolean {
  return ACTIVE_WAREHOUSE_AGING_STATUSES.has(status);
}

function parseWibDateKeyToUtcMs(dateKey: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return Number.NaN;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/**
 * Computes fabric roll age in calendar days using `Asia/Jakarta` (`UTC+7`) dates.
 */
export function computeFabricAgeDays(
  receivedAt: string | undefined,
  now: Date | string = new Date(),
): number {
  if (!receivedAt || !receivedAt.trim()) return 0;
  const receivedTest = new Date(receivedAt);
  if (Number.isNaN(receivedTest.getTime()) && !/^\d{4}-\d{2}-\d{2}$/.test(receivedAt.trim())) {
    return 0;
  }
  const receivedKey = toWibDateKey(receivedAt);
  const nowKey = toWibDateKey(now);
  const receivedMs = parseWibDateKeyToUtcMs(receivedKey);
  const nowMs = parseWibDateKeyToUtcMs(nowKey);
  if (Number.isNaN(receivedMs) || Number.isNaN(nowMs)) return 0;
  return Math.max(0, Math.round((nowMs - receivedMs) / 86_400_000));
}

export function getFabricAgingMeta(
  roll: Pick<FabricRoll, 'receivedAt' | 'status'>,
  now: Date | string = new Date(),
): FabricAgingMeta {
  const ageDays = computeFabricAgeDays(roll.receivedAt, now);
  const shortAgeLabel = `Umur: ${ageDays} hari`;

  if (!isRollEligibleForAgingHighlight(roll.status)) {
    return {
      ageDays,
      tier: 'normal',
      tone: 'neutral',
      isHighlighted: false,
      statusLabel: null,
      shortAgeLabel,
      badgeLabel: shortAgeLabel,
    };
  }

  if (ageDays >= 60) {
    return {
      ageDays,
      tier: 'stale',
      tone: 'danger',
      isHighlighted: true,
      statusLabel: 'Stok Lama',
      shortAgeLabel,
      badgeLabel: `${shortAgeLabel} • Stok Lama`,
    };
  }

  if (ageDays >= 30) {
    return {
      ageDays,
      tier: 'warning',
      tone: 'warning',
      isHighlighted: true,
      statusLabel: 'Mulai Lama',
      shortAgeLabel,
      badgeLabel: `${shortAgeLabel} • Mulai Lama`,
    };
  }

  return {
    ageDays,
    tier: 'normal',
    tone: 'neutral',
    isHighlighted: false,
    statusLabel: null,
    shortAgeLabel,
    badgeLabel: shortAgeLabel,
  };
}
