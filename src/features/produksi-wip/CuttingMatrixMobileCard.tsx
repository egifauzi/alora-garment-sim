import React from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { FabricMotif, GarmentSize, SpkMotifItem } from '../../types';
import { formatQty } from '../../utils/formatters';
import { SIZED_GARMENT_SIZES } from '../../utils/sizeBreakdownFormatters';
import { EntityThumbnail, NumericInput } from '../../components/shared';
import { formatZeroYardCuttingWarning, type CuttingSizeMode, type MotifMatrixDraft } from './cuttingMatrixHelpers';
import { CuttingMatrixRowActions } from './CuttingMatrixRowActions';
import { CuttingSizeModeSwitch, formatCuttingSizeModeLabel } from './CuttingSizeModeSwitch';

export interface CuttingMatrixMobileRow {
  sm: SpkMotifItem;
  mtf?: FabricMotif;
  draft: MotifMatrixDraft;
  sizeMode: CuttingSizeMode;
  assignedPcs: number;
  totalDraftPcs: number;
  totalCutPcs: number;
  netUsedYards?: number;
  savedSummary: string;
  currentPermak: number;
  rowLocked: boolean;
  isSavedLocked: boolean;
  isEditingSaved: boolean;
  isDirty: boolean;
}

export interface CuttingMatrixMobileCardProps {
  row: CuttingMatrixMobileRow;
  canWrite: boolean;
  isSubmitting: boolean;
  inMultiColumnGrid?: boolean;
  onUpdateSizeQty: (spkMotifId: string, size: GarmentSize, val: number) => void;
  onUpdatePermakMeters: (spkMotifId: string, val: number) => void;
  onRequestModeChange: (sm: SpkMotifItem, nextMode: CuttingSizeMode) => void;
  onStartEdit: (sm: SpkMotifItem) => void;
  onCancelEdit: (sm: SpkMotifItem) => void;
  onSave: (sm: SpkMotifItem) => void;
}

export const CuttingMatrixMobileCard: React.FC<CuttingMatrixMobileCardProps> = ({
  row,
  canWrite,
  isSubmitting,
  inMultiColumnGrid = false,
  onUpdateSizeQty,
  onUpdatePermakMeters,
  onRequestModeChange,
  onStartEdit,
  onCancelEdit,
  onSave,
}) => {
  const {
    sm, mtf, draft, sizeMode, assignedPcs, totalDraftPcs, totalCutPcs, netUsedYards, savedSummary,
    currentPermak, rowLocked, isSavedLocked, isEditingSaved, isDirty,
  } = row;
  const rowDisabled = !canWrite || rowLocked || isSavedLocked;
  const showZeroYardWarning = canWrite && !rowLocked && !isSavedLocked && totalDraftPcs > 0 && netUsedYards === 0;
  const modeLabel = formatCuttingSizeModeLabel(sizeMode);

  return (
    <div className="min-w-0 space-y-3 rounded-xl border border-alora-border bg-white p-3.5 shadow-2xs">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <EntityThumbnail
            src={mtf?.photoUrl}
            alt={mtf?.motifName ?? sm.motifId}
            fallbackCode={mtf?.motifCode}
            size="sm"
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#14171A]">
              {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : sm.motifId}
            </div>
            <div className="text-xs tabular-nums text-[#334155]">
              <span className="font-mono">{mtf?.motifCode}</span> • Permak {formatQty(currentPermak, 'm')}
            </div>
          </div>
        </div>
        {canWrite ? (
          <span className="shrink-0 whitespace-nowrap rounded-full bg-alora-navy px-2.5 py-1 text-xs font-bold tabular-nums text-white">
            {totalDraftPcs} Pcs
          </span>
        ) : (
          <div className="shrink-0 text-right">
            <div className="text-xs text-[#526071]">Total Potong</div>
            <div className="whitespace-nowrap text-xs font-bold tabular-nums text-[#14171A]">{totalCutPcs} Pcs</div>
          </div>
        )}
      </div>

      {canWrite && isSavedLocked ? (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-alora-success-border bg-alora-success-soft px-3 py-2 text-xs text-alora-success-ink">
          <div className="flex min-w-0 items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-alora-success" aria-hidden="true" />
            <div className="min-w-0 tabular-nums">
              <div className="font-semibold">Tersimpan: {totalCutPcs} Pcs</div>
              <div className="text-[0.6875rem] text-[#14171A]">{savedSummary}</div>
            </div>
          </div>
          <span className="shrink-0 rounded-md border border-alora-gold/60 bg-white px-2 py-0.5 text-[0.6875rem] font-semibold text-alora-navy">
            {modeLabel}
          </span>
        </div>
      ) : null}

      {canWrite ? (
        <>
          <CuttingSizeModeSwitch
            mode={sizeMode}
            disabled={rowDisabled || isSubmitting}
            assignedPcs={assignedPcs}
            isSavedLocked={isSavedLocked}
            onRequestModeChange={(nextMode) => onRequestModeChange(sm, nextMode)}
          />

          {sizeMode === 'all_size' ? (
            <div className="rounded-xl border border-alora-gold/65 bg-alora-linen p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <label htmlFor={`cut-mobile-${sm.id}-ALL`} className="block text-xs font-bold text-alora-navy">
                    All Size — Satu Ukuran
                  </label>
                  <p className="text-[0.6875rem] text-[#526071]">
                    Satu ukuran standar, bukan campur S–XL
                  </p>
                </div>
                <NumericInput
                  id={`cut-mobile-${sm.id}-ALL`}
                  name={`cutMobile_${sm.id}_ALL`}
                  value={draft.sizes.ALL ?? 0}
                  onChange={(v) => onUpdateSizeQty(sm.id, 'ALL', v)}
                  min={0}
                  align={isSavedLocked ? 'right' : 'center'}
                  showStepper={!isSavedLocked}
                  disabled={rowDisabled}
                  ariaLabel="Qty potong All Size (Pcs)"
                  className="w-full sm:w-44"
                  inputClassName="text-xs font-bold text-[#14171A]"
                />
              </div>
            </div>
          ) : (
            <div className={isSavedLocked ? 'grid grid-cols-2 gap-2' : inMultiColumnGrid ? 'grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-1' : 'grid grid-cols-1 gap-2 sm:grid-cols-2'}>
              {SIZED_GARMENT_SIZES.map((sz) => (
                <div
                  key={sz}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-alora-border bg-alora-linen px-3 py-2"
                >
                  <label htmlFor={`cut-mobile-${sm.id}-${sz}`} className="w-10 shrink-0 text-xs font-bold text-[#334155]">
                    {sz}
                  </label>
                  <NumericInput
                    id={`cut-mobile-${sm.id}-${sz}`}
                    name={`cutMobile_${sm.id}_${sz}`}
                    value={draft.sizes[sz] ?? 0}
                    onChange={(v) => onUpdateSizeQty(sm.id, sz, v)}
                    min={0}
                    align={isSavedLocked ? 'right' : 'center'}
                    showStepper={!isSavedLocked}
                    disabled={rowDisabled}
                    ariaLabel={`Qty potong ukuran ${sz}`}
                    className="flex-1"
                    inputClassName="text-xs font-bold text-[#14171A]"
                  />
                </div>
              ))}
            </div>
          )}

          <div className={inMultiColumnGrid ? 'flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between md:flex-col md:items-stretch' : 'flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between'}>
            <div className="flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label htmlFor={`cut-mobile-permak-${sm.id}`} className="text-xs font-semibold text-[#14171A]">
                  + Tambah Sisa Permak (m)
                </label>
                <span className="rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 text-[0.6875rem] font-semibold tabular-nums text-alora-navy">
                  Saldo: {formatQty(currentPermak, 'm')}
                </span>
              </div>
              <p className="text-[0.6875rem] text-[#526071]">
                Menambah ke saldo permak (kotak ukuran mengganti total potong).
              </p>
              <NumericInput
                id={`cut-mobile-permak-${sm.id}`}
                name={`cutMobilePermak_${sm.id}`}
                value={draft.permakMetersAdded}
                onChange={(v) => onUpdatePermakMeters(sm.id, v)}
                allowDecimal
                step={0.5}
                min={0}
                showStepper={!isSavedLocked}
                disabled={rowDisabled}
                ariaLabel="Tambah Sisa Permak (m)"
                inputClassName="rounded-xl text-xs font-bold text-[#14171A]"
              />
            </div>
            <CuttingMatrixRowActions
              rowLocked={rowLocked}
              isSavedLocked={isSavedLocked}
              isEditingSaved={isEditingSaved}
              isDirty={isDirty}
              isSubmitting={isSubmitting}
              layout="mobile"
              onStartEdit={() => onStartEdit(sm)}
              onCancelEdit={() => onCancelEdit(sm)}
              onSave={() => onSave(sm)}
            />
          </div>
          {showZeroYardWarning ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-alora-warning-border bg-alora-warning-soft px-3 py-2 text-xs font-medium text-alora-warning-ink"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-alora-warning" aria-hidden="true" />
              <span>{formatZeroYardCuttingWarning(totalDraftPcs)}</span>
            </div>
          ) : null}
        </>
      ) : (
        <div className="space-y-2">
          <span className="inline-flex rounded-md border border-alora-gold/60 bg-alora-linen px-2 py-0.5 text-[0.6875rem] font-semibold text-alora-navy">
            {modeLabel}
          </span>
          {sizeMode === 'all_size' ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs">
              <div>
                <div className="font-semibold text-alora-navy">All Size — Satu Ukuran</div>
                <div className="text-[0.6875rem] text-[#526071]">Satu ukuran standar, bukan campur S–XL</div>
              </div>
              <div className="font-bold tabular-nums text-[#14171A]">{sm.sizeCutBreakdown.ALL ?? 0} Pcs</div>
            </div>
          ) : (
            <div className="grid grid-cols-4 divide-x divide-alora-border rounded-xl border border-alora-border bg-alora-linen text-center">
              {SIZED_GARMENT_SIZES.map((sz) => (
                <div key={sz} className="px-2 py-2">
                  <div className="text-xs font-semibold text-[#334155]">{sz}</div>
                  <div className="mt-0.5 text-xs font-bold tabular-nums text-[#14171A]">
                    {sm.sizeCutBreakdown[sz] ?? 0}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
