import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { normalizeQrPayload } from '../../utils/formatters';
import {
  buildThermalExportBundleSync,
  extractQrSvgForegroundPaths,
  type ThermalExportBundle,
} from '../../utils/thermalStickerRenderer';
import { AloraPrintBrandLockup } from '../brand/AloraPrintBrandLockup';
import {
  AloraPrintPortal,
  detectIosStandaloneWebApp,
  triggerSynchronousPrint,
} from './AloraPrintPortal';
import { AtelierChoiceCard } from './AtelierChoiceCard';
import { ThermalStandaloneActions } from './ThermalStandaloneActions';

export type ThermalLabelPreset = '50x30' | '40x30' | '60x40' | '100x50';
export type ThermalHandlingMode = 'steam_cooldown' | 'grade_b_direct' | 'none';

export interface ThermalLabelItem {
  qrCode: string;
  title: string;
  subtitle: string;
  metaRight?: string;
  isFinishedGoods?: boolean;
  thermalHandling?: ThermalHandlingMode;
}

interface ThermalPresetLayout {
  widthMm: number; heightMm: number; widthPx: number; heightPx: number;
  choiceLabel: string; paddingCss: string; qrSize: number; gapClass: string;
  headerMetaClass: string; codeClass: string; titleClass: string; subtitleClass: string; badgeClass: string;
}

const THERMAL_PRESET_ORDER: readonly ThermalLabelPreset[] = ['50x30', '40x30', '60x40', '100x50'];

const THERMAL_PRESET_LAYOUTS: Record<ThermalLabelPreset, ThermalPresetLayout> = {
  '50x30': {
    widthMm: 50, heightMm: 30, widthPx: 591, heightPx: 354,
    choiceLabel: '50 x 30 mm', paddingCss: '1.5mm 1.8mm', qrSize: 58, gapClass: 'gap-1.5',
    headerMetaClass: 'text-[0.5rem]', codeClass: 'text-[0.5rem]', titleClass: 'text-[0.46875rem]',
    subtitleClass: 'line-clamp-2 text-[0.4375rem]', badgeClass: 'px-1 py-0.5 text-[0.34375rem]',
  },
  '40x30': {
    widthMm: 40, heightMm: 30, widthPx: 472, heightPx: 354,
    choiceLabel: '40 x 30 mm', paddingCss: '1mm 1.2mm', qrSize: 46, gapClass: 'gap-1',
    headerMetaClass: 'text-[0.5rem]', codeClass: 'text-[0.46875rem]', titleClass: 'text-[0.4375rem]',
    subtitleClass: 'line-clamp-2 text-[0.375rem]', badgeClass: 'px-0.5 py-0.5 text-[0.3125rem]',
  },
  '60x40': {
    widthMm: 60, heightMm: 40, widthPx: 709, heightPx: 472,
    choiceLabel: '60 x 40 mm', paddingCss: '2mm 2.4mm', qrSize: 80, gapClass: 'gap-2',
    headerMetaClass: 'text-[0.5625rem]', codeClass: 'text-[0.625rem]', titleClass: 'text-[0.5625rem]',
    subtitleClass: 'line-clamp-3 text-[0.5rem]', badgeClass: 'px-1 py-0.5 text-[0.40625rem]',
  },
  '100x50': {
    widthMm: 100, heightMm: 50, widthPx: 1181, heightPx: 591,
    choiceLabel: '100 x 50 mm', paddingCss: '2.5mm 3mm', qrSize: 108, gapClass: 'gap-3',
    headerMetaClass: 'text-[0.6875rem]', codeClass: 'text-[0.8125rem]', titleClass: 'text-[0.75rem]',
    subtitleClass: 'line-clamp-3 text-[0.625rem]', badgeClass: 'px-1.5 py-0.5 text-[0.5rem]',
  },
};

export function resolveThermalHandling(
  item: Pick<ThermalLabelItem, 'thermalHandling' | 'isFinishedGoods'>,
): ThermalHandlingMode {
  if (item.thermalHandling !== undefined) return item.thermalHandling;
  if (item.isFinishedGoods) return 'steam_cooldown';
  return 'none';
}

export interface ThermalLabelModalProps {
  open: boolean;
  heading?: string;
  items: ThermalLabelItem[];
  defaultPreset?: ThermalLabelPreset;
  companyName?: string;
  onClose: () => void;
}

export const ThermalLabelModal: React.FC<ThermalLabelModalProps> = ({
  open,
  heading = 'Cetak Stiker Thermal Tempel',
  items,
  defaultPreset = '50x30',
  companyName,
  onClose,
}) => {
  const [preset, setPreset] = useState<ThermalLabelPreset>(defaultPreset);
  const [silentNoOpNotice, setSilentNoOpNotice] = useState<string | null>(null);
  const optionalStore = useOptionalAloraStore();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const exportBundleRef = useRef<ThermalExportBundle | null>(null);
  const exportBundleKeyRef = useRef<string>('');

  useModalDialogA11y({ open, containerRef: dialogRef, onClose });
  useEffect(() => { if (open) setPreset(defaultPreset); }, [open, defaultPreset]);
  useEffect(() => { setSilentNoOpNotice(null); }, [open, preset, items.length]);

  const layout = THERMAL_PRESET_LAYOUTS[preset] ?? THERMAL_PRESET_LAYOUTS['50x30'];
  const { widthMm, heightMm, widthPx, heightPx } = layout;
  const resolvedCompanyName =
    (companyName ?? optionalStore?.companySettings.companyName ?? 'ALORA GARMENT').trim() ||
    'ALORA GARMENT';
  const fileBaseName = `${resolvedCompanyName}-Thermal-${preset}-${items.length}`;

  const bundleKey = useMemo(
    () =>
      `${preset}|${resolvedCompanyName}|${items
        .map((i) => `${i.qrCode}:${i.title}:${i.subtitle}:${i.metaRight ?? ''}:${resolveThermalHandling(i)}`)
        .join('||')}`,
    [items, preset, resolvedCompanyName],
  );

  useEffect(() => {
    if (!open || items.length === 0) {
      exportBundleRef.current = null;
      exportBundleKeyRef.current = '';
      return;
    }
    const qrPathsByCode = extractQrSvgForegroundPaths(previewContainerRef.current);
    exportBundleRef.current = buildThermalExportBundleSync({
      items,
      preset,
      companyName: resolvedCompanyName,
      fileBaseName,
      qrPathsByCode,
    });
    exportBundleKeyRef.current = bundleKey;
  }, [open, items, preset, resolvedCompanyName, fileBaseName, bundleKey]);

  const getExportBundle = useCallback((): ThermalExportBundle | null => {
    if (exportBundleRef.current && exportBundleKeyRef.current === bundleKey) return exportBundleRef.current;
    if (items.length === 0) return null;
    const built = buildThermalExportBundleSync({
      items,
      preset,
      companyName: resolvedCompanyName,
      fileBaseName,
      qrPathsByCode: extractQrSvgForegroundPaths(previewContainerRef.current),
    });
    if (built) {
      exportBundleRef.current = built;
      exportBundleKeyRef.current = bundleKey;
    }
    return built;
  }, [items, preset, resolvedCompanyName, fileBaseName, bundleKey]);

  if (!open) return null;

  const hasSteamCooldown = items.some((i) => resolveThermalHandling(i) === 'steam_cooldown');
  const hasGradeBDirect = items.some((i) => resolveThermalHandling(i) === 'grade_b_direct');
  const isIosStandalone = detectIosStandaloneWebApp();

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

  const handlePrint = (): void => {
    setSilentNoOpNotice(null);
    triggerSynchronousPrint(fileBaseName, {
      onSilentNoOp: () => {
        setSilentNoOpNotice(
          `Dialog cetak browser tidak muncul otomatis di perangkat ini. Gunakan tombol PDF ${widthMm}x${heightMm} mm di bawah untuk membuka atau mencetak stiker.`,
        );
      },
    });
  };

  const printableLabels = (
    <div className="flex min-w-max flex-col items-center gap-3 print:block print:min-w-0 print:gap-0">
      {items.map((item, idx) => {
        const safeQr = normalizeQrPayload(item.qrCode);
        const handling = resolveThermalHandling(item);
        return (
          <div
            key={`${safeQr}-${idx}`}
            style={{
              width: `${widthMm}mm`,
              height: `${heightMm}mm`,
              padding: layout.paddingCss,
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
                {handling !== 'none' && (
                  <div className={`mt-0.5 inline-block max-w-full truncate border border-black font-mono font-bold leading-none uppercase ${layout.badgeClass}`}>
                    {handling === 'steam_cooldown' ? 'TEMPEL SETELAH UAP DINGIN' : 'GRADE B • TANPA UAP'}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      <div
        className="alora-scrim-frost fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={heading}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          className="alora-modal-enter flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
        >
          <div className="flex items-center justify-between border-b border-alora-navy-light bg-alora-navy px-4 py-3.5 text-white sm:px-5">
            <div>
              <h3 className="font-display text-sm font-semibold">{heading}</h3>
              <p className="text-xs text-[#E6DEC8] tabular-nums">
                Stiker Thermal Tempel ({items.length} label siap cetak)
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal cetak stiker"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#E6DEC8] hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-2 border-b border-alora-border bg-alora-linen px-4 py-3 text-xs sm:px-5">
            <div className="flex flex-col gap-2">
              <span className="font-medium text-[#14171A]">Ukuran Stiker:</span>
              <div role="radiogroup" aria-label="Ukuran Stiker" className="alora-choice-group grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {THERMAL_PRESET_ORDER.map((presetKey) => (
                  <AtelierChoiceCard
                    key={presetKey}
                    selected={preset === presetKey}
                    onSelect={() => setPreset(presetKey)}
                    label={<span className="tabular-nums">{THERMAL_PRESET_LAYOUTS[presetKey].choiceLabel}</span>}
                  />
                ))}
              </div>
            </div>

            {hasSteamCooldown ? (
              <span className="inline-block rounded-lg border border-alora-warning-border bg-alora-warning-soft px-2.5 py-1 text-xs font-semibold text-alora-warning-ink">
                Wajib tempel di polybag setelah pakaian dingin dari uap
              </span>
            ) : hasGradeBDirect ? (
              <span className="inline-block rounded-lg border border-alora-info-border bg-alora-info-soft px-2.5 py-1 text-xs font-semibold text-alora-info-ink">
                Grade B tanpa uap: tempel label QR langsung pada kemasan sortir
              </span>
            ) : null}
          </div>

          {isIosStandalone && (
            <div className="border-b border-alora-info-border bg-alora-info-soft px-4 py-2 text-xs text-alora-info-ink sm:px-5">
              Aplikasi layar utama iPhone/iPad tidak mendukung dialog cetak otomatis browser. Gunakan tombol Bagikan / Cetak PDF {widthMm} x {heightMm} mm di bawah untuk membuka Menu Bagikan iOS.
            </div>
          )}

          <div ref={previewContainerRef} className="flex-1 overflow-x-auto overflow-y-auto bg-alora-stone p-4 sm:p-5">
            {printableLabels}
          </div>

          <ThermalStandaloneActions
            items={items}
            widthMm={widthMm}
            heightMm={heightMm}
            widthPx={widthPx}
            heightPx={heightPx}
            isIosStandalone={isIosStandalone}
            shareTitle={`${resolvedCompanyName} Stiker ${widthMm}x${heightMm} mm`}
            silentNoOpNotice={silentNoOpNotice}
            getExportBundle={getExportBundle}
            onSynchronousPrint={handlePrint}
            onClose={onClose}
          />
        </div>
      </div>

      <AloraPrintPortal open={open} pageCss={thermalPageCss}>
        {printableLabels}
      </AloraPrintPortal>
    </>
  );
};
