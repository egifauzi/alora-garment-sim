import React, { useState } from 'react';
import { Play, RotateCcw, Sparkles, Terminal, Trash2, Users, X } from 'lucide-react';
import { ConfirmDialog } from '../../components/shared';
import {
  SPLASH_TRANSITION_OPTIONS,
  setSplashTransitionEffect,
  useSplashTransitionEffect,
} from '../../components/splash/splashTransitionConfig';
import { useAloraStore } from '../../store/useAloraStore';
import type { UserRole } from '../../types';
import { ROLE_PERMISSIONS } from '../../utils/formatters';

const DEV_ROLES: UserRole[] = [
  'owner',
  'admin_finance',
  'koordinator_produksi',
  'admin_gudang',
  'admin_produksi',
  'admin_inventory',
];

type DevConfirmAction = 'clear' | 'seed_ringkas' | 'seed_kaya' | null;

export interface DevFloatingPanelProps {
  defaultOpen?: boolean;
}

export const DevFloatingPanel: React.FC<DevFloatingPanelProps> = ({
  defaultOpen = false,
}) => {
  const {
    isDevSession,
    currentUser,
    simulationPreset,
    devSwitchRole,
    clearAllOperationalData,
    loadSimulationDataset,
    replaySplashScreen,
  } = useAloraStore();

  const [open, setOpen] = useState(defaultOpen);
  const [confirmAction, setConfirmAction] = useState<DevConfirmAction>(null);
  const activeSplashEffect = useSplashTransitionEffect();

  if (!isDevSession) return null;

  const dialogTitle =
    confirmAction === 'clear'
      ? 'Kosongkan Seluruh Data Operasional?'
      : confirmAction === 'seed_kaya'
      ? 'Muat Dataset Demo Kaya?'
      : 'Muat Dataset Ringkas (Baseline)?';

  const dialogDescription =
    confirmAction === 'clear'
      ? 'Seluruh roll kain, SPK, progres jahit/QC, barang jadi, mutasi aksesoris, dan riwayat upah akan dikosongkan menjadi 0. Akun pengguna dan profil perusahaan tetap tersimpan.'
      : confirmAction === 'seed_kaya'
      ? 'Data saat ini akan diganti dengan Dataset Demo Kaya Alora Garment (volume penuh lintas seluruh tahap SPK, roll, retur dua tahap, gudang jadi, aksesoris, dan payroll).'
      : 'Data saat ini akan diganti kembali ke Dataset Ringkas (Baseline) Alora Garment.';

  const dialogConfirmLabel =
    confirmAction === 'clear'
      ? 'Ya, Mulai dari 0'
      : confirmAction === 'seed_kaya'
      ? 'Ya, Muat Demo Kaya'
      : 'Ya, Muat Ringkas';

  return (
    <>
      {open ? (
        <div
          onClick={() => setOpen(false)}
          className="alora-vt-dev no-print fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:justify-end sm:p-4 alora-scrim-frost"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] w-full overflow-y-auto rounded-2xl border border-alora-gold/50 bg-alora-navy text-white shadow-xl sm:w-96"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/12 bg-alora-navy px-4 py-3">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-alora-gold-light" />
                <div>
                  <div className="text-xs font-bold tracking-wide text-alora-linen">
                    Panel Kendali DEV
                  </div>
                  <div className="text-xs text-slate-300">
                    Aktif: {currentUser ? ROLE_PERMISSIONS[currentUser.role].label : '-'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Tutup Panel DEV"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-4 text-xs">
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-[0.01em] text-alora-gold-light">
                  <Users className="h-3.5 w-3.5" />
                  <span>Pindah Peran Cepat</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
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
                            : 'border-white/15 bg-alora-navy-light text-slate-200 hover:border-alora-gold/50 hover:text-white'
                        }`}
                      >
                        {ROLE_PERMISSIONS[role].shortBadge}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-white/12 pt-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-[0.01em] text-alora-gold-light">
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Muat Data Simulasi</span>
                </div>
                <div
                  className="space-y-1.5"
                  data-active-preset={simulationPreset ?? 'none'}
                >
                  <button
                    type="button"
                    onClick={() => setConfirmAction('seed_ringkas')}
                    className={`inline-flex min-h-10 w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      simulationPreset === 'ringkas'
                        ? 'border-alora-gold bg-alora-navy-light text-alora-linen'
                        : 'border-white/15 bg-alora-navy-light text-slate-200 hover:border-alora-gold/50 hover:text-white'
                    }`}
                  >
                    <span>Dataset Ringkas (Baseline)</span>
                    {simulationPreset === 'ringkas' && (
                      <span className="rounded-full bg-alora-gold/25 px-2 py-0.5 text-xs text-alora-gold-light">
                        Aktif
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmAction('seed_kaya')}
                    className={`inline-flex min-h-10 w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      simulationPreset === 'kaya'
                        ? 'border-alora-gold bg-alora-navy-light text-alora-linen'
                        : 'border-white/15 bg-alora-navy-light text-slate-200 hover:border-alora-gold/50 hover:text-white'
                    }`}
                  >
                    <span>Dataset Demo Kaya</span>
                    {simulationPreset === 'kaya' && (
                      <span className="rounded-full bg-alora-gold/25 px-2 py-0.5 text-xs text-alora-gold-light">
                        Aktif
                      </span>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-3 border-t border-white/12 pt-3">
                <button
                  type="button"
                  onClick={() => setConfirmAction('clear')}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-alora-danger-on-dark/40 bg-alora-danger/20 px-3 py-2 text-xs font-semibold text-alora-danger-on-dark hover:bg-alora-danger/35"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Kosongkan Semua Data (Mulai dari 0)
                </button>

                <div
                  data-testid="dev-splash-effect-selector"
                  data-active-effect={activeSplashEffect}
                  className="border-t border-white/12 pt-3"
                >
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-[0.01em] text-alora-gold-light">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Efek Transisi Splash</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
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
                              : 'border-white/15 bg-alora-navy-light text-slate-200 hover:border-alora-gold/50 hover:text-white'
                          }`}
                        >
                          <span className="line-clamp-2">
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
                  onClick={() => {
                    setOpen(false);
                    replaySplashScreen();
                  }}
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
        <div className="alora-vt-dev no-print mt-auto w-full border-t border-alora-border bg-alora-linen px-3 py-2 sm:px-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
            <span className="min-w-0 truncate text-xs font-medium text-[#334155]">
              Mode Simulasi DEV • Aktif: {currentUser ? ROLE_PERMISSIONS[currentUser.role].label : '-'}
            </span>
            <button
              type="button"
              aria-label="Buka Panel Kendali DEV"
              onClick={() => setOpen(true)}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-alora-gold/60 bg-alora-navy px-3.5 py-1.5 text-xs font-bold tracking-wide text-alora-gold-light shadow-sm hover:bg-alora-navy-light"
            >
              <Terminal className="h-3.5 w-3.5" />
              <span>DEV</span>
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmAction !== null}
        title={dialogTitle}
        description={dialogDescription}
        variant={confirmAction === 'clear' ? 'danger' : 'navy'}
        confirmLabel={dialogConfirmLabel}
        onConfirm={() => {
          if (confirmAction === 'clear') {
            clearAllOperationalData();
          } else if (confirmAction === 'seed_ringkas') {
            loadSimulationDataset('ringkas');
          } else if (confirmAction === 'seed_kaya') {
            loadSimulationDataset('kaya');
          }
          setConfirmAction(null);
          setOpen(false);
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </>
  );
};
