import React from 'react';
import type {
  PreviewEntityKind,
  PreviewFactItem,
  PreviewSwatchItem,
} from './SwatchPreviewModal';

export const ALORA_SELECT_AUTO_SEARCH_MIN = 12;
export const ALORA_SELECT_PAGE_STEP = 60;

export interface AloraSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  sublabel?: string;
  badge?: string;
  thumbnailSrc?: string;
  thumbnailAlt?: string;
  thumbnailColorHint?: string;
  thumbnailInitials?: string;
  showThumbnail?: boolean;
  entityKind?: PreviewEntityKind;
  previewFacts?: PreviewFactItem[];
  motifSwatches?: PreviewSwatchItem[];
  searchKeywords?: string;
}

export interface AloraSelectChangeEvent {
  target: { value: string };
}

export interface PopoverRect {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
}

export interface AloraSelectMenuState {
  query: string;
  visibleLimit: number;
}

export type AloraSelectMenuAction =
  | { type: 'open' }
  | { type: 'close' }
  | { type: 'query'; query: string }
  | { type: 'load_more' };

export function countSelectableAloraOptions(
  items: readonly AloraSelectOption[],
): number {
  return items.reduce((count, it) => (it.value !== '' ? count + 1 : count), 0);
}

export function shouldShowAloraSelectSearch(
  itemCount: number,
  searchable?: boolean,
): boolean {
  return searchable ?? itemCount >= ALORA_SELECT_AUTO_SEARCH_MIN;
}

export function filterAloraSelectOptions(
  items: readonly AloraSelectOption[],
  query: string,
): AloraSelectOption[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [...items];
  return items.filter((opt) => {
    const swatchText = opt.motifSwatches
      ? opt.motifSwatches.map((s) => `${s.code ?? ''} ${s.name} ${s.colorVariant ?? ''}`).join(' ')
      : '';
    const haystack = [
      opt.label,
      opt.sublabel ?? '',
      opt.badge ?? '',
      opt.searchKeywords ?? '',
      swatchText,
      opt.value,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(trimmed);
  });
}

export function reduceAloraSelectMenuState(
  state: AloraSelectMenuState,
  action: AloraSelectMenuAction,
): AloraSelectMenuState {
  switch (action.type) {
    case 'open':
    case 'close':
      return { query: '', visibleLimit: ALORA_SELECT_PAGE_STEP };
    case 'query':
      return { query: action.query, visibleLimit: ALORA_SELECT_PAGE_STEP };
    case 'load_more':
      return {
        query: state.query,
        visibleLimit: state.visibleLimit + ALORA_SELECT_PAGE_STEP,
      };
  }
}

function flattenText(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join('');
  return React.isValidElement<{ children?: React.ReactNode }>(node)
    ? flattenText(node.props.children)
    : '';
}

export function extractAloraSelectOptions(children: React.ReactNode): AloraSelectOption[] {
  const out: AloraSelectOption[] = [];
  for (const child of React.Children.toArray(children)) {
    if (!React.isValidElement(child)) continue;
    if (child.type === 'option') {
      const p = child.props as {
        value?: string | number;
        disabled?: boolean;
        children?: React.ReactNode;
      };
      const label = flattenText(p.children).trim();
      const val = p.value !== undefined ? String(p.value) : label;
      out.push({ value: val, label: label || val, disabled: Boolean(p.disabled) });
    } else if (child.type === React.Fragment || child.type === 'optgroup') {
      out.push(
        ...extractAloraSelectOptions(
          (child.props as { children?: React.ReactNode }).children,
        ),
      );
    }
  }
  return out;
}

export function nextEnabledOptionIndex(
  opts: readonly AloraSelectOption[],
  start: number,
  step: 1 | -1,
): number {
  if (opts.length === 0) return -1;
  for (let i = 0, idx = start; i < opts.length; i += 1) {
    idx = (idx + step + opts.length) % opts.length;
    if (!opts[idx].disabled) return idx;
  }
  return -1;
}

export function advanceAloraSelectArrowDown(
  filteredItems: readonly AloraSelectOption[],
  visibleLimit: number,
  activeIndex: number,
): { nextIndex: number; loadMore: boolean } {
  const visibleItems = filteredItems.slice(0, visibleLimit);
  if (visibleItems.length === 0) return { nextIndex: -1, loadMore: false };
  if (activeIndex < 0) {
    return { nextIndex: nextEnabledOptionIndex(visibleItems, -1, 1), loadMore: false };
  }
  for (let idx = activeIndex + 1; idx < visibleItems.length; idx += 1) {
    if (!visibleItems[idx].disabled) return { nextIndex: idx, loadMore: false };
  }
  if (filteredItems.length > visibleLimit) {
    const expanded = filteredItems.slice(0, visibleLimit + ALORA_SELECT_PAGE_STEP);
    for (let idx = activeIndex + 1; idx < expanded.length; idx += 1) {
      if (!expanded[idx].disabled) return { nextIndex: idx, loadMore: true };
    }
    return { nextIndex: nextEnabledOptionIndex(expanded, activeIndex, 1), loadMore: true };
  }
  return { nextIndex: nextEnabledOptionIndex(visibleItems, activeIndex, 1), loadMore: false };
}

export function computeAloraPopoverRect(
  el: HTMLElement,
  hasRichContent: boolean,
  hasHeaderOrFooter: boolean,
): PopoverRect {
  const r = el.getBoundingClientRect();
  const margin = 8;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const minW = hasRichContent ? 340 : hasHeaderOrFooter ? 280 : 160;
  const width = Math.min(Math.max(r.width, minW), vw - margin * 2);
  const left = Math.max(margin, Math.min(r.left, vw - width - margin));
  const below = vh - r.bottom - margin;
  const above = r.top - margin;
  const desiredMax = hasHeaderOrFooter ? 360 : 264;
  const flipThreshold = hasHeaderOrFooter ? 260 : 220;
  const flip = below < flipThreshold && above > below;
  const availableSpace = flip ? above : below;
  const maxHeight = Math.max(96, Math.min(desiredMax, Math.floor(availableSpace - 12)));
  return flip
    ? { left, width, maxHeight, bottom: vh - r.top + 4 }
    : { left, width, maxHeight, top: r.bottom + 4 };
}
