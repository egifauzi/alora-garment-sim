import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Warehouse, X } from 'lucide-react';
import { HorizontalScrollSlider, ListLoadMoreBar, ScannerModal, ThermalLabelModal } from '../../components/shared';
import {
  canActorAccessWarehouse,
  filterWarehousesForActor,
  isWarehouseUnrestrictedActor,
  resolveActorAllowedWarehouseIds,
  resolveActorScopedDefaultWarehouseId,
} from '../../domain/warehouseAccessGuards';
import {
  countActiveDirectoryFilters,
  createDefaultDirectoryFilterState,
  filterWarehouseDirectoryItems,
  type DirectoryCategory,
  type DirectoryStockStatus,
  type WarehouseDirectoryFilterState,
} from '../../domain/warehouseDirectoryEngine';
import { useAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type NavIntent, type NavTabId } from '../../types';
import { canViewFinancials } from '../../utils/formatters';
import { WarehouseDirectoryActiveChips } from './WarehouseDirectoryActiveChips';
import { WarehouseDirectoryFilterPanel } from './WarehouseDirectoryFilterPanel';
import { TraceInspectorDrawer } from './TraceInspectorDrawer';
import { WarehouseDirectoryToolbar, type DirectoryViewStyle } from './WarehouseDirectoryToolbar';
import { WarehouseDirectoryViews } from './WarehouseDirectoryViews';
import {
  DIRECTORY_FILTER_RESET_PATCH,
  describeActiveDirectoryFilters,
} from './warehouseDirectoryFilterLabels';
import { useDirectoryTraceInspector } from './useDirectoryTraceInspector';
import { useWarehouseDirectoryData } from './useWarehouseDirectoryData';

const DIRECTORY_PAGE_STEP = 24;

export interface WarehouseDirectoryJumpRequest {
  seq: number;
  category: DirectoryCategory;
  stockStatus: DirectoryStockStatus;
  warehouseId?: string;
}

export interface WarehouseInventoryDirectoryPanelProps {
  allowedTabs: readonly NavTabId[];
  scopedLowStockIds?: ReadonlySet<string>;
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
  jumpRequest?: WarehouseDirectoryJumpRequest | null;
  sectionRef?: React.RefObject<HTMLElement | null>;
}

const WH_CHIP_BASE =
  'inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-10';

export const WarehouseInventoryDirectoryPanel: React.FC<WarehouseInventoryDirectoryPanelProps> = ({
  allowedTabs,
  scopedLowStockIds: _scopedLowStockIds,
  onNavigateTab,
  jumpRequest,
  sectionRef,
}) => {
  const { warehouses, companySettings, currentUser } = useAloraStore();
  const multiWh = isMultiWarehouseEnabled(companySettings);
  const includeFinancials = canViewFinancials(currentUser);

  const resolveScopedInitialWarehouse = useCallback((): string => {
    if (!currentUser) return 'all';
    const resolved = resolveActorScopedDefaultWarehouseId(currentUser, warehouses, {
      allowAllWhenUnset: true,
    });
    return resolved.toUpperCase() === 'ALL' ? 'all' : resolved;
  }, [currentUser, warehouses]);

  const [filter, setFilter] = useState<WarehouseDirectoryFilterState>(() => createDefaultDirectoryFilterState());
  const [warehouseId, setWarehouseId] = useState<string>(() => resolveScopedInitialWarehouse());
  const [viewStyle, setViewStyle] = useState<DirectoryViewStyle>('grid');
  const [visibleLimit, setVisibleLimit] = useState(DIRECTORY_PAGE_STEP);
  const [filterOpen, setFilterOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const lastJumpSeqRef = useRef(0);
  const assignedWhKey = (currentUser?.assignedWarehouseIds ?? []).join(',');
  const { category, stockStatus, query } = filter;

  const patchFilter = useCallback((patch: Partial<WarehouseDirectoryFilterState>) => {
    setFilter((prev) => ({ ...prev, ...patch }));
    setVisibleLimit(DIRECTORY_PAGE_STEP);
  }, []);

  useEffect(() => {
    setWarehouseId(resolveScopedInitialWarehouse());
    setVisibleLimit(DIRECTORY_PAGE_STEP);
  }, [
    currentUser?.id,
    currentUser?.role,
    currentUser?.defaultWarehouseId,
    assignedWhKey,
    resolveScopedInitialWarehouse,
  ]);

  useEffect(() => {
    if (!jumpRequest || jumpRequest.seq === lastJumpSeqRef.current) return;
    lastJumpSeqRef.current = jumpRequest.seq;
    setFilter((prev) => ({
      ...prev,
      ...DIRECTORY_FILTER_RESET_PATCH,
      query: '',
      category: jumpRequest.category,
      stockStatus: jumpRequest.stockStatus,
    }));
    setWarehouseId((prev) => {
      const requested = jumpRequest.warehouseId;
      if (requested && requested !== 'all' && (!currentUser || canActorAccessWarehouse(currentUser, requested, warehouses))) {
        return requested;
      }
      if (!currentUser || isWarehouseUnrestrictedActor(currentUser)) return 'all';
      if (requested === 'all') return resolveScopedInitialWarehouse();
      if (prev !== 'all' && canActorAccessWarehouse(currentUser, prev, warehouses)) return prev;
      return resolveScopedInitialWarehouse();
    });
    setVisibleLimit(DIRECTORY_PAGE_STEP);
  }, [jumpRequest, currentUser, warehouses, resolveScopedInitialWarehouse]);

  const activeWarehouses = useMemo(
    () => (currentUser ? filterWarehousesForActor(currentUser, warehouses) : warehouses.filter((w) => w.isActive)),
    [currentUser, warehouses],
  );
  const allowedIds = useMemo(
    () => (currentUser ? resolveActorAllowedWarehouseIds(currentUser, warehouses) : null),
    [currentUser, warehouses],
  );
  const showAllWarehouseChip = !currentUser || isWarehouseUnrestrictedActor(currentUser) || activeWarehouses.length > 1;
  const { items: allItems, counts, chipCounts, filterOptions } = useWarehouseDirectoryData({
    multiWh, includeFinancials, allowedIds, warehouseId, category,
  });
  const traceWarehouseIds = useMemo(
    () => (multiWh ? (warehouseId !== 'all' ? [warehouseId] : allowedIds) : null),
    [multiWh, warehouseId, allowedIds],
  );
  const trace = useDirectoryTraceInspector(multiWh, includeFinancials, traceWarehouseIds);
  const { warehouseScopedTotal, categoryScopedLowStock, categoryTabs } = counts;

  const filteredItems = useMemo(
    () => filterWarehouseDirectoryItems(allItems, { ...filter, warehouseId: multiWh ? warehouseId : 'all' }),
    [allItems, filter, warehouseId, multiWh],
  );
  const visibleItems = useMemo(() => filteredItems.slice(0, visibleLimit), [filteredItems, visibleLimit]);

  const activeFilterCount = countActiveDirectoryFilters(filter);
  const activeChips = useMemo(() => describeActiveDirectoryFilters(filter, filterOptions), [filter, filterOptions]);
  const countLabel =
    filteredItems.length === warehouseScopedTotal
      ? `${filteredItems.length} Item`
      : `${filteredItems.length} / ${warehouseScopedTotal} Item`;

  const handleResetFilters = () => patchFilter(DIRECTORY_FILTER_RESET_PATCH);

  const handleSelectCategory = (next: DirectoryCategory) => {
    const keepFabric = next === 'all' || next === 'kain' || next === 'roll_kain';
    const keepAccessory = next === 'all' || next === 'aksesoris';
    patchFilter({
      category: next,
      ...(keepFabric ? {} : { fabricTypeId: 'all' }),
      ...(keepAccessory ? {} : { accessoryCategory: 'all' as const }),
    });
  };

  const buildEmptyActions = (): Array<{ label: string; onClick: () => void }> => {
    if (filteredItems.length > 0 || category !== 'all' || stockStatus !== 'habis' || query.trim()) return [];
    const whScope = multiWh ? warehouseId : 'all';
    const rolls = filterWarehouseDirectoryItems(allItems, { category: 'roll_kain', stockStatus: 'habis', query: '', warehouseId: whScope }).length;
    const goods = filterWarehouseDirectoryItems(allItems, { category: 'barang_jadi', stockStatus: 'habis', query: '', warehouseId: whScope }).length;
    return [
      ...(rolls > 0 ? [{ label: `Lihat ${rolls} Roll Kain Habis`, onClick: () => handleSelectCategory('roll_kain') }] : []),
      ...(goods > 0 ? [{ label: `Lihat ${goods} Barang Jadi Terkirim`, onClick: () => handleSelectCategory('barang_jadi') }] : []),
    ];
  };

  const handleSelectWarehouse = (nextWhId: string) => {
    setWarehouseId(nextWhId);
    setVisibleLimit(DIRECTORY_PAGE_STEP);
  };

  const handleScanCommit = (codes: string[]) => {
    setScanOpen(false);
    if (codes[0]) trace.scanQr(codes[0]);
  };

  const thermalModal = (
    <ThermalLabelModal
      open={trace.printItems !== null}
      items={trace.printItems ?? []}
      companyName={trace.companyName}
      onClose={trace.closePrint}
    />
  );

  return (
    <section
      ref={sectionRef}
      id="warehouse-inventory-directory"
      data-testid="warehouse-inventory-directory"
      aria-label="Direktori dan Pelacakan Persediaan"
      className="alora-tactile-surface alora-sticky-jump-anchor overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs"
    >
      <div className="flex flex-col gap-3 border-b border-alora-border bg-alora-linen px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-alora-navy text-alora-gold-light">
              <Warehouse className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="alora-type-subheading">Direktori &amp; Pelacakan Persediaan</h2>
          </div>
          <p className="alora-type-caption mt-1">
            Pantau stok fisik, lokasi rak aktual, supplier, dan umur stok di seluruh pabrik.
          </p>
        </div>
        <button
          type="button"
          data-testid="directory-lens-low"
          aria-pressed={stockStatus === 'minimum'}
          onClick={() => patchFilter({ stockStatus: stockStatus === 'minimum' ? 'all' : 'minimum' })}
          className={`inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors sm:min-h-10 sm:w-auto ${
            stockStatus === 'minimum'
              ? 'border-alora-warning bg-alora-warning text-white'
              : 'border-alora-warning-border bg-alora-warning-soft text-alora-warning-ink hover:bg-alora-warning-badge'
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="tabular-nums">Stok Menipis ({categoryScopedLowStock})</span>
        </button>
      </div>

      <div className="space-y-3 border-b border-alora-border bg-white px-4 py-3 sm:px-5">
        {multiWh && activeWarehouses.length > 0 && (
          <HorizontalScrollSlider
            ariaLabel="Filter lokasi gudang"
            activeKey={warehouseId}
            fadeBg="white"
          >
            <div role="group" aria-label="Filter lokasi gudang" className="flex flex-nowrap items-center gap-1.5">
              {[
                ...(showAllWarehouseChip ? [{ id: 'all', name: 'Semua Gudang', count: chipCounts.warehouseScopedTotal }] : []),
                ...activeWarehouses.map((wh) => ({ id: wh.id, name: wh.name, count: chipCounts.warehouseCounts.get(wh.id) ?? 0 })),
              ].map((wh) => {
                const active = warehouseId === wh.id;
                return (
                  <button
                    key={wh.id} type="button" data-testid={`directory-wh-${wh.id}`} aria-pressed={active}
                    data-active={active ? 'true' : undefined}
                    onClick={() => handleSelectWarehouse(wh.id)}
                    className={`${WH_CHIP_BASE} ${
                      active ? 'border-alora-gold bg-alora-navy text-white' : 'border-alora-border bg-alora-linen text-alora-muted hover:border-alora-navy/50 hover:text-alora-navy'
                    }`}
                  >
                    <span>{wh.name}</span>
                    <span className={`rounded-full px-1.5 py-0.5 text-[0.6875rem] tabular-nums ${active ? 'bg-white/15 text-alora-gold-light' : 'bg-white text-alora-navy'}`}>
                      {wh.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </HorizontalScrollSlider>
        )}

        <WarehouseDirectoryToolbar
          categoryTabs={categoryTabs}
          category={category}
          onSelectCategory={handleSelectCategory}
          query={query}
          onQueryChange={(next) => patchFilter({ query: next })}
          onScanQr={() => setScanOpen(true)}
          filterOpen={filterOpen}
          onToggleFilter={() => setFilterOpen((prev) => !prev)}
          activeFilterCount={activeFilterCount}
          countLabel={countLabel}
          viewStyle={viewStyle}
          onViewStyleChange={setViewStyle}
        />

        {trace.qrNotice ? (
          <div
            role="status"
            data-testid="directory-qr-notice"
            className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
              trace.qrNotice.ok
                ? 'border-alora-success-border bg-alora-success-soft text-alora-success-ink'
                : 'border-alora-warning-border bg-alora-warning-soft text-alora-warning-ink'
            }`}
          >
            <span className="min-w-0 break-words">{trace.qrNotice.text}</span>
            <button
              type="button"
              aria-label="Tutup pemberitahuan QR"
              onClick={trace.dismissQrNotice}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg sm:min-h-10 sm:min-w-10"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <WarehouseDirectoryActiveChips
          chips={activeChips}
          onRemove={(chip) => patchFilter(chip.patch)}
          onReset={handleResetFilters}
        />

        <WarehouseDirectoryFilterPanel
          open={filterOpen}
          category={category}
          filter={filter}
          options={filterOptions}
          activeCount={activeFilterCount}
          resultCount={filteredItems.length}
          onChange={patchFilter}
          onReset={handleResetFilters}
          onClose={() => setFilterOpen(false)}
        />
      </div>

      <WarehouseDirectoryViews
        items={visibleItems}
        viewStyle={viewStyle}
        allowedTabs={allowedTabs}
        onNavigateTab={onNavigateTab}
        onPreviewItem={trace.openItem}
        emptyActions={buildEmptyActions()}
      />

      <ListLoadMoreBar
        shownCount={visibleItems.length}
        totalCount={filteredItems.length}
        step={DIRECTORY_PAGE_STEP}
        unitLabel="Item"
        onLoadMore={() => setVisibleLimit((prev) => prev + DIRECTORY_PAGE_STEP)}
      />

      {scanOpen ? (
        <ScannerModal
          open
          mode="single"
          deferSingleSuccessTone
          title="Scan QR Persediaan"
          subtitle="Pindai stiker QR roll kain, barang jadi, atau aksesoris untuk membuka detailnya"
          onCommitBatch={handleScanCommit}
          onClose={() => setScanOpen(false)}
        />
      ) : null}

      <TraceInspectorDrawer
        detail={trace.detail}
        backLabel={trace.backLabel}
        allowedTabs={allowedTabs}
        canPrintLabels={trace.canPrintLabels}
        onDrill={trace.drill}
        onBack={trace.canGoBack ? trace.back : undefined}
        onClose={trace.close}
        onNavigateTab={onNavigateTab}
        onPrintQr={trace.printQr}
      />

      {typeof document !== 'undefined' ? createPortal(thermalModal, document.body) : thermalModal}
    </section>
  );
};
