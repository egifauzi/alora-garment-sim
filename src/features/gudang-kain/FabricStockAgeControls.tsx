import React from 'react';
import { AloraSelect } from '../../components/shared';
import {
  FABRIC_AGE_FILTER_OPTIONS, FABRIC_AGE_SORT_OPTIONS, type FabricAgeFilter, type FabricAgeSort,
} from './fabricStockAgingHelpers';

interface FabricStockAgeControlsProps {
  ageFilter: FabricAgeFilter;
  ageSort: FabricAgeSort;
  onChangeFilter: (next: FabricAgeFilter) => void;
  onChangeSort: (next: FabricAgeSort) => void;
}

export const FabricStockAgeControls: React.FC<FabricStockAgeControlsProps> = ({
  ageFilter, ageSort, onChangeFilter, onChangeSort,
}) => (
  <>
    <AloraSelect
      aria-label="Filter umur kain di gudang"
      value={ageFilter}
      onChange={(e) => onChangeFilter(e.target.value as FabricAgeFilter)}
      className="min-w-0 w-full font-medium sm:w-auto lg:min-w-36"
    >
      {FABRIC_AGE_FILTER_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </AloraSelect>
    <AloraSelect
      aria-label="Urutkan roll berdasarkan umur di gudang"
      value={ageSort}
      onChange={(e) => onChangeSort(e.target.value as FabricAgeSort)}
      className="min-w-0 w-full font-medium sm:w-auto lg:min-w-40"
    >
      {FABRIC_AGE_SORT_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </AloraSelect>
  </>
);
