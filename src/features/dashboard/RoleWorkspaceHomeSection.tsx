import React, { useState } from 'react';
import { ArrowDown, ArrowRight, ClipboardList } from 'lucide-react';
import { AtelierMicroLottie, StatusBadge, type AtelierLottieKind } from '../../components/shared';
import type { RoleWorkspaceHomeModel } from '../../domain/roleWorkspaceBlueprint';
import type { NavIntent, NavTabId, UserRole } from '../../types';

export interface SpkMonitorQuickJumpConfig {
  spkCount: number;
  targetId: string;
  onJump: () => void;
}

export interface RoleWorkspaceHomeSectionProps {
  model: RoleWorkspaceHomeModel;
  viewerRole?: UserRole;
  showHeroBanner: boolean;
  unitBalanced: boolean;
  spkMonitorQuickJump?: SpkMonitorQuickJumpConfig;
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
}

function resolveRoleLottieKind(viewerRole?: UserRole, heroOverline?: string): AtelierLottieKind {
  if (viewerRole === 'admin_produksi' || viewerRole === 'koordinator_produksi') return 'tailor_needle';
  if (viewerRole === 'admin_gudang') return 'fabric_roll';
  if (viewerRole === 'admin_inventory') return 'warehouse_transfer';
  if (viewerRole === 'owner' || viewerRole === 'admin_finance') return 'garment_hanger';
  const overline = (heroOverline ?? '').toLowerCase();
  if (overline.includes('gudang')) return 'fabric_roll';
  if (overline.includes('inventory')) return 'warehouse_transfer';
  if (overline.includes('produksi')) return 'tailor_needle';
  return 'garment_hanger';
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
  viewerRole,
  showHeroBanner,
  spkMonitorQuickJump,
  onNavigateTab,
}) => {
  const [headerIconSeq, setHeaderIconSeq] = useState(0);
  const roleLottieKind = resolveRoleLottieKind(viewerRole, model.heroOverline);
  const gridColsClass = model.cards.length === 3 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2';
  const oddSpanClass = model.cards.length === 3 ? 'alora-odd-last-full' : 'alora-odd-last-full-all';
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
            <div className="flex min-w-0 items-start gap-3.5">
              <div
                onPointerEnter={() => setHeaderIconSeq((n) => n + 1)}
                onClick={() => setHeaderIconSeq((n) => n + 1)}
                className="alora-glass-dark flex h-11 w-11 shrink-0 items-center justify-center rounded-xl sm:h-12 sm:w-12"
              >
                <AtelierMicroLottie
                  kind={roleLottieKind}
                  size={28}
                  tone="on_dark"
                  triggerOn="external"
                  triggerSeq={headerIconSeq}
                />
              </div>
              <div className="min-w-0">
                <div className="alora-type-overline text-alora-gold-light">{model.heroOverline}</div>
                <h1 className="font-display mt-1 text-xl font-bold tracking-[-0.02em] text-alora-linen sm:text-2xl">
                  {model.heroTitle}
                </h1>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#E6DEC8] sm:text-sm">
                  {model.heroSubtitle}
                </p>
              </div>
            </div>
            <div
              className={
                hasQuickJump
                  ? 'alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-row sm:items-center sm:gap-2.5 lg:shrink-0 lg:self-center'
                  : 'alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2.5 lg:shrink-0 lg:self-center'
              }
            >
              {spkMonitorQuickJump && (
                <button
                  type="button"
                  data-testid="jump-warehouse-spk-monitor"
                  aria-controls={spkMonitorQuickJump.targetId}
                  onClick={spkMonitorQuickJump.onJump}
                  className="alora-glass-dark alora-glass-dark-interactive inline-flex min-h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2 text-[0.6875rem] font-semibold text-alora-linen sm:w-auto sm:gap-2 sm:px-3.5 sm:text-xs"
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
                  className={`inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-gold/60 bg-alora-gold px-2 py-2 text-[0.6875rem] font-bold text-alora-navy-dark transition-colors hover:bg-alora-gold-light sm:gap-2 sm:px-4 sm:text-xs ${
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
            <div className="flex min-w-0 items-start gap-2.5">
              {!showHeroBanner && (
                <div
                  onPointerEnter={() => setHeaderIconSeq((n) => n + 1)}
                  onClick={() => setHeaderIconSeq((n) => n + 1)}
                  className="alora-tactile-surface mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-alora-border bg-white"
                >
                  <AtelierMicroLottie
                    kind={roleLottieKind}
                    size={24}
                    tone="navy"
                    triggerOn="external"
                    triggerSeq={headerIconSeq}
                  />
                </div>
              )}
              <div className="min-w-0">
                <div className="alora-type-overline">{model.sectionOverline}</div>
                <h2 className="alora-type-subheading mt-0.5">{model.sectionHeading}</h2>
                <p className="alora-type-caption mt-0.5">{model.sectionSubheading}</p>
              </div>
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

          <div className={`alora-stagger ${oddSpanClass} grid grid-cols-1 gap-3.5 ${gridColsClass} lg:gap-4`}>
            {model.cards.map((card) => (
              <div
                key={card.id}
                data-role-card={card.id}
                className={`alora-card-interactive alora-tactile-card flex min-w-0 flex-col justify-between rounded-2xl border border-alora-border bg-white p-4 hover:border-alora-border-strong ${ACCENT_BORDER[card.accent]}`}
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
