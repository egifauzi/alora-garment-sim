import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Plus, X } from 'lucide-react';
import { EntityThumbnail, StatusBadge } from '../../components/shared';
import type { FabricMotif, FabricRoll, FabricType } from '../../types';
import {
  buildMotifComboboxGroups,
  type MotifComboboxItem,
} from './motifComboboxHelper';

export interface MotifComboboxProps {
  fabricTypes: FabricType[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  selectedFabricTypeId: string;
  value: string;
  colorVariant: string;
  isContinuingActive?: boolean;
  onChangeValue: (motifName: string) => void;
  onSelectExisting: (item: MotifComboboxItem) => void;
}

interface PopoverPos {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

export const MotifCombobox: React.FC<MotifComboboxProps> = ({
  fabricTypes,
  fabricMotifs,
  fabricRolls,
  selectedFabricTypeId,
  value,
  colorVariant,
  isContinuingActive = false,
  onChangeValue,
  onSelectExisting,
}) => {
  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [pos, setPos] = useState<PopoverPos>({ top: 0, left: 0, width: 320, maxHeight: 280 });

  const { groups, flatItems, exactMatch } = useMemo(
    () =>
      buildMotifComboboxGroups({
        fabricTypes,
        fabricMotifs,
        fabricRolls,
        selectedFabricTypeId,
        query: value,
      }),
    [fabricTypes, fabricMotifs, fabricRolls, selectedFabricTypeId, value]
  );

  const selectedType = useMemo(
    () => fabricTypes.find((ft) => ft.id === selectedFabricTypeId),
    [fabricTypes, selectedFabricTypeId]
  );

  const matchedItem = useMemo(() => {
    const cleanName = value.trim().toLowerCase();
    const cleanColor = (colorVariant.trim() || 'Standar').toLowerCase();
    if (!cleanName) return null;
    return (
      flatItems.find(
        (item) =>
          item.motifName.trim().toLowerCase() === cleanName &&
          item.fabricTypeId === selectedFabricTypeId &&
          item.colorVariant.trim().toLowerCase() === cleanColor
      ) ?? exactMatch
    );
  }, [flatItems, value, colorVariant, selectedFabricTypeId, exactMatch]);

  const showCreateOption = value.trim().length > 0 && !exactMatch;
  const totalNavigable = flatItems.length + (showCreateOption ? 1 : 0);

  const computePos = useCallback(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const gap = 6;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(160, Math.min(300, openUp ? spaceAbove - gap : spaceBelow - gap));
    const width = Math.max(rect.width, Math.min(380, window.innerWidth - 24));
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const top = openUp ? Math.max(12, rect.top - gap - maxHeight) : rect.bottom + gap;
    setPos({ top, left, width, maxHeight });
  }, []);

  useEffect(() => {
    if (!open) return;
    computePos();
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!containerRef.current?.contains(target) && !menuRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    window.addEventListener('resize', computePos);
    window.addEventListener('scroll', computePos, true);
    document.addEventListener('mousedown', onOutside);
    return () => {
      window.removeEventListener('resize', computePos);
      window.removeEventListener('scroll', computePos, true);
      document.removeEventListener('mousedown', onOutside);
    };
  }, [open, computePos]);

  useEffect(() => {
    if (highlightedIdx >= totalNavigable) {
      setHighlightedIdx(Math.max(0, totalNavigable - 1));
    }
  }, [highlightedIdx, totalNavigable]);

  const handleChooseItem = (item: MotifComboboxItem) => {
    onSelectExisting(item);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightedIdx(0);
      } else if (totalNavigable > 0) {
        setHighlightedIdx((prev) => (prev + 1) % totalNavigable);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightedIdx(Math.max(0, totalNavigable - 1));
      } else if (totalNavigable > 0) {
        setHighlightedIdx((prev) => (prev - 1 + totalNavigable) % totalNavigable);
      }
    } else if (e.key === 'Enter' && open) {
      if (totalNavigable > 0) {
        e.preventDefault();
        if (highlightedIdx < flatItems.length) {
          handleChooseItem(flatItems[highlightedIdx]);
        } else if (showCreateOption) {
          onChangeValue(value.trim());
          setOpen(false);
        }
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  const activeDescendantId =
    open && totalNavigable > 0
      ? highlightedIdx < flatItems.length
        ? `${listboxId}-opt-${flatItems[highlightedIdx].id}`
        : `${listboxId}-opt-create`
      : undefined;

  useEffect(() => {
    if (!open || !activeDescendantId) return;
    const el = document.getElementById(activeDescendantId);
    if (el && menuRef.current?.contains(el)) {
      el.scrollIntoView?.({ block: 'nearest' });
    }
  }, [open, activeDescendantId]);

  let runningIndex = -1;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeDescendantId}
          aria-label="Nama Motif Kain"
          value={value}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            onChangeValue(e.target.value);
            if (!open) setOpen(true);
            setHighlightedIdx(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Pilih motif terdaftar atau ketik motif baru..."
          autoComplete="off"
          className={`min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white py-2 pr-14 pl-3 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none ${
            isContinuingActive
              ? 'border-alora-success ring-1 ring-alora-success/25 focus:border-alora-success'
              : ''
          }`}
        />
        <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5">
          {value.trim().length > 0 && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Bersihkan nama motif"
              onClick={() => {
                onChangeValue('');
                setOpen(true);
                inputRef.current?.focus();
              }}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-alora-passive hover:bg-alora-stone hover:text-[#14171A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label={open ? 'Tutup daftar motif' : 'Buka daftar motif terdaftar'}
            onClick={() => {
              setOpen((v) => !v);
              inputRef.current?.focus();
            }}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#334155] hover:bg-alora-stone"
          >
            <ChevronDown className="alora-chevron h-4 w-4" data-open={open} />
          </button>
        </div>
      </div>

      {value.trim().length > 0 && selectedType && (
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-alora-muted">
          <span className="truncate font-medium text-[#14171A]">{value.trim()}</span>
          <span aria-hidden="true">•</span>
          <span className="rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 font-mono text-[10px] font-semibold text-alora-navy">
            {matchedItem ? matchedItem.fabricTypeName : selectedType.name}
          </span>
        </div>
      )}

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label="Daftar Motif Kain Terdaftar"
            style={{
              top: `${pos.top}px`,
              left: `${pos.left}px`,
              width: `${pos.width}px`,
              maxHeight: `${pos.maxHeight}px`,
            }}
            className="no-print alora-select-popover fixed z-[70] overflow-y-auto rounded-xl border border-alora-border-strong bg-white p-1.5 shadow-[0_14px_34px_rgba(11,29,58,0.14)]"
          >
            {groups.length === 0 ? (
              <div className="px-3 py-3 text-center text-xs text-alora-muted">
                Belum ada motif terdaftar yang cocok.
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.fabricTypeId} role="group" aria-label={group.fabricTypeName} className="mb-1 last:mb-0">
                  <div className="sticky top-0 z-10 flex items-center justify-between rounded-lg bg-alora-linen px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-alora-navy">
                    <span className="truncate">
                      {group.fabricTypeCode} — {group.fabricTypeName}
                    </span>
                    <span className="shrink-0 font-mono font-semibold text-alora-passive">
                      {group.items.length} motif
                    </span>
                  </div>
                  <div className="mt-0.5 space-y-0.5">
                    {group.items.map((item) => {
                      runningIndex += 1;
                      const currentIdx = runningIndex;
                      const isHi = currentIdx === highlightedIdx;
                      const isSelected = matchedItem?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          id={`${listboxId}-opt-${item.id}`}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => setHighlightedIdx(currentIdx)}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleChooseItem(item)}
                          className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                            isSelected
                              ? 'bg-alora-navy text-white'
                              : isHi
                                ? 'bg-alora-stone text-[#14171A]'
                                : 'text-[#14171A] hover:bg-alora-stone'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <EntityThumbnail
                              src={item.photoUrl}
                              alt={item.motifName}
                              fallbackCode={item.motifCode}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-semibold">{item.motifName}</div>
                              <div
                                className={`truncate text-[10px] ${
                                  isSelected ? 'text-alora-gold-muted' : 'text-alora-muted'
                                }`}
                              >
                                {item.colorVariant} • <span className="font-mono">{item.motifCode}</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {item.activeRollCount > 0 ? (
                              <StatusBadge
                                label={`${item.activeRollCount} Roll`}
                                tone={isSelected ? 'gold' : 'success'}
                                size="sm"
                                mono
                              />
                            ) : (
                              <StatusBadge label="Stok 0" tone="neutral" size="sm" />
                            )}
                            {isSelected && <Check className="h-3.5 w-3.5 text-alora-gold-light" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}

            {showCreateOption && (
              <div className="mt-1.5 border-t border-alora-border pt-1.5">
                <button
                  id={`${listboxId}-opt-create`}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onMouseEnter={() => setHighlightedIdx(flatItems.length)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChangeValue(value.trim());
                    setOpen(false);
                  }}
                  className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                    highlightedIdx === flatItems.length
                      ? 'bg-alora-stone text-alora-navy'
                      : 'text-alora-navy hover:bg-alora-stone'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    <Plus className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" />
                    <span className="truncate">Gunakan sebagai Motif Baru: &ldquo;{value.trim()}&rdquo;</span>
                  </span>
                  <StatusBadge label="Motif Baru" tone="navy" size="sm" />
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
