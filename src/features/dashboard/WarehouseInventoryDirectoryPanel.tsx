import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, LayoutGrid, List, Warehouse } from 'lucide-react';
import { ListLoadMoreBar, ListSearchBar, StatusBadge, SwatchPreviewModal } from '../../components/shared';
import {
  canActorAccessWarehouse,
  filterWarehousesForActor,
  isWarehouseUnrestrictedActor,
  resolveActorAllowedWarehouseIds,
  resolveActorScopedDefaultWarehouseId,
} from '../../domain/warehouseAccessGuards';
import {
  buildWarehouseDirectoryItems, filterWarehouseDirectoryItems,
  type DirectoryCategory, type DirectoryStockStatus, type WarehouseDirectoryItem,
} from '../../domain/warehouseDirectoryEngine';
import { useAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type NavIntent, type NavTabId } from '../../types';
import { WarehouseDirectoryViews } from './WarehouseDirectoryViews';

const DIRECTORY_PAGE_STEP = 25;

export interface WarehouseDirectoryJumpRequest {
  seq: number;
  category: DirectoryCategory;
  stockStatus: DirectoryStockStatus;
}

export interface WarehouseInventoryDirectoryPanelProps {
  allowedTabs: readonly NavTabId[];
  scopedLowStockIds?: ReadonlySet<string>;
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
  jumpRequest?: WarehouseDirectoryJumpRequest | null;
  sectionRef?: React.RefObject<HTMLElement | null>;
}

export const WarehouseInventoryDirectoryPanel: React.FC<WarehouseInventoryDirectoryPanelProps> = ({
  allowedTabs,
  scopedLowStockIds,
  onNavigateTab,
  jumpRequest,
  sectionRef,
}) => {
  const {
    fabricTypes, fabricMotifs, fabricRolls, remnantPermakStocks, fgBatches,
    fgUnits, inventoryItems, models, spks, spkMotifs, warehouses, companySettings, currentUser,
  } = useAloraStore();
  const multiWh = isMultiWarehouseEnabled(companySettings);

  const resolveScopedInitialWarehouse = useCallback((): string => {
    if (!currentUser) return 'all';
    const resolved = resolveActorScopedDefaultWarehouseId(currentUser, warehouses, {
      allowAllWhenUnset: true,
    });
    return resolved.toUpperCase() === 'ALL' ? 'all' : resolved;
  }, [currentUser, warehouses]);

  const [category, setCategory] = useState<DirectoryCategory>('all');
  const [stockStatus, setStockStatus] = useState<DirectoryStockStatus>('all');
  const [warehouseId, setWarehouseId] = useState<string>(() => resolveScopedInitialWarehouse());
  const [query, setQuery] = useState('');
  const [viewStyle, setViewStyle] = useState<'list' | 'grid'>('list');
  const [visibleLimit, setVisibleLimit] = useState(DIRECTORY_PAGE_STEP);
  const [previewItem, setPreviewItem] = useState<WarehouseDirectoryItem | null>(null);
  const lastJumpSeqRef = useRef(0);
  const assignedWhKey = (currentUser?.assignedWarehouseIds ?? []).join(',');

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
    setQuery('');
    setCategory(jumpRequest.category);
    setStockStatus(jumpRequest.stockStatus);
    setWarehouseId((prev) => {
      if (!currentUser || isWarehouseUnrestrictedActor(currentUser)) return 'all';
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

  const rawDirectoryItems = useMemo(
    () =>
      buildWarehouseDirectoryItems({
        fabricTypes, fabricMotifs, fabricRolls, remnantPermakStocks, fgBatches,
        fgUnits, inventoryItems, models, spks, spkMotifs, warehouses: multiWh ? warehouses : undefined,
      }),
    [
      fabricTypes, fabricMotifs, fabricRolls, remnantPermakStocks, fgBatches,
      fgUnits, inventoryItems, models, spks, spkMotifs, warehouses, multiWh,
    ],
  );

  const allItems = useMemo(() => {
    if (!multiWh || allowedIds === null) return rawDirectoryItems;
    const allowedSet = new Set(allowedIds);
    return rawDirectoryItems.filter((item) => item.warehouseIds.some((id) => allowedSet.has(id)));
  }, [rawDirectoryItems, allowedIds, multiWh]);

  const isScopedLowStock = useMemo(() => {
    const canAlertKain = allowedTabs.includes('gudang_kain');
    const canAlertAcc = allowedTabs.includes('aksesoris_sparepart');
    return (item: WarehouseDirectoryItem): boolean => {
      if (!item.isLowStock) return false;
      if (scopedLowStockIds) {
        return scopedLowStockIds.has(item.id) || scopedLowStockIds.has(item.code);
      }
      if (item.category === 'kain') return canAlertKain;
      if (item.category === 'aksesoris') return canAlertAcc;
      return false;
    };
  }, [allowedTabs, scopedLowStockIds]);

  const counts = useMemo(() => {
    let kain = 0;
    let barangJadi = 0;
    let aksesoris = 0;
    let model = 0;
    let lowStock = 0;
    let safeStock = 0;
    for (const item of allItems) {
      if (item.category === 'kain') kain += 1;
      else if (item.category === 'barang_jadi') barangJadi += 1;
      else if (item.category === 'aksesoris') aksesoris += 1;
      else model += 1;
      if (isScopedLowStock(item)) lowStock += 1;
      if (!item.isLowStock) safeStock += 1;
    }
    return { kain, barangJadi, aksesoris, model, lowStock, safeStock };
  }, [allItems, isScopedLowStock]);

  const warehouseCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of allItems) {
      for (const whId of item.warehouseIds) {
        map.set(whId, (map.get(whId) ?? 0) + 1);
      }
    }
    return map;
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const base = filterWarehouseDirectoryItems(allItems, {
      category,
      stockStatus: stockStatus === 'minimum' ? 'all' : stockStatus,
      query,
      warehouseId: multiWh ? warehouseId : 'all',
    });
    return stockStatus === 'minimum' ? base.filter(isScopedLowStock) : base;
  }, [allItems, category, stockStatus, query, warehouseId, multiWh, isScopedLowStock]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleLimit),
    [filteredItems, visibleLimit],
  );

  const categoryTabs: Array<{ id: DirectoryCategory; label: string; count: number }> = [
    { id: 'all', label: 'Semua', count: allItems.length },
    { id: 'kain', label: 'Kain & Motif', count: counts.kain },
    { id: 'barang_jadi', label: 'Barang Jadi', count: counts.barangJadi },
    { id: 'aksesoris', label: 'Aksesoris & Part', count: counts.aksesoris },
    { id: 'model', label: 'Model', count: counts.model },
  ];

  const statusTabs: Array<{ id: DirectoryStockStatus; label: string; count: number }> = [
    { id: 'all', label: 'Semua status', count: allItems.length },
    { id: 'aman', label: 'Persediaan aman', count: counts.safeStock },
    { id: 'minimum', label: 'Stok minimum', count: counts.lowStock },
  ];

  const handleSelectStockStatus = (next: DirectoryStockStatus) => {
    setStockStatus(next);
    setVisibleLimit(DIRECTORY_PAGE_STEP);
  };

  const handleSelectCategory = (next: DirectoryCategory) => {
    setCategory(next);
    setVisibleLimit(DIRECTORY_PAGE_STEP);
  };

  const handleSelectWarehouse = (nextWhId: string) => {
    setWarehouseId(nextWhId);
    setVisibleLimit(DIRECTORY_PAGE_STEP);
  };

  return (
    <section
      ref={sectionRef}
      id="warehouse-inventory-directory"
      data-testid="warehouse-inventory-directory"
      aria-label="Direktori dan Lokasi Persediaan Gudang"
      className="alora-tactile-surface alora-sticky-jump-anchor overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs"
    >
      <div className="flex flex-col gap-3 border-b border-alora-border bg-alora-linen px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-alora-navy text-alora-gold-light">
              <Warehouse className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="alora-type-subheading">Direktori &amp; Lokasi Persediaan Gudang</h2>
          </div>
          <p className="alora-type-caption mt-1">
            Seluruh stok fisik kain, motif, barang jadi, aksesoris, model, beserta lokasi rak penyimpanannya.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
          <button
            type="button" data-testid="directory-lens-all" aria-pressed={stockStatus !== 'minimum'}
            onClick={() => handleSelectStockStatus('all')}
            className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 py-1.5 text-[0.6875rem] font-semibold transition-colors sm:px-3 sm:text-xs ${
              stockStatus === 'all' ? 'border-alora-navy bg-alora-navy text-white' : 'border-alora-border-strong bg-white text-alora-navy hover:bg-alora-stone'
            }`}
          >
            <span>Semua Persediaan</span>
            <span className={`rounded-full px-1.5 py-0.5 text-[0.6875rem] font-bold tabular-nums ${stockStatus === 'all' ? 'bg-white/20 text-alora-gold-light' : 'bg-alora-linen text-alora-navy'}`}>
              {allItems.length}
            </span>
          </button>

          <button
            type="button" data-testid="directory-lens-low" aria-pressed={stockStatus === 'minimum'}
            onClick={() => handleSelectStockStatus(stockStatus === 'minimum' ? 'all' : 'minimum')}
            className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 py-1.5 text-[0.6875rem] font-semibold transition-colors sm:px-3 sm:text-xs ${
              stockStatus === 'minimum' ? 'border-alora-warning bg-alora-warning text-white' : 'border-alora-warning-border bg-alora-warning-soft text-alora-warning-ink hover:bg-alora-warning-badge'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Stok Menipis</span>
            <span className={`rounded-full px-1.5 py-0.5 text-[0.6875rem] font-bold tabular-nums ${stockStatus === 'minimum' ? 'bg-white/20 text-white' : 'bg-white/80 text-alora-warning-ink'}`}>
              {counts.lowStock}
            </span>
          </button>
        </div>
      </div>

      <div className="space-y-3 border-b border-alora-border bg-white px-4 py-3 sm:px-5">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div role="group" aria-label="Kategori persediaan gudang" className="flex flex-wrap items-center gap-1.5">
              {categoryTabs.map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id} type="button" data-testid={`directory-cat-${tab.id}`} aria-pressed={active}
                    onClick={() => handleSelectCategory(tab.id)}
                    className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      active ? 'border-alora-navy bg-alora-navy text-white' : 'border-alora-border bg-alora-linen text-[#334155] hover:border-alora-navy/50 hover:text-alora-navy'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className={`rounded-full px-1.5 py-0.5 text-[0.6875rem] tabular-nums ${active ? 'bg-white/15 text-alora-gold-light' : 'bg-white text-[#334155]'}`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div role="group" aria-label="Filter status stok persediaan" className="flex flex-wrap items-center gap-1.5">
            {statusTabs.map((st) => {
              const active = stockStatus === st.id;
              return (
                <button
                  key={st.id} type="button" data-testid={`directory-status-${st.id}`} aria-pressed={active}
                  onClick={() => handleSelectStockStatus(st.id)}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? st.id === 'minimum'
                        ? 'border-alora-warning bg-alora-warning-soft text-alora-warning-ink ring-1 ring-alora-warning'
                        : 'border-alora-navy bg-alora-gold-muted text-alora-navy ring-1 ring-alora-navy/40'
                      : 'border-alora-border bg-white text-[#334155] hover:bg-alora-linen'
                  }`}
                >
                  <span>{st.label}</span>
                  <span className="text-[0.6875rem] font-bold tabular-nums opacity-80">({st.count})</span>
                </button>
              );
            })}
          </div>
        </div>

        {multiWh && activeWarehouses.length > 0 && (
          <div role="group" aria-label="Filter lokasi gudang" className="flex flex-wrap items-center gap-1.5">
            {[
              ...(showAllWarehouseChip ? [{ id: 'all', name: 'Semua Gudang', count: allItems.length }] : []),
              ...activeWarehouses.map((wh) => ({ id: wh.id, name: wh.name, count: warehouseCounts.get(wh.id) ?? 0 })),
            ].map((wh) => {
              const active = warehouseId === wh.id;
              return (
                <button
                  key={wh.id} type="button" data-testid={`directory-wh-${wh.id}`} aria-pressed={active}
                  onClick={() => handleSelectWarehouse(wh.id)}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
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
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <ListSearchBar
            unframed value={query}
            onChange={(next) => { setQuery(next); setVisibleLimit(DIRECTORY_PAGE_STEP); }}
            placeholder="Cari nama barang, motif, model, kode, atau lokasi rak..."
            ariaLabel="Cari persediaan dan lokasi rak gudang"
            className="w-full sm:max-w-md"
          />

          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <StatusBadge label={`${filteredItems.length} / ${allItems.length} Item`} tone="neutral" size="sm" />
            <div role="group" aria-label="Tampilan direktori gudang" className="inline-flex rounded-xl border border-alora-border-strong bg-white p-0.5">
              <button
                type="button" data-testid="directory-view-list" aria-pressed={viewStyle === 'list'}
                onClick={() => setViewStyle('list')}
                className={`inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold ${viewStyle === 'list' ? 'bg-alora-navy text-white' : 'text-[#334155] hover:bg-alora-linen'}`}
              >
                <List className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Daftar</span>
              </button>
              <button
                type="button" data-testid="directory-view-grid" aria-pressed={viewStyle === 'grid'}
                onClick={() => setViewStyle('grid')}
                className={`inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold ${viewStyle === 'grid' ? 'bg-alora-navy text-white' : 'text-[#334155] hover:bg-alora-linen'}`}
              >
                <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Kartu</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <WarehouseDirectoryViews
        items={visibleItems}
        viewStyle={viewStyle}
        allowedTabs={allowedTabs}
        onNavigateTab={onNavigateTab}
        onPreviewItem={setPreviewItem}
      />

      <ListLoadMoreBar
        shownCount={visibleItems.length}
        totalCount={filteredItems.length}
        step={DIRECTORY_PAGE_STEP}
        unitLabel="Item"
        onLoadMore={() => setVisibleLimit((prev) => prev + DIRECTORY_PAGE_STEP)}
      />

      <SwatchPreviewModal
        open={Boolean(previewItem)}
        entityKind={previewItem?.previewKind}
        title={previewItem?.name ?? ''}
        subtitle={previewItem ? `${previewItem.categoryLabel} • ${previewItem.subtitle}` : undefined}
        primaryImageSrc={previewItem?.photoUrl}
        primaryCode={previewItem?.code}
        colorHint={previewItem?.colorHint}
        facts={previewItem?.previewFacts}
        swatches={previewItem?.swatches}
        action={
          previewItem && allowedTabs.includes(previewItem.targetTab)
            ? {
                label: previewItem.actionLabel,
                onClick: () => onNavigateTab(previewItem.targetTab, previewItem.targetIntent),
              }
            : undefined
        }
        onClose={() => setPreviewItem(null)}
      />
    </section>
  );
};
