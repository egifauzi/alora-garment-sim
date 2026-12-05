import React from 'react';
import { Layers, PackageCheck, Scissors, ShieldCheck, Shirt } from 'lucide-react';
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
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5326]">
            Alur Produksi 5 Tahap
          </div>
          <h2 className="font-display text-sm font-bold text-[#14171A]">
            Peta Pergerakan Fisik Bahan hingga Barang Jadi
          </h2>
        </div>

        <span className="text-xs font-medium text-[#334155]">
          Klik kartu tahap untuk menuju modul
        </span>
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-stretch">
          {stages.map((stage, idx) => {
            const Icon = stage.icon;
            const canJump = allowedTabs.includes(stage.targetTab);

            const cardInner = (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-[#7A5326]">
                    TAHAP {stage.stepNum}
                  </span>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-alora-gold/35 bg-alora-navy text-alora-gold-light">
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-2.5 text-xs font-bold text-[#14171A]">{stage.label}</div>
                <div className="mt-1 font-mono text-xl font-extrabold tabular-nums text-alora-navy">
                  {stage.value}
                  <span className="text-xs font-semibold text-[#334155]">{stage.suffix}</span>
                </div>
                <div className="mt-1.5 text-[11px] leading-snug text-[#334155]">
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
                        />
                        <path
                          d="M29 7 L35 12 L29 17"
                          stroke="#0B1D3A"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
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
                        />
                        <path
                          d="M8 13 L12 17 L16 13"
                          stroke="#0B1D3A"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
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
