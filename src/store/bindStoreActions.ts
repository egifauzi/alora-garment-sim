import type { UserProfile } from '../types';
import { hasRoleCapability } from '../utils/formatters';
import { applyAdminAndPayrollHelpers } from './adminAndPayrollActions';
import {
  applyAddFabricType,
  applyCreateSuratJalanRetur,
  applyDeleteFabricType,
  applyReceiveFabricRolls,
  applyScanInFabricRolls,
  applyScanOutRollsToSpk,
  applySetFabricTypeActive,
  applyUpdateSuratJalanStatus,
} from './fabricActions';
import {
  applyLogCustomerReturn,
  applyRecordFgOutbound,
  applyResolveCustomerReturnQc,
  applyScanInFgBatchOrUnits,
} from './fgActions';
import {
  applyAddInventoryItem,
  applyEditInventoryItem,
  applyInventoryTransaction,
  applySetInventoryItemPrice,
} from './inventoryActions';
import { applyRecordQcInProcessLog } from './qcInProcessActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from './qcAndSteamActions';
import { applySubmitGelarBatchInspection } from './gelarDefectActions';
import {
  applyAddMotifToSpk,
  applyCancelSpk,
  applyRemoveMotifFromSpk,
  applyResumePausedSpk,
  applyUpdateSpkMotifTargetRolls,
} from './spkMotifEditActions';
import {
  applyAssignButtoning,
  applyAssignSewingWork,
  applyCreateMultiMotifSpk,
  applyFlagDefectiveRollAtCutting,
  applySaveCuttingBreakdown,
  applyTransferSewingWork,
  applyWasteAndPermakHelpers,
} from './spkAndSewingActions';
import {
  applyCreateUserAccount,
  applyResetUserPin,
  applyUpdateUserIdentity,
} from './userManagementActions';
import type { AloraDataset, AloraStoreContextValue } from './storeTypes';

type NonBoundStoreKeys =
  | keyof AloraDataset | 'currentUser' | 'isDevSession' | 'splashReplayCount'
  | 'activeTab' | 'tabTransitionMode' | 'navIntent' | 'setActiveTab' | 'navigateToTab'
  | 'clearNavIntent' | 'loginWithCredentials' | 'loginAsRole' | 'devSwitchRole'
  | 'resetSimulationData' | 'clearAllOperationalData' | 'replaySplashScreen' | 'logout'
  | 'minStockAlerts' | 'storageQuota' | 'storageQuotaExceeded'
  | 'isAuditSyncActive' | 'auditSyncQueue' | 'auditSyncPendingCount'
  | 'auditSyncFailedCount' | 'auditSyncLastError' | 'retryFailedAuditSync'
  | 'dismissAuditSyncError' | 'valuationReport'
  | 'getValuationByPeriod' | 'getPayrollSummary';

type BoundMethods = Omit<AloraStoreContextValue, NonBoundStoreKeys>;

export function bindStoreActions(
  dataset: AloraDataset,
  currentUser: UserProfile | null,
  commit: (next: AloraDataset) => void
): BoundMethods {
  return {
    addFabricType: (code, name, description) => {
      if (!currentUser || !hasRoleCapability(currentUser, 'admin_gudang')) {
        return { ok: false, message: 'Penambahan jenis bahan hanya diizinkan untuk Admin Gudang.' };
      }
      const res = applyAddFabricType(dataset, code, name, description, currentUser);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.fabricType };
      }
      return { ok: false, message: res.message };
    },
    deleteFabricType: (fabricTypeId) => {
      const res = applyDeleteFabricType(dataset, currentUser, fabricTypeId);
      if (res.ok && res.data) commit(res.data);
      return { ok: res.ok, message: res.message };
    },
    setFabricTypeActive: (fabricTypeId, isActive) => {
      const res = applySetFabricTypeActive(dataset, currentUser, fabricTypeId, isActive);
      if (res.ok && res.data) commit(res.data);
      return { ok: res.ok, message: res.message };
    },
    receiveFabricRolls: (payload) => {
      const res = applyReceiveFabricRolls(dataset, currentUser, payload, {
        enforceFinancialPriceGuard: true,
      });
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: { motif: res.data.motif, rolls: res.data.rolls } };
      }
      return { ok: false, message: res.message };
    },
    scanInFabricRolls: (qrCodes, rackLocation, options) => {
      const res = applyScanInFabricRolls(dataset, currentUser, qrCodes, rackLocation, options);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: { count: res.data.count } };
      }
      return { ok: false, message: res.message };
    },
    scanOutRollsToSpk: (spkId, qrCodes, options) => {
      const res = applyScanOutRollsToSpk(dataset, currentUser, spkId, qrCodes, options);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: { count: res.data.count } };
      }
      return { ok: false, message: res.message };
    },
    createSuratJalanRetur: (params) => {
      const res = applyCreateSuratJalanRetur(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.sj };
      }
      return { ok: false, message: res.message };
    },
    updateSuratJalanReturStatus: (params) => {
      const res = applyUpdateSuratJalanStatus(dataset, currentUser, params);
      if (res.ok && res.data) commit(res.data);
      return { ok: res.ok, message: res.message };
    },
    settleRollFinancePrice: (rollIds, pricePerYardRp) => {
      const res = applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'settle_roll_price', rollIds, pricePerYardRp });
      if (res.ok && res.data) commit(res.data.next);
      return { ok: res.ok, message: res.message };
    },
    correctConfirmedRollPrice: (params) => {
      const res = applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'correct_roll_price', ...params });
      if (res.ok && res.data) commit(res.data.next);
      return { ok: res.ok, message: res.message };
    },
    createMultiMotifSpk: (payload) => {
      const res = applyCreateMultiMotifSpk(dataset, currentUser, payload);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.spk };
      }
      return { ok: false, message: res.message };
    },
    addMotifToSpk: (payload) => {
      const res = applyAddMotifToSpk(dataset, currentUser, payload);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.spkMotif };
      }
      return { ok: false, message: res.message };
    },
    updateSpkMotifTargetRolls: (payload) => {
      const res = applyUpdateSpkMotifTargetRolls(dataset, currentUser, payload);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.spkMotif };
      }
      return { ok: false, message: res.message };
    },
    removeMotifFromSpk: (payload) => {
      const res = applyRemoveMotifFromSpk(dataset, currentUser, payload);
      if (res.ok && res.data) commit(res.data);
      return { ok: res.ok, message: res.message };
    },
    cancelSpk: (payload) => {
      const res = applyCancelSpk(dataset, currentUser, payload);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.spk };
      }
      return { ok: false, message: res.message };
    },
    resumePausedSpk: (payload) => {
      const res = applyResumePausedSpk(dataset, currentUser, payload);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.spk };
      }
      return { ok: false, message: res.message };
    },
    submitGelarBatchInspection: (payload) => {
      const res = applySubmitGelarBatchInspection(dataset, currentUser, payload);
      if (res.ok && res.data) {
        commit(res.data.next);
        return {
          ok: true,
          message: res.message,
          data: { processedCount: res.data.processedCount, paused: res.data.paused },
        };
      }
      return { ok: false, message: res.message };
    },
    flagDefectiveRollAtCutting: (params) => {
      const res = applyFlagDefectiveRollAtCutting(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.roll };
      }
      return { ok: false, message: res.message };
    },
    saveSpkCuttingBreakdown: (params) => {
      const res = applySaveCuttingBreakdown(dataset, currentUser, params, { enforceRuntimeGuards: true });
      if (res.ok && res.data) commit(res.data);
      return { ok: res.ok, message: res.message };
    },
    logRemnantPermakManual: (params) => {
      const res = applyWasteAndPermakHelpers(dataset, currentUser, { kind: 'permak', ...params });
      if (res.ok && res.data) commit(res.data.next);
      return { ok: res.ok, message: res.message };
    },
    logWasteMajun: (params) => {
      const res = applyWasteAndPermakHelpers(dataset, currentUser, { kind: 'waste_add', ...params });
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.waste };
      }
      return { ok: false, message: res.message };
    },
    markWasteSold: (params) => {
      const res = applyWasteAndPermakHelpers(dataset, currentUser, { kind: 'waste_sold', ...params });
      if (res.ok && res.data) commit(res.data.next);
      return { ok: res.ok, message: res.message };
    },
    assignSewingWork: (params) => {
      const res = applyAssignSewingWork(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.assignment };
      }
      return { ok: false, message: res.message };
    },
    transferSewingWork: (params) => {
      const res = applyTransferSewingWork(dataset, currentUser, params);
      if (res.ok && res.data) commit(res.data);
      return { ok: res.ok, message: res.message };
    },
    assignButtoningWork: (params) => {
      const res = applyAssignButtoning(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.buttoning };
      }
      return { ok: false, message: res.message };
    },
    recordQcInProcessLog: (params) => {
      const res = applyRecordQcInProcessLog(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.entry };
      }
      return { ok: false, message: res.message };
    },
    recordQcInspection: (params) => {
      const res = applyRecordQcInspection(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.qc };
      }
      return { ok: false, message: res.message };
    },
    recordSteamHandover: (params) => {
      const res = applyRecordSteamHandover(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: { batch: res.data.batch, units: res.data.units } };
      }
      return { ok: false, message: res.message };
    },
    scanInFgBatchOrUnits: (params) => {
      const res = applyScanInFgBatchOrUnits(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: { count: res.data.count } };
      }
      return { ok: false, message: res.message };
    },
    recordFgOutbound: (params) => {
      const res = applyRecordFgOutbound(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.outbound };
      }
      return { ok: false, message: res.message };
    },
    logCustomerReturn: (params) => {
      const res = applyLogCustomerReturn(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.customerReturn };
      }
      return { ok: false, message: res.message };
    },
    resolveCustomerReturnQc: (params) => {
      const res = applyResolveCustomerReturnQc(dataset, currentUser, params);
      if (res.ok && res.data) commit(res.data);
      return { ok: res.ok, message: res.message };
    },
    addInventoryItem: (params) => {
      if (!currentUser || !hasRoleCapability(currentUser, 'admin_inventory')) {
        return { ok: false, message: 'Penambahan barang inventory hanya diizinkan untuk Admin Inventory.' };
      }
      const res = applyAddInventoryItem(dataset, params, currentUser);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.item };
      }
      return { ok: false, message: res.message };
    },
    editInventoryItem: (params) => {
      const res = applyEditInventoryItem(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.item };
      }
      return { ok: false, message: res.message };
    },
    setInventoryItemUnitPrice: (params) => {
      const res = applySetInventoryItemPrice(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.item };
      }
      return { ok: false, message: res.message };
    },
    recordInventoryTransaction: (params) => {
      const res = applyInventoryTransaction(dataset, currentUser, params);
      if (res.ok && res.data) commit(res.data);
      return { ok: res.ok, message: res.message };
    },
    updateCompanySettings: (patch) => {
      const res = applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'settings', patch });
      if (res.ok && res.data) commit(res.data.next);
      return { ok: res.ok, message: res.message };
    },
    upsertMasterModel: (payload) => {
      const res = applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'upsert_model', payload });
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.model };
      }
      return { ok: false, message: res.message };
    },
    upsertWorker: (params) => {
      const res = applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'upsert_worker', ...params });
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.worker };
      }
      return { ok: false, message: res.message };
    },
    updateUserRoleCapabilities: (params) => {
      const res = applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'update_user', ...params });
      if (res.ok && res.data) commit(res.data.next);
      return { ok: res.ok, message: res.message };
    },
    createUserAccount: (params) => {
      const res = applyCreateUserAccount(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.user };
      }
      return { ok: false, message: res.message };
    },
    updateUserIdentity: (params) => {
      const res = applyUpdateUserIdentity(dataset, currentUser, params);
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.user };
      }
      return { ok: false, message: res.message };
    },
    resetUserPin: (params) => {
      const res = applyResetUserPin(dataset, currentUser, params);
      if (res.ok && res.data) commit(res.data);
      return { ok: res.ok, message: res.message };
    },
    adjustPieceRateLedgerRow: (params) => {
      const res = applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'adjust_ledger', ...params });
      if (res.ok && res.data) commit(res.data.next);
      return { ok: res.ok, message: res.message };
    },
    commitPayrollRun: (params) => {
      const res = applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'commit_payroll', ...params });
      if (res.ok && res.data) {
        commit(res.data.next);
        return { ok: true, message: res.message, data: res.data.payrollRun };
      }
      return { ok: false, message: res.message };
    },
  };
}
