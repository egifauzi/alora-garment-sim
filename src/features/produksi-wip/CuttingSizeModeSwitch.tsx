import React from 'react';
import { Lock } from 'lucide-react';
import type { CuttingSizeMode } from './cuttingMatrixHelpers';

export interface CuttingSizeModeSwitchProps {
  mode: CuttingSizeMode;
  disabled: boolean;
  assignedPcs: number;
  isSavedLocked: boolean;
  compact?: boolean;
  onRequestModeChange: (nextMode: CuttingSizeMode) => void;
}

export function formatCuttingSizeModeLabel(mode: CuttingSizeMode): string {
  return mode === 'all_size' ? 'All Size (1 Ukuran)' : 'Seri S–XL';
}

export const CuttingSizeModeSwitch: React.FC<CuttingSizeModeSwitchProps> = ({
  mode,
  disabled,
  assignedPcs,
  isSavedLocked,
  compact = false,
  onRequestModeChange,
}) => {
  const hasAssigned = assignedPcs > 0;
  const switchLocked = disabled || hasAssigned;

  const btnCls = (active: boolean) =>
    `inline-flex min-w-0 items-center justify-center whitespace-nowrap rounded-lg font-semibold transition-colors ${
      compact ? 'min-h-11 lg:min-h-8 px-2 text-[0.6875rem]' : 'min-h-11 px-2.5 text-[0.6875rem] sm:min-h-9 sm:px-3 sm:text-xs'
    } ${
      active
        ? 'bg-alora-navy text-white shadow-2xs ring-1 ring-alora-gold/50'
        : 'text-alora-navy hover:bg-white'
    } ${switchLocked && !active ? 'cursor-not-allowed opacity-55' : ''} ${
      disabled && active ? 'cursor-not-allowed opacity-85' : ''
    }`;

  return (
    <div className={compact ? 'mt-1.5 space-y-1' : 'space-y-1.5'}>
      <div
        role="group"
        aria-label="Mode ukuran potong"
        className={`grid grid-cols-2 gap-1 rounded-xl border border-alora-gold/65 bg-alora-linen p-0.5 ${
          compact ? 'max-w-[16.5rem]' : 'w-full sm:inline-grid sm:w-auto'
        }`}
      >
        <button
          type="button"
          aria-pressed={mode === 'sized'}
          disabled={disabled || (hasAssigned && mode !== 'sized')}
          onClick={() => {
            if (mode !== 'sized') onRequestModeChange('sized');
          }}
          className={btnCls(mode === 'sized')}
        >
          Seri S–XL
        </button>
        <button
          type="button"
          aria-pressed={mode === 'all_size'}
          disabled={disabled || (hasAssigned && mode !== 'all_size')}
          onClick={() => {
            if (mode !== 'all_size') onRequestModeChange('all_size');
          }}
          className={btnCls(mode === 'all_size')}
        >
          All Size (1 Ukuran)
        </button>
      </div>
      {hasAssigned && !isSavedLocked ? (
        <p className="flex items-start gap-1 text-[0.6875rem] font-medium text-alora-warning-ink">
          <Lock className="mt-0.5 h-3 w-3 shrink-0 text-alora-warning" aria-hidden="true" />
          <span>
            Mode ukuran terkunci ({assignedPcs} Pcs sudah dibagi jahit). Kosongkan atau sesuaikan garapan jahit terlebih dahulu untuk mengganti mode.
          </span>
        </p>
      ) : null}
    </div>
  );
};
