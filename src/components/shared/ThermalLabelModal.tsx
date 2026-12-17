import React, { useEffect, useRef, useState } from 'react';
import { Printer, Share2, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { normalizeQrPayload } from '../../utils/formatters';
import {
  buildThermalPdfFileSync,
  extractQrSvgForegroundPaths,
  shareThermalPdfWithGesture,
} from '../../utils/thermalPdfShare';
import { AloraPrintBrandLockup } from '../brand/AloraPrintBrandLockup';
import { AloraPrintPortal, detectIosStandaloneWebApp, triggerSynchronousPrint } from './AloraPrintPortal';
import { AtelierChoiceCard } from './AtelierChoiceCard';

export type ThermalLabelPreset = '50x30' | '40x30' | '60x40' | '100x50';
export type ThermalHandlingMode = 'steam_cooldown' | 'grade_b_direct' | 'none';

export const THERMAL_PRESET_STORAGE_KEY = 'alora_thermal_preset_v1';
const SILENT_PRINT_NOTICE =
  'Dialog cetak tidak terbuka otomatis. Buka halaman ini di Safari untuk cetak langsung ke printer.';

export interface ThermalLabelItem {
  qrCode: string;
  title: string;
  subtitle: string;
  metaRight?: string;
  isFinishedGoods?: boolean;
  thermalHandling?: ThermalHandlingMode;
}

interface ThermalPresetLayout {
  widthMm: number; heightMm: number; choiceLabel: string; paddingCss: string; qrSize: number;
  gapClass: string; headerMetaClass: string; codeClass: string; titleClass: string; subtitleClass: string;
}

const THERMAL_PRESET_ORDER: readonly ThermalLabelPreset[] = ['50x30', '40x30', '60x40', '100x50'];

const THERMAL_PRESET_LAYOUTS: Record<ThermalLabelPreset, ThermalPresetLayout> = {
  '50x30': {
    widthMm: 50, heightMm: 30, choiceLabel: '50 x 30 mm', paddingCss: '1.5mm 1.8mm', qrSize: 58,
    gapClass: 'gap-1.5', headerMetaClass: 'text-[0.5rem]', codeClass: 'text-[0.5rem]',
    titleClass: 'text-[0.46875rem]', subtitleClass: 'line-clamp-2 text-[0.4375rem]',
  },
  '40x30': {
    widthMm: 40, heightMm: 30, choiceLabel: '40 x 30 mm', paddingCss: '1mm 1.2mm', qrSize: 46,
    gapClass: 'gap-1', headerMetaClass: 'text-[0.5rem]', codeClass: 'text-[0.46875rem]',
    titleClass: 'text-[0.4375rem]', subtitleClass: 'line-clamp-2 text-[0.375rem]',
  },
  '60x40': {
    widthMm: 60, heightMm: 40, choiceLabel: '60 x 40 mm', paddingCss: '2mm 2.4mm', qrSize: 80,
    gapClass: 'gap-2', headerMetaClass: 'text-[0.5625rem]', codeClass: 'text-[0.625rem]',
    titleClass: 'text-[0.5625rem]', subtitleClass: 'line-clamp-3 text-[0.5rem]',
  },
  '100x50': {
    widthMm: 100, heightMm: 50, choiceLabel: '100 x 50 mm', paddingCss: '2.5mm 3mm', qrSize: 108,
    gapClass: 'gap-3', headerMetaClass: 'text-[0.6875rem]', codeClass: 'text-[0.8125rem]',
    titleClass: 'text-[0.75rem]', subtitleClass: 'line-clamp-3 text-[0.625rem]',
  },
};

function isThermalLabelPreset(value: unknown): value is ThermalLabelPreset {
  return value === '50x30' || value === '40x30' || value === '60x40' || value === '100x50';
}

function readStoredThermalPreset(fallback: ThermalLabelPreset): ThermalLabelPreset {
  try {
    const stored = typeof window !== 'undefined' ? window.localStorage?.getItem(THERMAL_PRESET_STORAGE_KEY) : null;
    return isThermalLabelPreset(stored) ? stored : fallback;
  } catch { return fallback; }
}

function persistThermalPreset(nextPreset: ThermalLabelPreset): void {
  try {
    if (typeof window !== 'undefined') window.localStorage?.setItem(THERMAL_PRESET_STORAGE_KEY, nextPreset);
  } catch { /* ignore restricted storage */ }
}

export function resolveThermalHandling(
  item: Pick<ThermalLabelItem, 'thermalHandling' | 'isFinishedGoods'>,
): ThermalHandlingMode {
  if (item.thermalHandling !== undefined) return item.thermalHandling;
  return item.isFinishedGoods ? 'steam_cooldown' : 'none';
}

export interface ThermalLabelModalProps {
  open: boolean; heading?: string; items: ThermalLabelItem[];
  defaultPreset?: ThermalLabelPreset; companyName?: string; onClose: () => void;
}

export const ThermalLabelModal: React.FC<ThermalLabelModalProps> = ({
  open,
  heading = 'Cetak Stiker Thermal Tempel',
  items,
  defaultPreset = '50x30',
  companyName,
  onClose,
}) => {
  const [preset, setPreset] = useState<ThermalLabelPreset>(() => readStoredThermalPreset(defaultPreset));
  const [silentNoOpNotice, setSilentNoOpNotice] = useState<string | null>(null);
  const optionalStore = useOptionalAloraStore();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const labelsContainerRef = useRef<HTMLDivElement | null>(null);
  const isIosStandalone = detectIosStandaloneWebApp();

  useModalDialogA11y({ open, containerRef: dialogRef, onClose });
  useEffect(() => { if (open) setPreset(readStoredThermalPreset(defaultPreset)); }, [open, defaultPreset]);
  useEffect(() => { setSilentNoOpNotice(null); }, [open, preset, items.length]);

  if (!open) return null;

  const layout = THERMAL_PRESET_LAYOUTS[preset] ?? THERMAL_PRESET_LAYOUTS['50x30'];
  const { widthMm, heightMm } = layout;
  const resolvedCompanyName =
    (companyName ?? optionalStore?.companySettings.companyName ?? 'ALORA GARMENT').trim() || 'ALORA GARMENT';
  const fileBaseName = `${resolvedCompanyName}-Thermal-${preset}-${items.length}`;

  const thermalPageCss = `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0mm; }
@media print {
  html, body, html[data-alora-print-portal="active"] #alora-print-portal {
    width: ${widthMm}mm !important; max-width: ${widthMm}mm !important; min-width: 0 !important; min-height: 0 !important;
    margin: 0 !important; padding: 0 !important; background: #FFFFFF !important; color: #000000 !important; -webkit-text-size-adjust: 100% !important;
  }
  .alora-thermal-label-sheet {
    width: ${widthMm}mm !important; height: ${heightMm}mm !important; max-width: ${widthMm}mm !important; max-height: ${heightMm}mm !important;
    margin: 0 !important; overflow: hidden !important; box-sizing: border-box !important; break-inside: avoid !important; page-break-inside: avoid !important;
  }
}`;

  const handleSelectPreset = (nextPreset: ThermalLabelPreset): void => {
    setPreset(nextPreset);
    persistThermalPreset(nextPreset);
  };

  const handlePrint = (): void => {
    setSilentNoOpNotice(null);
    triggerSynchronousPrint(fileBaseName, { onSilentNoOp: () => setSilentNoOpNotice(SILENT_PRINT_NOTICE) });
  };

  const handleIosStandaloneShare = (): void => {
    setSilentNoOpNotice(null);
    const qrPathsByCode = extractQrSvgForegroundPaths(labelsContainerRef.current);
    const pdfFile = buildThermalPdfFileSync({
      items,
      preset,
      companyName: resolvedCompanyName,
      fileBaseName,
      qrPathsByCode,
    });
    if (!pdfFile) {
      setSilentNoOpNotice(SILENT_PRINT_NOTICE);
      return;
    }
    void shareThermalPdfWithGesture(pdfFile, heading).then((status) => {
      if (status === 'unsupported') setSilentNoOpNotice(SILENT_PRINT_NOTICE);
    });
  };

  const printableLabels = (
    <div className="flex min-w-max flex-col items-center gap-3 print:block print:min-w-0 print:gap-0">
      {items.map((item, idx) => {
        const safeQr = normalizeQrPayload(item.qrCode);
        return (
          <div
            key={`${safeQr}-${idx}`}
            style={{
              width: `${widthMm}mm`, height: `${heightMm}mm`, padding: layout.paddingCss,
              breakAfter: idx < items.length - 1 ? 'page' : 'auto',
              pageBreakAfter: idx < items.length - 1 ? 'always' : 'auto',
            }}
            className="alora-thermal-label-sheet box-border flex shrink-0 flex-col justify-between overflow-hidden border border-black bg-white text-black shadow-2xs print:border-none print:shadow-none"
          >
            <div className="flex min-w-0 items-center justify-between gap-1 border-b border-black pb-0.5">
              <AloraPrintBrandLockup variant="thermal" companyName={resolvedCompanyName} />
              {item.metaRight && (
                <span className={`shrink-0 whitespace-nowrap font-mono font-bold leading-none ${layout.headerMetaClass}`}>
                  {item.metaRight}
                </span>
              )}
            </div>
            <div className={`flex min-h-0 flex-1 items-center pt-0.5 ${layout.gapClass}`}>
              <div data-thermal-qr-code={safeQr} className="shrink-0">
                <QRCodeSVG value={safeQr} size={layout.qrSize} level="Q" bgColor="#FFFFFF" fgColor="#000000" marginSize={1} />
              </div>
              <div className="min-w-0 flex-1 leading-none">
                <div className={`truncate font-mono font-bold leading-[1.15] ${layout.codeClass}`}>{safeQr}</div>
                <div className={`mt-0.5 line-clamp-1 font-semibold leading-[1.15] ${layout.titleClass}`}>{item.title}</div>
                <div className={`mt-0.5 break-words font-mono leading-[1.15] ${layout.subtitleClass}`}>{item.subtitle}</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      <div className="alora-scrim-frost fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={heading}>
        <div ref={dialogRef} tabIndex={-1} className="alora-modal-enter flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl">
          <div className="flex items-center justify-between border-b border-alora-navy-light bg-alora-navy px-4 py-3.5 text-white sm:px-5">
            <div>
              <h3 className="font-display text-sm font-semibold">{heading}</h3>
              <p className="text-xs text-[#E6DEC8] tabular-nums">Stiker Thermal Tempel ({items.length} label siap cetak)</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Tutup modal cetak stiker" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#E6DEC8] hover:bg-white/10 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="border-b border-alora-border bg-alora-linen px-4 py-3 text-xs sm:px-5">
            <div className="flex flex-col gap-2">
              <span className="font-medium text-[#14171A]">Ukuran Stiker:</span>
              <div role="radiogroup" aria-label="Ukuran Stiker" className="alora-choice-group grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {THERMAL_PRESET_ORDER.map((presetKey) => (
                  <AtelierChoiceCard
                    key={presetKey}
                    selected={preset === presetKey}
                    onSelect={() => handleSelectPreset(presetKey)}
                    label={<span className="tabular-nums">{THERMAL_PRESET_LAYOUTS[presetKey].choiceLabel}</span>}
                  />
                ))}
              </div>
            </div>
          </div>

          <div ref={labelsContainerRef} className="flex-1 overflow-x-auto overflow-y-auto bg-alora-stone p-4 sm:p-5">{printableLabels}</div>

          {silentNoOpNotice && (
            <div role="status" className="border-t border-alora-info-border bg-alora-info-soft px-4 py-2.5 text-xs text-alora-info-ink sm:px-5">
              {silentNoOpNotice}
            </div>
          )}

          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t border-alora-border bg-alora-linen px-4 py-3 sm:flex sm:flex-row sm:items-center sm:justify-end sm:px-5">
            <button type="button" onClick={onClose} className="min-h-11 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-stone">
              Tutup
            </button>
            <button
              type="button"
              onClick={isIosStandalone ? handleIosStandaloneShare : handlePrint}
              disabled={items.length === 0}
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-3 sm:px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isIosStandalone ? (
                <>
                  <Share2 className="h-4 w-4" />
                  Bagikan untuk Cetak
                </>
              ) : (
                <>
                  <Printer className="h-4 w-4" />
                  Cetak Label
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <AloraPrintPortal open={open} pageCss={thermalPageCss}>{printableLabels}</AloraPrintPortal>
    </>
  );
};
