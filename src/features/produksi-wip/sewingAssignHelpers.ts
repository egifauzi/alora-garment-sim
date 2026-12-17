import type { FabricMotif, GarmentSize, ProductionSpk, SewingAssignment, SpkMotifItem } from '../../types';
import { getRemainingSewingQuota } from '../../domain/quotaGuards';
import type { SizeCountMap } from '../../domain/sewingSizeQuotaHelper';
import type { AloraSelectOption } from '../../components/shared';

export function buildSewingMotifSelectOptions(params: {
  activeSewingMotifs: readonly SpkMotifItem[];
  spks: readonly ProductionSpk[];
  fabricMotifs: readonly FabricMotif[];
  sewingAssignments: readonly SewingAssignment[];
}): AloraSelectOption[] {
  const { activeSewingMotifs, spks, fabricMotifs, sewingAssignments } = params;
  return activeSewingMotifs.map((sm) => {
    const spk = spks.find((x) => x.id === sm.spkId);
    const m = fabricMotifs.find((x) => x.id === sm.motifId);
    const rem = getRemainingSewingQuota(sm, sewingAssignments);
    return {
      value: sm.id,
      label: `${spk?.spkCode ?? ''} - ${m?.motifName ?? sm.motifId}`,
      sublabel: m?.colorVariant,
      badge: `Sisa ${rem} Pcs`,
      thumbnailSrc: m?.photoUrl,
      thumbnailAlt: m?.motifName,
      thumbnailColorHint: m?.colorVariant,
      showThumbnail: true,
    };
  });
}

function toPosInt(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function buildFillAllSizeBreakdown(
  sizes: readonly GarmentSize[],
  capsBySize: SizeCountMap | undefined,
  totalCap: number,
): SizeCountMap {
  let remaining = toPosInt(totalCap);
  const next: SizeCountMap = {};
  if (remaining <= 0) return next;
  if (!capsBySize) {
    if (sizes.length === 1) next[sizes[0]] = remaining;
    return next;
  }
  for (const sz of sizes) {
    if (remaining <= 0) break;
    const cap = toPosInt(capsBySize[sz]);
    if (cap <= 0) continue;
    const take = Math.min(cap, remaining);
    if (take > 0) {
      next[sz] = take;
      remaining -= take;
    }
  }
  return next;
}

export interface SizeDraftSummary {
  normalized: SizeCountMap;
  totalSelectedPcs: number;
  perSizeValid: boolean;
  isValid: boolean;
}

export function summarizeSizeDraft(
  value: SizeCountMap,
  sizes: readonly GarmentSize[],
  capsBySize: SizeCountMap | undefined,
  totalCap: number,
): SizeDraftSummary {
  const safeTotalCap = toPosInt(totalCap);
  const normalized: SizeCountMap = {};
  let totalSelectedPcs = 0;
  let perSizeValid = true;
  for (const sz of sizes) {
    const qty = toPosInt(value[sz]);
    if (qty > 0) {
      normalized[sz] = qty;
      totalSelectedPcs += qty;
      if (capsBySize !== undefined && qty > toPosInt(capsBySize[sz])) {
        perSizeValid = false;
      }
    }
  }
  return {
    normalized,
    totalSelectedPcs,
    perSizeValid,
    isValid: totalSelectedPcs > 0 && totalSelectedPcs <= safeTotalCap && perSizeValid,
  };
}
