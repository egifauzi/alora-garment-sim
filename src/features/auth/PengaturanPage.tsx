import React, { useEffect, useState } from 'react';
import { Building2, Lock, Save, ToggleLeft, ToggleRight } from 'lucide-react';
import { ConfirmDialog, StatusBadge } from '../../components/shared';
import { useAloraStore } from '../../store/useAloraStore';
import type { ActionResult } from '../../types';
import { formatDateWib, hasRoleCapability } from '../../utils/formatters';
import { UserRoleAccessTable } from './UserRoleAccessTable';

export const PengaturanPage: React.FC = () => {
  const {
    currentUser,
    users,
    companySettings,
    navigateToTab,
    updateCompanySettings,
    updateUserRoleCapabilities,
  } = useAloraStore();

  const [companyName, setCompanyName] = useState(companySettings.companyName);
  const [address, setAddress] = useState(companySettings.address);
  const [phone, setPhone] = useState(companySettings.phone);
  const [confirmPayrollToggle, setConfirmPayrollToggle] = useState(false);
  const [feedback, setFeedback] = useState<ActionResult | null>(null);

  useEffect(() => {
    setCompanyName(companySettings.companyName);
    setAddress(companySettings.address);
    setPhone(companySettings.phone);
  }, [companySettings.companyName, companySettings.address, companySettings.phone]);

  if (!hasRoleCapability(currentUser, 'owner') || !currentUser) {
    return (
      <div className="rounded-2xl border border-alora-border bg-white p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#14171A]">
              Khusus Owner (Pak Salas)
            </h2>
            <p className="mt-1 text-xs text-[#334155]">
              Pengaturan identitas pabrik, modul upah borongan, dan wewenang staf dikelola langsung oleh Owner.
            </p>
            <button
              type="button"
              onClick={() => navigateToTab('dashboard')}
              className="mt-4 min-h-11 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              Kembali ke Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSaveCompanyProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateCompanySettings({
      companyName: companyName.trim() || 'Alora Garment',
      address: address.trim() || 'Tasikmalaya, Jawa Barat',
      phone: phone.trim() || '-',
    });
    setFeedback(res);
  };

  const handleConfirmPayrollToggle = () => {
    const nextState = !companySettings.enablePayrollModule;
    const res = updateCompanySettings({ enablePayrollModule: nextState });
    setFeedback({
      ok: res.ok,
      message: nextState
        ? 'Modul Payroll Borongan diaktifkan pada bar navigasi.'
        : 'Modul Payroll Borongan disembunyikan dari bar navigasi (perhitungan HPP tetap berjalan utuh).',
    });
    setConfirmPayrollToggle(false);
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.ok
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-red-300 bg-red-50 text-red-900'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-3 inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl px-3 text-xs font-semibold underline"
          >
            Tutup
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* 1. Identitas Resmi Pabrik */}
        <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-5 py-4">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-4 w-4 text-alora-navy" />
              <div>
                <h2 className="font-display text-sm font-bold text-[#14171A]">
                  Identitas Resmi Perusahaan
                </h2>
                <p className="text-xs text-[#334155]">
                  Tercetak otomatis pada kop Surat Jalan Retur, Laporan Valuasi &amp; Slip Upah A4.
                </p>
              </div>
            </div>
            <span className="font-mono text-[11px] text-[#334155]">
              Diperbarui: {formatDateWib(companySettings.updatedAt, true)}
            </span>
          </div>

          <form onSubmit={handleSaveCompanyProfile} className="space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="alora-company-name" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Nama Perusahaan
                </label>
                <input
                  id="alora-company-name"
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="alora-company-phone" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Telepon Kantor
                </label>
                <input
                  id="alora-company-phone"
                  type="tel"
                  inputMode="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 font-mono text-xs tabular-nums text-[#14171A] focus:border-alora-navy focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="alora-company-address" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                Alamat Pabrik &amp; Gudang
              </label>
              <input
                id="alora-company-address"
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
              >
                <Save className="h-3.5 w-3.5 text-alora-gold-light" />
                Simpan Profil Pabrik
              </button>
            </div>
          </form>
        </section>

        {/* 2. Sakelar Modul Payroll Borongan */}
        <section className="flex flex-col justify-between overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-5">
          <div>
            <div className="flex items-center justify-between border-b border-alora-border bg-alora-linen px-5 py-4">
              <h2 className="font-display text-sm font-bold text-[#14171A]">
                Modul Tambahan Payroll
              </h2>
              <StatusBadge
                label={companySettings.enablePayrollModule ? 'Modul Aktif' : 'Nonaktif'}
                tone={companySettings.enablePayrollModule ? 'gold' : 'neutral'}
              />
            </div>

            <div className="p-5">
              <div className="rounded-xl border border-alora-border bg-alora-linen p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[#14171A]">
                      Rekap &amp; Slip Payroll Borongan
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#334155]">
                      Tampilkan menu pembayaran upah penjahit, mitra CMT, dan operator kancing bagi Owner serta Admin Finance.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={companySettings.enablePayrollModule}
                    aria-label="Sakelar Modul Payroll Borongan"
                    onClick={() => setConfirmPayrollToggle(true)}
                    className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition-colors ${
                      companySettings.enablePayrollModule
                        ? 'bg-alora-navy hover:bg-alora-navy-light'
                        : 'bg-[#526071] hover:bg-[#334155]'
                    }`}
                  >
                    {companySettings.enablePayrollModule ? (
                      <>
                        <ToggleRight className="h-4 w-4 text-alora-gold-light" />
                        <span>Aktif</span>
                      </>
                    ) : (
                      <>
                        <ToggleLeft className="h-4 w-4 text-slate-200" />
                        <span>Mati</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-alora-border bg-alora-linen/60 px-5 py-3 text-[11px] text-[#334155]">
            Catatan: Saat modul disembunyikan, nilai upah jahit dan kancing dari hasil lolos QC tetap dihitung otomatis ke dalam HPP Barang Jadi.
          </div>
        </section>
      </div>

      {/* 3. Manajemen Akun & Wewenang */}
      <UserRoleAccessTable
        users={users}
        currentUser={currentUser}
        companySettings={companySettings}
        onUpdateUser={updateUserRoleCapabilities}
        onFeedback={setFeedback}
      />

      <ConfirmDialog
        open={confirmPayrollToggle}
        title={
          companySettings.enablePayrollModule
            ? 'Sembunyikan Modul Payroll Borongan?'
            : 'Aktifkan Modul Payroll Borongan?'
        }
        description={
          companySettings.enablePayrollModule
            ? 'Menu Payroll akan disembunyikan dari bar navigasi. Seluruh catatan upah hasil QC tetap tersimpan utuh.'
            : 'Menu Payroll akan ditampilkan pada bar navigasi Owner dan Admin Finance beserta fitur kunci lunas dan cetak slip A4.'
        }
        confirmLabel={
          companySettings.enablePayrollModule ? 'Sembunyikan Modul' : 'Aktifkan Modul'
        }
        details={[
          {
            label: 'Status Saat Ini',
            value: companySettings.enablePayrollModule ? 'Aktif' : 'Nonaktif',
          },
          {
            label: 'Status Tujuan',
            value: companySettings.enablePayrollModule ? 'Nonaktif' : 'Aktif',
          },
        ]}
        onConfirm={handleConfirmPayrollToggle}
        onCancel={() => setConfirmPayrollToggle(false)}
      />
    </div>
  );
};

export default PengaturanPage;
