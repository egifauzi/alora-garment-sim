import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, UserCog, UserPlus, X } from 'lucide-react';
import { AloraSelect, AtelierChoiceCard, MarqueeTextInput } from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import type { ActionResult, UserProfile, UserRole } from '../../types';
import { ROLE_PERMISSIONS } from '../../utils/formatters';

export type OwnerAccountModalRequest =
  | { mode: 'create' }
  | { mode: 'edit_identity'; user: UserProfile }
  | { mode: 'reset_pin'; user: UserProfile };

interface OwnerAccountManagerModalProps {
  request: OwnerAccountModalRequest | null;
  onClose: () => void;
  onCreateUser: (params: {
    fullName: string;
    identifier: string;
    role: UserRole;
    extraCapabilities?: UserRole[];
    pinCode: string;
  }) => ActionResult<UserProfile>;
  onUpdateIdentity: (params: { userId: string; fullName: string; identifier: string }) => ActionResult<UserProfile>;
  onResetPin: (params: { userId: string; newPinCode: string }) => ActionResult;
  onSuccess: (res: ActionResult<unknown>) => void;
}

const ALL_ROLES: UserRole[] = [
  'owner', 'admin_finance', 'koordinator_produksi', 'admin_gudang', 'admin_produksi', 'admin_inventory',
];

const EXTRA_CAPABILITY_OPTIONS: Array<{ role: UserRole; label: string }> = [
  { role: 'admin_inventory', label: 'Aksesoris & Sparepart' },
  { role: 'admin_gudang', label: 'Gudang Kain & Barang Jadi' },
  { role: 'admin_produksi', label: 'Produksi & QC' },
];

export const OwnerAccountManagerModal: React.FC<OwnerAccountManagerModalProps> = ({
  request, onClose, onCreateUser, onUpdateIdentity, onResetPin, onSuccess,
}) => {
  const titleId = useId();
  const extraCapsLabelId = useId();
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [role, setRole] = useState<UserRole>('admin_gudang');
  const [extraCaps, setExtraCaps] = useState<UserRole[]>([]);
  const [pinCode, setPinCode] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { isSubmitting: isConfirming, clearSubmitError, runConfirmedMutation } = useConfirmedMutation();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  const handleSafeClose = useCallback(() => {
    if (isConfirming) return;
    onClose();
  }, [isConfirming, onClose]);

  useEffect(() => {
    if (!request) return;
    setErrorMsg(null);
    clearSubmitError();
    setShowPin(false);
    setPinCode('');
    if (request.mode === 'create') {
      setFullName('');
      setIdentifier('');
      setRole('admin_gudang');
      setExtraCaps([]);
    } else if (request.mode === 'edit_identity') {
      setFullName(request.user.fullName);
      setIdentifier(request.user.username || request.user.email);
    }
    if (typeof window === 'undefined') return;
    const selector = request.mode === 'reset_pin' ? '#owner-acct-pin' : '#owner-acct-name';
    const rafId = window.requestAnimationFrame(() => {
      formRef.current?.querySelector<HTMLInputElement>(selector)?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [request, clearSubmitError]);

  useModalDialogA11y({
    open: request !== null,
    containerRef: dialogRef,
    onClose: handleSafeClose,
    locked: isConfirming,
  });

  if (!request) return null;

  const toggleExtra = (cap: UserRole) =>
    setExtraCaps((prev) => (prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap]));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isConfirming) return;
    setErrorMsg(null);
    const currentReq = request;
    runConfirmedMutation({
      mutate: () =>
        currentReq.mode === 'create'
          ? onCreateUser({ fullName, identifier, role, extraCapabilities: extraCaps.filter((c) => c !== role), pinCode })
          : currentReq.mode === 'edit_identity'
            ? onUpdateIdentity({ userId: currentReq.user.id, fullName, identifier })
            : onResetPin({ userId: currentReq.user.id, newPinCode: pinCode }),
      onConfirmed: (res) => {
        onSuccess(res);
        onClose();
      },
      onRejected: (msg) => {
        setErrorMsg(msg);
      },
    });
  };

  const headerMeta =
    request.mode === 'create'
      ? {
          icon: <UserPlus className="h-4 w-4 text-alora-navy" />,
          title: 'Tambah Akun Staf Baru',
          subtitle: 'Daftarkan staf baru menggunakan username singkat atau email kerja.',
          submitLabel: 'Buat Akun Staf',
        }
      : request.mode === 'edit_identity'
        ? {
            icon: <UserCog className="h-4 w-4 text-alora-navy" />,
            title: 'Ubah Identitas Akun Staf',
            subtitle: `Perbarui nama lengkap atau username/email untuk ${request.user.fullName}.`,
            submitLabel: 'Simpan Identitas',
          }
        : {
            icon: <KeyRound className="h-4 w-4 text-alora-navy" />,
            title: 'Atur / Reset PIN atau Kata Sandi',
            subtitle: `Tetapkan kredensial masuk baru untuk ${request.user.fullName}.`,
            submitLabel: 'Simpan PIN Baru',
          };

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="alora-modal-enter max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-alora-border bg-alora-linen px-5 py-4">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-alora-border bg-white">
              {headerMeta.icon}
            </div>
            <div>
              <h3 id={titleId} className="font-display text-base font-bold text-[#14171A]">{headerMeta.title}</h3>
              <p className="mt-0.5 text-xs text-alora-muted">{headerMeta.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isConfirming}
            onClick={handleSafeClose}
            aria-label="Tutup modal akun staf"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-alora-border bg-white text-[#334155] hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-55"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4 p-5">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" />
              <span>{errorMsg}</span>
            </div>
          )}

          {request.mode !== 'create' && (
            <div className="rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2.5 text-xs">
              <div className="font-semibold text-[#14171A]">{request.user.fullName}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#334155]">
                {request.user.username && (
                  <span className="rounded-md border border-alora-border-strong bg-white px-1.5 py-0.5 text-alora-navy">
                    @{request.user.username}
                  </span>
                )}
                <span>{request.user.email}</span>
              </div>
            </div>
          )}

          {(request.mode === 'create' || request.mode === 'edit_identity') && (
            <>
              <div>
                <label htmlFor="owner-acct-name" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Nama Lengkap *
                </label>
                <MarqueeTextInput
                  id="owner-acct-name"
                  name="fullName"
                  type="text"
                  autoComplete="off"
                  autoFocus
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="cth: Dedi Kusuma"
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="owner-acct-identifier" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Username atau Email Kerja *
                </label>
                <MarqueeTextInput
                  id="owner-acct-identifier"
                  name="identifier"
                  type="text"
                  inputMode="email"
                  autoComplete="off"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="cth: gudang2 atau dedi@aloragarment.id"
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
              </div>
            </>
          )}

          {request.mode === 'create' && (
            <>
              <div>
                <label htmlFor="owner-acct-role" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Jabatan Utama *
                </label>
                <AloraSelect
                  id="owner-acct-role"
                  name="role"
                  aria-label="Jabatan Utama"
                  value={role}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    setRole(nextRole);
                    setExtraCaps((prev) => prev.filter((c) => c !== nextRole));
                  }}
                  className="w-full min-w-0 font-medium"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>{ROLE_PERMISSIONS[r].label}</option>
                  ))}
                </AloraSelect>
              </div>

              <div>
                <div id={extraCapsLabelId} className="mb-1.5 text-xs font-semibold text-[#14171A]">Wewenang Tambahan (Opsional)</div>
                <div
                  role="group"
                  aria-labelledby={extraCapsLabelId}
                  className="alora-choice-group grid grid-cols-1 gap-1.5 sm:grid-cols-2"
                >
                  {EXTRA_CAPABILITY_OPTIONS.filter((opt) => opt.role !== role).map((opt) => {
                    const checked = extraCaps.includes(opt.role);
                    return (
                      <AtelierChoiceCard
                        key={opt.role}
                        mode="toggle"
                        selected={checked}
                        onSelect={() => toggleExtra(opt.role)}
                        label={opt.label}
                      />
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {(request.mode === 'create' || request.mode === 'reset_pin') && (
            <div>
              <label htmlFor="owner-acct-pin" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                {request.mode === 'create'
                  ? 'PIN / Kata Sandi Awal * (min. 4 karakter)'
                  : 'PIN / Kata Sandi Baru * (min. 4 karakter)'}
              </label>
              <div className="relative">
                <MarqueeTextInput
                  id="owner-acct-pin"
                  name="pinCode"
                  type={showPin ? 'text' : 'password'}
                  autoFocus={request.mode === 'reset_pin'}
                  required
                  minLength={4}
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  placeholder="Minimal 4 karakter"
                  rightInsetClass="right-12"
                  autoComplete="off"
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white pl-3.5 pr-12 py-2 text-xs tabular-nums text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                  className="absolute right-0.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[#526071] hover:bg-alora-stone hover:text-[#14171A]"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          <p className="rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs text-alora-muted">
            Penyimpanan perangkat lokal aktif: kredensial tersimpan di perangkat ini dan skema identitas siap disambungkan ke Supabase Auth.
          </p>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={isConfirming}
              onClick={handleSafeClose}
              className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-55"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isConfirming}
              className="min-h-11 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isConfirming ? 'Menyimpan ke Server...' : headerMeta.submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
