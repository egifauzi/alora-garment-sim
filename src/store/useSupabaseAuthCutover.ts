import type { SupabaseClient } from '@supabase/supabase-js';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  IS_SUPABASE_AUTH_ENABLED,
  resolveEffectiveSupabaseAuthEnabled,
} from '../config/runtimeMode';
import type { AuditRpcTransport } from '../services/auditLogSync';
import type {
  CloudLedgerNotice, CloudResetActionResult, DemoLedgerPresetTarget, DemoLedgerStatus, DemoLedgerTransport,
} from '../services/demoLedgerTypes';
import {
  hydrateSupabaseAuthSession,
  signInWithSupabasePassword,
  signOutSupabaseSession,
  stripPlaintextPinsForAuthCutover,
} from '../services/supabaseAuthBridge';
import { supabase } from '../services/supabaseClient';
import { isQuotaExceededError } from '../utils/storageQuota';
import type { ActionResult, NavTabId, UserProfile } from '../types';
import type { AloraDataset, AloraStoreContextValue, SimulationPreset, SimulationPresetId } from './storeTypes';

export interface AloraStoreLiveValue extends AloraStoreContextValue {
  isDevToolsEnabled: boolean;
  isSupabaseAuthMode: boolean;
  authNotice: string | null;
  dismissAuthNotice: () => void;
  loginWithSupabaseCredentials: (identifier: string, password: string) => Promise<ActionResult<UserProfile>>;
  simulationPreset: SimulationPreset;
  datasetEpoch: number;
  loadSimulationDataset: (preset: SimulationPresetId) => void;
  resumePendingAuditSync: () => Promise<void>;
  isCloudLedgerActive: boolean;
  cloudStatus: DemoLedgerStatus;
  cloudVersion: number;
  cloudResetEpoch: number;
  cloudUpdatedByName: string | null;
  cloudUpdatedAt: string | null;
  cloudNotice: CloudLedgerNotice | null;
  reloadCloudLedger: () => Promise<boolean>;
  requestCloudDatasetReset: (targetPreset: DemoLedgerPresetTarget, resetKey: string) => Promise<CloudResetActionResult>;
  dismissCloudNotice: () => void;
  dismissStorageQuotaAlert: () => void;
  moduleLoadErrorTab: NavTabId | null;
  dismissModuleLoadError: () => void;
  isModuleTransitioning: boolean;
  afterServerConfirm: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

export interface AloraStoreProviderProps {
  children: React.ReactNode;
  auditRpcTransport?: AuditRpcTransport | null;
  demoLedgerTransport?: DemoLedgerTransport | null;
  devPanelEnabled?: boolean;
  supabaseAuthEnabled?: boolean;
  supabaseAuthClient?: SupabaseClient | null;
}

export function safeWriteLocalStorage(
  key: string,
  value: string | null,
  onQuotaExceeded: () => void,
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch (err) {
    if (isQuotaExceededError(err)) onQuotaExceeded();
  }
}

export function resolveStoreSupabaseAuthClient(
  overrideClient?: SupabaseClient | null,
): SupabaseClient | null {
  return overrideClient !== undefined ? overrideClient : supabase;
}

export function resolveStoreSupabaseAuthMode(
  overrideEnabled: boolean | undefined,
  authClient: SupabaseClient | null,
): boolean {
  return resolveEffectiveSupabaseAuthEnabled(
    overrideEnabled ?? IS_SUPABASE_AUTH_ENABLED,
    authClient !== null,
  );
}

export function prepareDatasetForCloudCommit(
  dataset: AloraDataset,
  isSupabaseAuthMode: boolean,
): AloraDataset {
  if (!isSupabaseAuthMode) return dataset;
  return {
    ...dataset,
    users: stripPlaintextPinsForAuthCutover(dataset.users),
  };
}

export interface UseSupabaseAuthCutoverParams {
  isSupabaseAuthMode: boolean;
  authClient: SupabaseClient | null;
  users: ReadonlyArray<UserProfile>;
  reloadCloudLedger: () => Promise<boolean>;
  onAuthenticatedUser: (user: UserProfile) => void;
  onAuthNotice: (notice: string) => void;
}

export function useSupabaseAuthCutover({
  isSupabaseAuthMode,
  authClient,
  users,
  reloadCloudLedger,
  onAuthenticatedUser,
  onAuthNotice,
}: UseSupabaseAuthCutoverParams) {
  const [authenticatedAuthEmail, setAuthenticatedAuthEmail] = useState<string | null>(null);
  const [hasAuthenticatedSupabaseSession, setHasAuthenticatedSupabaseSession] = useState(false);
  const [authenticatedCutoverUser, setAuthenticatedCutoverUser] = useState<UserProfile | null>(null);

  const usersRef = useRef(users);
  usersRef.current = users;
  const reloadRef = useRef(reloadCloudLedger);
  reloadRef.current = reloadCloudLedger;
  const onAuthUserRef = useRef(onAuthenticatedUser);
  onAuthUserRef.current = onAuthenticatedUser;
  const onNoticeRef = useRef(onAuthNotice);
  onNoticeRef.current = onAuthNotice;

  useEffect(() => {
    if (!isSupabaseAuthMode || !authClient) {
      setAuthenticatedAuthEmail(null);
      setHasAuthenticatedSupabaseSession(false);
      setAuthenticatedCutoverUser(null);
      return;
    }
    let cancelled = false;
    void hydrateSupabaseAuthSession(authClient, usersRef.current).then((res) => {
      if (cancelled) return;
      if (res.authenticated && res.user) {
        setAuthenticatedAuthEmail(res.authEmail);
        setHasAuthenticatedSupabaseSession(true);
        setAuthenticatedCutoverUser(res.user);
        onAuthUserRef.current(res.user);
        void reloadRef.current();
      } else {
        setAuthenticatedAuthEmail(null);
        setHasAuthenticatedSupabaseSession(false);
        setAuthenticatedCutoverUser(null);
        if (res.notice) onNoticeRef.current(res.notice);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isSupabaseAuthMode, authClient]);

  const signInWithCutover = useCallback(
    async (identifier: string, password: string): Promise<ActionResult<UserProfile>> => {
      const res = await signInWithSupabasePassword(
        authClient,
        usersRef.current,
        identifier,
        password,
      );
      if (!res.ok || !res.data) {
        return { ok: false, message: res.message };
      }
      setAuthenticatedAuthEmail(res.data.authEmail);
      setHasAuthenticatedSupabaseSession(true);
      setAuthenticatedCutoverUser(res.data.user);
      onAuthUserRef.current(res.data.user);
      void reloadRef.current();
      return { ok: true, message: res.message, data: res.data.user };
    },
    [authClient],
  );

  const signOutFromSupabase = useCallback(() => {
    setAuthenticatedAuthEmail(null);
    setHasAuthenticatedSupabaseSession(false);
    setAuthenticatedCutoverUser(null);
    if (isSupabaseAuthMode) {
      void signOutSupabaseSession(authClient);
    }
  }, [isSupabaseAuthMode, authClient]);

  return {
    authenticatedAuthEmail,
    hasAuthenticatedSupabaseSession,
    authenticatedCutoverUser,
    signInWithCutover,
    signOutFromSupabase,
  };
}
