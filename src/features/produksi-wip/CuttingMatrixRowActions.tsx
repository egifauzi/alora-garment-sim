import React from 'react';
import { Check, Lock, Pencil, Save, X } from 'lucide-react';

export interface CuttingMatrixRowActionsProps {
  rowLocked: boolean;
  isSavedLocked: boolean;
  isEditingSaved: boolean;
  isDirty: boolean;
  isSubmitting: boolean;
  layout: 'mobile' | 'desktop';
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
}

export const CuttingMatrixRowActions: React.FC<CuttingMatrixRowActionsProps> = ({
  rowLocked,
  isSavedLocked,
  isEditingSaved,
  isDirty,
  isSubmitting,
  layout,
  onStartEdit,
  onCancelEdit,
  onSave,
}) => {
  const isMobile = layout === 'mobile';

  if (rowLocked) {
    return (
      <button
        type="button"
        disabled
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-55 ${
          isMobile ? 'min-h-11 w-full sm:w-auto' : 'min-h-10'
        }`}
      >
        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Terkunci</span>
      </button>
    );
  }

  if (isSavedLocked) {
    return (
      <button
        type="button"
        disabled={isSubmitting}
        onClick={onStartEdit}
        className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-navy bg-white px-3.5 py-2 text-xs font-semibold text-alora-navy hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-55 ${
          isMobile ? 'min-h-11 w-full sm:w-auto' : 'min-h-10'
        }`}
      >
        <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Ubah / Koreksi</span>
      </button>
    );
  }

  const saveDisabled = !isDirty || isSubmitting;
  const saveLabel = isEditingSaved && !isDirty ? 'Tersimpan' : 'Simpan';
  const SaveIcon = isEditingSaved && !isDirty ? Check : Save;

  if (isEditingSaved) {
    return (
      <div
        className={
          isMobile
            ? 'grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto'
            : 'inline-flex items-center justify-end gap-1.5'
        }
      >
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onCancelEdit}
          className={
            isMobile
              ? 'inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-[#334155] hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-55 sm:px-3 sm:text-xs'
              : 'inline-flex min-h-10 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs font-semibold text-[#334155] hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-55'
          }
        >
          <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Batal</span>
        </button>
        <button
          type="button"
          disabled={saveDisabled}
          onClick={onSave}
          className={
            isMobile
              ? 'inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55 sm:px-3 sm:text-xs'
              : 'inline-flex min-h-10 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55'
          }
        >
          <SaveIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{saveLabel}</span>
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={saveDisabled}
      onClick={onSave}
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55 ${
        isMobile ? 'min-h-11 w-full sm:w-auto' : 'min-h-10'
      }`}
    >
      <SaveIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{saveLabel}</span>
    </button>
  );
};
