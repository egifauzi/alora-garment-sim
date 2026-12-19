import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, CheckCircle2, Layers, Printer, UserPlus, Users, Wallet, X } from 'lucide-react';
import { FeedbackBanner, HorizontalScrollSlider, MarqueeTextInput, MetricCard } from '../../components/shared';
import { buildPayrollRangeSummary } from '../../domain/payrollEngine';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { canActorManagePayroll } from '../../store/adminAndPayrollHelpers';
import { useAloraStore } from '../../store/useAloraStore';
import type { ActionResult, PayrollRangeSummary, PayrollRun } from '../../types';
import { formatDateWib, formatQty, formatRp, toWibDateKey } from '../../utils/formatters';
import { PayrollGradeBAndRejectBanner, type RejectDeductionLaunchPayload } from './PayrollGradeBAndRejectBanner';
import { PayrollRunsHistoryTable, QuickAddWorkerForm } from './PayrollHistoryAndWorkerForm';
import { PayrollPrintModal } from './PayrollPrintModal';
import { PayrollWorkerTables, resolvePayrollIncludePaidFromDate } from './PayrollWorkerTables';
import type { PayrollRowDraft } from './WorkerMobileLedgerCards';
import { PRE_ACTIVATION_ARCHIVE_NOTE, PayrollCommitConfirmModal, PayrollModuleGateCard } from './PayrollZeroRateLockDialog';
import { computeInitialPayrollDates, inspectZeroRatePayrollRows, resolveRejectDeductionDraft, syncPayrollDateRangeOnLedgerChange } from './payrollPageHelpers';

export const PayrollBoronganPage: React.FC = () => {
  const {
    currentUser, users, companySettings, workers, spks, spkMotifs, models, fabricMotifs,
    sewingAssignments, qcInspections, pieceRateLedger, payrollRuns, getPayrollSummary,
    adjustPieceRateLedgerRow, commitPayrollRun, upsertWorker, updateCompanySettings, navigateToTab,
    afterServerConfirm,
  } = useAloraStore();

  const initialDates = useMemo(() => computeInitialPayrollDates(pieceRateLedger), [pieceRateLedger]);
  const [fromDate, setFromDate] = useState(initialDates.from);
  const [toDate, setToDate] = useState(initialDates.to);
  const [dateRangeCustomized, setDateRangeCustomized] = useState(false);
  const [fromDateEdited, setFromDateEdited] = useState(false);
  const [includePaid, setIncludePaid] = useState(false);
  const [runNotes, setRunNotes] = useState('');
  const [confirmCommitOpen, setConfirmCommitOpen] = useState(false);
  const [showAddWorker, setShowAddWorker] = useState(false);
  const [addWorkerRevealSeq, setAddWorkerRevealSeq] = useState(0);
  const [feedback, setFeedback] = useState<ActionResult<unknown> | null>(null);
  const [pendingEditDraft, setPendingEditDraft] = useState<PayrollRowDraft | null>(null);
  const addWorkerFormRef = useRef<HTMLFormElement | null>(null);
  const {
    isSubmitting: isCommitSubmitting,
    submitError: commitSubmitError,
    clearSubmitError: clearCommitSubmitError,
    runConfirmedMutation: runCommitPayroll,
  } = useConfirmedMutation(afterServerConfirm);

  useFormRevealAndFocus({
    targetRef: addWorkerFormRef,
    revealSeq: addWorkerRevealSeq,
    firstFieldSelector: '#alora-quick-worker-name',
  });
  const [printTarget, setPrintTarget] = useState<{
    mode: 'preview' | 'historical_run';
    code: string;
    subtitle: string;
    summary: PayrollRangeSummary;
  } | null>(null);

  useEffect(() => {
    const synced = syncPayrollDateRangeOnLedgerChange({
      pieceRateLedgerCount: pieceRateLedger.length,
      dateRangeCustomized,
      currentFromDate: fromDate,
      currentToDate: toDate,
      initialDates,
    });
    const nextFrom =
      includePaid && !fromDateEdited && pieceRateLedger.length > 0
        ? resolvePayrollIncludePaidFromDate({
            currentFromDate: synced.fromDate,
            autoUnpaidFromDate: initialDates.from,
            ledger: pieceRateLedger,
            fromDateManuallyEdited: fromDateEdited,
          })
        : synced.fromDate;
    if (nextFrom !== fromDate) setFromDate(nextFrom);
    if (synced.toDate !== toDate) setToDate(synced.toDate);
    if (synced.resetCustomized) {
      setDateRangeCustomized(false);
      setFromDateEdited(false);
      if (!isCommitSubmitting && !commitSubmitError) setConfirmCommitOpen(false);
      if (payrollRuns.length === 0) setPrintTarget(null);
    }
  }, [pieceRateLedger, payrollRuns.length, initialDates, dateRangeCustomized, fromDate, toDate, includePaid, fromDateEdited, isCommitSubmitting, commitSubmitError]);

  const canManage = canActorManagePayroll(currentUser);
  const visibleSummary = useMemo(() => getPayrollSummary(fromDate, toDate, includePaid), [getPayrollSummary, fromDate, toDate, includePaid]);
  const unpaidSummary = useMemo(() => getPayrollSummary(fromDate, toDate, false), [getPayrollSummary, fromDate, toDate]);
  const zeroRateInspection = useMemo(() => inspectZeroRatePayrollRows(unpaidSummary, models), [unpaidSummary, models]);

  if (!currentUser || !canManage) {
    return (
      <PayrollModuleGateCard
        kind="unauthorized" currentUser={currentUser}
        onNavigateDashboard={() => navigateToTab('dashboard')} onNavigateSettings={() => navigateToTab('pengaturan')}
      />
    );
  }

  if (!companySettings.enablePayrollModule) {
    return (
      <PayrollModuleGateCard
        kind="disabled" currentUser={currentUser}
        onNavigateDashboard={() => navigateToTab('dashboard')} onNavigateSettings={() => navigateToTab('pengaturan')}
      />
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
      setDateRangeCustomized(false);
      setFromDateEdited(false);
      setFromDate(initialDates.from);
      setToDate(initialDates.to);
    } else if (preset === '7d') {
      setDateRangeCustomized(true);
      setFromDateEdited(true);
      setFromDate(toWibDateKey(new Date(now.getTime() - 6 * 86400000)));
      setToDate(todayKey);
    } else {
      setDateRangeCustomized(true);
      setFromDateEdited(true);
      setFromDate(`${todayKey.slice(0, 7)}-01`);
      setToDate(todayKey);
    }
  };

  const handleConfirmCommitPayroll = () => {
    runCommitPayroll({
      mutate: () => commitPayrollRun({ fromDate, toDate, notes: runNotes.trim() || undefined }),
      onConfirmed: (res) => {
        setFeedback(res);
        setConfirmCommitOpen(false);
        setRunNotes('');
      },
      onRejected: (message) => {
        setFeedback({ ok: false, message });
      },
    });
  };

  const handleStartRejectDeduction = (payload: RejectDeductionLaunchPayload) => {
    const resolved = resolveRejectDeductionDraft({
      pieceRateLedger, workerId: payload.workerId, qcId: payload.qc.id,
      spkId: payload.qc.spkId, spkMotifId: payload.qc.spkMotifId,
      suggestedDeductionRp: payload.suggestedDeductionRp, suggestedNote: payload.suggestedNote,
    });
    if (!resolved) {
      setFeedback({ ok: false, message: `Belum ada baris upah belum lunas untuk ${payload.workerName}. Potongan ganti rugi dapat dicatat saat upah berikutnya masuk.` });
      return;
    }
    if (resolved.rowWibDay < fromDate) { setFromDate(resolved.rowWibDay); setFromDateEdited(true); setDateRangeCustomized(true); }
    if (resolved.rowWibDay > toDate) { setToDate(resolved.rowWibDay); setDateRangeCustomized(true); }
    setPendingEditDraft(resolved.draft);
  };

  const handleOpenHistoricalPrint = (run: PayrollRun) => {
    const runIdSet = new Set(run.ledgerRowIds);
    const historicalSummary = buildPayrollRangeSummary({
      ledger: pieceRateLedger.filter((r) => runIdSet.has(r.id) || r.payrollRunId === run.id),
      workers,
      fromDate: run.startDate,
      toDate: run.endDate,
      includePaid: true,
    });
    setPrintTarget({
      mode: 'historical_run',
      code: run.runCode,
      subtitle: `Status: LUNAS | Dibayar oleh ${run.paidBy} (${formatDateWib(run.paidAt, true)} WIB)`,
      summary: historicalSummary,
    });
  };

  return (
    <div className="space-y-6">
      <div className="alora-tactile-surface rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:p-5">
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
                  name="payrollFromDate"
                  type="date"
                  value={fromDate}
                  onChange={(e) => { setFromDate(e.target.value); setFromDateEdited(true); setDateRangeCustomized(true); }}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-2.5 py-2 text-xs tabular-nums sm:px-3"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="payroll-to-date" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Sampai Tanggal (WIB)</label>
                <input
                  id="payroll-to-date"
                  name="payrollToDate"
                  type="date"
                  value={toDate}
                  onChange={(e) => { setToDate(e.target.value); setDateRangeCustomized(true); }}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-2.5 py-2 text-xs tabular-nums sm:px-3"
                />
              </div>
            </div>

            <HorizontalScrollSlider
              ariaLabel="Pilihan rentang cepat payroll"
              fadeBg="linen"
              className="w-full max-w-full rounded-xl border border-alora-border bg-alora-linen sm:w-auto"
              trackClassName="no-scrollbar flex items-center gap-1 overflow-x-auto p-1 text-xs"
            >
              <button type="button" onClick={() => applyQuickRange('unpaid_all')} className="inline-flex min-h-11 flex-1 shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-2.5 py-1 text-center font-semibold text-alora-muted transition-colors duration-150 hover:bg-white hover:text-[#14171A] sm:min-h-10 sm:flex-none">Semua Belum Lunas</button>
              <button type="button" onClick={() => applyQuickRange('7d')} className="inline-flex min-h-11 flex-1 shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-2.5 py-1 text-center font-semibold text-alora-muted transition-colors duration-150 hover:bg-white hover:text-[#14171A] sm:min-h-10 sm:flex-none">7 Hari</button>
              <button type="button" onClick={() => applyQuickRange('month')} className="inline-flex min-h-11 flex-1 shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-2.5 py-1 text-center font-semibold text-alora-muted transition-colors duration-150 hover:bg-white hover:text-[#14171A] sm:min-h-10 sm:flex-none">Bulan Ini</button>
            </HorizontalScrollSlider>

            <label htmlFor="payroll-include-paid" className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-[#14171A]">
              <input
                id="payroll-include-paid"
                name="includePaid"
                type="checkbox"
                checked={includePaid}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIncludePaid(checked);
                  if (checked) {
                    setFromDate((prev) => resolvePayrollIncludePaidFromDate({
                      currentFromDate: prev, autoUnpaidFromDate: initialDates.from, ledger: pieceRateLedger, fromDateManuallyEdited: fromDateEdited,
                    }));
                  }
                }}
                className="h-4 w-4 rounded border-alora-border-strong"
              />
              <span>Tampilkan Baris Sudah Lunas</span>
            </label>
          </div>

          <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
            <button
              type="button"
              aria-expanded={showAddWorker}
              aria-controls="alora-quick-add-worker"
              onClick={() => {
                setShowAddWorker((prev) => {
                  const next = !prev;
                  if (next) setAddWorkerRevealSeq((seq) => seq + 1);
                  return next;
                });
              }}
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-[#14171A] hover:bg-alora-linen sm:px-3.5 sm:text-xs"
            >
              {showAddWorker ? (
                <>
                  <X className="h-3.5 w-3.5 shrink-0 text-[#334155]" /> Tutup Form Pekerja
                </>
              ) : (
                <>
                  <UserPlus className="h-3.5 w-3.5 shrink-0 text-alora-navy" /> Pekerja Baru
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setPrintTarget({
                mode: 'preview',
                code: `REKAP-${toDate.replace(/-/g, '')}`,
                subtitle: includePaid ? 'Pratinjau Rekap Upah (Termasuk Baris Lunas & Belum Lunas)' : 'Pratinjau Rekap Upah Belum Dibayar',
                summary: visibleSummary,
              })}
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-navy bg-white px-2 py-2 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-linen sm:px-3.5 sm:text-xs"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Cetak Rekap A4</span>
              <span className="hidden sm:inline">Cetak Rekap &amp; Slip A4</span>
            </button>
          </div>
        </div>

        {showAddWorker && (
          <QuickAddWorkerForm
            formRef={addWorkerFormRef} workers={workers} onUpsertWorker={upsertWorker}
            onCancel={() => setShowAddWorker(false)}
            onDone={(res) => {
              setFeedback(res);
              if (res.ok) setShowAddWorker(false);
            }}
          />
        )}

        <div className="flex flex-col gap-3 border-t border-alora-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <label htmlFor="payroll-run-notes" className="sr-only">Catatan pembayaran borongan</label>
          <MarqueeTextInput
            id="payroll-run-notes"
            name="runNotes"
            type="text"
            autoComplete="off"
            aria-label="Catatan pembayaran borongan"
            value={runNotes}
            onChange={(e) => setRunNotes(e.target.value)}
            placeholder="Catatan pembayaran opsional (cth: Kas & Transfer Minggu Pertama Desember)"
            wrapperClassName="flex-1"
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs focus:border-alora-navy focus:outline-none"
          />
          <button
            type="button"
            disabled={unpaidSummary.rowIds.length === 0 || isCommitSubmitting}
            onClick={() => { clearCommitSubmitError(); setConfirmCommitOpen(true); }}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
          >
            <CheckCircle2 className="h-4 w-4 text-alora-gold-light" />
            Tandai Lunas &amp; Kunci Periode Ini
          </button>
        </div>
      </section>

      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:gap-4">
        <MetricCard label="Pekerja Aktif Periode Ini" value={`${activeWorkerIds.size} Orang`} sublabel={`${visibleSummary.tailors.length} jahit/CMT • ${visibleSummary.buttoners.length} op. kancing`} accent="navy" icon={<Users className="h-4 w-4" />} />
        <MetricCard label="Total Pcs Lolos QC" value={formatQty(totalTailorPcs, 'pcs')} sublabel="Baju lolos pemeriksaan QC" accent="emerald" icon={<CheckCircle2 className="h-4 w-4" />} />
        <MetricCard label="Total Titik Kancing" value={formatQty(totalButtonPoints, 'titik')} sublabel="Akumulasi Pcs x Titik Kancing" accent="navy" icon={<Layers className="h-4 w-4" />} />
        <MetricCard label="Upah Belum Dibayar" value={formatRp(unpaidSummary.grandTotalRp, currentUser)} sublabel={`${unpaidSummary.rowIds.length} baris siap dikunci lunas`} accent="gold" icon={<Wallet className="h-4 w-4" />} />
      </div>

      <PayrollGradeBAndRejectBanner
        companySettings={companySettings} qcInspections={qcInspections} sewingAssignments={sewingAssignments}
        workers={workers} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs}
        pieceRateLedger={pieceRateLedger} canEditGradeBRules={canManage}
        onSaveGradeBRules={updateCompanySettings} onStartRejectDeduction={handleStartRejectDeduction} onFeedback={setFeedback}
      />

      <PayrollWorkerTables
        tailors={visibleSummary.tailors} buttoners={visibleSummary.buttoners}
        spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs}
        currentUser={currentUser} companySettings={companySettings} pendingEditDraft={pendingEditDraft}
        onConsumePendingEditDraft={() => setPendingEditDraft(null)}
        onAdjustRow={adjustPieceRateLedgerRow} onFeedback={setFeedback}
      />

      <PayrollRunsHistoryTable payrollRuns={payrollRuns} currentUser={currentUser} onPrintRun={handleOpenHistoricalPrint} />

      <PayrollCommitConfirmModal
        open={confirmCommitOpen} fromDate={fromDate} toDate={toDate}
        unpaidWorkerCount={unpaidWorkerIds.size} unpaidSummary={unpaidSummary} inspection={zeroRateInspection}
        runNotes={runNotes} currentUser={currentUser}
        isSubmitting={isCommitSubmitting} errorMessage={commitSubmitError}
        onFillArchiveNote={() => setRunNotes(PRE_ACTIVATION_ARCHIVE_NOTE)}
        onConfirm={handleConfirmCommitPayroll}
        onCancel={() => { if (!isCommitSubmitting) { clearCommitSubmitError(); setConfirmCommitOpen(false); } }}
      />

      {printTarget && (
        <PayrollPrintModal
          open={true} mode={printTarget.mode} documentCode={printTarget.code} subtitle={printTarget.subtitle}
          summary={printTarget.summary} companySettings={companySettings} spks={spks} models={models}
          currentUser={currentUser} users={users} onClose={() => setPrintTarget(null)}
        />
      )}
    </div>
  );
};

export default PayrollBoronganPage;
