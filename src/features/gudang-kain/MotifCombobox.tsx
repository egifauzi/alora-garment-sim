import React, { useCallback, useEffect, useId, useMemo, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Plus, X, ZoomIn } from 'lucide-react';
import {
  EntityThumbnail,
  ListLoadMoreBar,
  OverflowMarqueePlaceholder, OverflowMarqueeText,
  SelectOptionThumb,
  StatusBadge,
  SwatchPreviewModal,
  usePlaceholderOverflow,
} from '../../components/shared';
import type { FabricMotif, FabricRoll, FabricType } from '../../types';
import {
  MOTIF_COMBOBOX_PAGE_STEP,
  type MotifComboboxItem,
  type MotifPopoverPos,
  buildMotifComboboxGroups,
  computeMotifPopoverPos,
  findMatchedMotifItem,
  reduceMotifComboboxState,
  sliceMotifComboboxGroups,
} from './motifComboboxHelper';

export interface MotifComboboxProps {
  id?: string;
  name?: string;
  fabricTypes: FabricType[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  selectedFabricTypeId: string;
  value: string;
  colorVariant: string;
  isContinuingActive?: boolean;
  defaultOpen?: boolean;
  onChangeValue: (motifName: string) => void;
  onSelectExisting: (item: MotifComboboxItem) => void;
}

export const MotifCombobox: React.FC<MotifComboboxProps> = ({
  id, name,
  fabricTypes, fabricMotifs, fabricRolls, selectedFabricTypeId,
  value, colorVariant, isContinuingActive = false, defaultOpen = false,
  onChangeValue, onSelectExisting,
}) => {
  const autoInputId = useId();
  const resolvedId = id ?? autoInputId;
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(defaultOpen);
  const [focused, setFocused] = useState(false);
  const [previewItem, setPreviewItem] = useState<MotifComboboxItem | null>(null);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const placeholderText = 'Pilih motif terdaftar atau ketik motif baru...';
  const marquee = usePlaceholderOverflow(placeholderText, value, focused);
  const [pos, setPos] = useState<MotifPopoverPos>({ top: 0, left: 0, width: 320, maxHeight: 280 });
  const [state, dispatch] = useReducer(reduceMotifComboboxState, {
    visibleLimit: MOTIF_COMBOBOX_PAGE_STEP,
  });
  const [prevValue, setPrevValue] = useState(value);

  if (prevValue !== value) {
    setPrevValue(value);
    dispatch({ type: 'query' });
  }

  const { groups, flatItems, exactMatch } = useMemo(
    () => buildMotifComboboxGroups({ fabricTypes, fabricMotifs, fabricRolls, selectedFabricTypeId, query: value, colorVariant }),
    [fabricTypes, fabricMotifs, fabricRolls, selectedFabricTypeId, value, colorVariant],
  );
  const { visibleGroups, visibleFlatItems, shownCount, totalCount, hasMore } = useMemo(
    () => sliceMotifComboboxGroups(groups, state.visibleLimit),
    [groups, state.visibleLimit],
  );
  const selectedType = useMemo(
    () => fabricTypes.find((ft) => ft.id === selectedFabricTypeId),
    [fabricTypes, selectedFabricTypeId],
  );
  const matchedItem = useMemo(
    () => findMatchedMotifItem({ flatItems, exactMatch, value, colorVariant, selectedFabricTypeId }),
    [flatItems, exactMatch, value, colorVariant, selectedFabricTypeId],
  );

  const showCreateOption = value.trim().length > 0 && !exactMatch;
  const totalNavigable = visibleFlatItems.length + (showCreateOption ? 1 : 0);

  const closeMenu = useCallback(() => {
    setOpen(false);
    dispatch({ type: 'close' });
  }, []);

  const computePos = useCallback(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;
    setPos(computeMotifPopoverPos(el, hasMore));
  }, [hasMore]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    computePos();
    const onOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-testid="swatch-preview-modal"]')) return;
      if (target && !containerRef.current?.contains(target) && !menuRef.current?.contains(target)) closeMenu();
    };
    const onScrollOrResize = (e: Event) => {
      if (e.type === 'scroll' && e.target instanceof Node && menuRef.current?.contains(e.target)) return;
      computePos();
    };
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    document.addEventListener('mousedown', onOutside);
    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
      document.removeEventListener('mousedown', onOutside);
    };
  }, [open, computePos, closeMenu]);

  useEffect(() => {
    if (highlightedIdx >= totalNavigable) setHighlightedIdx(Math.max(0, totalNavigable - 1));
  }, [highlightedIdx, totalNavigable]);

  const handleChooseItem = (item: MotifComboboxItem) => {
    onSelectExisting(item);
    closeMenu();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) { setOpen(true); setHighlightedIdx(0); }
      else if (totalNavigable > 0) setHighlightedIdx((prev) => (prev + 1) % totalNavigable);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { setOpen(true); setHighlightedIdx(Math.max(0, totalNavigable - 1)); }
      else if (totalNavigable > 0) setHighlightedIdx((prev) => (prev - 1 + totalNavigable) % totalNavigable);
    } else if (e.key === 'Enter' && open && totalNavigable > 0) {
      e.preventDefault();
      if (highlightedIdx < visibleFlatItems.length) handleChooseItem(visibleFlatItems[highlightedIdx]);
      else if (showCreateOption) { onChangeValue(value.trim()); closeMenu(); }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      closeMenu();
    }
  };

  const activeDescendantId =
    open && totalNavigable > 0
      ? highlightedIdx < visibleFlatItems.length
        ? `${listboxId}-opt-${visibleFlatItems[highlightedIdx].id}`
        : `${listboxId}-opt-create`
      : undefined;

  useEffect(() => {
    if (!open || !activeDescendantId || typeof document === 'undefined') return;
    const el = document.getElementById(activeDescendantId);
    if (el && menuRef.current?.contains(el)) el.scrollIntoView?.({ block: 'nearest' });
  }, [open, activeDescendantId]);

  let runningIndex = -1;

  const popoverNode = (
    <div
      ref={menuRef}
      style={{ top: `${pos.top}px`, left: `${pos.left}px`, width: `${pos.width}px`, maxHeight: `${pos.maxHeight}px` }}
      className="no-print alora-select-popover fixed z-[70] flex flex-col overflow-hidden rounded-xl border border-alora-border-strong bg-white shadow-[0_14px_34px_rgba(11,29,58,0.14)]"
    >
      <div id={listboxId} role="listbox" aria-label="Daftar Motif Kain Terdaftar" className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {visibleGroups.length === 0 ? (
          <div className="px-3 py-3 text-center text-xs text-alora-muted">Belum ada motif terdaftar yang cocok.</div>
        ) : (
          visibleGroups.map((group) => (
            <div key={group.fabricTypeId} role="group" aria-label={group.fabricTypeName} className="mb-1 last:mb-0">
              <div className="sticky top-0 z-10 flex items-center justify-between gap-2 rounded-lg bg-alora-linen px-2.5 py-1.5 text-xs font-semibold tracking-[0.01em] text-alora-navy">
                <OverflowMarqueeText text={`${group.fabricTypeCode} — ${group.fabricTypeName}`}><span className="font-mono">{group.fabricTypeCode}</span> — {group.fabricTypeName}</OverflowMarqueeText>
                <span className="shrink-0 font-semibold tabular-nums text-alora-passive">{group.totalGroupCount} motif</span>
              </div>
              <div className="mt-0.5 space-y-0.5">
                {group.items.map((item) => {
                  runningIndex += 1;
                  const currentIdx = runningIndex;
                  const isHi = currentIdx === highlightedIdx;
                  const isSelected = matchedItem?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center gap-1 rounded-lg transition-colors ${
                        isSelected ? 'bg-alora-navy text-white' : isHi ? 'bg-alora-stone text-[#14171A]' : 'text-[#14171A] hover:bg-alora-stone'
                      }`}
                    >
                      <button
                        id={`${listboxId}-opt-${item.id}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setHighlightedIdx(currentIdx)}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleChooseItem(item)}
                        className="flex min-h-11 sm:min-h-10 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <EntityThumbnail src={item.photoUrl} alt={item.motifName} fallbackCode={item.motifCode} size="sm" />
                          <div className="min-w-0">
                            <OverflowMarqueeText text={item.motifName} className="font-semibold" />
                            <OverflowMarqueeText text={`${item.colorVariant} • ${item.motifCode}`} className={`text-xs ${isSelected ? 'text-alora-gold-muted' : 'text-alora-muted'}`}>
                              {item.colorVariant} • <span className="font-mono">{item.motifCode}</span>
                            </OverflowMarqueeText>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {item.activeRollCount > 0 ? (
                            <StatusBadge label={`${item.activeRollCount} Roll`} tone={isSelected ? 'gold' : 'success'} size="sm" />
                          ) : (
                            <StatusBadge label="Stok 0" tone="neutral" size="sm" />
                          )}
                          {isSelected ? <Check className="h-3.5 w-3.5 text-alora-gold-light" /> : null}
                        </div>
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-label={`Pratinjau ${item.motifName}`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewItem(item);
                        }}
                        className={`mr-1.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                          isSelected
                            ? 'border-white/25 bg-white/10 text-alora-gold-light hover:bg-white/20'
                            : 'border-alora-border bg-white text-alora-navy hover:border-alora-navy'
                        }`}
                      >
                        <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}

        {showCreateOption ? (
          <div className="mt-1.5 border-t border-alora-border pt-1.5">
            <button
              id={`${listboxId}-opt-create`}
              type="button"
              role="option"
              aria-selected={false}
              onMouseEnter={() => setHighlightedIdx(visibleFlatItems.length)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { onChangeValue(value.trim()); closeMenu(); }}
              className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                highlightedIdx === visibleFlatItems.length ? 'bg-alora-stone text-alora-navy' : 'text-alora-navy hover:bg-alora-stone'
              }`}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <Plus className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" />
                <OverflowMarqueeText text={`Gunakan sebagai Motif Baru: “${value.trim()}”`} />
              </span>
              <StatusBadge label="Motif Baru" tone="navy" size="sm" />
            </button>
          </div>
        ) : null}
      </div>

      <ListLoadMoreBar
        compact
        shownCount={shownCount}
        totalCount={totalCount}
        step={MOTIF_COMBOBOX_PAGE_STEP}
        unitLabel="item"
        hintText="ketik untuk menyaring"
        onLoadMore={() => dispatch({ type: 'load_more' })}
        className="shrink-0"
      />
    </div>
  );

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        {matchedItem ? (
          <span className="pointer-events-none absolute top-1/2 left-2.5 flex -translate-y-1/2 items-center">
            <SelectOptionThumb
              size="sm"
              option={{
                label: matchedItem.motifName,
                thumbnailSrc: matchedItem.photoUrl,
                thumbnailAlt: matchedItem.motifName,
                thumbnailColorHint: matchedItem.colorVariant,
                thumbnailInitials: matchedItem.motifCode,
              }}
            />
          </span>
        ) : null}
        <input
          ref={inputRef}
          id={resolvedId}
          name={name ?? resolvedId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeDescendantId}
          aria-label="Nama Motif Kain"
          value={value}
          onFocus={() => { setFocused(true); setOpen(true); }}
          onBlur={() => setFocused(false)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            dispatch({ type: 'query' });
            onChangeValue(e.target.value);
            if (!open) setOpen(true);
            setHighlightedIdx(0);
          }}
          onKeyDown={handleKeyDown} placeholder={placeholderText}
          title={marquee.isOverflowing && value.length === 0 ? placeholderText : undefined}
          autoComplete="off"
          className={`min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white py-2 pr-14 ${
            matchedItem ? 'pl-10' : 'pl-3'
          } text-xs text-[#14171A] focus:border-alora-navy focus:outline-none ${
            isContinuingActive ? 'border-alora-success ring-1 ring-alora-success/25 focus:border-alora-success' : ''
          } ${marquee.inputMarqueeClass}`.trim()}
        />
        <OverflowMarqueePlaceholder
          text={placeholderText}
          state={marquee}
          leftInsetClass={matchedItem ? 'left-10' : 'left-3'}
          rightInsetClass="right-14"
        />
        <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5">
          {value.trim().length > 0 ? (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Bersihkan nama motif"
              onClick={() => { dispatch({ type: 'query' }); onChangeValue(''); setOpen(true); inputRef.current?.focus(); }}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-alora-passive hover:bg-alora-stone hover:text-[#14171A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            tabIndex={-1}
            aria-label={open ? 'Tutup daftar motif' : 'Buka daftar motif terdaftar'}
            onClick={() => { if (open) closeMenu(); else setOpen(true); inputRef.current?.focus(); }}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#334155] hover:bg-alora-stone"
          >
            <ChevronDown className="alora-chevron h-4 w-4" data-open={open} />
          </button>
        </div>
      </div>

      {value.trim().length > 0 && selectedType ? (
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-alora-muted">
          <OverflowMarqueeText text={value.trim()} className="font-medium text-[#14171A]" />
          <span aria-hidden="true">•</span>
          <span className="rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 text-xs font-semibold text-alora-navy">
            {matchedItem ? matchedItem.fabricTypeName : selectedType.name}
          </span>
        </div>
      ) : null}

      {open ? (typeof document !== 'undefined' ? createPortal(popoverNode, document.body) : popoverNode) : null}

      <SwatchPreviewModal
        open={Boolean(previewItem)}
        entityKind="motif"
        title={previewItem?.motifName ?? ''}
        subtitle={previewItem ? `${previewItem.fabricTypeName} • ${previewItem.colorVariant}` : undefined}
        primaryImageSrc={previewItem?.photoUrl}
        primaryCode={previewItem?.motifCode}
        colorHint={previewItem?.colorVariant}
        facts={
          previewItem
            ? [
                { label: 'Jenis Bahan', value: previewItem.fabricTypeName },
                { label: 'Stok Aktif di Gudang', value: `${previewItem.activeRollCount} Roll` },
              ]
            : []
        }
        onClose={() => setPreviewItem(null)}
      />
    </div>
  );
};
