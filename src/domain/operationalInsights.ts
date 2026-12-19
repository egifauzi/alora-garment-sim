import type {
  ButtoningAssignment, FabricRoll, FinishedGoodsBatch, FinishedGoodsUnit, MasterModel,
  MinStockAlert, NavIntent, NavTabId, PieceRateLedgerRow, ProductionSpk, QcInspection,
  SewingAssignment, SpkMotifItem, SteamEntry, UserProfile, WarehouseTransferRecord, Worker,
} from '../types';
import { buildWarehouseTransitInsight, filterNonDuplicateDashboardInsights } from './dashboardInsightFilter';
export { filterNonDuplicateDashboardInsights };
import { canActorManagePayroll } from '../store/adminAndPayrollHelpers';
import { canViewFinancials, hasRoleCapability } from '../utils/formatters';
import { getRemainingButtoningQuota, getRemainingSewingQuota } from './quotaGuards';
import { filterMinStockAlertsForViewer } from './roleWorkspaceHelpers';
import {
  computePerMotifReadyForSteamPcs,
  isRollAwaitingReturPickup,
  isRollAwaitingSjRetur,
  isRollPendingWarehouseScanIn,
} from './spkRollAndQuarantineMetrics';

export type InsightSeverity = 'critical' | 'warning' | 'attention' | 'healthy';

export interface OperationalInsightCard {
  id: string;
  severity: InsightSeverity;
  category: string;
  title: string;
  metricBadge: string;
  detail: string;
  actionLabel: string;
  targetTab: NavTabId;
  targetIntent?: NavIntent;
  isFinancial: boolean;
}

export interface BuildOperationalInsightsParams {
  viewer: UserProfile | null;
  allowedTabs: NavTabId[];
  fabricRolls: FabricRoll[];
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  workers?: Worker[];
  sewingAssignments: SewingAssignment[];
  buttoningAssignments: ButtoningAssignment[];
  qcInspections: QcInspection[];
  steamEntries: SteamEntry[];
  fgBatches: FinishedGoodsBatch[];
  fgUnits?: readonly FinishedGoodsUnit[];
  minStockAlerts: MinStockAlert[];
  pieceRateLedger: PieceRateLedgerRow[];
  warehouseTransfers?: WarehouseTransferRecord[];
  enablePayrollModule: boolean;
}

export type OperationalInsightsInput = BuildOperationalInsightsParams;

const SEVERITY_RANK: Record<InsightSeverity, number> = {
  critical: 0,
  warning: 1,
  attention: 1,
  healthy: 2,
};

export function buildOperationalInsights(params: BuildOperationalInsightsParams): OperationalInsightCard[] {
  const allowed = new Set(params.allowedTabs);
  const candidates: OperationalInsightCard[] = [];
  const push = (card: OperationalInsightCard) => {
    if (allowed.has(card.targetTab)) candidates.push(card);
  };

  if (hasRoleCapability(params.viewer, 'admin_gudang')) {
    const pickupReturCount = params.fabricRolls.filter(isRollAwaitingReturPickup).length;
    if (pickupReturCount > 0) {
      push({
        id: 'ins-jemput-retur-kain',
        severity: 'critical',
        category: 'Jemput Retur',
        title: `${pickupReturCount} Roll Cacat Menunggu Dijemput di Ruang Produksi`,
        metricBadge: `${pickupReturCount} Roll`,
        detail: 'Roll kain cacat dari Meja Gelar menunggu dijemput dan dipindai masuk ke Rak Retur oleh Admin Gudang.',
        actionLabel: 'Terima Roll Cacat (Retur)',
        targetTab: 'gudang_kain',
        targetIntent: { subTab: 'retur_supplier' },
        isFinancial: false,
      });
    }

    const returRackCount = params.fabricRolls.filter(isRollAwaitingSjRetur).length;
    if (returRackCount > 0) {
      push({
        id: 'ins-karantina-kain',
        severity: 'critical',
        category: 'Retur Kain',
        title: 'Roll Kain di Rak Retur (Siap SJ)',
        metricBadge: `${returRackCount} Roll`,
        detail: 'Roll kain cacat di Rak Retur menunggu penerbitan Surat Jalan Retur ke pemasok.',
        actionLabel: 'Buat Surat Jalan Retur',
        targetTab: 'gudang_kain',
        targetIntent: { subTab: 'retur_supplier' },
        isFinancial: false,
      });
    }

    const pendingRollScanCount = params.fabricRolls.filter(isRollPendingWarehouseScanIn).length;
    if (pendingRollScanCount > 0) {
      push({
        id: 'ins-scan-kain',
        severity: 'attention',
        category: 'Gudang Kain',
        title: 'Roll Kain Menunggu Scan Masuk',
        metricBadge: `${pendingRollScanCount} Roll`,
        detail: 'Roll kain masuk atau pengembalian dari meja gelar belum dipindai ke rak gudang.',
        actionLabel: 'Scan Masuk Rak',
        targetTab: 'gudang_kain',
        targetIntent: { subTab: 'scan_spk', openScanner: 'fabric_scan_in' },
        isFinancial: false,
      });
    }

    const pendingFgBatches = params.fgBatches.filter((b) =>
      b.trackingMode === 'batch'
        ? b.status === 'pending_scan_in'
        : params.fgUnits
          ? params.fgUnits.some((u) => u.batchId === b.id && u.status === 'pending_scan_in')
          : b.status === 'pending_scan_in'
    );
    if (pendingFgBatches.length > 0) {
      push({
        id: 'ins-scan-fg',
        severity: 'attention',
        category: 'Gudang Jadi',
        title: 'Barang Jadi Menunggu Scan Masuk',
        metricBadge: `${pendingFgBatches.length} Batch`,
        detail: 'Serah terima dari Final QC menunggu pemindaian masuk ke rak Gudang Jadi.',
        actionLabel: 'Scan Masuk Gudang Jadi',
        targetTab: 'gudang_jadi',
        targetIntent: { subTab: 'scan_masuk_uap', openScanner: 'fg_scan_in' },
        isFinancial: false,
      });
    }
  }

  const isFloorProd = hasRoleCapability(params.viewer, 'admin_produksi');
  const canSeeButtonQueue =
    isFloorProd ||
    hasRoleCapability(params.viewer, 'owner') ||
    hasRoleCapability(params.viewer, 'koordinator_produksi');

  if (isFloorProd) {
    const unallocatedCutPcs = params.spkMotifs.reduce(
      (sum, sm) => sum + getRemainingSewingQuota(sm, params.sewingAssignments),
      0
    );
    if (unallocatedCutPcs > 0) {
      push({
        id: 'ins-kuota-jahit',
        severity: 'attention',
        category: 'Lantai Jahit',
        title: 'Potongan Siap Bagi ke Penjahit',
        metricBadge: `${unallocatedCutPcs} Pcs`,
        detail: 'Hasil potong kain tersedia dan menunggu pembagian kuota garapan penjahit.',
        actionLabel: 'Bagi Garapan Jahit',
        targetTab: 'produksi_cutting_jahit',
        targetIntent: { subTab: 'sewing_button' },
        isFinancial: false,
      });
    }
  }

  if (canSeeButtonQueue) {
    const spkMap = new Map(params.spks.map((s) => [s.id, s]));
    let pendingButtonPcs = 0;
    for (const sm of params.spkMotifs) {
      const spk = spkMap.get(sm.spkId);
      if (spk && spk.titikKancing > 0) {
        pendingButtonPcs += getRemainingButtoningQuota({
          spkMotifId: sm.id,
          sewingAssignments: params.sewingAssignments,
          buttoningAssignments: params.buttoningAssignments,
          qcInspections: params.qcInspections,
          pieceRateLedger: params.pieceRateLedger,
        });
      }
    }
    const waitingSteamPcs = isFloorProd
      ? computePerMotifReadyForSteamPcs(params.spkMotifs, params.qcInspections, params.steamEntries)
      : 0;

    if (pendingButtonPcs > 0) {
      push({
        id: 'ins-antrean-kancing',
        severity: 'attention',
        category: 'Proses Kancing',
        title: 'Garapan Menunggu Proses Kancing',
        metricBadge: `${pendingButtonPcs} Pcs`,
        detail: 'Baju model berkancing dari penjahit belum tercatat masuk ke operator kancing.',
        actionLabel: isFloorProd ? 'Catat Proses Kancing' : 'Pantau Antrean Kancing',
        targetTab: 'produksi_cutting_jahit',
        targetIntent: { subTab: 'sewing_button', focusSection: 'buttoning' },
        isFinancial: false,
      });
    }
    if (isFloorProd && waitingSteamPcs > 0) {
      push({
        id: 'ins-antrean-uap',
        severity: 'attention',
        category: 'Label & Reject FG',
        title: 'Hasil QC Belum Berlabel',
        metricBadge: `${waitingSteamPcs} Pcs`,
        detail: 'Baju Grade A yang sudah lolos pemeriksaan siap diterbitkan label QR dan diserahkan ke gudang.',
        actionLabel: 'Label & Reject FG',
        targetTab: 'produksi_cutting_jahit',
        targetIntent: { subTab: 'steam_fg' },
        isFinancial: false,
      });
    }
  }

  if (hasRoleCapability(params.viewer, 'admin_inventory')) {
    const accAlertCount = params.minStockAlerts.filter((a) => a.source !== 'kain').length;
    if (accAlertCount > 0) {
      push({
        id: 'ins-stok-aksesoris',
        severity: 'attention',
        category: 'Aksesoris & Part',
        title: 'Stok Aksesoris / Part Menipis',
        metricBadge: `${accAlertCount} Item`,
        detail: 'Item aksesoris, label, atau sparepart menyentuh batas pengaman gudang.',
        actionLabel: 'Catat Stok Masuk',
        targetTab: 'aksesoris_sparepart',
        targetIntent: { subTab: 'mutasi' },
        isFinancial: false,
      });
    }
  }

  const transitCard = buildWarehouseTransitInsight(params.viewer, allowed, params.warehouseTransfers);
  if (transitCard) push(transitCard);

  const canSeePausedSpk =
    hasRoleCapability(params.viewer, 'koordinator_produksi') ||
    hasRoleCapability(params.viewer, 'admin_gudang') ||
    hasRoleCapability(params.viewer, 'admin_produksi') ||
    hasRoleCapability(params.viewer, 'owner');
  if (canSeePausedSpk) {
    const pausedSpks = params.spks.filter((s) => s.status === 'ditunda_kain_cacat');
    if (pausedSpks.length > 0) {
      const useSpkTab = allowed.has('perencanaan_spk');
      push({
        id: 'ins-spk-ditunda-cacat',
        severity: 'warning',
        category: 'Kendala Kain',
        title: 'SPK Ditunda Akibat Kain Cacat',
        metricBadge: `${pausedSpks.length} SPK`,
        detail: 'Terdapat SPK yang ditunda sementara karena temuan roll kain cacat di meja gelar.',
        actionLabel: useSpkTab ? 'Tinjau SPK Ditunda' : 'Scan-Out Roll Pengganti',
        targetTab: useSpkTab ? 'perencanaan_spk' : 'gudang_kain',
        ...(useSpkTab ? {} : { targetIntent: { subTab: 'scan_spk' } }),
        isFinancial: false,
      });
    }
  }

  if (canViewFinancials(params.viewer)) {
    const uncompensatedRejectQcs = params.qcInspections.filter(
      (q) => (q.rejectTailorPcs ?? 0) > 0 && !q.rejectCompensatedLedgerRowId
    );
    if (uncompensatedRejectQcs.length > 0 && params.enablePayrollModule) {
      const rejectPcsTotal = uncompensatedRejectQcs.reduce(
        (sum, q) => sum + Math.max(0, q.rejectTailorPcs ?? 0),
        0
      );
      push({
        id: 'ins-potongan-reject-penjahit',
        severity: 'warning',
        category: 'Pengingat Potongan',
        title: 'Reject Jahit Belum Dikompensasi',
        metricBadge: `${rejectPcsTotal} Pcs`,
        detail: `${uncompensatedRejectQcs.length} hasil QC mencatat reject tanggung jawab penjahit yang menunggu penyesuaian Finance.`,
        actionLabel: 'Catat Penyesuaian Payroll',
        targetTab: 'payroll_borongan',
        isFinancial: true,
      });
    }
    const pendingFinanceRolls = params.fabricRolls.filter((r) => r.priceStatus === 'pending_finance').length;
    if (pendingFinanceRolls > 0) {
      push({
        id: 'ins-nota-kain',
        severity: 'critical',
        category: 'Verifikasi Harga',
        title: 'Roll Kain Menunggu Harga Nota',
        metricBadge: `${pendingFinanceRolls} Roll`,
        detail: 'Terdapat roll kain masuk tanpa harga faktur yang perlu dilengkapi oleh Finance.',
        actionLabel: 'Konfirmasi Harga Nota',
        targetTab: 'laporan_valuasi',
        targetIntent: { subTab: 'rekonsiliasi_aset', focusSection: 'pending_roll_price' },
        isFinancial: true,
      });
    }
    const hasActiveCmtWorker = (params.workers ?? []).some(
      (w) => w.isActive && w.workerType === 'cmt_maklon'
    );
    let hasMissingSewing = false;
    let hasMissingButton = false;
    let hasMissingCmt = false;
    let zeroRateModels = 0;
    for (const m of params.models) {
      if (!m.isActive) continue;
      const missingSew = m.sewingRateRp === 0;
      const missingBtn =
        m.closureType === 'button' && m.lubangRatePerTitikRp + m.pasangRatePerTitikRp === 0;
      const missingCmt = hasActiveCmtWorker && m.cmtRateRp === 0;
      if (missingSew || missingBtn || missingCmt) {
        zeroRateModels += 1;
        if (missingSew) hasMissingSewing = true;
        if (missingBtn) hasMissingButton = true;
        if (missingCmt) hasMissingCmt = true;
      }
    }
    if (zeroRateModels > 0) {
      const missingParts: string[] = [];
      if (hasMissingSewing) missingParts.push('tarif jahit');
      if (hasMissingButton) missingParts.push('tarif lubang/pasang kancing');
      if (hasMissingCmt) missingParts.push('tarif CMT maklon');
      push({
        id: 'ins-tarif-kosong',
        severity: 'critical',
        category: 'Tarif Model',
        title: 'Model Aktif Belum Memiliki Tarif Lengkap',
        metricBadge: `${zeroRateModels} Model`,
        detail: `Lengkapi ${missingParts.join(', ')} yang masih Rp 0 agar perhitungan ${
          params.enablePayrollModule ? 'HPP dan upah borongan' : 'HPP'
        } akurat.`,
        actionLabel: 'Lengkapi Tarif Model',
        targetTab: 'laporan_valuasi',
        targetIntent: { subTab: 'hpp_tarif' },
        isFinancial: true,
      });
    }
  }

  if (canActorManagePayroll(params.viewer) && params.enablePayrollModule) {
    const unpaidCount = params.pieceRateLedger.filter((lr) => lr.status === 'unpaid').length;
    if (unpaidCount > 0) {
      push({
        id: 'ins-upah-belum-lunas',
        severity: 'attention',
        category: 'Payroll Borongan',
        title: 'Item Upah Borongan Belum Dibayar',
        metricBadge: `${unpaidCount} Item`,
        detail: 'Hasil kerja terverifikasi QC siap ditinjau untuk penarikan pembayaran periode ini.',
        actionLabel: 'Tinjau Rekap Payroll',
        targetTab: 'payroll_borongan',
        isFinancial: true,
      });
    }
  }

  candidates.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  if (candidates.length > 0) return candidates;

  const scopedAlertCount = filterMinStockAlertsForViewer(
    params.minStockAlerts,
    params.allowedTabs
  ).length;

  return [{
    id: 'ins-alur-stabil',
    severity: 'healthy',
    category: 'Status Operasional',
    title: 'Alur Produksi Terkendali',
    metricBadge: scopedAlertCount > 0 ? `${scopedAlertCount} Pantauan` : 'Stabil',
    detail: 'Seluruh antrean bahan baku, lantai produksi, dan gudang berjalan terkendali.',
    actionLabel: 'Lihat Ringkasan',
    targetTab: 'dashboard',
    isFinancial: false,
  }];
}
