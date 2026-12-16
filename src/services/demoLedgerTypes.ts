import type { AloraDataset, SimulationPreset } from '../store/storeTypes';
import type { UserRole } from '../types';

export type DemoLedgerPresetTarget = 'ringkas' | 'kaya' | 'kosong';
export type DemoLedgerStatus = 'local' | 'booting' | 'synced' | 'saving' | 'conflict' | 'offline_error';

export interface DemoLedgerMetaFields {
  initialized: true;
  preset: SimulationPreset;
  version: number;
  resetEpoch: number;
  updatedByName: string;
  updatedByRole: UserRole;
  lastActionLabel: string;
  updatedAt: string;
}

export type DemoLedgerMeta = { initialized: false } | DemoLedgerMetaFields;
export type DemoLedgerSnapshot = { initialized: false } | (DemoLedgerMetaFields & { dataset: AloraDataset });

export interface DemoLedgerSaveParams {
  expectedVersion: number;
  expectedResetEpoch: number;
  dataset: AloraDataset;
  actorName: string;
  actorRole: UserRole;
  actionLabel: string;
}

export type DemoLedgerSaveResult =
  | { ok: true; code: 'SAVED'; version: number; resetEpoch: number; preset: SimulationPreset; updatedAt: string }
  | {
      ok: false;
      code: 'VERSION_CONFLICT' | 'RESET_EPOCH_CHANGED' | 'UNINITIALIZED' | 'NETWORK_ERROR';
      currentVersion?: number;
      currentResetEpoch?: number;
      currentPreset?: SimulationPreset;
      updatedByName?: string;
      lastActionLabel?: string;
      updatedAt?: string;
      errorMessage?: string;
    };

export interface DemoLedgerResetParams {
  resetKey: string;
  preset: DemoLedgerPresetTarget;
  dataset: AloraDataset;
  actorName: string;
}

export type DemoLedgerResetResult =
  | { ok: true; code: 'RESET_OK'; version: number; resetEpoch: number; preset: SimulationPreset; updatedAt: string }
  | { ok: false; code: 'INVALID_RESET_KEY' | 'GO_LIVE_LOCKED' | 'NETWORK_ERROR'; errorMessage?: string };

export interface DemoLedgerTransport {
  getLedger: () => Promise<DemoLedgerSnapshot>;
  getMeta: () => Promise<DemoLedgerMeta>;
  initIfEmpty: (dataset: AloraDataset, preset: DemoLedgerPresetTarget) => Promise<DemoLedgerSnapshot>;
  saveLedger: (params: DemoLedgerSaveParams) => Promise<DemoLedgerSaveResult>;
  resetLedger: (params: DemoLedgerResetParams) => Promise<DemoLedgerResetResult>;
}

export type CloudLedgerNoticeKind =
  | 'boot_offline'
  | 'offline_refused'
  | 'version_conflict'
  | 'reset_epoch_changed'
  | 'remote_update_while_editing'
  | 'conservation_refused';

export interface CloudLedgerNotice {
  kind: CloudLedgerNoticeKind;
  title: string;
  message: string;
  unsavedSummary?: string;
  updatedByName?: string;
  lastActionLabel?: string;
  remoteVersion?: number;
  remoteResetEpoch?: number;
  remotePreset?: SimulationPreset;
  updatedAt?: string;
}

export type CloudResetActionResult =
  | { ok: true; message: string; version: number; resetEpoch: number; preset: SimulationPreset }
  | { ok: false; code: 'INVALID_RESET_KEY' | 'GO_LIVE_LOCKED' | 'NETWORK_ERROR' | 'CONSERVATION_DRIFT'; message: string };

export type CloudMutationOutcome =
  | { confirmed: true; version: number }
  | { confirmed: false; code: string; message: string };

export interface CloudLedgerActor {
  name: string;
  role: UserRole;
}

export interface DemoLedgerSessionState {
  cloudStatus: DemoLedgerStatus;
  cloudVersion: number;
  cloudResetEpoch: number;
  cloudUpdatedByName: string | null;
  cloudUpdatedAt: string | null;
  cloudNotice: CloudLedgerNotice | null;
}

export interface DemoLedgerSessionOptions {
  transport: DemoLedgerTransport;
  initialDataset: AloraDataset;
  getCurrentUserId?: () => string | null;
  onStateChange: (state: DemoLedgerSessionState) => void;
  onApplyRemoteSnapshot: (payload: {
    dataset: AloraDataset;
    preset: SimulationPreset;
    bumpEpoch: boolean;
    clearAuditQueue?: boolean;
  }) => void;
  onApplyDatasetOnly: (dataset: AloraDataset) => void;
}

export interface UseDemoLedgerSyncOptions {
  customTransport?: DemoLedgerTransport | null;
  initialDataset: AloraDataset;
  getCurrentUserId?: () => string | null;
  onApplyRemoteSnapshot: DemoLedgerSessionOptions['onApplyRemoteSnapshot'];
  onApplyDatasetOnly: DemoLedgerSessionOptions['onApplyDatasetOnly'];
  pollIntervalMs?: number;
}

export interface DemoLedgerSyncController extends DemoLedgerSessionState {
  isCloudLedgerActive: boolean;
  getSyncSaveBlockReason: () => string | null;
  commitCloudMutation: (
    nextDataset: AloraDataset,
    actor: CloudLedgerActor,
    actionLabel: string,
    unsavedSummary: string,
    onConfirmedAudit?: () => void
  ) => Promise<CloudMutationOutcome>;
  reloadCloudLedger: () => Promise<boolean>;
  requestCloudDatasetReset: (
    targetPreset: DemoLedgerPresetTarget,
    resetKey: string,
    actorName: string
  ) => Promise<CloudResetActionResult>;
  dismissCloudNotice: () => void;
}
