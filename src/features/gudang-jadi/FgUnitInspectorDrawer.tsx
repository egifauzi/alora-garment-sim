import React from 'react';
import { Search, X } from 'lucide-react';
import { EntityThumbnail, StatusBadge } from '../../components/shared';
import type {
  FgTrackingMode,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  GarmentGrade,
} from '../../types';
import { FG_UNIT_STATUS_META } from './fgUiHelpers';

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
}) => (
  <div className="flex flex-col gap-3 border-b border-alora-border bg-alora-linen p-4 lg:flex-row lg:items-center lg:justify-between">
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#334155]" />
        <input
          type="text"
          value={search}
          onChange={(e) => onChangeSearch(e.target.value)}
          placeholder="Cari Batch QR, SPK, model..."
          aria-label="Cari batch QR, SPK, atau model"
          className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white py-2 pr-3 pl-9 text-xs text-[#14171A] lg:w-60"
        />
      </div>

      <select
        value={gradeFilter}
        onChange={(e) => onChangeGradeFilter(e.target.value as GarmentGrade | 'ALL')}
        aria-label="Filter grade barang jadi"
        className="appearance-none min-h-11 sm:min-h-10 min-w-0 rounded-xl border border-alora-border-strong bg-white py-2 pr-9 pl-3 text-xs font-medium text-[#14171A]"
      >
        <option value="ALL">Semua Grade (A &amp; B)</option>
        <option value="A">Grade A (Utama)</option>
        <option value="B">Grade B (Turun Kelas)</option>
      </select>

      <select
        value={modeFilter}
        onChange={(e) => onChangeModeFilter(e.target.value as FgTrackingMode | 'ALL')}
        aria-label="Filter metode pelacakan"
        className="appearance-none min-h-11 sm:min-h-10 min-w-0 rounded-xl border border-alora-border-strong bg-white py-2 pr-9 pl-3 text-xs font-medium text-[#14171A]"
      >
        <option value="ALL">Per Batch &amp; Per Pcs</option>
        <option value="batch">Mode Per Batch (Karung)</option>
        <option value="per_pcs">Mode Per Pcs (Polybag)</option>
      </select>
    </div>

    {canWrite ? (
      <div className="flex items-center gap-2 text-xs">
        <label htmlFor="fg-rack-input" className="font-semibold text-[#334155]">
          Rak Simpan:
        </label>
        <input
          id="fg-rack-input"
          type="text"
          value={rackInput}
          onChange={(e) => onChangeRackInput(e.target.value.toUpperCase())}
          className="min-h-11 sm:min-h-10 w-28 rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs uppercase text-[#14171A]"
        />
      </div>
    ) : null}
  </div>
);

interface FgUnitInspectorDrawerProps {
  batch: FinishedGoodsBatch | null;
  units: FinishedGoodsUnit[];
  modelPhotoUrl?: string;
  modelName?: string;
  modelCode?: string;
  motifPhotoUrl?: string;
  motifName?: string;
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
  onClose,
}) => {
  if (!batch) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end p-0 sm:static sm:z-auto sm:block sm:bg-transparent sm:backdrop-blur-none"
    >
      <div className="alora-modal-enter max-h-[85vh] w-full overflow-y-auto rounded-t-2xl border border-alora-border-strong bg-white p-4 shadow-xl sm:max-h-none sm:rounded-2xl sm:p-5 sm:shadow-2xs">
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-alora-border pb-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <EntityThumbnail
              src={modelPhotoUrl}
              alt={modelName ?? batch.batchQr}
              secondarySrc={motifPhotoUrl}
              secondaryAlt={motifName}
              fallbackCode={modelCode ?? batch.batchQr}
              size="sm"
            />
            <div className="min-w-0">
              <div className="font-display text-xs font-bold text-[#14171A] sm:text-sm">
                Daftar Polybag Satuan —{' '}
                <span className="font-mono text-alora-navy">{batch.batchQr}</span> (
                {units.length} Pcs)
              </div>
              {modelName || motifName ? (
                <div className="truncate text-[11px] text-[#334155]">
                  {[modelName, motifName].filter(Boolean).join(' • ')}
                </div>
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
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5">
          {units.map((unit) => {
            const uMeta = FG_UNIT_STATUS_META[unit.status];
            return (
              <div
                key={unit.id}
                className="flex items-center justify-between rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-mono font-bold text-[#14171A]">
                    {unit.unitQr}
                  </div>
                  <div className="text-[11px] text-[#334155]">
                    Ukuran {unit.sizeLabel}
                  </div>
                </div>
                <StatusBadge label={uMeta.label} tone={uMeta.tone} />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
