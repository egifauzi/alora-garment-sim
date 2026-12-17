import React from 'react';
import { MarqueeTextInput } from '../../components/shared';

export interface QcOversizeReasonFieldProps {
  value: string;
  disabled: boolean;
  onChange: (next: string) => void;
}

export const QcOversizeReasonField: React.FC<QcOversizeReasonFieldProps> = ({
  value,
  disabled,
  onChange,
}) => (
  <div>
    <label
      htmlFor="final-qc-oversize-reason"
      className="mb-1 block text-xs font-semibold text-alora-warning-ink"
    >
      Alasan singkat (opsional)
    </label>
    <MarqueeTextInput
      id="final-qc-oversize-reason"
      name="qcOversizeReason"
      type="text"
      autoComplete="off"
      maxLength={160}
      disabled={disabled}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Contoh: tukar bundel ukuran di meja jahit"
      className="min-h-11 w-full rounded-xl border border-alora-warning-border bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60"
    />
  </div>
);
