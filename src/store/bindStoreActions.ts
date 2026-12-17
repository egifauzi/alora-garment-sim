import { assertZeroConservationDrift } from '../services/demoLedgerSync';
import type { ActionResult, UserProfile } from '../types';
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
import { applySubmitGelarBatchInspection } from './gelarDefectActions';
import {
  applyAddInventoryItem,
  applyEditInventoryItem,
  applyInventoryTransaction,
  applySetInventoryItemPrice,
} from './inventoryActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from './qcAndSteamActions';
import { applyRecordQcInProcessLog } from './qcInProcessActions';
import { applyUpdateRejectDisposition } from './rejectDispositionActions';
import {
  applyAssignButtoning,
  applyAssignSewingWork,
  applyCreateMultiMotifSpk,
  applyFlagDefectiveRollAtCutting,
  applySaveCuttingBreakdown,
  applyTransferSewingWork,
  applyWasteAndPermakHelpers,
} from './spkAndSewingActions';
import { applyDropReturnedSpkMotif } from './spkMotifDropAction';
import {
  applyAddMotifToSpk,
  applyCancelSpk,
  applyRemoveMotifFromSpk,
  applyResumePausedSpk,
  applyUpdateSpkMotifTargetRolls,
} from './spkMotifEditActions';
import type { AloraDataset, AloraStoreContextValue } from './storeTypes';
import {
  applyCreateUserAccount,
  applyResetUserPin,
  applyUpdateUserIdentity,
} from './userManagementActions';
import {
  applyCancelWarehouseTransfer,
  applyCreateWarehouseTransfer,
  applyReceiveWarehouseTransfer,
  applyUpsertWarehouseSite,
} from './warehouseActions';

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
  commit: (next: AloraDataset) => void,
): BoundMethods {
  const checkConservation = (next: AloraDataset): string | null => {
    const check = assertZeroConservationDrift(next);
    return check.ok
      ? null
      : 'Perubahan dibatalkan otomatis karena melanggar konsistensi neraca (selisih bukan Rp 0).';
  };
  const run = <T extends { next: AloraDataset }, R>(
    res: ActionResult<T>,
    pick: (data: T) => R,
  ): ActionResult<R> => {
    if (res.ok && res.data) {
      const driftMsg = checkConservation(res.data.next);
      if (driftMsg) return { ok: false, message: driftMsg };
      commit(res.data.next);
      return { ok: true, message: res.message, data: pick(res.data) };
    }
    return { ok: false, message: res.message };
  };
  const runNext = (res: ActionResult<{ next: AloraDataset }>): ActionResult => {
    if (res.ok && res.data) {
      const driftMsg = checkConservation(res.data.next);
      if (driftMsg) return { ok: false, message: driftMsg };
      commit(res.data.next);
      return { ok: true, message: res.message };
    }
    return { ok: false, message: res.message };
  };
  const runState = (res: ActionResult<AloraDataset>): ActionResult => {
    if (res.ok && res.data) {
      const driftMsg = checkConservation(res.data);
      if (driftMsg) return { ok: false, message: driftMsg };
      commit(res.data);
      return { ok: true, message: res.message };
    }
    return { ok: false, message: res.message };
  };

  return {
    addFabricType: (code, name, description) => {
      if (!currentUser || !hasRoleCapability(currentUser, 'admin_gudang')) {
        return { ok: false, message: 'Penambahan jenis bahan hanya diizinkan untuk Admin Gudang.' };
      }
      return run(applyAddFabricType(dataset, code, name, description, currentUser), (d) => d.fabricType);
    },
    deleteFabricType: (fabricTypeId) => runState(applyDeleteFabricType(dataset, currentUser, fabricTypeId)),
    setFabricTypeActive: (fabricTypeId, isActive) =>
      runState(applySetFabricTypeActive(dataset, currentUser, fabricTypeId, isActive)),
    receiveFabricRolls: (payload) =>
      run(
        applyReceiveFabricRolls(dataset, currentUser, payload, { enforceFinancialPriceGuard: true }),
        (d) => ({ motif: d.motif, rolls: d.rolls }),
      ),
    scanInFabricRolls: (qrCodes, rackLocation, options) =>
      run(applyScanInFabricRolls(dataset, currentUser, qrCodes, rackLocation, options), (d) => ({ count: d.count })),
    scanOutRollsToSpk: (spkId, qrCodes, options) =>
      run(applyScanOutRollsToSpk(dataset, currentUser, spkId, qrCodes, options), (d) => ({ count: d.count })),
    createSuratJalanRetur: (params) =>
      run(applyCreateSuratJalanRetur(dataset, currentUser, params), (d) => d.sj),
    updateSuratJalanReturStatus: (params) =>
      runState(applyUpdateSuratJalanStatus(dataset, currentUser, params)),
    settleRollFinancePrice: (rollIds, pricePerYardRp) =>
      runNext(applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'settle_roll_price', rollIds, pricePerYardRp })),
    correctConfirmedRollPrice: (params) =>
      runNext(applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'correct_roll_price', ...params })),
    createMultiMotifSpk: (payload) =>
      run(applyCreateMultiMotifSpk(dataset, currentUser, payload), (d) => d.spk),
    addMotifToSpk: (payload) =>
      run(applyAddMotifToSpk(dataset, currentUser, payload), (d) => d.spkMotif),
    updateSpkMotifTargetRolls: (payload) =>
      run(applyUpdateSpkMotifTargetRolls(dataset, currentUser, payload), (d) => d.spkMotif),
    removeMotifFromSpk: (payload) => runState(applyRemoveMotifFromSpk(dataset, currentUser, payload)),
    dropReturnedSpkMotif: (payload) =>
      run(applyDropReturnedSpkMotif(dataset, currentUser, payload), (d) => d.spkMotif),
    cancelSpk: (payload) => run(applyCancelSpk(dataset, currentUser, payload), (d) => d.spk),
    resumePausedSpk: (payload) => run(applyResumePausedSpk(dataset, currentUser, payload), (d) => d.spk),
    submitGelarBatchInspection: (payload) =>
      run(applySubmitGelarBatchInspection(dataset, currentUser, payload), (d) => ({
        processedCount: d.processedCount,
        paused: d.paused,
      })),
    flagDefectiveRollAtCutting: (params) =>
      run(applyFlagDefectiveRollAtCutting(dataset, currentUser, params), (d) => d.roll),
    saveSpkCuttingBreakdown: (params) =>
      runState(applySaveCuttingBreakdown(dataset, currentUser, params, { enforceRuntimeGuards: true })),
    logRemnantPermakManual: (params) =>
      runNext(applyWasteAndPermakHelpers(dataset, currentUser, { kind: 'permak', ...params })),
    logWasteMajun: (params) =>
      run(applyWasteAndPermakHelpers(dataset, currentUser, { kind: 'waste_add', ...params }), (d) => d.waste!),
    markWasteSold: (params) =>
      runNext(applyWasteAndPermakHelpers(dataset, currentUser, { kind: 'waste_sold', ...params })),
    assignSewingWork: (params) =>
      run(applyAssignSewingWork(dataset, currentUser, params), (d) => d.assignment),
    transferSewingWork: (params) => runState(applyTransferSewingWork(dataset, currentUser, params)),
    assignButtoningWork: (params) =>
      run(applyAssignButtoning(dataset, currentUser, params), (d) => d.buttoning),
    recordQcInProcessLog: (params) =>
      run(applyRecordQcInProcessLog(dataset, currentUser, params), (d) => d.entry),
    recordQcInspection: (params) =>
      run(applyRecordQcInspection(dataset, currentUser, params), (d) => d.qc),
    updateRejectDisposition: (params) =>
      run(applyUpdateRejectDisposition(dataset, currentUser, params), (d) => d.record),
    recordSteamHandover: (params) =>
      run(applyRecordSteamHandover(dataset, currentUser, params), (d) => ({ batch: d.batch, units: d.units })),
    scanInFgBatchOrUnits: (params) =>
      run(applyScanInFgBatchOrUnits(dataset, currentUser, params), (d) => ({ count: d.count })),
    recordFgOutbound: (params) =>
      run(applyRecordFgOutbound(dataset, currentUser, params), (d) => d.outbound),
    logCustomerReturn: (params) =>
      run(applyLogCustomerReturn(dataset, currentUser, params), (d) => d.customerReturn),
    resolveCustomerReturnQc: (params) =>
      runState(applyResolveCustomerReturnQc(dataset, currentUser, params)),
    addInventoryItem: (params) => {
      if (!currentUser || !hasRoleCapability(currentUser, 'admin_inventory')) {
        return { ok: false, message: 'Penambahan barang inventory hanya diizinkan untuk Admin Inventory.' };
      }
      return run(applyAddInventoryItem(dataset, params, currentUser), (d) => d.item);
    },
    editInventoryItem: (params) =>
      run(applyEditInventoryItem(dataset, currentUser, params), (d) => d.item),
    setInventoryItemUnitPrice: (params) =>
      run(applySetInventoryItemPrice(dataset, currentUser, params), (d) => d.item),
    recordInventoryTransaction: (params) =>
      runState(applyInventoryTransaction(dataset, currentUser, params)),
    upsertWarehouseSite: (params) =>
      run(applyUpsertWarehouseSite(dataset, currentUser, params), (d) => d.site),
    createWarehouseTransfer: (params) =>
      run(applyCreateWarehouseTransfer(dataset, currentUser, params), (d) => d.transfer),
    receiveWarehouseTransfer: (params) =>
      run(applyReceiveWarehouseTransfer(dataset, currentUser, params), (d) => d.transfer),
    cancelWarehouseTransfer: (params) =>
      run(applyCancelWarehouseTransfer(dataset, currentUser, params), (d) => d.transfer),
    updateCompanySettings: (patch) =>
      runNext(applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'settings', patch })),
    upsertMasterModel: (payload) =>
      run(applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'upsert_model', payload }), (d) => d.model!),
    upsertWorker: (params) =>
      run(applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'upsert_worker', ...params }), (d) => d.worker!),
    updateUserRoleCapabilities: (params) =>
      runNext(applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'update_user', ...params })),
    createUserAccount: (params) =>
      run(applyCreateUserAccount(dataset, currentUser, params), (d) => d.user),
    updateUserIdentity: (params) =>
      run(applyUpdateUserIdentity(dataset, currentUser, params), (d) => d.user),
    resetUserPin: (params) => runState(applyResetUserPin(dataset, currentUser, params)),
    adjustPieceRateLedgerRow: (params) =>
      runNext(applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'adjust_ledger', ...params })),
    commitPayrollRun: (params) =>
      run(applyAdminAndPayrollHelpers(dataset, currentUser, { kind: 'commit_payroll', ...params }), (d) => d.payrollRun!),
  };
}
