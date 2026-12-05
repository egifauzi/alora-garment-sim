import type {
  ButtoningAssignment,
  FabricRoll,
  FinishedGoodsBatch,
  MasterModel,
  MinStockAlert,
  NavIntent,
  NavTabId,
  PieceRateLedgerRow,
  ProductionSpk,
  QcInspection,
  SewingAssignment,
  SpkMotifItem,
  SteamEntry,
  UserProfile,
} from '../types';
import {
  canViewFinancials,
  hasRoleCapability,
  ROLE_PERMISSIONS,
} from '../utils/formatters';
import { getRemainingSewingQuota } from './quotaGuards';

export type InsightSeverity = 'critical' | 'attention' | 'healthy';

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
  sewingAssignments: SewingAssignment[];
  buttoningAssignments: ButtoningAssignment[];
  qcInspections: QcInspection[];
  steamEntries: SteamEntry[];
  fgBatches: FinishedGoodsBatch[];
  minStockAlerts: MinStockAlert[];
  pieceRateLedger: PieceRateLedgerRow[];
  enablePayrollModule: boolean;
}

const SEVERITY_RANK: Record<InsightSeverity, number> = { critical: 0, attention: 1, healthy: 2 };

export function buildOperationalInsights(params: BuildOperationalInsightsParams): OperationalInsightCard[] {
  const allowed = new Set(params.allowedTabs);
  const candidates: OperationalInsightCard[] = [];
  const push = (card: OperationalInsightCard) => {
    if (allowed.has(card.targetTab)) candidates.push(card);
  };

  if (hasRoleCapability(params.viewer, 'admin_gudang')) {
    const quarantineCount = params.fabricRolls.filter((r) => r.status === 'karantina_retur').length;
    if (quarantineCount > 0) {
      push({
        id: 'ins-karantina-kain',
        severity: 'critical',
        category: 'Retur Kain',
        title: 'Roll Kain di Karantina Retur',
        metricBadge: `${quarantineCount} Roll`,
        detail: 'Roll kain cacat dari meja gelar menunggu penerbitan Surat Jalan Retur ke pemasok.',
        actionLabel: 'Buat Surat Jalan Retur',
        targetTab: 'gudang_kain',
        targetIntent: { subTab: 'retur_supplier' },
        isFinancial: false,
      });
    }

    const pendingRollScanCount = params.fabricRolls.filter((r) => r.status === 'pending_scan_in').length;
    if (pendingRollScanCount > 0) {
      push({
        id: 'ins-scan-kain',
        severity: 'attention',
        category: 'Gudang Kain',
        title: 'Roll Kain Menunggu Scan Masuk',
        metricBadge: `${pendingRollScanCount} Roll`,
        detail: 'Kedatangan roll kain baru belum dipindai masuk ke lokasi rak gudang.',
        actionLabel: 'Scan Masuk Rak',
        targetTab: 'gudang_kain',
        targetIntent: { subTab: 'scan_spk', openScanner: 'fabric_scan_in' },
        isFinancial: false,
      });
    }

    const pendingFgScanCount = params.fgBatches.filter((b) => b.status === 'pending_scan_in').length;
    if (pendingFgScanCount > 0) {
      push({
        id: 'ins-scan-fg',
        severity: 'attention',
        category: 'Gudang Jadi',
        title: 'Barang Jadi Menunggu Scan Masuk',
        metricBadge: `${pendingFgScanCount} Batch`,
        detail: 'Serah terima dari Tempat Uap menunggu pemindaian masuk ke rak Gudang Jadi.',
        actionLabel: 'Scan Masuk Gudang Jadi',
        targetTab: 'gudang_jadi',
        targetIntent: { subTab: 'scan_masuk_uap', openScanner: 'fg_scan_in' },
        isFinancial: false,
      });
    }
  }

  if (hasRoleCapability(params.viewer, 'admin_produksi')) {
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

    const spkMap = new Map(params.spks.map((s) => [s.id, s]));
    let pendingButtonPcs = 0;
    let waitingSteamPcs = 0;
    for (const sm of params.spkMotifs) {
      const spk = spkMap.get(sm.spkId);
      if (spk && spk.titikKancing > 0) {
        const netSewn = params.sewingAssignments
          .filter((sa) => sa.spkMotifId === sm.id)
          .reduce((s, sa) => s + Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs), 0);
        const buttoned = params.buttoningAssignments
          .filter((ba) => ba.spkMotifId === sm.id)
          .reduce((s, ba) => s + ba.qtyPcs, 0);
        if (netSewn > buttoned) pendingButtonPcs += netSewn - buttoned;
      }
      const passedA = params.qcInspections
        .filter((q) => q.spkMotifId === sm.id)
        .reduce((s, q) => s + q.passedGradeAPcs, 0);
      const steamed = params.steamEntries
        .filter((st) => st.spkMotifId === sm.id)
        .reduce((s, st) => s + st.steamedGradeAPcs, 0);
      if (passedA > steamed) waitingSteamPcs += passedA - steamed;
    }

    if (pendingButtonPcs > 0) {
      push({
        id: 'ins-antrean-kancing',
        severity: 'attention',
        category: 'Proses Kancing',
        title: 'Garapan Menunggu Proses Kancing',
        metricBadge: `${pendingButtonPcs} Pcs`,
        detail: 'Baju model berkancing dari penjahit belum tercatat masuk ke operator kancing.',
        actionLabel: 'Catat Proses Kancing',
        targetTab: 'produksi_cutting_jahit',
        targetIntent: { subTab: 'sewing_button', focusSection: 'buttoning' },
        isFinancial: false,
      });
    }
    if (waitingSteamPcs > 0) {
      push({
        id: 'ins-antrean-uap',
        severity: 'attention',
        category: 'Tempat Uap',
        title: 'Lolos QC Menunggu Tempat Uap',
        metricBadge: `${waitingSteamPcs} Pcs`,
        detail: 'Baju Grade A yang sudah lolos pemeriksaan siap diuap dan diserahkan ke gudang.',
        actionLabel: 'Proses Tempat Uap',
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

  if (canViewFinancials(params.viewer)) {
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
    const zeroRateModels = params.models.filter((m) => m.isActive && m.sewingRateRp === 0).length;
    if (zeroRateModels > 0) {
      push({
        id: 'ins-tarif-kosong',
        severity: 'critical',
        category: 'Tarif Model',
        title: 'Model Aktif Belum Memiliki Tarif Jahit',
        metricBadge: `${zeroRateModels} Model`,
        detail: 'Lengkapi tarif upah jahit agar perhitungan HPP dan upah borongan akurat.',
        actionLabel: 'Lengkapi Tarif Model',
        targetTab: 'laporan_valuasi',
        targetIntent: { subTab: 'hpp_tarif' },
        isFinancial: true,
      });
    }
  }

  if (
    params.viewer !== null &&
    ROLE_PERMISSIONS[params.viewer.role].canManagePayroll &&
    params.enablePayrollModule
  ) {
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
  if (candidates.length > 0) return candidates.slice(0, 4);

  return [{
    id: 'ins-alur-stabil',
    severity: 'healthy',
    category: 'Status Operasional',
    title: 'Alur Produksi Terkendali',
    metricBadge: params.minStockAlerts.length > 0 ? `${params.minStockAlerts.length} Pantauan` : 'Stabil',
    detail: 'Seluruh antrean bahan baku, lantai produksi, dan gudang berjalan terkendali.',
    actionLabel: 'Lihat Ringkasan',
    targetTab: 'dashboard',
    isFinancial: false,
  }];
}
