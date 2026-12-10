import type { FabricMotif, FabricRoll, ProductionSpk } from '../types';
import { normalizeQrPayload } from './formatters';
import type { ScanFailureEvent } from './scanAudio';

export interface KnownQrCatalogSources {
  fabricRolls?: readonly Pick<FabricRoll, 'qrCode'>[];
  fgBatches?: readonly { batchQr: string }[];
  fgUnits?: readonly { unitQr: string }[];
  inventoryItems?: readonly { skuCode: string }[];
}

export function stripKnownQrPrefix(normalized: string): string {
  if (normalized.startsWith('ROLL')) return normalized.slice(4).replace(/^-+/, '');
  if (normalized.startsWith('FG')) return normalized.slice(2).replace(/^-+/, '');
  return normalized;
}

export function buildKnownQrCatalogSet(sources: KnownQrCatalogSources): Set<string> {
  const known = new Set<string>();
  for (const roll of sources.fabricRolls ?? []) {
    const code = normalizeQrPayload(roll.qrCode);
    if (code) known.add(code);
  }
  for (const batch of sources.fgBatches ?? []) {
    const code = normalizeQrPayload(batch.batchQr);
    if (code) known.add(code);
  }
  for (const unit of sources.fgUnits ?? []) {
    const code = normalizeQrPayload(unit.unitQr);
    if (code) known.add(code);
  }
  for (const item of sources.inventoryItems ?? []) {
    const code = normalizeQrPayload(item.skuCode);
    if (code) known.add(code);
  }
  return known;
}

export function isKnownCatalogQr(
  rawOrNormalized: string,
  knownCatalogQrs?: ReadonlySet<string>,
): boolean {
  if (!knownCatalogQrs || knownCatalogQrs.size === 0) return false;
  const clean = normalizeQrPayload(rawOrNormalized);
  if (!clean) return false;
  if (knownCatalogQrs.has(clean)) return true;
  const stripped = stripKnownQrPrefix(clean);
  return stripped !== clean && knownCatalogQrs.has(stripped);
}

/**
 * Distinguishes a swapped/wrong Alora item (`wrong_item`) from a completely
 * unregistered or malformed barcode (`invalid_qr`).
 */
export function classifyUnmatchedQrFailure(
  rawOrNormalized: string,
  knownCatalogQrs?: ReadonlySet<string>,
): 'wrong_item' | 'invalid_qr' {
  return isKnownCatalogQr(rawOrNormalized, knownCatalogQrs) ? 'wrong_item' : 'invalid_qr';
}

export interface GelarRollScanValidationResult {
  valid: boolean;
  roll?: FabricRoll;
  label?: string;
  errorMessage?: string;
  failureKind?: ScanFailureEvent;
}

export function validateGelarRollScan(params: {
  rawCode: string;
  activeSpkCode?: string;
  eligibleRolls: readonly FabricRoll[];
  allFabricRolls: readonly FabricRoll[];
  selectedIds?: ReadonlySet<string>;
  motifMap: ReadonlyMap<string, FabricMotif>;
  spks: readonly ProductionSpk[];
  knownCatalogQrs?: ReadonlySet<string>;
}): GelarRollScanValidationResult {
  const clean = normalizeQrPayload(params.rawCode);
  if (!clean) {
    return { valid: false, failureKind: 'invalid_qr', errorMessage: 'Kode QR kosong.' };
  }

  const found = params.eligibleRolls.find((r) => normalizeQrPayload(r.qrCode) === clean);
  if (found) {
    if (params.selectedIds?.has(found.id)) {
      return {
        valid: false,
        roll: found,
        failureKind: 'duplicate',
        errorMessage: `Roll ${found.qrCode} sudah masuk daftar hasil gelar.`,
      };
    }
    const motif = params.motifMap.get(found.motifId);
    return {
      valid: true,
      roll: found,
      label: `${motif?.motifName ?? found.motifId} (${found.yardInitial} yd)`,
    };
  }

  const otherRoll = params.allFabricRolls.find((r) => normalizeQrPayload(r.qrCode) === clean);
  if (otherRoll) {
    const otherSpk = otherRoll.spkId
      ? params.spks.find((s) => s.id === otherRoll.spkId)?.spkCode
      : undefined;
    const contextHint = otherSpk ? `tercatat di ${otherSpk}` : `status ${otherRoll.status}`;
    return {
      valid: false,
      failureKind: 'wrong_item',
      errorMessage: `QR ${clean} bukan roll utuh aktif meja gelar ${params.activeSpkCode ?? ''} (${contextHint}).`,
    };
  }

  if (isKnownCatalogQr(clean, params.knownCatalogQrs)) {
    return {
      valid: false,
      failureKind: 'wrong_item',
      errorMessage: `Kode QR ${clean} adalah item gudang lain (bukan roll kain meja gelar).`,
    };
  }

  return {
    valid: false,
    failureKind: 'invalid_qr',
    errorMessage: `QR ${clean} tidak terdaftar di antrean meja gelar ${params.activeSpkCode ?? ''}.`,
  };
}
