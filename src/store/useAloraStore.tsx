import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createBlankAloraState, createInitialAloraState, createRichDemoAloraState } from '../data/seedIndex';
import { buildPayrollRangeSummary } from '../domain/payrollEngine';
import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import { calculateFactoryValuation } from '../domain/valuationEngine';
import { runModuleTransition, type TransitionMode } from '../features/auth/moduleTransition';
import { supabase } from '../services/supabaseClient';
import type { ActionResult, ActiveNavIntent, NavIntent, NavTabId, UserProfile, UserRole } from '../types';
import { getEffectiveAllowedTabs, ROLE_PERMISSIONS } from '../utils/formatters';
import { measureLocalStorageQuota, persistLocalStorageJson, type StorageQuotaSnapshot } from '../utils/storageQuota';
import { matchHybridUserLogin } from './authSessionHelpers';
import { bindStoreActions } from './bindStoreActions';
import { computeMinStockAlerts } from './inventoryActions';
import type {
  AloraDataset,
  AloraStoreContextValue,
  SimulationPreset,
  SimulationPresetId,
} from './storeTypes';

const STORAGE_KEY = 'alora_garment_sim_v1';
const SESSION_USER_KEY = 'alora_garment_user_v1';
const DEV_SESSION_KEY = 'alora_garment_dev_v1';
const PRESET_STORAGE_KEY = 'alora_garment_preset_v1';

export interface AloraStoreLiveValue extends AloraStoreContextValue {
  simulationPreset: SimulationPreset;
  datasetEpoch: number;
  loadSimulationDataset: (preset: SimulationPresetId) => void;
}

export function hydrateAloraState(rawJson: string | null | undefined): AloraDataset {
  if (!rawJson) return syncSpkStatuses(createInitialAloraState());
  try {
    const parsed = JSON.parse(rawJson) as Partial<AloraDataset> | null;
    if (!parsed || typeof parsed !== 'object' || !parsed.users || !parsed.models || !parsed.fabricRolls) {
      return syncSpkStatuses(createInitialAloraState());
    }
    return syncSpkStatuses({ ...createInitialAloraState(), ...parsed });
  } catch {
    return syncSpkStatuses(createInitialAloraState());
  }
}

export function resolveSimulationDataset(preset: SimulationPresetId): AloraDataset {
  return preset === 'kaya' ? createRichDemoAloraState() : hydrateAloraState(null);
}

export interface DatasetSwapState {
  dataset: AloraDataset;
  simulationPreset: SimulationPreset;
  datasetEpoch: number;
}

export function applyDatasetSwapTransition(
  prev: DatasetSwapState,
  action: { kind: 'preset'; preset: SimulationPresetId } | { kind: 'clear' }
): DatasetSwapState {
  if (action.kind === 'clear') {
    return {
      dataset: createBlankAloraState(prev.dataset.companySettings, prev.dataset.users),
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

function loadPersistedState(): AloraDataset {
  if (typeof window === 'undefined') return hydrateAloraState(null);
  try {
    return hydrateAloraState(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return hydrateAloraState(null);
  }
}

function loadPersistedPreset(): SimulationPreset {
  if (typeof window === 'undefined') return 'ringkas';
  try {
    const raw = window.localStorage.getItem(PRESET_STORAGE_KEY);
    if (raw === 'none') return null;
    return raw === 'kaya' ? 'kaya' : 'ringkas';
  } catch {
    return 'ringkas';
  }
}

const AloraStoreContext = createContext<AloraStoreLiveValue | null>(null);

export const AloraStoreProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [dataset, setDataset] = useState<AloraDataset>(loadPersistedState);
  const [simulationPreset, setSimulationPreset] = useState<SimulationPreset>(loadPersistedPreset);
  const [datasetEpoch, setDatasetEpoch] = useState<number>(0);
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(SESSION_USER_KEY) || null;
  });
  const [isDevSession, setIsDevSession] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(DEV_SESSION_KEY) === '1';
  });
  const [splashReplayCount, setSplashReplayCount] = useState<number>(0);
  const [storageQuota, setStorageQuota] = useState<StorageQuotaSnapshot>(() =>
    measureLocalStorageQuota()
  );
  const [storageQuotaExceeded, setStorageQuotaExceeded] = useState<boolean>(false);
  const [activeTab, setActiveTabState] = useState<NavTabId>('dashboard');
  const [tabTransitionMode, setTabTransitionMode] = useState<TransitionMode>('none');
  const [navIntent, setNavIntent] = useState<ActiveNavIntent | null>(null);
  const intentSeqRef = useRef<number>(0);
  const activeTabRef = useRef<NavTabId>(activeTab);
  activeTabRef.current = activeTab;

  const clearNavIntent = useCallback(() => setNavIntent(null), []);

  const commitTab = useCallback((tab: NavTabId, mode: TransitionMode) => {
    activeTabRef.current = tab;
    setTabTransitionMode(mode);
    setActiveTabState(tab);
  }, []);

  const setActiveTab = useCallback(
    (tab: NavTabId) => {
      commitTab(tab, 'none');
    },
    [commitTab]
  );

  const currentUser: UserProfile | null = useMemo(
    () => dataset.users.find((u) => u.id === currentUserId) ?? null,
    [dataset.users, currentUserId]
  );

  const effectiveAllowedTabs = useMemo(() => {
    if (!currentUser) return [] as NavTabId[];
    return getEffectiveAllowedTabs(
      currentUser,
      dataset.companySettings.enablePayrollModule
    ).filter((tab) => (tab === 'pengaturan' ? currentUser.role === 'owner' : true));
  }, [currentUser, dataset.companySettings.enablePayrollModule]);

  const navigateToTab = useCallback(
    (nextTab: NavTabId, intent?: NavIntent) => {
      if (effectiveAllowedTabs.length > 0 && !effectiveAllowedTabs.includes(nextTab)) {
        return;
      }
      if (intent) {
        intentSeqRef.current += 1;
        setNavIntent({ tab: nextTab, seq: intentSeqRef.current, ...intent });
      } else {
        setNavIntent(null);
      }
      void runModuleTransition({
        nextTab,
        getCurrentTab: () => activeTabRef.current,
        commitTab,
      });
    },
    [effectiveAllowedTabs, commitTab]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const result = persistLocalStorageJson(STORAGE_KEY, dataset);
    setStorageQuota(result.snapshot);
    setStorageQuotaExceeded(result.quotaExceeded);
  }, [dataset]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(PRESET_STORAGE_KEY, simulationPreset ?? 'none');
  }, [simulationPreset]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (currentUserId) {
      window.localStorage.setItem(SESSION_USER_KEY, currentUserId);
    } else {
      window.localStorage.removeItem(SESSION_USER_KEY);
    }
  }, [currentUserId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isDevSession) {
      window.localStorage.setItem(DEV_SESSION_KEY, '1');
    } else {
      window.localStorage.removeItem(DEV_SESSION_KEY);
    }
  }, [isDevSession]);

  useEffect(() => {
    if (!currentUser) return;
    if (effectiveAllowedTabs.length > 0 && !effectiveAllowedTabs.includes(activeTab)) {
      commitTab(effectiveAllowedTabs[0], 'none');
    }
  }, [currentUser, effectiveAllowedTabs, activeTab, commitTab]);

  const commit = useCallback((next: AloraDataset) => {
    setDataset((prev) => {
      if (supabase && next.auditLogs.length > prev.auditLogs.length) {
        const newest = next.auditLogs[0];
        void supabase
          .from('audit_logs')
          .insert({
            actor_name: newest.actorName,
            actor_role: newest.actorRole,
            action_code: newest.actionCode,
            entity_type: newest.entityType,
            entity_id: newest.entityId,
            summary: newest.summary,
          })
          .then(() => undefined);
      }
      return next;
    });
  }, []);

  const loginWithCredentials = useCallback(
    (identifier: string, pinOrPassword: string): ActionResult<UserProfile> => {
      const matched = matchHybridUserLogin(dataset.users, identifier, pinOrPassword);
      if (matched.kind === 'error') {
        return { ok: false, message: matched.message };
      }
      if (matched.kind === 'dev') {
        setIsDevSession(true);
        setCurrentUserId(matched.ownerUser.id);
        setNavIntent(null);
        setActiveTab('dashboard');
        return { ok: true, message: 'Mode DEV diaktifkan.', data: matched.ownerUser };
      }
      setIsDevSession(false);
      setCurrentUserId(matched.user.id);
      setNavIntent(null);
      const allowed = getEffectiveAllowedTabs(
        matched.user,
        dataset.companySettings.enablePayrollModule
      );
      setActiveTab(allowed[0] ?? 'dashboard');
      return { ok: true, message: `Masuk sebagai ${matched.user.fullName}`, data: matched.user };
    },
    [dataset.users, dataset.companySettings.enablePayrollModule, setActiveTab]
  );

  const loginAsRole = useCallback(
    (roleOrUserId: UserRole | string): ActionResult<UserProfile> => {
      const target =
        dataset.users.find((u) => u.id === roleOrUserId) ??
        dataset.users.find((u) => u.role === roleOrUserId && u.isActive);
      if (!target || !target.isActive) {
        return { ok: false, message: 'Akun pengguna tidak ditemukan atau nonaktif.' };
      }
      setCurrentUserId(target.id);
      setNavIntent(null);
      const allowed = getEffectiveAllowedTabs(
        target,
        dataset.companySettings.enablePayrollModule
      );
      setActiveTab(allowed[0] ?? 'dashboard');
      return { ok: true, message: `Masuk sebagai ${target.fullName}`, data: target };
    },
    [dataset.users, dataset.companySettings.enablePayrollModule, setActiveTab]
  );

  const devSwitchRole = useCallback(
    (role: UserRole): ActionResult<UserProfile> => {
      const target = dataset.users.find((u) => u.role === role && u.isActive);
      if (!target) {
        return {
          ok: false,
          message: `Tidak ada akun aktif untuk peran ${ROLE_PERMISSIONS[role]?.label ?? role}.`,
        };
      }
      setIsDevSession(true);
      setCurrentUserId(target.id);
      setNavIntent(null);
      const allowed = getEffectiveAllowedTabs(
        target,
        dataset.companySettings.enablePayrollModule
      );
      setActiveTab(allowed[0] ?? 'dashboard');
      return { ok: true, message: `DEV switch ke ${target.fullName}`, data: target };
    },
    [dataset.users, dataset.companySettings.enablePayrollModule, setActiveTab]
  );

  const loadSimulationDataset = useCallback((preset: SimulationPresetId) => {
    setDataset((prev) => applyDatasetSwapTransition({ dataset: prev, simulationPreset: preset, datasetEpoch: 0 }, { kind: 'preset', preset }).dataset);
    setSimulationPreset(preset);
    setDatasetEpoch((e) => e + 1);
  }, []);

  const resetSimulationData = useCallback(() => {
    loadSimulationDataset('ringkas');
  }, [loadSimulationDataset]);

  const clearAllOperationalData = useCallback(() => {
    setDataset((prev) => applyDatasetSwapTransition({ dataset: prev, simulationPreset: null, datasetEpoch: 0 }, { kind: 'clear' }).dataset);
    setSimulationPreset(null);
    setDatasetEpoch((e) => e + 1);
  }, []);

  const replaySplashScreen = useCallback(() => {
    setSplashReplayCount((c) => c + 1);
  }, []);

  const logout = useCallback(() => {
    setCurrentUserId(null);
    setIsDevSession(false);
    setNavIntent(null);
    setTabTransitionMode('none');
  }, []);

  const minStockAlerts = useMemo(() => computeMinStockAlerts(dataset), [dataset]);

  const getValuationByPeriod = useCallback(
    (fromDate?: string, toDate?: string) =>
      calculateFactoryValuation({
        models: dataset.models,
        motifs: dataset.fabricMotifs,
        rolls: dataset.fabricRolls,
        spks: dataset.spks,
        spkMotifs: dataset.spkMotifs,
        qcInspections: dataset.qcInspections,
        fgBatches: dataset.fgBatches,
        outboundLogs: dataset.outboundLogs,
        customerReturns: dataset.customerReturns,
        inventoryItems: dataset.inventoryItems,
        inventoryTransactions: dataset.inventoryTransactions,
        pieceRateLedger: dataset.pieceRateLedger,
        wasteLogs: dataset.wasteLogs,
        periodFilter: fromDate || toDate ? { fromDate, toDate } : undefined,
      }),
    [dataset]
  );

  const valuationReport = useMemo(() => getValuationByPeriod(), [getValuationByPeriod]);

  const getPayrollSummary = useCallback(
    (fromDate: string, toDate: string, includePaid = false) =>
      buildPayrollRangeSummary({
        ledger: dataset.pieceRateLedger,
        workers: dataset.workers,
        fromDate,
        toDate,
        includePaid,
      }),
    [dataset.pieceRateLedger, dataset.workers]
  );

  const bound = useMemo(
    () => bindStoreActions(dataset, currentUser, commit),
    [dataset, currentUser, commit]
  );

  const value: AloraStoreLiveValue = useMemo(
    () => ({
      ...dataset, ...bound, currentUser, isDevSession, splashReplayCount,
      activeTab, tabTransitionMode, navIntent, setActiveTab, navigateToTab,
      clearNavIntent, loginWithCredentials, loginAsRole, devSwitchRole,
      simulationPreset, datasetEpoch, loadSimulationDataset, resetSimulationData,
      clearAllOperationalData, replaySplashScreen, logout, minStockAlerts,
      storageQuota, storageQuotaExceeded, valuationReport, getValuationByPeriod, getPayrollSummary,
    }),
    [
      dataset, bound, currentUser, isDevSession, splashReplayCount, activeTab,
      tabTransitionMode, navIntent, setActiveTab, navigateToTab, clearNavIntent,
      loginWithCredentials, loginAsRole, devSwitchRole, simulationPreset, datasetEpoch,
      loadSimulationDataset, resetSimulationData, clearAllOperationalData,
      replaySplashScreen, logout, minStockAlerts, storageQuota,
      storageQuotaExceeded, valuationReport, getValuationByPeriod, getPayrollSummary,
    ]
  );

  return (
    <AloraStoreContext.Provider value={value}>
      {children}
    </AloraStoreContext.Provider>
  );
};

export function useAloraStore(): AloraStoreLiveValue {
  const ctx = useContext(AloraStoreContext);
  if (!ctx) {
    throw new Error('useAloraStore harus digunakan di dalam <AloraStoreProvider>.');
  }
  return ctx;
}

export * from './storeTypes';
