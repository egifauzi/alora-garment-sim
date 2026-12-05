export type StorageQuotaLevel = 'safe' | 'warning' | 'critical';

export interface StorageQuotaSnapshot {
  usedBytes: number;
  quotaBytes: number;
  usagePercent: number;
  level: StorageQuotaLevel;
}

export const DEFAULT_LOCAL_STORAGE_QUOTA_BYTES = 5 * 1024 * 1024;
const WARNING_THRESHOLD_PERCENT = 75;
const CRITICAL_THRESHOLD_PERCENT = 90;

function utf8ByteLength(text: string): number {
  return typeof TextEncoder !== 'undefined'
    ? new TextEncoder().encode(text).length
    : text.length;
}

function readWindowLocalStorageBytes(): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  try {
    let total = 0;
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      total += utf8ByteLength(key) + utf8ByteLength(window.localStorage.getItem(key) ?? '');
    }
    return total;
  } catch {
    return 0;
  }
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

export function measureLocalStorageQuota(
  serializedPayload?: string,
  quotaBytes = DEFAULT_LOCAL_STORAGE_QUOTA_BYTES
): StorageQuotaSnapshot {
  const safeQuota = Math.max(1, quotaBytes);
  const usedBytes =
    serializedPayload !== undefined
      ? utf8ByteLength(serializedPayload)
      : readWindowLocalStorageBytes();
  const rawPercent = (usedBytes / safeQuota) * 100;
  const usagePercent = Math.round(rawPercent * 10) / 10;
  const level: StorageQuotaLevel =
    rawPercent >= CRITICAL_THRESHOLD_PERCENT
      ? 'critical'
      : rawPercent >= WARNING_THRESHOLD_PERCENT
      ? 'warning'
      : 'safe';
  return { usedBytes, quotaBytes: safeQuota, usagePercent, level };
}

export function persistLocalStorageJson(
  key: string,
  payload: unknown
): { ok: boolean; quotaExceeded: boolean; snapshot: StorageQuotaSnapshot } {
  const serialized = JSON.stringify(payload);
  const snapshot = measureLocalStorageQuota(serialized);
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ok: true, quotaExceeded: false, snapshot };
  }
  try {
    window.localStorage.setItem(key, serialized);
    return { ok: true, quotaExceeded: false, snapshot };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      return { ok: false, quotaExceeded: true, snapshot: { ...snapshot, level: 'critical' } };
    }
    return { ok: false, quotaExceeded: false, snapshot };
  }
}
