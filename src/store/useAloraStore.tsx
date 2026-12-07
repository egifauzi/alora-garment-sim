import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildPayrollRangeSummary } from '../domain/payrollEngine';
import { calculateFactoryValuation } from '../domain/valuationEngine';
import { runModuleTransition, type TransitionMode } from '../features/auth/moduleTransition';
import { useAuditLogSyncController, type AuditRpcTransport } from '../services/auditLogSync';
import type { ActionResult, ActiveNavIntent, NavIntent, NavTabId, UserProfile, UserRole } from '../types';
import { getEffectiveAllowedTabs, ROLE_PERMISSIONS } from '../utils/formatters';
import { measureLocalStorageQuota, persistLocalStorageJson, type StorageQuotaSnapshot } from '../utils/storageQuota';
import { matchHybridUserLogin } from './authSessionHelpers';
import { bindStoreActions } from './bindStoreActions';
import { computeMinStockAlerts } from './inventoryActions';
import {
  applyDatasetSwapTransition,
  DEV_SESSION_KEY,
  hydrateAloraState,
  loadPersistedDevSession,
  loadPersistedPreset,
  loadPersistedState,
  loadPersistedUserId,
  PRESET_STORAGE_KEY,
  resolveSimulationDataset,
  SESSION_USER_KEY,
  STORAGE_KEY,
  type DatasetSwapState,
} from './storeHydration';
import type { AloraDataset, AloraStoreContextValue, SimulationPreset, SimulationPresetId } from './storeTypes';

export { applyDatasetSwapTransition, hydrateAloraState, resolveSimulationDataset };
export type { DatasetSwapState };

export interface AloraStoreLiveValue extends AloraStoreContextValue {
  simulationPreset: SimulationPreset;
  datasetEpoch: number;
  loadSimulationDataset: (preset: SimulationPresetId) => void;
  resumePendingAuditSync: () => Promise<void>;
}

export interface AloraStoreProviderProps {
  children: React.ReactNode;
  auditRpcTransport?: AuditRpcTransport | null;
}

const AloraStoreContext = createContext<AloraStoreLiveValue | null>(null);

export const AloraStoreProvider: React.FC<AloraStoreProviderProps> = ({
  children,
  auditRpcTransport,
}) => {
  const [dataset, setDataset] = useState<AloraDataset>(loadPersistedState);
  const [simulationPreset, setSimulationPreset] = useState<SimulationPreset>(loadPersistedPreset);
  const [datasetEpoch, setDatasetEpoch] = useState<number>(0);
  const [currentUserId, setCurrentUserId] = useState<string | null>(loadPersistedUserId);
  const [isDevSession, setIsDevSession] = useState<boolean>(loadPersistedDevSession);
  const [splashReplayCount, setSplashReplayCount] = useState<number>(0);
  const [storageQuota, setStorageQuota] = useState<StorageQuotaSnapshot>(() => measureLocalStorageQuota());
  const [storageQuotaExceeded, setStorageQuotaExceeded] = useState<boolean>(false);
  const [activeTab, setActiveTabState] = useState<NavTabId>('dashboard');
  const [tabTransitionMode, setTabTransitionMode] = useState<TransitionMode>('none');
  const [navIntent, setNavIntent] = useState<ActiveNavIntent | null>(null);
  const intentSeqRef = useRef<number>(0);
  const activeTabRef = useRef<NavTabId>(activeTab);
  activeTabRef.current = activeTab;
  const datasetRef = useRef<AloraDataset>(dataset);
  datasetRef.current = dataset;

  const {
    isAuditSyncActive, auditSyncQueue, auditSyncPendingCount, auditSyncFailedCount,
    auditSyncLastError, enqueueAuditLogs, retryFailedAuditSync, resumePendingAuditSync,
    dismissAuditSyncError, clearAuditSyncQueue,
  } = useAuditLogSyncController(auditRpcTransport);

  const clearNavIntent = useCallback(() => setNavIntent(null), []);

  const commitTab = useCallback((tab: NavTabId, mode: TransitionMode) => {
    activeTabRef.current = tab;
    setTabTransitionMode(mode);
    setActiveTabState(tab);
  }, []);

  const setActiveTab = useCallback((tab: NavTabId) => commitTab(tab, 'none'), [commitTab]);

  const currentUser: UserProfile | null = useMemo(
    () => dataset.users.find((u) => u.id === currentUserId) ?? null,
    [dataset.users, currentUserId]
  );

  const effectiveAllowedTabs = useMemo(() => {
    if (!currentUser) return [] as NavTabId[];
    return getEffectiveAllowedTabs(currentUser, dataset.companySettings.enablePayrollModule).filter(
      (tab) => (tab === 'pengaturan' ? currentUser.role === 'owner' : true)
    );
  }, [currentUser, dataset.companySettings.enablePayrollModule]);

  const navigateToTab = useCallback(
    (nextTab: NavTabId, intent?: NavIntent) => {
      if (effectiveAllowedTabs.length > 0 && !effectiveAllowedTabs.includes(nextTab)) return;
      if (intent) {
        intentSeqRef.current += 1;
        setNavIntent({ tab: nextTab, seq: intentSeqRef.current, ...intent });
      } else {
        setNavIntent(null);
      }
      void runModuleTransition({ nextTab, getCurrentTab: () => activeTabRef.current, commitTab });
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
    if (currentUserId) window.localStorage.setItem(SESSION_USER_KEY, currentUserId);
    else window.localStorage.removeItem(SESSION_USER_KEY);
  }, [currentUserId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isDevSession) window.localStorage.setItem(DEV_SESSION_KEY, '1');
    else window.localStorage.removeItem(DEV_SESSION_KEY);
  }, [isDevSession]);

  useEffect(() => {
    if (!currentUser) return;
    if (effectiveAllowedTabs.length > 0 && !effectiveAllowedTabs.includes(activeTab)) {
      commitTab(effectiveAllowedTabs[0], 'none');
    }
  }, [currentUser, effectiveAllowedTabs, activeTab, commitTab]);

  const commit = useCallback(
    (next: AloraDataset) => {
      const prevIds = new Set(datasetRef.current.auditLogs.map((entry) => entry.id));
      const newlyAdded = next.auditLogs.filter((entry) => !prevIds.has(entry.id));
      datasetRef.current = next;
      setDataset(next);
      if (newlyAdded.length > 0) enqueueAuditLogs([...newlyAdded].reverse());
    },
    [enqueueAuditLogs]
  );

  const loginWithCredentials = useCallback(
    (identifier: string, pinOrPassword: string): ActionResult<UserProfile> => {
      const matched = matchHybridUserLogin(dataset.users, identifier, pinOrPassword);
      if (matched.kind === 'error') return { ok: false, message: matched.message };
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
      const allowed = getEffectiveAllowedTabs(matched.user, dataset.companySettings.enablePayrollModule);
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
      const allowed = getEffectiveAllowedTabs(target, dataset.companySettings.enablePayrollModule);
      setActiveTab(allowed[0] ?? 'dashboard');
      return { ok: true, message: `Masuk sebagai ${target.fullName}`, data: target };
    },
    [dataset.users, dataset.companySettings.enablePayrollModule, setActiveTab]
  );

  const devSwitchRole = useCallback(
    (role: UserRole): ActionResult<UserProfile> => {
      const target = dataset.users.find((u) => u.role === role && u.isActive);
      if (!target) {
        return { ok: false, message: `Tidak ada akun aktif untuk peran ${ROLE_PERMISSIONS[role]?.label ?? role}.` };
      }
      setIsDevSession(true);
      setCurrentUserId(target.id);
      setNavIntent(null);
      const allowed = getEffectiveAllowedTabs(target, dataset.companySettings.enablePayrollModule);
      setActiveTab(allowed[0] ?? 'dashboard');
      return { ok: true, message: `DEV switch ke ${target.fullName}`, data: target };
    },
    [dataset.users, dataset.companySettings.enablePayrollModule, setActiveTab]
  );

  const loadSimulationDataset = useCallback(
    (preset: SimulationPresetId) => {
      clearAuditSyncQueue();
      const next = applyDatasetSwapTransition(
        { dataset: datasetRef.current, simulationPreset: preset, datasetEpoch: 0 },
        { kind: 'preset', preset }
      ).dataset;
      datasetRef.current = next;
      setDataset(next);
      setSimulationPreset(preset);
      setDatasetEpoch((e) => e + 1);
    },
    [clearAuditSyncQueue]
  );

  const resetSimulationData = useCallback(() => loadSimulationDataset('ringkas'), [loadSimulationDataset]);

  const clearAllOperationalData = useCallback(() => {
    clearAuditSyncQueue();
    const next = applyDatasetSwapTransition(
      { dataset: datasetRef.current, simulationPreset: null, datasetEpoch: 0 },
      { kind: 'clear' }
    ).dataset;
    datasetRef.current = next;
    setDataset(next);
    setSimulationPreset(null);
    setDatasetEpoch((e) => e + 1);
  }, [clearAuditSyncQueue]);

  const replaySplashScreen = useCallback(() => setSplashReplayCount((c) => c + 1), []);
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
        models: dataset.models, motifs: dataset.fabricMotifs, rolls: dataset.fabricRolls,
        suratJalanReturs: dataset.suratJalanReturs, spks: dataset.spks, spkMotifs: dataset.spkMotifs,
        qcInspections: dataset.qcInspections, fgBatches: dataset.fgBatches,
        outboundLogs: dataset.outboundLogs, customerReturns: dataset.customerReturns,
        inventoryItems: dataset.inventoryItems, inventoryTransactions: dataset.inventoryTransactions,
        pieceRateLedger: dataset.pieceRateLedger, wasteLogs: dataset.wasteLogs,
        periodFilter: fromDate || toDate ? { fromDate, toDate } : undefined,
      }),
    [dataset]
  );

  const valuationReport = useMemo(() => getValuationByPeriod(), [getValuationByPeriod]);

  const getPayrollSummary = useCallback(
    (fromDate: string, toDate: string, includePaid = false) =>
      buildPayrollRangeSummary({
        ledger: dataset.pieceRateLedger, workers: dataset.workers, fromDate, toDate, includePaid,
      }),
    [dataset.pieceRateLedger, dataset.workers]
  );

  const bound = useMemo(() => bindStoreActions(dataset, currentUser, commit), [dataset, currentUser, commit]);

  const value: AloraStoreLiveValue = useMemo(
    () => ({
      ...dataset, ...bound, currentUser, isDevSession, splashReplayCount,
      activeTab, tabTransitionMode, navIntent, setActiveTab, navigateToTab,
      clearNavIntent, loginWithCredentials, loginAsRole, devSwitchRole,
      simulationPreset, datasetEpoch, loadSimulationDataset, resetSimulationData,
      clearAllOperationalData, replaySplashScreen, logout, minStockAlerts,
      storageQuota, storageQuotaExceeded, isAuditSyncActive, auditSyncQueue,
      auditSyncPendingCount, auditSyncFailedCount, auditSyncLastError,
      retryFailedAuditSync, resumePendingAuditSync, dismissAuditSyncError,
      valuationReport, getValuationByPeriod, getPayrollSummary,
    }),
    [
      dataset, bound, currentUser, isDevSession, splashReplayCount, activeTab,
      tabTransitionMode, navIntent, setActiveTab, navigateToTab, clearNavIntent,
      loginWithCredentials, loginAsRole, devSwitchRole, simulationPreset, datasetEpoch,
      loadSimulationDataset, resetSimulationData, clearAllOperationalData,
      replaySplashScreen, logout, minStockAlerts, storageQuota, storageQuotaExceeded,
      isAuditSyncActive, auditSyncQueue, auditSyncPendingCount, auditSyncFailedCount,
      auditSyncLastError, retryFailedAuditSync, resumePendingAuditSync, dismissAuditSyncError,
      valuationReport, getValuationByPeriod, getPayrollSummary,
    ]
  );

  return <AloraStoreContext.Provider value={value}>{children}</AloraStoreContext.Provider>;
};

export function useOptionalAloraStore(): AloraStoreLiveValue | null {
  return useContext(AloraStoreContext);
}

export function useAloraStore(): AloraStoreLiveValue {
  const ctx = useContext(AloraStoreContext);
  if (!ctx) throw new Error('useAloraStore harus digunakan di dalam <AloraStoreProvider>.');
  return ctx;
}

export * from './storeTypes';
