import type {
  ButtoningAssignment,
  CustomerReturn,
  FabricRoll,
  FactoryValuationReport,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  InventoryItem,
  MasterModel,
  MinStockAlert,
  NavTabId,
  PieceRateLedgerRow,
  ProductionSpk,
  QcInspection,
  SewingAssignment,
  SpkMotifItem,
  SteamEntry,
  SuratJalanRetur,
  UserProfile,
} from '../types';
import { canViewFinancials } from '../utils/formatters';
import {
  getRemainingButtoningQuota,
  getRemainingSewingQuota,
  getUninspectedAssignmentPcs,
} from './quotaGuards';
import {
  computePerMotifReadyForSteamPcs,
  isRollAwaitingReturPickup,
  isRollAwaitingSjRetur,
  isRollPendingWarehouseScanIn,
} from './spkRollAndQuarantineMetrics';
import { getReconciledAssetDisplayBuckets } from './valuationEngine';
import {
  buildWarehouseSpkMonitorRows,
  resolveWorklistStatus,
  type RoleWorklistCard,
  type RoleWorkspaceHomeModel,
} from './roleWorkspaceHelpers';
import {
  buildFinanceRoleHome,
  buildInventoryRoleHome,
  buildOwnerExecutiveHome,
} from './roleWorkspaceHomeExec';

export {
  buildWarehouseSpkMonitorRows,
  filterMinStockAlertsForViewer,
  getModuleRoleHeaderMeta,
  type ModuleRoleHeaderMeta,
  type OperationalModuleId,
  type RoleWorklistCard,
  type RoleWorkspaceHomeModel,
  type WarehouseSpkMonitorRow,
  type WarehouseSpkMotifReadiness,
} from './roleWorkspaceHelpers';

export interface RoleWorkspaceHomeParams {
  viewer: UserProfile | null;
  allowedTabs: readonly NavTabId[];
  enablePayrollModule: boolean;
  fabricRolls: readonly FabricRoll[];
  suratJalanReturs: readonly SuratJalanRetur[];
  spks: readonly ProductionSpk[];
  spkMotifs: readonly SpkMotifItem[];
  models: readonly MasterModel[];
  sewingAssignments: SewingAssignment[];
  buttoningAssignments?: readonly ButtoningAssignment[];
  qcInspections: QcInspection[];
  steamEntries: readonly SteamEntry[];
  fgBatches: readonly FinishedGoodsBatch[];
  fgUnits: readonly FinishedGoodsUnit[];
  customerReturns: readonly CustomerReturn[];
  inventoryItems: readonly InventoryItem[];
  minStockAlerts: readonly MinStockAlert[];
  pieceRateLedger: readonly PieceRateLedgerRow[];
  valuationReport: FactoryValuationReport;
}

export function buildRoleWorkspaceHome(params: RoleWorkspaceHomeParams): RoleWorkspaceHomeModel {
  const allowed = new Set(params.allowedTabs);
  const filterCards = (cards: RoleWorklistCard[]) =>
    cards.filter((c) => allowed.has(c.targetTab));

  const activeSpks = params.spks.filter(
    (s) => s.status !== 'completed' && s.status !== 'cancelled',
  );
  const pausedSpkCount = params.spks.filter((s) => s.status === 'ditunda_kain_cacat').length;
  const pendingFinanceRolls = params.fabricRolls.filter(
    (r) => r.priceStatus === 'pending_finance',
  ).length;
  const pickupReturCount = params.fabricRolls.filter(isRollAwaitingReturPickup).length;
  const unassignedKarantinaCount = params.fabricRolls.filter(isRollAwaitingSjRetur).length;
  const unsettledSjCount = params.suratJalanReturs.filter(
    (sj) => sj.status !== 'selesai_retur',
  ).length;
  const isZeroDrift = Math.abs(params.valuationReport.conservationDriftExactRp) < 0.01;
  const buckets = getReconciledAssetDisplayBuckets(params.valuationReport);
  const unpaidLedgerCount = params.pieceRateLedger.filter((r) => r.status === 'unpaid').length;

  const isOwner = params.viewer?.role === 'owner';
  const isFinance = canViewFinancials(params.viewer) && !isOwner;

  if (isOwner || isFinance) {
    const execMetrics = {
      allowed,
      enablePayrollModule: params.enablePayrollModule,
      models: params.models,
      totalFabricRolls: params.fabricRolls.length,
      totalSpks: params.spks.length,
      totalSuratJalanReturs: params.suratJalanReturs.length,
      totalPieceRateRows: params.pieceRateLedger.length,
      pendingFinanceRolls,
      pausedSpkCount,
      pickupReturCount,
      unassignedKarantinaCount,
      unsettledSjCount,
      unpaidLedgerCount,
      isZeroDrift,
      conservationDriftExactRp: params.valuationReport.conservationDriftExactRp,
      buckets,
    };
    return isOwner ? buildOwnerExecutiveHome(execMetrics) : buildFinanceRoleHome(execMetrics);
  }

  if (params.viewer?.role === 'koordinator_produksi') {
    const spkRows = buildWarehouseSpkMonitorRows({
      spks: params.spks, spkMotifs: params.spkMotifs, models: params.models,
      fabricMotifs: [], fabricRolls: params.fabricRolls, fgBatches: params.fgBatches, fgUnits: params.fgUnits,
    });
    const unfulfilledMotifs = spkRows.reduce((s, row) => s + row.motifRows.filter((m) => !m.isMet).length, 0);
    return {
      sectionOverline: 'Alur Kendali Koordinator Produksi',
      sectionHeading: 'Perencanaan SPK, Kesiapan Bahan & Alur Fisik',
      sectionSubheading: 'Terbitkan SPK multi-motif, awasi ketersediaan kain di rak, dan pastikan tidak ada SPK tertunda.',
      heroOverline: 'Koordinator Produksi • Kendali SPK & Alur',
      heroTitle: 'Pusat Perencanaan SPK & Pantauan Fisik Produksi',
      heroSubtitle: 'Kelola SPK cutting multi-motif, katalog model fisik, kesiapan bahan baku, dan progres lintas tahapan.',
      heroPrimaryAction: { label: 'Terbitkan SPK Baru', targetTab: 'perencanaan_spk', targetIntent: { subTab: 'buat_spk' } },
      cards: filterCards([
        {
          id: 'koord-active-spk', stepTag: '01 • Perencanaan SPK', title: 'Daftar SPK Aktif & Target Motif',
          metricBadge: `${activeSpks.length} SPK`, tone: 'navy', accent: 'navy',
          detail: 'Pantau target roll, ubah alokasi motif, atau lacak progres potong hingga siap jual.',
          actionLabel: 'Buka Daftar SPK', targetTab: 'perencanaan_spk', targetIntent: { subTab: 'daftar_spk' },
        },
        {
          id: 'koord-paused-spk', stepTag: '02 • Penanganan Kendala', title: 'SPK Ditunda Kain Cacat',
          ...resolveWorklistStatus({
            pendingCount: pausedSpkCount, hasRecords: params.spks.length > 0,
            pendingBadge: `${pausedSpkCount} SPK`, doneBadge: 'Lancar', pendingTone: 'warning', pendingAccent: 'warning',
          }),
          detail: pausedSpkCount > 0
            ? 'Tinjau SPK tertunda akibat kain cacat di Meja Gelar untuk koordinasi roll pengganti.'
            : params.spks.length === 0
              ? 'Belum ada SPK produksi yang diterbitkan.'
              : 'Seluruh seri SPK berjalan normal tanpa hambatan kain cacat.',
          actionLabel: 'Tinjau SPK Ditunda', targetTab: 'perencanaan_spk', targetIntent: { subTab: 'daftar_spk' },
        },
        {
          id: 'koord-fabric-ready', stepTag: '03 • Kesiapan Kain', title: 'Kesiapan Roll Kain per SPK',
          ...resolveWorklistStatus({
            pendingCount: unfulfilledMotifs, hasRecords: activeSpks.length > 0,
            pendingBadge: `${unfulfilledMotifs} Motif Belum Penuh`, doneBadge: 'Terpenuhi', pendingTone: 'gold', pendingAccent: 'gold',
          }),
          detail: 'Cek kecukupan roll di rak gudang kain dibandingkan target roll masing-masing SPK aktif.',
          actionLabel: 'Pantau Kesiapan Kain', targetTab: 'gudang_kain', targetIntent: { subTab: 'scan_spk' },
        },
        {
          id: 'koord-model-catalog', stepTag: '04 • Master Model', title: 'Katalog Model Pakaian & Pola',
          metricBadge: `${params.models.filter((m) => m.isActive).length} Model`, tone: 'navy', accent: 'navy',
          detail: 'Kelola spesifikasi fisik model, foto sampel, jenis bukaan, dan titik kancing.',
          actionLabel: 'Buka Katalog Model', targetTab: 'perencanaan_spk', targetIntent: { subTab: 'katalog_model' },
        },
      ]),
    };
  }

  if (params.viewer?.role === 'admin_gudang') {
    const pendingScanRolls = params.fabricRolls.filter((r) => r.status === 'pending_scan_in').length;
    const pendingReturnRack = params.fabricRolls.filter((r) => r.status === 'menunggu_kembali_rak').length;
    const totalPendingScanIn = params.fabricRolls.filter(isRollPendingWarehouseScanIn).length;
    const spkRows = buildWarehouseSpkMonitorRows({
      spks: params.spks,
      spkMotifs: params.spkMotifs,
      models: params.models,
      fabricMotifs: [],
      fabricRolls: params.fabricRolls,
      fgBatches: params.fgBatches,
      fgUnits: params.fgUnits,
    });
    const spksNeedingRolls = spkRows.filter(
      (r) => !r.allRollsMet || r.spk.status === 'ditunda_kain_cacat',
    ).length;
    const pendingFgPcs =
      params.fgBatches
        .filter((b) => b.trackingMode === 'batch' && b.status === 'pending_scan_in')
        .reduce((s, b) => s + b.initialPcs, 0) +
      params.fgUnits.filter((u) => u.status === 'pending_scan_in').length;
    const readyFgPcs = params.fgBatches
      .filter((b) => b.status === 'in_stock')
      .reduce((s, b) => s + b.inStockPcs, 0);

    return {
      sectionOverline: 'Alur Kerja Harian Admin Gudang',
      sectionHeading: 'Antrean Kerja Gudang Kain & Barang Jadi',
      sectionSubheading:
        'Ikuti urutan 4 tahap gudang: terima kain ke rak, keluarkan kain sesuai SPK, terima barang jadi dari QC, lalu pengiriman & retur.',
      heroOverline: 'Admin Gudang • Logistik Kain & Barang Jadi',
      heroTitle: 'Operasional Gudang & Monitor Kebutuhan SPK',
      heroSubtitle:
        'Pantau target roll kain tiap SPK aktif, antrean scan masuk rak, barang jadi dari QC, hingga Surat Jalan Retur.',
      heroPrimaryAction: {
        label: 'Buka Scan & Distribusi Kain',
        targetTab: 'gudang_kain',
        targetIntent: { subTab: 'scan_spk' },
      },
      cards: filterCards([
        {
          id: 'gdg-scan-in-kain', stepTag: '01 • Terima Kain ke Rak', title: 'Roll Kain Menunggu Scan Masuk',
          ...resolveWorklistStatus({
            pendingCount: totalPendingScanIn, hasRecords: params.fabricRolls.length > 0,
            pendingBadge: `${totalPendingScanIn} Roll`, doneBadge: `${totalPendingScanIn} Roll`, pendingTone: 'warning', pendingAccent: 'warning',
          }),
          detail: `${pendingScanRolls} roll kedatangan supplier • ${pendingReturnRack} roll pengembalian dari Meja Gelar.`,
          actionLabel: 'Scan Masuk ke Rak', targetTab: 'gudang_kain', targetIntent: { subTab: 'scan_spk' },
        },
        {
          id: 'gdg-scan-out-spk', stepTag: '02 • Distribusi ke Cutting', title: 'Kebutuhan Kain SPK ke Meja Gelar',
          ...resolveWorklistStatus({
            pendingCount: spksNeedingRolls, hasRecords: activeSpks.length > 0,
            pendingBadge: `${spksNeedingRolls} SPK Butuh Roll`, doneBadge: `${activeSpks.length} SPK Terpenuhi`, pendingTone: 'gold', pendingAccent: 'gold',
          }),
          detail: 'Keluarkan roll kain dari rak sesuai motif dan target roll SPK yang diterbitkan Koordinator.',
          actionLabel: 'Scan Keluar ke SPK', targetTab: 'gudang_kain', targetIntent: { subTab: 'scan_spk', focusSection: 'scan_out_spk' },
        },
        {
          id: 'gdg-scan-in-fg', stepTag: '03 • Terima dari QC', title: 'Barang Jadi Menunggu Scan Masuk',
          ...resolveWorklistStatus({
            pendingCount: pendingFgPcs, hasRecords: params.fgBatches.length > 0 || params.fgUnits.length > 0,
            pendingBadge: `${pendingFgPcs} Pcs`, doneBadge: 'Tuntas', pendingTone: 'warning', pendingAccent: 'warning',
          }),
          detail: 'Serah terima batch & polybag hasil Final QC siap dipindai masuk rak Gudang Jadi.',
          actionLabel: 'Scan Masuk Barang Jadi', targetTab: 'gudang_jadi', targetIntent: { subTab: 'scan_masuk_uap' },
        },
        pickupReturCount > 0
          ? {
              id: 'gdg-pickup-retur', stepTag: '04 • Jemput Roll Retur',
              title: `${pickupReturCount} Roll Cacat Menunggu Dijemput di Ruang Produksi`,
              metricBadge: `${pickupReturCount} Roll`, tone: 'danger', accent: 'danger',
              detail: unassignedKarantinaCount > 0
                ? `Ambil fisik roll cacat dari Ruang Produksi lalu Scan Masuk ke Rak Retur (${unassignedKarantinaCount} roll lain di Rak Retur siap SJ).`
                : 'Ambil fisik roll cacat dari Ruang Produksi lalu lakukan Scan Masuk ke Rak Retur (mis. BP-RETUR-01).',
              actionLabel: 'Terima Roll Cacat (Retur)', targetTab: 'gudang_kain', targetIntent: { subTab: 'retur_supplier' },
            }
          : unassignedKarantinaCount > 0
            ? {
                id: 'gdg-retur-supplier', stepTag: '04 • Retur Supplier', title: 'Surat Jalan Retur Supplier',
                metricBadge: `${unassignedKarantinaCount} Roll`, tone: 'danger', accent: 'danger',
                detail: 'Roll kain cacat di Rak Retur menunggu pembuatan & pengiriman fisik Surat Jalan Retur.',
                actionLabel: 'Proses Retur Supplier', targetTab: 'gudang_kain', targetIntent: { subTab: 'retur_supplier' },
              }
            : {
                id: 'gdg-outbound-fg', stepTag: '04 • Pengiriman Barang Jadi', title: 'Stok Siap Kirim Gudang Jadi',
                metricBadge: `${readyFgPcs} Pcs`, tone: 'navy', accent: 'navy',
                detail: 'Proses pengiriman pesanan Per-Batch atau scan polybag Per-Pcs ke saluran penjualan.',
                actionLabel: 'Buka Pengiriman Barang Jadi', targetTab: 'gudang_jadi', targetIntent: { subTab: 'pengiriman' },
              },
      ]),
    };
  }

  if (params.viewer?.role === 'admin_produksi') {
    const rollsAtCutting = params.fabricRolls.filter((r) => r.status === 'issued_to_cutting').length;
    const unallocatedSewingPcs = params.spkMotifs.reduce(
      (sum, sm) => sum + getRemainingSewingQuota(sm, params.sewingAssignments),
      0,
    );
    const spkMap = new Map(params.spks.map((s) => [s.id, s]));
    const pendingButtoningPcs = params.buttoningAssignments
      ? params.spkMotifs.reduce((sum, sm) => {
          const spk = spkMap.get(sm.spkId);
          if (!spk || spk.titikKancing <= 0) return sum;
          return (
            sum +
            getRemainingButtoningQuota({
              spkMotifId: sm.id,
              sewingAssignments: params.sewingAssignments,
              buttoningAssignments: params.buttoningAssignments!,
              qcInspections: params.qcInspections,
              pieceRateLedger: params.pieceRateLedger,
            })
          );
        }, 0)
      : 0;
    const pendingQcPcs = params.sewingAssignments.reduce(
      (sum, sa) => sum + getUninspectedAssignmentPcs(sa, params.qcInspections),
      0,
    );
    const readyForSteamPcs = computePerMotifReadyForSteamPcs(
      params.spkMotifs,
      params.qcInspections,
      params.steamEntries,
    );
    const prodHeroAction =
      rollsAtCutting > 0
        ? { label: 'Buka Meja Gelar & Cutting', targetTab: 'produksi_cutting_jahit' as const, targetIntent: { subTab: 'cutting' } }
        : unallocatedSewingPcs + pendingButtoningPcs > 0
          ? { label: 'Buka Jahit & Kancing', targetTab: 'produksi_cutting_jahit' as const, targetIntent: { subTab: 'sewing_button' } }
          : pendingQcPcs > 0
            ? { label: 'Buka Final QC', targetTab: 'produksi_cutting_jahit' as const, targetIntent: { subTab: 'final_qc' } }
            : readyForSteamPcs > 0
              ? { label: 'Buka Label & Reject', targetTab: 'produksi_cutting_jahit' as const, targetIntent: { subTab: 'steam_fg' } }
              : { label: 'Buka Meja Gelar & Cutting', targetTab: 'produksi_cutting_jahit' as const, targetIntent: { subTab: 'cutting' } };

    return {
      sectionOverline: 'Alur Kerja Lantai Produksi & QC',
      sectionHeading: 'Antrean 4 Tahap Produksi Hari Ini',
      sectionSubheading:
        'Urutan kerja lantai produksi dari Meja Gelar & Cutting, Jahit & Kancing, Final QC, hingga Label & Reject FG.',
      heroOverline: 'Admin Produksi • Lantai Produksi & QC',
      heroTitle: 'Kendali Meja Gelar, Jahit, Sortir QC, Label & Reject FG',
      heroSubtitle:
        'Catat hasil potong, distribusi garapan penjahit & kancing, sortir Grade A/B/Jahit Ulang/Reject, serta label FG & area reject.',
      heroPrimaryAction: prodHeroAction,
      cards: filterCards([
        {
          id: 'prod-cutting', stepTag: '01 • Meja Gelar & Cutting', title: 'Roll Kain di Meja Gelar',
          metricBadge: `${rollsAtCutting} Roll`, tone: rollsAtCutting > 0 ? 'navy' : 'neutral', accent: 'navy',
          detail: 'Catat matriks hasil potong, Cadangan Permak, Waste/Majun, serta temuan roll kain cacat.',
          actionLabel: 'Buka Meja Gelar', targetTab: 'produksi_cutting_jahit', targetIntent: { subTab: 'cutting' },
        },
        {
          id: 'prod-sewing', stepTag: '02 • Jahit & Kancing', title: 'Kuota Potong Siap Bagi Jahit',
          ...resolveWorklistStatus({
            pendingCount: unallocatedSewingPcs, hasRecords: params.spks.length > 0,
            pendingBadge: `${unallocatedSewingPcs} Pcs`, doneBadge: `${unallocatedSewingPcs} Pcs`, pendingTone: 'gold', pendingAccent: 'gold',
          }),
          detail: 'Bagikan garapan ke penjahit/CMT dan catat proses lubang & pasang kancing sesuai SPK.',
          actionLabel: 'Bagi Garapan Jahit', targetTab: 'produksi_cutting_jahit', targetIntent: { subTab: 'sewing_button' },
        },
        {
          id: 'prod-final-qc', stepTag: '03 • Final QC Sortir', title: 'Antrean Pemeriksaan Final QC',
          ...resolveWorklistStatus({
            pendingCount: pendingQcPcs, hasRecords: params.sewingAssignments.length > 0,
            pendingBadge: `${pendingQcPcs} Pcs`, doneBadge: `${pendingQcPcs} Pcs`, pendingTone: 'warning', pendingAccent: 'warning',
          }),
          detail: 'Sortir garapan ke Grade A, Grade B, Jahit Ulang, atau Reject.',
          actionLabel: 'Buka Final QC', targetTab: 'produksi_cutting_jahit', targetIntent: { subTab: 'final_qc' },
        },
        {
          id: 'prod-steam', stepTag: '04 • Label & Reject FG', title: 'Label Barang Jadi & Area Reject',
          metricBadge: `${readyForSteamPcs} Pcs`, tone: readyForSteamPcs > 0 ? 'success' : 'neutral', accent: 'emerald',
          detail: 'Terbitkan label QR Per-Batch atau Per-Pcs hasil QC dan kelola area reject fisik.',
          actionLabel: 'Label & Reject FG', targetTab: 'produksi_cutting_jahit', targetIntent: { subTab: 'steam_fg' },
        },
      ]),
    };
  }

  return buildInventoryRoleHome({
    allowed,
    activeSpkCount: activeSpks.length,
    inventoryItems: params.inventoryItems,
    minStockAlerts: params.minStockAlerts,
  });
}
