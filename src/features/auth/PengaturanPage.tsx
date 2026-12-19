import React, { useEffect, useRef, useState } from 'react';
import { Building2, Lock, Save, Shield, ToggleLeft, ToggleRight } from 'lucide-react';
import { ConfirmDialog, FeedbackBanner, StatusBadge } from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type ActionResult } from '../../types';
import { formatDateWib, hasRoleCapability } from '../../utils/formatters';
import { GoLiveSecurityGateCard } from './GoLiveSecurityGateCard';
import { UserRoleAccessTable } from './UserRoleAccessTable';
import { WarehouseMasterSettingsCard } from './WarehouseMasterSettingsCard';

export const PengaturanPage: React.FC = () => {
  const {
    currentUser,
    users,
    warehouses,
    companySettings,
    isCloudLedgerActive,
    isDevSession,
    isDevToolsEnabled,
    navigateToTab,
    updateCompanySettings,
    upsertWarehouseSite,
    updateUserRoleCapabilities,
    createUserAccount,
    updateUserIdentity,
    resetUserPin,
    afterServerConfirm,
  } = useAloraStore();

  const profileMutation = useConfirmedMutation(afterServerConfirm);
  const payrollToggleMutation = useConfirmedMutation(afterServerConfirm);

  const [companyName, setCompanyName] = useState(companySettings.companyName);
  const [address, setAddress] = useState(companySettings.address);
  const [phone, setPhone] = useState(companySettings.phone);
  const [pendingPayrollTarget, setPendingPayrollTarget] = useState<boolean | null>(null);
  const [userAccountsRevealSeq, setUserAccountsRevealSeq] = useState(0);
  const [feedback, setFeedback] = useState<ActionResult<unknown> | null>(null);
  const userAccountsRef = useRef<HTMLElement | null>(null);

  useFormRevealAndFocus({
    targetRef: userAccountsRef,
    revealSeq: userAccountsRevealSeq,
    firstFieldSelector: '#alora-add-staff-btn, button:not([disabled])',
  });

  useEffect(() => {
    setCompanyName(companySettings.companyName);
    setAddress(companySettings.address);
    setPhone(companySettings.phone);
  }, [companySettings.companyName, companySettings.address, companySettings.phone]);

  const showPayroll = Boolean(companySettings.enablePayrollModule);
  const showMultiWh = isMultiWarehouseEnabled(companySettings);
  const isDevActive = Boolean(isDevToolsEnabled && isDevSession);
  const showPayrollCard = showPayroll || isDevActive;

  if (!hasRoleCapability(currentUser, 'owner') || !currentUser) {
    return (
      <div className="rounded-2xl border border-alora-border bg-white p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-alora-danger-border bg-alora-danger-soft text-alora-danger">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#14171A]">
              Khusus Owner
            </h2>
            <p className="mt-1 text-xs text-[#334155]">
              {showPayroll
                ? 'Pengaturan identitas pabrik, modul upah borongan, dan wewenang staf dikelola langsung oleh Owner.'
                : 'Pengaturan identitas pabrik dan wewenang staf dikelola langsung oleh Owner.'}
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
    if (profileMutation.isSubmitting) return;
    if (!companyName.trim() || !address.trim() || !phone.trim()) {
      setFeedback({
        ok: false,
        message: 'Nama perusahaan, telepon kantor, dan alamat pabrik wajib diisi.',
      });
      return;
    }
    profileMutation.runConfirmedMutation({
      mutate: () =>
        updateCompanySettings({
          companyName: companyName.trim(),
          address: address.trim(),
          phone: phone.trim(),
        }),
      onConfirmed: (res) => {
        setFeedback(res);
      },
      onRejected: (message) => {
        setFeedback({ ok: false, message });
      },
    });
  };

  const handleConfirmPayrollToggle = () => {
    if (pendingPayrollTarget === null || payrollToggleMutation.isSubmitting) return;
    const nextState = pendingPayrollTarget;
    payrollToggleMutation.runConfirmedMutation({
      mutate: () => updateCompanySettings({ enablePayrollModule: nextState }),
      onConfirmed: () => {
        setFeedback({
          ok: true,
          message: nextState
            ? 'Modul Payroll Borongan diaktifkan pada bar navigasi.'
            : 'Modul Payroll Borongan disembunyikan dari bar navigasi (perhitungan HPP tetap berjalan utuh).',
        });
        setPendingPayrollTarget(null);
      },
      onRejected: (message) => {
        setFeedback({ ok: false, message });
      },
    });
  };

  const targetEnabled = pendingPayrollTarget ?? !companySettings.enablePayrollModule;
  const hidingPayroll = !targetEnabled;

  return (
    <div className="space-y-6">
      <div className="alora-tactile-surface flex flex-col gap-3 rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <span className="alora-type-overline">Pengaturan Pabrik &amp; Akses Staf</span>
          <h1 className="alora-type-heading mt-0.5">
            {showPayroll || showMultiWh ? 'Identitas Perusahaan, Modul & Hak Akses' : 'Identitas Perusahaan & Hak Akses'}
          </h1>
          <p className="alora-type-caption mt-1">
            {showPayroll
              ? 'Kelola kop dokumen resmi pabrik, sakelar modul payroll borongan, serta akun dan PIN staf lintas divisi.'
              : 'Kelola kop dokumen resmi pabrik serta akun dan PIN staf lintas divisi.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setUserAccountsRevealSeq((prev) => prev + 1)}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-alora-navy bg-white px-4 py-2 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
        >
          <Shield className="h-4 w-4" />
          <span>Ke Manajemen Akun Staf</span>
        </button>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="alora-stagger grid gap-6 lg:grid-cols-12">
        {/* 1. Identitas Resmi Pabrik */}
        <section className={`overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs ${showPayrollCard ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-5 py-4">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-4 w-4 text-alora-navy" />
              <div>
                <h2 className="alora-type-subheading">
                  Identitas Resmi Perusahaan
                </h2>
                <p className="alora-type-caption mt-0.5">
                  {showPayroll
                    ? 'Tercetak otomatis pada kop Surat Jalan Retur, Laporan Valuasi & Slip Upah A4.'
                    : 'Tercetak otomatis pada kop Surat Jalan Retur & Laporan Valuasi A4.'}
                </p>
              </div>
            </div>
            <span className="text-xs tabular-nums text-alora-muted">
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
                  name="companyName"
                  type="text"
                  autoComplete="organization"
                  aria-required="true"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="alora-company-phone" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Telepon Kantor
                </label>
                <input
                  id="alora-company-phone"
                  name="companyPhone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  aria-required="true"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs tabular-nums text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="alora-company-address" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                Alamat Pabrik &amp; Gudang
              </label>
              <input
                id="alora-company-address"
                name="companyAddress"
                type="text"
                autoComplete="street-address"
                aria-required="true"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={profileMutation.isSubmitting}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55"
              >
                <Save className="h-3.5 w-3.5 text-alora-gold-light" />
                {profileMutation.isSubmitting ? 'Menyimpan...' : 'Simpan Profil Pabrik'}
              </button>
            </div>
          </form>
        </section>

        {/* 2. Sakelar Modul Payroll Borongan */}
        {showPayrollCard ? (
        <section className="flex flex-col justify-between overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-5">
          <div>
            <div className="flex items-center justify-between border-b border-alora-border bg-alora-linen px-5 py-4">
              <h2 className="alora-type-subheading">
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
                    onClick={() => {
                      payrollToggleMutation.clearSubmitError();
                      setPendingPayrollTarget(!companySettings.enablePayrollModule);
                    }}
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
                        <ToggleLeft className="h-4 w-4 text-alora-linen" />
                        <span>Mati</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-alora-border bg-alora-linen px-5 py-3 text-xs text-alora-muted">
            {isDevActive && !showPayroll
              ? 'Hanya tampil di sesi DEV agar Anda dapat mengaktifkan kembali modul. Saat disembunyikan, nilai upah tetap dihitung otomatis ke HPP Barang Jadi.'
              : 'Catatan: Saat modul disembunyikan, nilai upah jahit dan kancing dari hasil lolos QC tetap dihitung otomatis ke dalam HPP Barang Jadi.'}
          </div>
        </section>
        ) : null}
      </div>

      {/* 3. Master Lokasi Gudang Dinamis */}
      {showMultiWh ? (
        <WarehouseMasterSettingsCard
          warehouses={warehouses}
          onUpsertWarehouse={upsertWarehouseSite}
          afterServerConfirm={afterServerConfirm}
          onFeedback={setFeedback}
        />
      ) : null}

      {/* 4. Gerbang Keamanan Go-Live & Proteksi Data */}
      <GoLiveSecurityGateCard
        users={users}
        companySettings={companySettings}
        isCloudLedgerActive={isCloudLedgerActive}
        isDevSession={isDevActive}
        defaultSqlGuideOpen={false}
        onUpdateCompanySettings={updateCompanySettings}
        afterServerConfirm={afterServerConfirm}
        onJumpToUsers={() => setUserAccountsRevealSeq((prev) => prev + 1)}
        onFeedback={setFeedback}
      />

      {/* 5. Manajemen Akun & Wewenang */}
      <UserRoleAccessTable
        sectionRef={userAccountsRef}
        users={users}
        warehouses={warehouses}
        currentUser={currentUser}
        companySettings={companySettings}
        afterServerConfirm={afterServerConfirm}
        onUpdateUser={updateUserRoleCapabilities}
        onCreateUser={createUserAccount}
        onUpdateIdentity={updateUserIdentity}
        onResetPin={resetUserPin}
        onFeedback={setFeedback}
      />

      <ConfirmDialog
        open={pendingPayrollTarget !== null}
        title={hidingPayroll ? 'Sembunyikan Modul Payroll Borongan?' : 'Aktifkan Modul Payroll Borongan?'}
        description={
          hidingPayroll
            ? 'Menu Payroll akan disembunyikan dari bar navigasi. Seluruh catatan upah hasil QC tetap tersimpan utuh.'
            : 'Menu Payroll akan ditampilkan pada bar navigasi Owner dan Admin Finance beserta fitur kunci lunas dan cetak slip A4.'
        }
        confirmLabel={hidingPayroll ? 'Sembunyikan Modul' : 'Aktifkan Modul'}
        details={[
          { label: 'Status Saat Ini', value: hidingPayroll ? 'Aktif' : 'Nonaktif' },
          { label: 'Status Tujuan', value: hidingPayroll ? 'Nonaktif' : 'Aktif' },
        ]}
        isSubmitting={payrollToggleMutation.isSubmitting}
        errorMessage={payrollToggleMutation.submitError}
        onConfirm={handleConfirmPayrollToggle}
        onCancel={() => {
          if (payrollToggleMutation.isSubmitting) return;
          payrollToggleMutation.clearSubmitError();
          setPendingPayrollTarget(null);
        }}
      />
    </div>
  );
};

export default PengaturanPage;
