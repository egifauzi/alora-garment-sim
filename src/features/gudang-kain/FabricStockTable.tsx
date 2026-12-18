import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Printer } from 'lucide-react';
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
import { FabricStockAgeControls } from './FabricStockAgeControls';
import { FabricStockDesktopTable } from './FabricStockDesktopTable';
import { FabricStockMobileCards } from './FabricStockMobileCards';
import {
  matchesFabricAgeFilter,
  sortRollsByFabricAge,
  type FabricAgeFilter,
  type FabricAgeSort,
} from './fabricStockAgingHelpers';
import { FABRIC_STATUS_META, GUDANG_LIST_PAGE_STEP } from './fabricUiHelpers';

export interface FabricStockJumpFilterRequest {
  seq: number;
  statusFilter?: FabricRollStatus | 'ALL';
}

interface FabricStockTableProps {
  onPrintRolls: (rolls: FabricRoll[], motifOverride?: FabricMotif) => void;
  onOpenMotifDirectory?: () => void;
  canPrintQr?: boolean;
  initialMotifFilter?: string;
  jumpFilterRequest?: FabricStockJumpFilterRequest | null;
  warehouseFilter?: string;
}

export const FabricStockTable: React.FC<FabricStockTableProps> = ({
  onPrintRolls,
  onOpenMotifDirectory,
  canPrintQr,
  initialMotifFilter,
  jumpFilterRequest,
  warehouseFilter,
}) => {
  const { currentUser, warehouses, fabricTypes, fabricMotifs, fabricRolls, spks, navigateToTab } =
    useAloraStore();

  const [search, setSearch] = useState('');
  const [motifFilter, setMotifFilter] = useState(initialMotifFilter ?? 'ALL');
  const [statusFilter, setStatusFilter] = useState<FabricRollStatus | 'ALL'>('ALL');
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
    setAgeFilter('ALL');
    setAgeSort('terbaru');
    setVisibleLimit(GUDANG_LIST_PAGE_STEP);
    setTableRevealSeq((seq) => seq + 1);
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

  const showBulkPrint =
    resolvedCanPrintQr && motifFilter !== 'ALL' && selectedMotifActiveRolls.length > 0;

  const countLabel =
    search.trim().length > 0 || filteredRolls.length !== warehouseScopedRolls.length
      ? `${filteredRolls.length} / ${warehouseScopedRolls.length} Roll`
      : `${warehouseScopedRolls.length} Roll`;

  const handleOpenMotifDirectory = () => {
    if (onOpenMotifDirectory) {
      onOpenMotifDirectory();
      return;
    }
    navigateToTab('dashboard', {
      focusSection: 'inventory_directory',
      directoryCategory: 'kain',
      directoryStockStatus: 'all',
      ...(warehouseFilter && warehouseFilter !== 'ALL' ? { directoryWarehouseId: warehouseFilter } : {}),
    });
  };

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
            className={
              showBulkPrint
                ? 'grid w-full grid-cols-[minmax(0,1fr)_auto] gap-1.5 sm:flex sm:w-auto sm:items-center'
                : 'flex items-center'
            }
          >
            <button
              type="button"
              data-testid="fabric-open-motif-directory"
              onClick={handleOpenMotifDirectory}
              className="group inline-flex min-h-11 min-w-0 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2.5 py-2 text-[0.6875rem] font-semibold text-alora-navy transition-colors hover:border-alora-navy hover:bg-alora-stone sm:min-h-10 sm:px-3 sm:text-xs"
            >
              <span>Lacak &amp; Rekap Motif</span>
              <ArrowRight
                className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink transition-transform duration-150 group-hover:translate-x-[3px] motion-reduce:transform-none"
                aria-hidden="true"
              />
            </button>

            {showBulkPrint ? (
              <button
                type="button"
                onClick={() => onPrintRolls(selectedMotifActiveRolls)}
                className="inline-flex min-h-11 min-w-0 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-2.5 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light sm:min-h-10 sm:px-3.5 sm:text-xs"
              >
                <Printer className="h-3.5 w-3.5 shrink-0 text-alora-gold" />
                <span>Cetak QR ({selectedMotifActiveRolls.length})</span>
              </button>
            ) : null}
          </div>

          <StatusBadge label={countLabel} tone="neutral" size="sm" />
        </div>
      </div>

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
    </div>
  );
};
