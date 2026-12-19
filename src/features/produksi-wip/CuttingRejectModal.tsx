import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertOctagon, QrCode, X } from 'lucide-react';
import type { ActionResult, FabricMotif, FabricRoll, ProductionSpk } from '../../types';
import { formatQty, normalizeQrPayload } from '../../utils/formatters';
import { buildKnownQrCatalogSet, classifyUnmatchedQrFailure, isKnownCatalogQr } from '../../utils/scanSoundClassifier';
import { ConfirmDialog, EntityThumbnail, MarqueeTextInput, NumericInput, ScannerModal, StatusBadge } from '../../components/shared';
import type { ScannerSelectableItem } from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { describeFabricRollState, padRollNum } from '../gudang-kain/fabricUiHelpers';

export interface CuttingRejectModalProps {
  canWrite: boolean;
  scannerOpen: boolean;
  selectedRoll: FabricRoll | null;
  fabricRolls: FabricRoll[];
  fabricMotifs: FabricMotif[];
  spks: ProductionSpk[];
  onCloseScanner: () => void;
  onSelectRollForReject: (roll: FabricRoll | null) => void;
  onFlagDefectiveRoll: (params: {
    qrCode: string;
    yardReturned: number;
    defectReason: string;
  }) => ActionResult<FabricRoll>;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

const DEFECT_PRESETS = ['Belang', 'Sobek Pabrik', 'Cacat Cetak', 'Noda Oli Tenun'];

export const CuttingRejectModal: React.FC<CuttingRejectModalProps> = ({
  canWrite,
  scannerOpen,
  selectedRoll,
  fabricRolls,
  fabricMotifs,
  spks,
  onCloseScanner,
  onSelectRollForReject,
  onFlagDefectiveRoll,
  onFeedback,
  afterServerConfirm,
}) => {
  const store = useOptionalAloraStore();
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [yardReturned, setYardReturned] = useState<number>(0);
  const [defectCategory, setDefectCategory] = useState<string>('Belang');
  const [customNote, setCustomNote] = useState<string>('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleCloseModal = () => {
    if (isSubmitting) return;
    clearSubmitError();
    setConfirmOpen(false);
    onSelectRollForReject(null);
  };

  useModalDialogA11y({
    open: Boolean(selectedRoll),
    containerRef: dialogRef,
    onClose: handleCloseModal,
    locked: isSubmitting,
  });

  useEffect(() => {
    if (selectedRoll) {
      setYardReturned(selectedRoll.yardInitial);
      setDefectCategory('Belang');
      setCustomNote('');
      setLocalError(null);
      setConfirmOpen(false);
      clearSubmitError();
    }
  }, [selectedRoll?.id, clearSubmitError]);

  const knownCatalogQrs = useMemo(
    () =>
      buildKnownQrCatalogSet({
        fabricRolls,
        fgBatches: store?.fgBatches,
        fgUnits: store?.fgUnits,
        inventoryItems: store?.inventoryItems,
      }),
    [fabricRolls, store?.fgBatches, store?.fgUnits, store?.inventoryItems],
  );

  const validateCuttingRollQr = (qrRaw: string) => {
    const qr = normalizeQrPayload(qrRaw);
    const roll = fabricRolls.find((r) => normalizeQrPayload(r.qrCode) === qr);
    if (!roll) {
      const swapped = isKnownCatalogQr(qr, knownCatalogQrs);
      return {
        valid: false,
        failureKind: classifyUnmatchedQrFailure(qr, knownCatalogQrs),
        errorMessage: swapped ? `Kode QR ${qr} bukan Roll Kain Mentah.` : `QR Roll ${qr} tidak terdaftar.`,
      };
    }
    if (roll.status !== 'issued_to_cutting' && roll.status !== 'consumed_in_spk') {
      return {
        valid: false,
        failureKind: 'wrong_item' as const,
        errorMessage: describeFabricRollState(roll, spks, []),
      };
    }
    const mtf = fabricMotifs.find((m) => m.id === roll.motifId);
    return { valid: true, label: `${mtf?.motifName ?? roll.motifId} (${roll.yardInitial} yd)` };
  };

  const selectableCuttingRolls = useMemo<ScannerSelectableItem[]>(
    () =>
      fabricRolls
        .filter((r) => r.status === 'issued_to_cutting' || r.status === 'consumed_in_spk')
        .map((r) => {
          const mtf = fabricMotifs.find((m) => m.id === r.motifId);
          const spkObj = r.spkId ? spks.find((s) => s.id === r.spkId) : undefined;
          return {
            qrCode: r.qrCode,
            title: `${mtf?.motifCode ?? r.motifId} — ${mtf?.motifName ?? r.motifId} (${padRollNum(r.rollNumber)})`,
            subtitle: `${spkObj?.spkCode ?? 'Meja Gelar'} • ${r.supplierName}`,
            metaRight: `${formatQty(r.yardInitial, 'Yd')}`,
            thumbnailSrc: mtf?.photoUrl,
            thumbnailAlt: mtf?.motifName,
            thumbnailColorHint: mtf?.colorVariant,
            showThumbnail: true,
          };
        }),
    [fabricRolls, fabricMotifs, spks],
  );

  const handleScannedSingle = (qrCodes: string[]) => {
    const code = normalizeQrPayload(qrCodes[0] ?? '');
    const roll = fabricRolls.find((r) => normalizeQrPayload(r.qrCode) === code);
    onCloseScanner();
    if (roll) onSelectRollForReject(roll);
  };

  const motif = selectedRoll ? fabricMotifs.find((m) => m.id === selectedRoll.motifId) : undefined;
  const spk = selectedRoll?.spkId ? spks.find((s) => s.id === selectedRoll.spkId) : undefined;
  const finalReason = customNote.trim() ? `${defectCategory} — ${customNote.trim()}` : defectCategory;
  const yardUsedPreview = selectedRoll
    ? Math.max(0, Number((selectedRoll.yardInitial - yardReturned).toFixed(2)))
    : 0;

  const handleSubmitReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || !selectedRoll || isSubmitting) return;
    if (!Number.isFinite(yardReturned) || yardReturned <= 0 || yardReturned > selectedRoll.yardInitial) {
      setLocalError(`Yard diretur wajib 0.1 s/d ${selectedRoll.yardInitial} yard.`);
      return;
    }
    setLocalError(null);
    clearSubmitError();
    setConfirmOpen(true);
  };

  const handleConfirmReject = () => {
    if (!selectedRoll) return;
    runConfirmedMutation({
      mutate: () =>
        onFlagDefectiveRoll({
          qrCode: selectedRoll.qrCode,
          yardReturned: Number(yardReturned.toFixed(2)),
          defectReason: finalReason,
        }),
      onConfirmed: (res) => {
        setConfirmOpen(false);
        setLocalError(null);
        onSelectRollForReject(null);
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => {
        setLocalError(msg);
        onFeedback({ ok: false, text: msg });
      },
    });
  };

  return (
    <>
      <ScannerModal
        open={scannerOpen}
        title="Scan Kain Reject / Cacat Pabrik"
        subtitle="Khusus roll cacat di Meja Gelar (Kain Oke tidak perlu scan ulang)"
        mode="single"
        successTone="scan_quarantine"
        validateCode={validateCuttingRollQr}
        selectableItems={selectableCuttingRolls}
        onCommitBatch={handleScannedSingle}
        onClose={onCloseScanner}
      />

      {selectedRoll && (
        <div
          className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Retur Roll Cacat ke Rak Retur"
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            className="alora-modal-enter max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-danger-hover px-4 py-3 text-white sm:px-5">
              <div className="flex items-center gap-2">
                <AlertOctagon className="h-4 w-4 shrink-0 text-alora-warning-on-dark" />
                <h3 className="font-display text-base font-semibold leading-snug tracking-[-0.015em] text-white">Retur Roll Cacat ke Rak Retur</h3>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleCloseModal}
                aria-label="Tutup form retur roll cacat"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-alora-danger-on-dark hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-55"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReject} className="space-y-4 p-4 sm:p-5">
              <div className="flex items-start gap-3 rounded-xl border border-alora-border bg-alora-linen p-3.5 text-xs">
                <EntityThumbnail
                  size="sm"
                  src={motif?.photoUrl}
                  alt={motif?.motifName ?? selectedRoll.motifId}
                  fallbackCode={motif?.motifCode}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold tabular-nums text-[#14171A]">
                      <QrCode className="h-3.5 w-3.5 text-alora-navy" />
                      <span className="font-mono">{selectedRoll.qrCode}</span> (#R{selectedRoll.rollNumber})
                    </span>
                    {spk && <StatusBadge label={spk.spkCode} tone="navy" mono />}
                  </div>
                  <div className="mt-1 font-semibold text-[#14171A]">
                    {motif ? <><span className="font-mono">{motif.motifCode}</span> — {motif.motifName} ({motif.colorVariant})</> : selectedRoll.motifId}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs tabular-nums text-[#334155]">
                    <span>{selectedRoll.supplierName}</span>
                    <span>Awal: {formatQty(selectedRoll.yardInitial, 'yd')}</span>
                  </div>
                </div>
              </div>

              {localError && (
                <div role="alert" className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink">
                  {localError}
                </div>
              )}

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="cutting-reject-yard" className="text-xs font-semibold text-[#14171A]">Yard Diretur</label>
                  <button
                    type="button"
                    onClick={() => setYardReturned(selectedRoll.yardInitial)}
                    className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-semibold tabular-nums text-[#14171A]"
                  >
                    1 Roll Utuh ({selectedRoll.yardInitial} yd)
                  </button>
                </div>
                <NumericInput
                  id="cutting-reject-yard"
                  name="yardReturned"
                  value={yardReturned}
                  onChange={setYardReturned}
                  allowDecimal
                  step={0.5}
                  min={0.1}
                  max={selectedRoll.yardInitial}
                  showStepper
                  required
                  ariaLabel="Yard Diretur"
                  inputClassName="rounded-xl font-bold text-[#14171A]"
                />
                <div className="mt-2 flex items-center justify-between rounded-xl border border-alora-border bg-alora-stone px-3 py-2 text-xs tabular-nums">
                  <span className="text-[#334155]">Terpakai SPK: <strong className="text-[#14171A]">{yardUsedPreview} yd</strong></span>
                  <span className="font-bold text-alora-danger">Rak Retur: {Number(yardReturned || 0)} yd</span>
                </div>
              </div>

              <div>
                <div id="cutting-reject-defect-group" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Jenis Cacat</div>
                <div role="group" aria-labelledby="cutting-reject-defect-group" className="alora-odd-last-full grid grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:gap-2">
                  {DEFECT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDefectCategory(preset)}
                      className={`inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border px-2 py-1.5 text-[0.6875rem] font-semibold sm:min-h-10 sm:px-3 sm:text-xs ${
                        defectCategory === preset
                          ? 'border-alora-danger bg-alora-danger text-white'
                          : 'border-alora-border-strong bg-alora-linen text-[#14171A]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="cutting-reject-note" className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan (Opsional)</label>
                <MarqueeTextInput
                  id="cutting-reject-note"
                  name="defectCustomNote"
                  type="text"
                  autoComplete="off"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="Contoh: Belang setelah gelar 20 yard"
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
              </div>

              <div className="grid w-full grid-cols-2 gap-1.5 pt-2 sm:flex sm:w-auto sm:items-center sm:justify-end sm:gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleCloseModal}
                  className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-[#334155] disabled:cursor-not-allowed disabled:opacity-55 sm:px-4 sm:text-xs"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={!canWrite || isSubmitting}
                  className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-danger px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-danger-hover disabled:opacity-45 sm:px-5 sm:text-xs"
                >
                  Pindahkan ke Rak Retur
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        variant="danger"
        title="Pindahkan ke Rak Retur?"
        description="Roll cacat masuk antrean Surat Jalan Retur Supplier di Gudang Kain."
        confirmLabel="Konfirmasi Rak Retur"
        details={
          selectedRoll
            ? [
                { label: 'QR Roll', value: selectedRoll.qrCode },
                { label: 'Yard Diretur', value: `${yardReturned} yd` },
                { label: 'Terpakai SPK', value: `${yardUsedPreview} yd` },
                { label: 'Cacat', value: finalReason },
              ]
            : []
        }
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onConfirm={handleConfirmReject}
        onCancel={() => {
          if (isSubmitting) return;
          clearSubmitError();
          setConfirmOpen(false);
        }}
      />
    </>
  );
};
