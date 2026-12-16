import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Printer, X } from 'lucide-react';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useAloraStore } from '../../store/useAloraStore';
import { formatDateWib } from '../../utils/formatters';
import { AloraPrintBrandLockup } from '../brand/AloraPrintBrandLockup';
import { AloraPrintPortal, detectIosStandaloneWebApp, triggerSynchronousPrint } from './AloraPrintPortal';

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

const A4_PRINT_PAGE_CSS = `@page { size: A4 portrait; margin: 12mm; }`;
const SILENT_PRINT_NOTICE =
  'Dialog cetak tidak terbuka otomatis. Buka halaman ini di Safari untuk cetak langsung ke printer.';
const IOS_STANDALONE_A4_NOTICE =
  'Mode aplikasi layar utama iOS tidak mendukung cetak dokumen A4 langsung. Buka halaman ini di Safari untuk mencetak dokumen A4.';
const SAFARI_COPIED_NOTICE =
  'Alamat halaman telah disalin. Buka Safari lalu tempel alamat untuk mencetak dokumen A4.';
const SAFARI_FALLBACK_NOTICE =
  'Buka Safari lalu kunjungi alamat halaman ini untuk mencetak dokumen A4.';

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
  const [silentNoOpNotice, setSilentNoOpNotice] = useState<string | null>(null);
  const isIosStandalone = detectIosStandaloneWebApp();

  useModalDialogA11y({ open, containerRef: dialogRef, onClose });

  useEffect(() => {
    if (!open) return;
    setSilentNoOpNotice(null);
  }, [open, documentTitle, documentCode]);

  if (!open) return null;

  const printTimestampLabel = formatDateWib(new Date().toISOString(), true);
  const printTitle = `${companySettings.companyName}-${documentTitle}`;

  const handlePrint = (): void => {
    setSilentNoOpNotice(null);
    triggerSynchronousPrint(printTitle, {
      onSilentNoOp: () => setSilentNoOpNotice(SILENT_PRINT_NOTICE),
    });
  };

  const handleOpenInSafari = (): void => {
    const currentUrl = typeof window !== 'undefined' ? window.location?.href ?? '' : '';
    try {
      if (currentUrl && typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
        void navigator.clipboard.writeText(currentUrl).then(
          () => setSilentNoOpNotice(SAFARI_COPIED_NOTICE),
          () => setSilentNoOpNotice(SAFARI_FALLBACK_NOTICE),
        );
        return;
      }
    } catch {
      /* fallback notice below */
    }
    setSilentNoOpNotice(SAFARI_FALLBACK_NOTICE);
  };

  const activeNotice = silentNoOpNotice ?? (isIosStandalone ? IOS_STANDALONE_A4_NOTICE : null);

  const printableSheet = (
    <div className="mx-auto min-w-[640px] max-w-[210mm] rounded-xl border border-alora-border bg-white p-6 text-black shadow-2xs sm:min-w-0 sm:p-8 print:mx-0 print:min-w-0 print:max-w-none print:rounded-none print:border-none print:p-0 print:shadow-none">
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
            {printableSheet}
          </div>

          {activeNotice && (
            <div role="status" className="border-t border-alora-info-border bg-alora-info-soft px-4 py-2.5 text-xs text-alora-info-ink sm:px-5">
              {activeNotice}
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
            <button
              type="button"
              onClick={isIosStandalone ? handleOpenInSafari : handlePrint}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              {isIosStandalone ? (
                <>
                  <ExternalLink className="h-4 w-4" />
                  Buka di Safari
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

      <AloraPrintPortal open={open} pageCss={A4_PRINT_PAGE_CSS}>
        {printableSheet}
      </AloraPrintPortal>
    </>
  );
};
