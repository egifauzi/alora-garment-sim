import type {
  AloraSelectOption,
  BadgeTone,
  ScannerSelectableItem,
  StagedScanValidation,
  ThermalLabelItem,
} from '../../components/shared';
import type {
  FabricMotif,
  FabricRoll,
  FabricRollStatus,
  FabricType,
  MasterModel,
  ProductionSpk,
  SpkMotifItem,
  SupplierReturnStatus,
  SupplierSettlementType,
  SuratJalanRetur,
  WarehouseSite,
} from '../../types';
import { resolveEntityWarehouseId, SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { resolveActualFabricRollLocation } from '../../domain/actualLocationResolver';
import { buildRichSpkSelectOption } from '../../domain/richSelectOptions';
import { formatDateWib, formatQty } from '../../utils/formatters';
import { classifyUnmatchedQrFailure, isKnownCatalogQr } from '../../utils/scanSoundClassifier';

export const GUDANG_LIST_PAGE_STEP = 25;

export const FABRIC_STATUS_META: Record<
  FabricRollStatus,
  { label: string; tone: BadgeTone }
> = {
  pending_scan_in: { label: 'Menunggu Scan Masuk', tone: 'warning' },
  in_stock: { label: 'Tersedia di Rak', tone: 'success' },
  issued_to_cutting: { label: 'Di Meja Cutting', tone: 'navy' },
  consumed_in_spk: { label: 'Terpakai SPK', tone: 'neutral' },
  menunggu_kembali_rak: { label: 'Menunggu Diterima Kembali di Rak', tone: 'warning' },
  ditahan_meja_gelar: { label: 'Ditahan di Ruang Produksi', tone: 'gold' },
  karantina_retur: { label: 'Karantina Retur', tone: 'danger' },
  dikirim_ke_supplier: { label: 'Dikirim ke Supplier', tone: 'gold' },
  selesai_retur: { label: 'Selesai Retur', tone: 'neutral' },
  in_transit_warehouse: { label: 'Transit Antar Gudang', tone: 'warning' },
};

export const SJ_RETUR_STATUS_META: Record<
  SupplierReturnStatus,
  { label: string; tone: BadgeTone }
> = {
  karantina_retur: { label: 'Karantina Retur', tone: 'danger' },
  dikirim_ke_supplier: { label: 'Dikirim ke Supplier', tone: 'warning' },
  selesai_retur: { label: 'Selesai Retur', tone: 'success' },
};

export const SETTLEMENT_LABELS: Record<SupplierSettlementType, string> = {
  pending: 'Menunggu Konfirmasi',
  no_settlement: 'Selesai Fisik (Tanpa Klaim Nilai)',
  replacement_roll: 'Ganti Roll Baru',
  credit_note: 'Potong Faktur / Nota Kredit',
  refund: 'Pengembalian Dana',
};

export function padRollNum(num: number): string {
  return `R${String(num).padStart(2, '0')}`;
}

export function buildRollThermalLabel(
  roll: FabricRoll,
  motif: FabricMotif | undefined,
  fabricType: FabricType | undefined,
  warehouseCodeOrSites?: string | readonly WarehouseSite[],
): ThermalLabelItem {
  const motifLabel = motif
    ? `${motif.motifCode} • ${motif.motifName}`
    : roll.motifId;
  const colorPart = motif?.colorVariant ? `${motif.colorVariant}` : '';
  const typeCode = fabricType?.code ?? 'KAIN';
  const whCode =
    typeof warehouseCodeOrSites === 'string'
      ? warehouseCodeOrSites.trim()
      : (warehouseCodeOrSites && warehouseCodeOrSites.length > 0 ? warehouseCodeOrSites : SEED_WAREHOUSES)
          .find((w) => w.id === resolveEntityWarehouseId(roll.warehouseId, warehouseCodeOrSites ?? SEED_WAREHOUSES))
          ?.code ?? '';
  return {
    qrCode: roll.qrCode,
    title: motifLabel,
    subtitle: `${typeCode} ${colorPart} | ${roll.yardInitial} YD | ${roll.rackLocation}${whCode ? ` [${whCode}]` : ''}`,
    metaRight: padRollNum(roll.rollNumber),
    isFinishedGoods: false,
  };
}

export function getActiveMotifYards(
  motifId: string,
  rolls: FabricRoll[],
): { rollCount: number; totalYards: number } {
  const active = rolls.filter(
    (r) =>
      r.motifId === motifId &&
      (r.status === 'in_stock' || r.status === 'pending_scan_in' || r.status === 'in_transit_warehouse'),
  );
  return {
    rollCount: active.length,
    totalYards: active.reduce((sum, r) => sum + r.yardInitial, 0),
  };
}

export function describeFabricRollState(
  roll: FabricRoll,
  spks: ProductionSpk[],
  suratJalanReturs: SuratJalanRetur[] = [],
): string {
  const spkCode = roll.spkId
    ? spks.find((s) => s.id === roll.spkId)?.spkCode
    : undefined;
  const sjNumber = roll.sjReturId
    ? suratJalanReturs.find((sj) => sj.id === roll.sjReturId)?.sjNumber
    : undefined;

  switch (roll.status) {
    case 'pending_scan_in':
      return `Roll ${roll.qrCode} belum di-scan masuk ke rak (masih di ${resolveActualFabricRollLocation(roll).currentLocation}).`;
    case 'in_stock':
      return `Roll ${roll.qrCode} sudah berada di rak ${roll.rackLocation || 'Gudang'} (Tersedia di Rak).`;
    case 'issued_to_cutting':
      return `Roll ${roll.qrCode} sedang di Meja Cutting untuk ${spkCode ?? 'SPK'}.`;
    case 'consumed_in_spk':
      return `Roll ${roll.qrCode} sudah terpakai produksi pada ${spkCode ?? 'SPK'}.`;
    case 'menunggu_kembali_rak':
      return `Roll ${roll.qrCode} sedang menunggu Scan-In diterima kembali di rak Gudang Kain.`;
    case 'ditahan_meja_gelar':
      return `Roll ${roll.qrCode} sedang ditahan utuh di Ruang Produksi.`;
    case 'karantina_retur':
      return `Roll ${roll.qrCode} berada di Karantina Retur${spkCode ? ` (${spkCode})` : ''}${sjNumber ? ` — ${sjNumber}` : ''}.`;
    case 'dikirim_ke_supplier':
      return `Roll ${roll.qrCode} sedang dikirim ke supplier (${sjNumber ?? roll.supplierName}).`;
    case 'selesai_retur':
      return `Roll ${roll.qrCode} sudah selesai diretur ke supplier${sjNumber ? ` (${sjNumber})` : ''}.`;
    case 'in_transit_warehouse':
      return `Roll ${roll.qrCode} sedang dalam perjalanan transfer antar gudang (Transit Antar Gudang).`;
  }
}

export interface SjStageDetail {
  done: boolean;
  tone: BadgeTone;
  heading: string;
  actorMeta: string | null;
  summary: string;
}

export function deriveSjReturStageInfo(sj: SuratJalanRetur): {
  gudang: SjStageDetail;
  finance: SjStageDetail;
} {
  const stage1Done =
    Boolean(sj.shippedAt) ||
    sj.status === 'dikirim_ke_supplier' ||
    sj.status === 'selesai_retur';
  const stage2Done = Boolean(sj.settledAt) || sj.status === 'selesai_retur';

  const gudangActor = sj.shippedBy || 'Admin Gudang';
  const gudangDate = sj.shippedAt ? formatDateWib(sj.shippedAt, true) : null;
  const gudangMeta = `${gudangActor}${gudangDate ? ` · ${gudangDate}` : ''}`;
  const gudang: SjStageDetail = stage1Done
    ? {
        done: true,
        tone: 'success',
        heading: 'Gudang: Selesai Dikirim',
        actorMeta: gudangMeta,
        summary: `Gudang: Selesai Dikirim · ${gudangMeta}`,
      }
    : {
        done: false,
        tone: 'warning',
        heading: 'Gudang: Belum Dikirim',
        actorMeta: null,
        summary: 'Gudang: Belum Dikirim',
      };

  const finActor = sj.settledBy || 'Admin Finance';
  const finDate = sj.settledAt ? formatDateWib(sj.settledAt, true) : null;
  const finMeta = `${finActor}${finDate ? ` · ${finDate}` : ''}`;
  const finance: SjStageDetail = stage2Done
    ? {
        done: true,
        tone: 'success',
        heading: 'Finance: Selesai Penyelesaian',
        actorMeta: finMeta,
        summary: `Finance: Selesai Penyelesaian · ${finMeta}`,
      }
    : {
        done: false,
        tone: stage1Done ? 'warning' : 'neutral',
        heading: 'Finance: Menunggu',
        actorMeta: null,
        summary: 'Finance: Menunggu',
      };

  return { gudang, finance };
}

export function filterPendingOrKarantinaRolls(
  rolls: readonly FabricRoll[],
  motifMap: ReadonlyMap<string, FabricMotif>,
  query: string,
): FabricRoll[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...rolls];
  return rolls.filter((roll) => {
    const motif = motifMap.get(roll.motifId);
    const haystack = [
      roll.qrCode,
      padRollNum(roll.rollNumber),
      motif?.motifCode ?? '',
      motif?.motifName ?? '',
      motif?.colorVariant ?? '',
      roll.supplierName,
      roll.rackLocation,
      resolveActualFabricRollLocation(roll).currentLocation,
      roll.defectReason ?? '',
      roll.returnToRackReason ?? '',
      roll.lastReceivingLocation ?? '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function filterSuratJalanReturs(
  suratJalans: readonly SuratJalanRetur[],
  fabricRolls: readonly FabricRoll[],
  motifMap: ReadonlyMap<string, FabricMotif>,
  query: string,
): SuratJalanRetur[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...suratJalans];
  const rollMap = new Map(fabricRolls.map((r) => [r.id, r]));
  return suratJalans.filter((sj) => {
    const rollText = sj.rollIds
      .map((id) => {
        const r = rollMap.get(id);
        if (!r) return '';
        const m = motifMap.get(r.motifId);
        return `${r.qrCode} ${m?.motifCode ?? ''} ${m?.motifName ?? ''} ${m?.colorVariant ?? ''}`;
      })
      .join(' ');
    const haystack = [
      sj.sjNumber,
      sj.supplierName,
      sj.notes ?? '',
      SJ_RETUR_STATUS_META[sj.status].label,
      SETTLEMENT_LABELS[sj.settlementType],
      sj.shippedBy ?? '',
      sj.settledBy ?? '',
      rollText,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function buildScanOutSpkOptions(
  activeSpks: readonly ProductionSpk[],
  modelMap: ReadonlyMap<string, MasterModel>,
  spkMotifs: readonly SpkMotifItem[],
  motifMap: ReadonlyMap<string, FabricMotif>,
  fabricRolls?: readonly FabricRoll[],
): AloraSelectOption[] {
  if (activeSpks.length === 0) {
    return [{ value: '', label: '— Belum ada data tersedia —' }];
  }
  return [
    { value: '', label: '-- Pilih SPK --' },
    ...activeSpks.map((spk) =>
      buildRichSpkSelectOption({
        spk,
        model: modelMap.get(spk.modelId),
        spkMotifs,
        motifMap,
        fabricRolls,
      }),
    ),
  ];
}

export function buildScanInSelectableItems(
  rolls: readonly FabricRoll[],
  motifMap: ReadonlyMap<string, FabricMotif>,
  spkMap: ReadonlyMap<string, ProductionSpk>,
  entryType: 'supplier_receipt' | 'return_from_gelar',
): ScannerSelectableItem[] {
  return rolls.map((roll) => {
    const motif = motifMap.get(roll.motifId);
    const originSpk = roll.previousSpkIdBeforeReturn
      ? spkMap.get(roll.previousSpkIdBeforeReturn)?.spkCode
      : undefined;
    const actualLoc = resolveActualFabricRollLocation(roll);
    const subtitle =
      entryType === 'return_from_gelar'
        ? `${motif?.motifCode ?? roll.motifId}${originSpk ? ` • Asal ${originSpk}` : ''}${
            roll.returnToRackReason ? ` • ${roll.returnToRackReason}` : ''
          }`
        : `${motif?.motifCode ?? roll.motifId} • ${motif?.colorVariant ?? 'Standar'} • Posisi ${actualLoc.currentLocation}`;
    return {
      qrCode: roll.qrCode,
      title: `${motif?.motifName ?? roll.motifId} (${padRollNum(roll.rollNumber)})`,
      subtitle,
      metaRight: formatQty(roll.yardInitial, 'Yd'),
      thumbnailSrc: motif?.photoUrl,
      thumbnailAlt: motif?.motifName,
      thumbnailColorHint: motif?.colorVariant,
      showThumbnail: true,
    };
  });
}

export function buildScanOutSelectableItems(
  fabricRolls: readonly FabricRoll[],
  allowedSpkMotifIds: ReadonlySet<string>,
  motifMap: ReadonlyMap<string, FabricMotif>,
): ScannerSelectableItem[] {
  return fabricRolls
    .filter(
      (r) =>
        (r.status === 'in_stock' ||
          r.status === 'menunggu_kembali_rak' ||
          r.status === 'ditahan_meja_gelar') &&
        allowedSpkMotifIds.has(r.motifId),
    )
    .map((roll) => {
      const motif = motifMap.get(roll.motifId);
      const isFloorPickup =
        roll.status === 'menunggu_kembali_rak' || roll.status === 'ditahan_meja_gelar';
      return {
        qrCode: roll.qrCode,
        title: `${motif?.motifName ?? roll.motifId} (${padRollNum(roll.rollNumber)})`,
        subtitle: isFloorPickup
          ? `${motif?.motifCode ?? roll.motifId} • Di Ruang Produksi — Siap Scan Ulang`
          : `${motif?.motifCode ?? roll.motifId} • Rak ${roll.rackLocation} • ${motif?.colorVariant ?? 'Standar'}`,
        metaRight: formatQty(roll.yardInitial, 'Yd'),
        thumbnailSrc: motif?.photoUrl,
        thumbnailAlt: motif?.motifName,
        thumbnailColorHint: motif?.colorVariant,
        showThumbnail: true,
      };
    });
}

export function validateFabricScanInRoll(params: {
  qrCode: string; entryType: 'supplier_receipt' | 'return_from_gelar';
  rollByQr: ReadonlyMap<string, FabricRoll>; motifMap: ReadonlyMap<string, FabricMotif>;
  spks: ProductionSpk[]; suratJalanReturs: SuratJalanRetur[]; knownCatalogQrs?: ReadonlySet<string>;
}): StagedScanValidation {
  const roll = params.rollByQr.get(params.qrCode);
  if (!roll) {
    const knownElsewhere = isKnownCatalogQr(params.qrCode, params.knownCatalogQrs);
    return {
      valid: false,
      failureKind: classifyUnmatchedQrFailure(params.qrCode, params.knownCatalogQrs),
      errorMessage: knownElsewhere ? `Kode QR ${params.qrCode} bukan Roll Kain Mentah.` : `Kode QR ${params.qrCode} tidak terdaftar.`,
    };
  }
  const expected = params.entryType === 'return_from_gelar' ? 'menunggu_kembali_rak' : 'pending_scan_in';
  if (roll.status !== expected) {
    return { valid: false, failureKind: 'wrong_item', errorMessage: describeFabricRollState(roll, params.spks, params.suratJalanReturs) };
  }
  const motif = params.motifMap.get(roll.motifId);
  return { valid: true, label: `${motif?.motifCode ?? roll.motifId} ${padRollNum(roll.rollNumber)} (${roll.yardInitial} Yd)` };
}

export function validateFabricScanOutRoll(params: {
  qrCode: string; selectedSpk: ProductionSpk | null; allowedSpkMotifIds: ReadonlySet<string>;
  rollByQr: ReadonlyMap<string, FabricRoll>; motifMap: ReadonlyMap<string, FabricMotif>;
  spks: ProductionSpk[]; suratJalanReturs: SuratJalanRetur[]; knownCatalogQrs?: ReadonlySet<string>;
}): StagedScanValidation {
  if (!params.selectedSpk) return { valid: false, failureKind: 'error', errorMessage: 'Pilih SPK tujuan terlebih dahulu.' };
  const roll = params.rollByQr.get(params.qrCode);
  if (!roll) {
    const knownElsewhere = isKnownCatalogQr(params.qrCode, params.knownCatalogQrs);
    return {
      valid: false,
      failureKind: classifyUnmatchedQrFailure(params.qrCode, params.knownCatalogQrs),
      errorMessage: knownElsewhere ? `Kode QR ${params.qrCode} bukan Roll Kain Mentah.` : `Kode QR ${params.qrCode} tidak ditemukan.`,
    };
  }
  const canIssue = roll.status === 'in_stock' || roll.status === 'menunggu_kembali_rak' || roll.status === 'ditahan_meja_gelar';
  if (!canIssue) {
    return { valid: false, failureKind: 'wrong_item', errorMessage: describeFabricRollState(roll, params.spks, params.suratJalanReturs) };
  }
  if (!params.allowedSpkMotifIds.has(roll.motifId)) {
    const motif = params.motifMap.get(roll.motifId);
    return { valid: false, failureKind: 'wrong_item', errorMessage: `Motif ${motif?.motifName ?? roll.motifId} tidak termasuk dalam ${params.selectedSpk.spkCode}.` };
  }
  const motif = params.motifMap.get(roll.motifId);
  const floorTag = roll.status !== 'in_stock' ? ' • Di Ruang Produksi' : '';
  return { valid: true, label: `${motif?.motifName ?? roll.motifId} ${padRollNum(roll.rollNumber)} • ${roll.yardInitial} Yd${floorTag}` };
}
