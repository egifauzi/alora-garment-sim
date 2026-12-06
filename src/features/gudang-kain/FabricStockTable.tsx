import React, { useEffect, useMemo, useState } from 'react';
import { Printer, Search } from 'lucide-react';
import {
  AloraSelect,
  EmptyState,
  EntityThumbnail,
  StatusBadge,
  type AloraSelectOption,
} from '../../components/shared';
import { useAloraStore } from '../../store/useAloraStore';
import type { FabricMotif, FabricRoll, FabricRollStatus } from '../../types';
import { canViewFinancials, formatDateWib, formatQty, formatRp, hasRoleCapability } from '../../utils/formatters';
import { FabricStockMobileCards } from './FabricStockMobileCards';
import {
  FABRIC_STATUS_META,
  getActiveMotifYards,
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

  const showFinancials = canViewFinancials(currentUser);
  const resolvedCanPrintQr =
    canPrintQr ??
    (!currentUser || hasRoleCapability(currentUser, 'admin_gudang') || hasRoleCapability(currentUser, 'owner'));

  useEffect(() => {
    if (motifFilter !== 'ALL' && !fabricMotifs.some((m) => m.id === motifFilter)) {
      setMotifFilter('ALL');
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
        showThumbnail: true,
      })),
    ],
    [fabricMotifs]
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

  const selectedMotifActiveRolls = useMemo(() => {
    if (motifFilter === 'ALL') return [];
    return fabricRolls.filter(
      (r) =>
        r.motifId === motifFilter &&
        (r.status === 'pending_scan_in' || r.status === 'in_stock')
    );
  }, [fabricRolls, motifFilter]);

  return (
    <div className="space-y-5">
      {/* Katalog Ringkas per Motif */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,265px),1fr))] gap-3.5">
        {fabricMotifs.map((motif) => {
          const { rollCount, totalYards } = getActiveMotifYards(
            motif.id,
            fabricRolls
          );
          const isLow = totalYards < motif.minStockYards;
          const isSelected = motifFilter === motif.id;
          const motifActiveRolls = fabricRolls.filter(
            (r) =>
              r.motifId === motif.id &&
              (r.status === 'pending_scan_in' || r.status === 'in_stock')
          );

          return (
            <div
              key={motif.id}
              className={`alora-card-interactive relative rounded-2xl border bg-white p-4 shadow-2xs ${
                isSelected
                  ? 'border-alora-navy ring-1 ring-alora-navy'
                  : 'border-alora-border hover:border-alora-border-strong'
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setMotifFilter((prev) => (prev === motif.id ? 'ALL' : motif.id))
                }
                aria-pressed={isSelected}
                className="alora-card-overlay-btn block w-full rounded-xl text-left after:absolute after:inset-0 after:rounded-2xl focus:outline-none"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap font-mono text-xs font-bold text-alora-navy">
                    {motif.motifCode}
                  </span>
                  <StatusBadge
                    label={isLow ? 'Stok Menipis' : 'Aman'}
                    tone={isLow ? 'danger' : 'success'}
                    size="sm"
                    className="shrink-0"
                  />
                </div>
                <div className="mt-2.5 flex min-w-0 items-center gap-3">
                  <EntityThumbnail
                    src={motif.photoUrl}
                    alt={motif.motifName}
                    fallbackCode={motif.motifCode}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-sm font-bold text-[#14171A]">
                      {motif.motifName}
                    </div>
                    <div className="truncate text-xs text-[#334155]">
                      {motif.colorVariant}
                    </div>
                  </div>
                </div>
              </button>

              <div className="mt-3 flex items-end justify-between gap-2 border-t border-alora-border pt-2.5">
                <div className="tabular-nums">
                  <div className="font-display text-sm font-bold text-alora-navy">
                    {rollCount} Roll • {formatQty(totalYards, 'Yd')}
                  </div>
                  <div className="text-xs text-[#334155]">
                    Min {formatQty(motif.minStockYards, 'Yd')}
                  </div>
                </div>
                {resolvedCanPrintQr && motifActiveRolls.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => onPrintRolls(motifActiveRolls, motif)}
                    className="relative z-10 inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1 rounded-lg border border-alora-border-strong bg-alora-linen px-2.5 py-1.5 text-xs font-semibold text-[#14171A] hover:bg-white"
                  >
                    <Printer className="h-3.5 w-3.5 text-alora-navy" />
                    <span>QR ({motifActiveRolls.length})</span>
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {/* Daftar Roll Kain */}
      <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-alora-border bg-alora-linen p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#334155]" />
              <input
                type="text"
                aria-label="Cari kode QR, motif, atau rak"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode QR, motif, rak..."
                className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white py-2 pr-3 pl-9 text-xs text-[#14171A] lg:w-60"
              />
            </div>

            <AloraSelect
              aria-label="Filter motif kain"
              value={motifFilter}
              onChange={(e) => setMotifFilter(e.target.value)}
              options={motifFilterOptions}
              showSelectedThumbnail
              className="min-w-0 w-full font-medium sm:w-auto lg:min-w-52"
            />

            <AloraSelect
              aria-label="Filter status roll kain"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as FabricRollStatus | 'ALL')
              }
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
            {resolvedCanPrintQr && motifFilter !== 'ALL' && selectedMotifActiveRolls.length > 0 ? (
              <button
                type="button"
                onClick={() => onPrintRolls(selectedMotifActiveRolls)}
                className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
              >
                <Printer className="h-3.5 w-3.5 text-alora-gold" />
                <span>Cetak QR Motif ({selectedMotifActiveRolls.length})</span>
              </button>
            ) : null}
            <span className="text-xs font-semibold tabular-nums text-[#334155]">
              {filteredRolls.length} Roll
            </span>
          </div>
        </div>

        {/* Mobile Card View (< 768px) */}
        <FabricStockMobileCards
          rolls={filteredRolls}
          motifMap={motifMap}
          typeMap={typeMap}
          spkMap={spkMap}
          showFinancials={showFinancials}
          currentUser={currentUser}
          canPrintQr={resolvedCanPrintQr}
          onPrintRoll={(roll, motif) => onPrintRolls([roll], motif)}
        />

        {/* Desktop Table View (>= 768px) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left alora-type-table tabular-nums">
            <thead>
              <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                <th className="py-3 px-4">Kode QR &amp; Tgl</th>
                <th className="py-3 px-4">Motif &amp; Bahan</th>
                <th className="py-3 px-4">Rak &amp; Supplier</th>
                <th className="py-3 px-4 text-right">Panjang Roll</th>
                {showFinancials ? (
                  <th className="py-3 px-4 text-right">Harga / Yard</th>
                ) : null}
                <th className="py-3 px-4">Status</th>
                {resolvedCanPrintQr ? <th className="py-3 px-4 text-right">Label</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-alora-border">
              {filteredRolls.length === 0 ? (
                <tr>
                  <td colSpan={(showFinancials ? 6 : 5) + (resolvedCanPrintQr ? 1 : 0)} className="p-4">
                    <EmptyState
                      title="Tidak ada data roll kain sesuai filter."
                      description="Ubah kata kunci pencarian, pilihan motif, atau filter status roll untuk melihat stok lainnya."
                    />
                  </td>
                </tr>
              ) : (
                filteredRolls.map((roll) => {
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
                        <div className="text-xs text-[#334155]">
                          {roll.supplierName}
                        </div>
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
    </div>
  );
};
