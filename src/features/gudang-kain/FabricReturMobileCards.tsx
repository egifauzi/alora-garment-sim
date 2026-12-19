import React from 'react';
import { CheckCircle2, FileText, Printer, Truck } from 'lucide-react';
import { EmptyState, EntityThumbnail, LogTimestampGrid, StatusBadge, type BadgeTone } from '../../components/shared';
import type {
  FabricMotif,
  FabricRoll,
  SuratJalanRetur,
  UserProfile,
} from '../../types';
import { formatQty, formatRp, hasRoleCapability } from '../../utils/formatters';
import {
  SETTLEMENT_LABELS,
  SJ_RETUR_STATUS_META,
  deriveSjReturStageInfo,
  normalizeReturSupplierKey,
  padRollNum,
} from './fabricUiHelpers';

const STAGE_BLOCK_TONE: Record<BadgeTone, string> = {
  neutral: 'border-alora-neutral-border bg-alora-neutral-bg text-alora-neutral-ink',
  navy: 'border-alora-navy bg-alora-navy text-white',
  gold: 'border-[#B5895A]/65 bg-[#F2E4D0] text-[#5C3A16]',
  success: 'border-alora-success-border bg-alora-success-badge text-alora-success-ink',
  warning: 'border-alora-warning-border bg-alora-warning-badge text-alora-warning-ink',
  danger: 'border-alora-danger-border bg-alora-danger-badge text-alora-danger-ink',
  info: 'border-alora-info-border bg-alora-info-badge text-alora-info-ink',
};

interface KarantinaMobileListProps {
  rolls: FabricRoll[];
  motifMap: Map<string, FabricMotif>;
  canWrite: boolean;
  showFinancials: boolean;
  currentUser: UserProfile | null;
  selectedRollIds: string[];
  selectedCount?: number;
  lockedSupplier: string | null;
  isFiltered?: boolean;
  onToggleRoll: (rollId: string, supplierName: string) => void;
  onCreateSj?: () => void;
}

export const KarantinaMobileList: React.FC<KarantinaMobileListProps> = ({
  rolls,
  motifMap,
  canWrite,
  showFinancials,
  currentUser,
  selectedRollIds,
  selectedCount,
  lockedSupplier,
  isFiltered = false,
  onToggleRoll,
  onCreateSj,
}) => {
  const activeSelectedCount = selectedCount ?? selectedRollIds.length;
  const stickySelectionBar =
    canWrite && activeSelectedCount > 0 && onCreateSj ? (
      <div className="sticky bottom-2 z-10 mx-3 mb-2 flex items-center justify-between gap-2 rounded-lg border border-alora-border bg-white p-3 shadow-md">
        <span className="text-xs font-semibold tabular-nums text-[#14171A]">
          {activeSelectedCount} Roll dipilih
        </span>
        <button
          type="button"
          onClick={onCreateSj}
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
        >
          <FileText className="h-3.5 w-3.5 text-alora-gold" />
          <span>Buat SJ Retur</span>
        </button>
      </div>
    ) : null;

  if (rolls.length === 0) {
    return (
      <div className="p-4 lg:hidden">
        <EmptyState
          title={
            isFiltered
              ? 'Tidak Ada Roll di Rak Retur yang Cocok'
              : 'Tidak ada roll dalam Rak Retur saat ini.'
          }
          description={
            isFiltered
              ? 'Ubah atau bersihkan kata kunci pencarian untuk menampilkan roll di rak retur yang tersedia.'
              : 'Roll cacat yang ditandai di Meja Gelar Cutting akan masuk daftar ini.'
          }
        />
        {stickySelectionBar}
      </div>
    );
  }

  return (
    <div className="lg:hidden">
      <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5">
        {rolls.map((roll) => {
          const motif = motifMap.get(roll.motifId);
          const checked = selectedRollIds.includes(roll.id);
          const disabledBySupplier =
            lockedSupplier !== null &&
            normalizeReturSupplierKey(lockedSupplier) !== normalizeReturSupplierKey(roll.supplierName) &&
            !checked;

          const checkboxId = `retur-mobile-chk-${roll.id}`;
          const headerContent = (
            <>
              {canWrite ? (
                <input
                  id={checkboxId}
                  name="selectedReturnRollIds"
                  type="checkbox"
                  checked={checked}
                  disabled={disabledBySupplier}
                  onChange={() => onToggleRoll(roll.id, roll.supplierName)}
                  className="mt-0.5 h-5 w-5 rounded border-alora-border-strong"
                />
              ) : null}
              <EntityThumbnail
                src={motif?.photoUrl}
                alt={motif?.motifName ?? roll.motifId}
                fallbackCode={motif?.motifCode}
                size="sm"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#14171A]">
                  <span className="font-mono">{roll.qrCode}</span> • <span className="tabular-nums">{padRollNum(roll.rollNumber)}</span>
                </div>
                <div className="break-words text-sm font-bold text-[#14171A]">
                  {motif?.motifName ?? roll.motifId} ({motif?.colorVariant})
                </div>
                <div className="break-words text-xs text-[#334155]">{roll.supplierName}</div>
              </div>
            </>
          );

          return (
            <div key={roll.id} className="min-w-0 space-y-2.5 p-4 md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
              <div className="flex items-start justify-between gap-2">
                {canWrite ? (
                  <label htmlFor={checkboxId} className="flex min-w-0 items-start gap-2.5">
                    {headerContent}
                  </label>
                ) : (
                  <div className="flex min-w-0 items-start gap-2.5">{headerContent}</div>
                )}
                <span className="shrink-0 text-sm font-bold tabular-nums text-alora-danger">
                  {formatQty(roll.yardReturned, 'Yd')}
                </span>
              </div>

              <div className="rounded-xl border border-alora-border bg-alora-linen p-2.5 text-xs">
                <div className="flex justify-between text-xs tabular-nums text-[#334155]">
                  <span>Awal: {formatQty(roll.yardInitial, 'Yd')}</span>
                  <span>Terpakai: {formatQty(roll.yardUsedInSpk, 'Yd')}</span>
                </div>
                <div className="mt-1.5 font-medium text-[#14171A]">
                  Alasan: {roll.defectReason || 'Cacat kain di meja gelar'}
                </div>
                {showFinancials ? (
                  <div className="mt-1 font-semibold tabular-nums text-alora-navy">
                    Nilai Keluar Buku: {formatRp(roll.yardReturned * roll.pricePerYardRp, currentUser)}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      {stickySelectionBar}
    </div>
  );
};

interface SjReturMobileListProps {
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

export const SjReturMobileList: React.FC<SjReturMobileListProps> = ({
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

  if (suratJalans.length === 0) {
    return (
      <div className="p-4 lg:hidden">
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
                ? 'Pilih roll pada Rak Retur untuk menerbitkan Surat Jalan Retur Supplier.'
                : 'Belum ada dokumen Surat Jalan Retur Supplier yang tercatat.'
          }
        />
      </div>
    );
  }

  return (
    <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
      {suratJalans.map((sj) => {
        const idSet = new Set(sj.rollIds);
        const rolls = fabricRolls.filter((r) => idSet.has(r.id));
        const yards = rolls.reduce((s, r) => s + r.yardReturned, 0);
        const stMeta = SJ_RETUR_STATUS_META[sj.status];
        const stages = deriveSjReturStageInfo(sj);
        const showShipBtn = canWrite && sj.status === 'karantina_retur' && Boolean(onShip);
        const showSettleBtn = resolvedCanSettle && sj.status === 'dikirim_ke_supplier';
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
          <div key={sj.id} className="min-w-0 space-y-3 p-4 md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2.5">
                {firstMotif ? (
                  <div className="flex shrink-0 items-center gap-1 pt-0.5">
                    <EntityThumbnail
                      src={firstMotif.photoUrl}
                      alt={firstMotif.motifName}
                      fallbackCode={firstMotif.motifCode}
                      size="sm"
                    />
                    {uniqueMotifs.length > 1 ? (
                      <span className="rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 text-xs font-bold tabular-nums text-alora-navy">
                        +{uniqueMotifs.length - 1}
                      </span>
                    ) : null}
                  </div>
                ) : null}
                <div className="min-w-0">
                  <div className="font-mono text-xs font-bold text-[#14171A]">
                    {sj.sjNumber}
                  </div>
                  <div className="text-sm font-bold text-[#14171A]">
                    {sj.supplierName}
                  </div>
                </div>
              </div>
              <StatusBadge label={stMeta.label} tone={stMeta.tone} />
            </div>

            <LogTimestampGrid iso={sj.shippedAt ?? sj.createdAt} />

            <div className="flex items-center justify-between rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs tabular-nums">
              <span className="font-bold text-[#14171A]">
                {sj.rollIds.length} Roll • {formatQty(yards, 'Yd')}
              </span>
              <span className="text-[#334155]">
                {SETTLEMENT_LABELS[sj.settlementType]}
              </span>
            </div>

            <div className="w-full space-y-1.5" data-testid="sj-retur-mobile-stages">
              {[stages.gudang, stages.finance].map((stage) => (
                <div
                  key={stage.heading}
                  className={`w-full max-w-full rounded-lg border px-2.5 py-1.5 text-xs leading-snug whitespace-normal break-words ${STAGE_BLOCK_TONE[stage.tone]}`}
                >
                  <div className="font-semibold">{stage.heading}</div>
                  {stage.actorMeta ? (
                    <div className="mt-0.5 font-medium tabular-nums opacity-95">
                      {stage.actorMeta}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            {showFinancials ? (
              <div className="text-xs font-semibold tabular-nums text-alora-navy">
                Catatan Kas / Fisik:{' '}
                {sj.settlementType === 'refund' && sj.settlementAmountRp > 0
                  ? `Uang Masuk: ${formatRp(sj.settlementAmountRp, currentUser)}`
                  : 'Dokumen Fisik'}
              </div>
            ) : null}

            {(resolvedCanPrintA4 || showShipBtn || showSettleBtn) ? (
              <div className="alora-odd-last-full grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                {resolvedCanPrintA4 ? (
                  <button
                    type="button"
                    onClick={() => onPrint(sj)}
                    className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold leading-tight text-[#14171A] sm:px-3 sm:text-xs"
                  >
                    <Printer className="h-3.5 w-3.5 shrink-0 text-alora-navy" />
                    <span>Surat Jalan A4</span>
                  </button>
                ) : null}
                {showShipBtn && onShip ? (
                  <button
                    type="button"
                    onClick={() => onShip(sj)}
                    className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold leading-tight text-white hover:bg-alora-navy-light sm:px-3 sm:text-xs"
                  >
                    <Truck className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" />
                    <span>Selesai Dikirim</span>
                  </button>
                ) : null}
                {showSettleBtn ? (
                  <button
                    type="button"
                    onClick={() => onSettle(sj)}
                    className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-alora-success px-2 py-2 text-[0.6875rem] font-semibold leading-tight text-white hover:bg-alora-success-hover sm:px-3 sm:text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>Selesai Penyelesaian</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};
