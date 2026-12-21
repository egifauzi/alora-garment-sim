import React from 'react';
import { ArrowDown, CheckCircle2 } from 'lucide-react';
import { GlossaryLinkedText } from './GlossaryLinkedText';
import type { CaseRow, StageRow } from './wholeSystemFlowData';

export interface CauseSlot {
  label: string;
  body: React.ReactNode;
  /** The last slot (receiver / branch) is tinted gold so the hand-off stands out. */
  emphasis?: boolean;
}

/** Four numbered slots: who inputs -> what the system calculates -> output -> who receives next. */
export const CauseEffectSlots: React.FC<{ slots: readonly CauseSlot[] }> = ({ slots }) => (
  <ol className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
    {slots.map((slot, idx) => (
      <li key={slot.label} className={`rounded-lg border p-2.5 ${slot.emphasis ? 'border-alora-gold/45 bg-alora-gold-muted/60' : 'border-alora-divider bg-alora-linen'}`}>
        <div className={`flex items-center gap-1.5 text-xs font-semibold ${slot.emphasis ? 'text-alora-gold-ink' : 'text-alora-muted'}`}>
          <span aria-hidden="true" className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-alora-navy text-[0.625rem] font-bold tabular-nums text-white">{idx + 1}</span>
          <span>{slot.label}</span>
        </div>
        <div className="mt-1 text-xs leading-relaxed text-[#14171A]">{slot.body}</div>
      </li>
    ))}
  </ol>
);

export interface FlowStageCardsProps {
  stages: readonly StageRow[];
  selectedStageNum: string | null;
  onToggleStage: (stageNum: string | null) => void;
  onGlossaryJump?: (code: string) => void;
}

export const FlowStageCards: React.FC<FlowStageCardsProps> = ({ stages, selectedStageNum, onToggleStage, onGlossaryJump }) => (
  <div className="space-y-1.5">
    {stages.map(([num, , phaseLabel, title, actor, input, output, branch, process, receiver], idx) => {
      const isFocused = selectedStageNum === num;
      return (
        <React.Fragment key={num}>
          <article className={`rounded-xl border bg-white p-4 shadow-2xs transition-colors ${isFocused ? 'border-alora-gold ring-2 ring-alora-gold/30' : 'border-alora-border'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={() => onToggleStage(isFocused ? null : num)} className="flex min-h-11 items-center gap-2.5 text-left">
                <span className="font-display inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-alora-navy text-xs font-bold tabular-nums text-alora-gold-light">{num}</span>
                <h3 className="font-display text-sm font-bold text-[#14171A]">{title}</h3>
              </button>
              <div className="flex items-center gap-1.5">
                {isFocused && <span className="rounded-full border border-alora-gold/60 bg-alora-gold-muted px-2 py-0.5 text-xs font-semibold text-alora-gold-ink">Terpilih di Diagram</span>}
                <span className="rounded-full border border-alora-border bg-alora-linen px-2.5 py-0.5 text-xs font-semibold text-alora-gold-ink">{phaseLabel}</span>
              </div>
            </div>
            <CauseEffectSlots
              slots={[
                { label: 'Siapa Input & Data Masuk', body: <><strong className="font-semibold">{actor}.</strong>{' '}<GlossaryLinkedText text={input} onJump={onGlossaryJump} /></> },
                { label: 'Proses & Hitungan Sistem', body: <GlossaryLinkedText text={process} onJump={onGlossaryJump} /> },
                { label: 'Output / Hasil', body: <GlossaryLinkedText text={output} onJump={onGlossaryJump} /> },
                { label: 'Diterima Siapa & Lanjut / Cabang', emphasis: true, body: <><GlossaryLinkedText text={receiver} onJump={onGlossaryJump} />{' '}<GlossaryLinkedText text={branch} onJump={onGlossaryJump} /></> },
              ]}
            />
          </article>
          {idx < stages.length - 1 && (
            <div aria-hidden="true" className="flex justify-center py-0.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-alora-gold/45 bg-alora-linen text-alora-navy">
                <ArrowDown className="h-3.5 w-3.5" />
              </span>
            </div>
          )}
        </React.Fragment>
      );
    })}
  </div>
);

export interface FieldCasesListProps {
  cases: readonly CaseRow[];
  onGlossaryJump?: (code: string) => void;
}

export const FieldCasesList: React.FC<FieldCasesListProps> = ({ cases, onGlossaryJump }) => (
  <div className="space-y-3">
    {cases.map(([num, tag, title, situation, steps, outcome]) => (
      <article key={num} className="rounded-xl border border-alora-border bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-display inline-flex rounded-lg bg-alora-navy px-2 py-1 text-xs font-bold tabular-nums text-alora-gold-light">Kasus {num}</span>
            <h3 className="font-display text-sm font-bold text-[#14171A]">{title}</h3>
          </div>
          <span className="rounded-full border border-alora-gold/45 bg-alora-gold-muted px-2.5 py-0.5 text-xs font-semibold text-alora-gold-ink">{tag}</span>
        </div>
        <p className="mt-2.5 rounded-lg border border-alora-divider bg-alora-linen p-2.5 text-xs leading-relaxed text-[#14171A]">
          <span className="font-semibold text-alora-muted">Situasi: </span><GlossaryLinkedText text={situation} onJump={onGlossaryJump} />
        </p>
        <ol className="mt-2.5 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-[#14171A]">
          {steps.map((step, i) => <li key={i}><GlossaryLinkedText text={step} onJump={onGlossaryJump} /></li>)}
        </ol>
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-alora-success-border bg-alora-success-soft p-2.5 text-xs leading-relaxed text-alora-success-ink">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-alora-success" />
          <span><strong className="font-semibold">Hasil Akhir Stok &amp; Nilai: </strong><GlossaryLinkedText text={outcome} onJump={onGlossaryJump} /></span>
        </div>
      </article>
    ))}
  </div>
);
