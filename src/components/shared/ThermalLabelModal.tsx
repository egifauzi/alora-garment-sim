import React, { useRef, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useReactToPrint } from 'react-to-print';
import { normalizeQrPayload } from '../../utils/formatters';
import { AloraPrintBrandLockup } from '../brand/AloraPrintBrandLockup';

export type ThermalLabelPreset = '40x30' | '50x30';

export interface ThermalLabelItem {
  qrCode: string;
  title: string;
  subtitle: string;
  metaRight?: string;
  isFinishedGoods?: boolean;
}

export interface ThermalLabelModalProps {
  open: boolean;
  heading?: string;
  items: ThermalLabelItem[];
  defaultPreset?: ThermalLabelPreset;
  onClose: () => void;
}

export const ThermalLabelModal: React.FC<ThermalLabelModalProps> = ({
  open,
  heading = 'Cetak Stiker Thermal Tempel',
  items,
  defaultPreset = '50x30',
  onClose,
}) => {
  const [preset, setPreset] = useState<ThermalLabelPreset>(defaultPreset);
  const printRef = useRef<HTMLDivElement>(null);

  const widthMm = preset === '40x30' ? 40 : 50;
  const heightMm = 30;

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Alora-Thermal-${preset}-${items.length}`,
    pageStyle: `
      @page {
        size: ${widthMm}mm ${heightMm}mm;
        margin: 0mm;
      }
      @media print {
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          background: #FFFFFF !important;
          color: #000000 !important;
        }
        .alora-brand-wordmark {
          font-family: var(--font-brand-wordmark, "Cinzel", "Cormorant Garamond", Georgia, serif) !important;
          color: #000000 !important;
        }
      }
    `,
  });

  if (!open) return null;

  const hasFgNotice = items.some((i) => i.isFinishedGoods);

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={heading}
    >
      <div className="alora-modal-enter flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-alora-navy-light bg-alora-navy px-4 py-3.5 text-white sm:px-5">
          <div>
            <h3 className="font-display text-sm font-semibold">{heading}</h3>
            <p className="text-xs text-slate-300 tabular-nums">
              Stiker Thermal Tempel ({items.length} label siap cetak)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal cetak stiker"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-alora-border bg-alora-linen px-4 py-3 text-xs sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[#14171A]">Ukuran Stiker:</span>
            <button
              type="button"
              onClick={() => setPreset('40x30')}
              className={`min-h-11 rounded-xl border px-3 py-1.5 font-medium tabular-nums transition-colors ${
                preset === '40x30'
                  ? 'border-alora-navy bg-alora-navy text-white'
                  : 'border-alora-border-strong bg-white text-[#14171A] hover:bg-alora-stone'
              }`}
            >
              40 x 30 mm
            </button>
            <button
              type="button"
              onClick={() => setPreset('50x30')}
              className={`min-h-11 rounded-xl border px-3 py-1.5 font-medium tabular-nums transition-colors ${
                preset === '50x30'
                  ? 'border-alora-navy bg-alora-navy text-white'
                  : 'border-alora-border-strong bg-white text-[#14171A] hover:bg-alora-stone'
              }`}
            >
              50 x 30 mm
            </button>
          </div>

          {hasFgNotice && (
            <span className="rounded-lg border border-alora-warning-border bg-alora-warning-soft px-2.5 py-1 text-xs font-semibold text-alora-warning-ink">
              Wajib tempel di polybag SETELAH baju dingin dari Uap
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto bg-alora-stone p-4 sm:p-5">
          <div ref={printRef} className="flex flex-col items-center gap-3 print:block print:gap-0">
            {items.map((item, idx) => {
              const safeQr = normalizeQrPayload(item.qrCode);
              return (
                <div
                  key={`${safeQr}-${idx}`}
                  style={{
                    width: `${widthMm}mm`,
                    height: `${heightMm}mm`,
                    breakAfter: idx < items.length - 1 ? 'page' : 'auto',
                  }}
                  className={`box-border flex flex-col justify-between overflow-hidden border border-black bg-white text-black shadow-2xs print:border-none print:shadow-none ${
                    preset === '40x30' ? 'p-1' : 'p-1.5'
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-black pb-0.5">
                    <AloraPrintBrandLockup variant="thermal" companyName="ALORA GARMENT" />
                    {item.metaRight && (
                      <span className="font-mono text-[0.5rem] font-bold">{item.metaRight}</span>
                    )}
                  </div>

                  <div
                    className={`flex flex-1 items-center pt-0.5 ${
                      preset === '40x30' ? 'gap-1' : 'gap-1.5'
                    }`}
                  >
                    <QRCodeSVG
                      value={safeQr}
                      size={preset === '40x30' ? 46 : 58}
                      level="Q"
                      bgColor="#FFFFFF"
                      fgColor="#000000"
                      marginSize={0}
                    />
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="truncate font-mono text-[0.53125rem] font-bold">{safeQr}</div>
                      <div className="mt-[1px] line-clamp-1 text-[0.5rem] font-semibold leading-tight">
                        {item.title}
                      </div>
                      <div
                        className={`mt-[1px] break-words font-mono leading-tight ${
                          preset === '40x30'
                            ? 'line-clamp-3 text-[0.40625rem]'
                            : 'line-clamp-2 text-[0.46875rem]'
                        }`}
                      >
                        {item.subtitle}
                      </div>
                      {item.isFinishedGoods && (
                        <div className="mt-[1px] font-mono text-[0.375rem] font-bold leading-none uppercase">
                          TEMPEL PASCA UAP DINGIN
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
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
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold tabular-nums text-white hover:bg-alora-navy-light"
          >
            <Printer className="h-4 w-4" />
            Cetak Stiker Thermal ({items.length})
          </button>
        </div>
      </div>
    </div>
  );
};
