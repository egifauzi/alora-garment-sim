import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, Edit3, X } from 'lucide-react';
import { ConfirmDialog, EntityThumbnail, MarqueeTextInput, NumericInput } from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type ActionResult, type UserProfile } from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';

export interface RollPriceCorrectionTarget {
  label: string;
  supplierName: string;
  arrivalDateLabel: string;
  rollIds: string[];
  currentPriceRp: number;
  photoUrl?: string;
  motifCode?: string;
  locationSummary?: string;
  totalYards?: number;
}

interface RollPriceCorrectionModalProps {
  target: RollPriceCorrectionTarget | null;
  currentUser: UserProfile;
  showWarehouse?: boolean;
  onCorrect: (params: { rollIds: string[]; newPricePerYardRp: number; reason?: string }) => ActionResult;
  onFeedback: (res: ActionResult<unknown>) => void;
  onClose: () => void;
}

export const RollPriceCorrectionModal: React.FC<RollPriceCorrectionModalProps> = ({
  target, currentUser, showWarehouse, onCorrect, onFeedback, onClose,
}) => {
  const optionalStore = useOptionalAloraStore();
  const showWh = showWarehouse ?? (optionalStore ? isMultiWarehouseEnabled(optionalStore.companySettings) : true);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(optionalStore?.afterServerConfirm);
  const [newPriceRp, setNewPriceRp] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!target) return;
    setNewPriceRp(null);
    setReason('');
    setErrorMsg(null);
    clearSubmitError();
    setConfirmOpen(false);
  }, [target, clearSubmitError]);

  const handleSafeClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  useModalDialogA11y({
    open: target !== null,
    containerRef: dialogRef,
    onClose: handleSafeClose,
    locked: confirmOpen || isSubmitting,
  });

  if (!target) return null;

  const handleRequestConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    if (newPriceRp === null || !Number.isFinite(newPriceRp) || newPriceRp <= 0) {
      setErrorMsg('Masukkan harga koreksi per yard lebih dari Rp 0.');
      return;
    }
    clearSubmitError();
    setConfirmOpen(true);
  };

  const handleConfirmExecute = () => {
    if (newPriceRp === null || !Number.isFinite(newPriceRp) || newPriceRp <= 0) return;
    const priceToSave = newPriceRp;
    const cleanReason = reason.trim() || undefined;
    runConfirmedMutation({
      mutate: () =>
        onCorrect({
          rollIds: target.rollIds,
          newPricePerYardRp: priceToSave,
          reason: cleanReason,
        }),
      onConfirmed: (res) => {
        setErrorMsg(null);
        setConfirmOpen(false);
        onFeedback(res);
        onClose();
      },
      onRejected: (message) => {
        setErrorMsg(message);
      },
    });
  };

  const confirmDetails = [
    { label: 'Motif Kain', value: target.label },
    { label: 'Supplier & Tgl Masuk', value: `${target.supplierName} • ${target.arrivalDateLabel}` },
    { label: 'Jumlah Roll', value: `${target.rollIds.length} Roll${target.totalYards ? ` (${formatQty(target.totalYards, 'yd')})` : ''}` },
    ...(target.locationSummary ? [{ label: 'Sebaran Roll', value: target.locationSummary }] : []),
    { label: 'Harga Lama', value: `${formatRp(target.currentPriceRp, currentUser)} / yd` },
    { label: 'Harga Baru', value: `${formatRp(newPriceRp ?? 0, currentUser)} / yd` },
    ...(reason.trim() ? [{ label: 'Alasan Koreksi', value: reason.trim() }] : []),
  ];

  return (
    <>
      <div
        className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          className="alora-modal-enter max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
        >
          <div className="flex items-start justify-between gap-3 border-b border-alora-border bg-alora-linen px-5 py-4">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-alora-border bg-white text-alora-navy">
                <Edit3 className="h-4 w-4" />
              </div>
              <div>
                <h3 id={titleId} className="font-display text-base font-bold text-[#14171A]">Koreksi Harga Faktur Kain</h3>
                <p className="mt-0.5 text-xs text-alora-muted">
                  Perbarui harga per yard untuk kiriman roll terkonfirmasi beserta catatan audit.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSafeClose}
              aria-label="Tutup modal koreksi harga"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-alora-border bg-white text-[#334155] hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-55"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleRequestConfirm} className="space-y-4 p-5">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="rounded-xl border border-alora-border bg-alora-linen p-3.5 text-xs">
              <div className="flex items-start gap-2.5">
                <EntityThumbnail
                  src={target.photoUrl}
                  alt={target.label}
                  fallbackCode={target.motifCode}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-[#14171A]">{target.label}</div>
                  <div className="mt-1 text-xs tabular-nums text-[#334155]">
                    Supplier: {target.supplierName} • Tgl Masuk: {target.arrivalDateLabel} • {target.rollIds.length} roll
                    {target.totalYards ? ` (${formatQty(target.totalYards, 'yd')})` : ''}
                  </div>
                  {target.locationSummary ? (
                    <div className="mt-1.5 inline-flex rounded-md border border-alora-border bg-white px-2 py-0.5 text-xs font-medium tabular-nums text-[#14171A]">
                      {target.locationSummary}
                    </div>
                  ) : null}
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-alora-border pt-2">
                <span className="text-alora-muted">Harga Lama / Yard</span>
                <span className="font-bold tabular-nums text-alora-navy">
                  {formatRp(target.currentPriceRp, currentUser)}
                </span>
              </div>
              {target.totalYards && newPriceRp && newPriceRp > 0 ? (
                <div className="mt-1.5 flex items-center justify-between border-t border-alora-border pt-1.5 tabular-nums">
                  <span className="text-alora-muted">Valuasi Lot</span>
                  <span className="font-semibold text-[#14171A]">
                    {formatRp(target.totalYards * target.currentPriceRp, currentUser)} → {formatRp(target.totalYards * newPriceRp, currentUser)}
                  </span>
                </div>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-alora-border pt-2 text-xs text-alora-muted">
                <span>{showWh ? 'Memperbarui seluruh roll lintas gudang & HPP SPK serentak.' : 'Memperbarui seluruh roll & HPP SPK serentak.'}</span>
              </div>
            </div>

            <div>
              <label htmlFor="roll-correction-price" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                Harga Baru / Yard (Rp) *
              </label>
              <NumericInput
                id="roll-correction-price"
                name="newPricePerYardRp"
                formatThousands min={1} allowEmpty
                value={newPriceRp}
                onChange={(next) => { setErrorMsg(null); setNewPriceRp(next); }}
                onChangeNullable={(next) => { setErrorMsg(null); setNewPriceRp(next); }}
                placeholder="Masukkan harga baru per yard"
                ariaLabel="Harga Baru per Yard Rp"
                inputClassName="rounded-xl bg-white px-3.5 text-xs"
              />
            </div>

            <div>
              <label htmlFor="roll-correction-reason" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                Alasan Koreksi (Opsional)
              </label>
              <MarqueeTextInput
                id="roll-correction-reason"
                name="correctionReason"
                type="text"
                autoComplete="off"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="cth: Revisi nota supplier / salah ketik faktur awal"
                className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 pt-1 sm:flex sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSafeClose}
                className="min-h-11 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-55"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-11 min-w-0 rounded-xl bg-alora-navy px-3 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55 sm:px-4"
              >
                Lanjut Konfirmasi
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Terapkan Koreksi Harga Faktur?"
        description={`Harga roll akan diubah dari ${formatRp(target.currentPriceRp, currentUser)} menjadi ${formatRp(newPriceRp ?? 0, currentUser)} per yard dan otomatis memperbarui valuasi serta HPP seri terkait.`}
        confirmLabel="Simpan Koreksi"
        details={confirmDetails}
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onConfirm={handleConfirmExecute}
        onCancel={() => {
          if (isSubmitting) return;
          clearSubmitError();
          setConfirmOpen(false);
        }}
      />
    </>
  );
};
