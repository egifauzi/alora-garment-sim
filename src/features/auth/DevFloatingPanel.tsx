import React, { useState } from 'react';
import { Play, RotateCcw, Terminal, Trash2, Users, X } from 'lucide-react';
import { ConfirmDialog } from '../../components/shared';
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

export const DevFloatingPanel: React.FC = () => {
  const {
    isDevSession,
    currentUser,
    devSwitchRole,
    clearAllOperationalData,
    resetSimulationData,
    replaySplashScreen,
  } = useAloraStore();

  const [open, setOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'clear' | 'seed' | null>(null);

  if (!isDevSession) return null;

  return (
    <>
      <div
        className={`alora-vt-dev no-print fixed bottom-3 z-50 ${
          open ? 'inset-x-3 sm:inset-x-auto sm:right-3 sm:w-96' : 'right-3'
        }`}
      >
        {open ? (
          <div className="max-h-[80vh] w-full overflow-y-auto rounded-2xl border border-alora-gold/50 bg-alora-navy text-white shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/12 bg-alora-navy px-4 py-3">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-alora-gold-light" />
                <div>
                  <div className="text-xs font-bold tracking-wide text-alora-linen">
                    Panel Kendali DEV
                  </div>
                  <div className="text-[10px] text-slate-300">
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
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-alora-gold-light">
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
                        className={`min-h-10 rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-semibold transition-colors ${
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

              <div className="space-y-2 border-t border-white/12 pt-3">
                <button
                  type="button"
                  onClick={() => setConfirmAction('clear')}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-alora-danger-on-dark/40 bg-alora-danger/20 px-3 py-2 text-xs font-semibold text-alora-danger-on-dark hover:bg-alora-danger/35"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Kosongkan Semua Data (Mulai dari 0)
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction('seed')}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-alora-navy-light px-3 py-2 text-xs font-semibold text-alora-linen hover:border-alora-gold/50"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-alora-gold-light" />
                  Muat Data Simulasi
                </button>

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
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-alora-gold/60 bg-alora-navy px-3.5 py-2 font-mono text-[11px] font-bold tracking-wider text-alora-gold-light shadow-lg hover:bg-alora-navy-light"
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>DEV</span>
          </button>
        )}
      </div>

      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction === 'clear'
            ? 'Kosongkan Seluruh Data Operasional?'
            : 'Muat Ulang Data Simulasi Awal?'
        }
        description={
          confirmAction === 'clear'
            ? 'Seluruh roll kain, SPK, progres jahit/QC, barang jadi, mutasi aksesoris, dan riwayat upah akan dikosongkan menjadi 0. Akun pengguna dan profil perusahaan tetap tersimpan.'
            : 'Data saat ini akan diganti dengan paket data simulasi lengkap Alora Garment.'
        }
        variant={confirmAction === 'clear' ? 'danger' : 'navy'}
        confirmLabel={
          confirmAction === 'clear' ? 'Ya, Mulai dari 0' : 'Ya, Muat Simulasi'
        }
        onConfirm={() => {
          if (confirmAction === 'clear') {
            clearAllOperationalData();
          } else if (confirmAction === 'seed') {
            resetSimulationData();
          }
          setConfirmAction(null);
          setOpen(false);
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </>
  );
};
