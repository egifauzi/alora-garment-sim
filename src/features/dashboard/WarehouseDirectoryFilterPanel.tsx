import React from 'react';
import { AloraSelect, type AloraSelectOption } from '../../components/shared';
import {
  DIRECTORY_SORT_OPTIONS,
  type DirectoryCategory,
  type DirectoryLabeledOption,
  type DirectoryPositionZone,
  type DirectorySortBy,
  type WarehouseDirectoryFilterOptions,
  type WarehouseDirectoryFilterState,
} from '../../domain/warehouseDirectoryEngine';
import type { FabricAgingTier } from '../../domain/fabricAgingHelper';
import type { InventoryCategory } from '../../types';
import { AGING_FILTER_OPTIONS, STOCK_STATUS_FILTER_OPTIONS } from './warehouseDirectoryFilterLabels';

export interface WarehouseDirectoryFilterPanelProps {
  open: boolean;
  category: DirectoryCategory;
  filter: WarehouseDirectoryFilterState;
  options: WarehouseDirectoryFilterOptions;
  activeCount: number;
  resultCount: number;
  onChange: (patch: Partial<WarehouseDirectoryFilterState>) => void;
  onReset: () => void;
  onClose: () => void;
}

function toSelectOptions(
  allLabel: string,
  items: readonly DirectoryLabeledOption[],
): AloraSelectOption[] {
  return [
    { value: 'all', label: allLabel },
    ...items.map((o) => ({ value: o.value, label: `${o.label} (${o.count})` })),
  ];
}

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="min-w-0 space-y-1">
    <span className="block text-xs font-semibold text-alora-navy">{label}</span>
    {children}
  </div>
);

export const WarehouseDirectoryFilterPanel: React.FC<WarehouseDirectoryFilterPanelProps> = ({
  open, category, filter, options, activeCount, resultCount, onChange, onReset, onClose,
}) => {
  if (!open) return null;
  const showFabricType =
    (category === 'all' || category === 'kain' || category === 'roll_kain') && options.fabricTypes.length > 0;
  const showAccessory =
    (category === 'all' || category === 'aksesoris') && options.accessoryCategories.length > 0;

  return (
    <div
      id="warehouse-directory-filter-panel"
      data-testid="directory-filter-panel"
      role="region"
      aria-label="Filter dan urutan persediaan"
      className="alora-surface-enter rounded-xl border border-alora-border bg-alora-linen p-3 sm:p-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="min-w-0 space-y-1 sm:col-span-2 lg:col-span-3">
          <span className="block text-xs font-semibold text-alora-navy">Status Stok</span>
          <div role="group" aria-label="Status stok" className="alora-odd-last-full grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
            {STOCK_STATUS_FILTER_OPTIONS.map((opt) => {
              const active = filter.stockStatus === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`directory-status-${opt.value}`}
                  aria-pressed={active}
                  onClick={() => onChange({ stockStatus: opt.value })}
                  className={`inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-lg border px-2 py-1 text-[0.6875rem] font-semibold transition-colors sm:min-h-10 sm:px-3 sm:text-xs ${
                    active
                      ? 'border-alora-navy bg-alora-navy text-white'
                      : 'border-alora-border-strong bg-white text-alora-navy hover:bg-alora-stone'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <Field label="Posisi / Lokasi">
          <AloraSelect
            aria-label="Posisi atau lokasi"
            className="w-full"
            value={filter.positionZone}
            options={toSelectOptions('Semua posisi', options.positions)}
            onChange={(e) => onChange({ positionZone: e.target.value as 'all' | DirectoryPositionZone })}
          />
        </Field>
        <Field label="Rak Spesifik">
          <AloraSelect
            aria-label="Rak spesifik"
            className="w-full"
            value={filter.rackCode}
            options={toSelectOptions('Semua rak', options.racks)}
            onChange={(e) => onChange({ rackCode: e.target.value })}
          />
        </Field>
        <Field label="Supplier">
          <AloraSelect
            aria-label="Supplier"
            className="w-full"
            value={filter.supplier}
            options={toSelectOptions('Semua supplier', options.suppliers)}
            onChange={(e) => onChange({ supplier: e.target.value })}
          />
        </Field>
        <Field label="Umur Stok">
          <AloraSelect
            aria-label="Umur stok"
            className="w-full"
            value={filter.agingTier}
            options={AGING_FILTER_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            onChange={(e) => onChange({ agingTier: e.target.value as 'all' | FabricAgingTier })}
          />
        </Field>
        {showFabricType ? (
          <Field label="Jenis Bahan">
            <AloraSelect
              aria-label="Jenis bahan"
              className="w-full"
              value={filter.fabricTypeId}
              options={toSelectOptions('Semua bahan', options.fabricTypes)}
              onChange={(e) => onChange({ fabricTypeId: e.target.value })}
            />
          </Field>
        ) : null}
        {showAccessory ? (
          <Field label="Sub-kategori Aksesoris">
            <AloraSelect
              aria-label="Sub-kategori aksesoris"
              className="w-full"
              value={filter.accessoryCategory}
              options={toSelectOptions('Semua sub-kategori', options.accessoryCategories)}
              onChange={(e) => onChange({ accessoryCategory: e.target.value as 'all' | InventoryCategory })}
            />
          </Field>
        ) : null}
        <Field label="Urutkan">
          <AloraSelect
            aria-label="Urutkan persediaan"
            className="w-full"
            value={filter.sortBy}
            options={DIRECTORY_SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            onChange={(e) => onChange({ sortBy: e.target.value as DirectorySortBy })}
          />
        </Field>
      </div>

      <div className="mt-3 flex flex-col gap-2 border-t border-alora-border pt-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-alora-muted tabular-nums" data-testid="directory-filter-summary">
          {activeCount > 0 ? `${activeCount} pengaturan aktif • ` : 'Belum ada filter aktif • '}
          {resultCount} item cocok
        </p>
        <div className="grid grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
          <button
            type="button"
            onClick={onReset}
            disabled={activeCount === 0}
            className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-stone disabled:opacity-50 sm:min-h-10 sm:px-3 sm:text-xs"
          >
            Reset Filter
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-navy bg-alora-navy px-2 py-1.5 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy/90 sm:min-h-10 sm:px-3 sm:text-xs"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
