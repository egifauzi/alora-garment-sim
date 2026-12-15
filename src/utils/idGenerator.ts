import { normalizeQrPayload } from './formatters';

const ALPHANUM = '0123456789abcdefghijklmnopqrstuvwxyz';
const MONOTONIC_MOD = 1_679_616; // 36^4
let monotonicSeq = 0;

function nextMonotonicBase36(): string {
  monotonicSeq = (monotonicSeq + 1) % MONOTONIC_MOD;
  return monotonicSeq.toString(36).padStart(4, '0');
}

function randomAlphaNum(length = 6): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    cryptoObj.getRandomValues(bytes);
    let out = '';
    for (let i = 0; i < length; i++) {
      out += ALPHANUM[bytes[i] % ALPHANUM.length];
    }
    return out;
  }
  let out = '';
  while (out.length < length) {
    out += Math.random().toString(36).slice(2);
  }
  return out.slice(0, length);
}

/**
 * Generates a collision-safe nonce for per-draft idempotency keys (e.g. morning vs evening QC).
 */
export function createCollisionSafeNonce(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return `${cryptoObj.randomUUID()}-${nextMonotonicBase36()}`;
  }
  return `${Date.now().toString(36)}-${nextMonotonicBase36()}-${randomAlphaNum(8)}`;
}

/**
 * Builds the canonical Final QC draft idempotency key from assignment ID + session nonce.
 */
export function buildQcDraftIdempotencyKey(assignmentId: string, draftNonce: string): string {
  return `qc-draft-${assignmentId}-${draftNonce}`;
}

/**
 * Generates a unique entity ID that remains collision-free even across thousands of
 * synchronous calls within the same millisecond (`Date.now()` frozen or burst loop).
 */
export function createUniqueEntityId(
  prefix: string,
  existingIds?: ReadonlySet<string>
): string {
  const cleanPrefix = prefix.trim() || 'ent';
  for (let attempt = 0; attempt < 32; attempt++) {
    const candidate = `${cleanPrefix}-${Date.now()}-${nextMonotonicBase36()}-${randomAlphaNum(4)}`;
    if (!existingIds || !existingIds.has(candidate)) {
      return candidate;
    }
  }
  return `${cleanPrefix}-${Date.now()}-${nextMonotonicBase36()}-${randomAlphaNum(10)}`;
}

/**
 * Allocates the next collision-free uppercase Finished Goods Batch QR (`ALR-B-XXXXX`, <= 18 chars).
 */
export function allocateNextFgBatchQr(
  existingBatches: ReadonlyArray<{ batchQr: string }>
): { seq: number; batchQr: string } {
  const used = new Set(existingBatches.map((b) => normalizeQrPayload(b.batchQr)));
  let maxSeq = 0;
  for (const qr of used) {
    const match = /^ALR-B-(\d+)$/.exec(qr);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
    }
  }
  let seq = Math.max(existingBatches.length + 101, maxSeq + 1);
  let batchQr = normalizeQrPayload(`ALR-B-${String(seq).padStart(5, '0')}`);
  while (used.has(batchQr)) {
    seq += 1;
    batchQr = normalizeQrPayload(`ALR-B-${String(seq).padStart(5, '0')}`);
  }
  return { seq, batchQr };
}

/**
 * Allocates `count` collision-free uppercase Per-Pcs Polybag Unit QRs (`ALR-U-...`, <= 18 chars).
 */
export function allocateNextFgUnitQrs(
  existingUnits: ReadonlyArray<{ unitQr: string }>,
  batchSeq: number,
  count: number
): string[] {
  const used = new Set(existingUnits.map((u) => normalizeQrPayload(u.unitQr)));
  const batchPrefix = String(Math.max(1, batchSeq)).padStart(3, '0');
  const allocated: string[] = [];
  let unitSeq = 1;
  for (let i = 0; i < count; i++) {
    let candidate = normalizeQrPayload(`ALR-U-${batchPrefix}${String(unitSeq).padStart(4, '0')}`);
    while (used.has(candidate)) {
      unitSeq += 1;
      candidate = normalizeQrPayload(`ALR-U-${batchPrefix}${String(unitSeq).padStart(4, '0')}`);
    }
    used.add(candidate);
    allocated.push(candidate);
    unitSeq += 1;
  }
  return allocated;
}

const MAX_CANONICAL_ROLL_SEQ = 999_999_999_999;

/**
 * Allocates `count` collision-free uppercase Raw Fabric Roll QRs (`ALR-R-XXXXXX`, <= 18 chars).
 */
export function allocateNextRollQrs(
  existingRolls: ReadonlyArray<{ qrCode: string }>,
  count: number
): string[] {
  const used = new Set(existingRolls.map((r) => normalizeQrPayload(r.qrCode)));
  let maxSeq = 0;
  for (const qr of used) {
    const match = /^ALR-R-(\d{1,12})$/.exec(qr);
    if (!match) continue;
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed <= MAX_CANONICAL_ROLL_SEQ && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }
  let seq = Math.max(existingRolls.length + 1, maxSeq + 1);
  if (seq > MAX_CANONICAL_ROLL_SEQ) seq = 1;
  const allocated: string[] = [];
  for (let i = 0; i < count; i++) {
    let candidate = normalizeQrPayload(`ALR-R-${String(seq).padStart(6, '0')}`);
    while (used.has(candidate)) {
      seq = seq >= MAX_CANONICAL_ROLL_SEQ ? 1 : seq + 1;
      candidate = normalizeQrPayload(`ALR-R-${String(seq).padStart(6, '0')}`);
    }
    used.add(candidate);
    allocated.push(candidate);
    seq = seq >= MAX_CANONICAL_ROLL_SEQ ? 1 : seq + 1;
  }
  return allocated;
}

/**
 * Allocates the next collision-free sequential document code (SPK, SJR, PAY, etc.).
 */
export function allocateNextSequentialCode(
  existingCodes: ReadonlyArray<string>,
  formatCode: (seq: number) => string,
  initialSeq: number
): { seq: number; code: string } {
  const used = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  let seq = Math.max(1, Math.floor(initialSeq));
  let code = formatCode(seq);
  while (used.has(code.trim().toUpperCase())) {
    seq += 1;
    code = formatCode(seq);
  }
  return { seq, code };
}
