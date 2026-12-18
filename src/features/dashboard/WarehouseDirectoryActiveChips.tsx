import React from 'react';
import { X } from 'lucide-react';
import type { ActiveFilterChip } from './warehouseDirectoryFilterLabels';

interface WarehouseDirectoryActiveChipsProps {
  chips: readonly ActiveFilterChip[];
  onRemove: (chip: ActiveFilterChip) => void;
  onReset: () => void;
}

export const WarehouseDirectoryActiveChips: React.FC<WarehouseDirectoryActiveChipsProps> = ({
  chips, onRemove, onReset,
}) => {
  if (chips.length === 0) return null;
  return (
    <div
      data-testid="directory-active-chips"
      role="group"
      aria-label="Filter aktif"
      className="flex flex-wrap items-center gap-1.5"
    >
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          data-testid={`directory-chip-${chip.key}`}
          aria-label={`Hapus filter ${chip.label}`}
          onClick={() => onRemove(chip)}
          className="inline-flex min-h-11 max-w-full sm:min-h-10 items-center gap-1.5 rounded-full border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold text-alora-navy transition-colors hover:border-alora-navy hover:bg-alora-linen"
        >
          <span className="min-w-0 break-words text-left">{chip.label}</span>
          <X className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
        </button>
      ))}
      <button
        type="button"
        data-testid="directory-chip-reset"
        onClick={onReset}
        className="inline-flex min-h-11 items-center whitespace-nowrap px-2 sm:min-h-10 text-xs font-semibold text-alora-gold-ink underline-offset-2 hover:underline"
      >
        Reset
      </button>
    </div>
  );
};
