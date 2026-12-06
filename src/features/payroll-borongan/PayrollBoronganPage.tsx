import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Layers, Lock, Printer, UserPlus, Users, Wallet } from 'lucide-react';
import { ConfirmDialog, FeedbackBanner, MetricCard } from '../../components/shared';
import { buildPayrollRangeSummary } from '../../domain/payrollEngine';
import { useAloraStore } from '../../store/useAloraStore';
import type { ActionResult, PayrollRangeSummary, PayrollRun } from '../../types';
import {
  ROLE_PERMISSIONS,
  formatDateWib,
  formatQty,
  formatRp,
  hasRoleCapability,
  toWibDateKey,
} from '../../utils/formatters';
import {
  PayrollRunsHistoryTable,
  QuickAddWorkerForm,
} from './PayrollHistoryAndWorkerForm';
import { PayrollPrintModal } from './PayrollPrintModal';
import { PayrollWorkerTables, resolvePayrollIncludePaidFromDate } from './PayrollWorkerTables';

export const PayrollBoronganPage: React.FC = () => {
  const {
    currentUser, companySettings, workers, spks, spkMotifs, models, fabricMotifs,
    pieceRateLedger, payrollRuns, getPayrollSummary, adjustPieceRateLedgerRow,
    commitPayrollRun, upsertWorker, navigateToTab,
  } = useAloraStore();

  const initialDates = useMemo(() => {
    const today = toWibDateKey(new Date());
    const unpaidDays = pieceRateLedger
      .filter((r) => r.status === 'unpaid')
      .map((r) => toWibDateKey(r.earnedAt));
    const allDays = pieceRateLedger.map((r) => toWibDateKey(r.earnedAt));
    const source = unpaidDays.length > 0 ? unpaidDays : allDays;
    const minDay = source.length > 0 ? source.reduce((a, b) => (a < b ? a : b)) : today;
    const maxDay = source.length > 0 ? source.reduce((a, b) => (a > b ? a : b)) : today;
    return { from: minDay, to: maxDay > today ? maxDay : today };
  }, [pieceRateLedger]);

  const [fromDate, setFromDate] = useState(initialDates.from);
  const [toDate, setToDate] = useState(initialDates.to);
  const [fromDateEdited, setFromDateEdited] = useState(false);
  const [includePaid, setIncludePaid] = useState(false);
  const [runNotes, setRunNotes] = useState('');
  const [confirmCommitOpen, setConfirmCommitOpen] = useState(false);
  const [showAddWorker, setShowAddWorker] = useState(false);
  const [feedback, setFeedback] = useState<ActionResult<unknown> | null>(null);
  const [printTarget, setPrintTarget] = useState<{
    code: string;
    subtitle: string;
    summary: PayrollRangeSummary;
  } | null>(null);

  useEffect(() => {
    if (pieceRateLedger.length === 0) {
      setFromDate(initialDates.from);
      setToDate(initialDates.to);
      setConfirmCommitOpen(false);
      if (payrollRuns.length === 0) setPrintTarget(null);
    } else {
      setFromDate((prev) => (prev <= initialDates.from ? prev : initialDates.from));
      setToDate((prev) => (prev >= initialDates.to ? prev : initialDates.to));
    }
  }, [pieceRateLedger.length, payrollRuns.length, initialDates.from, initialDates.to]);

  const canManage =
    currentUser !== null && ROLE_PERMISSIONS[currentUser.role].canManagePayroll;

  const visibleSummary = useMemo(
    () => getPayrollSummary(fromDate, toDate, includePaid),
    [getPayrollSummary, fromDate, toDate, includePaid]
  );

  const unpaidSummary = useMemo(
    () => getPayrollSummary(fromDate, toDate, false),
    [getPayrollSummary, fromDate, toDate]
  );

  if (!currentUser || !canManage) {
    return (
      <div className="rounded-2xl border border-alora-border bg-white p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-alora-danger-border bg-alora-danger-soft text-alora-danger">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <h2 className="alora-type-subheading">
              Khusus Owner &amp; Admin Finance
            </h2>
            <p className="alora-type-caption mt-1">
              Rekap upah borongan penjahit, mitra CMT, dan operator kancing dikelola oleh Owner dan Admin Finance.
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

  if (!companySettings.enablePayrollModule) {
    return (
      <div className="rounded-2xl border border-alora-border bg-white p-6">
        <h2 className="alora-type-subheading">
          Modul Payroll Borongan Sedang Disembunyikan
        </h2>
        <p className="alora-type-caption mt-1">
          Aktifkan kembali sakelar modul Payroll melalui Pengaturan &amp; User.
        </p>
        {hasRoleCapability(currentUser, 'owner') && (
          <button
            type="button"
            onClick={() => navigateToTab('pengaturan')}
            className="mt-4 min-h-11 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
          >
            Buka Pengaturan &amp; User
          </button>
        )}
      </div>
    );
  }

  const activeWorkerIds = new Set([
    ...visibleSummary.tailors.map((t) => t.workerId),
    ...visibleSummary.buttoners.map((b) => b.workerId),
  ]);
  const unpaidWorkerIds = new Set([
    ...unpaidSummary.tailors.map((t) => t.workerId),
    ...unpaidSummary.buttoners.map((b) => b.workerId),
  ]);

  const totalTailorPcs = visibleSummary.tailors.reduce((s, t) => s + t.totalPcs, 0);
  const totalButtonPoints = visibleSummary.buttoners.reduce((s, b) => s + b.totalPoints, 0);

  const applyQuickRange = (preset: 'unpaid_all' | '7d' | 'month') => {
    const now = new Date();
    const todayKey = toWibDateKey(now);
    if (preset === 'unpaid_all') {
      setFromDateEdited(false);
      setFromDate(initialDates.from);
      setToDate(initialDates.to);
    } else if (preset === '7d') {
      setFromDateEdited(true);
      setFromDate(toWibDateKey(new Date(now.getTime() - 6 * 86400000)));
      setToDate(todayKey);
    } else {
      setFromDateEdited(true);
      setFromDate(`${todayKey.slice(0, 7)}-01`);
      setToDate(todayKey);
    }
  };

  const handleConfirmCommitPayroll = () => {
    const res = commitPayrollRun({ fromDate, toDate, notes: runNotes.trim() || undefined });
    setFeedback(res);
    setConfirmCommitOpen(false);
    if (res.ok) setRunNotes('');
  };

  const handleOpenHistoricalPrint = (run: PayrollRun) => {
    const runIdSet = new Set(run.ledgerRowIds);
    const historicalSummary = buildPayrollRangeSummary({
      ledger: pieceRateLedger.filter((r) => runIdSet.has(r.id)),
      workers,
      fromDate: run.startDate,
      toDate: run.endDate,
      includePaid: true,
    });
    setPrintTarget({
      code: run.runCode,
      subtitle: `Status: LUNAS | Dibayar oleh ${run.paidBy} (${formatDateWib(run.paidAt, true)} WIB)`,
      summary: historicalSummary,
    });
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:p-5">
        <span className="alora-type-overline">Payroll &amp; Upah Borongan</span>
        <h1 className="alora-type-heading mt-0.5">Rekap Upah Penjahit, CMT &amp; Operator Kancing</h1>
        <p className="alora-type-caption mt-1">Pilih rentang tanggal fleksibel WIB, koreksi tarif per baris, cetak slip A4, dan kunci pembayaran lunas.</p>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <section className="space-y-4 rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex w-full flex-wrap items-end gap-3 lg:w-auto">
            <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:items-end">
              <div className="min-w-0">
                <label htmlFor="payroll-from-date" className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-[#14171A]">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-alora-navy" /> Dari Tanggal (WIB)
                </label>
                <input
                  id="payroll-from-date"
                  type="date"
                  value={fromDate}
                  onChange={(e) => { setFromDate(e.target.value); setFromDateEdited(true); }}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-2.5 py-2 text-xs tabular-nums sm:px-3"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="payroll-to-date" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Sampai Tanggal (WIB)</label>
                <input
                  id="payroll-to-date"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-2.5 py-2 text-xs tabular-nums sm:px-3"
                />
              </div>
            </div>

            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl border border-alora-border bg-alora-linen p-1 text-xs">
              <button type="button" onClick={() => applyQuickRange('unpaid_all')} className="min-h-11 shrink-0 rounded-lg px-2.5 py-1 font-semibold text-alora-muted transition-colors duration-150 hover:bg-white hover:text-[#14171A] sm:min-h-10">
                Semua Belum Lunas
              </button>
              <button type="button" onClick={() => applyQuickRange('7d')} className="min-h-11 shrink-0 rounded-lg px-2.5 py-1 font-semibold text-alora-muted transition-colors duration-150 hover:bg-white hover:text-[#14171A] sm:min-h-10">
                7 Hari
              </button>
              <button type="button" onClick={() => applyQuickRange('month')} className="min-h-11 shrink-0 rounded-lg px-2.5 py-1 font-semibold text-alora-muted transition-colors duration-150 hover:bg-white hover:text-[#14171A] sm:min-h-10">
                Bulan Ini
              </button>
            </div>

            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-[#14171A]">
              <input
                type="checkbox"
                checked={includePaid}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIncludePaid(checked);
                  if (checked) {
                    setFromDate((prev) =>
                      resolvePayrollIncludePaidFromDate({
                        currentFromDate: prev, autoUnpaidFromDate: initialDates.from,
                        ledger: pieceRateLedger, fromDateManuallyEdited: fromDateEdited,
                      }),
                    );
                  }
                }}
                className="h-4 w-4 rounded border-alora-border-strong"
              />
              <span>Tampilkan Baris Sudah Lunas</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddWorker((v) => !v)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs font-semibold text-[#14171A] hover:bg-alora-linen"
            >
              <UserPlus className="h-3.5 w-3.5 text-alora-navy" /> + Pekerja Baru
            </button>
            <button
              type="button"
              onClick={() =>
                setPrintTarget({
                  code: `REKAP-${toDate.replace(/-/g, '')}`,
                  subtitle: includePaid
                    ? 'Pratinjau Rekap Upah (Termasuk Baris Lunas & Belum Lunas)'
                    : 'Pratinjau Rekap Upah Belum Dibayar',
                  summary: visibleSummary,
                })
              }
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-alora-navy bg-white px-3.5 py-2 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
            >
              <Printer className="h-3.5 w-3.5" /> Cetak Rekap &amp; Slip A4
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-alora-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="text"
            aria-label="Catatan pembayaran borongan"
            value={runNotes}
            onChange={(e) => setRunNotes(e.target.value)}
            placeholder="Catatan pembayaran opsional (cth: Kas & Transfer Minggu Pertama Desember)"
            className="min-h-11 flex-1 rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs focus:border-alora-navy focus:outline-none"
          />
          <button
            type="button"
            disabled={unpaidSummary.rowIds.length === 0}
            onClick={() => setConfirmCommitOpen(true)}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
          >
            <CheckCircle2 className="h-4 w-4 text-alora-gold-light" />
            Tandai Lunas &amp; Kunci Periode Ini
          </button>
        </div>

        {showAddWorker && (
          <QuickAddWorkerForm
            workers={workers}
            onUpsertWorker={upsertWorker}
            onDone={(res) => {
              setFeedback(res);
              if (res.ok) setShowAddWorker(false);
            }}
          />
        )}
      </section>

      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <MetricCard
          label="Pekerja Aktif Periode Ini"
          value={`${activeWorkerIds.size} Orang`}
          sublabel={`${visibleSummary.tailors.length} jahit/CMT • ${visibleSummary.buttoners.length} op. kancing`}
          accent="navy"
          icon={<Users className="h-4 w-4" />}
        />
        <MetricCard
          label="Total Pcs Lolos QC"
          value={formatQty(totalTailorPcs, 'pcs')}
          sublabel="Baju lolos pemeriksaan QC"
          accent="emerald"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label="Total Titik Kancing"
          value={formatQty(totalButtonPoints, 'titik')}
          sublabel="Akumulasi Pcs x Titik Kancing"
          accent="navy"
          icon={<Layers className="h-4 w-4" />}
        />
        <MetricCard
          label="Upah Belum Dibayar"
          value={formatRp(unpaidSummary.grandTotalRp, currentUser)}
          sublabel={`${unpaidSummary.rowIds.length} baris siap dikunci lunas`}
          accent="gold"
          icon={<Wallet className="h-4 w-4" />}
        />
      </div>

      <PayrollWorkerTables
        tailors={visibleSummary.tailors}
        buttoners={visibleSummary.buttoners}
        spks={spks}
        spkMotifs={spkMotifs}
        models={models}
        fabricMotifs={fabricMotifs}
        currentUser={currentUser}
        onAdjustRow={adjustPieceRateLedgerRow}
        onFeedback={setFeedback}
      />

      <PayrollRunsHistoryTable
        payrollRuns={payrollRuns}
        currentUser={currentUser}
        onPrintRun={handleOpenHistoricalPrint}
      />

      <ConfirmDialog
        open={confirmCommitOpen}
        title="Kunci Pembayaran Payroll Periode Ini?"
        description="Seluruh catatan upah Belum Dibayar pada rentang tanggal ini akan ditandai LUNAS permanen sehingga tidak pernah terhitung ulang di periode berikutnya."
        confirmLabel="Tandai Lunas & Kunci"
        details={[
          { label: 'Rentang Tanggal (WIB)', value: `${fromDate} s/d ${toDate}` },
          { label: 'Jumlah Pekerja & Baris', value: `${unpaidWorkerIds.size} Pekerja (${unpaidSummary.rowIds.length} baris QC)` },
          { label: 'Sub-Total Penjahit & CMT', value: formatRp(unpaidSummary.totalTailorRp, currentUser) },
          { label: 'Sub-Total Operator Kancing', value: formatRp(unpaidSummary.totalButtonRp, currentUser) },
          { label: 'Total Dibayarkan', value: formatRp(unpaidSummary.grandTotalRp, currentUser) },
        ]}
        onConfirm={handleConfirmCommitPayroll}
        onCancel={() => setConfirmCommitOpen(false)}
      />

      {printTarget && (
        <PayrollPrintModal
          open={true}
          documentCode={printTarget.code}
          subtitle={printTarget.subtitle}
          summary={printTarget.summary}
          companySettings={companySettings}
          spks={spks}
          models={models}
          onClose={() => setPrintTarget(null)}
        />
      )}
    </div>
  );
};

export default PayrollBoronganPage;
