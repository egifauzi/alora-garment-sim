import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Printer, X } from 'lucide-react';
import { OverflowMarqueeText, SwatchPreviewModal, type PreviewEntityKind } from '../../components/shared';
import type { TraceTarget, WarehouseTraceDetail } from '../../domain/warehouseTraceTypes';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import type { NavIntent, NavTabId } from '../../types';
import { TraceRollSection, TraceMotifSection } from './TraceInspectorFabricSections';
import {
  TraceAccessorySection,
  TraceFgBatchSection,
  TraceModelSection,
} from './TraceInspectorGoodsSections';
import { TraceInspectorHero } from './TraceInspectorHero';
import { TraceInspectorTimeline } from './TraceInspectorTimeline';

const ZOOM_KIND: Record<WarehouseTraceDetail['kind'], PreviewEntityKind> = {
  motif: 'motif',
  roll: 'motif',
  fg_batch: 'barang_jadi',
  aksesoris: 'aksesoris',
  model: 'model',
};

export interface TraceInspectorDrawerProps {
  detail: WarehouseTraceDetail | null;
  backLabel?: string;
  allowedTabs: readonly NavTabId[];
  canPrintLabels: boolean;
  onDrill: (target: TraceTarget) => void;
  onBack?: () => void;
  onClose: () => void;
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
  onPrintQr: (unitQr?: string) => void;
}

const FOOTER_BTN =
  'inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 py-1.5 text-[0.6875rem] font-semibold transition-colors sm:min-h-10 sm:px-3 sm:text-xs';

export const TraceInspectorDrawer: React.FC<TraceInspectorDrawerProps> = ({
  detail, backLabel, allowedTabs, canPrintLabels, onDrill, onBack, onClose, onNavigateTab, onPrintQr,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const titleId = useId();
  const lastKeyRef = useRef('');
  const open = detail !== null;
  const detailKey = detail ? `${detail.kind}:${detail.id}` : '';

  useModalDialogA11y({ open, containerRef: dialogRef, onClose });

  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    setZoomOpen(false);
    const body = bodyRef.current;
    if (body && typeof body.scrollTo === 'function') body.scrollTo({ top: 0 });
    const hadPrevious = lastKeyRef.current !== '' && detailKey !== '';
    lastKeyRef.current = detailKey;
    if (hadPrevious && typeof dialogRef.current?.focus === 'function') {
      dialogRef.current.focus({ preventScroll: true });
    }
  }, [detailKey]);

  if (!detail) return null;

  const canJump = allowedTabs.includes(detail.targetTab);
  const canPrint = canPrintLabels && detail.canPrintQr;

  const headerTitle = backLabel && backLabel === detail.name ? detail.code : detail.name;

  const node = (
    <>
    <div
      data-testid="trace-inspector-drawer"
      data-trace-kind={detail.kind}
      onClick={onClose}
      className="alora-scrim-frost no-print fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-stretch sm:justify-end"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="alora-drawer-sheet-up alora-drawer-slide-right flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-alora-border-strong bg-white shadow-2xl focus:outline-none sm:h-full sm:max-h-none sm:rounded-none sm:rounded-l-2xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-alora-gold/25 bg-alora-navy px-3 py-3 text-white sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {onBack ? (
              <button
                type="button"
                data-testid="trace-back"
                aria-label={backLabel ? `Kembali ke ${backLabel}` : 'Kembali'}
                onClick={onBack}
                className="inline-flex min-h-11 min-w-0 max-w-[60%] shrink-0 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20 sm:min-h-10"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="shrink-0">Kembali</span>
                {backLabel ? (
                  <span className="min-w-0 flex-1 overflow-hidden text-alora-gold-light">
                    <OverflowMarqueeText text={backLabel} />
                  </span>
                ) : null}
              </button>
            ) : null}
            <div className="min-w-0 flex-1">
              <div className="alora-type-overline text-alora-gold-light">Laci Pelacakan</div>
              <div id={titleId} className="min-w-0 overflow-hidden text-sm font-bold text-alora-linen">
                <span className="sr-only">Laci pelacakan </span>
                <OverflowMarqueeText text={headerTitle} />
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup laci pelacakan"
            onClick={onClose}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20 sm:h-10 sm:w-10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div ref={bodyRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5 sm:p-4">
          <TraceInspectorHero detail={detail} onZoom={() => setZoomOpen(true)} />
          {detail.kind === 'motif' ? <TraceMotifSection detail={detail} onDrill={onDrill} /> : null}
          {detail.kind === 'roll' ? <TraceRollSection detail={detail} onDrill={onDrill} /> : null}
          {detail.kind === 'fg_batch' ? (
            <TraceFgBatchSection detail={detail} onDrill={onDrill} canPrint={canPrint} onPrintUnit={onPrintQr} />
          ) : null}
          {detail.kind === 'aksesoris' ? <TraceAccessorySection detail={detail} onDrill={onDrill} /> : null}
          {detail.kind === 'model' ? <TraceModelSection detail={detail} onDrill={onDrill} /> : null}
          <TraceInspectorTimeline events={detail.timeline} hasFallback={detail.timelineHasFallback} />
        </div>

        <div
          data-testid="trace-footer"
          className="alora-modal-sticky-footer shrink-0 border-t border-alora-border bg-white p-3 sm:px-4"
        >
          <div className="grid grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:justify-end sm:gap-2">
            {canPrint ? (
              <button
                type="button"
                data-testid="trace-print-qr"
                onClick={() => onPrintQr()}
                className={`${FOOTER_BTN} border-alora-border-strong bg-white text-alora-navy hover:bg-alora-linen ${canJump ? '' : 'col-span-2'}`}
              >
                <Printer className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                <span>Cetak QR</span>
              </button>
            ) : null}
            {canJump ? (
              <button
                type="button"
                data-testid="trace-open-origin"
                onClick={() => {
                  onNavigateTab(detail.targetTab, detail.targetIntent);
                  onClose();
                }}
                className={`group/btn ${FOOTER_BTN} border-alora-navy bg-alora-navy text-white hover:bg-alora-navy/90 ${canPrint ? '' : 'col-span-2'}`}
              >
                <span>{detail.actionLabel}</span>
                <ArrowRight
                  className="h-3.5 w-3.5 shrink-0 text-alora-gold-light transition-transform duration-200 group-hover/btn:translate-x-[3px] motion-reduce:transition-none motion-reduce:group-hover/btn:translate-x-0"
                  aria-hidden="true"
                />
              </button>
            ) : null}
            {!canPrint && !canJump ? (
              <button
                type="button"
                onClick={onClose}
                className={`${FOOTER_BTN} col-span-2 border-alora-border-strong bg-white text-alora-navy hover:bg-alora-linen`}
              >
                Tutup
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
    <SwatchPreviewModal
      open={zoomOpen}
      entityKind={ZOOM_KIND[detail.kind]}
      title={detail.name}
      subtitle={`${detail.categoryLabel} • ${detail.subtitle}`}
      primaryImageSrc={detail.photoUrl}
      primaryCode={detail.code}
      colorHint={detail.colorHint}
      swatches={detail.swatches}
      onClose={() => setZoomOpen(false)}
    />
    </>
  );
  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
};
