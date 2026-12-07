import type { BadgeTone } from '../../components/shared';
import type { FabricMotif, FabricRoll, SpkMotifItem } from '../../types';
import { normalizeQrPayload } from '../../utils/formatters';

export type SpkMotifScanStatusCode =
  | 'over_target'
  | 'fulfilled'
  | 'rack_empty_short'
  | 'partial'
  | 'waiting';

export interface SpkMotifScanStatusSpec {
  code: SpkMotifScanStatusCode;
  label: string;
  tone: BadgeTone;
  remainingNeeded: number;
  overBy: number;
  rackNote: string;
  rackShortageWarning?: string;
}

export interface OverTargetMotifDetail {
  motifId: string;
  motifCode: string;
  motifName: string;
  photoUrl?: string;
  colorVariant?: string;
  targetRolls: number;
  currentlyIssued: number;
  incomingCount: number;
  projectedTotal: number;
  overBy: number;
}

export function countIssuedRollsForSpkMotif(
  fabricRolls: readonly FabricRoll[],
  spkId: string,
  motifId: string
): number {
  return fabricRolls.filter(
    (r) =>
      r.spkId === spkId &&
      r.motifId === motifId &&
      (r.status === 'issued_to_cutting' ||
        r.status === 'consumed_in_spk' ||
        r.yardUsedInSpk > 0)
  ).length;
}

export function evaluateSpkMotifScanStatus(params: {
  issuedCount: number;
  targetRolls: number;
  readyRackCount: number;
}): SpkMotifScanStatusSpec {
  const { issuedCount, targetRolls, readyRackCount } = params;
  const rackNote = `Sisa di rak: ${readyRackCount} roll`;

  if (issuedCount > targetRolls) {
    const overBy = issuedCount - targetRolls;
    return {
      code: 'over_target',
      label: `Melebihi Target (+${overBy} Roll)`,
      tone: 'warning',
      remainingNeeded: 0,
      overBy,
      rackNote,
    };
  }

  if (issuedCount === targetRolls) {
    return {
      code: 'fulfilled',
      label: 'Target Terpenuhi',
      tone: 'success',
      remainingNeeded: 0,
      overBy: 0,
      rackNote,
    };
  }

  const remainingNeeded = Math.max(0, targetRolls - issuedCount);

  if (readyRackCount === 0) {
    return {
      code: 'rack_empty_short',
      label: `Stok Rak Habis (Kurang ${remainingNeeded} Roll)`,
      tone: 'danger',
      remainingNeeded,
      overBy: 0,
      rackNote,
    };
  }

  const rackShortageWarning =
    readyRackCount < remainingNeeded
      ? `Stok rak (${readyRackCount} roll) kurang dari sisa kebutuhan (${remainingNeeded} roll)`
      : undefined;

  if (issuedCount > 0) {
    return {
      code: 'partial',
      label: `Sebagian (Kurang ${remainingNeeded} Roll)`,
      tone: 'info',
      remainingNeeded,
      overBy: 0,
      rackNote,
      rackShortageWarning,
    };
  }

  return {
    code: 'waiting',
    label: 'Menunggu Scan-Out',
    tone: 'neutral',
    remainingNeeded,
    overBy: 0,
    rackNote,
    rackShortageWarning,
  };
}

export function detectOverTargetScanOut(params: {
  spkId: string;
  qrCodes: readonly string[];
  spkMotifs: readonly SpkMotifItem[];
  fabricRolls: readonly FabricRoll[];
  fabricMotifs: readonly FabricMotif[];
}): OverTargetMotifDetail[] {
  const normalizedQrs = new Set(params.qrCodes.map(normalizeQrPayload).filter(Boolean));
  const incomingByMotif = new Map<string, number>();

  for (const roll of params.fabricRolls) {
    const isIssuableRoll =
      roll.status === 'in_stock' ||
      roll.status === 'menunggu_kembali_rak' ||
      roll.status === 'ditahan_meja_gelar' ||
      (roll.status === 'issued_to_cutting' && roll.spkId !== params.spkId);
    if (normalizedQrs.has(roll.qrCode) && isIssuableRoll) {
      incomingByMotif.set(roll.motifId, (incomingByMotif.get(roll.motifId) ?? 0) + 1);
    }
  }

  const motifMap = new Map(params.fabricMotifs.map((m) => [m.id, m]));
  const spkRows = params.spkMotifs.filter((sm) => sm.spkId === params.spkId);
  const details: OverTargetMotifDetail[] = [];

  for (const sm of spkRows) {
    const incomingCount = incomingByMotif.get(sm.motifId) ?? 0;
    if (incomingCount === 0) continue;
    const currentlyIssued = countIssuedRollsForSpkMotif(params.fabricRolls, params.spkId, sm.motifId);
    const projectedTotal = currentlyIssued + incomingCount;
    if (projectedTotal > sm.targetRolls) {
      const motif = motifMap.get(sm.motifId);
      details.push({
        motifId: sm.motifId,
        motifCode: motif?.motifCode ?? sm.motifId,
        motifName: motif?.motifName ?? sm.motifId,
        photoUrl: motif?.photoUrl,
        colorVariant: motif?.colorVariant,
        targetRolls: sm.targetRolls,
        currentlyIssued,
        incomingCount,
        projectedTotal,
        overBy: projectedTotal - sm.targetRolls,
      });
    }
  }

  return details;
}

export function buildScanOutSummaryToast(params: {
  spkCode: string;
  scannedCount: number;
  spkId: string;
  spkMotifs: readonly SpkMotifItem[];
  nextFabricRolls: readonly FabricRoll[];
  fabricMotifs: readonly FabricMotif[];
}): string {
  const motifMap = new Map(params.fabricMotifs.map((m) => [m.id, m]));
  const spkRows = params.spkMotifs.filter((sm) => sm.spkId === params.spkId);
  if (spkRows.length === 0) {
    return `${params.scannedCount} roll berhasil dikeluarkan ke Meja Gelar ${params.spkCode}.`;
  }

  const parts = spkRows.map((sm) => {
    const motif = motifMap.get(sm.motifId);
    const label = motif?.motifName ?? sm.motifId;
    const issued = countIssuedRollsForSpkMotif(params.nextFabricRolls, params.spkId, sm.motifId);
    if (issued > sm.targetRolls) {
      return `${label}: ${issued}/${sm.targetRolls} (+${issued - sm.targetRolls} ekstra)`;
    }
    if (issued === sm.targetRolls) {
      return `${label}: ${issued}/${sm.targetRolls} (Terpenuhi)`;
    }
    return `${label}: ${issued}/${sm.targetRolls} (Kurang ${sm.targetRolls - issued})`;
  });

  const allMet = spkRows.every(
    (sm) => countIssuedRollsForSpkMotif(params.nextFabricRolls, params.spkId, sm.motifId) >= sm.targetRolls
  );
  const anyOver = spkRows.some(
    (sm) => countIssuedRollsForSpkMotif(params.nextFabricRolls, params.spkId, sm.motifId) > sm.targetRolls
  );

  if (allMet && !anyOver) {
    return `${params.scannedCount} roll keluar ke ${params.spkCode}. Seluruh target roll SPK terpenuhi (${parts.join('; ')}).`;
  }
  return `${params.scannedCount} roll keluar ke ${params.spkCode}. Status: ${parts.join('; ')}.`;
}
