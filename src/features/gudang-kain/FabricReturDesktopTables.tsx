import React from 'react';
import { CheckCircle2, Printer, Truck } from 'lucide-react';
import { EmptyState, EntityThumbnail, LogTimestampCells, StatusBadge } from '../../components/shared';
import type {
  FabricMotif,
  FabricRoll,
  SuratJalanRetur,
  UserProfile,
} from '../../types';
import { formatDateWib, formatQty, formatRp, hasRoleCapability } from '../../utils/formatters';
import {
  SETTLEMENT_LABELS,
  SJ_RETUR_STATUS_META,
  deriveSjReturStageInfo,
  normalizeReturSupplierKey,
  padRollNum,
} from './fabricUiHelpers';

interface KarantinaDesktopTableProps {
  rolls: FabricRoll[];
  motifMap: Map<string, FabricMotif>;
  canWrite: boolean;
  showFinancials: boolean;
  currentUser: UserProfile | null;
  selectedRollIds: string[];
  lockedSupplier: string | null;
  isFiltered?: boolean;
  onToggleRoll: (rollId: string, supplierName: string) => void;
}

export const KarantinaDesktopTable: React.FC<KarantinaDesktopTableProps> = ({
  rolls,
  motifMap,
  canWrite,
  showFinancials,
  currentUser,
  selectedRollIds,
  lockedSupplier,
  isFiltered = false,
  onToggleRoll,
}) => (
  <div className="hidden lg:block lg:overflow-x-auto">
    <table className="w-full border-collapse text-left alora-type-table tabular-nums">
      <thead className="sticky top-0 z-10 bg-alora-navy">
        <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
          {canWrite ? <th className="w-12 py-3 px-2.5 xl:px-3.5">Pilih</th> : null}
          <th className="py-3 px-2.5 xl:px-3.5">Kode Roll</th>
          <th className="py-3 px-2.5 xl:px-3.5">Motif &amp; Supplier</th>
          <th className="py-3 px-2.5 xl:px-3.5 text-right">Awal / Terpakai</th>
          <th className="py-3 px-2.5 xl:px-3.5 text-right">Yard Diretur</th>
          {showFinancials ? <th className="py-3 px-2.5 xl:px-3.5 text-right">Nilai Keluar Buku</th> : null}
          <th className="py-3 px-2.5 xl:px-3.5">Alasan Cacat</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-alora-border">
        {rolls.length === 0 ? (
          <tr>
            <td colSpan={(canWrite ? 1 : 0) + (showFinancials ? 6 : 5)} className="p-4">
              <EmptyState
                title={
                  isFiltered
                    ? 'Tidak Ada Roll di Rak Retur yang Cocok'
                    : 'Tidak ada roll dalam Rak Retur saat ini.'
                }
                description={
                  isFiltered
                    ? 'Ubah atau bersihkan kata kunci pencarian untuk menampilkan roll di rak retur yang tersedia.'
                    : 'Roll cacat yang ditandai di Meja Gelar Cutting akan masuk daftar rak retur ini.'
                }
              />
            </td>
          </tr>
        ) : (
          rolls.map((roll) => {
            const motif = motifMap.get(roll.motifId);
            const checked = selectedRollIds.includes(roll.id);
            const disabledBySupplier =
              lockedSupplier !== null &&
              normalizeReturSupplierKey(lockedSupplier) !== normalizeReturSupplierKey(roll.supplierName) &&
              !checked;

            const checkboxId = `retur-desktop-chk-${roll.id}`;

            return (
              <tr key={roll.id} className="hover:bg-alora-linen">
                {canWrite ? (
                  <td className="py-3 px-2.5 xl:px-3.5">
                    <label htmlFor={checkboxId} className="sr-only">
                      Pilih roll {roll.qrCode}
                    </label>
                    <input
                      id={checkboxId}
                      name="selectedReturnRollIds"
                      type="checkbox"
                      checked={checked}
                      disabled={disabledBySupplier}
                      onChange={() => onToggleRoll(roll.id, roll.supplierName)}
                      className="h-4 w-4 rounded border-alora-border-strong"
                    />
                  </td>
                ) : null}
                <td className="py-3 px-2.5 xl:px-3.5">
                  <div className="font-mono text-xs font-bold text-[#14171A]">{roll.qrCode}</div>
                  <div className="text-xs text-[#334155]">
                    {padRollNum(roll.rollNumber)} •{' '}
                    {formatDateWib(roll.returnedAt ?? roll.receivedAt)}
                  </div>
                </td>
                <td className="py-3 px-2.5 xl:px-3.5">
                  <div className="flex items-center gap-2.5">
                    <EntityThumbnail
                      src={motif?.photoUrl}
                      alt={motif?.motifName ?? roll.motifId}
                      fallbackCode={motif?.motifCode}
                      size="sm"
                    />
                    <div>
                      <div className="font-semibold text-[#14171A]">
                        {motif?.motifName ?? roll.motifId} ({motif?.colorVariant})
                      </div>
                      <div className="text-xs text-[#334155]">{roll.supplierName}</div>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-2.5 xl:px-3.5 text-right text-[#334155]">
                  {formatQty(roll.yardInitial)} / {formatQty(roll.yardUsedInSpk)} Yd
                </td>
                <td className="py-3 px-2.5 xl:px-3.5 text-right text-sm font-bold text-alora-danger">
                  {formatQty(roll.yardReturned, 'Yd')}
                </td>
                {showFinancials ? (
                  <td className="py-3 px-2.5 xl:px-3.5 text-right font-semibold text-[#14171A]">
                    {formatRp(roll.yardReturned * roll.pricePerYardRp, currentUser)}
                  </td>
                ) : null}
                <td className="py-3 px-2.5 xl:px-3.5 text-[#334155]">
                  {roll.defectReason || 'Cacat kain di meja gelar'}
                </td>
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  </div>
);

interface SjReturDesktopTableProps {
  suratJalans: SuratJalanRetur[];
  fabricRolls: FabricRoll[];
  motifMap: Map<string, FabricMotif>;
  canWrite: boolean;
  canSettle?: boolean;
  canPrintA4?: boolean;
  showFinancials: boolean;
  currentUser: UserProfile | null;
  isFiltered?: boolean;
  onPrint: (sj: SuratJalanRetur) => void;
  onShip?: (sj: SuratJalanRetur) => void;
  onSettle: (sj: SuratJalanRetur) => void;
}

export const SjReturDesktopTable: React.FC<SjReturDesktopTableProps> = ({
  suratJalans,
  fabricRolls,
  motifMap,
  canWrite,
  canSettle,
  canPrintA4,
  showFinancials,
  currentUser,
  isFiltered = false,
  onPrint,
  onShip,
  onSettle,
}) => {
  const resolvedCanSettle =
    canSettle ?? hasRoleCapability(currentUser, 'admin_finance');
  const resolvedCanPrintA4 =
    canPrintA4 ??
    (canWrite ||
      hasRoleCapability(currentUser, 'owner') ||
      resolvedCanSettle);
  const showActionColumn = resolvedCanPrintA4 || canWrite || resolvedCanSettle;

  return (
    <div className="hidden lg:block lg:overflow-x-auto">
      <table className="w-full border-collapse text-left alora-type-table tabular-nums">
        <thead className="sticky top-0 z-10 bg-alora-navy">
          <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
            <th className="py-3 px-2.5 xl:px-3.5">No. Surat Jalan</th>
            <th className="py-3 px-2.5 xl:px-3.5">Tanggal</th>
            <th className="py-3 px-2.5 xl:px-3.5">Waktu</th>
            <th className="py-3 px-2.5 xl:px-3.5">Supplier</th>
            <th className="py-3 px-2.5 xl:px-3.5 text-right">Total Diretur</th>
            {showFinancials ? <th className="py-3 px-2.5 xl:px-3.5 text-right">Catatan Kas / Fisik</th> : null}
            <th className="py-3 px-2.5 xl:px-3.5">Tahapan &amp; Penyelesaian</th>
            <th className="py-3 px-2.5 xl:px-3.5">Status</th>
            {showActionColumn ? <th className="py-3 px-2.5 xl:px-3.5 text-right">Aksi</th> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-alora-border">
          {suratJalans.length === 0 ? (
            <tr>
              <td colSpan={(showFinancials ? 8 : 7) + (showActionColumn ? 1 : 0)} className="p-4">
                <EmptyState
                  title={
                    isFiltered
                      ? 'Tidak Ada Surat Jalan yang Cocok'
                      : 'Belum ada Surat Jalan Retur yang diterbitkan.'
                  }
                  description={
                    isFiltered
                      ? 'Ubah atau bersihkan kata kunci pencarian untuk menampilkan dokumen Surat Jalan Retur.'
                      : canWrite
                        ? 'Pilih roll pada Rak Retur untuk menerbitkan dokumen Surat Jalan Retur Supplier.'
                        : 'Belum ada dokumen Surat Jalan Retur Supplier yang tercatat.'
                  }
                />
              </td>
            </tr>
          ) : (
          suratJalans.map((sj) => {
            const idSet = new Set(sj.rollIds);
            const rolls = fabricRolls.filter((r) => idSet.has(r.id));
            const yards = rolls.reduce((s, r) => s + r.yardReturned, 0);
            const stMeta = SJ_RETUR_STATUS_META[sj.status];
            const stages = deriveSjReturStageInfo(sj);
            const uniqueMotifs: FabricMotif[] = [];
            const seenMotifIds = new Set<string>();
            for (const r of rolls) {
              if (seenMotifIds.has(r.motifId)) continue;
              seenMotifIds.add(r.motifId);
              const m = motifMap.get(r.motifId);
              if (m) uniqueMotifs.push(m);
            }
            const firstMotif = uniqueMotifs[0];

            return (
              <tr key={sj.id} className="hover:bg-alora-linen">
                <td className="py-3 px-2.5 xl:px-3.5">
                  <div className="flex items-center gap-2.5">
                    {firstMotif ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <EntityThumbnail
                          src={firstMotif.photoUrl}
                          alt={firstMotif.motifName}
                          fallbackCode={firstMotif.motifCode}
                          size="xs"
                        />
                        {uniqueMotifs.length > 1 ? (
                          <span className="rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 text-xs font-bold tabular-nums text-alora-navy">
                            +{uniqueMotifs.length - 1}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-bold text-[#14171A]">{sj.sjNumber}</div>
                    </div>
                  </div>
                </td>
                <LogTimestampCells iso={sj.shippedAt ?? sj.createdAt} className="py-3 px-2.5 xl:px-3.5" />
                <td className="py-3 px-2.5 xl:px-3.5">
                  <div className="font-semibold text-[#14171A]">{sj.supplierName}</div>
                  {sj.notes ? <div className="text-xs text-[#334155]">{sj.notes}</div> : null}
                </td>
                <td className="py-3 px-2.5 xl:px-3.5 text-right font-bold text-[#14171A]">
                  {sj.rollIds.length} Roll • {formatQty(yards, 'Yd')}
                </td>
                {showFinancials ? (
                  <td className="py-3 px-2.5 xl:px-3.5 text-right font-semibold text-[#14171A]">
                    {sj.settlementType === 'refund' && sj.settlementAmountRp > 0
                      ? `Uang Masuk: ${formatRp(sj.settlementAmountRp, currentUser)}`
                      : 'Dokumen Fisik'}
                  </td>
                ) : null}
                <td className="py-3 px-2.5 xl:px-3.5">
                  <div className="font-medium text-[#14171A]">
                    {SETTLEMENT_LABELS[sj.settlementType]}
                  </div>
                  <div className="mt-1.5 flex flex-col items-start gap-1">
                    <StatusBadge wrap label={stages.gudang.summary} tone={stages.gudang.tone} size="sm" />
                    <StatusBadge wrap label={stages.finance.summary} tone={stages.finance.tone} size="sm" />
                  </div>
                </td>
                <td className="py-3 px-2.5 xl:px-3.5">
                  <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                </td>
                {showActionColumn ? (
                  <td className="py-3 px-2.5 xl:px-3.5 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      {resolvedCanPrintA4 ? (
                        <button
                          type="button"
                          onClick={() => onPrint(sj)}
                          className="inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14171A] hover:border-alora-navy"
                        >
                          <Printer className="h-3.5 w-3.5 text-alora-navy" />
                          <span>Cetak A4</span>
                        </button>
                      ) : null}
                      {canWrite && sj.status === 'karantina_retur' && onShip ? (
                        <button
                          type="button"
                          onClick={() => onShip(sj)}
                          className="inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-lg bg-alora-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
                        >
                          <Truck className="h-3.5 w-3.5 text-alora-gold-light" />
                          <span>Selesai Dikirim</span>
                        </button>
                      ) : null}
                      {resolvedCanSettle && sj.status === 'dikirim_ke_supplier' ? (
                        <button
                          type="button"
                          onClick={() => onSettle(sj)}
                          className="inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-lg bg-alora-success px-3 py-1.5 text-xs font-semibold text-white hover:bg-alora-success-hover"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Selesai Penyelesaian</span>
                        </button>
                      ) : null}
                    </div>
                  </td>
                ) : null}
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  </div>
  );
};
