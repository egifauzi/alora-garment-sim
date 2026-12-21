import React, { Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Camera, Check, QrCode, X } from 'lucide-react';
import {
  playScanTone, primeScanAudio, useHidScanner,
  type ScanFailureEvent, type ScanSuccessEvent,
} from '../../hooks/useHidScanner';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { normalizeQrPayload } from '../../utils/formatters';
import { AloraInlineSpinner, AloraSurfaceSkeleton } from './AloraLoadingIndicator';
import { MarqueeTextInput } from './OverflowMarqueePlaceholder';
import { ScannerSelectableList, type ScannerSelectableItem } from './ScannerSelectableList';
import {
  clearCameraLatchForCode, evaluateCameraScanGate,
  type CameraPresenceLatchState, type ScanInputSource,
} from './scannerCameraLatch';
import { SelectOptionThumb } from './SelectOptionThumb';

export type { ScannerSelectableItem };

const LazyQrCamera = React.lazy(() => import('./LazyQrCamera'));

export interface StagedScanValidation {
  valid: boolean;
  label?: string;
  errorMessage?: string;
  failureKind?: ScanFailureEvent;
}

export interface ScannerModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  mode?: 'staged_batch' | 'single';
  successTone?: ScanSuccessEvent;
  deferSingleSuccessTone?: boolean;
  expectedCount?: number;
  selectedLabel?: string;
  validateCode?: (qrCode: string) => StagedScanValidation;
  selectableItems?: ScannerSelectableItem[];
  selectableEmptyText?: string;
  initialStagedCodes?: string[];
  isSubmitting?: boolean;
  submitError?: string | null;
  onClearSubmitError?: () => void;
  onCommitBatch: (qrCodes: string[]) => void;
  onClose: () => void;
}

interface StagedEntry { qrCode: string; label: string; }

function buildInitialStagedEntries(codes?: string[]): StagedEntry[] {
  return Array.from(new Set((codes ?? []).map(normalizeQrPayload).filter(Boolean)))
    .map((qrCode) => ({ qrCode, label: qrCode }));
}

export const ScannerModal: React.FC<ScannerModalProps> = ({
  open, title, subtitle, mode = 'staged_batch', successTone = 'scan_in', deferSingleSuccessTone = false,
  expectedCount, selectedLabel = 'Roll Terpilih', validateCode, selectableItems,
  selectableEmptyText, initialStagedCodes, isSubmitting, submitError, onClearSubmitError, onCommitBatch, onClose,
}) => {
  const scanInputId = useId();
  const [inputValue, setInputValue] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [staged, setStaged] = useState<StagedEntry[]>(() => buildInitialStagedEntries(initialStagedCodes));
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [openSession, setOpenSession] = useState(0);
  const [localCommitLocked, setLocalCommitLocked] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const stagedRef = useRef<StagedEntry[]>(staged);
  const cameraLatchRef = useRef<CameraPresenceLatchState | null>(null);
  const commitLockedRef = useRef(false);
  const mountedRef = useRef(true);
  const prevSubmitErrorRef = useRef<string | null | undefined>(null);
  const prevIsSubmittingRef = useRef(Boolean(isSubmitting));
  const isSubmittingRef = useRef(Boolean(isSubmitting));
  isSubmittingRef.current = Boolean(isSubmitting);

  const busy = Boolean(isSubmitting) || localCommitLocked;
  const isBusyNow = () => isSubmittingRef.current || commitLockedRef.current;
  const initialCodesKey = (initialStagedCodes ?? []).map(normalizeQrPayload).filter(Boolean).join('|');
  const setCommitLock = (locked: boolean) => { commitLockedRef.current = locked; setLocalCommitLocked(locked); };

  const commitStaged = (nextOrUpdater: StagedEntry[] | ((prev: StagedEntry[]) => StagedEntry[])) => {
    const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(stagedRef.current) : nextOrUpdater;
    stagedRef.current = next;
    setStaged(next);
  };

  const stagedQrs = useMemo(() => new Set(staged.map((s) => s.qrCode)), [staged]);
  const selectableByQr = useMemo(
    () => new Map((selectableItems ?? []).map((si) => [normalizeQrPayload(si.qrCode), si])),
    [selectableItems],
  );

  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);

  useEffect(() => {
    const curr = Boolean(isSubmitting);
    if (prevIsSubmittingRef.current && !curr) setCommitLock(false);
    prevIsSubmittingRef.current = curr;
  }, [isSubmitting]);

  useEffect(() => {
    setCommitLock(false);
    if (!open) return;
    primeScanAudio();
    setInputValue('');
    const initialEntries = buildInitialStagedEntries(initialStagedCodes);
    stagedRef.current = initialEntries;
    setStaged(initialEntries);
    cameraLatchRef.current = null;
    setFeedback(null);
    setCameraOpen(false);
    setOpenSession((prev) => prev + 1);
    const focusTimer = window.setTimeout(() => {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches) {
        inputRef.current?.focus();
      }
    }, 40);
    return () => window.clearTimeout(focusTimer);
  }, [open]);

  useEffect(() => {
    if (!open || !initialCodesKey || stagedRef.current.length > 0) return;
    const nextEntries = buildInitialStagedEntries(initialStagedCodes);
    if (nextEntries.length > 0) { stagedRef.current = nextEntries; setStaged(nextEntries); }
  }, [open, initialCodesKey]);

  useEffect(() => { if (submitError && submitError !== prevSubmitErrorRef.current) playScanTone('error'); prevSubmitErrorRef.current = submitError; }, [submitError]);
  const handleCloseSafe = () => { if (!isBusyNow()) { onClearSubmitError?.(); onClose(); } };

  useModalDialogA11y({
    open,
    containerRef: dialogRef,
    onClose: handleCloseSafe,
    locked: busy,
    skipAutoFocus: true,
  });

  const handleCommitCodes = (codes: string[]) => {
    if (isBusyNow() || codes.length === 0) return;
    const isControlled = isSubmitting !== undefined;
    commitLockedRef.current = true;
    if (!isControlled) setLocalCommitLocked(true);
    try {
      onCommitBatch(codes);
    } catch (err) {
      setCommitLock(false);
      throw err;
    }
    queueMicrotask(() => {
      if (!mountedRef.current || isSubmittingRef.current) return;
      if (isControlled) commitLockedRef.current = false;
      else setCommitLock(false);
    });
  };

  const handleIngestCode = (raw: string, source: ScanInputSource = 'manual') => {
    if (isBusyNow()) return;
    const gate = evaluateCameraScanGate(cameraLatchRef.current, raw, source);
    cameraLatchRef.current = gate.nextLatch;
    if (!gate.shouldProcess) return;
    onClearSubmitError?.();
    const code = gate.normalizedCode;

    if (stagedRef.current.some((s) => s.qrCode === code)) {
      playScanTone('duplicate');
      setFeedback({ ok: false, text: `${code} sudah ada di daftar terpilih.` });
      return;
    }

    if (expectedCount && stagedRef.current.length >= expectedCount) {
      playScanTone('error');
      setFeedback({ ok: false, text: `Jumlah pilihan sudah mencapai batas (${expectedCount} QR).` });
      return;
    }

    let entryLabel = 'Siap diproses';
    if (validateCode) {
      const check = validateCode(code);
      if (!check.valid) {
        playScanTone(check.failureKind ?? 'invalid_qr');
        setFeedback({ ok: false, text: check.errorMessage || `QR ${code} tidak valid.` });
        return;
      }
      entryLabel = check.label ?? 'Terverifikasi';
    }

    if (!(mode === 'single' && deferSingleSuccessTone)) playScanTone(successTone);
    if (mode === 'single') { handleCommitCodes([code]); return; }
    commitStaged((prev) => [...prev, { qrCode: code, label: entryLabel }]);
    setFeedback({ ok: true, text: `Dipilih: ${code}` });
  };

  const handleToggleCode = (raw: string) => {
    if (isBusyNow()) return;
    const code = normalizeQrPayload(raw);
    if (!code) return;
    if (stagedRef.current.some((s) => s.qrCode === code)) {
      onClearSubmitError?.();
      cameraLatchRef.current = clearCameraLatchForCode(cameraLatchRef.current, code);
      commitStaged((prev) => prev.filter((item) => item.qrCode !== code));
      setFeedback({ ok: true, text: `Dibatalkan: ${code}` });
      return;
    }
    handleIngestCode(code, 'list');
  };

  const handleRemoveStaged = (qrCode: string) => {
    if (isBusyNow()) return;
    onClearSubmitError?.(); cameraLatchRef.current = clearCameraLatchForCode(cameraLatchRef.current, qrCode);
    commitStaged((prev) => prev.filter((p) => p.qrCode !== qrCode));
  };

  const handleClearStaged = () => {
    if (isBusyNow()) return;
    onClearSubmitError?.(); cameraLatchRef.current = null; commitStaged([]); setFeedback(null);
  };

  useHidScanner({ enabled: open && !busy, onScanCode: (code) => handleIngestCode(code, 'hid') });

  if (!open) return null;

  const canCommit = staged.length > 0 && (!expectedCount || staged.length === expectedCount);

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog" aria-modal="true" aria-label={title}
    >
      <div ref={dialogRef} tabIndex={-1} className="alora-modal-enter flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-xl">
        <div className="flex items-center justify-between border-b border-alora-navy-light bg-alora-navy px-4 py-3.5 text-white sm:px-5">
          <div className="flex items-center gap-2.5">
            <QrCode className="h-4 w-4 shrink-0 text-alora-gold-light" />
            <div>
              <h3 className="font-display text-sm font-semibold">{title}</h3>
              {subtitle ? <p className="text-xs text-[#E6DEC8]">{subtitle}</p> : null}
            </div>
          </div>
          <button
            type="button" disabled={busy} onClick={handleCloseSafe} aria-label="Tutup pemindai"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#E6DEC8] hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (isBusyNow() || !inputValue.trim()) return;
              handleIngestCode(inputValue, 'manual');
              setInputValue('');
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <label htmlFor={scanInputId} className="sr-only">Kode QR manual atau hasil pemindaian</label>
            <MarqueeTextInput
              ref={inputRef} id={scanInputId} name="qrCodeScan" data-scan-input="true" type="text" autoComplete="off"
              disabled={busy} aria-label="Kode QR manual atau hasil pemindaian" value={inputValue}
              onChange={(e) => { if (!isBusyNow()) setInputValue(e.target.value.toUpperCase()); }}
              placeholder="Scan atau ketik kode QR..." wrapperClassName="flex-1"
              className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 font-mono text-xs uppercase text-[#14171A] placeholder:font-sans placeholder:normal-case focus:border-alora-navy focus:outline-none disabled:opacity-60"
            />
            <div className="flex gap-2">
              <button
                type="submit" disabled={busy}
                className="min-h-11 sm:min-h-10 flex-1 whitespace-nowrap rounded-xl border border-alora-navy bg-white px-4 py-2 text-xs font-semibold text-alora-navy hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
              >
                Tambah
              </button>
              <button
                type="button" disabled={busy}
                onClick={() => { if (isBusyNow()) return; primeScanAudio(); cameraLatchRef.current = null; setCameraOpen((v) => !v); }}
                className="inline-flex min-h-11 sm:min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
              >
                <Camera className="h-4 w-4" />
                {cameraOpen ? 'Tutup Kamera' : 'Kamera HP'}
              </button>
            </div>
          </form>

          {cameraOpen ? (
            <Suspense fallback={<AloraSurfaceSkeleton tone="navy" label="Memuat modul kamera QR..." className="flex min-h-[200px] items-center justify-center gap-2 p-4 text-center text-xs text-white"><AloraInlineSpinner tone="light" size={16} /><span>Memuat modul kamera QR...</span></AloraSurfaceSkeleton>}>
              <LazyQrCamera
                paused={busy}
                onDetected={(raw) => handleIngestCode(raw, 'camera')}
                onCameraError={() => { playScanTone('error'); setFeedback(null); }}
              />
            </Suspense>
          ) : null}

          {feedback ? (
            feedback.ok ? (
              <div role="status" aria-live="polite" className="flex items-start gap-1.5 px-1 text-xs font-medium text-alora-success-ink">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-alora-success" aria-hidden="true" />
                <span className="min-w-0 break-words">{feedback.text}</span>
              </div>
            ) : (
              <div role="alert" aria-live="assertive" className="flex items-start gap-2 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3 py-2 text-xs font-medium text-alora-danger-ink">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
                <span className="min-w-0 break-words">{feedback.text}</span>
              </div>
            )
          ) : null}

          {submitError ? (
            <div role="alert" aria-live="assertive" className="flex items-start gap-2 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3 py-2 text-xs font-medium text-alora-danger-ink">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
              <span className="min-w-0 break-words">{submitError}</span>
            </div>
          ) : null}

          {selectableItems !== undefined ? (
            <ScannerSelectableList
              key={openSession} items={selectableItems} stagedQrs={stagedQrs} emptyText={selectableEmptyText}
              toggleable={mode === 'staged_batch'} onSelect={(qr) => handleIngestCode(qr, 'list')} onToggle={handleToggleCode}
            />
          ) : null}

          {mode === 'staged_batch' ? (
            <div className="rounded-xl border border-alora-border bg-alora-linen/75 p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#14171A]">
                  {selectedLabel}{' '}
                  <span className="font-bold tabular-nums text-alora-navy">
                    ({staged.length}{expectedCount ? ` / ${expectedCount}` : ''})
                  </span>
                </span>
                {staged.length > 1 ? (
                  <button
                    type="button" disabled={busy} onClick={handleClearStaged}
                    className="inline-flex min-h-11 sm:min-h-8 shrink-0 items-center justify-center rounded-md px-2 text-xs font-semibold text-alora-danger-ink hover:bg-alora-danger-soft hover:underline disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Bersihkan
                  </button>
                ) : null}
              </div>

              {staged.length === 0 ? (
                <p className="mt-1.5 text-xs text-alora-muted">
                  {selectableItems !== undefined
                    ? 'Klik baris pada daftar di atas atau pindai kode QR untuk memilih.'
                    : 'Belum ada kode QR yang dipindai.'}
                </p>
              ) : (
                <div className="mt-2 flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                  {staged.map((item) => {
                    const matched = selectableByQr.get(normalizeQrPayload(item.qrCode));
                    const showChipThumb = Boolean(matched && (matched.showThumbnail || matched.thumbnailSrc));
                    return (
                      <span
                        key={item.qrCode}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-alora-border-strong bg-white py-1 pr-1 pl-2.5 text-xs text-[#14171A]"
                      >
                        {showChipThumb && matched ? <SelectOptionThumb option={matched} size="sm" /> : null}
                        <span className="font-mono font-bold text-alora-navy">{item.qrCode}</span>
                        <button
                          type="button" disabled={busy} onClick={() => handleRemoveStaged(item.qrCode)}
                          aria-label={`Batal pilih ${item.qrCode}`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-alora-passive hover:bg-alora-danger-soft hover:text-alora-danger disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>

        {mode === 'staged_batch' ? (
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t border-alora-border bg-alora-linen px-4 py-3 sm:flex sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <button
              type="button" disabled={busy} onClick={handleCloseSafe}
              className="min-h-11 sm:min-h-10 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-45"
            >
              Batal
            </button>
            <button
              type="button" disabled={!canCommit || busy}
              onClick={() => handleCommitCodes(stagedRef.current.map((s) => s.qrCode))}
              className="inline-flex min-h-11 min-w-0 sm:min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-3 sm:px-4 py-2 text-xs font-semibold tabular-nums text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Check className="h-4 w-4 shrink-0" />
              {busy ? 'Menyimpan...' : `Konfirmasi Batch (${staged.length})`}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
};
