import type { InventoryItem, MasterModel, MinStockAlert, NavTabId } from '../types';
import { formatRp } from '../utils/formatters';
import type { ReconciledAssetDisplayBuckets } from './valuationEngine';
import {
  resolveWorklistStatus,
  type RoleWorklistCard,
  type RoleWorkspaceHomeModel,
} from './roleWorkspaceHelpers';

export interface ExecutiveHomeMetrics {
  allowed: ReadonlySet<NavTabId>;
  enablePayrollModule: boolean;
  models: readonly MasterModel[];
  totalFabricRolls?: number;
  totalSpks?: number;
  totalSuratJalanReturs?: number;
  totalPieceRateRows?: number;
  pendingFinanceRolls: number;
  pausedSpkCount: number;
  pickupReturCount?: number;
  unassignedKarantinaCount: number;
  unsettledSjCount: number;
  unpaidLedgerCount: number;
  isZeroDrift: boolean;
  conservationDriftExactRp?: number;
  buckets: ReconciledAssetDisplayBuckets;
}

function formatDriftAmount(driftExactRp?: number): string | null {
  const absDrift = Math.abs(driftExactRp ?? 0);
  if (absDrift < 0.01) return null;
  if (absDrift < 1) return `Rp ${absDrift.toFixed(2)}`;
  return formatRp(Math.round(absDrift));
}

export function buildOwnerExecutiveHome(m: ExecutiveHomeMetrics): RoleWorkspaceHomeModel {
  const filterCards = (cards: RoleWorklistCard[]) =>
    cards.filter((c) => m.allowed.has(c.targetTab));
  const pickupReturCount = m.pickupReturCount ?? 0;
  const pendingSupplierReturnCount = pickupReturCount + m.unassignedKarantinaCount + m.unsettledSjCount;
  const hasRolls = m.totalFabricRolls === undefined ? true : m.totalFabricRolls > 0;
  const hasSpks = m.totalSpks === undefined ? true : m.totalSpks > 0;
  const hasReturnContext =
    m.totalFabricRolls === undefined && m.totalSuratJalanReturs === undefined
      ? true
      : (m.totalFabricRolls ?? 0) > 0 || (m.totalSuratJalanReturs ?? 0) > 0;

  return {
    sectionOverline: 'Beranda Eksekutif • Pengawasan & Tata Kelola',
    sectionHeading: 'Pantauan Pengecualian & Rekonsiliasi Persediaan',
    sectionSubheading:
      'Klik kartu untuk langsung membuka rincian audit tanpa berpindah-pindah menu.',
    heroOverline: 'Beranda Eksekutif',
    heroTitle: 'Ringkasan Aset & Pengawasan Pabrik',
    heroSubtitle:
      'Valuasi persediaan, keseimbangan buku besar, serta antrean pengecualian lintas divisi.',
    cards: filterCards([
      {
        id: 'exec-pending-roll-price',
        stepTag: 'Verifikasi Faktur',
        title: 'Harga Penerimaan Kain Menunggu Nota',
        ...resolveWorklistStatus({
          pendingCount: m.pendingFinanceRolls,
          hasRecords: hasRolls,
          pendingBadge: `${m.pendingFinanceRolls} Roll`,
          doneBadge: 'Lengkap',
          pendingTone: 'danger',
          pendingAccent: 'danger',
        }),
        detail:
          m.pendingFinanceRolls > 0
            ? 'Roll kain baru tiba menunggu konfirmasi harga per yard agar valuasi HPP akurat.'
            : !hasRolls
              ? 'Belum ada penerimaan kain roll yang tercatat di gudang.'
              : 'Seluruh roll kain masuk telah memiliki harga faktur terkonfirmasi.',
        actionLabel: 'Buka Harga Roll Pending',
        targetTab: 'laporan_valuasi',
        targetIntent: { subTab: 'rekonsiliasi_aset', focusSection: 'pending_roll_price' },
      },
      {
        id: 'exec-paused-spk',
        stepTag: 'Kendala Produksi',
        title: 'SPK Ditunda (Kain Cacat)',
        ...resolveWorklistStatus({
          pendingCount: m.pausedSpkCount,
          hasRecords: hasSpks,
          pendingBadge: `${m.pausedSpkCount} SPK`,
          doneBadge: 'Lancar',
          pendingTone: 'warning',
          pendingAccent: 'warning',
        }),
        detail:
          m.pausedSpkCount > 0
            ? 'Seri SPK tertunda di Meja Gelar menunggu penggantian roll kain atau keputusan Koordinator.'
            : !hasSpks
              ? 'Belum ada SPK produksi yang diterbitkan.'
              : 'Tidak ada SPK yang tertunda akibat temuan kain cacat di Meja Gelar.',
        actionLabel: 'Pantau Daftar SPK',
        targetTab: 'perencanaan_spk',
        targetIntent: { subTab: 'daftar_spk' },
      },
      {
        id: 'exec-supplier-return',
        stepTag: 'Retur Supplier',
        title: 'Rak Retur & Klaim Retur Supplier',
        ...resolveWorklistStatus({
          pendingCount: pendingSupplierReturnCount,
          hasRecords: hasReturnContext,
          pendingBadge: `${pendingSupplierReturnCount} Antrean`,
          doneBadge: 'Tuntas',
          pendingTone: 'warning',
          pendingAccent: 'warning',
        }),
        detail: !hasReturnContext
          ? 'Belum ada penerimaan kain atau catatan retur supplier.'
          : pickupReturCount > 0
            ? `${pickupReturCount} roll cacat menunggu dijemput dari produksi • ${m.unassignedKarantinaCount} roll di Rak Retur • ${m.unsettledSjCount} Surat Jalan Retur belum tuntas Finance.`
            : `${m.unassignedKarantinaCount} roll di Rak Retur • ${m.unsettledSjCount} Surat Jalan Retur belum tuntas penyelesaian Finance.`,
        actionLabel: 'Pantau Retur Supplier',
        targetTab: 'gudang_kain',
        targetIntent: { subTab: 'retur_supplier' },
      },
      {
        id: 'exec-zero-drift',
        stepTag: 'Rekonsiliasi Persediaan',
        title: 'Rekonsiliasi Nilai Persediaan',
        metricBadge: m.isZeroDrift ? 'Selisih Rp 0' : 'Perlu Audit',
        tone: m.isZeroDrift ? 'success' : 'danger',
        accent: m.isZeroDrift ? 'emerald' : 'danger',
        detail: m.isZeroDrift
          ? `WIP ${formatRp(m.buckets.wipAssetRp)} + Barang Jadi ${formatRp(m.buckets.fgAssetRp)} + HPP Terkirim ${formatRp(m.buckets.shippedCogsRp)} (Selisih Rp 0).`
          : (() => {
              const driftText = formatDriftAmount(m.conservationDriftExactRp);
              return driftText
                ? `Terdeteksi selisih rekonsiliasi sebesar ${driftText}. Segera tinjau rincian buku besar di Laporan Valuasi.`
                : 'Terdeteksi ketidaksesuaian rekonsiliasi buku besar. Segera tinjau rincian aset di Laporan Valuasi.';
            })(),
        actionLabel: 'Buka Rekonsiliasi Aset',
        targetTab: 'laporan_valuasi',
        targetIntent: { subTab: 'rekonsiliasi_aset' },
      },
    ]),
  };
}

export function buildFinanceRoleHome(m: ExecutiveHomeMetrics): RoleWorkspaceHomeModel {
  const filterCards = (cards: RoleWorklistCard[]) =>
    cards.filter((c) => m.allowed.has(c.targetTab));
  const hasRolls = m.totalFabricRolls === undefined ? true : m.totalFabricRolls > 0;
  const hasReturnContext =
    m.totalFabricRolls === undefined && m.totalSuratJalanReturs === undefined
      ? true
      : (m.totalFabricRolls ?? 0) > 0 || (m.totalSuratJalanReturs ?? 0) > 0;
  const hasLedger = m.totalPieceRateRows === undefined ? true : m.totalPieceRateRows > 0;

  const payrollCard: RoleWorklistCard =
    m.enablePayrollModule && m.allowed.has('payroll_borongan')
      ? {
          id: 'fin-payroll-queue',
          stepTag: '03 • Payroll Borongan',
          title: 'Upah Penjahit & Kompensasi QC',
          ...resolveWorklistStatus({
            pendingCount: m.unpaidLedgerCount,
            hasRecords: hasLedger,
            pendingBadge: `${m.unpaidLedgerCount} Item`,
            doneBadge: 'Lunas',
            pendingTone: 'gold',
            pendingAccent: 'gold',
          }),
          detail:
            'Tinjau koreksi Grade B, potongan reject penjahit, dan proses pembayaran periode fleksibel.',
          actionLabel: 'Buka Payroll Borongan',
          targetTab: 'payroll_borongan',
        }
      : {
          id: 'fin-model-tariffs',
          stepTag: '03 • Master Tarif',
          title: 'Tarif Jahit, Kancing & HPP Model',
          metricBadge: `${m.models.filter((mo) => mo.isActive).length} Model`,
          tone: 'navy',
          accent: 'navy',
          detail:
            'Pastikan seluruh model aktif memiliki tarif borongan lengkap untuk perhitungan HPP.',
          actionLabel: 'Buka HPP & Tarif Model',
          targetTab: 'laporan_valuasi',
          targetIntent: { subTab: 'hpp_tarif' },
        };

  return {
    sectionOverline: 'Alur Kerja Keuangan & HPP',
    sectionHeading: 'Tugas Prioritas Admin Finance',
    sectionSubheading:
      'Urutan kerja dari verifikasi harga nota kain, penyelesaian klaim retur, hingga rekonsiliasi buku besar.',
    heroOverline: 'Pusat Keuangan & Valuasi',
    heroTitle: m.enablePayrollModule ? 'Verifikasi Harga, HPP & Payroll Borongan' : 'Verifikasi Harga Faktur, Retur & HPP Produksi',
    heroSubtitle:
      'Kendali penuh valuasi pabrik, penyelesaian retur supplier, dan rekonsiliasi Selisih Rp 0.',
    cards: filterCards([
      {
        id: 'fin-pending-roll-price',
        stepTag: '01 • Harga Penerimaan Kain',
        title: 'Roll Kain Menunggu Harga Faktur',
        ...resolveWorklistStatus({
          pendingCount: m.pendingFinanceRolls,
          hasRecords: hasRolls,
          pendingBadge: `${m.pendingFinanceRolls} Roll`,
          doneBadge: 'Lengkap',
          pendingTone: 'danger',
          pendingAccent: 'danger',
        }),
        detail:
          'Lengkapi harga beli per yard dari faktur supplier untuk roll yang diterima Admin Gudang.',
        actionLabel: 'Konfirmasi Harga Nota',
        targetTab: 'laporan_valuasi',
        targetIntent: { subTab: 'rekonsiliasi_aset', focusSection: 'pending_roll_price' },
      },
      {
        id: 'fin-supplier-settle',
        stepTag: '02 • Klaim Retur',
        title: 'Penyelesaian Finansial Retur Supplier',
        ...resolveWorklistStatus({
          pendingCount: m.unsettledSjCount,
          hasRecords: hasReturnContext,
          pendingBadge: `${m.unsettledSjCount} SJ`,
          doneBadge: 'Tuntas',
          pendingTone: 'warning',
          pendingAccent: 'warning',
        }),
        detail:
          'Catat penyelesaian Tahap 2 (Nota Kredit, Pengembalian Dana, atau Tutup Dokumen Fisik) untuk Surat Jalan Retur.',
        actionLabel: 'Selesaikan Retur Supplier',
        targetTab: 'gudang_kain',
        targetIntent: { subTab: 'retur_supplier' },
      },
      payrollCard,
      {
        id: 'fin-zero-drift',
        stepTag: '04 • Rekonsiliasi',
        title: 'Rekonsiliasi Nilai Persediaan',
        metricBadge: m.isZeroDrift ? 'Selisih Rp 0' : 'Perlu Audit',
        tone: m.isZeroDrift ? 'success' : 'danger',
        accent: m.isZeroDrift ? 'emerald' : 'danger',
        detail: m.isZeroDrift
          ? `Total Aset Pabrik ${formatRp(m.buckets.totalFactoryAssetRp)} • Catatan gudang dan produksi cocok (Selisih Rp 0).`
          : (() => {
              const driftText = formatDriftAmount(m.conservationDriftExactRp);
              return driftText
                ? `Terdeteksi selisih buku besar sebesar ${driftText} pada Total Aset Pabrik ${formatRp(m.buckets.totalFactoryAssetRp)}. Perlu audit segera.`
                : `Terdeteksi ketidaksesuaian buku besar pada Total Aset Pabrik ${formatRp(m.buckets.totalFactoryAssetRp)}. Perlu audit segera.`;
            })(),
        actionLabel: 'Buka Valuasi Persediaan',
        targetTab: 'laporan_valuasi',
        targetIntent: { subTab: 'rekonsiliasi_aset' },
      },
    ]),
  };
}

export function buildInventoryRoleHome(params: {
  allowed: ReadonlySet<NavTabId>;
  activeSpkCount: number;
  inventoryItems: readonly InventoryItem[];
  minStockAlerts: readonly MinStockAlert[];
}): RoleWorkspaceHomeModel {
  const filterCards = (cards: RoleWorklistCard[]) =>
    cards.filter((c) => params.allowed.has(c.targetTab));
  const accAlerts = params.minStockAlerts.filter((a) => a.source !== 'kain').length;

  return {
    sectionOverline: 'Alur Kerja Gudang Bahan Pendukung',
    sectionHeading: 'Antrean Aksesoris, Kemasan & Sparepart',
    sectionSubheading:
      'Pantau item stok menipis, salurkan aksesoris sesuai SPK aktif di bawah, dan jaga akurasi stock opname.',
    heroOverline: 'Admin Inventory • Aksesoris & Sparepart',
    heroTitle: 'Kendali Stok Aksesoris, Kemasan & Sparepart Mesin',
    heroSubtitle:
      'Kelola penerimaan stok masuk, distribusi ke SPK aktif atau pemakaian umum, retur SPK, dan stock opname.',
    heroPrimaryAction: {
      label: 'Catat Mutasi Barang',
      targetTab: 'aksesoris_sparepart',
      targetIntent: { subTab: 'mutasi' },
    },
    cards: filterCards([
      {
        id: 'inv-low-stock',
        stepTag: '01 • Stok Kritis',
        title: 'Aksesoris & Part di Bawah Minimum',
        ...resolveWorklistStatus({
          pendingCount: accAlerts,
          hasRecords: params.inventoryItems.length > 0,
          pendingBadge: `${accAlerts} Item`,
          doneBadge: 'Aman',
          pendingTone: 'danger',
          pendingAccent: 'danger',
        }),
        detail:
          'Segera catat penerimaan stok masuk untuk benang, kancing, kemasan, atau jarum yang menipis.',
        actionLabel: 'Lihat Daftar Barang',
        targetTab: 'aksesoris_sparepart',
        targetIntent: { subTab: 'daftar_barang' },
      },
      {
        id: 'inv-spk-alloc',
        stepTag: '02 • Distribusi SPK',
        title: 'Alokasi Bahan ke SPK Aktif',
        metricBadge: `${params.activeSpkCount} SPK Aktif`,
        tone: 'navy',
        accent: 'navy',
        detail:
          'Salurkan kancing, resleting, benang, dan polybag sesuai progres SPK yang sedang berjalan.',
        actionLabel: 'Catat Keluar / Retur SPK',
        targetTab: 'aksesoris_sparepart',
        targetIntent: { subTab: 'mutasi' },
      },
      {
        id: 'inv-opname',
        stepTag: '03 • Akurasi Stok',
        title: 'Verifikasi Fisik & Stock Opname',
        metricBadge: `${params.inventoryItems.length} SKU`,
        tone: 'gold',
        accent: 'gold',
        detail:
          'Sesuaikan catatan sistem dengan hitungan fisik rak aksesoris, kemasan, dan sparepart.',
        actionLabel: 'Buka Stock Opname',
        targetTab: 'aksesoris_sparepart',
        targetIntent: { subTab: 'opname' },
      },
    ]),
  };
}
