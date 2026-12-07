import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import {
  AloraSelect,
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  StatusBadge,
  type AloraSelectOption,
} from '../../components/shared';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import type { FabricMotif, FabricRoll, FabricRollStatus } from '../../types';
import {
  canViewFinancials,
  formatDateWib,
  formatQty,
  formatRp,
  hasRoleCapability,
} from '../../utils/formatters';
import { FabricMotifSummaryGrid } from './FabricMotifSummaryGrid';
import { FabricStockMobileCards } from './FabricStockMobileCards';
import {
  FABRIC_STATUS_META,
  GUDANG_LIST_PAGE_STEP,
  padRollNum,
} from './fabricUiHelpers';

interface FabricStockTableProps {
  onPrintRolls: (rolls: FabricRoll[], motifOverride?: FabricMotif) => void;
  canPrintQr?: boolean;
  initialMotifFilter?: string;
}

export const FabricStockTable: React.FC<FabricStockTableProps> = ({
  onPrintRolls,
  canPrintQr,
  initialMotifFilter,
}) => {
  const { currentUser, fabricTypes, fabricMotifs, fabricRolls, spks } =
    useAloraStore();

  const [search, setSearch] = useState('');
  const [motifFilter, setMotifFilter] = useState(initialMotifFilter ?? 'ALL');
  const [statusFilter, setStatusFilter] = useState<FabricRollStatus | 'ALL'>('ALL');
  const [visibleLimit, setVisibleLimit] = useState(GUDANG_LIST_PAGE_STEP);
  const [tableRevealSeq, setTableRevealSeq] = useState(0);
  const stockTableRef = useRef<HTMLDivElement | null>(null);

  useFormRevealAndFocus({
    targetRef: stockTableRef,
    revealSeq: tableRevealSeq,
    focusFirstField: false,
  });

  const showFinancials = canViewFinancials(currentUser);
  const resolvedCanPrintQr =
    canPrintQr ??
    (!currentUser ||
      hasRoleCapability(currentUser, 'admin_gudang') ||
      hasRoleCapability(currentUser, 'owner'));

  useEffect(() => {
    if (motifFilter !== 'ALL' && !fabricMotifs.some((m) => m.id === motifFilter)) {
      setMotifFilter('ALL');
      setVisibleLimit(GUDANG_LIST_PAGE_STEP);
    }
  }, [fabricMotifs, motifFilter]);

  const typeMap = useMemo(() => new Map(fabricTypes.map((t) => [t.id, t])), [fabricTypes]);
  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);
  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);

  const motifFilterOptions = useMemo<AloraSelectOption[]>(
    () => [
      { value: 'ALL', label: `Semua Motif Kain (${fabricMotifs.length})` },
      ...fabricMotifs.map((m) => ({
        value: m.id,
        label: `${m.motifCode} — ${m.motifName}`,
        sublabel: m.colorVariant,
        thumbnailSrc: m.photoUrl,
        thumbnailAlt: m.motifName,
        thumbnailColorHint: m.colorVariant,
        thumbnailInitials: m.motifCode,
        showThumbnail: true,
      })),
    ],
    [fabricMotifs],
  );

  const filteredRolls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...fabricRolls]
      .reverse()
      .filter((roll) => {
        if (motifFilter !== 'ALL' && roll.motifId !== motifFilter) return false;
        if (statusFilter !== 'ALL' && roll.status !== statusFilter) return false;
        if (!q) return true;
        const motif = motifMap.get(roll.motifId);
        const fType = motif ? typeMap.get(motif.fabricTypeId) : undefined;
        return (
          roll.qrCode.toLowerCase().includes(q) ||
          roll.rackLocation.toLowerCase().includes(q) ||
          roll.supplierName.toLowerCase().includes(q) ||
          (motif?.motifCode.toLowerCase().includes(q) ?? false) ||
          (motif?.motifName.toLowerCase().includes(q) ?? false) ||
          (motif?.colorVariant.toLowerCase().includes(q) ?? false) ||
          (fType?.name.toLowerCase().includes(q) ?? false)
        );
      });
  }, [fabricRolls, motifFilter, statusFilter, search, motifMap, typeMap]);

  const visibleRolls = useMemo(
    () => filteredRolls.slice(0, visibleLimit),
    [filteredRolls, visibleLimit],
  );

  const selectedMotifActiveRolls = useMemo(() => {
    if (motifFilter === 'ALL') return [];
    return fabricRolls.filter(
      (r) =>
        r.motifId === motifFilter &&
        (r.status === 'pending_scan_in' || r.status === 'in_stock'),
    );
  }, [fabricRolls, motifFilter]);

  const countLabel =
    search.trim().length > 0 || filteredRolls.length !== fabricRolls.length
      ? `${filteredRolls.length} / ${fabricRolls.length} Roll`
      : `${fabricRolls.length} Roll`;

  return (
    <div className="space-y-5">
      <FabricMotifSummaryGrid
        fabricMotifs={fabricMotifs}
        fabricRolls={fabricRolls}
        motifFilter={motifFilter}
        canPrintQr={resolvedCanPrintQr}
        onToggleMotifFilter={(motifId) => {
          const nextMotifId = motifFilter === motifId ? 'ALL' : motifId;
          setMotifFilter(nextMotifId);
          setVisibleLimit(GUDANG_LIST_PAGE_STEP);
          if (nextMotifId !== 'ALL') {
            setTableRevealSeq((seq) => seq + 1);
          }
        }}
        onPrintRolls={onPrintRolls}
      />

      <div
        id="alora-fabric-stock-table"
        ref={stockTableRef}
        className="scroll-mt-28 overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs"
      >
        <div className="flex flex-col gap-3 border-b border-alora-border bg-alora-linen p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center">
            <ListSearchBar
              unframed
              value={search}
              onChange={(next) => {
                setSearch(next);
                setVisibleLimit(GUDANG_LIST_PAGE_STEP);
              }}
              placeholder="Cari kode QR, motif, rak..."
              ariaLabel="Cari kode QR, motif, atau rak"
              className="lg:w-60"
            />

            <AloraSelect
              aria-label="Filter motif kain"
              value={motifFilter}
              onChange={(e) => {
                setMotifFilter(e.target.value);
                setVisibleLimit(GUDANG_LIST_PAGE_STEP);
              }}
              options={motifFilterOptions}
              showSelectedThumbnail
              className="min-w-0 w-full font-medium sm:w-auto lg:min-w-52"
            />

            <AloraSelect
              aria-label="Filter status roll kain"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as FabricRollStatus | 'ALL');
                setVisibleLimit(GUDANG_LIST_PAGE_STEP);
              }}
              className="min-w-0 w-full font-medium sm:w-auto lg:min-w-44"
            >
              <option value="ALL">Semua Status Roll</option>
              {(Object.keys(FABRIC_STATUS_META) as FabricRollStatus[]).map((st) => (
                <option key={st} value={st}>
                  {FABRIC_STATUS_META[st].label}
                </option>
              ))}
            </AloraSelect>
          </div>

          <div className="flex items-center justify-between gap-2 lg:justify-end">
            {resolvedCanPrintQr &&
            motifFilter !== 'ALL' &&
            selectedMotifActiveRolls.length > 0 ? (
              <button
                type="button"
                onClick={() => onPrintRolls(selectedMotifActiveRolls)}
                className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
              >
                <Printer className="h-3.5 w-3.5 text-alora-gold" />
                <span>Cetak QR Motif ({selectedMotifActiveRolls.length})</span>
              </button>
            ) : null}
            <StatusBadge label={countLabel} tone="neutral" size="sm" />
          </div>
        </div>

        <div className="max-h-[65vh] overflow-auto">
          <FabricStockMobileCards
            rolls={visibleRolls}
            motifMap={motifMap}
            typeMap={typeMap}
            spkMap={spkMap}
            showFinancials={showFinancials}
            currentUser={currentUser}
            canPrintQr={resolvedCanPrintQr}
            onPrintRoll={(roll, motif) => onPrintRolls([roll], motif)}
          />

          <div className="hidden md:block">
            <table className="w-full border-collapse text-left alora-type-table tabular-nums">
              <thead className="sticky top-0 z-10 bg-alora-navy">
                <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                  <th className="py-3 px-4">Kode QR &amp; Tgl</th>
                  <th className="py-3 px-4">Motif &amp; Bahan</th>
                  <th className="py-3 px-4">Rak &amp; Supplier</th>
                  <th className="py-3 px-4 text-right">Panjang Roll</th>
                  {showFinancials ? (
                    <th className="py-3 px-4 text-right">Harga / Yard</th>
                  ) : null}
                  <th className="py-3 px-4">Status</th>
                  {resolvedCanPrintQr ? (
                    <th className="py-3 px-4 text-right">Label</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-alora-border">
                {visibleRolls.length === 0 ? (
                  <tr>
                    <td
                      colSpan={(showFinancials ? 6 : 5) + (resolvedCanPrintQr ? 1 : 0)}
                      className="p-4"
                    >
                      <EmptyState
                        title="Tidak ada data roll kain sesuai filter."
                        description="Ubah kata kunci pencarian, pilihan motif, atau filter status roll untuk melihat stok lainnya."
                      />
                    </td>
                  </tr>
                ) : (
                  visibleRolls.map((roll) => {
                    const motif = motifMap.get(roll.motifId);
                    const fType = motif ? typeMap.get(motif.fabricTypeId) : undefined;
                    const meta = FABRIC_STATUS_META[roll.status];
                    const linkedSpk = roll.spkId ? spkMap.get(roll.spkId) : undefined;

                    return (
                      <tr key={roll.id} className="hover:bg-alora-linen">
                        <td className="py-3 px-4">
                          <div className="font-mono text-xs font-bold text-[#14171A]">
                            {roll.qrCode}
                          </div>
                          <div className="mt-0.5 text-xs text-[#334155]">
                            {padRollNum(roll.rollNumber)} • {formatDateWib(roll.receivedAt)}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <EntityThumbnail
                              src={motif?.photoUrl}
                              alt={motif?.motifName ?? roll.motifId}
                              fallbackCode={motif?.motifCode}
                              size="md"
                            />
                            <div>
                              <div className="font-semibold text-[#14171A]">
                                {motif?.motifName ?? roll.motifId}
                              </div>
                              <div className="text-xs text-[#334155]">
                                {fType?.name ?? 'Kain'} • {motif?.colorVariant}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono text-xs font-bold text-alora-navy">
                            {roll.rackLocation}
                          </div>
                          <div className="text-xs text-[#334155]">{roll.supplierName}</div>
                          {roll.lastReceivingLocation ? (
                            <div className="mt-0.5 text-xs text-[#526071]">
                              Terima: {roll.lastReceivingLocation}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="text-sm font-bold text-[#14171A]">
                            {formatQty(roll.yardInitial, 'Yd')}
                          </div>
                          {roll.yardUsedInSpk > 0 || roll.yardReturned > 0 ? (
                            <div className="text-xs text-[#334155]">
                              Pakai {formatQty(roll.yardUsedInSpk)}
                              {roll.yardReturned > 0
                                ? ` • Retur ${formatQty(roll.yardReturned)}`
                                : ''}
                            </div>
                          ) : null}
                        </td>
                        {showFinancials ? (
                          <td className="py-3 px-4 text-right font-semibold text-[#14171A]">
                            {roll.priceStatus === 'pending_finance' ? (
                              <StatusBadge label="Menunggu Nota" tone="warning" />
                            ) : (
                              <div>
                                <div>{formatRp(roll.pricePerYardRp, currentUser)}</div>
                                {roll.priceCorrectionNote ? (
                                  <div className="mt-0.5 text-xs font-normal text-[#526071]">
                                    {roll.priceCorrectionNote}
                                  </div>
                                ) : null}
                              </div>
                            )}
                          </td>
                        ) : null}
                        <td className="py-3 px-4">
                          <StatusBadge label={meta.label} tone={meta.tone} />
                          {linkedSpk ? (
                            <div className="mt-1 font-mono text-xs text-[#334155]">
                              {linkedSpk.spkCode}
                            </div>
                          ) : null}
                          {roll.returnToRackReason ? (
                            <div className="mt-0.5 text-xs text-[#526071]">
                              {roll.returnToRackReason}
                            </div>
                          ) : null}
                          {roll.rollHistory && roll.rollHistory.length > 0 ? (
                            <div className="mt-0.5 text-xs tabular-nums text-[#526071]">
                              Riwayat: {roll.rollHistory.length} mutasi
                            </div>
                          ) : null}
                        </td>
                        {resolvedCanPrintQr ? (
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onPrintRolls([roll], motif)}
                              className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14171A] hover:border-alora-navy"
                            >
                              <Printer className="h-3.5 w-3.5 text-alora-navy" />
                              <span>Cetak QR</span>
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <ListLoadMoreBar
          shownCount={visibleRolls.length}
          totalCount={filteredRolls.length}
          step={GUDANG_LIST_PAGE_STEP}
          unitLabel="Roll"
          onLoadMore={() => setVisibleLimit((prev) => prev + GUDANG_LIST_PAGE_STEP)}
        />
      </div>
    </div>
  );
};
