import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { ActionResult, WasteLog } from '../../types';
import { formatQty, toWibDateKey } from '../../utils/formatters';
import { ConfirmDialog, MarqueeTextInput, NumericInput } from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';

export interface WasteSellModalProps {
  sellingWaste: WasteLog | null;
  onClose: () => void;
  onMarkWasteSold: (params: {
    wasteId: string;
    soldDate: string;
    soldAmountRp: number;
    buyerNotes?: string;
  }) => ActionResult;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

export const WasteSellModal: React.FC<WasteSellModalProps> = ({
  sellingWaste,
  onClose,
  onMarkWasteSold,
  onFeedback,
  afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [soldDate, setSoldDate] = useState<string>(() => toWibDateKey(new Date()));
  const [soldAmountRp, setSoldAmountRp] = useState<number>(0);
  const [soldBuyerNotes, setSoldBuyerNotes] = useState<string>('');
  const [confirmSoldOpen, setConfirmSoldOpen] = useState(false);

  const handleCloseSafe = () => {
    if (isSubmitting) return;
    clearSubmitError();
    setConfirmSoldOpen(false);
    onClose();
  };

  useModalDialogA11y({
    open: Boolean(sellingWaste),
    containerRef: dialogRef,
    onClose: handleCloseSafe,
    locked: isSubmitting,
  });

  useEffect(() => {
    if (sellingWaste) {
      setSoldDate(toWibDateKey(new Date()));
      setSoldAmountRp(0);
      setSoldBuyerNotes(sellingWaste.buyerNotes ?? '');
      setConfirmSoldOpen(false);
      clearSubmitError();
    }
  }, [sellingWaste?.id, clearSubmitError]);

  const handleConfirmSellWaste = () => {
    if (!sellingWaste) return;
    runConfirmedMutation({
      mutate: () =>
        onMarkWasteSold({
          wasteId: sellingWaste.id,
          soldDate,
          soldAmountRp: Math.max(0, Math.round(soldAmountRp)),
          buyerNotes: soldBuyerNotes.trim() || undefined,
        }),
      onConfirmed: (res) => {
        setConfirmSoldOpen(false);
        onClose();
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => {
        onFeedback({ ok: false, text: msg });
      },
    });
  };

  return (
    <>
      {sellingWaste && (
        <div
          className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Catat Penjualan Waste / Majun"
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            className="alora-modal-enter max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-navy px-4 py-3 text-white sm:px-5">
              <h3 className="font-display text-base font-semibold leading-snug tracking-[-0.015em] text-white">
                Catat Penjualan Waste / Majun
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleCloseSafe}
                aria-label="Tutup form penjualan waste"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-55"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (isSubmitting) return;
                clearSubmitError();
                setConfirmSoldOpen(true);
              }}
              className="space-y-3.5 p-4 sm:p-5"
            >
              <div className="rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2.5 text-xs tabular-nums text-[#14171A]">
                Berat Karung: <strong>{formatQty(sellingWaste.weightKg, 'Kg')}</strong>
              </div>
              <div>
                <label htmlFor="waste-sold-date" className="mb-1 block text-xs font-semibold text-[#14171A]">
                  Tanggal Terjual (WIB)
                </label>
                <input
                  id="waste-sold-date"
                  name="wasteSoldDate"
                  type="date"
                  autoComplete="off"
                  required
                  value={soldDate}
                  onChange={(e) => setSoldDate(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs tabular-nums text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="waste-sold-amount" className="mb-1 block text-xs font-semibold text-[#14171A]">
                  Nominal Setoran Tunai ke Finance
                </label>
                <NumericInput
                  id="waste-sold-amount"
                  name="wasteSoldAmountRp"
                  value={soldAmountRp}
                  onChange={setSoldAmountRp}
                  min={0}
                  step={500}
                  formatThousands
                  required
                  ariaLabel="Nominal Setoran Tunai ke Finance"
                  inputClassName="rounded-xl font-bold text-[#14171A]"
                />
              </div>
              <div>
                <label htmlFor="waste-sold-buyer" className="mb-1 block text-xs font-semibold text-[#14171A]">
                  Pembeli / Pengepul
                </label>
                <MarqueeTextInput
                  id="waste-sold-buyer"
                  name="wasteBuyerNotes"
                  type="text"
                  autoComplete="off"
                  value={soldBuyerNotes}
                  onChange={(e) => setSoldBuyerNotes(e.target.value)}
                  placeholder="Contoh: Pengepul Majun Kawalu"
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
              </div>
              <div className="grid w-full grid-cols-2 gap-1.5 pt-2 sm:flex sm:w-auto sm:justify-end sm:gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleCloseSafe}
                  className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-[#334155] disabled:cursor-not-allowed disabled:opacity-55 sm:px-4 sm:text-xs"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45 sm:px-5 sm:text-xs"
                >
                  Simpan Terjual
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmSoldOpen}
        title="Konfirmasi Penjualan Waste?"
        description="Status karung ditandai Terjual dan setoran diteruskan ke buku Finance."
        details={
          sellingWaste
            ? [
                { label: 'Berat Waste', value: formatQty(sellingWaste.weightKg, 'Kg') },
                { label: 'Tanggal Terjual', value: soldDate },
                { label: 'Pembeli', value: soldBuyerNotes || '-' },
              ]
            : []
        }
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onConfirm={handleConfirmSellWaste}
        onCancel={() => {
          if (isSubmitting) return;
          clearSubmitError();
          setConfirmSoldOpen(false);
        }}
      />
    </>
  );
};
