import React from 'react';
import { ArrowDown, ArrowRight, CheckCircle2, ClipboardList } from 'lucide-react';
import { StatusBadge } from '../../components/shared';
import type { RoleWorkspaceHomeModel } from '../../domain/roleWorkspaceBlueprint';
import type { NavIntent, NavTabId } from '../../types';

export interface SpkMonitorQuickJumpConfig {
  spkCount: number;
  targetId: string;
  onJump: () => void;
}

export interface RoleWorkspaceHomeSectionProps {
  model: RoleWorkspaceHomeModel;
  showHeroBanner: boolean;
  unitBalanced: boolean;
  spkMonitorQuickJump?: SpkMonitorQuickJumpConfig;
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
}

const ACCENT_BORDER: Record<RoleWorkspaceHomeModel['cards'][number]['accent'], string> = {
  navy: 'border-l-[3px] border-l-alora-navy',
  gold: 'border-l-[3px] border-l-alora-gold',
  emerald: 'border-l-[3px] border-l-alora-success',
  warning: 'border-l-[3px] border-l-alora-warning',
  danger: 'border-l-[3px] border-l-alora-danger',
};

export const RoleWorkspaceHomeSection: React.FC<RoleWorkspaceHomeSectionProps> = ({
  model,
  showHeroBanner,
  unitBalanced,
  spkMonitorQuickJump,
  onNavigateTab,
}) => {
  const gridColsClass = model.cards.length === 3 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2';
  const hasQuickJump = Boolean(spkMonitorQuickJump);

  return (
    <div className="space-y-5">
      {showHeroBanner && (
        <section className="relative overflow-hidden rounded-2xl border border-alora-gold/35 bg-alora-navy p-5 text-white shadow-2xs sm:p-6">
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.08]"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <defs>
              <pattern id="aloraRoleHeroWeave" width="36" height="36" patternUnits="userSpaceOnUse">
                <path d="M0 18H36M18 0V36" stroke="#D4AF7A" strokeWidth="0.6" />
                <circle cx="18" cy="18" r="1.4" fill="#B5895A" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#aloraRoleHeroWeave)" />
          </svg>
          <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              {hasQuickJump ? (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="alora-type-overline text-alora-gold-light">{model.heroOverline}</div>
                  {unitBalanced && (
                    <span className="alora-glass-dark inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold leading-none text-alora-success-on-dark">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span>Alur Unit Seimbang</span>
                    </span>
                  )}
                </div>
              ) : (
                <div className="alora-type-overline text-alora-gold-light">{model.heroOverline}</div>
              )}
              <h1 className="font-display mt-1 text-xl font-bold tracking-[-0.02em] text-alora-linen sm:text-2xl">
                {model.heroTitle}
              </h1>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-200 sm:text-sm">
                {model.heroSubtitle}
              </p>
            </div>
            <div
              className={
                hasQuickJump
                  ? 'grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5 lg:shrink-0 lg:self-center'
                  : 'flex flex-wrap items-center gap-2.5 self-start lg:self-center'
              }
            >
              {!hasQuickJump && unitBalanced && (
                <span className="alora-glass-dark inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-alora-success-on-dark">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Alur Unit Seimbang</span>
                </span>
              )}
              {spkMonitorQuickJump && (
                <button
                  type="button"
                  data-testid="jump-warehouse-spk-monitor"
                  aria-controls={spkMonitorQuickJump.targetId}
                  onClick={spkMonitorQuickJump.onJump}
                  className="alora-glass-dark alora-glass-dark-interactive inline-flex min-h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold text-alora-linen sm:w-auto sm:gap-2 sm:px-3.5"
                >
                  <ClipboardList className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" />
                  <span className="sm:hidden">Monitor SPK ({spkMonitorQuickJump.spkCount})</span>
                  <span className="hidden sm:inline">Lihat Monitor SPK</span>
                  <span className="hidden rounded-full bg-alora-gold/25 px-2 py-0.5 text-[0.6875rem] font-bold leading-none tabular-nums text-alora-gold-light sm:inline">
                    {spkMonitorQuickJump.spkCount} SPK
                  </span>
                  <ArrowDown className="hidden h-3.5 w-3.5 shrink-0 text-alora-gold-light sm:inline" />
                </button>
              )}
              {model.heroPrimaryAction && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigateTab(
                      model.heroPrimaryAction!.targetTab,
                      model.heroPrimaryAction!.targetIntent,
                    )
                  }
                  className={`inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-gold/60 bg-alora-gold px-2.5 py-2 text-xs font-bold text-alora-navy-dark transition-colors hover:bg-alora-gold-light sm:gap-2 sm:px-4 ${
                    hasQuickJump ? 'w-full sm:w-auto' : ''
                  }`}
                >
                  <span className={hasQuickJump ? 'sm:hidden' : 'hidden'}>Scan &amp; Distribusi</span>
                  <span className={hasQuickJump ? 'hidden sm:inline' : ''}>{model.heroPrimaryAction.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {model.cards.length > 0 && (
        <section className="space-y-3" aria-label={model.sectionHeading}>
          <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
            <div className="min-w-0">
              <div className="alora-type-overline">{model.sectionOverline}</div>
              <h2 className="alora-type-subheading mt-0.5">{model.sectionHeading}</h2>
              <p className="alora-type-caption mt-0.5">{model.sectionSubheading}</p>
            </div>
            {!showHeroBanner && spkMonitorQuickJump && (
              <button
                type="button"
                data-testid="jump-warehouse-spk-monitor"
                aria-controls={spkMonitorQuickJump.targetId}
                onClick={spkMonitorQuickJump.onJump}
                className="inline-flex min-h-11 sm:min-h-10 items-center gap-2 rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs font-semibold text-alora-navy shadow-2xs transition-colors hover:border-alora-navy hover:bg-alora-linen"
              >
                <ClipboardList className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" />
                <span>Lihat Monitor SPK ({spkMonitorQuickJump.spkCount} SPK)</span>
                <ArrowDown className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" />
              </button>
            )}
          </div>

          <div className={`alora-stagger grid grid-cols-1 gap-3.5 ${gridColsClass} lg:gap-4`}>
            {model.cards.map((card) => (
              <div
                key={card.id}
                data-role-card={card.id}
                className={`alora-card-interactive flex min-w-0 flex-col justify-between rounded-2xl border border-alora-border bg-white p-4 shadow-2xs hover:border-alora-border-strong ${ACCENT_BORDER[card.accent]}`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="alora-type-overline">{card.stepTag}</span>
                    <StatusBadge label={card.metricBadge} tone={card.tone} />
                  </div>
                  <h3 className="alora-type-subheading mt-2 break-words">{card.title}</h3>
                  <p className="alora-type-caption mt-1 break-words leading-relaxed">{card.detail}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateTab(card.targetTab, card.targetIntent)}
                  className="mt-3.5 inline-flex min-h-11 sm:min-h-10 w-full items-center justify-between rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs font-semibold text-alora-navy transition-colors hover:border-alora-navy hover:bg-white"
                >
                  <span>{card.actionLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
