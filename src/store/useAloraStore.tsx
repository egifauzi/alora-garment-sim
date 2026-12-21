import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { IS_DEV_PANEL_ENABLED, isDevSafeMode, resolveEffectiveDevToolsEnabled } from '../config/runtimeMode';
import { buildPayrollRangeSummary } from '../domain/payrollEngine';
import { calculateFactoryValuation } from '../domain/valuationEngine';
import { getLoadedModule, loadTabModule } from '../features/auth/moduleRegistry';
import { runModuleTransition, type TransitionMode } from '../features/auth/moduleTransition';
import { clearSpkCreateDraft } from '../features/spk-koordinator/spkDraftCache';
import { useAuditLogSyncController } from '../services/auditLogSync';
import { assertZeroConservationDrift, createSupabaseDemoLedgerTransport, useDemoLedgerSyncController } from '../services/demoLedgerSync';
import type { CloudMutationOutcome, CloudResetActionResult, DemoLedgerPresetTarget } from '../services/demoLedgerTypes';
import { isGoLiveAuthRequiredError } from '../services/supabaseAuthBridge';
import { supabase } from '../services/supabaseClient';
import type { ActionResult, ActiveNavIntent, NavIntent, NavTabId, UserProfile, UserRole } from '../types';
import { getEffectiveAllowedTabs, ROLE_PERMISSIONS } from '../utils/formatters';
import {
  clearPersistedNavIfDifferentUser, clearPersistedNavState, persistActiveTab, resolvePersistedActiveTab, subscribeNavHashChange,
} from '../utils/navigationPersistence';
import { measureLocalStorageQuota, persistLocalStorageJson, type StorageQuotaSnapshot } from '../utils/storageQuota';
import { getCloudLoginBlockReason, matchHybridUserLogin, resolveActiveSessionGuard } from './authSessionHelpers';
import { bindStoreActions } from './bindStoreActions';
import { wrapActionsWithCloudGuard } from './guardCloudStoreActions';
import { computeMinStockAlerts } from './inventoryActions';
import { runAfterServerConfirmation } from './serverConfirmGate';
import { buildValuationInput, getCachedFactoryValuation } from './valuationMemoCache';
import {
  applyDatasetSwapTransition, DEV_SESSION_KEY, hydrateAloraState, loadPersistedDevSession,
  loadPersistedPreset, loadPersistedState, loadPersistedUserId, PRESET_STORAGE_KEY,
  resolveSimulationDataset, SESSION_USER_KEY, STORAGE_KEY, type DatasetSwapState,
} from './storeHydration';
import type { AloraDataset, SimulationPreset, SimulationPresetId } from './storeTypes';
import {
  prepareDatasetForCloudCommit, resolveStoreSupabaseAuthClient, resolveStoreSupabaseAuthMode,
  safeWriteLocalStorage, useSupabaseAuthCutover,
  type AloraStoreLiveValue, type AloraStoreProviderProps,
} from './useSupabaseAuthCutover';

export { applyDatasetSwapTransition, hydrateAloraState, resolveSimulationDataset };
export type { AloraStoreLiveValue, AloraStoreProviderProps, DatasetSwapState };

const AloraStoreContext = createContext<AloraStoreLiveValue | null>(null);

export const AloraStoreProvider: React.FC<AloraStoreProviderProps> = ({
  children, auditRpcTransport, demoLedgerTransport, devPanelEnabled, supabaseAuthEnabled, supabaseAuthClient,
}) => {
  const buildDevToolsEnabled = devPanelEnabled ?? IS_DEV_PANEL_ENABLED;
  const authClient = resolveStoreSupabaseAuthClient(supabaseAuthClient);
  const isSupabaseAuthMode = resolveStoreSupabaseAuthMode(supabaseAuthEnabled, authClient);
  const defaultLedgerTransport = useMemo(() => createSupabaseDemoLedgerTransport(supabase), []);
  const activeLedgerTransport = demoLedgerTransport !== undefined ? demoLedgerTransport : defaultLedgerTransport;
  const isCloudLedgerMode = activeLedgerTransport !== null;

  const [dataset, setDataset] = useState<AloraDataset>(() => (isCloudLedgerMode ? hydrateAloraState(null) : loadPersistedState()));
  const effectiveDevToolsEnabled = resolveEffectiveDevToolsEnabled(buildDevToolsEnabled, dataset.companySettings.goLiveLockdown) && !isSupabaseAuthMode;
  const [simulationPreset, setSimulationPreset] = useState<SimulationPreset>(() => (isCloudLedgerMode ? 'ringkas' : loadPersistedPreset()));
  const [datasetEpoch, setDatasetEpoch] = useState<number>(0);
  const initialSessionGuard = useMemo(() => {
    const rawId = isSupabaseAuthMode ? null : loadPersistedUserId();
    const rawDev = isSupabaseAuthMode ? false : loadPersistedDevSession(effectiveDevToolsEnabled);
    const guard = resolveActiveSessionGuard({
      currentUserId: rawId, users: dataset.users, isCloudLedgerActive: isCloudLedgerMode,
      cloudStatus: isCloudLedgerMode ? 'booting' : 'idle', cloudHydrated: !isCloudLedgerMode,
      isDevSession: rawDev, effectiveDevToolsEnabled, isSupabaseAuthEnabled: isSupabaseAuthMode,
    });
    return { rawId, guard };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => (initialSessionGuard.guard.shouldEvictSession ? null : initialSessionGuard.rawId));
  const currentUserIdRef = useRef<string | null>(currentUserId);
  currentUserIdRef.current = currentUserId;
  const [authNotice, setAuthNotice] = useState<string | null>(() => initialSessionGuard.guard.logoutNotice);
  const [isDevSession, setIsDevSession] = useState<boolean>(() => (initialSessionGuard.guard.shouldEvictSession ? false : loadPersistedDevSession(effectiveDevToolsEnabled)));
  const [splashReplayCount, setSplashReplayCount] = useState<number>(0);
  const [storageQuota, setStorageQuota] = useState<StorageQuotaSnapshot>(() => measureLocalStorageQuota());
  const [storageQuotaExceeded, setStorageQuotaExceeded] = useState<boolean>(false);
  const [moduleLoadErrorTab, setModuleLoadErrorTab] = useState<NavTabId | null>(null);
  const [isModuleTransitioning, setIsModuleTransitioning] = useState<boolean>(false);
  const [activeTab, setActiveTabState] = useState<NavTabId>(() => {
    const initUser = initialSessionGuard.guard.activeUser;
    return initUser ? resolvePersistedActiveTab(initUser.id, getEffectiveAllowedTabs(initUser, dataset.companySettings.enablePayrollModule)) : 'dashboard';
  });
  const hydratedNavUserRef = useRef<string | null>(initialSessionGuard.guard.activeUser?.id ?? null);
  const [tabTransitionMode, setTabTransitionMode] = useState<TransitionMode>('none');
  const [navIntent, setNavIntent] = useState<ActiveNavIntent | null>(null);
  const intentSeqRef = useRef<number>(0);
  const activeTabRef = useRef<NavTabId>(activeTab);
  activeTabRef.current = activeTab;
  const datasetRef = useRef<AloraDataset>(dataset);
  datasetRef.current = dataset;
  const lastCommitPromiseRef = useRef<Promise<CloudMutationOutcome> | null>(null);

  const { isAuditSyncActive, auditSyncQueue, auditSyncPendingCount, auditSyncFailedCount, auditSyncLastError, enqueueAuditLogs, retryFailedAuditSync, resumePendingAuditSync, dismissAuditSyncError, clearAuditSyncQueue } = useAuditLogSyncController(auditRpcTransport);

  const handleApplyRemoteSnapshot = useCallback(
    ({ dataset: next, preset, bumpEpoch, clearAuditQueue }: { dataset: AloraDataset; preset: SimulationPreset; bumpEpoch: boolean; clearAuditQueue?: boolean }) => {
      if (clearAuditQueue) clearAuditSyncQueue();
      datasetRef.current = next; setDataset(next); setSimulationPreset(preset);
      if (bumpEpoch) setDatasetEpoch((e) => e + 1);
    },
    [clearAuditSyncQueue]
  );

  const handleApplyDatasetOnly = useCallback((next: AloraDataset) => { datasetRef.current = next; setDataset(next); }, []);

  const {
    isCloudLedgerActive, cloudStatus, cloudVersion, cloudResetEpoch, cloudUpdatedByName, cloudUpdatedAt,
    cloudNotice, getSyncSaveBlockReason, commitCloudMutation, reloadCloudLedger,
    requestCloudDatasetReset: rawRequestCloudReset, dismissCloudNotice,
  } = useDemoLedgerSyncController({
    customTransport: activeLedgerTransport, initialDataset: dataset,
    getCurrentUserId: () => currentUserIdRef.current,
    onApplyRemoteSnapshot: handleApplyRemoteSnapshot, onApplyDatasetOnly: handleApplyDatasetOnly,
  });

  const clearNavIntent = useCallback(() => setNavIntent(null), []);
  const resetSessionTransientState = useCallback(() => { clearSpkCreateDraft(); clearAuditSyncQueue(); dismissAuditSyncError(); dismissCloudNotice(); setAuthNotice(null); setNavIntent(null); setModuleLoadErrorTab(null); }, [clearAuditSyncQueue, dismissAuditSyncError, dismissCloudNotice]);
  const resetOnUserSwitch = useCallback((nextId: string) => {
    if (currentUserIdRef.current && currentUserIdRef.current !== nextId) { clearPersistedNavState(); resetSessionTransientState(); }
    else { clearPersistedNavIfDifferentUser(nextId); clearSpkCreateDraft(); setAuthNotice(null); setNavIntent(null); }
  }, [resetSessionTransientState]);
  const commitTab = useCallback((tab: NavTabId, mode: TransitionMode) => {
    activeTabRef.current = tab; setModuleLoadErrorTab(null); setTabTransitionMode(mode); setActiveTabState(tab);
    persistActiveTab(currentUserIdRef.current ?? currentUserRef.current?.id, tab);
  }, []);
  const setActiveTab = useCallback((tab: NavTabId) => commitTab(tab, 'none'), [commitTab]);
  const onCutoverAuthUser = useCallback((user: UserProfile) => {
    resetOnUserSwitch(user.id); hydratedNavUserRef.current = user.id; currentUserIdRef.current = user.id; setIsDevSession(false); setCurrentUserId(user.id);
    const allowed = getEffectiveAllowedTabs(user, datasetRef.current.companySettings.enablePayrollModule);
    setActiveTab(resolvePersistedActiveTab(user.id, allowed));
  }, [resetOnUserSwitch, setActiveTab]);
  const {
    authenticatedAuthEmail, hasAuthenticatedSupabaseSession, authenticatedCutoverUser,
    signInWithCutover, signOutFromSupabase,
  } = useSupabaseAuthCutover({
    isSupabaseAuthMode, authClient, users: dataset.users, reloadCloudLedger,
    onAuthenticatedUser: onCutoverAuthUser, onAuthNotice: setAuthNotice,
  });

  const sessionGuard = useMemo(
    () => resolveActiveSessionGuard({
      currentUserId: isSupabaseAuthMode && !hasAuthenticatedSupabaseSession ? null : currentUserId,
      users: dataset.users, isCloudLedgerActive, cloudStatus, cloudHydrated: !isCloudLedgerActive || cloudVersion > 0,
      isDevSession, effectiveDevToolsEnabled, isSupabaseAuthEnabled: isSupabaseAuthMode,
      authenticatedAuthEmail, authoritativeUser: authenticatedCutoverUser,
    }),
    [currentUserId, dataset.users, isCloudLedgerActive, cloudStatus, cloudVersion, isDevSession, effectiveDevToolsEnabled, isSupabaseAuthMode, hasAuthenticatedSupabaseSession, authenticatedAuthEmail, authenticatedCutoverUser]
  );
  const currentUser: UserProfile | null = sessionGuard.activeUser;
  const currentUserRef = useRef<UserProfile | null>(currentUser);
  currentUserRef.current = currentUser;

  useEffect(() => { if (!effectiveDevToolsEnabled || isSupabaseAuthMode) setIsDevSession(false); }, [effectiveDevToolsEnabled, isSupabaseAuthMode]);
  useEffect(() => {
    if (!sessionGuard.shouldEvictSession) return;
    currentUserIdRef.current = null; hydratedNavUserRef.current = null;
    setIsDevSession(false); setTabTransitionMode('none'); setCurrentUserId(null); clearPersistedNavState(); resetSessionTransientState();
    if (isSupabaseAuthMode) signOutFromSupabase();
    if (sessionGuard.logoutNotice) setAuthNotice(sessionGuard.logoutNotice);
  }, [sessionGuard.shouldEvictSession, sessionGuard.logoutNotice, isSupabaseAuthMode, signOutFromSupabase, resetSessionTransientState]);

  const effectiveAllowedTabs = useMemo(() => getEffectiveAllowedTabs(currentUser, dataset.companySettings.enablePayrollModule), [currentUser, dataset.companySettings.enablePayrollModule]);
  const allowedTabsRef = useRef<NavTabId[]>(effectiveAllowedTabs);
  allowedTabsRef.current = effectiveAllowedTabs;

  const navigateToTab = useCallback((nextTab: NavTabId, intent?: NavIntent) => {
    if (effectiveAllowedTabs.length > 0 && !effectiveAllowedTabs.includes(nextTab)) return;
    if (intent) { intentSeqRef.current += 1; setNavIntent({ tab: nextTab, seq: intentSeqRef.current, ...intent }); } else setNavIntent(null);
    void runModuleTransition({ nextTab, getCurrentTab: () => activeTabRef.current, commitTab, onLoadingChange: setIsModuleTransitioning, onLoadError: (tab) => setModuleLoadErrorTab(tab) });
  }, [effectiveAllowedTabs, commitTab]);

  const markQuotaExceeded = useCallback(() => setStorageQuotaExceeded(true), []);

  useEffect(() => {
    if (isCloudLedgerActive || typeof window === 'undefined') return;
    const result = persistLocalStorageJson(STORAGE_KEY, dataset);
    setStorageQuota(result.snapshot); setStorageQuotaExceeded(result.quotaExceeded);
  }, [dataset, isCloudLedgerActive]);
  useEffect(() => {
    if (!isCloudLedgerActive) safeWriteLocalStorage(PRESET_STORAGE_KEY, simulationPreset ?? 'none', markQuotaExceeded);
  }, [simulationPreset, isCloudLedgerActive, markQuotaExceeded]);
  useEffect(() => { safeWriteLocalStorage(SESSION_USER_KEY, currentUserId, markQuotaExceeded); }, [currentUserId, markQuotaExceeded]);
  useEffect(() => {
    safeWriteLocalStorage(DEV_SESSION_KEY, effectiveDevToolsEnabled && isDevSession ? '1' : null, markQuotaExceeded);
  }, [effectiveDevToolsEnabled, isDevSession, markQuotaExceeded]);
  useEffect(() => {
    if (!currentUser) { hydratedNavUserRef.current = null; return; }
    if (hydratedNavUserRef.current !== currentUser.id) {
      hydratedNavUserRef.current = currentUser.id;
      const restored = resolvePersistedActiveTab(currentUser.id, effectiveAllowedTabs);
      if (restored !== activeTabRef.current) commitTab(restored, 'none');
      else persistActiveTab(currentUser.id, restored);
      return;
    }
    if (effectiveAllowedTabs.length > 0 && !effectiveAllowedTabs.includes(activeTab)) commitTab(effectiveAllowedTabs[0], 'none');
  }, [currentUser, effectiveAllowedTabs, activeTab, commitTab]);
  useEffect(() => subscribeNavHashChange((tab) => {
    if ((currentUserIdRef.current || currentUserRef.current) && allowedTabsRef.current.includes(tab) && tab !== activeTabRef.current) commitTab(tab, 'none');
  }), [commitTab]);
  useEffect(() => {
    if (!currentUser || getLoadedModule(activeTab)) return;
    let cancelled = false;
    setIsModuleTransitioning(true);
    void loadTabModule(activeTab).catch(() => { if (!cancelled) setModuleLoadErrorTab(activeTab); }).finally(() => { if (!cancelled) setIsModuleTransitioning(false); });
    return () => { cancelled = true; };
  }, [currentUser, activeTab]);

  const commit = useCallback(
    (next: AloraDataset) => {
      const prevIds = new Set(datasetRef.current.auditLogs.map((entry) => entry.id));
      const newlyAdded = next.auditLogs.filter((entry) => !prevIds.has(entry.id));
      if (isCloudLedgerActive) {
        const actorUser = currentUserRef.current;
        const actor = { name: actorUser?.fullName ?? 'Staf Alora', role: actorUser?.role ?? ('owner' as UserRole) };
        const actionLabel = newlyAdded[0]?.actionCode ?? 'LEDGER_UPDATE';
        const unsavedSummary = newlyAdded.map((e) => e.summary).join(' • ') || 'Perubahan data operasional';
        const pending = commitCloudMutation(prepareDatasetForCloudCommit(next, isSupabaseAuthMode), actor, actionLabel, unsavedSummary, () => {
          if (newlyAdded.length > 0) enqueueAuditLogs([...newlyAdded].reverse());
        });
        lastCommitPromiseRef.current = pending;
        void pending.finally(() => {
          if (lastCommitPromiseRef.current === pending) lastCommitPromiseRef.current = null;
        });
        return;
      }
      if (!assertZeroConservationDrift(next).ok) return;
      lastCommitPromiseRef.current = null; datasetRef.current = next; setDataset(next);
      if (newlyAdded.length > 0) enqueueAuditLogs([...newlyAdded].reverse());
    },
    [isCloudLedgerActive, isSupabaseAuthMode, commitCloudMutation, enqueueAuditLogs]
  );

  const afterServerConfirm = useCallback(
    (onConfirmed: () => void, onRejected?: (message: string) => void) => runAfterServerConfirmation(isCloudLedgerActive ? lastCommitPromiseRef.current : null, onConfirmed, onRejected),
    [isCloudLedgerActive]
  );

  const cloudLoginBlock = getCloudLoginBlockReason({
    isCloudLedgerActive, cloudStatus, cloudVersion, isSupabaseAuthEnabled: isSupabaseAuthMode,
    hasAuthenticatedSupabaseSession, cloudAuthError: isGoLiveAuthRequiredError(cloudNotice?.message),
  });

  const loginWithCredentials = useCallback(
    (identifier: string, pinOrPassword: string): ActionResult<UserProfile> => {
      if (isSupabaseAuthMode) return { ok: false, message: 'Gunakan email/username dan kata sandi akun terdaftar.' };
      if (cloudLoginBlock) return { ok: false, message: cloudLoginBlock };
      const matched = matchHybridUserLogin(dataset.users, identifier, pinOrPassword, {
        devPanelEnabled: effectiveDevToolsEnabled, supabaseAuthEnabled: isSupabaseAuthMode,
      });
      if (matched.kind === 'error') return { ok: false, message: matched.message };
      if (matched.kind === 'dev') {
        resetOnUserSwitch(matched.ownerUser.id); hydratedNavUserRef.current = matched.ownerUser.id; currentUserIdRef.current = matched.ownerUser.id;
        setIsDevSession(true); setCurrentUserId(matched.ownerUser.id); setActiveTab('dashboard');
        return { ok: true, message: 'Mode DEV diaktifkan.', data: matched.ownerUser };
      }
      resetOnUserSwitch(matched.user.id); hydratedNavUserRef.current = matched.user.id; currentUserIdRef.current = matched.user.id;
      setIsDevSession(false); setCurrentUserId(matched.user.id);
      const allowed = getEffectiveAllowedTabs(matched.user, dataset.companySettings.enablePayrollModule);
      setActiveTab(allowed[0] ?? 'dashboard');
      return { ok: true, message: `Masuk sebagai ${matched.user.fullName}`, data: matched.user };
    },
    [isSupabaseAuthMode, cloudLoginBlock, dataset.users, dataset.companySettings.enablePayrollModule, effectiveDevToolsEnabled, setActiveTab, resetOnUserSwitch]
  );

  const loginWithSupabaseCredentials = useCallback(
    async (identifier: string, password: string): Promise<ActionResult<UserProfile>> =>
      (isSupabaseAuthMode ? signInWithCutover(identifier, password) : loginWithCredentials(identifier, password)),
    [isSupabaseAuthMode, signInWithCutover, loginWithCredentials]
  );

  const loginAsRole = useCallback(
    (roleOrUserId: UserRole | string): ActionResult<UserProfile> => {
      if (isSupabaseAuthMode) return { ok: false, message: 'Login cepat peran dinonaktifkan pada mode autentikasi server.' };
      if (cloudLoginBlock) return { ok: false, message: cloudLoginBlock };
      const target = dataset.users.find((u) => u.id === roleOrUserId) ?? dataset.users.find((u) => u.role === roleOrUserId && u.isActive);
      if (!target || !target.isActive) return { ok: false, message: 'Akun pengguna tidak ditemukan atau nonaktif.' };
      resetOnUserSwitch(target.id); hydratedNavUserRef.current = target.id; currentUserIdRef.current = target.id;
      setIsDevSession(false); setCurrentUserId(target.id);
      setActiveTab(getEffectiveAllowedTabs(target, dataset.companySettings.enablePayrollModule)[0] ?? 'dashboard');
      return { ok: true, message: `Masuk sebagai ${target.fullName}`, data: target };
    },
    [isSupabaseAuthMode, cloudLoginBlock, dataset.users, dataset.companySettings.enablePayrollModule, setActiveTab, resetOnUserSwitch]
  );

  const devSwitchRole = useCallback(
    (role: UserRole): ActionResult<UserProfile> => {
      if (!effectiveDevToolsEnabled || isSupabaseAuthMode) return { ok: false, message: 'Panel DEV dinonaktifkan pada mode produksi.' };
      if (cloudLoginBlock) return { ok: false, message: cloudLoginBlock };
      const target = dataset.users.find((u) => u.role === role && u.isActive);
      if (!target) return { ok: false, message: `Tidak ada akun aktif untuk peran ${ROLE_PERMISSIONS[role]?.label ?? role}.` };
      resetOnUserSwitch(target.id); hydratedNavUserRef.current = target.id; currentUserIdRef.current = target.id;
      setIsDevSession(true); setCurrentUserId(target.id);
      setActiveTab(getEffectiveAllowedTabs(target, dataset.companySettings.enablePayrollModule)[0] ?? 'dashboard');
      return { ok: true, message: `DEV switch ke ${target.fullName}`, data: target };
    },
    [cloudLoginBlock, dataset.users, dataset.companySettings.enablePayrollModule, effectiveDevToolsEnabled, setActiveTab, resetOnUserSwitch]
  );

  const loadSimulationDataset = useCallback(
    (preset: SimulationPresetId) => {
      if (isCloudLedgerActive || datasetRef.current.companySettings.goLiveLockdown || isDevSafeMode(isSupabaseAuthMode)) return;
      clearAuditSyncQueue();
      const next = applyDatasetSwapTransition({ dataset: datasetRef.current, simulationPreset: preset, datasetEpoch: 0 }, { kind: 'preset', preset }).dataset;
      datasetRef.current = next; setDataset(next); setSimulationPreset(preset); setDatasetEpoch((e) => e + 1);
    },
    [clearAuditSyncQueue, isCloudLedgerActive, isSupabaseAuthMode]
  );

  const resetSimulationData = useCallback(() => loadSimulationDataset('ringkas'), [loadSimulationDataset]);

  const clearAllOperationalData = useCallback(() => {
    if (isCloudLedgerActive || datasetRef.current.companySettings.goLiveLockdown || isDevSafeMode(isSupabaseAuthMode)) return;
    clearAuditSyncQueue();
    const next = applyDatasetSwapTransition({ dataset: datasetRef.current, simulationPreset: null, datasetEpoch: 0 }, { kind: 'clear' }).dataset;
    datasetRef.current = next; setDataset(next); setSimulationPreset(null); setDatasetEpoch((e) => e + 1);
  }, [clearAuditSyncQueue, isCloudLedgerActive, isSupabaseAuthMode]);

  const requestCloudDatasetReset = useCallback(
    (targetPreset: DemoLedgerPresetTarget, resetKey: string): Promise<CloudResetActionResult> =>
      !effectiveDevToolsEnabled || isDevSafeMode(isSupabaseAuthMode)
        ? Promise.resolve({ ok: false, code: 'GO_LIVE_LOCKED', message: 'Reset dataset demo dinonaktifkan pada lingkungan produksi.' })
        : rawRequestCloudReset(targetPreset, resetKey, currentUserRef.current?.fullName ?? 'Pengelola Demo'),
    [effectiveDevToolsEnabled, isSupabaseAuthMode, rawRequestCloudReset]
  );

  const dismissAuthNotice = useCallback(() => setAuthNotice(null), []);
  const dismissStorageQuotaAlert = useCallback(() => setStorageQuotaExceeded(false), []);
  const dismissModuleLoadError = useCallback(() => setModuleLoadErrorTab(null), []);
  const replaySplashScreen = useCallback(() => setSplashReplayCount((c) => c + 1), []);
  const logout = useCallback(() => {
    currentUserIdRef.current = null; hydratedNavUserRef.current = null;
    setCurrentUserId(null); setIsDevSession(false); setTabTransitionMode('none'); clearPersistedNavState(); resetSessionTransientState(); signOutFromSupabase();
  }, [resetSessionTransientState, signOutFromSupabase]);

  const minStockAlerts = useMemo(() => computeMinStockAlerts(dataset), [dataset]);

  const getValuationByPeriod = useCallback(
    (fromDate?: string, toDate?: string) => (!fromDate && !toDate ? getCachedFactoryValuation(dataset) : calculateFactoryValuation(buildValuationInput(dataset, { fromDate, toDate }))),
    [dataset]
  );
  const valuationReport = useMemo(() => getCachedFactoryValuation(dataset), [
    // eslint-disable-next-line react-hooks/exhaustive-deps
    dataset.models, dataset.fabricMotifs, dataset.fabricRolls, dataset.suratJalanReturs, dataset.spks, dataset.spkMotifs,
    dataset.qcInspections, dataset.fgBatches, dataset.outboundLogs, dataset.customerReturns, dataset.inventoryItems,
    dataset.inventoryTransactions, dataset.pieceRateLedger, dataset.wasteLogs,
  ]);
  const getPayrollSummary = useCallback(
    (fromDate: string, toDate: string, includePaid = false) => buildPayrollRangeSummary({ ledger: dataset.pieceRateLedger, workers: dataset.workers, fromDate, toDate, includePaid }),
    [dataset.pieceRateLedger, dataset.workers]
  );
  const bound = useMemo(() => wrapActionsWithCloudGuard(bindStoreActions(dataset, currentUser, commit), getSyncSaveBlockReason), [dataset, currentUser, commit, getSyncSaveBlockReason]);

  const value: AloraStoreLiveValue = useMemo(
    () => ({
      ...dataset, ...bound, currentUser, isDevSession: effectiveDevToolsEnabled && isDevSession,
      isDevToolsEnabled: effectiveDevToolsEnabled, isSupabaseAuthMode, authNotice, dismissAuthNotice, splashReplayCount, activeTab, tabTransitionMode, navIntent,
      setActiveTab, navigateToTab, clearNavIntent, loginWithCredentials, loginWithSupabaseCredentials, loginAsRole, devSwitchRole,
      simulationPreset, datasetEpoch, loadSimulationDataset, resetSimulationData,
      clearAllOperationalData, replaySplashScreen, logout, minStockAlerts,
      storageQuota, storageQuotaExceeded, dismissStorageQuotaAlert, moduleLoadErrorTab, dismissModuleLoadError,
      isModuleTransitioning, isAuditSyncActive, auditSyncQueue,
      auditSyncPendingCount, auditSyncFailedCount, auditSyncLastError,
      retryFailedAuditSync, resumePendingAuditSync, dismissAuditSyncError,
      isCloudLedgerActive, cloudStatus, cloudVersion, cloudResetEpoch,
      cloudUpdatedByName, cloudUpdatedAt, cloudNotice, reloadCloudLedger,
      requestCloudDatasetReset, dismissCloudNotice, afterServerConfirm,
      valuationReport, getValuationByPeriod, getPayrollSummary,
    }),
    [
      dataset, bound, currentUser, effectiveDevToolsEnabled, isSupabaseAuthMode, authNotice, dismissAuthNotice, isDevSession, splashReplayCount, activeTab,
      tabTransitionMode, navIntent, setActiveTab, navigateToTab, clearNavIntent,
      loginWithCredentials, loginWithSupabaseCredentials, loginAsRole, devSwitchRole, simulationPreset, datasetEpoch,
      loadSimulationDataset, resetSimulationData, clearAllOperationalData,
      replaySplashScreen, logout, minStockAlerts, storageQuota, storageQuotaExceeded,
      dismissStorageQuotaAlert, moduleLoadErrorTab, dismissModuleLoadError, isModuleTransitioning,
      isAuditSyncActive, auditSyncQueue, auditSyncPendingCount, auditSyncFailedCount,
      auditSyncLastError, retryFailedAuditSync, resumePendingAuditSync, dismissAuditSyncError,
      isCloudLedgerActive, cloudStatus, cloudVersion, cloudResetEpoch,
      cloudUpdatedByName, cloudUpdatedAt, cloudNotice, reloadCloudLedger,
      requestCloudDatasetReset, dismissCloudNotice, afterServerConfirm,
      valuationReport, getValuationByPeriod, getPayrollSummary,
    ]
  );

  return <AloraStoreContext.Provider value={value}>{children}</AloraStoreContext.Provider>;
};

export function useOptionalAloraStore(): AloraStoreLiveValue | null { return useContext(AloraStoreContext); }

export function useAloraStore(): AloraStoreLiveValue {
  const ctx = useContext(AloraStoreContext);
  if (!ctx) throw new Error('useAloraStore harus digunakan di dalam <AloraStoreProvider>.');
  return ctx;
}

export * from './storeTypes';
