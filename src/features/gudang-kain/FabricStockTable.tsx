import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutGrid, List, Printer } from 'lucide-react';
import {
  AloraSelect,
  ListLoadMoreBar,
  ListSearchBar,
  StatusBadge,
  type AloraSelectOption,
} from '../../components/shared';
import { getWarehouseNameById, resolveEntityWarehouseId } from '../../data/seedWarehouses';
import { resolveActualFabricRollLocation } from '../../domain/actualLocationResolver';
import { buildRichMotifSelectOption } from '../../domain/richSelectOptions';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import type { FabricMotif, FabricRoll, FabricRollStatus } from '../../types';
import { canViewFinancials, hasRoleCapability } from '../../utils/formatters';
import { FabricMotifSummaryGrid } from './FabricMotifSummaryGrid';
import { FabricStockAgeControls } from './FabricStockAgeControls';
import { FabricStockDesktopTable } from './FabricStockDesktopTable';
import { FabricStockMobileCards } from './FabricStockMobileCards';
import { matchesFabricAgeFilter, sortRollsByFabricAge, type FabricAgeFilter, type FabricAgeSort } from './fabricStockAgingHelpers';
import { FABRIC_STATUS_META, GUDANG_LIST_PAGE_STEP, getActiveMotifYards } from './fabricUiHelpers';

export type FabricStockViewStyle = 'list' | 'grid';

export interface FabricStockJumpFilterRequest {
  seq: number;
  statusFilter?: FabricRollStatus | 'ALL';
  viewStyle?: FabricStockViewStyle;
  lowStockOnly?: boolean;
}

interface FabricStockTableProps {
  onPrintRolls: (rolls: FabricRoll[], motifOverride?: FabricMotif) => void;
  canPrintQr?: boolean;
  initialMotifFilter?: string;
  initialViewStyle?: FabricStockViewStyle;
  jumpFilterRequest?: FabricStockJumpFilterRequest | null;
  warehouseFilter?: string;
}

export const FabricStockTable: React.FC<FabricStockTableProps> = ({
  onPrintRolls,
  canPrintQr,
  initialMotifFilter,
  initialViewStyle = 'list',
  jumpFilterRequest,
  warehouseFilter,
}) => {
  const { currentUser, warehouses, fabricTypes, fabricMotifs, fabricRolls, spks } =
    useAloraStore();

  const [viewStyle, setViewStyle] = useState<FabricStockViewStyle>(initialViewStyle);
  const [search, setSearch] = useState('');
  const [motifFilter, setMotifFilter] = useState(initialMotifFilter ?? 'ALL');
  const [statusFilter, setStatusFilter] = useState<FabricRollStatus | 'ALL'>('ALL');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [ageFilter, setAgeFilter] = useState<FabricAgeFilter>('ALL');
  const [ageSort, setAgeSort] = useState<FabricAgeSort>('terbaru');
  const [visibleLimit, setVisibleLimit] = useState(GUDANG_LIST_PAGE_STEP);
  const [tableRevealSeq, setTableRevealSeq] = useState(0);
  const lastJumpSeqRef = useRef(0);
  const stockTableRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!jumpFilterRequest || jumpFilterRequest.seq === lastJumpSeqRef.current) return;
    lastJumpSeqRef.current = jumpFilterRequest.seq;
    setSearch('');
    setMotifFilter('ALL');
    setStatusFilter(jumpFilterRequest.statusFilter ?? 'ALL');
    setViewStyle(jumpFilterRequest.viewStyle ?? 'list');
    setLowStockOnly(Boolean(jumpFilterRequest.lowStockOnly));
    setAgeFilter('ALL');
    setAgeSort('terbaru');
    setVisibleLimit(GUDANG_LIST_PAGE_STEP);
  }, [jumpFilterRequest]);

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
        ...buildRichMotifSelectOption(m, fabricRolls),
        showThumbnail: true,
      })),
    ],
    [fabricMotifs, fabricRolls],
  );

  const warehouseScopedRolls = useMemo(() => {
    if (!warehouseFilter || warehouseFilter === 'ALL') return fabricRolls;
    return fabricRolls.filter(
      (roll) =>
        resolveEntityWarehouseId(roll.warehouseId, warehouses) === warehouseFilter ||
        roll.transitTargetWarehouseId === warehouseFilter,
    );
  }, [fabricRolls, warehouseFilter, warehouses]);

  const filteredRolls = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const matched = [...warehouseScopedRolls]
      .reverse()
      .filter((roll) => {
        if (motifFilter !== 'ALL' && roll.motifId !== motifFilter) return false;
        if (statusFilter !== 'ALL' && roll.status !== statusFilter) return false;
        if (!matchesFabricAgeFilter(roll, ageFilter, now)) return false;
        if (!q) return true;
        const motif = motifMap.get(roll.motifId);
        const fType = motif ? typeMap.get(motif.fabricTypeId) : undefined;
        const actualLoc = resolveActualFabricRollLocation(roll);
        const whName = getWarehouseNameById(roll.warehouseId, warehouses).toLowerCase();
        return (
          roll.qrCode.toLowerCase().includes(q) ||
          roll.rackLocation.toLowerCase().includes(q) ||
          actualLoc.currentLocation.toLowerCase().includes(q) ||
          whName.includes(q) ||
          roll.supplierName.toLowerCase().includes(q) ||
          (motif?.motifCode.toLowerCase().includes(q) ?? false) ||
          (motif?.motifName.toLowerCase().includes(q) ?? false) ||
          (motif?.colorVariant.toLowerCase().includes(q) ?? false) ||
          (fType?.name.toLowerCase().includes(q) ?? false)
        );
      });
    return sortRollsByFabricAge(matched, ageSort, now);
  }, [warehouseScopedRolls, motifFilter, statusFilter, ageFilter, ageSort, search, motifMap, typeMap, warehouses]);

  const filteredMotifs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matchingRollMotifIds = new Set(filteredRolls.map((r) => r.motifId));
    return fabricMotifs.filter((motif) => {
      if (motifFilter !== 'ALL' && motif.id !== motifFilter) return false;
      if (warehouseFilter && warehouseFilter !== 'ALL' && !matchingRollMotifIds.has(motif.id)) return false;
      if (lowStockOnly && getActiveMotifYards(motif.id, warehouseScopedRolls).totalYards >= motif.minStockYards) {
        return false;
      }
      if (statusFilter !== 'ALL' || ageFilter !== 'ALL') return matchingRollMotifIds.has(motif.id);
      if (!q) return true;
      const fType = typeMap.get(motif.fabricTypeId);
      const directMatch =
        motif.motifCode.toLowerCase().includes(q) ||
        motif.motifName.toLowerCase().includes(q) ||
        motif.colorVariant.toLowerCase().includes(q) ||
        (fType?.name.toLowerCase().includes(q) ?? false);
      return directMatch || matchingRollMotifIds.has(motif.id);
    });
  }, [fabricMotifs, filteredRolls, motifFilter, statusFilter, ageFilter, search, typeMap, warehouseFilter, lowStockOnly, warehouseScopedRolls]);

  const visibleRolls = useMemo(
    () => filteredRolls.slice(0, visibleLimit),
    [filteredRolls, visibleLimit],
  );

  const selectedMotifActiveRolls = useMemo(() => {
    if (motifFilter === 'ALL') return [];
    return warehouseScopedRolls.filter(
      (r) =>
        r.motifId === motifFilter &&
        (r.status === 'pending_scan_in' || r.status === 'in_stock'),
    );
  }, [warehouseScopedRolls, motifFilter]);

  const countLabel =
    viewStyle === 'grid'
      ? filteredMotifs.length !== fabricMotifs.length
        ? `${filteredMotifs.length} / ${fabricMotifs.length} Motif`
        : `${fabricMotifs.length} Motif`
      : search.trim().length > 0 || filteredRolls.length !== warehouseScopedRolls.length
        ? `${filteredRolls.length} / ${warehouseScopedRolls.length} Roll`
        : `${warehouseScopedRolls.length} Roll`;

  return (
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
            placeholder="Cari kode QR roll, motif, warna, atau rak..."
            ariaLabel="Cari kode QR, motif, atau rak"
            className="lg:w-64"
          />

          <AloraSelect
            aria-label="Filter motif kain"
            value={motifFilter}
            onChange={(e) => {
              setMotifFilter(e.target.value);
              setVisibleLimit(GUDANG_LIST_PAGE_STEP);
            }}
            options={motifFilterOptions}
            searchable
            searchPlaceholder="Cari kode, nama motif, warna, atau rak..."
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

          <FabricStockAgeControls
            ageFilter={ageFilter}
            ageSort={ageSort}
            onChangeFilter={(next) => { setAgeFilter(next); setVisibleLimit(GUDANG_LIST_PAGE_STEP); }}
            onChangeSort={(next) => { setAgeSort(next); setVisibleLimit(GUDANG_LIST_PAGE_STEP); }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
          <div
            role="group"
            aria-label="Tampilan stok kain"
            className="inline-flex rounded-xl border border-alora-border-strong bg-white p-0.5 shadow-2xs"
          >
            <button
              type="button"
              data-testid="fabric-view-list"
              aria-pressed={viewStyle === 'list'}
              aria-controls="alora-fabric-stock-table"
              onClick={() => setViewStyle('list')}
              className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                viewStyle === 'list'
                  ? 'bg-alora-navy text-white'
                  : 'text-[#334155] hover:bg-alora-linen hover:text-alora-navy'
              }`}
            >
              <List className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Daftar Roll</span>
            </button>
            <button
              type="button"
              data-testid="fabric-view-grid"
              aria-pressed={viewStyle === 'grid'}
              aria-controls="alora-fabric-stock-table"
              onClick={() => setViewStyle('grid')}
              className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                viewStyle === 'grid'
                  ? 'bg-alora-navy text-white'
                  : 'text-[#334155] hover:bg-alora-linen hover:text-alora-navy'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Kartu Motif</span>
            </button>
          </div>

          {resolvedCanPrintQr &&
          motifFilter !== 'ALL' &&
          selectedMotifActiveRolls.length > 0 ? (
            <button
              type="button"
              onClick={() => onPrintRolls(selectedMotifActiveRolls)}
              className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              <Printer className="h-3.5 w-3.5 shrink-0 text-alora-gold" />
              <span>Cetak QR ({selectedMotifActiveRolls.length})</span>
            </button>
          ) : null}

          {lowStockOnly && viewStyle === 'grid' ? (
            <button
              type="button"
              onClick={() => setLowStockOnly(false)}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-alora-danger-border bg-alora-danger-soft px-2.5 py-1 text-xs font-semibold text-alora-danger-ink hover:bg-white"
            >
              <span>Filter: Stok Menipis ×</span>
            </button>
          ) : null}

          <StatusBadge label={countLabel} tone="neutral" size="sm" />
        </div>
      </div>

      {viewStyle === 'grid' ? (
        <div className="p-2.5 sm:p-4">
          <FabricMotifSummaryGrid
            fabricMotifs={filteredMotifs}
            fabricRolls={warehouseScopedRolls}
            filteredRolls={filteredRolls}
            activeStatusFilter={statusFilter}
            hasActiveSearch={search.trim().length > 0}
            motifFilter={motifFilter}
            canPrintQr={resolvedCanPrintQr}
            onToggleMotifFilter={(motifId) => {
              setMotifFilter(motifId);
              setViewStyle('list');
              setVisibleLimit(GUDANG_LIST_PAGE_STEP);
              setTableRevealSeq((seq) => seq + 1);
            }}
            onPrintRolls={onPrintRolls}
          />
        </div>
      ) : (
        <>
          <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
            <FabricStockMobileCards
              rolls={visibleRolls}
              warehouses={warehouses}
              motifMap={motifMap}
              typeMap={typeMap}
              spkMap={spkMap}
              showFinancials={showFinancials}
              currentUser={currentUser}
              canPrintQr={resolvedCanPrintQr}
              onPrintRoll={(roll, motif) => onPrintRolls([roll], motif)}
            />

            <FabricStockDesktopTable
              rolls={visibleRolls}
              warehouses={warehouses}
              motifMap={motifMap}
              typeMap={typeMap}
              spkMap={spkMap}
              showFinancials={showFinancials}
              currentUser={currentUser}
              canPrintQr={resolvedCanPrintQr}
              onPrintRoll={(roll, motif) => onPrintRolls([roll], motif)}
            />
          </div>

          <ListLoadMoreBar
            shownCount={visibleRolls.length}
            totalCount={filteredRolls.length}
            step={GUDANG_LIST_PAGE_STEP}
            unitLabel="Roll"
            onLoadMore={() => setVisibleLimit((prev) => prev + GUDANG_LIST_PAGE_STEP)}
          />
        </>
      )}
    </div>
  );
};
