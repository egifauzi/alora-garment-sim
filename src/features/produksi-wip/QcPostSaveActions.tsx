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
  'inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-center text-[0.6875rem] font-semibold leading-tight text-alora-navy hover:bg-alora-linen sm:min-h-9 sm:whitespace-nowrap sm:px-3.5 sm:text-xs';

/** Tombol lanjutan setelah hasil Final QC tersimpan. */
export const QcPostSaveActions: React.FC<QcPostSaveActionsProps> = ({
  printableBatchCount, canPrintQr, onPrint, labelMotifId, onOpenLabelTab, hasNextPending, onPickNext,
}) => (
  <div className="alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2">
    {canPrintQr && printableBatchCount > 0 ? (
      <button type="button" onClick={onPrint} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light sm:min-h-9 sm:px-3.5 sm:text-xs">
        <Printer className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" /> {printableBatchCount > 1 ? `Cetak QR (${printableBatchCount})` : 'Cetak QR'}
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
