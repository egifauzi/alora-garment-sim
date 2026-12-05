import React, { useState } from 'react';
import { Check, Plus, Shield } from 'lucide-react';
import { ConfirmDialog, EmptyState, StatusBadge } from '../../components/shared';
import type { ActionResult, CompanySettings, UserProfile, UserRole } from '../../types';
import { ROLE_PERMISSIONS, getEffectiveAllowedTabs } from '../../utils/formatters';

interface UserRoleAccessTableProps {
  users: UserProfile[];
  currentUser: UserProfile;
  companySettings: CompanySettings;
  onUpdateUser: (params: {
    userId: string;
    role: UserRole;
    extraCapabilities: UserRole[];
    isActive: boolean;
  }) => ActionResult;
  onFeedback: (res: ActionResult) => void;
}

const ALL_ROLES: UserRole[] = [
  'owner',
  'admin_finance',
  'koordinator_produksi',
  'admin_gudang',
  'admin_produksi',
  'admin_inventory',
];

const EXTRA_CAPABILITY_OPTIONS: Array<{ role: UserRole; label: string }> = [
  { role: 'admin_inventory', label: 'Aksesoris & Sparepart' },
  { role: 'admin_gudang', label: 'Gudang Kain & Barang Jadi' },
  { role: 'admin_produksi', label: 'Produksi & QC' },
];

interface PendingUserChange {
  user: UserProfile;
  nextRole: UserRole;
  nextExtra: UserRole[];
  nextActive: boolean;
  summaryLabel: string;
}

export const UserRoleAccessTable: React.FC<UserRoleAccessTableProps> = ({
  users,
  currentUser,
  companySettings,
  onUpdateUser,
  onFeedback,
}) => {
  const [pendingChange, setPendingChange] = useState<PendingUserChange | null>(null);

  const stageUserUpdate = (
    user: UserProfile,
    nextRole: UserRole,
    nextExtra: UserRole[],
    nextActive: boolean,
    summaryLabel: string
  ) => {
    setPendingChange({
      user,
      nextRole,
      nextExtra: nextExtra.filter((r) => r !== nextRole),
      nextActive,
      summaryLabel,
    });
  };

  const toggleExtraCapability = (user: UserProfile, cap: UserRole) => {
    const exists = user.extraCapabilities.includes(cap);
    const nextExtra = exists
      ? user.extraCapabilities.filter((c) => c !== cap)
      : [...user.extraCapabilities, cap];
    stageUserUpdate(
      user,
      user.role,
      nextExtra,
      user.isActive,
      `${exists ? 'Cabut' : 'Tambahkan'} wewenang ${ROLE_PERMISSIONS[cap].label} pada ${user.fullName}`
    );
  };

  const confirmPendingChange = () => {
    if (!pendingChange) return;
    const res = onUpdateUser({
      userId: pendingChange.user.id,
      role: pendingChange.nextRole,
      extraCapabilities: pendingChange.nextExtra,
      isActive: pendingChange.nextActive,
    });
    onFeedback(res);
    setPendingChange(null);
  };

  const renderCapabilityButtons = (u: UserProfile) => (
    <div className="flex flex-wrap gap-1.5">
      {EXTRA_CAPABILITY_OPTIONS.filter((opt) => opt.role !== u.role).map((opt) => {
        const checked = u.extraCapabilities.includes(opt.role);
        const isGudangCombo =
          u.role === 'admin_gudang' && opt.role === 'admin_inventory';

        return (
          <button
            key={opt.role}
            type="button"
            onClick={() => toggleExtraCapability(u, opt.role)}
            className={`inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
              checked
                ? 'border-alora-navy bg-alora-navy text-white'
                : isGudangCombo
                  ? 'border-alora-gold/55 bg-alora-gold-muted text-[#5C3F1E] hover:border-alora-gold'
                  : 'border-alora-border-strong bg-white text-[#343A40] hover:bg-alora-linen'
            }`}
          >
            {checked ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-5 py-4">
        <div className="flex items-center gap-2.5">
          <Shield className="h-4 w-4 text-alora-navy" />
          <div>
            <h2 className="font-display text-sm font-bold text-[#14171A]">
              Manajemen Akun Staf &amp; Wewenang Divisi
            </h2>
            <p className="text-xs text-[#334155]">
              Atur jabatan utama dan wewenang tambahan (misal: Admin Gudang merangkap Aksesoris).
            </p>
          </div>
        </div>
        <StatusBadge label={`${users.length} Akun`} tone="neutral" mono />
      </div>

      {users.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EmptyState
            icon={<Shield className="h-5 w-5 text-alora-navy" />}
            title="Belum Ada Akun Staf Terdaftar"
            description="Tambahkan akun staf untuk mengatur jabatan utama dan wewenang divisi."
          />
        </div>
      ) : (
      <>
      {/* Mobile Stacked Cards */}
      <div className="divide-y divide-alora-border md:hidden">
        {users.map((u) => {
          const isSelfOwner = u.id === currentUser.id && u.role === 'owner';
          const effectiveCount = getEffectiveAllowedTabs(
            u,
            companySettings.enablePayrollModule
          ).filter((t) => t !== 'pengaturan' || u.role === 'owner').length;

          return (
            <div key={u.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#14171A]">{u.fullName}</div>
                  <div className="mt-0.5 font-mono text-xs text-[#334155]">{u.email}</div>
                </div>
                <button
                  type="button"
                  disabled={isSelfOwner}
                  onClick={() =>
                    stageUserUpdate(
                      u,
                      u.role,
                      u.extraCapabilities,
                      !u.isActive,
                      `${u.isActive ? 'Nonaktifkan' : 'Aktifkan'} akun ${u.fullName}`
                    )
                  }
                  className={`min-h-11 sm:min-h-10 rounded-xl border px-3 py-1 text-xs font-semibold ${
                    u.isActive
                      ? 'border-alora-success-border bg-alora-success-soft text-alora-success-ink'
                      : 'border-alora-danger-border bg-alora-danger-soft text-alora-danger-ink'
                  } disabled:opacity-50`}
                >
                  {u.isActive ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>

              <div>
                <label htmlFor={`role-mobile-${u.id}`} className="mb-1 block text-[11px] font-semibold text-[#334155]">
                  Jabatan Utama ({effectiveCount} modul terbuka)
                </label>
                <select
                  id={`role-mobile-${u.id}`}
                  disabled={isSelfOwner}
                  value={u.role}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    stageUserUpdate(
                      u,
                      nextRole,
                      u.extraCapabilities,
                      u.isActive,
                      `Ubah jabatan utama ${u.fullName} menjadi ${ROLE_PERMISSIONS[nextRole].label}`
                    );
                  }}
                  className="min-h-11 w-full min-w-0 appearance-none rounded-xl border border-alora-border-strong bg-alora-linen pl-3 pr-9 py-2 text-xs font-semibold text-[#14171A] disabled:opacity-60"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_PERMISSIONS[r].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-[#334155]">
                  Wewenang Tambahan Lintas Gudang
                </div>
                {renderCapabilityButtons(u)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-alora-gold/40 bg-alora-navy text-[11px] font-semibold uppercase tracking-wider text-white">
              <th className="px-4 py-3">Nama Staf &amp; Email</th>
              <th className="px-4 py-3">Jabatan Utama</th>
              <th className="px-4 py-3">Wewenang Tambahan</th>
              <th className="px-4 py-3">Cakupan Menu</th>
              <th className="px-4 py-3 text-right">Status Akun</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-alora-border">
            {users.map((u) => {
              const isSelfOwner = u.id === currentUser.id && u.role === 'owner';
              const effectiveTabs = getEffectiveAllowedTabs(
                u,
                companySettings.enablePayrollModule
              ).filter((t) => t !== 'pengaturan' || u.role === 'owner');

              return (
                <tr key={u.id} className="transition-colors duration-150 hover:bg-alora-linen/50">
                  <td className="px-4 py-3 align-top">
                    <div className="font-semibold text-[#14171A]">{u.fullName}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-[#334155]">
                      {u.email}
                    </div>
                  </td>

                  <td className="px-4 py-3 align-top">
                    <select
                      aria-label={`Jabatan utama ${u.fullName}`}
                      disabled={isSelfOwner}
                      value={u.role}
                      onChange={(e) => {
                        const nextRole = e.target.value as UserRole;
                        stageUserUpdate(
                          u,
                          nextRole,
                          u.extraCapabilities,
                          u.isActive,
                          `Ubah jabatan utama ${u.fullName} menjadi ${ROLE_PERMISSIONS[nextRole].label}`
                        );
                      }}
                      className="min-h-10 w-full min-w-0 appearance-none rounded-xl border border-alora-border-strong bg-alora-linen pl-3 pr-9 py-1.5 text-xs font-medium text-[#14171A] disabled:opacity-60"
                    >
                      {ALL_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_PERMISSIONS[r].label}
                        </option>
                      ))}
                    </select>
                  </td>

                  <td className="px-4 py-3 align-top">{renderCapabilityButtons(u)}</td>

                  <td className="px-4 py-3 align-top">
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#14171A]">
                      {effectiveTabs.length} Menu
                    </span>
                    <div className="mt-0.5 text-[11px] text-[#334155]">
                      {ROLE_PERMISSIONS[u.role].canViewFinancials
                        ? 'Akses Finansial'
                        : 'Fisik Operasional'}
                    </div>
                  </td>

                  <td className="px-4 py-3 align-top text-right">
                    <button
                      type="button"
                      disabled={isSelfOwner}
                      onClick={() =>
                        stageUserUpdate(
                          u,
                          u.role,
                          u.extraCapabilities,
                          !u.isActive,
                          `${u.isActive ? 'Nonaktifkan' : 'Aktifkan'} akun ${u.fullName}`
                        )
                      }
                      className={`min-h-9 rounded-xl border px-3 py-1 text-xs font-semibold ${
                        u.isActive
                          ? 'border-alora-success-border bg-alora-success-soft text-alora-success-ink hover:bg-alora-success-badge'
                          : 'border-alora-danger-border bg-alora-danger-soft text-alora-danger-ink hover:bg-alora-danger-badge'
                      } disabled:cursor-not-allowed disabled:opacity-50`}
                    >
                      {u.isActive ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      </>
      )}

      <ConfirmDialog
        open={pendingChange !== null}
        title="Simpan Perubahan Wewenang Akun?"
        description={pendingChange?.summaryLabel ?? ''}
        confirmLabel="Simpan Perubahan"
        details={
          pendingChange
            ? [
                { label: 'Nama Staf', value: pendingChange.user.fullName },
                {
                  label: 'Jabatan Utama',
                  value: ROLE_PERMISSIONS[pendingChange.nextRole].label,
                },
                {
                  label: 'Wewenang Tambahan',
                  value:
                    pendingChange.nextExtra.length > 0
                      ? pendingChange.nextExtra
                          .map((r) => ROLE_PERMISSIONS[r].shortBadge)
                          .join(', ')
                      : 'Tidak Ada',
                },
                {
                  label: 'Status Akun',
                  value: pendingChange.nextActive ? 'Aktif' : 'Nonaktif',
                },
              ]
            : undefined
        }
        onConfirm={confirmPendingChange}
        onCancel={() => setPendingChange(null)}
      />
    </section>
  );
};
