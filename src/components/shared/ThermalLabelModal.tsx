import React, { useEffect, useRef, useState } from 'react';
import { Printer, Share2, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import {
  COMPACT_40X30_NOTICE,
  THERMAL_PRESET_SPECS,
  computeThermalItemLayout,
  computeThermalPreviewScale,
  type ComputedThermalItemLayout,
  type ThermalHandlingMode,
  type ThermalLabelItem,
  type ThermalLabelPreset,
} from '../../utils/thermalLabelLayout';
import { THERMAL_PDF_DOWNLOADED_NOTICE } from '../../utils/a4PdfQrHelper';
import {
  buildThermalPdfFileSync,
  extractQrSvgForegroundPaths,
  shareThermalPdfWithGesture,
} from '../../utils/thermalPdfShare';
import { AloraPrintBrandLockup } from '../brand/AloraPrintBrandLockup';
import { AloraPrintPortal, detectIosStandaloneWebApp, triggerSynchronousPrint } from './AloraPrintPortal';
import { AtelierChoiceCard } from './AtelierChoiceCard';

export type { ThermalHandlingMode, ThermalLabelItem, ThermalLabelPreset };

export const THERMAL_PRESET_STORAGE_KEY = 'alora_thermal_preset_v1';
const IOS_SILENT_PRINT_NOTICE =
  'Dialog cetak tidak terbuka otomatis. Buka halaman ini di Safari untuk cetak langsung ke printer.';
const DEFAULT_SILENT_PRINT_NOTICE =
  'Dialog cetak tidak terbuka otomatis. Pastikan popup/cetak browser diizinkan atau gunakan tombol Cetak dari menu browser.';

export function getThermalSilentPrintNotice(ua?: string, maxTouchPoints?: number): string {
  const resolvedUa = ua ?? (typeof navigator !== 'undefined' ? (navigator.userAgent ?? '') : '');
  const touchPoints = maxTouchPoints ?? (typeof navigator !== 'undefined' ? (navigator.maxTouchPoints ?? 0) : 0);
  const isIos = /iPad|iPhone|iPod/i.test(resolvedUa) || (/Macintosh/i.test(resolvedUa) && touchPoints > 1);
  return isIos ? IOS_SILENT_PRINT_NOTICE : DEFAULT_SILENT_PRINT_NOTICE;
}

export function downloadThermalPdfFallback(file: File): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  try {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.rel = 'noopener';
    document.body?.appendChild?.(link);
    link.click();
    link.remove?.();
    setTimeout(() => URL.revokeObjectURL?.(url), 1500);
    return true;
  } catch {
    return false;
  }
}

export function resolveThermalUnsupportedShareNotice(file: File): string {
  return downloadThermalPdfFallback(file) ? THERMAL_PDF_DOWNLOADED_NOTICE : getThermalSilentPrintNotice();
}
const THERMAL_PRESET_ORDER: readonly ThermalLabelPreset[] = ['50x30', '40x30', '60x40', '100x50'];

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

function readInitialPreviewWidthPx(): number {
  if (typeof window === 'undefined' || typeof window.innerWidth !== 'number' || window.innerWidth <= 0) return 0;
  return Math.max(200, Math.min(window.innerWidth, 672) - 32);
}

export function resolveThermalHandling(
  item: Pick<ThermalLabelItem, 'thermalHandling' | 'isFinishedGoods'>,
): ThermalHandlingMode {
  if (item.thermalHandling !== undefined) return item.thermalHandling;
  return item.isFinishedGoods ? 'steam_cooldown' : 'none';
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
  const [preset, setPreset] = useState<ThermalLabelPreset>(() => readStoredThermalPreset(defaultPreset));
  const [silentNoOpNotice, setSilentNoOpNotice] = useState<string | null>(null);
  const [previewWidthPx, setPreviewWidthPx] = useState<number>(readInitialPreviewWidthPx);
  const optionalStore = useOptionalAloraStore();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const labelsContainerRef = useRef<HTMLDivElement | null>(null);
  const previewInnerRef = useRef<HTMLDivElement | null>(null);
  const isIosStandalone = detectIosStandaloneWebApp();

  useModalDialogA11y({ open, containerRef: dialogRef, onClose });
  useEffect(() => { if (open) setPreset(readStoredThermalPreset(defaultPreset)); }, [open, defaultPreset]);
  useEffect(() => { setSilentNoOpNotice(null); }, [open, preset, items.length]);

  useEffect(() => {
    if (!open) return undefined;
    const node = previewInnerRef.current;
    if (!node) return undefined;
    const updateWidth = (): void => { if (node.clientWidth > 0) setPreviewWidthPx(node.clientWidth); };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(node);
      return () => observer.disconnect();
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }
    return undefined;
  }, [open, preset]);

  if (!open) return null;

  const activeSpec = THERMAL_PRESET_SPECS[preset] ?? THERMAL_PRESET_SPECS['50x30'];
  const { widthMm, heightMm } = activeSpec;
  const previewScale = computeThermalPreviewScale(widthMm, heightMm, previewWidthPx);
  const resolvedCompanyName =
    (companyName ?? optionalStore?.companySettings.companyName ?? 'ALORA GARMENT').trim() || 'ALORA GARMENT';
  const fileBaseName = `${resolvedCompanyName}-Thermal-${preset}-${items.length}`;
  const resolvedItems = items.map((item) => ({ item, layout: computeThermalItemLayout(item, preset, resolvedCompanyName) }));
  const showCompact40x30Note = resolvedItems.some((entry) => entry.layout.showCompact40x30Note);

  const thermalPageCss = `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0mm; }
@media print {
  html, body, html[data-alora-print-portal="active"] #alora-print-portal {
    width: ${widthMm}mm !important; max-width: ${widthMm}mm !important; min-width: 0 !important; min-height: 0 !important;
    margin: 0 !important; padding: 0 !important; background: #FFFFFF !important; color: #000000 !important; -webkit-text-size-adjust: 100% !important;
  }
  .alora-thermal-label-sheet {
    width: ${widthMm}mm !important; height: ${heightMm}mm !important; max-width: ${widthMm}mm !important; max-height: ${heightMm}mm !important;
    margin: 0 !important; transform: none !important; overflow: hidden !important; box-sizing: border-box !important;
    border: none !important; box-shadow: none !important; break-inside: avoid !important; page-break-inside: avoid !important;
  }
}`;

  const handleSelectPreset = (nextPreset: ThermalLabelPreset): void => {
    setPreset(nextPreset);
    persistThermalPreset(nextPreset);
  };

  const handlePrint = (): void => {
    setSilentNoOpNotice(null);
    triggerSynchronousPrint(fileBaseName, { onSilentNoOp: () => setSilentNoOpNotice(getThermalSilentPrintNotice()) });
  };

  const handleIosStandaloneShare = (): void => {
    setSilentNoOpNotice(null);
    const qrPathsByCode = extractQrSvgForegroundPaths(labelsContainerRef.current);
    const shareFile = buildThermalPdfFileSync({
      items, preset, companyName: resolvedCompanyName, fileBaseName, qrPathsByCode,
    });
    if (!shareFile) {
      setSilentNoOpNotice(getThermalSilentPrintNotice());
      return;
    }
    void shareThermalPdfWithGesture(shareFile, heading).then((status) => {
      if (status === 'unsupported') setSilentNoOpNotice(resolveThermalUnsupportedShareNotice(shareFile));
    });
  };

  const renderStickerSheet = (
    item: ThermalLabelItem,
    idx: number,
    itemLayout: ComputedThermalItemLayout,
    isPreview: boolean,
  ): React.ReactElement => {
    const { safeQr, presetSpec } = itemLayout;
    const cleanTitle = item.title.trim();
    return (
      <div
        key={`${safeQr}-${idx}`}
        style={{
          width: `${widthMm}mm`, height: `${heightMm}mm`,
          padding: `${presetSpec.padYmm}mm ${presetSpec.padXmm}mm`,
          breakAfter: idx < items.length - 1 ? 'page' : 'auto',
          pageBreakAfter: idx < items.length - 1 ? 'always' : 'auto',
        }}
        className="alora-thermal-label-sheet box-border flex shrink-0 flex-col overflow-hidden border border-black bg-white text-black shadow-2xs print:border-none print:shadow-none"
      >
        <div className="flex min-w-0 shrink-0 items-center justify-between gap-1 border-b border-black pb-0.5">
          <AloraPrintBrandLockup variant="thermal" companyName={resolvedCompanyName} wordmarkFontSizePt={itemLayout.wordmarkPt < 6 ? itemLayout.wordmarkPt : undefined} />
          {item.metaRight && (
            <span className="shrink-0 whitespace-nowrap font-mono font-bold leading-none" style={{ fontSize: `${itemLayout.metaRightPt}pt` }}>
              {item.metaRight}
            </span>
          )}
        </div>
        <div className="flex min-h-0 flex-1 items-center pt-0.5" style={{ gap: `${presetSpec.gapMm}mm` }}>
          <div data-thermal-qr-code={isPreview ? safeQr : undefined} className="shrink-0 bg-white" style={{ width: `${itemLayout.qrMm}mm`, height: `${itemLayout.qrMm}mm` }}>
            <QRCodeSVG
              value={safeQr} size={itemLayout.qrPx} level="Q" bgColor="#FFFFFF" fgColor="#000000" marginSize={1}
              style={{ width: `${itemLayout.qrMm}mm`, height: `${itemLayout.qrMm}mm`, display: 'block' }}
            />
          </div>
          <div data-thermal-sticker-text="true" className="min-w-0 flex-1" style={{ lineHeight: itemLayout.lineHeight }}>
            <div className="break-words font-mono font-bold" style={{ fontSize: `${itemLayout.codePt}pt`, lineHeight: itemLayout.lineHeight }}>
              {safeQr}
            </div>
            {cleanTitle && (
              <div className="break-words font-sans font-semibold" style={{ marginTop: `${itemLayout.sectionGapPt}pt`, fontSize: `${itemLayout.titlePt}pt`, lineHeight: itemLayout.lineHeight }}>
                {cleanTitle}
              </div>
            )}
            {itemLayout.subtitleParagraphs.map((line, lineIdx) => (
              <div key={lineIdx} className="break-words font-mono" style={{ marginTop: `${lineIdx === 0 ? itemLayout.sectionGapPt : 0.4}pt`, fontSize: `${itemLayout.subPt}pt`, lineHeight: itemLayout.lineHeight }}>
                {line}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const isScaled = previewScale.scale < 1;
  const previewLabels = (
    <div ref={previewInnerRef} className="flex w-full flex-col gap-3">
      {resolvedItems.map(({ item, layout: itemLayout }, idx) => (
        <div
          key={`${itemLayout.safeQr}-${idx}`}
          data-thermal-preview-scale={previewScale.scale}
          className="mx-auto shrink-0"
          style={{ width: isScaled ? `${previewScale.scaledWidthPx}px` : `${widthMm}mm`, height: isScaled ? `${previewScale.scaledHeightPx}px` : `${heightMm}mm` }}
        >
          <div style={isScaled ? { width: `${widthMm}mm`, height: `${heightMm}mm`, transform: `scale(${previewScale.scale})`, transformOrigin: 'top left' } : undefined}>
            {renderStickerSheet(item, idx, itemLayout, true)}
          </div>
        </div>
      ))}
    </div>
  );

  const printPortalLabels = (
    <div className="block min-w-0">
      {resolvedItems.map(({ item, layout: itemLayout }, idx) => renderStickerSheet(item, idx, itemLayout, false))}
    </div>
  );

  return (
    <>
      <div className="alora-scrim-frost fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={heading}>
        <div ref={dialogRef} tabIndex={-1} className="alora-modal-enter flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white p-0 shadow-xl focus:outline-none sm:rounded-2xl">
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
                    label={<span className="tabular-nums">{THERMAL_PRESET_SPECS[presetKey].choiceLabel}</span>}
                  />
                ))}
              </div>
            </div>
          </div>

          {showCompact40x30Note && (
            <div role="note" className="border-b border-alora-info-border bg-alora-info-soft px-4 py-2 text-xs text-alora-info-ink sm:px-5 print:hidden">
              {COMPACT_40X30_NOTICE}
            </div>
          )}

          <div ref={labelsContainerRef} className="flex-1 overflow-x-hidden overflow-y-auto bg-alora-stone p-4 sm:p-5">
            {previewLabels}
          </div>

          {silentNoOpNotice && (
            <div role="status" className="border-t border-alora-info-border bg-alora-info-soft px-4 py-2.5 text-xs text-alora-info-ink sm:px-5">
              {silentNoOpNotice}
            </div>
          )}

          <div className="alora-modal-sticky-footer grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t border-alora-border bg-alora-linen px-4 py-3 sm:flex sm:flex-row sm:items-center sm:justify-end sm:px-5">
            <button type="button" onClick={onClose} className="min-h-11 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-stone">
              Tutup
            </button>
            <button
              type="button"
              onClick={isIosStandalone ? handleIosStandaloneShare : handlePrint}
              disabled={items.length === 0}
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-3 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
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

      <AloraPrintPortal open={open} pageCss={thermalPageCss}>
        {printPortalLabels}
      </AloraPrintPortal>
    </>
  );
};
