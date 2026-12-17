import type { AloraSelectOption, PreviewSwatchItem } from '../components/shared';
import { resolveActualFabricRollLocation } from './actualLocationResolver';
import type { FabricMotif, FabricRoll, MasterModel, ProductionSpk, SpkMotifItem } from '../types';
import { formatQty } from '../utils/formatters';

export function buildSpkPreviewSwatches(params: {
  spkId: string;
  spkMotifs: readonly SpkMotifItem[];
  motifMap: ReadonlyMap<string, FabricMotif>;
  fabricRolls?: readonly FabricRoll[];
}): PreviewSwatchItem[] {
  const rows = params.spkMotifs.filter((sm) => sm.spkId === params.spkId && !sm.droppedAt);
  return rows.map((sm) => {
    const motif = params.motifMap.get(sm.motifId);
    let meta = `Target ${sm.targetRolls} Roll`;
    if (params.fabricRolls) {
      const issued = params.fabricRolls.filter(
        (r) =>
          r.spkId === params.spkId &&
          r.motifId === sm.motifId &&
          (r.status === 'issued_to_cutting' || r.status === 'consumed_in_spk'),
      ).length;
      const rackOnly = params.fabricRolls.filter(
        (r) => r.motifId === sm.motifId && r.status === 'in_stock',
      );
      const floorReady = params.fabricRolls.filter(
        (r) =>
          r.motifId === sm.motifId &&
          (r.status === 'menunggu_kembali_rak' || r.status === 'ditahan_meja_gelar'),
      );
      const readyYards = [...rackOnly, ...floorReady].reduce((sum, r) => sum + r.yardInitial, 0);
      const availNote =
        floorReady.length > 0
          ? `Rak ${rackOnly.length} + Produksi ${floorReady.length} Roll`
          : `Rak ${rackOnly.length} Roll`;
      meta = `Keluar ${issued}/${sm.targetRolls} Roll • ${availNote} (${formatQty(readyYards, 'yd')})`;
    }
    return {
      src: motif?.photoUrl || undefined,
      code: motif?.motifCode ?? sm.motifId,
      name: motif?.motifName ?? sm.motifId,
      colorVariant: motif?.colorVariant,
      meta,
    };
  });
}

export function buildRichSpkSelectOption(params: {
  spk: ProductionSpk;
  model?: MasterModel;
  spkMotifs: readonly SpkMotifItem[];
  motifMap: ReadonlyMap<string, FabricMotif>;
  fabricRolls?: readonly FabricRoll[];
}): AloraSelectOption {
  const { spk, model, spkMotifs, motifMap, fabricRolls } = params;
  const motifSwatches = buildSpkPreviewSwatches({
    spkId: spk.id,
    spkMotifs,
    motifMap,
    fabricRolls,
  });
  const firstWithPhoto = motifSwatches.find((s) => Boolean(s.src)) ?? motifSwatches[0];
  const motifSummary = motifSwatches
    .map((s) => (s.colorVariant ? `${s.name} (${s.colorVariant})` : s.name))
    .join(' • ');
  const totalTargetRolls = spkMotifs
    .filter((sm) => sm.spkId === spk.id && !sm.droppedAt)
    .reduce((sum, sm) => sum + sm.targetRolls, 0);
  const motifBadge = totalTargetRolls > 0 ? `${motifSwatches.length} Motif` : undefined;
  const badge = spk.isUrgent
    ? (motifBadge ? `Urgent • ${motifBadge}` : 'Urgent')
    : motifBadge;

  return {
    value: spk.id,
    entityKind: 'spk',
    label: `${spk.spkCode} — ${model?.modelName ?? spk.modelId}`,
    sublabel: motifSummary || undefined,
    badge,
    thumbnailSrc: model?.samplePhotoUrl || firstWithPhoto?.src,
    thumbnailAlt: model?.modelName ?? firstWithPhoto?.name ?? spk.spkCode,
    thumbnailColorHint: model?.category || firstWithPhoto?.colorVariant,
    thumbnailInitials: model?.modelCode ?? spk.spkCode,
    showThumbnail: true,
    motifSwatches,
    searchKeywords: [
      spk.spkCode,
      spk.isUrgent ? 'urgent po khusus prioritas' : '',
      model?.modelCode ?? '',
      model?.modelName ?? '',
      model?.category ?? '',
      spk.notes ?? '',
    ].join(' '),
  };
}

export function buildRichMotifSelectOption(
  motif: FabricMotif,
  fabricRolls?: readonly FabricRoll[],
): AloraSelectOption {
  const rackRolls = fabricRolls
    ? fabricRolls.filter(
        (r) =>
          r.motifId === motif.id &&
          (r.status === 'in_stock' || r.status === 'pending_scan_in'),
      )
    : [];
  const rackYards = rackRolls.reduce((sum, r) => sum + r.yardInitial, 0);
  const racks = Array.from(
    new Set(rackRolls.map((r) => resolveActualFabricRollLocation(r).currentLocation).filter(Boolean)),
  ).join(', ');
  const meta = fabricRolls
    ? `${rackRolls.length} Roll (${formatQty(rackYards, 'yd')})${racks ? ` • ${racks}` : ''}`
    : undefined;

  return {
    value: motif.id,
    entityKind: 'motif',
    label: `${motif.motifCode} — ${motif.motifName}`,
    sublabel: meta ? `${motif.colorVariant} • ${meta}` : motif.colorVariant,
    badge: fabricRolls ? `${rackRolls.length} Roll` : undefined,
    thumbnailSrc: motif.photoUrl,
    thumbnailAlt: motif.motifName,
    thumbnailColorHint: motif.colorVariant,
    thumbnailInitials: motif.motifCode,
    showThumbnail: true,
    previewFacts: fabricRolls
      ? [
          { label: 'Stok Rak', value: `${rackRolls.length} Roll (${formatQty(rackYards, 'yd')})` },
          { label: 'Batas Minimum', value: formatQty(motif.minStockYards, 'yd') },
          ...(racks ? [{ label: 'Lokasi Aktual', value: racks }] : []),
        ]
      : undefined,
    searchKeywords: `${motif.motifCode} ${motif.motifName} ${motif.colorVariant} ${racks}`,
  };
}
