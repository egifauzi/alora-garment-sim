import React, { Suspense, lazy, useRef, useState } from 'react';
import { Cloud, Play, RefreshCw, RotateCcw, Sparkles, Terminal, Trash2, Users, X } from 'lucide-react';
import { OverflowMarqueeText } from '../../components/shared';
import { SPLASH_TRANSITION_OPTIONS, setSplashTransitionEffect, useSplashTransitionEffect } from '../../components/splash/splashTransitionConfig';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { isDevSafeMode } from '../../config/runtimeMode';
import { useAloraStore } from '../../store/useAloraStore';
import type { UserRole } from '../../types';
import { ROLE_PERMISSIONS } from '../../utils/formatters';
const LazyWholeSystemFlowModal = lazy(() =>
  import('../dashboard/WholeSystemFlowModal').then((m) => ({ default: m.WholeSystemFlowModal })),
);
import { DevDatasetResetDialog, type DevResetAction } from './DevDatasetResetDialog';
import { DevFlowGuideSection } from './DevFlowGuideSection';
import { DevSafeModeNotice } from './DevSafeModeNotice';
import { DevShowcaseModulesSection } from './DevShowcaseModulesSection';
import { FooterGuideButton } from './FooterGuideButton';

const DEV_ROLES: UserRole[] = ['owner', 'admin_finance', 'koordinator_produksi', 'admin_gudang', 'admin_produksi', 'admin_inventory'];

export interface DevFloatingPanelProps { defaultOpen?: boolean; onOpenGuide?: () => void; }

export const DevFloatingPanel: React.FC<DevFloatingPanelProps> = ({ defaultOpen = false, onOpenGuide }) => {
  const {
    isDevToolsEnabled, isDevSession, currentUser, simulationPreset,
    isCloudLedgerActive, cloudVersion, cloudResetEpoch,
    devSwitchRole, clearAllOperationalData, loadSimulationDataset,
    requestCloudDatasetReset, reloadCloudLedger, replaySplashScreen,
  } = useAloraStore();

  const safeMode = isDevSafeMode();
  const [open, setOpen] = useState(defaultOpen);
  const [confirmAction, setConfirmAction] = useState<DevResetAction>(null);
  const [flowGuideOpen, setFlowGuideOpen] = useState(false);
  const activeSplashEffect = useSplashTransitionEffect();
  const panelRef = useRef<HTMLDivElement | null>(null);

  useModalDialogA11y({
    open: isDevToolsEnabled && isDevSession && open, containerRef: panelRef,
    onClose: () => setOpen(false), locked: confirmAction !== null || flowGuideOpen,
    trapFocus: false, skipAutoFocus: true,
  });

  if (!isDevToolsEnabled || !isDevSession) return null;

  const roleLabel = currentUser ? ROLE_PERMISSIONS[currentUser.role].label : '-';
  const shortRoleLabel = currentUser ? ROLE_PERMISSIONS[currentUser.role].shortBadge : '-';
  const datasetLabel = simulationPreset === 'ringkas' ? 'Sedang (Ringkas)' : simulationPreset === 'kaya' ? 'Besar (Demo Kaya)' : 'Kosong';
  const footerMobileText = isCloudLedgerActive ? `Demo Live v${cloudVersion} • ${shortRoleLabel}` : `DEV • ${shortRoleLabel}`;
  const footerDesktopText = isCloudLedgerActive ? `Supabase Demo Live (v${cloudVersion}) • Dataset: ${datasetLabel} • Aktif: ${roleLabel}` : `Mode Simulasi DEV • Aktif: ${roleLabel}`;
  const footerTextCls = isCloudLedgerActive ? 'text-xs font-medium tabular-nums text-[#334155]' : 'text-xs font-medium text-[#334155]';

  return (
    <>
      {open ? (
        <div
          onClick={() => setOpen(false)}
          className="alora-vt-dev no-print fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:justify-end sm:p-4 alora-scrim-frost"
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="false"
            aria-label="Panel Pengembang DEV"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85dvh] w-full overflow-y-auto rounded-2xl border border-alora-gold/50 bg-alora-navy text-white shadow-xl sm:w-96"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/12 bg-alora-navy px-4 py-3">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-alora-gold-light" />
                <div>
                  <div className="text-xs font-bold tracking-wide text-alora-linen">Panel Kendali DEV</div>
                  <div className="text-xs text-[#E6DEC8]">Aktif: {roleLabel}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#E6DEC8] hover:bg-white/10 hover:text-white"
                aria-label="Tutup Panel DEV"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-4 text-xs">
              {isCloudLedgerActive && (
                <div className="rounded-xl border border-alora-gold/40 bg-alora-navy-dark px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold text-alora-gold-light">
                      <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Buku Besar Bersama Supabase</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void reloadCloudLedger()}
                      className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-alora-gold/45 bg-alora-navy-light px-2.5 py-1 text-xs font-semibold text-alora-linen hover:border-alora-gold"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      <span>Muat Ulang Server</span>
                    </button>
                  </div>
                  <div className="mt-1 text-xs tabular-nums text-[#E6DEC8]">
                    Versi #{cloudVersion} • Reset #{cloudResetEpoch} • {datasetLabel}
                  </div>
                </div>
              )}

              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-[0.01em] text-alora-gold-light">
                  <Users className="h-3.5 w-3.5" />
                  <span>Pindah Peran Cepat</span>
                </div>
                <div className="alora-odd-last-full-all grid grid-cols-2 gap-1.5">
                  {DEV_ROLES.map((role) => {
                    const isCurrent = currentUser?.role === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => devSwitchRole(role)}
                        className={`min-h-10 rounded-xl border px-2.5 py-1.5 text-left text-xs font-semibold transition-colors ${
                          isCurrent
                            ? 'border-alora-gold bg-alora-gold text-alora-navy-dark'
                            : 'border-white/15 bg-alora-navy-light text-[#E6DEC8] hover:border-alora-gold/50 hover:text-white'
                        }`}
                      >
                        {ROLE_PERMISSIONS[role].shortBadge}
                      </button>
                    );
                  })}
                </div>
              </div>

              <DevShowcaseModulesSection />

              {safeMode ? (
                <DevSafeModeNotice />
              ) : (
              <div className="border-t border-white/12 pt-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-[0.01em] text-alora-gold-light">
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Muat Data Simulasi</span>
                </div>
                <div className="space-y-1.5" data-active-preset={simulationPreset ?? 'none'}>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('seed_ringkas')}
                    className={`inline-flex min-h-10 w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      simulationPreset === 'ringkas'
                        ? 'border-alora-gold bg-alora-navy-light text-alora-linen'
                        : 'border-white/15 bg-alora-navy-light text-[#E6DEC8] hover:border-alora-gold/50 hover:text-white'
                    }`}
                  >
                    <span>Dataset Ringkas (Baseline)</span>
                    <span className="flex items-center gap-1.5">
                      <span className="rounded-full border border-white/20 px-2 py-0.5 text-xs text-[#E6DEC8]">Sedang</span>
                      {simulationPreset === 'ringkas' && (
                        <span className="rounded-full bg-alora-gold/25 px-2 py-0.5 text-xs text-alora-gold-light">Aktif</span>
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmAction('seed_kaya')}
                    className={`inline-flex min-h-10 w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      simulationPreset === 'kaya'
                        ? 'border-alora-gold bg-alora-navy-light text-alora-linen'
                        : 'border-white/15 bg-alora-navy-light text-[#E6DEC8] hover:border-alora-gold/50 hover:text-white'
                    }`}
                  >
                    <span>Dataset Demo Kaya</span>
                    <span className="flex items-center gap-1.5">
                      <span className="rounded-full border border-white/20 px-2 py-0.5 text-xs text-[#E6DEC8]">Besar</span>
                      {simulationPreset === 'kaya' && (
                        <span className="rounded-full bg-alora-gold/25 px-2 py-0.5 text-xs text-alora-gold-light">Aktif</span>
                      )}
                    </span>
                  </button>
                </div>
              </div>
              )}

              <div className="space-y-3 border-t border-white/12 pt-3">
                {!safeMode && (
                <button
                  type="button"
                  onClick={() => setConfirmAction('clear')}
                  className="inline-flex min-h-10 w-full items-center justify-between gap-2 rounded-xl border border-alora-danger-on-dark/40 bg-alora-danger/20 px-3 py-2 text-xs font-semibold text-alora-danger-on-dark hover:bg-alora-danger/35"
                >
                  <span className="inline-flex items-center gap-2">
                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    <span>Kosongkan Semua Data (Mulai dari 0)</span>
                  </span>
                  <span className="rounded-full border border-alora-danger-on-dark/40 px-2 py-0.5 text-xs">Kosong</span>
                </button>
                )}

                <DevFlowGuideSection onOpenFlowGuide={() => { setOpen(false); setFlowGuideOpen(true); }} />

                <div
                  data-testid="dev-splash-effect-selector"
                  data-active-effect={activeSplashEffect}
                  className="border-t border-white/12 pt-3"
                >
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-[0.01em] text-alora-gold-light">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Efek Transisi Splash</span>
                  </div>
                  <div className="alora-odd-last-full-all grid grid-cols-2 gap-1.5">
                    {SPLASH_TRANSITION_OPTIONS.map((option) => {
                      const isSelected = activeSplashEffect === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          aria-pressed={isSelected}
                          data-effect-option={option.id}
                          title={option.description}
                          onClick={() => setSplashTransitionEffect(option.id)}
                          className={`flex min-h-11 flex-col items-start justify-between gap-1 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold leading-tight transition-colors ${
                            isSelected
                              ? 'border-alora-gold bg-alora-gold text-alora-navy-dark'
                              : 'border-white/15 bg-alora-navy-light text-[#E6DEC8] hover:border-alora-gold/50 hover:text-white'
                          }`}
                        >
                          <span className="min-w-0 max-w-full break-words">
                            {option.label}
                            {option.isDefault ? ' (Default)' : ''}
                          </span>
                          {isSelected && (
                            <span className="rounded-full bg-alora-navy/20 px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none">
                              Dipilih
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => { setOpen(false); replaySplashScreen(); }}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-alora-gold/45 bg-alora-navy-dark px-3 py-2 text-xs font-semibold text-alora-gold-light hover:bg-alora-navy-light"
                >
                  <Play className="h-3.5 w-3.5" />
                  Putar Ulang Splash
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="alora-vt-dev alora-bottom-bar-clearance no-print mt-auto w-full border-t border-alora-border bg-alora-linen py-2">
          <div className="alora-shell-container flex items-center justify-between gap-2">
            <span data-cloud-ledger-live={isCloudLedgerActive ? 'true' : undefined} className="min-w-0 flex-1">
              <span className="block sm:hidden"><OverflowMarqueeText text={footerMobileText} className={footerTextCls} /></span>
              <span className="hidden sm:block"><OverflowMarqueeText text={footerDesktopText} className={footerTextCls} /></span>
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              {onOpenGuide && <FooterGuideButton onClick={onOpenGuide} />}
              <button type="button" aria-label="Buka Panel Kendali DEV" onClick={() => setOpen(true)} className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-alora-gold/60 bg-alora-navy px-3.5 py-1.5 text-xs font-bold tracking-wide text-alora-gold-light shadow-sm hover:bg-alora-navy-light">
                <Terminal className="h-3.5 w-3.5" /><span>DEV</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <DevDatasetResetDialog
        action={confirmAction}
        isCloudLedgerActive={isCloudLedgerActive}
        onLocalConfirm={(act) => (act === 'clear' ? clearAllOperationalData() : loadSimulationDataset(act === 'seed_ringkas' ? 'ringkas' : 'kaya'))}
        onCloudConfirm={requestCloudDatasetReset}
        onCancel={() => setConfirmAction(null)}
        onSuccessClose={() => { setConfirmAction(null); setOpen(false); }}
      />

      {flowGuideOpen && (
        <Suspense fallback={null}>
          <LazyWholeSystemFlowModal open={flowGuideOpen} onClose={() => setFlowGuideOpen(false)} />
        </Suspense>
      )}
    </>
  );
};
