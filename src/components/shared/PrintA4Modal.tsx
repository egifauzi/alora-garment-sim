import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, FileDown, Printer, Share2, X } from 'lucide-react';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useAloraStore } from '../../store/useAloraStore';
import { formatDateWib } from '../../utils/formatters';
import { buildA4DomVectorPdf } from '../../utils/pdfBinaryWriter';
import { AloraPrintBrandLockup } from '../brand/AloraPrintBrandLockup';
import {
  AloraPrintPortal,
  canSharePrintFiles,
  copyCurrentUrlForSafari,
  detectIosStandaloneWebApp,
  downloadPrintFile,
  isTouchMobileBrowser,
  type SharePrintOutcome,
  sharePrintFilesWithGesture,
  triggerSynchronousPrint,
} from './AloraPrintPortal';

export interface SignatureColumn {
  roleTitle: string;
  personName?: string;
}

export interface PrintA4ModalProps {
  open: boolean;
  documentTitle: string;
  documentCode?: string;
  subtitle?: string;
  signatures?: SignatureColumn[];
  children: React.ReactNode;
  onClose: () => void;
}

interface A4StatusBanner {
  role: 'status' | 'alert';
  tone: 'info' | 'warning';
  text: string;
}

const A4_PRINT_PAGE_CSS = `@page { size: A4 portrait; margin: 12mm; }`;

export const PrintA4Modal: React.FC<PrintA4ModalProps> = ({
  open,
  documentTitle,
  documentCode,
  subtitle,
  signatures = [{ roleTitle: 'Dibuat Oleh' }, { roleTitle: 'Diperiksa Oleh' }, { roleTitle: 'Disetujui Oleh' }],
  children,
  onClose,
}) => {
  const { companySettings } = useAloraStore();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<A4StatusBanner | null>(null);
  const [showCopySafari, setShowCopySafari] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useModalDialogA11y({ open, containerRef: dialogRef, onClose });

  useEffect(() => {
    if (!open) return;
    setStatus(null);
    setShowCopySafari(false);
    setCopiedLink(false);
  }, [open, documentTitle, documentCode]);

  if (!open) return null;

  const printTimestampLabel = formatDateWib(new Date().toISOString(), true);
  const isIosStandalone = detectIosStandaloneWebApp();
  const hasWebShareApi =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
  const printTitle = `${companySettings.companyName}-${documentTitle}`;
  const shareTitle = `${companySettings.companyName} ${documentTitle}`;
  const setInfo = (text: string): void => setStatus({ role: 'status', tone: 'info', text });
  const setWarning = (text: string): void => setStatus({ role: 'alert', tone: 'warning', text });

  const buildA4PdfFile = (): File => {
    const pdfBytes = buildA4DomVectorPdf({ title: documentTitle, rootEl: sheetRef.current });
    const safeName = printTitle.trim().replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'Alora-Dokumen-A4';
    return new File([new Uint8Array(pdfBytes)], `${safeName}.pdf`, { type: 'application/pdf' });
  };

  const applyShareOutcome = (outcome: SharePrintOutcome, onFallback: () => void): void => {
    if (outcome === 'shared') setInfo('Menu Bagikan iOS dibuka (PDF A4). Pilih Cetak (AirPrint) atau Simpan ke File.');
    else if (outcome === 'cancelled') setInfo('Menu Bagikan ditutup. Belum ada dokumen yang dikirim ke printer.');
    else onFallback();
  };

  const downloadA4WithStatus = (pdfFile: File): void => {
    if (downloadPrintFile(pdfFile)) setInfo('File PDF A4 siap dibuka atau dicetak.');
    else setWarning('Gagal mengunduh file PDF A4.');
  };

  const handlePrint = (): void => {
    setStatus(null);
    triggerSynchronousPrint(printTitle, {
      onSilentNoOp: () =>
        setWarning('Dialog cetak browser tidak muncul otomatis di perangkat ini. Gunakan tombol PDF A4 di bawah untuk membuka atau mencetak dokumen.'),
    });
  };

  const handleStandaloneSharePdf = (): void => {
    const pdfFile = buildA4PdfFile();
    void sharePrintFilesWithGesture([pdfFile], shareTitle).then((outcome) =>
      applyShareOutcome(outcome, () => {
        setShowCopySafari(true);
        setWarning('Menu Bagikan otomatis memerlukan HTTPS (aktif penuh di tautan online). Salin tautan di bawah lalu buka di Safari untuk mencetak dokumen A4.');
      }),
    );
  };

  const handleBrowserPdfAction = (): void => {
    const pdfFile = buildA4PdfFile();
    if (isTouchMobileBrowser() && canSharePrintFiles([pdfFile])) {
      void sharePrintFilesWithGesture([pdfFile], shareTitle).then((outcome) =>
        applyShareOutcome(outcome, () => downloadA4WithStatus(pdfFile)),
      );
      return;
    }
    downloadA4WithStatus(pdfFile);
  };

  const handleCopyLink = (): void => {
    void copyCurrentUrlForSafari().then((ok) => {
      setCopiedLink(ok);
      if (ok) setInfo('Tautan berhasil disalin. Buka Safari lalu tempel tautan untuk mencetak dokumen A4.');
      else setWarning('Tautan tidak dapat disalin otomatis. Salin alamat halaman lalu buka di Safari.');
    });
  };

  const renderPrintableSheet = (attachRef: boolean): React.ReactElement => (
    <div
      ref={attachRef ? sheetRef : undefined}
      className="mx-auto min-w-[640px] max-w-[210mm] rounded-xl border border-alora-border bg-white p-6 text-black shadow-2xs sm:min-w-0 sm:p-8 print:mx-0 print:min-w-0 print:max-w-none print:rounded-none print:border-none print:p-0 print:shadow-none"
    >
      <div className="flex items-center justify-between gap-4 border-b-2 border-black pb-4">
        <AloraPrintBrandLockup
          variant="a4-header"
          companyName={companySettings.companyName}
          address={companySettings.address}
          phone={companySettings.phone}
        />
        <div className="shrink-0 text-right">
          <div className="text-sm font-bold uppercase">{documentTitle}</div>
          {documentCode && <div className="mt-0.5 font-mono text-xs font-semibold">{documentCode}</div>}
          <div className="mt-0.5 text-xs tabular-nums text-[#334155] print:text-black">Tgl Cetak: {printTimestampLabel} WIB</div>
          {subtitle && <div className="mt-0.5 text-xs text-[#334155] print:text-black">{subtitle}</div>}
        </div>
      </div>
      <div className="mt-5 text-xs">{children}</div>
      {signatures.length > 0 && (
        <div className="mt-10 grid gap-6 pt-4 text-center text-xs" style={{ gridTemplateColumns: `repeat(${signatures.length}, minmax(0, 1fr))` }}>
          {signatures.map((sig) => (
            <div key={sig.roleTitle} className="flex flex-col justify-between">
              <span className="font-medium text-[#334155] print:text-black">{sig.roleTitle}</span>
              <div className="mt-14 border-t border-black pt-1 font-semibold">{sig.personName || '( ................................. )'}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const secondaryBtnClass = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#14171A] hover:bg-alora-stone';
  const primaryBtnClass = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light';

  return (
    <>
      <div
        className="alora-scrim-frost fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={`Pratinjau Cetak A4: ${documentTitle}`}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          className="alora-modal-enter flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
        >
          <div className="flex items-center justify-between border-b border-alora-navy-light bg-alora-navy px-4 py-3.5 text-white sm:px-5">
            <div>
              <h3 className="font-display text-sm font-semibold">Pratinjau Cetak A4: {documentTitle}</h3>
              <p className="text-xs text-[#E6DEC8]">Kop resmi {companySettings.companyName} ({companySettings.address})</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau dokumen"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#E6DEC8] hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {isIosStandalone && (
            <div className="border-b border-alora-info-border bg-alora-info-soft px-4 py-2 text-xs text-alora-info-ink sm:px-5">
              Aplikasi layar utama iPhone/iPad tidak mendukung dialog cetak otomatis browser. Gunakan tombol Bagikan / Cetak PDF A4 di bawah untuk membuka Menu Bagikan iOS.
            </div>
          )}

          <div className="flex-1 overflow-x-auto overflow-y-auto bg-alora-stone p-3 sm:p-6">
            <p className="mb-2 text-center text-xs font-medium text-[#475569] sm:hidden print:hidden">Geser ke kanan untuk melihat lembar A4 penuh</p>
            {renderPrintableSheet(true)}
          </div>

          {status && (
            <div
              role={status.role}
              className={`border-t px-4 py-2.5 text-xs sm:px-5 ${
                status.tone === 'warning'
                  ? 'border-alora-warning-border bg-alora-warning-soft text-alora-warning-ink'
                  : 'border-alora-info-border bg-alora-info-soft text-alora-info-ink'
              }`}
            >
              {status.text}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-alora-border bg-alora-linen px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-5">
            <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-stone">
              Tutup
            </button>
            {isIosStandalone ? (
              <>
                {(showCopySafari || !hasWebShareApi) && (
                  <button type="button" onClick={handleCopyLink} className={secondaryBtnClass}>
                    {copiedLink ? <Check className="h-4 w-4 text-alora-navy" /> : <Copy className="h-4 w-4 text-alora-navy" />}
                    <span>{copiedLink ? 'Tautan Disalin' : 'Salin Tautan untuk Safari'}</span>
                  </button>
                )}
                <button type="button" onClick={handleStandaloneSharePdf} className={primaryBtnClass}>
                  <Share2 className="h-4 w-4" />
                  Bagikan / Cetak PDF A4
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={handleBrowserPdfAction} className={secondaryBtnClass}>
                  <FileDown className="h-4 w-4 text-alora-navy" />
                  PDF A4
                </button>
                <button type="button" onClick={handlePrint} className={primaryBtnClass}>
                  <Printer className="h-4 w-4" />
                  Cetak Dokumen A4 / PDF
                </button>
              </>
            )}
          </div>
        </div>
      </div>
      <AloraPrintPortal open={open} pageCss={A4_PRINT_PAGE_CSS}>{renderPrintableSheet(false)}</AloraPrintPortal>
    </>
  );
};
