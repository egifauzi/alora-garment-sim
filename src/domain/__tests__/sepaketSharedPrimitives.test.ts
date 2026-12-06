import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ALORA_SELECT_AUTO_SEARCH_MIN,
  ALORA_SELECT_PAGE_STEP,
  AloraSelect,
  type AloraSelectOption,
  ListLoadMoreBar,
  ListSearchBar,
  SCANNER_LIST_PAGE_STEP,
  SELECT_OPTION_THUMB_PX,
  ScannerSelectableList,
  type ScannerSelectableItem,
  SelectOptionThumb,
  countSelectableAloraOptions,
  filterAloraSelectOptions,
  reduceAloraSelectMenuState,
  reduceScannerListState,
  shouldShowAloraSelectSearch,
} from '../../components/shared';
import { createInitialAloraState } from '../../data/seedIndex';
import { SEED_MOTIF_SWATCHES } from '../../data/seedSwatches';
import { MotifCombobox } from '../../features/gudang-kain/MotifCombobox';
import {
  MOTIF_COMBOBOX_PAGE_STEP,
  buildMotifComboboxGroups,
  reduceMotifComboboxState,
  sliceMotifComboboxGroups,
} from '../../features/gudang-kain/motifComboboxHelper';
import type { FabricMotif } from '../../types';

const SAMPLE_SWATCH = SEED_MOTIF_SWATCHES['mtf-polka-navy'];

describe('Sepaket Run 3 — Shared Long-List & Thumbnail Primitives', () => {
  describe('1. ListSearchBar (C1)', () => {
    it('renders linen header, crisp white input, and unfiltered count badge without clear button when empty', () => {
      const html = renderToStaticMarkup(
        React.createElement(ListSearchBar, {
          value: '',
          onChange: () => undefined,
          placeholder: 'Cari kode QR, motif, atau rak...',
          shownCount: 40,
          totalCount: 40,
          unitLabel: 'Roll',
        }),
      );

      expect(html).toContain('border-b border-alora-border bg-alora-linen');
      expect(html).toContain('px-4 py-2.5');
      expect(html).toContain('min-h-11 sm:min-h-10');
      expect(html).toContain('rounded-xl border border-alora-border-strong bg-white');
      expect(html).toContain('placeholder="Cari kode QR, motif, atau rak..."');
      expect(html).toContain('40 Roll');
      expect(html).not.toContain('40 / 40');
      expect(html).not.toContain('Bersihkan pencarian');
      expect(html).not.toContain('font-mono');
    });

    it('renders clear button, filtered X / Y badge, filterSlot, compact, and unframed variants', () => {
      const filteredHtml = renderToStaticMarkup(
        React.createElement(ListSearchBar, {
          value: 'polka',
          onChange: () => undefined,
          ariaLabel: 'Cari roll kain',
          shownCount: 12,
          totalCount: 40,
          unitLabel: 'Roll',
          filterSlot: React.createElement('span', { 'data-filter-slot': 'true' }, 'Filter Aktif'),
        }),
      );

      expect(filteredHtml).toContain('aria-label="Cari roll kain"');
      expect(filteredHtml).toContain('aria-label="Bersihkan pencarian"');
      expect(filteredHtml).toContain('12 / 40 Roll');
      expect(filteredHtml).toContain('tabular-nums');
      expect(filteredHtml).toContain('data-filter-slot="true"');
      expect(filteredHtml).not.toContain('font-mono');

      const compactUnframedHtml = renderToStaticMarkup(
        React.createElement(ListSearchBar, {
          value: '',
          onChange: () => undefined,
          compact: true,
          unframed: true,
          shownCount: 8,
          totalCount: 20,
        }),
      );

      expect(compactUnframedHtml).toContain('min-h-9');
      expect(compactUnframedHtml).toContain('rounded-lg');
      expect(compactUnframedHtml).not.toContain('bg-alora-linen');
      expect(compactUnframedHtml).toContain('8 / 20');
    });
  });

  describe('2. ListLoadMoreBar (C2)', () => {
    it('returns empty markup when totalCount <= 0 or all items are shown without alwaysShowSummary', () => {
      expect(
        renderToStaticMarkup(
          React.createElement(ListLoadMoreBar, { shownCount: 0, totalCount: 0, step: 25, onLoadMore: () => undefined }),
        ),
      ).toBe('');
      expect(
        renderToStaticMarkup(
          React.createElement(ListLoadMoreBar, { shownCount: 25, totalCount: 25, step: 25, onLoadMore: () => undefined }),
        ),
      ).toBe('');
    });

    it('renders tabular-nums summary, hintText, default/compact load-more button, and alwaysShowSummary mode', () => {
      const defaultHtml = renderToStaticMarkup(
        React.createElement(ListLoadMoreBar, {
          shownCount: 25,
          totalCount: 64,
          step: 25,
          unitLabel: 'Roll',
          hintText: 'ketik untuk menyaring',
          onLoadMore: () => undefined,
        }),
      );

      expect(defaultHtml).toContain('border-t border-alora-border bg-alora-linen');
      expect(defaultHtml).toContain('Menampilkan 25 dari 64 Roll — ketik untuk menyaring');
      expect(defaultHtml).toContain('tabular-nums');
      expect(defaultHtml).toContain('Muat lebih banyak (+25)');
      expect(defaultHtml).toContain('min-h-11 sm:min-h-10');
      expect(defaultHtml).not.toContain('font-mono');

      const compactAllShownHtml = renderToStaticMarkup(
        React.createElement(ListLoadMoreBar, {
          shownCount: 64,
          totalCount: 64,
          step: 60,
          compact: true,
          alwaysShowSummary: true,
          onLoadMore: () => undefined,
        }),
      );

      expect(compactAllShownHtml).toContain('px-3 py-2');
      expect(compactAllShownHtml).toContain('Menampilkan 64 dari 64 item');
      expect(compactAllShownHtml).not.toContain('Muat lebih banyak');
    });
  });

  describe('3. SelectOptionThumb intrinsic dimensions & monogram fallback (B3 + B6)', () => {
    it('renders explicit intrinsic width/height 24, 28, and 32 with lazy async decoding and CSS monogram fallback', () => {
      expect(SELECT_OPTION_THUMB_PX).toEqual({ sm: 24, md: 28, lg: 32 });

      const smHtml = renderToStaticMarkup(
        React.createElement(SelectOptionThumb, { size: 'sm', option: { label: 'Polkadot Navy', thumbnailSrc: SAMPLE_SWATCH } }),
      );
      const mdHtml = renderToStaticMarkup(
        React.createElement(SelectOptionThumb, { size: 'md', option: { label: 'Polkadot Navy', thumbnailSrc: SAMPLE_SWATCH } }),
      );
      const lgHtml = renderToStaticMarkup(
        React.createElement(SelectOptionThumb, { size: 'lg', option: { label: 'Polkadot Navy', thumbnailSrc: SAMPLE_SWATCH } }),
      );

      expect(smHtml).toContain('width="24"');
      expect(smHtml).toContain('height="24"');
      expect(smHtml).toContain('loading="lazy"');
      expect(smHtml).toContain('decoding="async"');
      expect(mdHtml).toContain('width="28"');
      expect(mdHtml).toContain('height="28"');
      expect(lgHtml).toContain('width="32"');
      expect(lgHtml).toContain('height="32"');

      const fallbackHtml = renderToStaticMarkup(
        React.createElement(SelectOptionThumb, {
          size: 'md',
          option: { label: 'MTF-099 — Salur Linen', thumbnailSrc: '', thumbnailColorHint: 'Terracotta' },
        }),
      );
      expect(fallbackHtml).not.toContain('<img');
      expect(fallbackHtml).toContain('data-swatch-fallback="true"');
      expect(fallbackHtml).toContain('>SL</span>');
    });
  });

  describe('4. AloraSelect auto-search >= 12, cap 60 + (+60), and reset state machine (C3 + C5 + B1)', () => {
    const makeOptions = (count: number): AloraSelectOption[] =>
      Array.from({ length: count }, (_, idx) => ({
        value: `mtf-${idx + 1}`,
        label: `Motif Ke-${idx + 1}`,
        sublabel: `Varian Warna ${(idx % 4) + 1}`,
        badge: `${idx + 2} Roll`,
        thumbnailSrc: idx % 5 === 0 ? '' : SAMPLE_SWATCH,
        thumbnailColorHint: 'Deep Navy',
        showThumbnail: true,
      }));

    it('keeps < 12 enum options clean without search and auto-shows search at >= 12 options (with searchable override)', () => {
      expect(ALORA_SELECT_AUTO_SEARCH_MIN).toBe(12);
      expect(shouldShowAloraSelectSearch(11)).toBe(false);
      expect(shouldShowAloraSelectSearch(12)).toBe(true);
      expect(shouldShowAloraSelectSearch(5, true)).toBe(true);
      expect(shouldShowAloraSelectSearch(20, false)).toBe(false);
      expect(countSelectableAloraOptions([{ value: '', label: '-- Pilih --' }, ...makeOptions(11)])).toBe(11);
      expect(countSelectableAloraOptions([{ value: '', label: '-- Pilih --' }, ...makeOptions(12)])).toBe(12);

      const shortOpenHtml = renderToStaticMarkup(
        React.createElement(AloraSelect, { value: 'mtf-1', defaultOpen: true, onChange: () => undefined, options: makeOptions(6) }),
      );
      expect(shortOpenHtml).toContain('role="listbox"');
      expect(shortOpenHtml).not.toContain('type="text"');

      const autoSearchOpenHtml = renderToStaticMarkup(
        React.createElement(AloraSelect, { value: 'mtf-1', defaultOpen: true, onChange: () => undefined, options: makeOptions(12) }),
      );
      const searchInputPos = autoSearchOpenHtml.indexOf('type="text"');
      const listboxPos = autoSearchOpenHtml.indexOf('role="listbox"');
      expect(searchInputPos).toBeGreaterThan(-1);
      expect(listboxPos).toBeGreaterThan(searchInputPos);
    });

    it('filters across label/sublabel/badge/value, caps initial render at 60 with 24x24 & 28x28 thumbs, and resets on query/close', () => {
      expect(ALORA_SELECT_PAGE_STEP).toBe(60);
      const manyOptions = makeOptions(135);

      expect(filterAloraSelectOptions(manyOptions, 'mtf-135')).toHaveLength(1);
      expect(filterAloraSelectOptions(manyOptions, 'varian warna 3').length).toBeGreaterThan(20);
      expect(filterAloraSelectOptions(manyOptions, '136 roll')).toHaveLength(1);

      const cappedHtml = renderToStaticMarkup(
        React.createElement(AloraSelect, {
          value: 'mtf-2',
          showSelectedThumbnail: true,
          defaultOpen: true,
          onChange: () => undefined,
          options: manyOptions,
        }),
      );

      expect(cappedHtml.match(/role="option"/g) ?? []).toHaveLength(60);
      expect(cappedHtml).toContain('width="24"');
      expect(cappedHtml).toContain('width="28"');
      expect(cappedHtml).toContain('Menampilkan 60 dari 135 item — ketik untuk menyaring');
      expect(cappedHtml).toContain('Muat lebih banyak (+60)');

      let state = reduceAloraSelectMenuState({ query: '', visibleLimit: 60 }, { type: 'load_more' });
      expect(state.visibleLimit).toBe(120);
      state = reduceAloraSelectMenuState(state, { type: 'load_more' });
      expect(state.visibleLimit).toBe(180);
      state = reduceAloraSelectMenuState(state, { type: 'query', query: 'Motif Ke-1' });
      expect(state).toEqual({ query: 'Motif Ke-1', visibleLimit: 60 });
      state = reduceAloraSelectMenuState({ query: 'Motif Ke-1', visibleLimit: 120 }, { type: 'close' });
      expect(state).toEqual({ query: '', visibleLimit: 60 });
    });
  });

  describe('5. ScannerSelectableList cap 80 + (+80), clear button, and 32x32 thumbnails (C3 + C5 + B1)', () => {
    const makeScannerItems = (count: number): ScannerSelectableItem[] =>
      Array.from({ length: count }, (_, idx) => ({
        qrCode: `ALR-UNIT-${String(idx + 1).padStart(4, '0')}`,
        title: `Melisa Oneset #${idx + 1}`,
        subtitle: 'Allsize • RAK-J1',
        metaRight: '1 Pcs',
        thumbnailSrc: SAMPLE_SWATCH,
        showThumbnail: true,
      }));

    it('caps initial rows at 80 with 32x32 thumbnails, renders clear X button when queried, and resets cap on query change', () => {
      expect(SCANNER_LIST_PAGE_STEP).toBe(80);
      const items = makeScannerItems(190);

      const html = renderToStaticMarkup(
        React.createElement(ScannerSelectableList, { items, stagedQrs: new Set(['ALR-UNIT-0002']), onSelect: () => undefined }),
      );

      expect(html.match(/ALR-UNIT-[0-9]{4}/g) ?? []).toHaveLength(80);
      expect(html).toContain('width="32"');
      expect(html).toContain('height="32"');
      expect(html).toContain('Menampilkan 80 dari 190 item — ketik kode atau scan QR');
      expect(html).toContain('Muat lebih banyak (+80)');
      expect(html).not.toContain('Bersihkan pencarian');

      const queriedHtml = renderToStaticMarkup(
        React.createElement(ScannerSelectableList, {
          items,
          stagedQrs: new Set<string>(),
          initialQuery: 'ALR-UNIT-0185',
          onSelect: () => undefined,
        }),
      );
      expect(queriedHtml).toContain('aria-label="Bersihkan pencarian"');
      expect(queriedHtml).toContain('ALR-UNIT-0185');
      expect(queriedHtml).not.toContain('Muat lebih banyak (+80)');

      let state = reduceScannerListState({ query: '', visibleLimit: 80 }, { type: 'load_more' });
      expect(state.visibleLimit).toBe(160);
      state = reduceScannerListState(state, { type: 'query', query: 'RAK-J1' });
      expect(state).toEqual({ query: 'RAK-J1', visibleLimit: 80 });
    });
  });

  describe('6. MotifCombobox selected 24x24 preview + grouped cap 60 + (+60) (B1 + C5)', () => {
    it('renders 24x24 selected motif thumbnail when matched and slices grouped options to 60 + (+60) with reset', () => {
      expect(MOTIF_COMBOBOX_PAGE_STEP).toBe(60);
      const seed = createInitialAloraState();
      const manyMotifs: FabricMotif[] = Array.from({ length: 140 }, (_, idx) => {
        const fType = seed.fabricTypes[idx % seed.fabricTypes.length];
        return {
          id: `mtf-bulk-${idx + 1}`,
          fabricTypeId: fType.id,
          motifCode: `MTF-${fType.code}-${String(idx + 1).padStart(3, '0')}`,
          motifName: `Motif Koleksi ${String(idx + 1).padStart(3, '0')}`,
          colorVariant: idx % 2 === 0 ? 'Deep Navy' : 'Sage',
          photoUrl: idx === 1 ? '' : SAMPLE_SWATCH,
          minStockYards: 50,
          isActive: true,
          createdAt: '2026-12-01T08:00:00+07:00',
        };
      });

      const built = buildMotifComboboxGroups({
        fabricTypes: seed.fabricTypes,
        fabricMotifs: manyMotifs,
        fabricRolls: [],
        selectedFabricTypeId: seed.fabricTypes[0].id,
        query: '',
      });
      const sliced60 = sliceMotifComboboxGroups(built.groups, 60);
      expect(sliced60.shownCount).toBe(60);
      expect(sliced60.totalCount).toBe(140);
      expect(sliced60.hasMore).toBe(true);
      expect(sliced60.visibleGroups.every((g) => g.items.length > 0)).toBe(true);

      const closedSelectedHtml = renderToStaticMarkup(
        React.createElement(MotifCombobox, {
          fabricTypes: seed.fabricTypes,
          fabricMotifs: manyMotifs,
          fabricRolls: [],
          selectedFabricTypeId: manyMotifs[0].fabricTypeId,
          value: manyMotifs[0].motifName,
          colorVariant: manyMotifs[0].colorVariant,
          onChangeValue: () => undefined,
          onSelectExisting: () => undefined,
        }),
      );
      expect(closedSelectedHtml).toContain('width="24"');
      expect(closedSelectedHtml).toContain('height="24"');

      const closedEmptyPhotoHtml = renderToStaticMarkup(
        React.createElement(MotifCombobox, {
          fabricTypes: seed.fabricTypes,
          fabricMotifs: manyMotifs,
          fabricRolls: [],
          selectedFabricTypeId: manyMotifs[1].fabricTypeId,
          value: manyMotifs[1].motifName,
          colorVariant: manyMotifs[1].colorVariant,
          onChangeValue: () => undefined,
          onSelectExisting: () => undefined,
        }),
      );
      expect(closedEmptyPhotoHtml).not.toContain('<img');
      expect(closedEmptyPhotoHtml).toContain('data-swatch-fallback="true"');

      const openBulkHtml = renderToStaticMarkup(
        React.createElement(MotifCombobox, {
          fabricTypes: seed.fabricTypes,
          fabricMotifs: manyMotifs,
          fabricRolls: [],
          selectedFabricTypeId: seed.fabricTypes[0].id,
          value: '',
          colorVariant: '',
          defaultOpen: true,
          onChangeValue: () => undefined,
          onSelectExisting: () => undefined,
        }),
      );
      expect(openBulkHtml.match(/role="option"/g) ?? []).toHaveLength(60);
      expect(openBulkHtml).toContain('h-7 w-7');
      expect(openBulkHtml).toContain('Menampilkan 60 dari 140 item — ketik untuk menyaring');
      expect(openBulkHtml).toContain('Muat lebih banyak (+60)');

      let mState = reduceMotifComboboxState({ visibleLimit: 60 }, { type: 'load_more' });
      expect(mState.visibleLimit).toBe(120);
      mState = reduceMotifComboboxState(mState, { type: 'query' });
      expect(mState.visibleLimit).toBe(60);
      mState = reduceMotifComboboxState({ visibleLimit: 120 }, { type: 'close' });
      expect(mState.visibleLimit).toBe(60);
    });
  });
});
