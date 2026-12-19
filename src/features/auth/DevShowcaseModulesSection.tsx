import React, { useState } from 'react';
import { AlertCircle, SlidersHorizontal, ToggleLeft, ToggleRight } from 'lucide-react';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useAloraStore } from '../../store/useAloraStore';
import { hasRoleCapability } from '../../utils/formatters';
import { isMultiWarehouseEnabled } from '../../types';

export const DevShowcaseModulesSection: React.FC = () => {
  const { currentUser, companySettings, isCloudLedgerActive, updateCompanySettings, afterServerConfirm } = useAloraStore();
  const multiWhMut = useConfirmedMutation(afterServerConfirm);
  const payrollMut = useConfirmedMutation(afterServerConfirm);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const canToggle = hasRoleCapability(currentUser, 'owner');
  const multiWhOn = isMultiWarehouseEnabled(companySettings);
  const payrollOn = Boolean(companySettings.enablePayrollModule);

  const handleToggleMultiWh = () => {
    if (!canToggle || multiWhMut.isSubmitting) return;
    const next = !multiWhOn;
    setNotice(null);
    multiWhMut.clearSubmitError();
    multiWhMut.runConfirmedMutation({
      mutate: () => updateCompanySettings({ enableMultiWarehouse: next }),
      onConfirmed: () => {
        setNotice({
          ok: true,
          text: next
            ? (isCloudLedgerActive ? 'Modul Multi-Gudang diaktifkan di server.' : 'Modul Multi-Gudang diaktifkan.')
            : 'Modul Multi-Gudang disembunyikan (mode 1 gudang Bojong Parang).',
        });
      },
      onRejected: (message) => setNotice({ ok: false, text: message }),
    });
  };

  const handleTogglePayroll = () => {
    if (!canToggle || payrollMut.isSubmitting) return;
    const next = !payrollOn;
    setNotice(null);
    payrollMut.clearSubmitError();
    payrollMut.runConfirmedMutation({
      mutate: () => updateCompanySettings({ enablePayrollModule: next }),
      onConfirmed: () => {
        setNotice({
          ok: true,
          text: next
            ? (isCloudLedgerActive ? 'Modul Payroll Borongan diaktifkan di server.' : 'Modul Payroll Borongan diaktifkan.')
            : 'Modul Payroll Borongan disembunyikan dari showcase.',
        });
      },
      onRejected: (message) => setNotice({ ok: false, text: message }),
    });
  };

  return (
    <div className="border-t border-white/12 pt-3">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-[0.01em] text-alora-gold-light">
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{isCloudLedgerActive ? 'Sakelar Modul Showcase (Server)' : 'Sakelar Modul Showcase'}</span>
      </div>
      <div className="space-y-1.5">
        <button
          type="button"
          role="switch"
          aria-checked={multiWhOn}
          disabled={!canToggle || multiWhMut.isSubmitting}
          onClick={handleToggleMultiWh}
          className={`inline-flex min-h-11 sm:min-h-10 w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
            multiWhOn
              ? 'border-alora-gold bg-alora-gold text-alora-navy-dark'
              : 'border-white/15 bg-alora-navy-light text-[#E6DEC8] hover:border-alora-gold/50 hover:text-white'
          }`}
        >
          <span>Multi-Gudang (Bojong &amp; Sambong)</span>
          <span className="inline-flex shrink-0 items-center gap-1">
            {multiWhOn ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
            <span>{multiWhMut.isSubmitting ? '...' : multiWhOn ? 'Aktif' : 'Mati'}</span>
          </span>
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={payrollOn}
          disabled={!canToggle || payrollMut.isSubmitting}
          onClick={handleTogglePayroll}
          className={`inline-flex min-h-11 sm:min-h-10 w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
            payrollOn
              ? 'border-alora-gold bg-alora-gold text-alora-navy-dark'
              : 'border-white/15 bg-alora-navy-light text-[#E6DEC8] hover:border-alora-gold/50 hover:text-white'
          }`}
        >
          <span>Payroll Borongan</span>
          <span className="inline-flex shrink-0 items-center gap-1">
            {payrollOn ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
            <span>{payrollMut.isSubmitting ? '...' : payrollOn ? 'Aktif' : 'Mati'}</span>
          </span>
        </button>
      </div>
      {!canToggle ? (
        <p className="mt-1.5 text-xs text-[#E6DEC8]/80">
          {isCloudLedgerActive
            ? 'Pindah ke peran Owner untuk mengubah sakelar modul server.'
            : 'Pindah ke peran Owner untuk mengubah sakelar modul.'}
        </p>
      ) : null}
      {notice ? (
        <div
          role={notice.ok ? 'status' : 'alert'}
          className={`mt-2 flex items-start gap-1.5 rounded-xl border px-2.5 py-2 text-xs ${
            notice.ok
              ? 'border-alora-gold/40 bg-alora-navy-dark text-alora-gold-light'
              : 'border-alora-danger-on-dark/50 bg-alora-danger/25 text-alora-danger-on-dark'
          }`}
        >
          {!notice.ok ? <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
          <span>{notice.text}</span>
        </div>
      ) : null}
    </div>
  );
};
