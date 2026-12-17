import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { GarmentSize, SpkMotifItem } from '../../types';
import { formatQty } from '../../utils/formatters';
import { EntityThumbnail, NumericInput } from '../../components/shared';
import type { CuttingMatrixMobileRow } from './CuttingMatrixMobileCard';
import { CuttingMatrixRowActions } from './CuttingMatrixRowActions';

export interface CuttingMatrixDesktopTableProps {
  rows: readonly CuttingMatrixMobileRow[];
  canWrite: boolean;
  visibleSizes: readonly GarmentSize[];
  isSubmitting: boolean;
  onUpdateSizeQty: (spkMotifId: string, size: GarmentSize, val: number) => void;
  onUpdatePermakMeters: (spkMotifId: string, val: number) => void;
  onStartEdit: (sm: SpkMotifItem) => void;
  onCancelEdit: (sm: SpkMotifItem) => void;
  onSave: (sm: SpkMotifItem) => void;
}

export const CuttingMatrixDesktopTable: React.FC<CuttingMatrixDesktopTableProps> = ({
  rows,
  canWrite,
  visibleSizes,
  isSubmitting,
  onUpdateSizeQty,
  onUpdatePermakMeters,
  onStartEdit,
  onCancelEdit,
  onSave,
}) => (
  <div className="hidden overflow-x-auto lg:block">
    <table className="w-full border-collapse text-left alora-type-table">
      <thead>
        <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
          <th className="px-4 py-2.5">Motif Kain</th>
          {visibleSizes.map((sz) => (
            <th key={sz} className="px-2 py-2.5 text-center">{sz}</th>
          ))}
          <th className="px-4 py-2.5 text-right">Total Potong</th>
          {canWrite && (
            <th className="px-4 py-2.5 text-right">
              <span className="block">+ Sisa Permak (m)</span>
              <span className="block text-[0.6875rem] font-normal text-white/80">Tambah baru</span>
            </th>
          )}
          {canWrite && <th className="px-4 py-2.5 text-right">Aksi</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-alora-border">
        {rows.map(({
          sm, mtf, draft, totalDraftPcs, totalCutPcs, savedSummary,
          currentPermak, rowLocked, isSavedLocked, isEditingSaved, isDirty,
        }) => {
          const rowDisabled = !canWrite || rowLocked || isSavedLocked;
          return (
            <tr key={sm.id} className="hover:bg-alora-linen">
              <td className="px-4 py-3">
                <div className="flex items-start gap-2.5">
                  <EntityThumbnail
                    src={mtf?.photoUrl}
                    alt={mtf?.motifName ?? sm.motifId}
                    fallbackCode={mtf?.motifCode}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#14171A]">
                      {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : sm.motifId}
                    </div>
                    <div className="text-xs tabular-nums text-[#334155]">
                      <span className="font-mono">{mtf?.motifCode}</span> • Target {sm.targetRolls} Roll • Permak {formatQty(currentPermak, 'm')}
                    </div>
                    {canWrite && isSavedLocked ? (
                      <div className="mt-1 inline-flex flex-wrap items-center gap-1 rounded-md border border-alora-success-border bg-alora-success-soft px-2 py-0.5 text-[0.6875rem] font-medium tabular-nums text-alora-success-ink">
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-alora-success" aria-hidden="true" />
                        <span>Tersimpan: {totalCutPcs} Pcs</span>
                        <span className="text-[#334155]">({savedSummary})</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              </td>
              {visibleSizes.map((sz) => (
                <td
                  key={sz}
                  className={
                    canWrite
                      ? 'px-1.5 py-2.5 text-center'
                      : 'px-2 py-2.5 text-center font-semibold tabular-nums text-[#14171A]'
                  }
                >
                  {canWrite ? (
                    <>
                      <label htmlFor={`cut-desktop-${sm.id}-${sz}`} className="sr-only">
                        Qty potong ukuran {sz}
                      </label>
                      <NumericInput
                        id={`cut-desktop-${sm.id}-${sz}`}
                        name={`cutDesktop_${sm.id}_${sz}`}
                        value={draft.sizes[sz] ?? 0}
                        onChange={(v) => onUpdateSizeQty(sm.id, sz, v)}
                        min={0}
                        align="right"
                        disabled={rowDisabled}
                        ariaLabel={`Qty potong ukuran ${sz}`}
                        className="mx-auto w-16"
                        inputClassName="sm:min-h-9 px-2 py-1.5 text-xs font-bold text-[#14171A]"
                      />
                    </>
                  ) : (
                    sm.sizeCutBreakdown[sz] ?? 0
                  )}
                </td>
              ))}
              <td
                className={`whitespace-nowrap px-4 py-2.5 text-right text-sm font-bold tabular-nums ${
                  canWrite ? 'text-alora-navy' : 'text-[#14171A]'
                }`}
              >
                {canWrite ? totalDraftPcs : totalCutPcs} Pcs
              </td>
              {canWrite && (
                <td className="px-4 py-2.5 text-right">
                  <label htmlFor={`cut-desktop-permak-${sm.id}`} className="sr-only">
                    Tambah Sisa Permak (m)
                  </label>
                  <NumericInput
                    id={`cut-desktop-permak-${sm.id}`}
                    name={`cutDesktopPermak_${sm.id}`}
                    value={draft.permakMetersAdded}
                    onChange={(v) => onUpdatePermakMeters(sm.id, v)}
                    allowDecimal
                    step={0.1}
                    min={0}
                    align="right"
                    disabled={rowDisabled}
                    ariaLabel="Tambah Sisa Permak (m)"
                    className="ml-auto w-20"
                    inputClassName="sm:min-h-9 px-2.5 py-1.5 text-xs font-bold text-[#14171A]"
                  />
                </td>
              )}
              {canWrite && (
                <td className="px-4 py-2.5 text-right">
                  <CuttingMatrixRowActions
                    rowLocked={rowLocked}
                    isSavedLocked={isSavedLocked}
                    isEditingSaved={isEditingSaved}
                    isDirty={isDirty}
                    isSubmitting={isSubmitting}
                    layout="desktop"
                    onStartEdit={() => onStartEdit(sm)}
                    onCancelEdit={() => onCancelEdit(sm)}
                    onSave={() => onSave(sm)}
                  />
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);
