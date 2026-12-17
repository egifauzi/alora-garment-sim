import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  EmptyState,
  ListLoadMoreBar,
  ListSearchBar,
  OverflowMarqueeText,
  SelectOptionThumb,
  StatusBadge,
  useFilterScopedLimit,
  type AloraSelectOption,
} from '../../components/shared';
import type { FinishedGoodsUnit } from '../../types';
import { playScanTone, primeScanAudio } from '../../hooks/useHidScanner';
import { formatGarmentSizeDisplay } from '../../utils/sizeBreakdownFormatters';

export const FG_OUTBOUND_UNIT_PAGE_STEP = 60;

export function toggleSelectedUnitQr(
  current: readonly string[],
  unitQr: string,
): string[] {
  return current.includes(unitQr)
    ? current.filter((q) => q !== unitQr)
    : [...current, unitQr];
}

export interface FgOutboundUnitPickerProps {
  batchId: string;
  units: FinishedGoodsUnit[];
  selectedUnitQrs?: string[];
  onChangeSelectedUnitQrs?: (next: string[]) => void;
  onSubmitSelectedUnits?: (unitQrs: string[]) => void;
  initialQuery?: string;
  thumbnailSrc?: string;
  thumbnailAlt?: string;
  thumbnailColorHint?: string;
  thumbnailInitials?: string;
}

export const FgOutboundUnitPicker: React.FC<FgOutboundUnitPickerProps> = ({
  batchId,
  units,
  selectedUnitQrs,
  onChangeSelectedUnitQrs,
  onSubmitSelectedUnits,
  initialQuery = '',
  thumbnailSrc,
  thumbnailAlt,
  thumbnailColorHint,
  thumbnailInitials,
}) => {
  const pickerId = useId();
  const [query, setQuery] = useState(initialQuery);
  const [localSelectedQrs, setLocalSelectedQrs] = useState<string[]>([]);
  const prevBatchRef = useRef(batchId);

  useEffect(() => {
    if (prevBatchRef.current !== batchId) {
      prevBatchRef.current = batchId;
      setQuery('');
      setLocalSelectedQrs([]);
    }
  }, [batchId]);

  const [visibleLimit, handleLoadMore] = useFilterScopedLimit(
    `${batchId}__${query}`,
    FG_OUTBOUND_UNIT_PAGE_STEP,
  );

  const unitQrSet = useMemo(() => new Set(units.map((u) => u.unitQr)), [units]);
  const rawSelected = selectedUnitQrs ?? localSelectedQrs;
  const activeSelectedQrs = useMemo(
    () => rawSelected.filter((qr) => unitQrSet.has(qr)),
    [rawSelected, unitQrSet],
  );
  const selectedSet = useMemo(() => new Set(activeSelectedQrs), [activeSelectedQrs]);

  const filteredUnits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return units;
    return units.filter(
      (u) =>
        u.unitQr.toLowerCase().includes(q) ||
        u.sizeLabel.toLowerCase().includes(q) ||
        formatGarmentSizeDisplay(u.sizeLabel).toLowerCase().includes(q),
    );
  }, [units, query]);

  const visibleUnits = useMemo(
    () => filteredUnits.slice(0, visibleLimit),
    [filteredUnits, visibleLimit],
  );

  const handleToggle = (unitQr: string) => {
    if (!selectedSet.has(unitQr)) {
      primeScanAudio();
      playScanTone('scan_out_outbound');
    }
    const next = toggleSelectedUnitQr(activeSelectedQrs, unitQr);
    if (onChangeSelectedUnitQrs) onChangeSelectedUnitQrs(next);
    else setLocalSelectedQrs(next);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-alora-border bg-white">
      <ListSearchBar
        compact
        value={query}
        onChange={setQuery}
        placeholder="Cari kode QR polybag atau ukuran..."
        ariaLabel="Cari polybag siap kirim"
        shownCount={filteredUnits.length}
        totalCount={units.length}
        unitLabel="unit"
        filterSlot={
          activeSelectedQrs.length > 0 ? (
            onSubmitSelectedUnits ? (
              <button
                type="button"
                onClick={() => onSubmitSelectedUnits(activeSelectedQrs)}
                className="inline-flex min-h-11 sm:min-h-9 shrink-0 items-center justify-center rounded-lg bg-alora-navy px-3 py-1.5 text-xs font-semibold tabular-nums text-white hover:bg-alora-navy-light"
              >
                Kirim Terpilih ({activeSelectedQrs.length} Pcs)
              </button>
            ) : (
              <StatusBadge label={`${activeSelectedQrs.length} dipilih`} tone="navy" size="sm" />
            )
          ) : undefined
        }
      />

      {filteredUnits.length === 0 ? (
        <div className="p-3">
          <EmptyState
            title="Tidak ada unit polybag yang cocok."
            description="Ubah atau bersihkan kata kunci pencarian QR atau ukuran."
          />
        </div>
      ) : (
        <div className="max-h-56 overflow-y-auto p-2.5">
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleUnits.map((u) => {
              const checked = selectedSet.has(u.unitQr);
              const unitOption: AloraSelectOption = {
                value: u.id,
                label: u.unitQr,
                thumbnailSrc,
                thumbnailAlt,
                thumbnailColorHint,
                thumbnailInitials,
                showThumbnail: true,
              };
              const unitInputId = `${pickerId}-${u.id}`;
              return (
                <label
                  key={u.id}
                  htmlFor={unitInputId}
                  className={`flex min-h-10 min-w-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                    checked
                      ? 'border-alora-navy bg-alora-gold-muted font-semibold text-alora-navy'
                      : 'border-alora-border bg-white font-medium text-[#14171A] hover:bg-alora-linen'
                  }`}
                >
                  <input
                    id={unitInputId}
                    name="selectedUnitQrs"
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggle(u.unitQr)}
                    className="h-4 w-4 shrink-0 rounded border-alora-border-strong"
                  />
                  <SelectOptionThumb option={unitOption} size="sm" />
                  <OverflowMarqueeText text={u.unitQr} className="font-mono" />
                  <span className="ml-auto shrink-0 text-[#334155]">({formatGarmentSizeDisplay(u.sizeLabel)})</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <ListLoadMoreBar
        compact
        shownCount={visibleUnits.length}
        totalCount={filteredUnits.length}
        step={FG_OUTBOUND_UNIT_PAGE_STEP}
        unitLabel="unit"
        hintText="ketik untuk menyaring"
        onLoadMore={handleLoadMore}
      />
    </div>
  );
};
