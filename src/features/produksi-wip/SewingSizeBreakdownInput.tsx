import React from 'react';
import { NumericInput } from '../../components/shared';
import type { GarmentSize } from '../../types';

export interface SewingSizeBreakdownInputProps {
  idPrefix: string;
  sizes: readonly GarmentSize[];
  capsBySize?: Partial<Record<GarmentSize, number>>;
  totalCap: number;
  untypedLegacyNote?: string;
  value: Partial<Record<GarmentSize, number>>;
  disabled?: boolean;
  onChange: (next: Partial<Record<GarmentSize, number>>) => void;
  onFillAll?: () => void;
  fillAllLabel?: string;
  label?: string;
}

function cleanInt(raw: number | undefined): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

export const SewingSizeBreakdownInput: React.FC<SewingSizeBreakdownInputProps> = ({
  idPrefix,
  sizes,
  capsBySize,
  totalCap,
  untypedLegacyNote,
  value,
  disabled = false,
  onChange,
  onFillAll,
  fillAllLabel = 'Isi Semua',
  label = 'Rincian Jumlah per Ukuran',
}) => {
  const safeTotalCap = cleanInt(totalCap);
  const total = sizes.reduce((sum, sz) => sum + cleanInt(value[sz]), 0);
  const isOverTotal = total > safeTotalCap;
  const isSingle = sizes.length === 1;

  const handleSizeChange = (targetSize: GarmentSize, raw: number) => {
    const clean = cleanInt(raw);
    const next: Partial<Record<GarmentSize, number>> = {};
    for (const sz of sizes) {
      const qty = sz === targetSize ? clean : cleanInt(value[sz]);
      if (qty > 0) next[sz] = qty;
    }
    onChange(next);
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-alora-border bg-alora-linen p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#14171A]">{label}</span>
        <div className="flex items-center gap-2">
          <span
            className={`font-mono text-xs font-semibold tabular-nums ${
              isOverTotal ? 'text-alora-danger-ink' : 'text-alora-navy'
            }`}
          >
            Total: {total} / {safeTotalCap} Pcs
          </span>
          {onFillAll ? (
            <button
              type="button"
              onClick={onFillAll}
              disabled={disabled || safeTotalCap <= 0}
              className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold text-alora-navy hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-45"
            >
              {fillAllLabel}
            </button>
          ) : null}
        </div>
      </div>

      {untypedLegacyNote ? (
        <p className="rounded-lg border border-alora-border bg-white px-2.5 py-1.5 text-xs text-[#334155]">
          {untypedLegacyNote}
        </p>
      ) : null}

      {sizes.length === 0 ? (
        <p className="rounded-lg border border-alora-border bg-white px-3 py-2 text-xs text-[#526071]">
          Belum ada ukuran aktif pada motif ini.
        </p>
      ) : (
        <div className={isSingle ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-1 gap-2.5 sm:grid-cols-2'}>
          {sizes.map((sz) => {
            const current = cleanInt(value[sz]);
            const cap = capsBySize ? cleanInt(capsBySize[sz]) : safeTotalCap;
            const otherTotal = Math.max(0, total - current);
            const quickMax = Math.max(0, Math.min(cap, safeTotalCap - otherTotal));
            const inputId = `${idPrefix}-${sz.toLowerCase()}`;
            const isOverSize = capsBySize !== undefined && current > cap;

            return (
              <div
                key={sz}
                className={`rounded-xl border bg-white p-2.5 shadow-2xs ${
                  isOverSize ? 'border-alora-danger-border' : 'border-alora-border'
                } ${isSingle ? 'flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between' : 'space-y-2'}`}
              >
                <div className="flex min-w-0 items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <label
                      htmlFor={inputId}
                      className="inline-flex min-w-9 shrink-0 items-center justify-center rounded-md border border-alora-border-strong bg-alora-navy px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-white"
                    >
                      {sz}
                    </label>
                    {capsBySize !== undefined ? (
                      <span
                        className={`whitespace-nowrap text-[0.6875rem] font-semibold tabular-nums ${
                          isOverSize ? 'text-alora-danger-ink' : 'text-[#334155]'
                        }`}
                      >
                        Sisa {cap} Pcs
                      </span>
                    ) : null}
                  </div>
                  {cap > 0 ? (
                    <button
                      type="button"
                      onClick={() => handleSizeChange(sz, quickMax)}
                      disabled={disabled || quickMax <= 0 || current === quickMax}
                      aria-label={`Isi maksimal ukuran ${sz}`}
                      className="inline-flex min-h-11 sm:min-h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-alora-border-strong bg-alora-linen px-2 py-0.5 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Maks
                    </button>
                  ) : null}
                </div>
                <NumericInput
                  id={inputId}
                  name={inputId}
                  value={current}
                  onChange={(nextVal) => handleSizeChange(sz, nextVal)}
                  min={0}
                  max={cap}
                  showStepper
                  disabled={disabled || (cap <= 0 && current <= 0)}
                  ariaLabel={`Jumlah ukuran ${sz} (Pcs)`}
                  className={isSingle ? 'sm:w-52 sm:shrink-0' : ''}
                  inputClassName={`rounded-xl font-semibold text-[#14171A] ${
                    isOverSize ? 'border-alora-danger-border' : 'border-alora-border-strong'
                  }`}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
