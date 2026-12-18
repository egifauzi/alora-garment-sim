import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, MapPin, QrCode, RotateCcw, X } from 'lucide-react';
import { ConfirmDialog, EntityThumbnail, ScannerModal, StatusBadge } from '../../components/shared';
import { playScanTone, primeScanAudio } from '../../hooks/useHidScanner';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { getModalFocusableElements, useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled } from '../../types';
import { getEffectiveAllowedTabs, normalizeQrPayload } from '../../utils/formatters';
import { resolveGlobalQrEntity, type ResolvedQrEntity } from './globalQrLookupHelper';

function focusElementSafely(el: HTMLElement): void {
  if (typeof el.focus !== 'function') return;
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
}

interface GlobalQrQuickModalProps {
  open: boolean;
  onClose: () => void;
}

export const GlobalQrQuickModal: React.FC<GlobalQrQuickModalProps> = ({ open, onClose }) => {
  const {
    currentUser, companySettings, warehouses, warehouseTransfers,
    fabricRolls, fabricMotifs, fgBatches, fgUnits,
    spks, spkMotifs, models, inventoryItems,
    navigateToTab, receiveWarehouseTransfer, afterServerConfirm,
  } = useAloraStore();

  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [confirmReceiveOpen, setConfirmReceiveOpen] = useState(false);
  const [latchedResult, setLatchedResult] = useState<ResolvedQrEntity | null>(null);
  const [receiveSuccessMsg, setReceiveSuccessMsg] = useState<string | null>(null);
  const resultDialogRef = useRef<HTMLDivElement | null>(null);
  const receiveBtnRef = useRef<HTMLButtonElement | null>(null);
  const preConfirmFocusRef = useRef<HTMLElement | null>(null);
  const prevConfirmOpenRef = useRef(false);
  const receiveMut = useConfirmedMutation(afterServerConfirm);

  const showMultiWh = isMultiWarehouseEnabled(companySettings);
  const allowedTabs = useMemo(
    () => getEffectiveAllowedTabs(currentUser, companySettings.enablePayrollModule),
    [currentUser, companySettings.enablePayrollModule],
  );

  const scannedResult = useMemo(() => {
    if (!lastScannedCode) return null;
    return resolveGlobalQrEntity({
      rawCode: lastScannedCode,
      currentUser,
      warehouses,
      warehouseTransfers,
      fabricRolls,
      fabricMotifs,
      fgBatches,
      fgUnits,
      spks,
      spkMotifs,
      models,
      inventoryItems,
      includeWarehouseMeta: showMultiWh,
    });
  }, [
    lastScannedCode, currentUser, warehouses, warehouseTransfers,
    fabricRolls, fabricMotifs, fgBatches, fgUnits, spks, spkMotifs, models, inventoryItems, showMultiWh,
  ]);

  const handleClose = useCallback(() => {
    if (receiveMut.isSubmitting) return;
    setLastScannedCode(null);
    setNotFoundCode(null);
    setConfirmReceiveOpen(false);
    setLatchedResult(null);
    setReceiveSuccessMsg(null);
    preConfirmFocusRef.current = null;
    receiveMut.clearSubmitError();
    onClose();
  }, [onClose, receiveMut]);

  useEffect(() => {
    if (!open) {
      setLastScannedCode(null);
      setNotFoundCode(null);
      setConfirmReceiveOpen(false);
      setLatchedResult(null);
      setReceiveSuccessMsg(null);
      preConfirmFocusRef.current = null;
      receiveMut.clearSubmitError();
    }
  }, [open, receiveMut.clearSubmitError]);

  const keepLatched = confirmReceiveOpen || receiveMut.isSubmitting;
  const displayResult = keepLatched && latchedResult ? latchedResult : scannedResult;
  const isResultScreen = open && Boolean(displayResult || notFoundCode);
  useModalDialogA11y({
    open: isResultScreen,
    containerRef: resultDialogRef,
    onClose: handleClose,
    locked: confirmReceiveOpen || receiveMut.isSubmitting,
  });

  useEffect(() => {
    const wasConfirmOpen = prevConfirmOpenRef.current;
    prevConfirmOpenRef.current = confirmReceiveOpen;
    if (!wasConfirmOpen || confirmReceiveOpen || !isResultScreen || typeof document === 'undefined') return;
    const container = resultDialogRef.current;
    const saved = preConfirmFocusRef.current;
    preConfirmFocusRef.current = null;
    if (!container) return;
    const isUsableInside = (el: HTMLElement | null): el is HTMLElement =>
      Boolean(el && el.isConnected && container.contains(el) && !el.hasAttribute('disabled') && !(el as HTMLButtonElement).disabled);
    if (isUsableInside(saved)) { focusElementSafely(saved); return; }
    if (isUsableInside(receiveBtnRef.current)) { focusElementSafely(receiveBtnRef.current); return; }
    const active = document.activeElement as HTMLElement | null;
    if (active && container.contains(active)) return;
    focusElementSafely(getModalFocusableElements(container)[0] ?? container);
  }, [confirmReceiveOpen, isResultScreen]);

  if (!open) return null;

  const resolveScannedCode = (rawCode: string) => {
    const clean = normalizeQrPayload(rawCode);
    setReceiveSuccessMsg(null);
    setLatchedResult(null);
    receiveMut.clearSubmitError();
    const resolved = resolveGlobalQrEntity({
      rawCode: clean,
      currentUser,
      warehouses,
      warehouseTransfers,
      fabricRolls,
      fabricMotifs,
      fgBatches,
      fgUnits,
      spks,
      spkMotifs,
      models,
      inventoryItems,
      includeWarehouseMeta: showMultiWh,
    });
    if (resolved) {
      setNotFoundCode(null);
      setLastScannedCode(clean);
      playScanTone('scan_inspect');
      return;
    }
    playScanTone('invalid_qr');
    setLastScannedCode(null);
    setNotFoundCode(clean);
  };

  if (!displayResult && !notFoundCode) {
    return (
      <ScannerModal
        open={open}
        mode="single"
        deferSingleSuccessTone
        title={showMultiWh ? 'Scan QR Cepat Lintas Gudang' : 'Scan QR Cepat'}
        subtitle={showMultiWh ? 'Pindai stiker QR Roll Kain, Barang Jadi, Aksesoris, SPK, atau SJ Transfer' : 'Pindai stiker QR Roll Kain, Barang Jadi, Aksesoris, atau SPK'}
        onCommitBatch={(codes) => {
          if (codes[0]) resolveScannedCode(codes[0]);
        }}
        onClose={handleClose}
      />
    );
  }

  const receiveAction = displayResult?.transferReceiveAction;

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Hasil Inspeksi Label QR"
    >
      <div
        ref={resultDialogRef}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !confirmReceiveOpen) {
            e.preventDefault();
            e.stopPropagation();
            handleClose();
          }
        }}
        className="alora-modal-enter flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-alora-gold/25 bg-alora-navy px-4 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-alora-gold-light" />
            <h3 className="font-display text-sm font-semibold">Hasil Inspeksi Label QR</h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#E6DEC8] hover:bg-white/10 hover:text-white"
            aria-label="Tutup hasil inspeksi label QR"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {displayResult ? (
            <div className="space-y-3 rounded-xl border border-alora-border bg-alora-linen p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="alora-type-overline">{displayResult.kindLabel}</span>
                <StatusBadge label={displayResult.statusLabel} tone={displayResult.statusTone} />
              </div>
              <div className="flex items-start gap-3">
                <EntityThumbnail
                  src={displayResult.thumbnailSrc}
                  fallbackSrc={displayResult.thumbnailFallbackSrc}
                  secondarySrc={displayResult.thumbnailSecondarySrc}
                  secondaryAlt={displayResult.thumbnailSecondaryAlt}
                  alt={displayResult.title}
                  fallbackCode={displayResult.thumbnailFallbackCode}
                  size="lg"
                />
                <div className="min-w-0 space-y-1">
                  <div className="alora-code-mono text-sm font-bold text-alora-navy">
                    {displayResult.code}
                  </div>
                  <div className="text-sm font-bold text-[#14171A]">{displayResult.title}</div>
                  <div className="text-xs tabular-nums text-[#334155]">{displayResult.subtitle}</div>
                  {displayResult.warehouseLabel ? (
                    <div className="inline-flex items-center gap-1 rounded-md border border-alora-border bg-white px-2 py-0.5 text-xs font-semibold text-alora-navy">
                      <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                      <span>{displayResult.warehouseLabel}</span>
                    </div>
                  ) : null}
                </div>
              </div>

              {receiveSuccessMsg ? (
                <div className="rounded-xl border border-alora-success-border bg-alora-success-soft px-3 py-2 text-xs font-semibold text-alora-success-ink">
                  {receiveSuccessMsg}
                </div>
              ) : null}

              <div className="space-y-2 pt-2">
                {receiveAction?.canReceive ? (
                  <button
                    ref={receiveBtnRef}
                    type="button"
                    onClick={() => {
                      preConfirmFocusRef.current = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
                      receiveMut.clearSubmitError();
                      setLatchedResult(displayResult);
                      setConfirmReceiveOpen(true);
                    }}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-alora-success px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-success-hover"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Terima Kiriman ({receiveAction.sjNumber})</span>
                  </button>
                ) : null}

                {displayResult.recommendedTabs
                  .filter((t) => allowedTabs.includes(t.tab))
                  .map((target) => (
                    <button
                      key={target.tab}
                      type="button"
                      onClick={() => {
                        navigateToTab(target.tab, target.intent);
                        handleClose();
                      }}
                      className="inline-flex min-h-11 w-full items-center justify-between rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
                    >
                      <span>{target.label}</span>
                      <ArrowRight className="h-4 w-4 text-alora-gold-light" />
                    </button>
                  ))}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-alora-danger-border bg-alora-danger-soft p-4 text-xs text-alora-danger-ink">
              Kode QR <strong className="alora-code-mono">{notFoundCode}</strong> belum terdaftar pada stok kain, barang jadi, aksesoris{showMultiWh ? ', SPK, maupun surat jalan transfer' : ', maupun SPK'}.
            </div>
          )}
        </div>

        <div className="flex shrink-0 gap-2 border-t border-alora-border bg-alora-linen px-5 py-3">
          <button
            type="button"
            onClick={() => {
              primeScanAudio();
              setLastScannedCode(null);
              setNotFoundCode(null);
              setLatchedResult(null);
              setReceiveSuccessMsg(null);
              preConfirmFocusRef.current = null;
            }}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#14171A] hover:bg-alora-linen"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Scan QR Lain
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-stone"
          >
            Selesai
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReceiveOpen && Boolean(receiveAction)}
        title="Konfirmasi Terima Transfer Antar Gudang"
        description="Stok kiriman akan langsung masuk ke gudang tujuan sesuai Surat Jalan Transfer ini."
        confirmLabel="Terima Kiriman"
        details={
          receiveAction
            ? [
                { label: 'No. Surat Jalan', value: receiveAction.sjNumber },
                { label: 'Asal → Tujuan', value: `${receiveAction.fromLabel} → ${receiveAction.toLabel}` },
                { label: 'Muatan', value: receiveAction.itemSummary },
              ]
            : []
        }
        isSubmitting={receiveMut.isSubmitting}
        errorMessage={receiveMut.submitError}
        onConfirm={() => {
          if (!receiveAction || receiveMut.isSubmitting) return;
          const targetAction = receiveAction;
          receiveMut.runConfirmedMutation({
            mutate: () =>
              receiveWarehouseTransfer({
                transferId: targetAction.transferId,
                scannedQr: targetAction.sjNumber,
              }),
            onConfirmed: (res) => {
              setConfirmReceiveOpen(false);
              setLatchedResult(null);
              setReceiveSuccessMsg(res.message);
            },
            onRejected: () => undefined,
          });
        }}
        onCancel={() => {
          if (receiveMut.isSubmitting) return;
          receiveMut.clearSubmitError();
          setConfirmReceiveOpen(false);
          setLatchedResult(null);
        }}
      />
    </div>
  );
};
