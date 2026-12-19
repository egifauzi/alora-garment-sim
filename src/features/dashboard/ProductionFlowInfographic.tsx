import React, { useState } from 'react';
import { AlertTriangle, BookOpen, Layers, PackageCheck, Scissors, ShieldCheck, Shirt } from 'lucide-react';
import { AtelierMicroLottie, type AtelierLottieKind } from '../../components/shared';
import type { NavIntent, NavTabId } from '../../types';
import { formatQty } from '../../utils/formatters';

export interface ProductionFlowInfographicProps {
  readyRollCount: number;
  readyYards: number;
  pendingScanRolls: number;
  pendingReturnRackRolls?: number;
  heldProductionRolls?: number;
  quarantineRollCount: number;
  pickupReturRollCount?: number;
  cutPcs: number;
  activeSpkCount: number;
  preQcPcs: number;
  transitPcs: number;
  rejectPcs?: number;
  fgTotalPcs: number;
  fgGradeA: number;
  fgGradeB: number;
  shippedPcs: number;
  allowedTabs: NavTabId[];
  criticalStockCount?: number;
  onCriticalStockJump?: () => void;
  onOpenFlowGuide?: () => void;
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
}

interface StageSpec {
  id: string;
  stepNum: string;
  label: string;
  value: number;
  suffix: string;
  sublabel: string;
  targetTab: NavTabId;
  targetIntent: NavIntent;
  icon: React.ComponentType<{ className?: string }>;
  lottieKind?: AtelierLottieKind;
}

export const ProductionFlowInfographic: React.FC<ProductionFlowInfographicProps> = ({
  readyRollCount, readyYards, pendingScanRolls, pendingReturnRackRolls = 0,
  heldProductionRolls = 0, quarantineRollCount, pickupReturRollCount = 0, cutPcs, activeSpkCount,
  preQcPcs, transitPcs, rejectPcs = 0, fgTotalPcs, fgGradeA, fgGradeB,
  shippedPcs, allowedTabs, criticalStockCount = 0,
  onCriticalStockJump, onOpenFlowGuide, onNavigateTab,
}) => {
  const [stageTriggerSeq, setStageTriggerSeq] = useState<Record<string, number>>({});
  const bumpStageLottie = (id: string) => {
    setStageTriggerSeq((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
  };
  const rollNotes: string[] = [`${formatQty(readyYards, 'yd')} siap`];
  if (pendingScanRolls > 0) rollNotes.push(`${pendingScanRolls} antre scan`);
  if (pendingReturnRackRolls > 0) rollNotes.push(`${pendingReturnRackRolls} tunggu rak`);
  if (heldProductionRolls > 0) rollNotes.push(`${heldProductionRolls} ditahan gelar`);
  if (quarantineRollCount > 0) rollNotes.push(`${quarantineRollCount} retur`);
  if (pickupReturRollCount > 0) rollNotes.push(`${pickupReturRollCount} tunggu jemput retur`);

  const stages: StageSpec[] = [
    { id: 'stg-kain', stepNum: '01', label: 'Gudang Kain', value: readyRollCount, suffix: ' Roll', sublabel: rollNotes.join(' • '), targetTab: 'gudang_kain', targetIntent: { subTab: 'stok_masuk' }, icon: Layers, lottieKind: 'fabric_roll' },
    { id: 'stg-cutting', stepNum: '02', label: 'Meja Cutting', value: cutPcs, suffix: ' Pcs', sublabel: `${activeSpkCount} SPK aktif`, targetTab: 'produksi_cutting_jahit', targetIntent: { subTab: 'cutting' }, icon: Scissors },
    { id: 'stg-jahit', stepNum: '03', label: 'Jahit & Kancing', value: preQcPcs, suffix: ' Pcs', sublabel: 'WIP lantai produksi', targetTab: 'produksi_cutting_jahit', targetIntent: { subTab: 'sewing_button' }, icon: Shirt, lottieKind: 'tailor_needle' },
    {
      id: 'stg-qc-uap',
      stepNum: '04',
      label: 'Final QC & Label FG',
      value: transitPcs,
      suffix: ' Pcs',
      sublabel:
        rejectPcs > 0
          ? `Sortir QC & transit FG • ${rejectPcs} reject`
          : 'Sortir QC, label & transit FG',
      targetTab: 'produksi_cutting_jahit',
      targetIntent: { subTab: 'final_qc' },
      icon: ShieldCheck,
    },
    { id: 'stg-fg', stepNum: '05', label: 'Gudang Jadi', value: fgTotalPcs, suffix: ' Pcs', sublabel: `A: ${fgGradeA} • B: ${fgGradeB} • Kirim ${shippedPcs}`, targetTab: 'gudang_jadi', targetIntent: { subTab: 'stok_ready' }, icon: PackageCheck, lottieKind: 'garment_hanger' },
  ];

  const clickableCount = stages.filter((s) => allowedTabs.includes(s.targetTab)).length;
  const headerHint =
    clickableCount === stages.length
      ? 'Klik kartu tahap untuk menuju modul'
      : clickableCount > 0
        ? 'Klik tahap sesuai akses divisi untuk membuka modul'
        : 'Ringkasan alur fisik lintas divisi';

  return (
    <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div>
          <div className="alora-type-overline">
            Alur produksi 5 tahap
          </div>
          <h2 className="alora-type-subheading mt-0.5">
            Peta Pergerakan Fisik Bahan hingga Barang Jadi
          </h2>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <span className="alora-type-caption hidden xl:inline">
            {headerHint}
          </span>
          {(onCriticalStockJump || onOpenFlowGuide) && (
            <div className="alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
              {onCriticalStockJump && (
                <button
                  type="button"
                  data-testid="production-flow-critical-stock-btn"
                  onClick={onCriticalStockJump}
                  className={`alora-tactile-card inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 py-2 text-[0.6875rem] font-semibold tabular-nums transition-colors sm:min-h-10 sm:px-3 sm:text-xs ${
                    criticalStockCount > 0
                      ? 'border-alora-danger-border bg-alora-danger-soft text-alora-danger-ink hover:bg-alora-danger-badge'
                      : 'border-alora-success-border bg-alora-success-soft text-alora-success-ink hover:bg-alora-success-badge'
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Stok Kritis ({criticalStockCount})</span>
                </button>
              )}
              {onOpenFlowGuide && (
                <button
                  type="button"
                  onClick={onOpenFlowGuide}
                  className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-navy/20 bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white shadow-2xs hover:bg-alora-navy-light sm:min-h-10 sm:px-3 sm:text-xs"
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" />
                  <span className="sm:hidden">Panduan Alur</span>
                  <span className="hidden sm:inline">Panduan Alur Lengkap</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="p-4 sm:p-5">
        <div className="alora-stagger grid grid-cols-2 gap-2.5 lg:flex lg:flex-row lg:items-stretch lg:gap-0">
          {stages.map((stage, idx) => {
            const Icon = stage.icon;
            const canJump = allowedTabs.includes(stage.targetTab);
            const isLast = idx === stages.length - 1;

            const cardInner = (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tabular-nums text-alora-gold-ink">
                    Tahap {stage.stepNum}
                  </span>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-alora-gold/35 bg-alora-navy text-alora-gold-light sm:h-9 sm:w-9">
                    {stage.lottieKind ? (
                      <AtelierMicroLottie
                        kind={stage.lottieKind}
                        size={20}
                        tone="on_dark"
                        triggerOn="external"
                        triggerSeq={stageTriggerSeq[stage.id] ?? 0}
                      />
                    ) : (
                      <Icon className="h-4 w-4" />
                    )}
                  </span>
                </div>
                <div className="mt-2 break-words text-xs font-bold text-[#14171A] sm:mt-2.5">{stage.label}</div>
                <div className="font-display mt-1 text-lg font-bold tracking-[-0.02em] tabular-nums text-[#14171A] sm:text-xl">
                  {stage.value}
                  <span className="font-sans text-xs font-semibold text-alora-muted">{stage.suffix}</span>
                </div>
                <div className="mt-1 break-words text-xs leading-snug tabular-nums text-alora-muted sm:mt-1.5">
                  {stage.sublabel}
                </div>
              </>
            );

            return (
              <React.Fragment key={stage.id}>
                {canJump ? (
                  <button
                    type="button"
                    onPointerEnter={stage.lottieKind ? () => bumpStageLottie(stage.id) : undefined}
                    onClick={() => {
                      if (stage.lottieKind) bumpStageLottie(stage.id);
                      onNavigateTab(stage.targetTab, stage.targetIntent);
                    }}
                    className={`alora-card-interactive alora-tactile-card flex min-w-0 flex-1 flex-col justify-between rounded-xl border border-alora-border bg-alora-linen p-3 text-left hover:border-alora-gold hover:bg-white sm:p-3.5 ${
                      isLast ? 'col-span-2 lg:col-span-1' : ''
                    }`}
                  >
                    {cardInner}
                  </button>
                ) : (
                  <div
                    onPointerEnter={stage.lottieKind ? () => bumpStageLottie(stage.id) : undefined}
                    className={`alora-tactile-surface flex min-w-0 flex-1 flex-col justify-between rounded-xl border border-alora-border bg-alora-linen p-3 sm:p-3.5 ${
                      isLast ? 'col-span-2 lg:col-span-1' : ''
                    }`}
                  >
                    {cardInner}
                  </div>
                )}

                {!isLast && (
                  <div aria-hidden="true" className="hidden shrink-0 items-center justify-center px-0.5 lg:flex xl:px-1">
                    <svg className="h-6 w-6 xl:w-9" viewBox="0 0 40 24" fill="none">
                      <path d="M4 12 H34" stroke="#B5895A" strokeWidth="1.8" strokeLinecap="round" />
                      <path d="M29 7 L35 12 L29 17" stroke="#0B1D3A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </section>
  );
};
