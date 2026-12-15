import React, { useEffect, useState } from 'react';
import { Check, Copy, FileDown, Image as ImageIcon, Printer, Share2 } from 'lucide-react';
import type { ThermalExportBundle } from '../../utils/thermalStickerRenderer';
import {
  canSharePrintFiles,
  copyCurrentUrlForSafari,
  downloadPrintFile,
  isTouchMobileBrowser,
  type SharePrintOutcome,
  sharePrintFilesWithGesture,
} from './AloraPrintPortal';
import type { ThermalLabelItem } from './ThermalLabelModal';

interface ActionBanner {
  role: 'status' | 'alert';
  tone: 'info' | 'warning';
  text: string;
}

export interface ThermalStandaloneActionsProps {
  items: readonly ThermalLabelItem[];
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
  isIosStandalone: boolean;
  shareTitle: string;
  silentNoOpNotice: string | null;
  getExportBundle: () => ThermalExportBundle | null;
  onSynchronousPrint: () => void;
  onClose: () => void;
}

export const ThermalStandaloneActions: React.FC<ThermalStandaloneActionsProps> = ({
  items,
  widthMm,
  heightMm,
  widthPx,
  heightPx,
  isIosStandalone,
  shareTitle,
  silentNoOpNotice,
  getExportBundle,
  onSynchronousPrint,
  onClose,
}) => {
  const [status, setStatus] = useState<ActionBanner | null>(null);
  const [showPngSheet, setShowPngSheet] = useState(false);
  const [pngUrls, setPngUrls] = useState<string[]>([]);
  const [pngDims, setPngDims] = useState<{ widthPx: number; heightPx: number } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const itemCount = items.length;
  const presetLabel = `${widthMm}x${heightMm} mm`;
  const hasWebShareApi =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function';

  useEffect(() => {
    setStatus(null);
    setShowPngSheet(false);
    setPngUrls([]);
    setPngDims(null);
    setCopiedLink(false);
  }, [widthMm, heightMm, itemCount]);

  const setWarning = (text: string): void => setStatus({ role: 'alert', tone: 'warning', text });
  const setInfo = (text: string): void => setStatus({ role: 'status', tone: 'info', text });

  const syncPngBundleState = (bundle: ThermalExportBundle | null): void => {
    setPngUrls(bundle?.pngDataUrls ?? []);
    setPngDims(bundle ? { widthPx: bundle.widthPx, heightPx: bundle.heightPx } : null);
  };

  const openHttpPngFallback = (bundle: ThermalExportBundle | null): void => {
    syncPngBundleState(bundle);
    setShowPngSheet(true);
    setWarning(
      `Menu Bagikan otomatis memerlukan HTTPS (aktif penuh di tautan online). Tekan dan tahan gambar stiker ${presetLabel} di bawah lalu pilih Bagikan dan Cetak, atau salin tautan untuk membuka di Safari.`,
    );
  };

  const applyShareOutcome = (outcome: SharePrintOutcome, sharedText: string, onFallback: () => void): void => {
    if (outcome === 'shared') setInfo(sharedText);
    else if (outcome === 'cancelled') setInfo('Menu Bagikan ditutup. Belum ada stiker yang dikirim ke printer.');
    else onFallback();
  };

  const downloadPdfWithStatus = (pdfFile: File): void => {
    if (downloadPrintFile(pdfFile)) setInfo(`File PDF ukuran ${presetLabel} siap dibuka atau dicetak.`);
    else setWarning(`Gagal mengunduh file PDF ukuran ${presetLabel}.`);
  };

  const handleStandaloneSharePdf = (): void => {
    const bundle = getExportBundle();
    if (!bundle) { setWarning(`Gagal menyiapkan file PDF ${presetLabel}. Muat ulang pratinjau lalu coba lagi.`); return; }
    const sharedText = `Menu Bagikan iOS dibuka (PDF ${presetLabel}). Pilih Cetak (AirPrint) atau aplikasi printer thermal Anda.`;
    void sharePrintFilesWithGesture([bundle.pdfFile], shareTitle).then((outcome) =>
      applyShareOutcome(outcome, sharedText, () => openHttpPngFallback(bundle)),
    );
  };

  const handleStandalonePngAction = (): void => {
    if (!hasWebShareApi) {
      if (showPngSheet) { setShowPngSheet(false); return; }
      const bundle = getExportBundle();
      syncPngBundleState(bundle);
      setShowPngSheet(true);
      if (!bundle) setWarning(`Gagal menyiapkan gambar stiker ${presetLabel}.`);
      return;
    }
    const bundle = getExportBundle();
    if (!bundle) { setWarning(`Gagal menyiapkan gambar stiker ${presetLabel}. Muat ulang pratinjau lalu coba lagi.`); return; }
    const sharedText = `Menu Bagikan iOS dibuka (${itemCount} gambar PNG ${presetLabel}). Pilih Cetak atau aplikasi printer thermal Anda.`;
    void sharePrintFilesWithGesture(bundle.pngFiles, shareTitle).then((outcome) =>
      applyShareOutcome(outcome, sharedText, () => openHttpPngFallback(bundle)),
    );
  };

  const handleBrowserPdfAction = (): void => {
    const bundle = getExportBundle();
    if (!bundle) { setWarning(`Gagal menyiapkan file PDF ${presetLabel}. Muat ulang pratinjau lalu coba lagi.`); return; }
    if (isTouchMobileBrowser() && canSharePrintFiles([bundle.pdfFile])) {
      const sharedText = `Menu Bagikan iOS dibuka (PDF ${presetLabel}). Pilih Cetak (AirPrint) atau aplikasi printer thermal Anda.`;
      void sharePrintFilesWithGesture([bundle.pdfFile], shareTitle).then((outcome) =>
        applyShareOutcome(outcome, sharedText, () => downloadPdfWithStatus(bundle.pdfFile)),
      );
      return;
    }
    downloadPdfWithStatus(bundle.pdfFile);
  };

  const handleCopyLink = (): void => {
    void copyCurrentUrlForSafari().then((ok) => {
      setCopiedLink(ok);
      if (ok) setInfo('Tautan berhasil disalin. Buka Safari lalu tempel tautan untuk mencetak langsung.');
      else setWarning('Tautan tidak dapat disalin otomatis. Salin alamat halaman lalu buka di Safari.');
    });
  };

  const activeBanner: ActionBanner | null =
    status ?? (silentNoOpNotice ? { role: 'alert', tone: 'warning', text: silentNoOpNotice } : null);
  const imgWidth = pngDims?.widthPx ?? widthPx;
  const imgHeight = pngDims?.heightPx ?? heightPx;
  const secondaryBtnClass =
    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold tabular-nums text-[#14171A] hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-55';
  const primaryBtnClass =
    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold tabular-nums text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55';

  return (
    <>
      {activeBanner && (
        <div
          role={activeBanner.role}
          className={`border-t px-4 py-2.5 text-xs sm:px-5 ${
            activeBanner.tone === 'warning'
              ? 'border-alora-warning-border bg-alora-warning-soft text-alora-warning-ink'
              : 'border-alora-info-border bg-alora-info-soft text-alora-info-ink'
          }`}
        >
          {activeBanner.text}
        </div>
      )}

      {showPngSheet && (
        <div className="max-h-56 overflow-y-auto border-t border-alora-border bg-white px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#14171A]">
              Tekan dan tahan gambar stiker {presetLabel} di bawah, pilih Bagikan, lalu pilih Cetak
            </p>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-2 text-xs font-semibold text-[#14171A] hover:bg-white"
            >
              {copiedLink ? <Check className="h-4 w-4 text-alora-navy" /> : <Copy className="h-4 w-4 text-alora-navy" />}
              <span>{copiedLink ? 'Tautan Disalin' : 'Salin Tautan untuk Safari'}</span>
            </button>
          </div>
          {pngUrls.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
              {pngUrls.map((url, idx) => (
                <img
                  key={`${items[idx]?.qrCode ?? 'label'}-${idx}`}
                  src={url}
                  alt={`Stiker thermal ${items[idx]?.qrCode ?? idx + 1} ${presetLabel}`}
                  width={imgWidth}
                  height={imgHeight}
                  className="h-auto w-full max-w-[260px] rounded border border-black bg-white"
                />
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col-reverse gap-2 border-t border-alora-border bg-alora-linen px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-5">
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-stone"
        >
          Tutup
        </button>
        {isIosStandalone ? (
          <>
            <button type="button" disabled={itemCount === 0} onClick={handleStandalonePngAction} className={secondaryBtnClass}>
              <ImageIcon className="h-4 w-4 text-alora-navy" />
              {hasWebShareApi ? `Bagikan Gambar PNG (${itemCount})` : 'Gambar Stiker PNG'}
            </button>
            <button type="button" disabled={itemCount === 0} onClick={handleStandaloneSharePdf} className={primaryBtnClass}>
              <Share2 className="h-4 w-4" />
              Bagikan / Cetak PDF {presetLabel} ({itemCount})
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={itemCount === 0} onClick={handleBrowserPdfAction} className={secondaryBtnClass}>
              <FileDown className="h-4 w-4 text-alora-navy" />
              PDF {presetLabel}
            </button>
            <button type="button" disabled={itemCount === 0} onClick={onSynchronousPrint} className={primaryBtnClass}>
              <Printer className="h-4 w-4" />
              Cetak Stiker Thermal ({itemCount})
            </button>
          </>
        )}
      </div>
    </>
  );
};
