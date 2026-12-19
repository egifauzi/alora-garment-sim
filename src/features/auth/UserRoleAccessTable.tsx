import React, { useState } from 'react';
import { Check, KeyRound, Pencil, Plus, Shield, UserPlus } from 'lucide-react';
import { AloraSelect, ConfirmDialog, EmptyState, OverflowMarqueeText, StatusBadge } from '../../components/shared';
import { WEAK_DEMO_PINS } from '../../config/runtimeMode';
import { reconcileAssignedAndDefaultWarehouse } from '../../domain/warehouseAccessGuards';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type ActionResult, type CompanySettings, type UserProfile, type UserRole, type WarehouseSite } from '../../types';
import { ROLE_PERMISSIONS, canViewFinancials, getEffectiveAllowedTabs } from '../../utils/formatters';
import { OwnerAccountManagerModal, type OwnerAccountModalRequest } from './OwnerAccountManagerModal';
import { UserWarehouseAccessFields } from './UserWarehouseAccessFields';

interface UserRoleAccessTableProps {
  sectionRef?: React.Ref<HTMLElement>;
  users: UserProfile[];
  warehouses?: WarehouseSite[];
  currentUser: UserProfile;
  companySettings: CompanySettings;
  afterServerConfirm?: AfterServerConfirmFn;
  onUpdateUser: (params: {
    userId: string; role: UserRole; extraCapabilities: UserRole[]; isActive: boolean;
    defaultWarehouseId?: string; assignedWarehouseIds?: string[];
  }) => ActionResult;
  onCreateUser: (params: {
    fullName: string; identifier: string; role: UserRole; extraCapabilities?: UserRole[];
    pinCode: string; defaultWarehouseId?: string; assignedWarehouseIds?: string[];
  }) => ActionResult<UserProfile>;
  onUpdateIdentity: (params: { userId: string; fullName: string; identifier: string }) => ActionResult<UserProfile>;
  onResetPin: (params: { userId: string; newPinCode: string }) => ActionResult;
  onFeedback: (res: ActionResult<unknown>) => void;
}

const ALL_ROLES: UserRole[] = [
  'owner', 'admin_finance', 'koordinator_produksi', 'admin_gudang', 'admin_produksi', 'admin_inventory',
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
  nextDefaultWarehouseId?: string;
  nextAssignedWarehouseIds?: string[];
  summaryLabel: string;
}

const hasWeakTrialPin = (u: UserProfile): boolean =>
  u.isActive && ((u.pinCode ?? '').trim().length < 4 || WEAK_DEMO_PINS.has((u.pinCode ?? '').trim()));

export const UserRoleAccessTable: React.FC<UserRoleAccessTableProps> = ({
  sectionRef, users, warehouses, currentUser, companySettings, afterServerConfirm,
  onUpdateUser, onCreateUser, onUpdateIdentity, onResetPin, onFeedback,
}) => {
  const showMultiWh = isMultiWarehouseEnabled(companySettings);
  const storeWarehouses = useOptionalAloraStore()?.warehouses ?? [];
  const resolvedWarehouses = showMultiWh ? (warehouses ?? storeWarehouses) : [];
  const [pendingChange, setPendingChange] = useState<PendingUserChange | null>(null);
  const [modalRequest, setModalRequest] = useState<OwnerAccountModalRequest | null>(null);
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } = useConfirmedMutation(afterServerConfirm);

  const getWarehouseLabel = (whId?: string): string => {
    if (!whId) return 'Semua Gudang (Default)';
    const site = resolvedWarehouses.find((w) => w.id === whId);
    return site ? `${site.name} (${site.code})` : whId;
  };

  const stageUserUpdate = (
    user: UserProfile, nextRole: UserRole, nextExtra: UserRole[], nextActive: boolean,
    summaryLabel: string, nextDefaultWarehouseId?: string, nextAssignedWarehouseIds?: string[],
  ) => {
    clearSubmitError();
    setPendingChange({
      user, nextRole, nextExtra: nextExtra.filter((r) => r !== nextRole),
      nextActive, nextDefaultWarehouseId, nextAssignedWarehouseIds, summaryLabel,
    });
  };

  const toggleExtraCapability = (user: UserProfile, cap: UserRole) => {
    const exists = user.extraCapabilities.includes(cap);
    const nextExtra = exists ? user.extraCapabilities.filter((c) => c !== cap) : [...user.extraCapabilities, cap];
    stageUserUpdate(
      user, user.role, nextExtra, user.isActive,
      `${exists ? 'Cabut' : 'Tambahkan'} wewenang ${ROLE_PERMISSIONS[cap].label} pada ${user.fullName}`,
    );
  };

  const confirmPendingChange = () => {
    if (!pendingChange) return;
    const change = pendingChange;
    runConfirmedMutation({
      mutate: () => onUpdateUser({
        userId: change.user.id, role: change.nextRole, extraCapabilities: change.nextExtra, isActive: change.nextActive,
        ...(change.nextDefaultWarehouseId !== undefined ? { defaultWarehouseId: change.nextDefaultWarehouseId } : {}),
        ...(change.nextAssignedWarehouseIds !== undefined ? { assignedWarehouseIds: change.nextAssignedWarehouseIds } : {}),
      }),
      onConfirmed: (res) => { onFeedback(res); setPendingChange(null); },
      onRejected: (message) => { onFeedback({ ok: false, message }); },
    });
  };

  const renderUserIdentity = (u: UserProfile) => (
    <div className="min-w-0">
      <div className="font-semibold text-[#14171A]">{u.fullName}</div>
      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#334155]">
        {u.username && (
          <span className="alora-code-mono rounded-md border border-alora-border-strong bg-alora-linen px-1.5 py-0.5 font-semibold text-alora-navy">
            @{u.username}
          </span>
        )}
        <OverflowMarqueeText text={u.email} />
        {hasWeakTrialPin(u) && <StatusBadge label="PIN Bawaan" tone="warning" size="sm" />}
      </div>
    </div>
  );

  const renderRoleSelect = (u: UserProfile, isSelfOwner: boolean, id?: string, bold = false) => (
    <AloraSelect
      id={id} name={`role_${u.id}`} aria-label={`Jabatan utama ${u.fullName}`} disabled={isSelfOwner} value={u.role}
      onChange={(e) => {
        const nextRole = e.target.value as UserRole;
        const rec = reconcileAssignedAndDefaultWarehouse({
          role: nextRole,
          assignedWarehouseIds: u.assignedWarehouseIds,
          defaultWarehouseId: u.defaultWarehouseId,
          warehouses: resolvedWarehouses,
        });
        stageUserUpdate(
          u, nextRole, u.extraCapabilities, u.isActive,
          `Ubah jabatan utama ${u.fullName} menjadi ${ROLE_PERMISSIONS[nextRole].label}`,
          rec.defaultWarehouseId ?? '',
          u.assignedWarehouseIds,
        );
      }}
      className={`w-full min-w-0 ${bold ? 'font-semibold' : 'font-medium'}`}
    >
      {ALL_ROLES.map((r) => (<option key={r} value={r}>{ROLE_PERMISSIONS[r].label}</option>))}
    </AloraSelect>
  );

  const renderWarehouseAccess = (u: UserProfile, idPrefix: string) => {
    if (resolvedWarehouses.length === 0) return null;
    return (
      <UserWarehouseAccessFields
        idPrefix={idPrefix}
        role={u.role}
        warehouses={resolvedWarehouses}
        defaultWarehouseId={u.defaultWarehouseId}
        assignedWarehouseIds={u.assignedWarehouseIds}
        compact
        showDefaultLabel={false}
        onChange={({ defaultWarehouseId, assignedWarehouseIds }) => {
          const scopeLabel =
            assignedWarehouseIds.length === 0
              ? 'Semua gudang aktif'
              : assignedWarehouseIds.map((whId) => getWarehouseLabel(whId)).join(', ');
          stageUserUpdate(
            u,
            u.role,
            u.extraCapabilities,
            u.isActive,
            `Ubah akses gudang ${u.fullName} ke ${scopeLabel}`,
            defaultWarehouseId ?? '',
            assignedWarehouseIds,
          );
        }}
      />
    );
  };

  const renderActiveToggle = (u: UserProfile, isSelfOwner: boolean, mobile = false) => (
    <button
      type="button" disabled={isSelfOwner}
      onClick={() => stageUserUpdate(u, u.role, u.extraCapabilities, !u.isActive, `${u.isActive ? 'Nonaktifkan' : 'Aktifkan'} akun ${u.fullName}`)}
      className={`${mobile ? 'min-h-11 sm:min-h-10 shrink-0' : 'min-h-9'} rounded-xl border px-3 py-1 text-xs font-semibold ${
        u.isActive
          ? 'border-alora-success-border bg-alora-success-soft text-alora-success-ink hover:bg-alora-success-badge'
          : 'border-alora-danger-border bg-alora-danger-soft text-alora-danger-ink hover:bg-alora-danger-badge'
      } disabled:cursor-not-allowed disabled:opacity-50`}
    >
      {u.isActive ? 'Aktif' : 'Nonaktif'}
    </button>
  );

  const renderAccountActions = (u: UserProfile, mobile = false) => (
    <div className={mobile ? 'grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center' : 'flex items-center gap-1.5'}>
      <button type="button" onClick={() => setModalRequest({ mode: 'edit_identity', user: u })}
        className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white py-1 font-semibold text-alora-navy hover:bg-alora-linen ${mobile ? 'min-h-11 min-w-0 px-2 text-[0.6875rem] sm:min-h-10 sm:px-2.5 sm:text-xs' : 'lg:min-h-9 px-2.5 text-xs'}`}>
        <Pencil className="h-3 w-3 shrink-0" /><span>Edit</span>
      </button>
      <button type="button" onClick={() => setModalRequest({ mode: 'reset_pin', user: u })}
        className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white py-1 font-semibold text-[#334155] hover:bg-alora-linen hover:text-alora-navy ${mobile ? 'min-h-11 min-w-0 px-2 text-[0.6875rem] sm:min-h-10 sm:px-2.5 sm:text-xs' : 'lg:min-h-9 px-2.5 text-xs'}`}>
        <KeyRound className="h-3 w-3 shrink-0" /><span>Atur PIN</span>
      </button>
    </div>
  );

  const renderCapabilityButtons = (u: UserProfile) => (
    <div className="alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
      {EXTRA_CAPABILITY_OPTIONS.filter((opt) => opt.role !== u.role).map((opt) => {
        const checked = u.extraCapabilities.includes(opt.role);
        const isGudangCombo = u.role === 'admin_gudang' && opt.role === 'admin_inventory';
        return (
          <button
            key={opt.role} type="button" onClick={() => toggleExtraCapability(u, opt.role)}
            className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-[0.6875rem] font-medium leading-tight transition-colors sm:min-h-10 sm:px-3 sm:text-xs ${
              checked
                ? 'border-alora-navy bg-alora-navy text-white'
                : isGudangCombo
                  ? 'border-alora-gold/55 bg-alora-gold-muted text-[#5C3F1E] hover:border-alora-gold'
                  : 'border-alora-border-strong bg-white text-[#343A40] hover:bg-alora-linen'
            }`}
          >
            {checked ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}<span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <section id="alora-user-accounts" ref={sectionRef} className="scroll-mt-28 overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-alora-border bg-alora-linen px-5 py-4">
        <div className="flex items-center gap-2.5">
          <Shield className="h-4 w-4 text-alora-navy" />
          <div>
            <h2 className="alora-type-subheading">Manajemen Akun Staf &amp; Wewenang Divisi</h2>
            <p className="alora-type-caption mt-0.5">
              {showMultiWh
                ? 'Kelola akun staf, identitas login, PIN, jabatan utama, gudang default, dan wewenang tambahan lintas gudang.'
                : 'Kelola akun staf, identitas login, PIN, jabatan utama, dan wewenang tambahan lintas divisi.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge label={`${users.length} Akun`} tone="neutral" />
          <button id="alora-add-staff-btn" type="button" onClick={() => setModalRequest({ mode: 'create' })}
            className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light">
            <UserPlus className="h-3.5 w-3.5 text-alora-gold-light" /><span>Tambah Akun Staf</span>
          </button>
        </div>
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
          <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
            {users.map((u) => {
              const isSelfOwner = u.id === currentUser.id && u.role === 'owner';
              const effectiveCount = getEffectiveAllowedTabs(u, companySettings.enablePayrollModule).length;
              const whControl = renderWarehouseAccess(u, `wh-mobile-${u.id}`);
              return (
                <div key={u.id} className="min-w-0 space-y-3 p-4 md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                  <div className="flex items-start justify-between gap-2">{renderUserIdentity(u)}{renderActiveToggle(u, isSelfOwner, true)}</div>
                  {renderAccountActions(u, true)}
                  <div>
                    <label htmlFor={`role-mobile-${u.id}`} className="mb-1 block text-xs font-semibold tabular-nums text-[#334155]">
                      Jabatan Utama ({effectiveCount} modul terbuka)
                    </label>
                    {renderRoleSelect(u, isSelfOwner, `role-mobile-${u.id}`, true)}
                  </div>
                  {whControl && (
                    <div>
                      <label htmlFor={`wh-mobile-${u.id}-default-wh`} className="mb-1 block text-xs font-semibold text-[#334155]">Gudang Default Staf</label>
                      {whControl}
                    </div>
                  )}
                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-[#334155]">
                      {showMultiWh ? 'Wewenang Tambahan Lintas Gudang' : 'Wewenang Tambahan Lintas Divisi'}
                    </div>
                    {renderCapabilityButtons(u)}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto lg:block">
            <table className="alora-type-table w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                  <th className="px-4 py-3">Nama Staf &amp; Identitas</th>
                  <th className="px-4 py-3">{showMultiWh ? 'Jabatan & Gudang Utama' : 'Jabatan Utama'}</th>
                  <th className="px-4 py-3">Wewenang Tambahan</th>
                  <th className="px-4 py-3">Cakupan Menu</th>
                  <th className="px-4 py-3 text-right">Status &amp; Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-alora-border">
                {users.map((u) => {
                  const isSelfOwner = u.id === currentUser.id && u.role === 'owner';
                  const effectiveTabs = getEffectiveAllowedTabs(u, companySettings.enablePayrollModule);
                  const whControl = renderWarehouseAccess(u, `wh-desktop-${u.id}`);
                  return (
                    <tr key={u.id} className="transition-colors duration-150 hover:bg-alora-linen">
                      <td className="px-4 py-3 align-top">{renderUserIdentity(u)}</td>
                      <td className="px-4 py-3 align-top">
                        <div className="space-y-1.5">{renderRoleSelect(u, isSelfOwner)}{whControl}</div>
                      </td>
                      <td className="px-4 py-3 align-top">{renderCapabilityButtons(u)}</td>
                      <td className="px-4 py-3 align-top">
                        <span className="font-semibold tabular-nums text-[#14171A]">{effectiveTabs.length} Menu</span>
                        <div className="mt-0.5 text-xs text-[#334155]">{canViewFinancials(u) ? 'Akses Finansial' : 'Fisik Operasional'}</div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">{renderAccountActions(u)}{renderActiveToggle(u, isSelfOwner)}</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <OwnerAccountManagerModal
        request={modalRequest} warehouses={resolvedWarehouses} showMultiWarehouse={showMultiWh} afterServerConfirm={afterServerConfirm}
        onClose={() => setModalRequest(null)} onCreateUser={onCreateUser} onUpdateIdentity={onUpdateIdentity}
        onResetPin={onResetPin} onSuccess={onFeedback}
      />

      <ConfirmDialog
        open={pendingChange !== null}
        title="Simpan Perubahan Wewenang Akun?"
        description={pendingChange?.summaryLabel ?? ''}
        confirmLabel="Simpan Perubahan"
        details={pendingChange ? [
          { label: 'Nama Staf', value: pendingChange.user.fullName },
          { label: 'Jabatan Utama', value: ROLE_PERMISSIONS[pendingChange.nextRole].label },
          ...(resolvedWarehouses.length > 0 ? [{
            label: 'Gudang Default',
            value: getWarehouseLabel(
              pendingChange.nextDefaultWarehouseId !== undefined
                ? pendingChange.nextDefaultWarehouseId || undefined
                : pendingChange.user.defaultWarehouseId,
            ),
          }, {
            label: 'Akses Gudang',
            value: (() => {
              const ids = pendingChange.nextAssignedWarehouseIds ?? pendingChange.user.assignedWarehouseIds ?? [];
              if (pendingChange.nextRole === 'owner') return 'Penuh (Owner)';
              return ids.length === 0 ? 'Semua Gudang Aktif' : ids.map((id) => getWarehouseLabel(id)).join(', ');
            })(),
          }] : []),
          {
            label: 'Wewenang Tambahan',
            value: pendingChange.nextExtra.length > 0
              ? pendingChange.nextExtra.map((r) => ROLE_PERMISSIONS[r].shortBadge).join(', ')
              : 'Tidak Ada',
          },
          { label: 'Status Akun', value: pendingChange.nextActive ? 'Aktif' : 'Nonaktif' },
        ] : undefined}
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onConfirm={confirmPendingChange}
        onCancel={() => { if (isSubmitting) return; clearSubmitError(); setPendingChange(null); }}
      />
    </section>
  );
};
