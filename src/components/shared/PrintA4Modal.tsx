import React, { useRef } from 'react';
import { Printer, X } from 'lucide-react';
import { useReactToPrint } from 'react-to-print';
import { useAloraStore } from '../../store/useAloraStore';
import { formatDateWib } from '../../utils/formatters';
import { AloraLogo } from '../brand/AloraLogo';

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

export const PrintA4Modal: React.FC<PrintA4ModalProps> = ({
  open,
  documentTitle,
  documentCode,
  subtitle,
  signatures = [
    { roleTitle: 'Dibuat Oleh' },
    { roleTitle: 'Diperiksa Oleh' },
    { roleTitle: 'Disetujui Oleh' },
  ],
  children,
  onClose,
}) => {
  const { companySettings } = useAloraStore();
  const sheetRef = useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: sheetRef,
    documentTitle: `${companySettings.companyName}-${documentTitle}`,
    pageStyle: `
      @page {
        size: A4 portrait;
        margin: 12mm;
      }
      @media print {
        body {
          background: #FFFFFF !important;
          color: #000000 !important;
        }
      }
    `,
  });

  if (!open) return null;

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau Cetak A4 — ${documentTitle}`}
    >
      <div className="alora-modal-enter flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-alora-navy-light bg-alora-navy px-4 py-3.5 text-white sm:px-5">
          <div>
            <h3 className="font-display text-sm font-semibold">
              Pratinjau Cetak A4 — {documentTitle}
            </h3>
            <p className="text-[11px] text-slate-300">
              Kop resmi {companySettings.companyName} ({companySettings.address})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau dokumen"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-x-auto overflow-y-auto bg-alora-stone p-3 sm:p-6">
          <p className="mb-2 text-center text-[11px] font-medium text-[#475569] sm:hidden print:hidden">
            Geser ke kanan untuk melihat lembar A4 penuh
          </p>
          <div
            ref={sheetRef}
            className="mx-auto min-w-[640px] max-w-[210mm] rounded-xl border border-alora-border bg-white p-6 text-black shadow-2xs sm:min-w-0 sm:p-8 print:min-w-0 print:border-none print:p-0 print:shadow-none"
          >
            {/* Official Alora Garment Letterhead */}
            <div className="flex items-start justify-between border-b-2 border-black pb-4">
              <div className="flex items-center gap-3">
                <AloraLogo variant="monochrome" size="md" showWordmark={false} />
                <div>
                  <h1 className="text-lg font-bold tracking-wider uppercase">
                    {companySettings.companyName}
                  </h1>
                  <p className="text-xs text-[#334155] print:text-black">{companySettings.address}</p>
                  <p className="font-mono text-xs text-[#334155] print:text-black">Telp: {companySettings.phone}</p>
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold uppercase">{documentTitle}</div>
                {documentCode && (
                  <div className="mt-0.5 font-mono text-xs font-semibold">{documentCode}</div>
                )}
                <div className="mt-0.5 font-mono text-[11px] text-[#334155] print:text-black">
                  Tgl Cetak: {formatDateWib(new Date().toISOString(), true)} WIB
                </div>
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
        </div>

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
            onClick={() => handlePrint()}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
          >
            <Printer className="h-4 w-4" />
            Cetak Dokumen A4 / PDF
          </button>
        </div>
      </div>
    </div>
  );
};
