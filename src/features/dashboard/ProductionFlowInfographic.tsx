import React, { useEffect, useState } from 'react';
import { Layers, PackageCheck, RotateCcw, Scissors, ShieldCheck, Shirt } from 'lucide-react';
import type { NavTabId } from '../../types';
import { formatQty } from '../../utils/formatters';

export interface ProductionFlowInfographicProps {
  readyRollCount: number;
  readyYards: number;
  pendingScanRolls: number;
  quarantineRollCount: number;
  cutPcs: number;
  activeSpkCount: number;
  preQcPcs: number;
  transitPcs: number;
  fgTotalPcs: number;
  fgGradeA: number;
  fgGradeB: number;
  shippedPcs: number;
  allowedTabs: NavTabId[];
  onNavigateTab: (tab: NavTabId) => void;
}

interface StageSpec {
  id: string;
  stepNum: string;
  label: string;
  value: number;
  suffix: string;
  sublabel: string;
  targetTab: NavTabId;
  icon: React.ComponentType<{ className?: string }>;
}

const TOTAL_DURATION_MS = 1850;
const STAGE_STAGGER_MS = 260;

function clamp01(val: number): number {
  return val <= 0 ? 0 : val >= 1 ? 1 : val;
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp01(t);
  return 1 - inv * inv * inv;
}

function springOvershootScale(t: number): number {
  const p = clamp01(t);
  if (p <= 0) return 0.92;
  if (p >= 1) return 1;
  return p < 0.62 ? 0.92 + 0.16 * (p / 0.62) : 1.08 - 0.08 * ((p - 0.62) / 0.38);
}

export const ProductionFlowInfographic: React.FC<ProductionFlowInfographicProps> = ({
  readyRollCount,
  readyYards,
  pendingScanRolls,
  quarantineRollCount,
  cutPcs,
  activeSpkCount,
  preQcPcs,
  transitPcs,
  fgTotalPcs,
  fgGradeA,
  fgGradeB,
  shippedPcs,
  allowedTabs,
  onNavigateTab,
}) => {
  const [elapsedMs, setElapsedMs] = useState<number>(TOTAL_DURATION_MS);
  const [replaySeq, setReplaySeq] = useState<number>(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setElapsedMs(TOTAL_DURATION_MS);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    setElapsedMs(0);

    const step = (now: number) => {
      const dt = Math.min(TOTAL_DURATION_MS, Math.max(0, now - startTime));
      setElapsedMs(dt);
      if (dt < TOTAL_DURATION_MS) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [replaySeq]);

  const rollNotes: string[] = [`${formatQty(readyYards, 'yd')} siap`];
  if (pendingScanRolls > 0) rollNotes.push(`${pendingScanRolls} antre scan`);
  if (quarantineRollCount > 0) rollNotes.push(`${quarantineRollCount} retur`);

  const stages: StageSpec[] = [
    { id: 'stg-kain', stepNum: '01', label: 'Gudang Kain', value: readyRollCount, suffix: ' Roll', sublabel: rollNotes.join(' • '), targetTab: 'gudang_kain', icon: Layers },
    { id: 'stg-cutting', stepNum: '02', label: 'Meja Cutting', value: cutPcs, suffix: ' Pcs', sublabel: `${activeSpkCount} SPK aktif`, targetTab: 'produksi_cutting_jahit', icon: Scissors },
    { id: 'stg-jahit', stepNum: '03', label: 'Jahit & Kancing', value: preQcPcs, suffix: ' Pcs', sublabel: 'WIP lantai produksi', targetTab: 'produksi_cutting_jahit', icon: Shirt },
    { id: 'stg-qc-uap', stepNum: '04', label: 'Final QC & Uap', value: transitPcs, suffix: ' Pcs', sublabel: 'Lolos QC & transit uap', targetTab: 'produksi_cutting_jahit', icon: ShieldCheck },
    { id: 'stg-fg', stepNum: '05', label: 'Gudang Jadi', value: fgTotalPcs, suffix: ' Pcs', sublabel: `A: ${fgGradeA} • B: ${fgGradeB} • Kirim ${shippedPcs}`, targetTab: 'gudang_jadi', icon: PackageCheck },
  ];

  return (
    <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-alora-gold">
            Alur Produksi 5 Tahap
          </div>
          <h2 className="font-display text-sm font-bold text-[#14171A]">
            Peta Pergerakan Fisik Bahan hingga Barang Jadi
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setReplaySeq((c) => c + 1)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-stone"
        >
          <RotateCcw className="h-3.5 w-3.5 text-alora-gold" />
          <span>Putar Ulang Alur</span>
        </button>
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-stretch">
          {stages.map((stage, idx) => {
            const Icon = stage.icon;
            const delay = idx * STAGE_STAGGER_MS;
            const iconT = clamp01((elapsedMs - delay) / 340);
            const countT = clamp01((elapsedMs - (delay + 70)) / 520);
            const subT = clamp01((elapsedMs - (delay + 300)) / 260);
            const connT = clamp01((elapsedMs - (delay + 200)) / 240);
            const displayNum = Math.round(stage.value * easeOutCubic(countT));
            const canJump = allowedTabs.includes(stage.targetTab);

            const cardInner = (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-alora-gold">
                    TAHAP {stage.stepNum}
                  </span>
                  <span
                    style={{ transform: `scale(${springOvershootScale(iconT)})`, opacity: clamp01(iconT * 1.4) }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-alora-gold/35 bg-alora-navy text-alora-gold-light"
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-2.5 text-xs font-bold text-[#14171A]">{stage.label}</div>
                <div className="mt-1 font-mono text-xl font-extrabold tabular-nums text-alora-navy">
                  {displayNum}
                  <span className="text-xs font-semibold text-[#5A6065]">{stage.suffix}</span>
                </div>
                <div
                  style={{ opacity: subT, transform: `translateY(${(1 - subT) * 4}px)` }}
                  className="mt-1.5 text-[11px] leading-snug text-[#5A6065]"
                >
                  {stage.sublabel}
                </div>
              </>
            );

            return (
              <React.Fragment key={stage.id}>
                {canJump ? (
                  <button
                    type="button"
                    onClick={() => onNavigateTab(stage.targetTab)}
                    className="flex min-w-0 flex-1 flex-col justify-between rounded-xl border border-alora-border bg-alora-linen/60 p-3.5 text-left transition-colors hover:border-alora-gold hover:bg-alora-linen"
                  >
                    {cardInner}
                  </button>
                ) : (
                  <div className="flex min-w-0 flex-1 flex-col justify-between rounded-xl border border-alora-border bg-alora-linen/40 p-3.5">
                    {cardInner}
                  </div>
                )}

                {idx < stages.length - 1 && (
                  <>
                    <div aria-hidden="true" className="hidden shrink-0 items-center justify-center px-1 lg:flex">
                      <svg width="36" height="24" viewBox="0 0 40 24" fill="none">
                        <path
                          d="M4 12 H34"
                          stroke="#B5895A"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeDasharray={30}
                          strokeDashoffset={30 * (1 - connT)}
                        />
                        <path
                          d="M29 7 L35 12 L29 17"
                          stroke="#0B1D3A"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{ opacity: connT }}
                        />
                      </svg>
                    </div>
                    <div aria-hidden="true" className="flex items-center justify-center py-1 lg:hidden">
                      <svg width="24" height="20" viewBox="0 0 24 20" fill="none">
                        <path
                          d="M12 2 V16"
                          stroke="#B5895A"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeDasharray={14}
                          strokeDashoffset={14 * (1 - connT)}
                        />
                        <path
                          d="M8 13 L12 17 L16 13"
                          stroke="#0B1D3A"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{ opacity: connT }}
                        />
                      </svg>
                    </div>
                  </>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </section>
  );
};
