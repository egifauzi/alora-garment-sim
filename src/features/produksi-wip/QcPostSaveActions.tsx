import React from 'react';
import { PackageCheck, Printer } from 'lucide-react';

export interface QcPostSaveActionsProps {
  printableBatchCount: number;
  canPrintQr: boolean;
  onPrint: () => void;
  labelMotifId: string | null;
  onOpenLabelTab?: (spkMotifId: string) => void;
  hasNextPending: boolean;
  onPickNext: () => void;
}

const SECONDARY_BTN =
  'inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs font-semibold text-alora-navy hover:bg-alora-linen';

/** Tombol lanjutan setelah hasil Final QC tersimpan. */
export const QcPostSaveActions: React.FC<QcPostSaveActionsProps> = ({
  printableBatchCount, canPrintQr, onPrint, labelMotifId, onOpenLabelTab, hasNextPending, onPickNext,
}) => (
  <div className="flex flex-wrap items-center gap-2">
    {canPrintQr && printableBatchCount > 0 ? (
      <button type="button" onClick={onPrint} className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light">
        <Printer className="h-3.5 w-3.5 text-alora-gold-light" /> Cetak Label Hasil QC ({printableBatchCount})
      </button>
    ) : null}
    {labelMotifId && onOpenLabelTab ? (
      <button type="button" onClick={() => onOpenLabelTab(labelMotifId)} className={SECONDARY_BTN}>
        <PackageCheck className="h-3.5 w-3.5 text-alora-navy" /> Buka Label FG &amp; Reject
      </button>
    ) : null}
    {hasNextPending ? (
      <button type="button" onClick={onPickNext} className={SECONDARY_BTN}>
        Pilih Garapan Berikutnya
      </button>
    ) : null}
  </div>
);
