import type { BadgeTone, ThermalLabelItem } from '../../components/shared';
import type {
  FabricMotif,
  FabricRoll,
  FabricRollStatus,
  FabricType,
  ProductionSpk,
  SupplierReturnStatus,
  SupplierSettlementType,
  SuratJalanRetur,
} from '../../types';
import { formatDateWib } from '../../utils/formatters';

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
): ThermalLabelItem {
  const motifLabel = motif
    ? `${motif.motifCode} • ${motif.motifName}`
    : roll.motifId;
  const colorPart = motif?.colorVariant ? `${motif.colorVariant}` : '';
  const typeCode = fabricType?.code ?? 'KAIN';

  return {
    qrCode: roll.qrCode,
    title: motifLabel,
    subtitle: `${typeCode} ${colorPart} | ${roll.yardInitial} YD | ${roll.rackLocation}`,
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
      (r.status === 'in_stock' || r.status === 'pending_scan_in'),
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
      return `Roll ${roll.qrCode} belum di-scan masuk ke rak (masih di ${roll.rackLocation || 'AREA-TERIMA'}).`;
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
  }
}

export interface SjStageDetail {
  done: boolean;
  tone: BadgeTone;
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
  const gudang: SjStageDetail = stage1Done
    ? {
        done: true,
        tone: 'success',
        summary: `Gudang: Selesai Dikirim · ${gudangActor}${gudangDate ? ` · ${gudangDate}` : ''}`,
      }
    : {
        done: false,
        tone: 'warning',
        summary: 'Gudang: Belum Dikirim',
      };

  const finActor = sj.settledBy || 'Admin Finance';
  const finDate = sj.settledAt ? formatDateWib(sj.settledAt, true) : null;
  const finance: SjStageDetail = stage2Done
    ? {
        done: true,
        tone: 'success',
        summary: `Finance: Selesai Penyelesaian · ${finActor}${finDate ? ` · ${finDate}` : ''}`,
      }
    : {
        done: false,
        tone: stage1Done ? 'warning' : 'neutral',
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
      roll.defectReason ?? '',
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
