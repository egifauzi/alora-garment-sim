import type { FabricMotif, MasterModel } from '../../types';
import type { MotifDraftRow } from './SpkMotifRowsEditor';

export interface SpkCreateDraft {
  datasetEpoch: number;
  modelId: string;
  titikKancing: number;
  notes: string;
  motifRows: MotifDraftRow[];
}

let cachedDraft: SpkCreateDraft | null = null;

function cloneMotifRows(rows: readonly MotifDraftRow[]): MotifDraftRow[] {
  return rows.map((row) => ({
    rowKey: row.rowKey,
    motifId: row.motifId,
    targetRolls: row.targetRolls,
  }));
}

export function resolveSpkTitikFloor(model: MasterModel | undefined, candidate?: number): number {
  if (!model || model.closureType !== 'button') return 0;
  const raw = candidate !== undefined ? candidate : model.titikKancing;
  return Number.isFinite(raw) ? Math.max(1, Math.floor(raw)) : 1;
}

export function readSpkCreateDraft(datasetEpoch: number): SpkCreateDraft | null {
  if (!cachedDraft || cachedDraft.datasetEpoch !== datasetEpoch) return null;
  return {
    datasetEpoch: cachedDraft.datasetEpoch,
    modelId: cachedDraft.modelId,
    titikKancing: cachedDraft.titikKancing,
    notes: cachedDraft.notes,
    motifRows: cloneMotifRows(cachedDraft.motifRows),
  };
}

export function resolveInitialSpkCreateState(
  datasetEpoch: number,
  activeModels: readonly MasterModel[],
  activeMotifs: readonly FabricMotif[]
): Omit<SpkCreateDraft, 'datasetEpoch'> {
  const draft = readSpkCreateDraft(datasetEpoch);
  const matchedModel = draft
    ? activeModels.find((m) => m.id === draft.modelId) ?? activeModels[0]
    : activeModels[0];
  const validRows = draft?.motifRows.filter((r) => activeMotifs.some((m) => m.id === r.motifId));
  return {
    modelId: matchedModel?.id ?? '',
    titikKancing: resolveSpkTitikFloor(
      matchedModel,
      draft && matchedModel?.id === draft.modelId ? draft.titikKancing : undefined
    ),
    notes: draft?.notes ?? '',
    motifRows:
      validRows && validRows.length > 0
        ? validRows
        : activeMotifs[0]
          ? [{ rowKey: 'row-1', motifId: activeMotifs[0].id, targetRolls: 1 }]
          : [],
  };
}

export function writeSpkCreateDraft(draft: SpkCreateDraft): void {
  cachedDraft = {
    datasetEpoch: draft.datasetEpoch,
    modelId: draft.modelId,
    titikKancing: draft.titikKancing,
    notes: draft.notes,
    motifRows: cloneMotifRows(draft.motifRows),
  };
}

export function clearSpkCreateDraft(): void {
  cachedDraft = null;
}
