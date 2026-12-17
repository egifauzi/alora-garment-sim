import React from 'react';
import { Plus } from 'lucide-react';

export interface CreateSpkHeaderActionsProps {
  onOpenNewModelModal: () => void;
  onCancel?: () => void;
}

export const CreateSpkHeaderActions: React.FC<CreateSpkHeaderActionsProps> = ({ onOpenNewModelModal, onCancel }) => (
  <div className="alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2">
    <button
      type="button"
      onClick={onOpenNewModelModal}
      className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-navy bg-white px-2 py-2 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-stone sm:px-3.5 sm:text-xs"
    >
      <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Model Baru
    </button>
    {onCancel && (
      <button
        type="button"
        onClick={onCancel}
        className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-[#334155] hover:bg-alora-stone sm:px-3.5 sm:text-xs"
      >
        Tutup Form
      </button>
    )}
  </div>
);
