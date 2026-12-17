import type { BadgeTone } from '../components/shared/StatusBadge';
import type {
  FabricMotif,
  FabricRoll,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  MasterModel,
  MinStockAlert,
  NavIntent,
  NavTabId,
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
} from '../types';
import { formatSpkPausedDaysBadge, hasRoleCapability } from '../utils/formatters';
import { isRollUsableForSpk } from './spkRollAndQuarantineMetrics';

export type OperationalModuleId =
  | 'perencanaan_spk'
  | 'gudang_kain'
  | 'produksi_cutting_jahit'
  | 'gudang_jadi'
  | 'aksesoris_sparepart';

export interface ModuleRoleHeaderMeta {
  overline: string;
  title: string;
  subtitle: string;
}

export interface RoleWorklistCard {
  id: string;
  stepTag: string;
  title: string;
  metricBadge: string;
  tone: BadgeTone;
  accent: 'navy' | 'gold' | 'emerald' | 'warning' | 'danger';
  detail: string;
  actionLabel: string;
  targetTab: NavTabId;
  targetIntent?: NavIntent;
}

export interface RoleWorkspaceHomeModel {
  sectionOverline: string;
  sectionHeading: string;
  sectionSubheading: string;
  heroOverline: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryAction?: {
    label: string;
    targetTab: NavTabId;
    targetIntent?: NavIntent;
  };
  cards: RoleWorklistCard[];
}

export interface WarehouseSpkMotifReadiness {
  spkMotifId: string;
  motifCode: string;
  motifName: string;
  colorVariant: string;
  issuedRolls: number;
  targetRolls: number;
  availableRackRolls: number;
  availableRackYards: number;
  isMet: boolean;
}

export interface WarehouseSpkMonitorRow {
  spk: ProductionSpk;
  modelCode?: string;
  modelName: string;
  samplePhotoUrl?: string;
  motifRows: WarehouseSpkMotifReadiness[];
  totalIssuedRolls: number;
  totalTargetRolls: number;
  allRollsMet: boolean;
  pendingFgScanInPcs: number;
  readyFgPcs: number;
  shippedFgPcs: number;
  pausedDaysBadge: string | null;
}

export function resolveWorklistStatus(params: {
  pendingCount: number;
  hasRecords: boolean;
  pendingBadge: string;
  doneBadge: string;
  pendingTone: BadgeTone;
  pendingAccent: RoleWorklistCard['accent'];
}): Pick<RoleWorklistCard, 'metricBadge' | 'tone' | 'accent'> {
  if (params.pendingCount > 0) {
    return {
      metricBadge: params.pendingBadge,
      tone: params.pendingTone,
      accent: params.pendingAccent,
    };
  }
  if (!params.hasRecords) {
    return { metricBadge: 'Belum Ada Data', tone: 'neutral', accent: 'navy' };
  }
  return { metricBadge: params.doneBadge, tone: 'success', accent: 'emerald' };
}

export function getModuleRoleHeaderMeta(
  moduleId: OperationalModuleId,
  viewer: UserProfile | null,
): ModuleRoleHeaderMeta {
  const isOwner = hasRoleCapability(viewer, 'owner');
  const isFinance = hasRoleCapability(viewer, 'admin_finance');
  const isKoord = hasRoleCapability(viewer, 'koordinator_produksi');

  switch (moduleId) {
    case 'perencanaan_spk': {
      const canWrite = hasRoleCapability(viewer, 'koordinator_produksi');
      return canWrite
        ? {
            overline: 'Perencanaan & Kendali Produksi',
            title: 'Perencanaan SPK & Master Model',
            subtitle: 'Terbitkan SPK multi-motif, kelola katalog model fisik, dan pantau progres lantai produksi.',
          }
        : {
            overline: isOwner ? 'Pengawasan Eksekutif SPK' : 'Referensi SPK & Model',
            title: 'Monitor SPK Aktif & Katalog Model',
            subtitle: 'Pantau status seri SPK berjalan, target motif kain, dan spesifikasi model pakaian.',
          };
    }
    case 'gudang_kain': {
      const canWrite = hasRoleCapability(viewer, 'admin_gudang');
      if (canWrite) {
        return {
          overline: 'Gudang Bahan Baku',
          title: 'Persediaan Kain Roll & Distribusi Meja Gelar',
          subtitle: 'Penerimaan kain roll, scan masuk rak, distribusi ke SPK, dan Surat Jalan Retur supplier.',
        };
      }
      if (isFinance && !isOwner && !isKoord) {
        return {
          overline: 'Verifikasi Keuangan Bahan Baku',
          title: 'Stok Kain Mentah & Penyelesaian Retur Supplier',
          subtitle: 'Pantau nilai beli roll kain di rak dan selesaikan klaim finansial Surat Jalan Retur supplier.',
        };
      }
      return {
        overline: isOwner ? 'Pengawasan Gudang Kain' : 'Kesiapan Bahan Baku',
        title: 'Monitor Stok Kain, Antrean Rak & Retur Supplier',
        subtitle: 'Pantau ketersediaan roll per motif, kesiapan kain tiap SPK, dan status klaim retur supplier.',
      };
    }
    case 'produksi_cutting_jahit': {
      const canWrite = hasRoleCapability(viewer, 'admin_produksi');
      return canWrite
        ? {
            overline: 'Lantai Produksi & Kontrol Kualitas',
            title: 'Meja Gelar, Jahit, Final QC, Label & Reject FG',
            subtitle: 'Catat realisasi potong, bagi garapan penjahit/kancing, sortir Grade A/B/Rework/Reject, hingga label FG & area reject.',
          }
        : {
            overline: isOwner ? 'Pengawasan Lantai Produksi' : 'Pantauan Alur WIP',
            title: 'Monitor Progres Produksi, QC & Serah Terima',
            subtitle: 'Pantau antrean Meja Gelar, progres jahit & kancing, hasil sortir Final QC, serta antrean label & reject FG.',
          };
    }
    case 'gudang_jadi': {
      const canWrite = hasRoleCapability(viewer, 'admin_gudang');
      return canWrite
        ? {
            overline: 'Gudang Barang Jadi',
            title: 'Stok Siap Jual, Terima dari QC & Pengiriman',
            subtitle: 'Scan masuk barang jadi dari QC (Per-Batch & Per-Pcs), pengiriman barang jadi, dan retur pelanggan.',
          }
        : {
            overline: isOwner ? 'Pengawasan Gudang Barang Jadi' : 'Pantauan Stok Barang Jadi',
            title: 'Monitor Stok Siap Jual, Pengiriman & Retur',
            subtitle: 'Pantau stok Grade A & Grade B di rak, antrean masuk dari QC, riwayat pengiriman, dan retur pelanggan.',
          };
    }
    case 'aksesoris_sparepart': {
      const canWrite = hasRoleCapability(viewer, 'admin_inventory');
      return canWrite
        ? {
            overline: 'Gudang Pendukung Produksi',
            title: 'Aksesoris, Kemasan & Sparepart Mesin',
            subtitle: 'Catat stok masuk, distribusi ke SPK atau umum, retur sisa SPK, dan penyesuaian stock opname.',
          }
        : {
            overline: isOwner ? 'Pengawasan Bahan Pendukung' : 'Kesiapan Aksesoris & Part',
            title: 'Monitor Stok Aksesoris, Kemasan & Sparepart',
            subtitle: 'Pantau batas stok minimum bahan pendukung, riwayat distribusi SPK, dan hasil stock opname.',
          };
    }
  }
}

export function filterMinStockAlertsForViewer(
  alerts: readonly MinStockAlert[],
  allowedTabs: readonly NavTabId[],
): MinStockAlert[] {
  const canSeeFabric = allowedTabs.includes('gudang_kain');
  const canSeeAcc = allowedTabs.includes('aksesoris_sparepart');
  if (!canSeeFabric && !canSeeAcc) return [];
  return alerts.filter((a) => (a.source === 'kain' ? canSeeFabric : canSeeAcc));
}

export function buildWarehouseSpkMonitorRows(params: {
  spks: readonly ProductionSpk[];
  spkMotifs: readonly SpkMotifItem[];
  models: readonly MasterModel[];
  fabricMotifs: readonly FabricMotif[];
  fabricRolls: readonly FabricRoll[];
  fgBatches: readonly FinishedGoodsBatch[];
  fgUnits: readonly FinishedGoodsUnit[];
}): WarehouseSpkMonitorRow[] {
  const modelMap = new Map(params.models.map((m) => [m.id, m]));
  const motifMap = new Map(params.fabricMotifs.map((m) => [m.id, m]));
  const activeSpks = params.spks.filter(
    (s) => s.status !== 'completed' && s.status !== 'cancelled',
  );

  return activeSpks.map((spk) => {
    const model = modelMap.get(spk.modelId);
    const spkMotifList = params.spkMotifs.filter((sm) => sm.spkId === spk.id && !sm.droppedAt);
    const motifRows: WarehouseSpkMotifReadiness[] = spkMotifList.map((sm) => {
      const motif = motifMap.get(sm.motifId);
      const issuedRolls = params.fabricRolls.filter(
        (r) => r.spkId === spk.id && r.motifId === sm.motifId && isRollUsableForSpk(r),
      ).length;
      const rackRolls = params.fabricRolls.filter(
        (r) =>
          r.motifId === sm.motifId &&
          (r.status === 'in_stock' ||
            r.status === 'menunggu_kembali_rak' ||
            r.status === 'ditahan_meja_gelar'),
      );
      return {
        spkMotifId: sm.id,
        motifCode: motif?.motifCode ?? sm.motifId,
        motifName: motif?.motifName ?? sm.motifId,
        colorVariant: motif?.colorVariant ?? '',
        issuedRolls,
        targetRolls: sm.targetRolls,
        availableRackRolls: rackRolls.length,
        availableRackYards: rackRolls.reduce((sum, r) => sum + r.yardInitial, 0),
        isMet: issuedRolls >= sm.targetRolls,
      };
    });

    const spkBatches = params.fgBatches.filter((b) => b.spkId === spk.id);
    const spkBatchIds = new Set(spkBatches.map((b) => b.id));
    const pendingBatchPcs = spkBatches
      .filter((b) => b.trackingMode === 'batch' && b.status === 'pending_scan_in')
      .reduce((s, b) => s + b.initialPcs, 0);
    const pendingUnitPcs = params.fgUnits.filter(
      (u) => spkBatchIds.has(u.batchId) && u.status === 'pending_scan_in',
    ).length;

    const totalIssuedRolls = motifRows.reduce((s, r) => s + r.issuedRolls, 0);
    const totalTargetRolls = motifRows.reduce((s, r) => s + r.targetRolls, 0);

    return {
      spk,
      modelCode: model?.modelCode,
      modelName: model?.modelName ?? spk.modelId,
      samplePhotoUrl: model?.samplePhotoUrl,
      motifRows,
      totalIssuedRolls,
      totalTargetRolls,
      allRollsMet: motifRows.length > 0 && motifRows.every((r) => r.isMet),
      pendingFgScanInPcs: pendingBatchPcs + pendingUnitPcs,
      readyFgPcs: spkBatches
        .filter((b) => b.status === 'in_stock')
        .reduce((s, b) => s + b.inStockPcs, 0),
      shippedFgPcs: spkBatches.reduce((s, b) => s + b.shippedPcs, 0),
      pausedDaysBadge:
        spk.status === 'ditunda_kain_cacat' ? formatSpkPausedDaysBadge(spk.pausedAt) : null,
    };
  });
}
