import React, { useMemo, useState } from 'react';
import { AlertCircle, History, Printer, X } from 'lucide-react';
import {
  AloraSelect,
  EmptyState,
  ListLoadMoreBar,
  ListSearchBar,
  LogTimestampCells,
  LogTimestampGrid,
  MarqueeTextInput,
  StatusBadge,
  useFilterScopedLimit,
} from '../../components/shared';
import { suggestNextWorkerCode } from '../../domain/workerCodeHelper';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import type { ActionResult, PayrollRun, UserProfile, Worker, WorkerType } from '../../types';
import { formatDateWib, formatRp } from '../../utils/formatters';

const PAYROLL_RUNS_PAGE_STEP = 25;

interface QuickAddWorkerFormProps {
  formRef?: React.Ref<HTMLFormElement>;
  workers: Worker[];
  onUpsertWorker: (params: {
    id?: string;
    workerCode: string;
    fullName: string;
    workerType: WorkerType;
    mandorGroup: string;
    phone: string;
    isActive?: boolean;
  }) => ActionResult<Worker>;
  onCancel?: () => void;
  onDone: (res: ActionResult<unknown>) => void;
}

export const QuickAddWorkerForm: React.FC<QuickAddWorkerFormProps> = ({
  formRef,
  workers,
  onUpsertWorker,
  onCancel,
  onDone,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } = useConfirmedMutation();
  const [workerType, setWorkerType] = useState<WorkerType>('penjahit_internal');
  const [workerCode, setWorkerCode] = useState(() => suggestNextWorkerCode(workers, 'penjahit_internal'));
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [workerName, setWorkerName] = useState('');
  const [mandorGroup, setMandorGroup] = useState('Mandor Blok A');
  const [workerPhone, setWorkerPhone] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    runConfirmedMutation({
      mutate: () =>
        onUpsertWorker({
          workerCode, fullName: workerName, workerType, mandorGroup, phone: workerPhone, isActive: true,
        }),
      onConfirmed: (res) => {
        const nextList = res.data ? [...workers, res.data] : workers;
        setWorkerCode(suggestNextWorkerCode(nextList, workerType));
        setCodeManuallyEdited(false);
        setWorkerName('');
        setWorkerPhone('');
        onDone(res);
      },
      onRejected: (message) => {
        onDone({ ok: false, message });
      },
    });
  };

  return (
    <form
      id="alora-quick-add-worker"
      ref={formRef}
      aria-labelledby="alora-quick-worker-heading"
      onSubmit={handleSubmit}
      className="alora-surface-enter scroll-mt-28 space-y-3 rounded-xl border border-alora-border bg-alora-linen p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 id="alora-quick-worker-heading" className="text-xs font-bold tracking-[0.01em] text-alora-navy">
          Tambah Pekerja Borongan Baru
        </h3>
        {onCancel && (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-1 text-xs font-semibold text-[#334155] hover:bg-alora-stone hover:text-[#14171A] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <X className="h-3.5 w-3.5" /> Batal
          </button>
        )}
      </div>

      {submitError && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3 py-2 text-xs font-medium text-alora-danger-ink">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-alora-danger" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
        <div>
          <label htmlFor="alora-quick-worker-code" className="mb-1 block text-xs font-semibold text-[#14171A]">
            Kode Pekerja
          </label>
          <input
            id="alora-quick-worker-code"
            name="workerCode"
            type="text"
            autoComplete="off"
            required
            disabled={isSubmitting}
            placeholder="JHT-004"
            value={workerCode}
            onChange={(e) => { clearSubmitError(); setWorkerCode(e.target.value.toUpperCase()); setCodeManuallyEdited(true); }}
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs uppercase disabled:opacity-60"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="alora-quick-worker-name" className="mb-1 block text-xs font-semibold text-[#14171A]">
            Nama Lengkap / Mitra CMT
          </label>
          <MarqueeTextInput
            id="alora-quick-worker-name"
            name="workerName"
            type="text"
            autoComplete="off"
            required
            disabled={isSubmitting}
            placeholder="Nama penjahit atau CMT"
            value={workerName}
            onChange={(e) => { clearSubmitError(); setWorkerName(e.target.value); }}
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs disabled:opacity-60"
          />
        </div>
        <div>
          <label htmlFor="alora-quick-worker-type" className="mb-1 block text-xs font-semibold text-[#14171A]">
            Kategori Pekerja
          </label>
          <AloraSelect
            id="alora-quick-worker-type"
            name="workerType"
            disabled={isSubmitting}
            value={workerType}
            onChange={(e) => {
              const nextType = e.target.value as WorkerType;
              clearSubmitError();
              setWorkerType(nextType);
              if (!codeManuallyEdited) setWorkerCode(suggestNextWorkerCode(workers, nextType));
            }}
            aria-label="Kategori Pekerja"
            className="w-full min-w-0 font-medium"
          >
            <option value="penjahit_internal">Penjahit Internal</option>
            <option value="cmt_maklon">CMT Maklon</option>
            <option value="operator_kancing">Operator Kancing</option>
          </AloraSelect>
        </div>
        <div>
          <label htmlFor="alora-quick-worker-group" className="mb-1 block text-xs font-semibold text-[#14171A]">
            Blok / Mandor
          </label>
          <input
            id="alora-quick-worker-group"
            name="mandorGroup"
            type="text"
            autoComplete="off"
            disabled={isSubmitting}
            value={mandorGroup}
            onChange={(e) => { clearSubmitError(); setMandorGroup(e.target.value); }}
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs disabled:opacity-60"
          />
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="min-h-11 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55"
        >
          {isSubmitting ? 'Menyimpan...' : 'Simpan Pekerja'}
        </button>
      </div>
    </form>
  );
};

interface PayrollRunsHistoryTableProps {
  payrollRuns: PayrollRun[];
  currentUser: UserProfile;
  onPrintRun: (run: PayrollRun) => void;
  initialSearch?: string;
}

export const PayrollRunsHistoryTable: React.FC<PayrollRunsHistoryTableProps> = ({
  payrollRuns,
  currentUser,
  onPrintRun,
  initialSearch = '',
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [visibleLimit, handleLoadMore] = useFilterScopedLimit(search, PAYROLL_RUNS_PAGE_STEP);

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return payrollRuns;
    return payrollRuns.filter(
      (run) =>
        run.runCode.toLowerCase().includes(q) ||
        run.startDate.toLowerCase().includes(q) ||
        run.endDate.toLowerCase().includes(q) ||
        formatDateWib(run.paidAt, true).toLowerCase().includes(q) ||
        run.paidBy.toLowerCase().includes(q) ||
        Boolean(run.notes?.toLowerCase().includes(q))
    );
  }, [payrollRuns, search]);

  const visibleRuns = useMemo(
    () => filteredRuns.slice(0, visibleLimit),
    [filteredRuns, visibleLimit]
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2.5">
          <History className="h-4 w-4 text-alora-navy" />
          <div>
            <h2 className="alora-type-subheading">
              Riwayat Pembayaran Borongan Terkunci
            </h2>
            <p className="alora-type-caption mt-0.5">
              Catatan upah yang telah dilunasi dikunci otomatis agar tidak pernah terbayar dua kali pada periode berikutnya.
            </p>
          </div>
        </div>
        <StatusBadge label={`${payrollRuns.length} Dokumen Lunas`} tone="neutral" />
      </div>

      {payrollRuns.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EmptyState
            icon={<History className="h-5 w-5 text-alora-navy" />}
            title="Belum Ada Riwayat Pembayaran"
            description="Belum ada periode pembayaran borongan yang dikunci lunas."
          />
        </div>
      ) : (
        <>
          <ListSearchBar
            value={search}
            onChange={setSearch}
            placeholder="Cari kode dokumen (PAY-*), tanggal cutoff, otorisasi, atau catatan..."
            ariaLabel="Cari riwayat dokumen pembayaran payroll"
            shownCount={filteredRuns.length}
            totalCount={payrollRuns.length}
            unitLabel="dokumen"
          />

          {filteredRuns.length === 0 ? (
            <div className="p-4 sm:p-5">
              <EmptyState
                title="Tidak ada dokumen pembayaran sesuai pencarian."
                description="Ubah atau bersihkan kata kunci pencarian riwayat pembayaran."
              />
            </div>
          ) : (
            <>
              <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
                <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
                  {visibleRuns.map((run) => (
                    <div key={run.id} className="min-w-0 space-y-2.5 p-4 text-xs md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono font-bold text-alora-navy">{run.runCode}</div>
                          <div className="text-xs tabular-nums text-[#334155]">
                            {run.startDate} s/d {run.endDate}
                          </div>
                        </div>
                        <span className="text-sm font-bold tabular-nums text-alora-success-ink">
                          {formatRp(run.grandTotalRp, currentUser)}
                        </span>
                      </div>
                      {run.notes && <div className="text-xs text-[#334155]">{run.notes}</div>}
                      <LogTimestampGrid iso={run.paidAt} dateLabel="Tanggal Bayar" timeLabel="Waktu" />
                      <div className="flex items-center justify-between border-t border-alora-border pt-2">
                        <span className="text-xs text-[#334155]">
                          {run.paidBy}
                        </span>
                        <button
                          type="button"
                          onClick={() => onPrintRun(run)}
                          className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-1 text-xs font-semibold text-alora-navy"
                        >
                          <Printer className="h-3.5 w-3.5" /> Slip A4
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden lg:block">
                  <table className="w-full border-collapse text-left alora-type-table tabular-nums">
                    <thead className="sticky top-0 z-10 bg-alora-navy">
                      <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                        <th className="px-4 py-2.5">Kode Dokumen</th>
                        <th className="px-4 py-2.5">Rentang Tanggal (WIB)</th>
                        <th className="px-4 py-2.5 text-right">Sub-Total Jahit</th>
                        <th className="px-4 py-2.5 text-right">Sub-Total Kancing</th>
                        <th className="px-4 py-2.5 text-right">Total Dibayar</th>
                        <th className="px-4 py-2.5">Otorisasi</th>
                        <th className="px-4 py-2.5">Tanggal Bayar</th>
                        <th className="px-4 py-2.5">Waktu</th>
                        <th className="px-4 py-2.5 text-right">Cetak Ulang</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-alora-border">
                      {visibleRuns.map((run) => (
                        <tr key={run.id} className="transition-colors duration-150 hover:bg-alora-linen">
                          <td className="px-4 py-2.5">
                            <span className="font-mono font-bold text-[#14171A]">{run.runCode}</span>
                            {run.notes && (
                              <div className="text-xs font-normal text-[#334155]">
                                {run.notes}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 tabular-nums text-[#334155]">
                            {run.startDate} s/d {run.endDate}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right tabular-nums ${
                              run.totalTailorRp === 0 ? 'text-[#526071]' : 'text-[#334155]'
                            }`}
                          >
                            {formatRp(run.totalTailorRp, currentUser)}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right tabular-nums ${
                              run.totalButtonRp === 0 ? 'text-[#526071]' : 'text-[#334155]'
                            }`}
                          >
                            {formatRp(run.totalButtonRp, currentUser)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold tabular-nums text-alora-success-ink">
                            {formatRp(run.grandTotalRp, currentUser)}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#334155]">
                            {run.paidBy}
                          </td>
                          <LogTimestampCells iso={run.paidAt} className="px-4 py-2.5" />
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => onPrintRun(run)}
                              className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-1 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Slip A4
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <ListLoadMoreBar
                shownCount={visibleRuns.length}
                totalCount={filteredRuns.length}
                step={PAYROLL_RUNS_PAGE_STEP}
                unitLabel="dokumen"
                onLoadMore={handleLoadMore}
              />
            </>
          )}
        </>
      )}
    </section>
  );
};
