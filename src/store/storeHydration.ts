import { IS_DEV_PANEL_ENABLED } from '../config/runtimeMode';
import {
  createBlankAloraState,
  createInitialAloraState,
  createRichDemoAloraState,
  parseStrictBooleanFlag,
} from '../data/seedIndex';
import {
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
  SEED_WAREHOUSES,
} from '../data/seedWarehouses';
import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import type { AloraDataset, SimulationPreset, SimulationPresetId } from './storeTypes';

export const STORAGE_KEY = 'alora_garment_sim_v1';
export const SESSION_USER_KEY = 'alora_garment_user_v1';
export const DEV_SESSION_KEY = 'alora_garment_dev_v1';
export const PRESET_STORAGE_KEY = 'alora_garment_preset_v1';

export interface DatasetSwapState {
  dataset: AloraDataset;
  simulationPreset: SimulationPreset;
  datasetEpoch: number;
}

export function stampLegacyWarehouseAssignments(dataset: AloraDataset): AloraDataset {
  const defaultWhId = resolveDefaultWarehouseId(dataset.warehouses);
  return {
    ...dataset,
    fabricRolls: dataset.fabricRolls.map((r) =>
      r.warehouseId?.trim() ? r : { ...r, warehouseId: defaultWhId },
    ),
    fgBatches: dataset.fgBatches.map((b) =>
      b.warehouseId?.trim() ? b : { ...b, warehouseId: defaultWhId },
    ),
    outboundLogs: dataset.outboundLogs.map((o) =>
      o.warehouseId?.trim() ? o : { ...o, warehouseId: defaultWhId },
    ),
    spks: dataset.spks.map((s) =>
      s.warehouseId?.trim() ? s : { ...s, warehouseId: defaultWhId },
    ),
    inventoryItems: dataset.inventoryItems.map((item) => ({
      ...item,
      stockByWarehouse: normalizeInventoryStockByWarehouse(item, defaultWhId),
    })),
    inventoryTransactions: dataset.inventoryTransactions.map((tx) =>
      tx.warehouseId?.trim() ? tx : { ...tx, warehouseId: defaultWhId },
    ),
  };
}

export function hydrateAloraDatasetObject(raw: unknown): AloraDataset {
  const parsed = raw as Partial<AloraDataset> | null | undefined;
  if (!parsed || typeof parsed !== 'object' || !parsed.users || !parsed.models || !parsed.fabricRolls) {
    return syncSpkStatuses(createInitialAloraState());
  }
  const base = createInitialAloraState();
  return syncSpkStatuses(
    stampLegacyWarehouseAssignments({
      ...base,
      ...parsed,
      companySettings: {
        ...base.companySettings,
        ...(parsed.companySettings ?? {}),
        enablePayrollModule: parseStrictBooleanFlag(parsed.companySettings?.enablePayrollModule),
        enableMultiWarehouse: parseStrictBooleanFlag(parsed.companySettings?.enableMultiWarehouse),
      },
      warehouses:
        Array.isArray(parsed.warehouses) && parsed.warehouses.length > 0
          ? parsed.warehouses
          : structuredClone(SEED_WAREHOUSES),
      warehouseTransfers: Array.isArray(parsed.warehouseTransfers) ? parsed.warehouseTransfers : [],
      rejectRecords: Array.isArray(parsed.rejectRecords) ? parsed.rejectRecords : [],
    }),
  );
}

export function hydrateAloraState(rawJson: string | null | undefined): AloraDataset {
  if (!rawJson) return syncSpkStatuses(createInitialAloraState());
  try {
    return hydrateAloraDatasetObject(JSON.parse(rawJson));
  } catch {
    return syncSpkStatuses(createInitialAloraState());
  }
}

export function resolveSimulationDataset(preset: SimulationPresetId): AloraDataset {
  return preset === 'kaya' ? createRichDemoAloraState() : hydrateAloraState(null);
}

export function applyDatasetSwapTransition(
  prev: DatasetSwapState,
  action: { kind: 'preset'; preset: SimulationPresetId } | { kind: 'clear' }
): DatasetSwapState {
  if (action.kind === 'clear') {
    return {
      dataset: createBlankAloraState(
        prev.dataset.companySettings,
        prev.dataset.users,
        prev.dataset.warehouses
      ),
      simulationPreset: null,
      datasetEpoch: prev.datasetEpoch + 1,
    };
  }
  return {
    dataset: resolveSimulationDataset(action.preset),
    simulationPreset: action.preset,
    datasetEpoch: prev.datasetEpoch + 1,
  };
}

export function loadPersistedState(): AloraDataset {
  if (typeof window === 'undefined') return hydrateAloraState(null);
  try {
    return hydrateAloraState(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return hydrateAloraState(null);
  }
}

export function loadPersistedPreset(): SimulationPreset {
  if (typeof window === 'undefined') return 'ringkas';
  try {
    const raw = window.localStorage.getItem(PRESET_STORAGE_KEY);
    if (raw === 'none') return null;
    return raw === 'kaya' ? 'kaya' : 'ringkas';
  } catch {
    return 'ringkas';
  }
}

export function loadPersistedUserId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(SESSION_USER_KEY) || null;
  } catch {
    return null;
  }
}

export function loadPersistedDevSession(devPanelEnabled: boolean = IS_DEV_PANEL_ENABLED): boolean {
  if (!devPanelEnabled || typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DEV_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}
