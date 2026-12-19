import React, { useEffect, useRef, useState } from 'react';
import { Printer, Share2, X } from 'lucide-react';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useAloraStore } from '../../store/useAloraStore';
import {
  A4_SHARE_STATUS_MESSAGES,
  buildA4PdfFileFromSpec,
  extractA4PdfSpecFromContainer,
  shareA4PdfWithGesture,
  type A4PdfOrientation,
} from '../../utils/a4PdfDocumentBuilder';
import { formatDateWib } from '../../utils/formatters';
import { AloraPrintBrandLockup } from '../brand/AloraPrintBrandLockup';
import {
  AloraPrintPortal,
  detectIosStandaloneWebApp,
  isIosTouchDevice,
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
  pdfOrientation?: A4PdfOrientation;
  onBuildPdfFile?: () => File | null;
  children: React.ReactNode;
  onClose: () => void;
}

export function buildA4PrintPageCss(pdfOrientation: A4PdfOrientation = 'portrait'): string {
  return `@page { size: A4 ${pdfOrientation === 'landscape' ? 'landscape' : 'portrait'}; margin: 12mm; }`;
}
const IOS_SILENT_PRINT_NOTICE =
  'Dialog cetak tidak terbuka otomatis. Buka halaman ini di Safari untuk cetak langsung ke printer.';
const DEFAULT_SILENT_PRINT_NOTICE =
  'Dialog cetak tidak terbuka otomatis. Pastikan popup/cetak browser diizinkan atau gunakan tombol Cetak dari menu browser.';

export function getA4SilentPrintNotice(ua?: string, maxTouchPoints?: number): string {
  return isIosTouchDevice(ua, maxTouchPoints) ? IOS_SILENT_PRINT_NOTICE : DEFAULT_SILENT_PRINT_NOTICE;
}

export const PrintA4Modal: React.FC<PrintA4ModalProps> = ({
  open,
  documentTitle,
  documentCode,
  subtitle,
  signatures = [{ roleTitle: 'Dibuat Oleh' }, { roleTitle: 'Diperiksa Oleh' }, { roleTitle: 'Disetujui Oleh' }],
  pdfOrientation = 'portrait',
  onBuildPdfFile,
  children,
  onClose,
}) => {
  const { companySettings } = useAloraStore();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const isIosStandalone = detectIosStandaloneWebApp();

  useModalDialogA11y({ open, containerRef: dialogRef, onClose });

  useEffect(() => {
    if (!open) return;
    setStatusNotice(null);
  }, [open, documentTitle, documentCode]);

  if (!open) return null;

  const printTimestampLabel = formatDateWib(new Date().toISOString(), true);
  const printTitle = `${companySettings.companyName}-${documentTitle}`;

  const handlePrint = (): void => {
    setStatusNotice(null);
    triggerSynchronousPrint(printTitle, {
      onSilentNoOp: () => setStatusNotice(getA4SilentPrintNotice()),
    });
  };

  const buildPdfFileSync = (): File | null => {
    const customFile = onBuildPdfFile?.();
    if (customFile) return customFile;
    const spec = extractA4PdfSpecFromContainer(sheetRef.current, {
      companyName: companySettings.companyName,
      address: companySettings.address,
      phone: companySettings.phone,
      documentTitle,
      documentCode,
      subtitle,
      printedAtLabel: printTimestampLabel,
      orientation: pdfOrientation,
      signatures,
    });
    return buildA4PdfFileFromSpec(spec, `${companySettings.companyName}-${documentCode || documentTitle}`);
  };

  const handleIosStandaloneShare = (): void => {
    setStatusNotice(null);
    const pdfFile = buildPdfFileSync();
    if (!pdfFile) {
      setStatusNotice(A4_SHARE_STATUS_MESSAGES.error);
      return;
    }
    void shareA4PdfWithGesture(pdfFile, documentTitle).then((status) => {
      if (status === 'shared') setStatusNotice(A4_SHARE_STATUS_MESSAGES.shared);
      else if (status === 'downloaded') setStatusNotice(A4_SHARE_STATUS_MESSAGES.downloaded);
      else if (status === 'error') setStatusNotice(A4_SHARE_STATUS_MESSAGES.error);
      else setStatusNotice(null);
    });
  };

  const renderPrintableSheet = (attachRef: boolean) => (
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
      <div data-a4-pdf-body="true" className="mt-5 text-xs">{children}</div>
      {signatures.length > 0 && (
        <div
          className="mt-10 grid gap-6 pt-4 text-center text-xs"
          style={{ gridTemplateColumns: `repeat(${signatures.length}, minmax(0, 1fr))` }}
        >
          {signatures.map((sig) => (
            <div key={sig.roleTitle} className="flex flex-col justify-between">
              <span className="font-medium text-[#334155] print:text-black">{sig.roleTitle}</span>
              <div className="mt-14 border-t border-black pt-1 font-semibold">
                {sig.personName || '( ................................. )'}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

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
              <p className="text-xs text-[#E6DEC8]">
                Kop resmi {companySettings.companyName} ({companySettings.address})
              </p>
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

          <div className="flex-1 overflow-x-auto overflow-y-auto bg-alora-stone p-3 sm:p-6">
            <p className="mb-2 text-center text-xs font-medium text-[#475569] sm:hidden print:hidden">
              Geser ke kanan untuk melihat lembar A4 penuh
            </p>
            {renderPrintableSheet(true)}
          </div>

          {statusNotice && (
            <div role="status" className="border-t border-alora-info-border bg-alora-info-soft px-4 py-2.5 text-xs text-alora-info-ink sm:px-5">
              {statusNotice}
            </div>
          )}

          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t border-alora-border bg-alora-linen px-4 py-3 sm:flex sm:flex-row sm:items-center sm:justify-end sm:px-5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-stone"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={isIosStandalone ? handleIosStandaloneShare : handlePrint}
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-3 sm:px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              {isIosStandalone ? (
                <>
                  <Share2 className="h-4 w-4" />
                  Bagikan untuk Cetak
                </>
              ) : (
                <>
                  <Printer className="h-4 w-4" />
                  Cetak Dokumen A4
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <AloraPrintPortal open={open} pageCss={buildA4PrintPageCss(pdfOrientation)}>
        {renderPrintableSheet(false)}
      </AloraPrintPortal>
    </>
  );
};
