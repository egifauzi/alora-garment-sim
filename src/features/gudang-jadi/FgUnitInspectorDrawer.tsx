import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import {
  AloraSelect,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  OverflowMarqueePlaceholder,
  OverflowMarqueeText,
  StatusBadge,
  usePlaceholderOverflow,
} from '../../components/shared';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import type {
  FgTrackingMode,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  GarmentGrade,
} from '../../types';
import { formatGarmentSizeDisplay } from '../../utils/sizeBreakdownFormatters';
import { FG_UNIT_STATUS_META } from './fgUiHelpers';

export const FG_UNIT_DRAWER_PAGE_STEP = 60;

export function filterFgDrawerUnits(
  units: readonly FinishedGoodsUnit[],
  query: string,
): FinishedGoodsUnit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...units];
  return units.filter((u) => {
    const statusLabel = FG_UNIT_STATUS_META[u.status].label;
    const haystack = `${u.unitQr} ukuran ${u.sizeLabel} ${formatGarmentSizeDisplay(u.sizeLabel)} ${u.status} ${statusLabel}`.toLowerCase();
    return haystack.includes(q);
  });
}

interface FgStockFilterBarProps {
  search: string;
  onChangeSearch: (v: string) => void;
  gradeFilter: GarmentGrade | 'ALL';
  onChangeGradeFilter: (v: GarmentGrade | 'ALL') => void;
  modeFilter: FgTrackingMode | 'ALL';
  onChangeModeFilter: (v: FgTrackingMode | 'ALL') => void;
  canWrite: boolean;
  rackInput: string;
  onChangeRackInput: (v: string) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  shownCount?: number;
  totalCount?: number;
}

export const FgStockFilterBar: React.FC<FgStockFilterBarProps> = ({
  search,
  onChangeSearch,
  gradeFilter,
  onChangeGradeFilter,
  modeFilter,
  onChangeModeFilter,
  canWrite,
  rackInput,
  onChangeRackInput,
  searchInputRef,
  shownCount,
  totalCount,
}) => {
  const searchInputId = useId();
  const [searchFocused, setSearchFocused] = useState(false);
  const FG_SEARCH_PLACEHOLDER = 'Cari Batch QR, SPK, model...';
  const searchMarquee = usePlaceholderOverflow(FG_SEARCH_PLACEHOLDER, search, searchFocused);
  const countLabel =
    totalCount !== undefined
      ? shownCount !== undefined && (search.trim().length > 0 || shownCount !== totalCount)
        ? `${shownCount} / ${totalCount} Batch`
        : `${totalCount} Batch`
      : null;

  return (
    <div className="flex flex-col gap-3 border-b border-alora-border bg-alora-linen p-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center">
        <div className="relative">
          <label htmlFor={searchInputId} className="sr-only">
            Cari batch QR, SPK, atau model
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#334155]"
            aria-hidden="true"
          />
          <input
            id={searchInputId}
            name="fgStockSearch"
            ref={searchInputRef}
            type="search"
            value={search}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder={FG_SEARCH_PLACEHOLDER}
            title={searchMarquee.isOverflowing && search.length === 0 ? FG_SEARCH_PLACEHOLDER : undefined}
            aria-label="Cari batch QR, SPK, atau model"
            autoComplete="off"
            className={`min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white py-2 pr-11 pl-9 text-xs text-[#14171A] placeholder:text-alora-passive focus:border-alora-navy focus:outline-none lg:w-60 [&::-webkit-search-cancel-button]:hidden ${searchMarquee.inputMarqueeClass}`.trim()}
          />
          <OverflowMarqueePlaceholder
            text={FG_SEARCH_PLACEHOLDER}
            state={searchMarquee}
            leftInsetClass="left-9"
            rightInsetClass="right-11"
          />
          {search.length > 0 ? (
            <button
              type="button"
              aria-label="Bersihkan pencarian"
              onClick={() => onChangeSearch('')}
              className="absolute top-1/2 right-0 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-alora-passive transition-colors hover:bg-alora-stone hover:text-[#14171A]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <AloraSelect
          value={gradeFilter}
          onChange={(e) => onChangeGradeFilter(e.target.value as GarmentGrade | 'ALL')}
          aria-label="Filter grade barang jadi"
          className="min-w-0 font-medium"
        >
          <option value="ALL">Semua Grade (A &amp; B)</option>
          <option value="A">Grade A (Utama)</option>
          <option value="B">Grade B (Obral)</option>
        </AloraSelect>

        <AloraSelect
          value={modeFilter}
          onChange={(e) => onChangeModeFilter(e.target.value as FgTrackingMode | 'ALL')}
          aria-label="Filter metode pelacakan"
          className="min-w-0 font-medium"
        >
          <option value="ALL">Per Batch &amp; Per Pcs</option>
          <option value="batch">Pelacakan Per-Batch (Karung)</option>
          <option value="per_pcs">Pelacakan Per-Pcs (Polybag)</option>
        </AloraSelect>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
        {canWrite ? (
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="fg-rack-input" className="font-semibold text-[#334155]">
              Rak Simpan:
            </label>
            <input
              id="fg-rack-input"
              name="fgRackLocation"
              type="text"
              autoComplete="off"
              value={rackInput}
              placeholder="BP-FG-A1"
              onChange={(e) => onChangeRackInput(e.target.value.toUpperCase())}
              className="min-h-11 sm:min-h-10 w-28 rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs uppercase text-[#14171A] placeholder:text-alora-passive"
            />
          </div>
        ) : null}
        {countLabel !== null ? (
          <StatusBadge label={countLabel} tone="neutral" size="sm" />
        ) : null}
      </div>
    </div>
  );
};

interface FgUnitInspectorDrawerProps {
  batch: FinishedGoodsBatch | null;
  units: FinishedGoodsUnit[];
  modelPhotoUrl?: string;
  modelName?: string;
  modelCode?: string;
  motifPhotoUrl?: string;
  motifName?: string;
  revealSeq?: number;
  onClose: () => void;
}

export const FgUnitInspectorDrawer: React.FC<FgUnitInspectorDrawerProps> = ({
  batch,
  units,
  modelPhotoUrl,
  modelName,
  modelCode,
  motifPhotoUrl,
  motifName,
  revealSeq = 0,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(FG_UNIT_DRAWER_PAGE_STEP);
  const [prevBatchId, setPrevBatchId] = useState<string | null>(batch?.id ?? null);
  const [autoDesktopSeq, setAutoDesktopSeq] = useState(0);
  const drawerCardRef = useRef<HTMLDivElement | null>(null);
  const lastScrolledBatchRef = useRef<string | null>(batch?.id ?? null);

  if ((batch?.id ?? null) !== prevBatchId) {
    setPrevBatchId(batch?.id ?? null);
    setQuery('');
    setVisibleLimit(FG_UNIT_DRAWER_PAGE_STEP);
  }

  useEffect(() => {
    const nextId = batch?.id ?? null;
    if (nextId && nextId !== lastScrolledBatchRef.current && revealSeq === 0) {
      setAutoDesktopSeq((seq) => seq + 1);
    }
    lastScrolledBatchRef.current = nextId;
  }, [batch?.id, revealSeq]);

  const isStaticDesktop =
    typeof window !== 'undefined' &&
    (typeof window.matchMedia !== 'function'
      ? (window.innerWidth ?? 640) >= 640
      : window.matchMedia('(min-width: 640px)').matches);

  useFormRevealAndFocus({
    targetRef: drawerCardRef,
    revealSeq: isStaticDesktop ? revealSeq + autoDesktopSeq : 0,
    focusFirstField: false,
  });

  useModalDialogA11y({
    open: Boolean(batch) && !isStaticDesktop,
    containerRef: drawerCardRef,
    onClose,
  });

  useEffect(() => {
    if (!batch || !isStaticDesktop || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (e.defaultPrevented || (typeof document !== 'undefined' && document.querySelector('[role="dialog"]'))) return;
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [batch, isStaticDesktop, onClose]);

  const filteredUnits = useMemo(
    () => filterFgDrawerUnits(units, query),
    [units, query],
  );
  const visibleUnits = useMemo(
    () => filteredUnits.slice(0, visibleLimit),
    [filteredUnits, visibleLimit],
  );

  if (!batch) return null;

  return (
    <div
      role={!isStaticDesktop ? 'dialog' : undefined}
      aria-modal={!isStaticDesktop ? true : undefined}
      aria-label={!isStaticDesktop ? 'Rincian Polybag Satuan' : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end p-0 sm:static sm:z-auto sm:block sm:bg-transparent sm:backdrop-blur-none"
    >
      <div
        ref={drawerCardRef}
        tabIndex={-1}
        className="alora-modal-enter scroll-mt-28 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-alora-border-strong bg-white p-4 shadow-xl focus:outline-none sm:max-h-none sm:rounded-2xl sm:p-5 sm:shadow-2xs"
      >
        <div className="mb-3 flex shrink-0 items-center justify-between gap-2 border-b border-alora-border pb-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <EntityThumbnail
              src={modelPhotoUrl}
              fallbackSrc={motifPhotoUrl}
              alt={modelName ?? batch.batchQr}
              secondarySrc={motifPhotoUrl}
              secondaryAlt={motifName}
              fallbackCode={modelCode ?? batch.batchQr}
              size="sm"
            />
            <div className="min-w-0">
              <div className="alora-type-subheading">
                Daftar Polybag Satuan —{' '}
                <span className="font-mono text-alora-navy">{batch.batchQr}</span> (
                {units.length} Pcs)
              </div>
              {modelName || motifName ? (
                <OverflowMarqueeText text={[modelName, motifName].filter(Boolean).join(' • ')} className="alora-type-caption" />
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1 rounded-xl border border-alora-border bg-alora-linen px-3 py-1.5 text-xs font-semibold text-[#334155] hover:bg-white"
          >
            <X className="h-4 w-4" />
            <span>Tutup</span>
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-alora-border bg-white">
          <ListSearchBar
            compact
            value={query}
            onChange={(next) => {
              setQuery(next);
              setVisibleLimit(FG_UNIT_DRAWER_PAGE_STEP);
            }}
            placeholder="Cari kode QR polybag (ALORA-FG-...), ukuran, atau status..."
            ariaLabel="Cari unit polybag satuan"
            shownCount={filteredUnits.length}
            totalCount={units.length}
            unitLabel="unit"
          />

          <div className="min-h-0 max-h-[60vh] flex-1 overflow-y-auto p-3.5">
            {visibleUnits.length === 0 ? (
              <div className="py-5 text-center text-xs text-alora-muted">
                Tidak ada polybag satuan yang cocok dengan pencarian.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5">
                {visibleUnits.map((unit) => {
                  const uMeta = FG_UNIT_STATUS_META[unit.status];
                  return (
                    <div
                      key={unit.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <EntityThumbnail
                          src={(motifPhotoUrl || undefined) ?? modelPhotoUrl}
                          alt={motifName ?? modelName ?? unit.unitQr}
                          fallbackCode={modelCode ?? unit.sizeLabel}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <OverflowMarqueeText text={unit.unitQr} className="font-mono font-bold text-[#14171A]" />
                          <div className="text-xs text-[#334155]">
                            Ukuran {formatGarmentSizeDisplay(unit.sizeLabel)}
                          </div>
                        </div>
                      </div>
                      <StatusBadge label={uMeta.label} tone={uMeta.tone} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <ListLoadMoreBar
            compact
            shownCount={visibleUnits.length}
            totalCount={filteredUnits.length}
            step={FG_UNIT_DRAWER_PAGE_STEP}
            unitLabel="unit"
            hintText="ketik untuk menyaring"
            onLoadMore={() =>
              setVisibleLimit((prev) => prev + FG_UNIT_DRAWER_PAGE_STEP)
            }
          />
        </div>
      </div>
    </div>
  );
};
