import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, KeyRound, ShieldAlert } from 'lucide-react';
import { ConfirmDialog, MarqueeTextInput } from '../../components/shared';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import type { CloudResetActionResult, DemoLedgerPresetTarget } from '../../services/demoLedgerTypes';

export type DevResetAction = 'clear' | 'seed_ringkas' | 'seed_kaya' | null;

export interface DevDatasetResetDialogProps {
  action: DevResetAction;
  isCloudLedgerActive: boolean;
  onLocalConfirm: (action: Exclude<DevResetAction, null>) => void;
  onCloudConfirm: (targetPreset: DemoLedgerPresetTarget, resetKey: string) => Promise<CloudResetActionResult>;
  onCancel: () => void;
  onSuccessClose: () => void;
}

function getActionCopy(action: DevResetAction, isCloud: boolean) {
  if (action === 'clear') {
    return {
      targetPreset: 'kosong' as DemoLedgerPresetTarget,
      title: 'Kosongkan Seluruh Data Operasional?',
      description: isCloud
        ? 'Seluruh data demo bersama di Supabase akan dikosongkan ke 0 untuk semua perangkat terhubung. Akun staf dan profil perusahaan tetap tersimpan.'
        : 'Seluruh roll kain, SPK, progres jahit/QC, barang jadi, mutasi aksesoris, dan riwayat upah akan dikosongkan menjadi 0. Akun pengguna dan profil perusahaan tetap tersimpan.',
      confirmLabel: 'Ya, Mulai dari 0',
      variant: 'danger' as const,
    };
  }
  if (action === 'seed_kaya') {
    return {
      targetPreset: 'kaya' as DemoLedgerPresetTarget,
      title: 'Muat Dataset Demo Kaya?',
      description: isCloud
        ? 'Buku besar bersama di Supabase akan diganti ke Dataset Demo Kaya (volume penuh) untuk seluruh pengguna yang terhubung.'
        : 'Data saat ini akan diganti dengan Dataset Demo Kaya Alora Garment (volume penuh lintas seluruh tahap SPK, roll, retur dua tahap, gudang jadi, aksesoris, dan payroll).',
      confirmLabel: 'Ya, Muat Demo Kaya',
      variant: 'navy' as const,
    };
  }
  return {
    targetPreset: 'ringkas' as DemoLedgerPresetTarget,
    title: 'Muat Dataset Ringkas (Baseline)?',
    description: isCloud
      ? 'Buku besar bersama di Supabase akan dikembalikan ke Dataset Ringkas (Baseline) untuk seluruh pengguna yang terhubung.'
      : 'Data saat ini akan diganti kembali ke Dataset Ringkas (Baseline) Alora Garment.',
    confirmLabel: 'Ya, Muat Ringkas',
    variant: 'navy' as const,
  };
}

export const DevDatasetResetDialog: React.FC<DevDatasetResetDialogProps> = ({
  action, isCloudLedgerActive, onLocalConfirm, onCloudConfirm, onCancel, onSuccessClose,
}) => {
  const titleId = useId();
  const descId = useId();
  const [resetKey, setResetKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const dialogRef = useRef<HTMLFormElement | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    submittingRef.current = false;
    setResetKey('');
    setErrorMsg(null);
    setSubmitting(false);
  }, [action]);

  const handleCancel = () => {
    if (submittingRef.current || submitting) return;
    submittingRef.current = false;
    onCancel();
  };

  useModalDialogA11y({
    open: Boolean(action) && isCloudLedgerActive,
    containerRef: dialogRef,
    onClose: handleCancel,
    locked: submitting,
  });

  const copy = getActionCopy(action, isCloudLedgerActive);

  if (!isCloudLedgerActive) {
    return (
      <ConfirmDialog
        open={action !== null}
        title={copy.title}
        description={copy.description}
        variant={copy.variant}
        confirmLabel={copy.confirmLabel}
        onConfirm={() => { if (action) onLocalConfirm(action); onSuccessClose(); }}
        onCancel={onCancel}
      />
    );
  }

  if (!action) return null;
  const isDanger = copy.variant === 'danger';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || submitting) return;
    const cleanedKey = resetKey.trim();
    if (!cleanedKey) {
      setErrorMsg('Kunci Reset Pengelola Demo wajib diisi sebelum mereset dataset bersama.');
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await onCloudConfirm(copy.targetPreset, cleanedKey);
      if (res.ok) {
        setResetKey('');
        onSuccessClose();
        return;
      }
      setErrorMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error && err.message ? err.message : 'Gagal menghubungi server untuk mereset dataset.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      <form
        ref={dialogRef}
        tabIndex={-1}
        onSubmit={(e) => void handleSubmit(e)}
        className="alora-modal-enter max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-alora-border bg-white p-5 shadow-xl focus:outline-none sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              isDanger
                ? 'border-alora-danger-border bg-alora-danger-soft text-alora-danger'
                : 'border-alora-border bg-alora-linen text-alora-navy'
            }`}
          >
            {isDanger ? <AlertTriangle className="h-5 w-5" /> : <KeyRound className="h-5 w-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <h3 id={titleId} className="font-display text-base font-semibold text-[#14171A]">{copy.title}</h3>
            <p id={descId} className="mt-1 text-sm text-alora-muted">{copy.description}</p>
          </div>
        </div>

        <div className="mt-4">
          <label htmlFor="dev-demo-reset-key" className="block text-xs font-semibold text-[#14171A]">
            Kunci Reset Pengelola Demo
          </label>
          <MarqueeTextInput
            id="dev-demo-reset-key"
            name="demoResetKey"
            type="password"
            autoComplete="off"
            value={resetKey}
            onChange={(e) => { setResetKey(e.target.value); if (errorMsg) setErrorMsg(null); }}
            disabled={submitting}
            placeholder="Masukkan kunci reset pengelola demo"
            wrapperClassName="mt-1.5"
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-sm text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60"
          />
          <p className="mt-1 text-xs text-alora-muted">
            Diverifikasi langsung di server Supabase. Data tidak berubah jika kunci salah.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            data-testid="dev-reset-key-error"
            className="mt-3 flex items-start gap-2 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-2 sm:flex sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={handleCancel}
            className="min-h-11 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-linen disabled:opacity-60"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className={`min-h-11 min-w-0 rounded-xl px-3 py-2 text-xs font-semibold text-white sm:px-4 disabled:cursor-not-allowed disabled:opacity-60 ${
              isDanger ? 'bg-alora-danger hover:bg-alora-danger-hover' : 'bg-alora-navy hover:bg-alora-navy-light'
            }`}
          >
            {submitting ? 'Memverifikasi...' : copy.confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
};
