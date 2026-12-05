import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, QrCode, Trash2, X } from 'lucide-react';
import { playScanTone, useHidScanner } from '../../hooks/useHidScanner';
import { normalizeQrPayload } from '../../utils/formatters';
import {
  ScannerSelectableList,
  type ScannerSelectableItem,
} from './ScannerSelectableList';

export type { ScannerSelectableItem };

const LazyQrCamera = React.lazy(() => import('./LazyQrCamera'));

export interface StagedScanValidation {
  valid: boolean;
  label?: string;
  errorMessage?: string;
}

export interface ScannerModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  mode?: 'staged_batch' | 'single';
  expectedCount?: number;
  validateCode?: (qrCode: string) => StagedScanValidation;
  selectableItems?: ScannerSelectableItem[];
  selectableEmptyText?: string;
  onCommitBatch: (qrCodes: string[]) => void;
  onClose: () => void;
}

interface StagedEntry {
  qrCode: string;
  label: string;
}

export const ScannerModal: React.FC<ScannerModalProps> = ({
  open,
  title,
  subtitle,
  mode = 'staged_batch',
  expectedCount,
  validateCode,
  selectableItems,
  selectableEmptyText,
  onCommitBatch,
  onClose,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [staged, setStaged] = useState<StagedEntry[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [openSession, setOpenSession] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const stagedQrs = useMemo(() => new Set(staged.map((s) => s.qrCode)), [staged]);

  useEffect(() => {
    if (open) {
      setInputValue('');
      setStaged([]);
      setFeedback(null);
      setCameraOpen(false);
      setOpenSession((prev) => prev + 1);
      setTimeout(() => {
        if (
          typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(pointer: fine)').matches
        ) {
          inputRef.current?.focus();
        }
      }, 40);
    }
  }, [open]);

  const handleIngestCode = (raw: string) => {
    const code = normalizeQrPayload(raw);
    if (!code) return;

    if (staged.some((s) => s.qrCode === code)) {
      playScanTone('error');
      setFeedback({ ok: false, text: `Duplikat ditolak: ${code} sudah ada di antrean.` });
      return;
    }

    if (expectedCount && staged.length >= expectedCount) {
      playScanTone('error');
      setFeedback({ ok: false, text: `Kuota antrean sudah penuh (${expectedCount} QR).` });
      return;
    }

    if (validateCode) {
      const check = validateCode(code);
      if (!check.valid) {
        playScanTone('error');
        setFeedback({ ok: false, text: check.errorMessage || `QR ${code} tidak valid.` });
        return;
      }
      playScanTone('success');
      if (mode === 'single') {
        onCommitBatch([code]);
        return;
      }
      setStaged((prev) => [...prev, { qrCode: code, label: check.label ?? 'Terverifikasi' }]);
      setFeedback({ ok: true, text: `Ditambahkan: ${code}` });
      return;
    }

    playScanTone('success');
    if (mode === 'single') {
      onCommitBatch([code]);
      return;
    }
    setStaged((prev) => [...prev, { qrCode: code, label: 'Siap diproses' }]);
    setFeedback({ ok: true, text: `Ditambahkan: ${code}` });
  };

  useHidScanner({
    enabled: open,
    onScanCode: handleIngestCode,
  });

  if (!open) return null;

  const canCommit =
    staged.length > 0 && (!expectedCount || staged.length === expectedCount);

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="alora-modal-enter flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl sm:rounded-xl">
        <div className="flex items-center justify-between border-b border-alora-navy-light bg-alora-navy px-4 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <QrCode className="h-4 w-4 text-alora-gold-light" />
            <div>
              <h3 className="font-display text-sm font-semibold">{title}</h3>
              {subtitle && <p className="text-[11px] text-slate-300">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Tutup pemindai"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 overflow-y-auto p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!inputValue.trim()) return;
              handleIngestCode(inputValue);
              setInputValue('');
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              ref={inputRef}
              data-scan-input="true"
              type="text"
              aria-label="Kode QR manual atau hasil pemindaian"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value.toUpperCase())}
              placeholder="Scan USB/BT atau ketik kode QR lalu Enter..."
              className="min-h-11 flex-1 rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 font-mono text-xs uppercase text-[#14171A] focus:border-alora-navy focus:outline-none"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="min-h-11 flex-1 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light sm:flex-none"
              >
                Tambah
              </button>
              <button
                type="button"
                onClick={() => setCameraOpen((v) => !v)}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-stone sm:flex-none"
              >
                <Camera className="h-4 w-4" />
                {cameraOpen ? 'Tutup Kamera' : 'Kamera HP'}
              </button>
            </div>
          </form>

          {cameraOpen && (
            <Suspense
              fallback={
                <div className="rounded-xl border border-alora-border bg-alora-linen p-4 text-center text-xs text-[#334155]">
                  Memuat modul kamera QR...
                </div>
              }
            >
              <LazyQrCamera
                onDetected={handleIngestCode}
                onCameraError={(msg) => setFeedback({ ok: false, text: msg })}
              />
            </Suspense>
          )}

          {selectableItems !== undefined && (
            <ScannerSelectableList
              key={openSession}
              items={selectableItems}
              stagedQrs={stagedQrs}
              emptyText={selectableEmptyText}
              onSelect={handleIngestCode}
            />
          )}

          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-xl border px-3.5 py-2.5 font-mono text-xs ${
                feedback.ok
                  ? 'border-alora-success-border bg-alora-success-soft text-alora-success-ink'
                  : 'border-alora-danger-border bg-alora-danger-soft text-alora-danger-ink'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {mode === 'staged_batch' && (
            <div className="overflow-hidden rounded-xl border border-alora-border">
              <div className="flex items-center justify-between border-b border-alora-border bg-alora-linen px-3.5 py-2.5 text-xs font-semibold text-[#14171A]">
                <span>Antrean Staged Scan</span>
                <span className="font-mono tabular-nums">
                  {staged.length}
                  {expectedCount ? ` / ${expectedCount}` : ''} QR
                </span>
              </div>
              <div className="max-h-48 divide-y divide-alora-border/60 overflow-y-auto">
                {staged.length === 0 ? (
                  <div className="px-3.5 py-6 text-center text-xs text-[#334155]">
                    Belum ada QR yang di-scan.
                  </div>
                ) : (
                  staged.map((item) => (
                    <div
                      key={item.qrCode}
                      className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-[#14171A]">
                          {item.qrCode}
                        </span>
                        <span className="ml-2 text-[#334155]">{item.label}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setStaged((prev) => prev.filter((p) => p.qrCode !== item.qrCode))
                        }
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#526071] hover:bg-alora-danger-soft hover:text-alora-danger"
                        aria-label={`Hapus ${item.qrCode}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {mode === 'staged_batch' && (
          <div className="flex flex-col-reverse gap-2 border-t border-alora-border bg-alora-linen px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-stone"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!canCommit}
              onClick={() => onCommitBatch(staged.map((s) => s.qrCode))}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Check className="h-4 w-4" />
              Konfirmasi Batch ({staged.length} QR)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
